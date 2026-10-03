import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF, Center } from '@react-three/drei';
import * as THREE from 'three';
import { Transform3D } from '../ai/vtoMath';

interface GlassesModelProps {
    modelUrl: string;
    trackingRef: React.MutableRefObject<Transform3D>;
}

export function GlassesModel({ modelUrl, trackingRef }: GlassesModelProps) {
    const { scene } = useGLTF(modelUrl);
    const groupRef = useRef<THREE.Group>(null);
    const { viewport } = useThree();

    // Reusable scratch objects so useFrame doesn't allocate on every frame.
    const scratch = useMemo(
        () => ({
            matrix: new THREE.Matrix4(),
            quaternion: new THREE.Quaternion(),
            decomposedPosition: new THREE.Vector3(),
            decomposedScale: new THREE.Vector3(),
            targetPosition: new THREE.Vector3(),
            targetScale: new THREE.Vector3(),
        }),
        []
    );

    useFrame(() => {
        const group = groupRef.current;
        if (!group) return;

        const data = trackingRef.current;
        group.visible = data.visible;
        if (!data.visible) return;

        // Position / scale: plain lerp is fine here - these aren't rotations,
        // so there's no gimbal-lock or shortest-path concern.
        scratch.targetPosition.set(
            data.position[0] * (viewport.width / 2),
            data.position[1] * (viewport.height / 2),
            data.position[2]
        );
        group.position.lerp(scratch.targetPosition, 0.35);

        scratch.targetScale.set(data.scale[0], data.scale[1], data.scale[2]);
        group.scale.lerp(scratch.targetScale, 0.35);

        // Rotation: decompose MediaPipe's head-pose matrix into a quaternion and
        // SLERP toward it. This is the piece that actually fixes the gimbal
        // lock / 360-spin problem - slerping a quaternion always takes the
        // shortest path and never has a singularity, unlike lerping three
        // independent Euler angles.
        if (data.rotationMatrix) {
            scratch.matrix.fromArray(data.rotationMatrix);
            scratch.matrix.decompose(scratch.decomposedPosition, scratch.quaternion, scratch.decomposedScale);
            group.quaternion.slerp(scratch.quaternion, 0.35);
        }
    });

    const Group = 'group' as any;
    const Primitive = 'primitive' as any;

    return (
        <Group ref={groupRef} visible={false}>

            {/* APPLY NUDGES HERE: This group is outside <Center>, so it actually moves! */}
            {/* [X: Left/Right, Y: Up/Down, Z: Forward/Backward] */}
            <Group position={[0, 0, -0.5]}>

                <Center>
                    {/* I noticed in your screenshot Claude changed this back to [0, 0, 0]. 
              Keep whatever rotation is currently keeping the glasses upright! */}
                    <Group rotation={[0, 0, 0]}>
                        <Primitive object={scene} position={[0, -1.5, -3.6]} scale={[1, 1, 1.5]} />
                    </Group>
                </Center>

            </Group>

        </Group>
    );
}