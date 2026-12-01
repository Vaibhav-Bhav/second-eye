import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';

const r2Client = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
  },
});

export class StorageService {
  /**
   * Upload buffer to Cloudflare R2 and return the public URL
   */
  public static async uploadBuffer(
    folder: 'products' | 'prescriptions' | 'invoices' | 'misc' | string,
    fileName: string,
    buffer: Buffer,
    contentType: string,
    subfolder?: string
  ): Promise<string> {
    const cleanFileName = fileName.replace(/\s+/g, '_').replace(/^\/+/, '');
    const cleanSubfolder = subfolder ? subfolder.replace(/^\/+|\/+$/g, '').trim() : '';
    const key = cleanSubfolder
      ? `${folder}/${cleanSubfolder}/${cleanFileName}`
      : `${folder}/${cleanFileName}`;

    await r2Client.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      })
    );

    const publicDomain = (process.env.R2_PUBLIC_DOMAIN || 'https://assets.secondeye.in').replace(/\/+$/, '');
    return `${publicDomain}/${key}`;
  }

  /**
   * Dedicated helper for product images with model subfolder:
   * products/${modelNumber}/${fileName}
   */
  public static async uploadProductImage(
    buffer: Buffer,
    fileName: string,
    contentType: string,
    modelNumber?: string
  ): Promise<string> {
    const cleanModel = (modelNumber || 'general').replace(/[^a-zA-Z0-9_-]/g, '').trim() || 'general';
    return this.uploadBuffer('products', fileName, buffer, contentType, cleanModel);
  }

  /**
   * Dedicated helper for product review images:
   * reviews/${productId}/${timestamp}-${cleanName}
   */
  public static async uploadReviewImage(
    fileBuffer: Buffer,
    fileName: string,
    contentType: string,
    productId: string
  ): Promise<string> {
    const cleanName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
    const cleanProductId = (productId || 'general').replace(/[^a-zA-Z0-9_-]/g, '').trim() || 'general';
    const key = `reviews/${cleanProductId}/${Date.now()}-${cleanName}`;

    await r2Client.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: key,
        Body: fileBuffer,
        ContentType: contentType,
      })
    );

    const publicDomain = (process.env.R2_PUBLIC_DOMAIN || 'https://assets.secondeye.in').replace(/\/+$/, '');
    return `${publicDomain}/${key}`;
  }

  public async uploadReviewImage(
    fileBuffer: Buffer,
    fileName: string,
    contentType: string,
    productId: string
  ): Promise<string> {
    return StorageService.uploadReviewImage(fileBuffer, fileName, contentType, productId);
  }

  /**
   * Alias for uploadBuffer (matches StorageService.uploadFile)
   */
  public static async uploadFile(
    folder: 'products' | 'prescriptions' | 'invoices' | 'misc' | string,
    fileName: string,
    buffer: Buffer,
    contentType: string,
    subfolder?: string
  ): Promise<string> {
    return this.uploadBuffer(folder, fileName, buffer, contentType, subfolder);
  }

  /**
   * Upload an optimized 3D .glb model for a product variant to R2 under
   * models-3d/<sanitizedSku>.glb with long-lived immutable caching, returning
   * the public URL with a ?v=<timestamp> cache-buster.
   */
  public static async uploadVariantModel3D(buffer: Buffer, sku: string): Promise<string> {
    const sanitizedSku =
      (sku || 'model')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'model';

    const key = `models-3d/${sanitizedSku}.glb`;

    await r2Client.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: key,
        Body: buffer,
        ContentType: 'model/gltf-binary',
        CacheControl: 'public, max-age=31536000, immutable',
      })
    );

    const publicDomain = (process.env.R2_PUBLIC_DOMAIN || 'https://assets.secondeye.in').replace(/\/+$/, '');
    return `${publicDomain}/${key}?v=${Date.now()}`;
  }

  /**
   * Delete a variant 3D model from R2 by public URL or key (stripping ?v=...).
   */
  public static async deleteVariantModel3D(publicUrl: string): Promise<void> {
    if (!publicUrl) return;
    let key = publicUrl.split('?')[0];
    try {
      if (key.startsWith('http://') || key.startsWith('https://')) {
        const parsed = new URL(key);
        key = parsed.pathname.replace(/^\/+/, '');
      } else {
        const publicDomain = (process.env.R2_PUBLIC_DOMAIN || 'https://assets.secondeye.in').replace(/\/+$/, '');
        if (publicDomain && key.startsWith(publicDomain)) {
          key = key.slice(publicDomain.length).replace(/^\/+/, '');
        }
      }
    } catch {
      // fallback to raw key
    }

    key = key.replace(/^\/+/, '');
    if (!key.startsWith('models-3d/')) return;

    await r2Client.send(
      new DeleteObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: key,
      })
    );
  }

  /**
   * Delete object from R2 by key or full URL
   */
  public static async deleteFile(fileUrlOrKey: string): Promise<void> {
    if (!fileUrlOrKey) return;
    let key = fileUrlOrKey;
    try {
      if (key.startsWith('http://') || key.startsWith('https://')) {
        const parsed = new URL(key);
        key = parsed.pathname.replace(/^\/+/, '');
      } else {
        const publicDomain = (process.env.R2_PUBLIC_DOMAIN || 'https://assets.secondeye.in').replace(/\/+$/, '');
        if (publicDomain && key.startsWith(publicDomain)) {
          key = key.slice(publicDomain.length).replace(/^\/+/, '');
        }
      }
    } catch {
      // fallback
    }
    key = key.replace(/^\/+/, '');
    if (!key) return;

    await r2Client.send(
      new DeleteObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: key,
      })
    );
  }
}
