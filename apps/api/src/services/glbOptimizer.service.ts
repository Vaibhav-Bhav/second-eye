import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { ApiError } from '../middleware/error.middleware';

export interface GlbOptimizeResult {
  buffer: Buffer;
  originalBytes: number;
  optimizedBytes: number;
  compressed: boolean;
}

/**
 * Validates that a buffer starts with the 4-byte binary glTF magic header ("glTF" = 0x67 0x6C 0x54 0x46)
 * and has at least a full 12-byte GLB header.
 */
export function validateGlbBuffer(buffer: Buffer): void {
  if (!buffer || buffer.length < 12) {
    throw new ApiError(400, 'INVALID_GLB', 'File is too small to be a valid .glb model.');
  }

  const isGltfMagic =
    buffer[0] === 0x67 &&
    buffer[1] === 0x6c &&
    buffer[2] === 0x54 &&
    buffer[3] === 0x46;

  if (!isGltfMagic) {
    throw new ApiError(400, 'INVALID_GLB', 'Invalid .glb file (missing glTF binary magic header).');
  }
}

/**
 * Compresses embedded textures inside a validated .glb buffer to WebP (max 1536x1536, q=84)
 * without simplifying, welding, or transforming mesh geometry so bounding boxes and VTO pivots
 * remain 100% unchanged. Falls back to the original buffer if compression fails.
 */
export async function optimizeGlbBuffer(inputBuffer: Buffer): Promise<GlbOptimizeResult> {
  validateGlbBuffer(inputBuffer);
  const originalBytes = inputBuffer.length;

  try {
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
    const document = await io.readBinary(new Uint8Array(inputBuffer));

    await document.transform(
      textureCompress({
        encoder: sharp,
        targetFormat: 'webp',
        resize: [1536, 1536],
        quality: 84,
      })
    );

    const outUint8 = await io.writeBinary(document);
    const optimizedBuffer = Buffer.from(outUint8);

    if (optimizedBuffer.length < originalBytes) {
      return {
        buffer: optimizedBuffer,
        originalBytes,
        optimizedBytes: optimizedBuffer.length,
        compressed: true,
      };
    }

    return {
      buffer: inputBuffer,
      originalBytes,
      optimizedBytes: originalBytes,
      compressed: false,
    };
  } catch (err) {
    console.warn('[glbOptimizer] Texture compression failed, keeping original .glb buffer:', err);
    return {
      buffer: inputBuffer,
      originalBytes,
      optimizedBytes: originalBytes,
      compressed: false,
    };
  }
}
