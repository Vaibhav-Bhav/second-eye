import { useEffect, useRef, useState } from 'react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import {
  compute3DGlassesTransform,
  DEFAULT_FRAME_TO_PD_RATIO,
  Transform3D,
} from '../components/ai/vtoMath';

export function useFaceTracking(videoRef: React.RefObject<HTMLVideoElement | null>) {
  const [isReady, setIsReady] = useState(false);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const animFrameIdRef = useRef<number | null>(null);

  const trackingDataRef = useRef<Transform3D>({
    position: [0, 0, 0],
    rotationMatrix: null,
    scale: [1, 1, 1],
    interocularDistance: 0,
    visible: false,
  });

  useEffect(() => {
    let isCancelled = false;

    async function initMediaPipe() {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
      );

      if (isCancelled) return;

      const landmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          delegate: 'GPU',
        },
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: true,
        runningMode: 'VIDEO',
        numFaces: 1,
      });

      if (isCancelled) {
        landmarker.close();
        return;
      }

      landmarkerRef.current = landmarker;
      setIsReady(true);
    }

    initMediaPipe();

    return () => {
      isCancelled = true;
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
      if (landmarkerRef.current) landmarkerRef.current.close();
    };
  }, []);

  useEffect(() => {
    if (!isReady) return;

    let lastVideoTime = -1;

    function loop() {
      const video = videoRef.current;
      const landmarker = landmarkerRef.current;

      if (
        video &&
        landmarker &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        if (video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          try {
            const result = landmarker.detectForVideo(video, performance.now());

            if (result.faceLandmarks && result.faceLandmarks.length > 0) {
              const matrix = result.facialTransformationMatrixes?.[0];
              const transform = compute3DGlassesTransform(
                result.faceLandmarks[0],
                matrix,
                DEFAULT_FRAME_TO_PD_RATIO,
                // Native camera resolution vs. how the <video> is actually
                // displayed (it's styled object-cover, w-full h-full) - lets
                // the math layer correct for whatever gets cropped off when
                // the two aspect ratios don't match.
                {
                  videoWidth: video.videoWidth,
                  videoHeight: video.videoHeight,
                  displayWidth: video.clientWidth,
                  displayHeight: video.clientHeight,
                }
              );
              trackingDataRef.current = transform;
            } else {
              trackingDataRef.current.visible = false;
            }
          } catch {
            // Ignore transient frame detection errors while video stream settles
          }
        }
      }
      animFrameIdRef.current = requestAnimationFrame(loop);
    }

    animFrameIdRef.current = requestAnimationFrame(loop);

    return () => {
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
    };
  }, [isReady, videoRef]);

  return { isReady, trackingDataRef };
}