import { Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { GlassesModel } from './GlassesModel';
import { DEFAULT_MODEL_ROTATION_Y } from './modelUtils';
import { Transform3D } from '../ai/vtoMath';
import {
  useWebcamLightEstimate,
  type WebcamLightEstimate,
} from '../../hooks/useWebcamLightEstimate';

interface VtoCanvasProps {
  modelUrl: string;
  trackingRef: React.MutableRefObject<Transform3D>;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  modelRotationY?: number;
}

const ThreeCanvas = Canvas as any;
const HemisphereLight = 'hemisphereLight' as any;
const DirectionalLight = 'directionalLight' as any;

function AdaptiveVtoLights({
  lightEstimateRef,
}: {
  lightEstimateRef: React.MutableRefObject<WebcamLightEstimate>;
}) {
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);

  useFrame((_, delta) => {
    const { brightness, tint } = lightEstimateRef.current;
    const alpha = Math.min(1, delta * 4.5);

    if (keyLightRef.current) {
      const targetKey = 1.35 * brightness;
      keyLightRef.current.intensity += (targetKey - keyLightRef.current.intensity) * alpha;
      keyLightRef.current.color.lerp(tint, alpha);
    }

    if (hemiLightRef.current) {
      const targetHemi = 0.85 * brightness;
      hemiLightRef.current.intensity += (targetHemi - hemiLightRef.current.intensity) * alpha;
      hemiLightRef.current.color.lerp(tint, alpha);
    }

    if (fillLightRef.current) {
      const targetFill = 0.45 * brightness;
      fillLightRef.current.intensity += (targetFill - fillLightRef.current.intensity) * alpha;
      fillLightRef.current.color.lerp(tint, alpha);
    }

    if (rimLightRef.current) {
      const targetRim = 0.55 * brightness;
      rimLightRef.current.intensity += (targetRim - rimLightRef.current.intensity) * alpha;
    }
  });

  return (
    <>
      <HemisphereLight
        ref={hemiLightRef}
        color="#ffffff"
        groundColor="#d6b8a2"
        intensity={0.85}
      />
      <DirectionalLight ref={keyLightRef} position={[1.2, 2.2, 3.0]} intensity={1.35} />
      <DirectionalLight ref={fillLightRef} position={[-2.0, 0.4, 2.5]} intensity={0.45} />
      <DirectionalLight ref={rimLightRef} position={[0, 1.8, -3.0]} intensity={0.55} />
    </>
  );
}

export function VtoCanvas({
  modelUrl,
  trackingRef,
  videoRef,
  modelRotationY = DEFAULT_MODEL_ROTATION_Y,
}: VtoCanvasProps) {
  const lightEstimateRef = useWebcamLightEstimate(videoRef, 350);

  return (
    <ThreeCanvas
      // CRITICAL FIX: scaleX(-1) mirrors the canvas to perfectly match the webcam!
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        transform: 'scaleX(-1)',
      }}
      camera={{ position: [0, 0, 3], fov: 45 }}
      gl={{
        antialias: true,
        alpha: true,
        localClippingEnabled: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.12,
        outputColorSpace: THREE.SRGBColorSpace,
      }}
    >
      <AdaptiveVtoLights lightEstimateRef={lightEstimateRef} />

      {/* Procedural studio IBL (zero external HDRI fetch) for crisp acetate catchlights */}
      <Environment resolution={256} frames={1}>
        <Lightformer
          form="rect"
          intensity={1.6}
          position={[0, 4, 2]}
          scale={[6, 3, 1]}
          target={[0, 0, 0]}
          color="#ffffff"
        />
        <Lightformer
          form="rect"
          intensity={0.9}
          position={[-3, 1, 3]}
          scale={[2.5, 4, 1]}
          target={[0, 0, 0]}
          color="#ffffff"
        />
        <Lightformer
          form="rect"
          intensity={0.6}
          position={[3, 0.5, 3]}
          scale={[2.5, 4, 1]}
          target={[0, 0, 0]}
          color="#ffffff"
        />
        <Lightformer
          form="rect"
          intensity={1.0}
          position={[0, 2, -4]}
          scale={[5, 2, 1]}
          target={[0, 0, 0]}
          color="#ffffff"
        />
      </Environment>

      <Suspense fallback={null}>
        <GlassesModel
          modelUrl={modelUrl}
          trackingRef={trackingRef}
          modelRotationY={modelRotationY}
        />
      </Suspense>
    </ThreeCanvas>
  );
}
