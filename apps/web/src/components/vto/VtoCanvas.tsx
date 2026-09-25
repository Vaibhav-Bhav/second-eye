import { Canvas } from '@react-three/fiber';
import { GlassesModel } from './GlassesModel';
import { Transform3D } from '../ai/vtoMath';

interface VtoCanvasProps {
  modelUrl: string;
  trackingRef: React.MutableRefObject<Transform3D>;
}

export function VtoCanvas({ modelUrl, trackingRef }: VtoCanvasProps) {
  return (
    <Canvas
      // CRITICAL FIX: scaleX(-1) mirrors the canvas to perfectly match the webcam!
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', transform: 'scaleX(-1)' }}
      camera={{ position: [0, 0, 3], fov: 45 }}
      gl={{ alpha: true, antialias: true }}
    >
      <ambientLight intensity={1.0} />
      <directionalLight position={[0, 4, 5]} intensity={1.5} />
      <GlassesModel modelUrl={modelUrl} trackingRef={trackingRef} />
    </Canvas>
  );
}