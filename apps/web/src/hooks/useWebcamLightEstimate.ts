import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export interface WebcamLightEstimate {
  /** Normalized room brightness clamped to [0.65, 1.35] */
  brightness: number;
  /** Subtle room color tint blended toward neutral white */
  tint: THREE.Color;
}

/**
 * Samples the live webcam `<video>` onto a tiny 16x16 offscreen canvas every ~350ms
 * (pausing when the tab is hidden) to estimate ambient room brightness and color tint
 * without triggering React re-renders.
 */
export function useWebcamLightEstimate(
  videoRef?: React.RefObject<HTMLVideoElement | null>,
  sampleIntervalMs: number = 350
): React.MutableRefObject<WebcamLightEstimate> {
  const estimateRef = useRef<WebcamLightEstimate>({
    brightness: 1,
    tint: new THREE.Color(1, 1, 1),
  });

  useEffect(() => {
    if (!videoRef) return;

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 16;
    sampleCanvas.height = 16;
    const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const sample = () => {
      if (document.hidden) return;
      const video = videoRef.current;
      if (
        !video ||
        video.readyState < 2 ||
        video.videoWidth === 0 ||
        video.videoHeight === 0
      ) {
        return;
      }

      try {
        ctx.drawImage(video, 0, 0, 16, 16);
        const { data } = ctx.getImageData(4, 4, 8, 8);
        const pixelCount = data.length / 4;
        if (pixelCount <= 0) return;

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        for (let i = 0; i < data.length; i += 4) {
          sumR += data[i];
          sumG += data[i + 1];
          sumB += data[i + 2];
        }

        const avgR = sumR / (pixelCount * 255);
        const avgG = sumG / (pixelCount * 255);
        const avgB = sumB / (pixelCount * 255);

        const luminance = THREE.MathUtils.clamp(
          0.2126 * avgR + 0.7152 * avgG + 0.0722 * avgB,
          0,
          1
        );

        // Clamp brightness to [0.65, 1.35] so dark frames never pitch black or blow out
        const brightness = THREE.MathUtils.clamp(0.65 + luminance * (1.35 - 0.65), 0.65, 1.35);

        // Normalize RGB channels so hue/warmth is preserved independently of luminance,
        // then keep 70% neutral white + 30% room tint to preserve true frame colors.
        const maxCh = Math.max(avgR, avgG, avgB, 1e-4);
        const normR = avgR / maxCh;
        const normG = avgG / maxCh;
        const normB = avgB / maxCh;

        estimateRef.current.brightness = brightness;
        estimateRef.current.tint.setRGB(
          0.7 + 0.3 * normR,
          0.7 + 0.3 * normG,
          0.7 + 0.3 * normB
        );
      } catch {
        // Ignore transient frame read errors while stream initializes
      }
    };

    const intervalId = window.setInterval(sample, sampleIntervalMs);
    return () => window.clearInterval(intervalId);
  }, [videoRef, sampleIntervalMs]);

  return estimateRef;
}
