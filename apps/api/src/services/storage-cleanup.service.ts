import { supabaseAdmin } from '../config/supabase';
import { StorageService } from './storage.service';

/**
 * StorageCleanupService
 * Automatically monitors `deleted_storage_files` and purges matching files from Cloudflare R2
 * whenever product images, prescription images, or other media records are deleted in Supabase.
 */
export class StorageCleanupService {
  private static intervalId: NodeJS.Timeout | null = null;
  private static isProcessing = false;

  public static async processDeletedFiles(): Promise<number> {
    if (this.isProcessing) return 0;
    this.isProcessing = true;

    try {
      const { data: records, error } = await supabaseAdmin
        .from('deleted_storage_files')
        .select('id, file_url')
        .is('processed_at', null)
        .limit(50);

      if (error || !records || records.length === 0) {
        return 0;
      }

      let processedCount = 0;

      for (const record of records) {
        try {
          if (record.file_url) {
            await StorageService.deleteFile(record.file_url);
          }

          await supabaseAdmin
            .from('deleted_storage_files')
            .update({ processed_at: new Date().toISOString() })
            .eq('id', record.id);

          processedCount++;
        } catch (err: any) {
          console.warn(`[StorageCleanup] Failed to delete file from R2 (${record.file_url}):`, err?.message || err);
          await supabaseAdmin
            .from('deleted_storage_files')
            .update({ error: String(err?.message || err), processed_at: new Date().toISOString() })
            .eq('id', record.id);
        }
      }

      return processedCount;
    } catch (err) {
      console.error('[StorageCleanup] Unexpected error in cleanup sweep:', err);
      return 0;
    } finally {
      this.isProcessing = false;
    }
  }

  public static startPolling(intervalMs = 10000): void {
    if (this.intervalId) return;
    // Initial run immediately
    this.processDeletedFiles().catch((e) => console.error('[StorageCleanup] Initial sweep failed:', e));
    this.intervalId = setInterval(() => {
      this.processDeletedFiles().catch((e) => console.error('[StorageCleanup] Periodic sweep failed:', e));
    }, intervalMs);
  }

  public static stopPolling(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}
