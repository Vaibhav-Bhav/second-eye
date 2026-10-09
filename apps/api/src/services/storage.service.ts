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
    folder: 'products' | 'prescriptions' | 'invoices' | 'misc',
    fileName: string,
    buffer: Buffer,
    contentType: string
  ): Promise<string> {
    const key = `${folder}/${Date.now()}-${fileName.replace(/\s+/g, '_')}`;

    await r2Client.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      })
    );

    const publicDomain = (process.env.R2_PUBLIC_DOMAIN || '').replace(/\/+$/, '');
    return `${publicDomain}/${key}`;
  }

  /**
   * Alias for uploadBuffer (matches StorageService.uploadFile)
   */
  public static async uploadFile(
    folder: 'products' | 'prescriptions' | 'invoices' | 'misc',
    fileName: string,
    buffer: Buffer,
    contentType: string
  ): Promise<string> {
    return this.uploadBuffer(folder, fileName, buffer, contentType);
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
        const publicDomain = (process.env.R2_PUBLIC_DOMAIN || '').replace(/\/+$/, '');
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
