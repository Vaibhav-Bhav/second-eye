import { Canvas } from '@react-three/fiber';
import { GlassesModel } from './GlassesModel';
import { Transform3D } from '../ai/vtoMath';

interface VtoCanvasProps {
  modelUrl: string;
  trackingRef: React.MutableRefObject<Transform3D>;
}

const ThreeCanvas = Canvas as any;
const AmbientLight = 'ambientLight' as any;
const DirectionalLight = 'directionalLight' as any;

export function VtoCanvas({ modelUrl, trackingRef }: VtoCanvasProps) {
  return (
    <ThreeCanvas
      // CRITICAL FIX: scaleX(-1) mirrors the canvas to perfectly match the webcam!
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', transform: 'scaleX(-1)' }}
      camera={{ position: [0, 0, 3], fov: 45 }}
      gl={{ alpha: true, antialias: true }}
    >
      <AmbientLight intensity={1.0} />
      <DirectionalLight position={[0, 4, 5]} intensity={1.5} />
      <GlassesModel modelUrl={modelUrl} trackingRef={trackingRef} />
    </ThreeCanvas>
  );
}