import { Component, Suspense, useMemo, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { Bounds, Center, ContactShadows, Environment, OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { DEFAULT_MODEL_ROTATION_Y, prepareEyewearScene } from '../vto/modelUtils';

class EnvironmentErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function FrameMesh({
  url,
  modelRotationY = DEFAULT_MODEL_ROTATION_Y,
}: {
  url: string;
  modelRotationY?: number;
}) {
  const { scene } = useGLTF(url);

  // Rotate by modelRotationY (default 0 for +Z-facing .glb exports),
  // polish matte Tripo materials, then normalize to ~0.16m so Bounds,
  // ContactShadows, and OrbitControls distances behave consistently.
  const normalizedScene = useMemo(() => {
    const rotated = prepareEyewearScene(scene, modelRotationY);

    const box = new THREE.Box3().setFromObject(rotated);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim > 0) {
      rotated.scale.setScalar(0.16 / maxDim);
    }
    return rotated;
  }, [scene, modelRotationY]);

  const Primitive = 'primitive' as any;

  return (
    <Center>
      <Primitive object={normalizedScene} />
    </Center>
  );
}

const ThreeCanvas = Canvas as any;
const AmbientLight = 'ambientLight' as any;
const DirectionalLight = 'directionalLight' as any;

export function Product3DViewer({
  modelUrl,
  modelRotationY = DEFAULT_MODEL_ROTATION_Y,
}: {
  modelUrl: string;
  modelRotationY?: number;
}) {
  return (
    <div className="relative w-full h-full min-h-[260px] lg:min-h-[420px] bg-[#f8f9fa] rounded-xl overflow-hidden">
      <ThreeCanvas dpr={[1, 2]} camera={{ position: [0, 0.05, 0.35], fov: 35 }}>
        <AmbientLight intensity={0.7} />
        <DirectionalLight position={[5, 5, 5]} intensity={1.1} />
        <DirectionalLight position={[-4, 2, -4]} intensity={0.4} />

        <Suspense fallback={null}>
          <EnvironmentErrorBoundary>
            <Environment preset="studio" />
          </EnvironmentErrorBoundary>
          <Bounds fit clip observe margin={1.25}>
            <FrameMesh url={modelUrl} modelRotationY={modelRotationY} />
          </Bounds>
          <ContactShadows position={[0, -0.04, 0]} opacity={0.25} scale={0.4} blur={2} />
        </Suspense>

        <OrbitControls
          makeDefault
          enablePan={false}
          enableZoom={true}
          minDistance={0.18}
          maxDistance={0.6}
          autoRotate
          autoRotateSpeed={1.5}
        />
      </ThreeCanvas>

      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs text-white backdrop-blur-sm whitespace-nowrap">
        Drag to rotate • Scroll to zoom
      </div>
    </div>
  );
}

export default Product3DViewer;
