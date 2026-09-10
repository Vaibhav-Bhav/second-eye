/**
 * vtoMath.ts
 * Pure math, geometry, and canvas-drawing helpers for the 2D Virtual Try-On engine.
 * No DOM/React/MediaPipe imports here on purpose — keeps this testable and isolated
 * from faceShapeMath.ts, which is untouched.
 */

export interface LandmarkPoint {
  x: number;
  y: number;
  z?: number;
}

/** Per-frame-asset calibration data needed to scale a 2D PNG realistically. */
export interface FrameAssetMeta {
  naturalWidth: number;
  naturalHeight: number;
  /**
   * Optional per-product override for how wide the rendered frame should be
   * relative to the wearer's pupillary distance (PD). If a product's real lens
   * width / bridge width is known, compute this once at catalog-ingest time for
   * a tighter fit. Falls back to DEFAULT_FRAME_TO_PD_RATIO.
   */
  frameToPdRatio?: number;
}

export interface FrameTransform {
  /** Anchor position in source (video-pixel) space. */
  x: number;
  y: number;
  /** Roll angle in radians. */
  angle: number;
  /** Multiplier applied to the PNG's natural width/height. */
  scale: number;
  /** 0–1, used to fade the frame out at steep yaw angles. */
  opacity: number;
  /** False once yaw exceeds the hard limit — caller can skip drawing entirely. */
  visible: boolean;
  /** 0 (facing forward) → 1 (fully turned), exposed for UI hints/telemetry. */
  yawRatio: number;
}

export interface CoverTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

// ---------------------------------------------------------------------------
// Landmark indices (MediaPipe FaceLandmarker, 478-point topology — includes iris)
// ---------------------------------------------------------------------------
const LANDMARKS = {
  leftIris: 468,
  rightIris: 473,
  leftEyeOuter: 33,
  rightEyeOuter: 263,
  noseBridge: 168,
  noseTip: 1,
  // Reuses the same cheek landmarks as faceShapeMath.ts for consistency across
  // the two features (both approximate cheek width the same way).
  leftCheek: 234,
  rightCheek: 454,
} as const;

// ---------------------------------------------------------------------------
// Tunables
// ---------------------------------------------------------------------------
/** Typical span of a frame (lens + bridge + a bit of temple flare) vs raw PD. */
export const DEFAULT_FRAME_TO_PD_RATIO = 2.15;
/** How far below the nose-bridge anchor the frame's vertical center sits, as a
 *  fraction of the frame's rendered height. Glasses sit on the nose, not at brow level. */
export const VERTICAL_OFFSET_RATIO = 0.12;
/** Below this yaw ratio, the frame renders at full opacity. */
export const YAW_SOFT_LIMIT = 0.50; //was 0.35
/** At or above this yaw ratio, the frame is fully hidden. */
export const YAW_HARD_LIMIT = 0.75; //was 0.55; can go upto 0.85 or 0.90
/** EMA smoothing factor — lower = smoother but laggier, higher = snappier but jittery. */
export const DEFAULT_SMOOTHING_ALPHA = 0.35;

