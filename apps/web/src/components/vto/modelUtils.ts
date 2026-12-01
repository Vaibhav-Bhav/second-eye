import * as THREE from 'three';

export const DEFAULT_MODEL_ROTATION_Y = 0;

/**
 * Clones a GLTF eyewear scene, clamps overly matte Tripo PBR materials so
 * acetate frames catch studio reflections naturally, rotates around Y (default
 * 0 when .glb already faces +Z), and updates world matrices.
 */
export function prepareEyewearScene(
  scene: THREE.Object3D,
  modelRotationY: number = DEFAULT_MODEL_ROTATION_Y,
  polishMaterials: boolean = true
): THREE.Group {
  const clone = scene.clone(true);

  if (polishMaterials) {
    clone.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;

      const polishMaterial = (mat: THREE.Material): THREE.Material => {
        const std = mat as THREE.MeshStandardMaterial;
        if (typeof std.roughness === 'number' && std.roughness > 0.7) {
          const clonedMat = std.clone();
          clonedMat.roughness = 0.35;
          clonedMat.envMapIntensity = 1.1;
          return clonedMat;
        }
        return mat;
      };

      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(polishMaterial)
        : polishMaterial(mesh.material);
    });
  }

  const rotatedGroup = new THREE.Group();
  rotatedGroup.rotation.y = modelRotationY;
  rotatedGroup.add(clone);
  rotatedGroup.updateMatrixWorld(true);
  return rotatedGroup;
}

/**
 * VTO-only post-process: gently flares temple arms outward behind the hinges
 * so digitized frames fit naturally over real ears/temples during live try-on
 * without altering the 3D product gallery model.
 */
export function flareVtoTemples(
  rotatedGroup: THREE.Group,
  flareFactor: number = 0.18
): void {
  rotatedGroup.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(rotatedGroup);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  if (size.x <= 0 || size.z <= 0) return;

  const hingeZ = box.max.z - size.z * 0.22;
  const zSpan = Math.max(hingeZ - box.min.z, 1e-5);
  const halfWidth = size.x * 0.5;
  const v = new THREE.Vector3();
  const invMeshWorld = new THREE.Matrix4();

  rotatedGroup.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;

    mesh.geometry = mesh.geometry.clone();
    const posAttr = mesh.geometry.getAttribute('position');
    if (!posAttr) return;

    invMeshWorld.copy(mesh.matrixWorld).invert();

    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
      const dx = v.x - center.x;

      if (v.z < hingeZ && Math.abs(dx) > size.x * 0.18) {
        const t = THREE.MathUtils.clamp((hingeZ - v.z) / zSpan, 0, 1);
        v.x += Math.sign(dx) * t * halfWidth * flareFactor;
        v.applyMatrix4(invMeshWorld);
        posAttr.setXYZ(i, v.x, v.y, v.z);
      }
    }

    posAttr.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  });
}
