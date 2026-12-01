import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { Transform3D } from '../ai/vtoMath';
import { DEFAULT_MODEL_ROTATION_Y, flareVtoTemples, prepareEyewearScene } from './modelUtils';

interface GlassesModelProps {
  modelUrl: string;
  trackingRef: React.MutableRefObject<Transform3D>;
  /** Y-axis rotation applied before measuring/centering. Defaults to DEFAULT_MODEL_ROTATION_Y (0). */
  modelRotationY?: number;
  /** Fraction of frame depth (from front +Z) kept visible before clipping rear ear-hook bends. */
  templeVisibleRatio?: number;
}

export function GlassesModel({
  modelUrl,
  trackingRef,
  modelRotationY = DEFAULT_MODEL_ROTATION_Y,
  templeVisibleRatio = 0.67,
}: GlassesModelProps) {
  const { scene } = useGLTF(modelUrl);
  const groupRef = useRef<THREE.Group>(null);
  const { viewport } = useThree();

  // Rotate the cloned scene (keeping raw PBR parameters intact so VTO material tuning
  // can inspect original roughness/metalness), measure pre-flare front width for unitScale,
  // flare rear temples, polish acetate/metallic PBR materials, and bind clipping plane.
  const {
    rotatedScene,
    unitScale,
    offsetX,
    offsetY,
    offsetZ,
    localClipPlane,
    worldClipPlane,
  } = useMemo(() => {
    const rotatedGroup = prepareEyewearScene(scene, modelRotationY, false);
    const preFlareBox = new THREE.Box3().setFromObject(rotatedGroup);
    const preFlareSize = new THREE.Vector3();
    preFlareBox.getSize(preFlareSize);
    const scale = preFlareSize.x > 0 ? 1 / preFlareSize.x : 1;

    flareVtoTemples(rotatedGroup, 0.18);
    rotatedGroup.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(rotatedGroup);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const pivotOffsetX = -center.x;
    const pivotOffsetY = -(center.y + size.y * 0.20);
    const pivotOffsetZ = -(box.max.z - size.z * 0.06);

    const localCutZ = (box.max.z - size.z * templeVisibleRatio + pivotOffsetZ) * scale;
    const clipPlaneLocal = new THREE.Plane(new THREE.Vector3(0, 0, 1), -localCutZ);
    const clipPlaneWorld = new THREE.Plane();

    const configureMaterial = (mat: THREE.Material): THREE.Material => {
      const std = mat as THREE.MeshStandardMaterial;
      const isStandard = Boolean((std as any).isMeshStandardMaterial);
      const isPhysical = Boolean((std as any).isMeshPhysicalMaterial);

      if (!isStandard && !isPhysical) {
        const cloned = mat.clone();
        cloned.depthTest = true;
        cloned.clippingPlanes = [clipPlaneWorld];
        cloned.clipShadows = true;
        cloned.needsUpdate = true;
        return cloned;
      }

      const metalness = typeof std.metalness === 'number' ? std.metalness : 0;
      const isNonTransparentFrame =
        !std.transparent && std.opacity >= 0.99 && metalness <= 0.4;

      // Upgrade opaque acetate/frame materials to MeshPhysicalMaterial for subtle clearcoat sheen;
      // preserve all maps, doubleSided / side settings, and existing PBR properties.
      let targetMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
      if (isPhysical) {
        targetMat = (std as THREE.MeshPhysicalMaterial).clone();
      } else if (isNonTransparentFrame) {
        const phys = new THREE.MeshPhysicalMaterial();
        THREE.MeshStandardMaterial.prototype.copy.call(phys, std);
        phys.clearcoat = 0.35;
        phys.clearcoatRoughness = 0.22;
        targetMat = phys;
      } else {
        targetMat = std.clone();
      }

      if (targetMat.roughness > 0.72 && !targetMat.roughnessMap) {
        targetMat.roughness = 0.38;
      }

      targetMat.envMapIntensity = metalness > 0.4 ? 1.3 : 1.15;

      if (targetMat.map) {
        targetMat.map.colorSpace = THREE.SRGBColorSpace;
        targetMat.map.needsUpdate = true;
      }

      targetMat.depthTest = true;
      targetMat.clippingPlanes = [clipPlaneWorld];
      targetMat.clipShadows = true;
      targetMat.needsUpdate = true;
      return targetMat;
    };

    rotatedGroup.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.renderOrder = 1;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(configureMaterial);
      } else if (mesh.material) {
        mesh.material = configureMaterial(mesh.material);
      }
    });

    return {
      rotatedScene: rotatedGroup,
      unitScale: scale,
      offsetX: pivotOffsetX,
      offsetY: pivotOffsetY,
      offsetZ: pivotOffsetZ,
      localClipPlane: clipPlaneLocal,
      worldClipPlane: clipPlaneWorld,
    };
  }, [scene, modelRotationY, templeVisibleRatio]);

  // Reusable scratch objects so useFrame doesn't allocate on every frame.
  const scratch = useMemo(
    () => ({
      matrix: new THREE.Matrix4(),
      quaternion: new THREE.Quaternion(),
      decomposedPosition: new THREE.Vector3(),
      decomposedScale: new THREE.Vector3(),
      targetPosition: new THREE.Vector3(),
      targetScale: new THREE.Vector3(),
      tempAxis: new THREE.Vector3(),
    }),
    []
  );

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;

    const data = trackingRef.current;
    group.visible = data.visible;
    if (!data.visible) return;

    // Rotation: decompose MediaPipe's head-pose matrix into a quaternion and
    // SLERP toward it to avoid gimbal lock / 360-spin artifacts. Also compute
    // yaw foreshortening compensation from the X-axis projection onto XY.
    let yawScaleCompensation = 1;
    if (data.rotationMatrix) {
      scratch.matrix.fromArray(data.rotationMatrix);
      scratch.matrix.decompose(scratch.decomposedPosition, scratch.quaternion, scratch.decomposedScale);
      group.quaternion.slerp(scratch.quaternion, 0.35);

      scratch.tempAxis.set(1, 0, 0).applyQuaternion(scratch.quaternion);
      const xyProjection = Math.hypot(scratch.tempAxis.x, scratch.tempAxis.y);
      yawScaleCompensation = 1 / Math.max(xyProjection, 0.55);
    }

    // Convert NDC position and viewport-width fraction into Three.js world space.
    const targetX = (data.position[0] * viewport.width) / 2;
    const targetY = (data.position[1] * viewport.height) / 2;
    const targetWorldWidth = data.scale[0] * viewport.width * yawScaleCompensation;

    scratch.targetPosition.set(targetX, targetY, data.position[2]);
    group.position.lerp(scratch.targetPosition, 0.35);

    scratch.targetScale.set(targetWorldWidth, targetWorldWidth, targetWorldWidth);
    group.scale.lerp(scratch.targetScale, 0.35);

    group.updateMatrixWorld();
    worldClipPlane.copy(localClipPlane).applyMatrix4(group.matrixWorld);
  });

  const Group = 'group' as any;
  const Mesh = 'mesh' as any;
  const SphereGeometry = 'sphereGeometry' as any;
  const MeshBasicMaterial = 'meshBasicMaterial' as any;
  const Primitive = 'primitive' as any;

  return (
    <Group ref={groupRef} visible={false}>
      {/* Invisible depth-only head occluder in normalized 1-unit frame-width space */}
      <Mesh position={[0, 0.04, -0.52]} scale={[0.45, 0.62, 0.50]} renderOrder={-1}>
        <SphereGeometry args={[1, 32, 24]} />
        <MeshBasicMaterial colorWrite={false} depthWrite={true} />
      </Mesh>

      <Group scale={[unitScale, unitScale, unitScale]} rotation={[-0.08, 0, 0]}>
        <Group position={[offsetX, offsetY, offsetZ]}>
          <Primitive object={rotatedScene} />
        </Group>
      </Group>
    </Group>
  );
}
