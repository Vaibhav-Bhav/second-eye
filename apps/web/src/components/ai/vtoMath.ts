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


// ---------------------------------------------------------------------------
// 3D GLB / Three.js Transform Helpers (Appended for 3D VTO support)
// ---------------------------------------------------------------------------
// PASTE THIS OVER your existing "Appended for 3D VTO support" block, from
// that comment to the end of the file. Everything above it (2D logic, the
// `LandmarkPoint` type, the `LANDMARKS` index map) is untouched and reused
// as-is - only compute3DGlassesTransform's internals and its output shape
// have changed. Nothing here touches faceShapeMath.ts or the Face Shape AI
// page; they're a fully separate module.
// ---------------------------------------------------------------------------

import type { Matrix } from '@mediapipe/tasks-vision';

export interface Transform3D {
  position: [number, number, number];
  /**
   * Mirror-corrected 4x4 (16-value) matrix derived from MediaPipe's
   * facialTransformationMatrixes[0].data, or null when no face/matrix is
   * available this frame. GlassesModel.tsx decomposes this into a
   * quaternion - we deliberately do NOT reduce it to Euler angles here,
   * since that's what caused the gimbal-lock/spin problem in the first
   * place. See the note on matrix orientation at the bottom of this file.
   */
  rotationMatrix: number[] | null;
  /**
   * Normalized interocular (iris-to-iris) distance, as a fraction of frame
   * width - NOT a final scale value. GlassesModel.tsx converts this into a
   * world-space scale using the model's own measured bounding-box width,
   * so a differently-authored .glb sizes correctly without retuning a
   * magic number per file.
   */
  scale: [number, number, number];
  interocularDistance?: number;
  visible: boolean;
}

/** Actual pixel dimensions of the raw camera feed and of the <video> element
 *  as it's displayed on screen. Only needed if the video is shown with
 *  `object-fit: cover` at a different aspect ratio than its native
 *  resolution - pass it in so a face near the edge of the visible area
 *  doesn't end up positioned using coordinates from the *cropped-off* part
 *  of the raw frame. Omit it and the correction is simply skipped. */
export interface VideoFrameGeometry {
  videoWidth: number;
  videoHeight: number;
  displayWidth: number;
  displayHeight: number;
}

/**
 * Remaps a normalized (0-1) point from MediaPipe's coordinate space - always
 * relative to the full, RAW, un-cropped video frame - into a normalized
 * (0-1) point relative to what's actually visible once the <video> is shown
 * with `object-fit: cover`. Without this, a landmark near the edge of the
 * frame is treated as if it were near the edge of the *visible* area, which
 * is only true when the container happens to share the camera's exact
 * aspect ratio.
 */
function correctForObjectCoverCrop(
  x: number,
  y: number,
  geometry?: VideoFrameGeometry
): { x: number; y: number } {
  if (!geometry) return { x, y };
  const { videoWidth, videoHeight, displayWidth, displayHeight } = geometry;
  if (!videoWidth || !videoHeight || !displayWidth || !displayHeight) {
    return { x, y };
  }
  const coverScale = Math.max(displayWidth / videoWidth, displayHeight / videoHeight);
  const visibleFractionX = displayWidth / (videoWidth * coverScale);
  const visibleFractionY = displayHeight / (videoHeight * coverScale);
  const cropX = (1 - visibleFractionX) / 2;
  const cropY = (1 - visibleFractionY) / 2;
  return {
    x: (x - cropX) / visibleFractionX,
    y: (y - cropY) / visibleFractionY,
  };
}

export function compute3DGlassesTransform(
  landmarks: LandmarkPoint[],
  matrix?: Matrix,
  baseScale: number = 1.5,
  frameGeometry?: VideoFrameGeometry
): Transform3D {
  if (!landmarks || landmarks.length < 478) {
    return {
      position: [0, 0, 0],
      rotationMatrix: null,
      scale: [baseScale, baseScale, baseScale],
      visible: false,
    };
  }

  // --- 1. POSITION ---
  const bridge = landmarks[LANDMARKS.noseBridge];

  // Correct for object-fit: cover cropping the raw video before doing
  // anything else with this point.
  const visiblePoint = correctForObjectCoverCrop(bridge.x, bridge.y, frameGeometry);

  // NOTE: no manual horizontal mirroring here. <VtoCanvas> already mirrors
  // the entire 3D render with CSS `scaleX(-1)`, exactly like <WebcamFeed>
  // mirrors the video - that alone is sufficient. The previous code ALSO
  // negated posX here, which double-mirrors the X axis: the two flips only
  // cancel out to the correct result at dead-centre, and increasingly
  // disagree the further off-centre (or the more the head turns) the face
  // is. That was the root cause of the drifting/flipping.
  const posX = (visiblePoint.x - 0.5) * 2;

  // Y still needs inverting - this is unrelated to mirroring. Image-space Y
  // grows downward; three.js world-space Y grows upward. Keep this as is.
  const posY = -((visiblePoint.y - 0.5) * 2);
  const posZ = 0;

  // --- 2. SCALE ---
  // Unchanged - a distance between two points on the same (un-cropped, raw)
  // frame is mirror-invariant, so this was never affected by the position
  // bug above.
  const leftIris = landmarks[LANDMARKS.leftIris];
  const rightIris = landmarks[LANDMARKS.rightIris];
  const dx = rightIris.x - leftIris.x;
  const dy = rightIris.y - leftIris.y;
  const ipd = Math.sqrt(dx * dx + dy * dy);
  const dynamicScale = (ipd / 0.1) * baseScale;

  // --- 3. ROTATION ---
  // Previously computed by hand from 2D trig on a couple of landmarks. That
  // had two problems: the pitch term used a raw image-space distance, which
  // changes with how close the face is to the camera even with zero actual
  // head tilt; and lerping three independent Euler angles in GlassesModel
  // doesn't produce a mathematically valid intermediate rotation, which is
  // almost certainly what caused the gimbal-lock/360-spin issue that made
  // Matrix4 get abandoned last time.
  //
  // MediaPipe already computes a correct head-pose rotation for you - that
  // is what `outputFacialTransformationMatrixes: true` is for. Passing the
  // raw matrix straight through and decomposing it into a quaternion in
  // GlassesModel.tsx (then SLERPing it) has no gimbal lock and is the
  // mathematically correct way to interpolate a rotation.
  const rotationMatrix = matrix ? matrix.data : null;

  return {
    position: [posX, posY, posZ],
    rotationMatrix,
    scale: [dynamicScale, dynamicScale, dynamicScale],
    visible: true,
  };
}

// ---------------------------------------------------------------------------
// One caveat worth knowing about, honestly: `matrix.data` is a flattened
// 16-value array and MediaPipe's docs don't explicitly state row- vs.
// column-major order. This code (and GlassesModel.tsx) assumes column-major,
// matching three.js's own Matrix4 convention and the common pattern in
// MediaPipe's official face-effect examples. If, once this is wired up,
// head turns rotate the glasses the wrong way or look transposed, that
// assumption is the one thing to revisit - the fix is a single line in
// GlassesModel.tsx (transpose the matrix after `.fromArray()`), not
// anything in this file.
// ---------------------------------------------------------------------------