import { useEffect, useRef } from 'react';

export type CameraErrorType =
  | 'NotAllowedError'
  | 'NotReadableError'
  | 'NotFoundError'
  | 'TimeoutError'
  | 'UnsupportedError'
  | 'UnknownError';

export interface CameraErrorInfo {
  type: CameraErrorType;
  name: string;
  message: string;
}

const CAMERA_STARTUP_TIMEOUT_MS = 10_000;

const PROGRESSIVE_CONSTRAINTS: MediaStreamConstraints[] = [
  {
    video: {
      facingMode: { ideal: 'user' },
      width: { ideal: 640 },
      height: { ideal: 480 },
    },
    audio: false,
  },
  {
    video: {
      facingMode: 'user',
    },
    audio: false,
  },
  {
    video: true,
    audio: false,
  },
];

export function classifyCameraError(err: unknown): CameraErrorInfo {
  const name = err instanceof Error ? err.name : (err as { name?: string })?.name || 'UnknownError';
  const message =
    err instanceof Error
      ? err.message
      : (err as { message?: string })?.message || 'Failed to access camera.';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return { type: 'NotAllowedError', name, message };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return { type: 'NotReadableError', name, message };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return { type: 'NotFoundError', name, message };
  }
  if (name === 'TimeoutError') {
    return { type: 'TimeoutError', name, message };
  }
  if (name === 'UnsupportedError') {
    return { type: 'UnsupportedError', name, message };
  }
  return { type: 'UnknownError', name, message };
}

function stopMediaStream(stream: MediaStream | null) {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore track stop errors during cleanup
    }
  });
}

function waitForVideoReady(video: HTMLVideoElement): {
  promise: Promise<void>;
  cleanup: () => void;
} {
  if (video.readyState >= 2) {
    return { promise: Promise.resolve(), cleanup: () => {} };
  }

  let cleanupFn = () => {};
  const promise = new Promise<void>((resolve) => {
    let settled = false;
    const handleReady = () => {
      if (settled) return;
      settled = true;
      cleanupFn();
      resolve();
    };
    cleanupFn = () => {
      video.removeEventListener('loadedmetadata', handleReady);
      video.removeEventListener('canplay', handleReady);
    };
    video.addEventListener('loadedmetadata', handleReady, { once: true });
    video.addEventListener('canplay', handleReady, { once: true });
  });

  return { promise, cleanup: cleanupFn };
}

interface WebcamFeedProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  retryCount: number;
  isVisible: boolean;
  onReady?: () => void;
  onError?: (error: CameraErrorInfo) => void;
  onNeedsTapToPlay?: () => void;
}

export function WebcamFeed({
  videoRef,
  retryCount,
  isVisible,
  onReady,
  onError,
  onNeedsTapToPlay,
}: WebcamFeedProps) {
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  const onNeedsTapToPlayRef = useRef(onNeedsTapToPlay);

  onReadyRef.current = onReady;
  onErrorRef.current = onError;
  onNeedsTapToPlayRef.current = onNeedsTapToPlay;

  useEffect(() => {
    let cancelled = false;
    let activeStream: MediaStream | null = null;
    let timeoutId: number | null = null;
    let cleanupVideoListeners: (() => void) | null = null;

    const clearStartupTimeout = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    async function startCamera() {
      // Ensure any prior stream on the video element is stopped before re-acquiring
      if (videoRef.current?.srcObject instanceof MediaStream) {
        stopMediaStream(videoRef.current.srcObject);
        videoRef.current.srcObject = null;
      }

      timeoutId = window.setTimeout(() => {
        if (cancelled) return;
        cancelled = true;
        cleanupVideoListeners?.();
        stopMediaStream(activeStream);
        activeStream = null;
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
        onErrorRef.current?.({
          type: 'TimeoutError',
          name: 'TimeoutError',
          message: 'Camera startup timed out after 10 seconds.',
        });
      }, CAMERA_STARTUP_TIMEOUT_MS);

      try {
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
          const unsupportedErr = new Error('Camera API is unavailable in this browser context.');
          unsupportedErr.name = 'UnsupportedError';
          throw unsupportedErr;
        }

        let stream: MediaStream | null = null;
        let lastError: unknown = null;

        for (const constraints of PROGRESSIVE_CONSTRAINTS) {
          if (cancelled) break;
          try {
            stream = await navigator.mediaDevices.getUserMedia(constraints);
            break;
          } catch (err: any) {
            lastError = err;
            const errName = err?.name || '';
            if (
              errName === 'NotAllowedError' ||
              errName === 'PermissionDeniedError' ||
              errName === 'SecurityError'
            ) {
              break;
            }
          }
        }

        if (cancelled) {
          stopMediaStream(stream);
          return;
        }

        if (!stream) {
          throw lastError ?? new Error('Unable to acquire camera stream.');
        }

        activeStream = stream;
        const video = videoRef.current;
        if (!video) {
          stopMediaStream(stream);
          activeStream = null;
          return;
        }

        // Apply mobile-safe properties imperatively before binding srcObject
        video.muted = true;
        video.playsInline = true;
        video.setAttribute('playsinline', 'true');
        video.setAttribute('webkit-playsinline', 'true');
        video.srcObject = stream;

        const { promise: readyPromise, cleanup } = waitForVideoReady(video);
        cleanupVideoListeners = cleanup;
        await readyPromise;

        if (cancelled) {
          stopMediaStream(stream);
          activeStream = null;
          return;
        }

        try {
          await video.play();
          if (cancelled) {
            stopMediaStream(stream);
            activeStream = null;
            return;
          }
          clearStartupTimeout();
          onReadyRef.current?.();
        } catch (playErr: any) {
          if (cancelled) {
            stopMediaStream(stream);
            activeStream = null;
            return;
          }
          clearStartupTimeout();
          if (playErr?.name === 'NotAllowedError' || playErr?.name === 'AbortError') {
            onNeedsTapToPlayRef.current?.();
          } else {
            throw playErr;
          }
        }
      } catch (err) {
        if (cancelled) return;
        clearStartupTimeout();
        stopMediaStream(activeStream);
        activeStream = null;
        console.error('Failed to access webcam:', err);
        onErrorRef.current?.(classifyCameraError(err));
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      clearStartupTimeout();
      cleanupVideoListeners?.();
      stopMediaStream(activeStream);
      activeStream = null;
      if (videoRef.current?.srcObject instanceof MediaStream) {
        stopMediaStream(videoRef.current.srcObject);
        videoRef.current.srcObject = null;
      }
    };
  }, [retryCount, videoRef]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted
      className={`absolute top-0 left-0 w-full h-full object-cover -scale-x-100 transition-opacity duration-200 ${
        isVisible ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}