function toPx(p: LandmarkPoint, w: number, h: number) {
  return { x: p.x * w, y: p.y * h };
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// ---------------------------------------------------------------------------
// Yaw / graceful degradation
// ---------------------------------------------------------------------------

/**
 * 0 when the nose is equidistant from both cheeks (facing forward), rising
 * toward 1 as the face turns and one cheek collapses toward the nose in the
 * 2D projection. This is a ratio, not degrees — thresholds below are tuned
 * empirically, not physically exact.
 */
export function computeYawRatio(landmarks: LandmarkPoint[], w: number, h: number): number {
  const nose = toPx(landmarks[LANDMARKS.noseTip], w, h);
  const leftCheek = toPx(landmarks[LANDMARKS.leftCheek], w, h);
  const rightCheek = toPx(landmarks[LANDMARKS.rightCheek], w, h);
  const dL = dist(nose, leftCheek);
  const dR = dist(nose, rightCheek);
  const total = dL + dR;
  if (total <= 0) return 0;
  return Math.abs(dL - dR) / total;
}

export function getYawFeedback(yawRatio: number): {
  visible: boolean;
  opacity: number;
  message: string | null;
} {
  if (yawRatio <= YAW_SOFT_LIMIT) return { visible: true, opacity: 1, message: null };
  if (yawRatio >= YAW_HARD_LIMIT) {
    return { visible: false, opacity: 0, message: 'Please face forward for accurate fit' };
  }
  const t = (yawRatio - YAW_SOFT_LIMIT) / (YAW_HARD_LIMIT - YAW_SOFT_LIMIT);
  return { visible: true, opacity: 1 - t, message: 'Please face forward for accurate fit' };
}

// ---------------------------------------------------------------------------
// Core transform
// ---------------------------------------------------------------------------

/**
 * Computes where/how large/how rotated the frame PNG should render, in the
 * SAME pixel space as the source video (i.e. landmark.x * videoWidth, etc).
 * Callers that display video at a different on-screen size must apply a
 * separate cover/contain transform on top — see computeObjectCoverTransform.
 */
export function computeFrameTransform(
  landmarks: LandmarkPoint[],
  videoWidth: number,
  videoHeight: number,
  frame: FrameAssetMeta
): FrameTransform | null {
  if (!landmarks || landmarks.length < 478) return null; // iris landmarks require the full topology

  const leftIris = toPx(landmarks[LANDMARKS.leftIris], videoWidth, videoHeight);
  const rightIris = toPx(landmarks[LANDMARKS.rightIris], videoWidth, videoHeight);
  const bridge = toPx(landmarks[LANDMARKS.noseBridge], videoWidth, videoHeight);

  const pdPx = dist(leftIris, rightIris);
  if (pdPx <= 0) return null;

  const angle = Math.atan2(rightIris.y - leftIris.y, rightIris.x - leftIris.x);

  const ratio = frame.frameToPdRatio ?? DEFAULT_FRAME_TO_PD_RATIO;
  const targetWidthPx = pdPx * ratio;
  const scale = targetWidthPx / frame.naturalWidth;

  const verticalOffsetPx = frame.naturalHeight * scale * VERTICAL_OFFSET_RATIO;
  const offsetX = -Math.sin(angle) * verticalOffsetPx;
  const offsetY = Math.cos(angle) * verticalOffsetPx;

  const yawRatio = computeYawRatio(landmarks, videoWidth, videoHeight);
  const feedback = getYawFeedback(yawRatio);

  return {
    x: bridge.x + offsetX,
    y: bridge.y + offsetY,
    angle,
    scale,
    opacity: feedback.opacity,
    visible: feedback.visible,
    yawRatio,
  };
}

// ---------------------------------------------------------------------------
// Smoothing (EMA) — prevents micro-jitter frame to frame
// ---------------------------------------------------------------------------

function normalizeAngleDelta(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export interface TransformSmoother {
  smooth(next: FrameTransform | null): FrameTransform | null;
  reset(): void;
}

export function createTransformSmoother(alpha: number = DEFAULT_SMOOTHING_ALPHA): TransformSmoother {
  let state: FrameTransform | null = null;

  return {
    smooth(next) {
      if (!next) {
        state = null;
        return null;
      }
      if (!state) {
        state = { ...next };
        return state;
      }
      const angleDelta = normalizeAngleDelta(next.angle - state.angle);
      state = {
        x: state.x + (next.x - state.x) * alpha,
        y: state.y + (next.y - state.y) * alpha,
        angle: state.angle + angleDelta * alpha,
        scale: state.scale + (next.scale - state.scale) * alpha,
        opacity: state.opacity + (next.opacity - state.opacity) * alpha,
        visible: next.visible,
        yawRatio: state.yawRatio + (next.yawRatio - state.yawRatio) * alpha,
      };
      return state;
    },
    reset() {
      state = null;
    },
  };
}

// ---------------------------------------------------------------------------
// Object-cover mapping (source video-pixel space -> on-screen canvas space)
// ---------------------------------------------------------------------------

/**
 * Mirrors CSS `object-fit: cover` math. Apply this as a canvas transform
 * before drawing anything computed in video-pixel space, so the overlay
 * lines up with a <video> element that's displayed with object-cover.
 */
export function computeObjectCoverTransform(
  containerWidth: number,
  containerHeight: number,
  sourceWidth: number,
  sourceHeight: number
): CoverTransform {
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    return { scale: 1, offsetX: 0, offsetY: 0 };
  }
  const scale = Math.max(containerWidth / sourceWidth, containerHeight / sourceHeight);
  const offsetX = (sourceWidth * scale - containerWidth) / 2;
  const offsetY = (sourceHeight * scale - containerHeight) / 2;
  return { scale, offsetX, offsetY };
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

export function drawGlassesFrame(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource & { naturalWidth: number; naturalHeight: number },
  transform: FrameTransform
): void {
  if (!transform.visible || transform.opacity <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = Math.max(0, Math.min(1, transform.opacity));
  ctx.translate(transform.x, transform.y);
  ctx.rotate(transform.angle);
  const w = image.naturalWidth * transform.scale;
  const h = image.naturalHeight * transform.scale;
  ctx.drawImage(image, -w / 2, -h / 2, w, h);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Image loading/caching for frame PNGs
// ---------------------------------------------------------------------------

const imageCache = new Map<string, HTMLImageElement>();

export function loadFrameImage(url: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load frame image: ${url}`));
    img.src = url;
    imageCache.set(url, img);
  });
}
