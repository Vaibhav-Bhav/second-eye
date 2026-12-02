import { Component, Suspense, useMemo, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import {
  Bounds,
  Center,
  ContactShadows,
  Environment,
  Lightformer,
  OrbitControls,
  useGLTF,
} from '@react-three/drei';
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

/**
 * Forgiving soft-satin material pass for PDP 3D inspection only: preserves true
 * basecolor, dampens metallic/gloss washout, softens noisy AI normal maps, and
 * disables self-shadowing along thin rims without affecting VTO materials.
 */
function refinePdpMaterial(mat: THREE.Material): THREE.Material {
  const std = mat as THREE.MeshStandardMaterial;
  const isStandard = Boolean((std as any).isMeshStandardMaterial);
  const isPhysical = Boolean((std as any).isMeshPhysicalMaterial);
  if (!isStandard && !isPhysical) return mat;

  const cloned = std.clone();

  if (cloned.map) {
    cloned.map.colorSpace = THREE.SRGBColorSpace;
    cloned.map.needsUpdate = true;
    cloned.metalness = Math.min(cloned.metalness ?? 0, 0.08);
  }

  cloned.envMapIntensity = 0.4;

  if (isPhysical) {
    (cloned as THREE.MeshPhysicalMaterial).clearcoat = 0;
  }

  const rawRoughness = typeof cloned.roughness === 'number' ? cloned.roughness : 0.52;
  if (!cloned.roughnessMap && rawRoughness > 0.75) {
    cloned.roughness = 0.52;
  } else {
    cloned.roughness = THREE.MathUtils.clamp(rawRoughness, 0.48, 0.62);
  }

  if (cloned.normalMap) {
    cloned.normalScale.set(0.15, 0.15);
    cloned.normalMap.colorSpace = THREE.NoColorSpace;
    cloned.normalMap.needsUpdate = true;
  }

  cloned.needsUpdate = true;
  return cloned;
}

function FrameMesh({
  url,
  modelRotationY = DEFAULT_MODEL_ROTATION_Y,
}: {
  url: string;
  modelRotationY?: number;
}) {
  const { scene } = useGLTF(url);

  // Rotate by modelRotationY (default 0 for +Z-facing .glb exports) with raw
  // materials intact, apply PDP-only soft-satin refinement, and normalize to ~0.16m
  // so Bounds, ContactShadows, and OrbitControls distances behave consistently.
  const normalizedScene = useMemo(() => {
    const rotated = prepareEyewearScene(scene, modelRotationY, false);

    rotated.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.receiveShadow = false;
      if (mesh.material) {
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map(refinePdpMaterial)
          : refinePdpMaterial(mesh.material);
      }
    });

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
const HemisphereLight = 'hemisphereLight' as any;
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
      <ThreeCanvas
        dpr={[1, 2]}
        camera={{ position: [0, 0.05, 0.35], fov: 35 }}
        gl={{
          antialias: true,
          alpha: true,
          toneMapping: THREE.NeutralToneMapping,
          toneMappingExposure: 1.0,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
      >
        <AmbientLight intensity={0.65} color="#ffffff" />
        <HemisphereLight args={['#ffffff', '#e5e5e5', 0.55]} />
        <DirectionalLight position={[1.5, 3, 4]} intensity={0.75} color="#ffffff" />
        <DirectionalLight position={[-2.5, 1.5, 2.5]} intensity={0.45} color="#ffffff" />
        <DirectionalLight position={[0, 1.2, -3.5]} intensity={0.35} color="#ffffff" />

        <Suspense fallback={null}>
          {/* Gentle diffused light-tent IBL for even illumination and true product color */}
          <EnvironmentErrorBoundary>
            <Environment resolution={128} frames={1}>
              <Lightformer
                form="rect"
                position={[0, 5, 0]}
                rotation={[Math.PI / 2, 0, 0]}
                scale={[12, 12, 1]}
                intensity={0.65}
                color="#ffffff"
              />
              <Lightformer
                form="rect"
                position={[0, 1, 5]}
                target={[0, 0, 0]}
                scale={[12, 8, 1]}
                intensity={0.55}
                color="#fafaf8"
              />
              <Lightformer
                form="rect"
                position={[-5, 1, 0]}
                target={[0, 0, 0]}
                scale={[10, 8, 1]}
                intensity={0.5}
                color="#ffffff"
              />
              <Lightformer
                form="rect"
                position={[5, 1, 0]}
                target={[0, 0, 0]}
                scale={[10, 8, 1]}
                intensity={0.5}
                color="#ffffff"
              />
              <Lightformer
                form="rect"
                position={[0, 1, -5]}
                target={[0, 0, 0]}
                scale={[12, 8, 1]}
                intensity={0.5}
                color="#f5f5f5"
              />
            </Environment>
          </EnvironmentErrorBoundary>
          <Bounds fit clip observe margin={1.25}>
            <FrameMesh url={modelUrl} modelRotationY={modelRotationY} />
          </Bounds>
          <ContactShadows position={[0, -0.04, 0]} opacity={0.22} scale={0.4} blur={2.5} />
        </Suspense>

        <OrbitControls
          makeDefault
          enablePan={false}
          enableZoom={true}
          minDistance={0.24}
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
