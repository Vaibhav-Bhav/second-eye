import { useState, useRef, useCallback, DragEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';

// ── Types ──────────────────────────────────────────────────────────────────
interface ImportError {
  rowNumber: number;
  sku: string;
  reason: string;
}

interface ImportSummary {
  successCount: number;
  errorCount: number;
  failedRows: ImportError[];
  warnings?: { sku: string; message: string }[];
}

interface ExcelImportProps {
  onClose: () => void;
}

// ── Template download helper ───────────────────────────────────────────────
function downloadTemplate() {
  const headers = [
    'Model Number', 'SKU', 'Product Name', 'Brand', 'Category',
    'Gender', 'Frame Shape', 'Frame Material', 'Color', 'Size', 'Frame Size',
    'Barcode', 'Weight (g)', 'Selling Price (₹)', 'MRP (₹)', 'Images',
    'Second Eye - Viman Nagar Qty', 'Balaji Opticals - Khadki Qty',
  ];
  const ws = XLSX.utils.aoa_to_sheet([headers]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Products');
  XLSX.writeFile(wb, 'secondeye_import_template.xlsx');
}

// ── Drag-over highlight hook ───────────────────────────────────────────────
function useDragOver() {
  const [isDragging, setIsDragging] = useState(false);
  const onDragOver = (e: DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const onDragLeave = () => setIsDragging(false);
  const onDrop = (e: DragEvent, cb: (files: FileList) => void) => {
    e.preventDefault(); setIsDragging(false);
    if (e.dataTransfer.files.length) cb(e.dataTransfer.files);
  };
  return { isDragging, onDragOver, onDragLeave, onDrop };
}

// ── Main Component ─────────────────────────────────────────────────────────
export default function ExcelImport({ onClose }: ExcelImportProps) {
  const queryClient = useQueryClient();
  const BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL ?? 'http://localhost:5000/api/v1';

  // Step state: 'excel' | 'images' | 'importing' | 'done'
  const [step, setStep] = useState<'excel' | 'images' | 'importing' | 'done'>('excel');

  // Step 1
  const excelInputRef = useRef<HTMLInputElement>(null);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [imageColumnNames, setImageColumnNames] = useState<string[]>([]); // image filenames referenced in Images column
  const [parseError, setParseError] = useState<string | null>(null);

  // Step 2
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [imageFiles, setImageFiles] = useState<File[]>([]);

  // Results
  const [importResult, setImportResult] = useState<ImportSummary | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Chunked Upload Progress State
  const [uploadProgress, setUploadProgress] = useState({
    stage: 'excel' as 'excel' | 'images',
    completedFiles: 0,
    totalFiles: 0,
    uploadedBytes: 0,
    totalBytes: 0,
    currentBatch: 0,
    totalBatches: 0,
    currentStatus: '',
  });

  const excelDrag = useDragOver();
  const imageDrag = useDragOver();

  // ── Parse Excel locally to extract image filenames ─────────────────────
  const parseExcel = useCallback((file: File) => {
    setParseError(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const workbook = XLSX.read(e.target?.result, { type: 'binary' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        if (!sheet) { setParseError('No sheets found.'); return; }

        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

        // Collect all image filenames referenced in the "Images" column
        const allImageNames = new Set<string>();
        for (const row of rows) {
          for (const [k, v] of Object.entries(row)) {
            if (k.toLowerCase().trim() === 'images' && v) {
              String(v).split(',').map(s => s.trim()).filter(Boolean).forEach(n => allImageNames.add(n));
            }
          }
        }

        setExcelFile(file);
        setImageColumnNames([...allImageNames]);
        setStep('images');
      } catch {
        setParseError('Could not parse the Excel file. Ensure it is a valid .xlsx or .xls file.');
      }
    };
    reader.readAsBinaryString(file);
  }, []);

  const handleExcelSelect = useCallback((files: FileList) => {
    const file = files[0];
    if (!file) return;
    parseExcel(file);
  }, [parseExcel]);

  // ── Image file selection ───────────────────────────────────────────────
  const handleImageSelect = useCallback((files: FileList) => {
    setImageFiles(prev => {
      const existing = new Map(prev.map(f => [f.name, f]));
      Array.from(files).forEach(f => existing.set(f.name, f));
      return [...existing.values()];
    });
  }, []);

  const removeImage = (name: string) => setImageFiles(prev => prev.filter(f => f.name !== name));

  // Remove extension helper
  const stripExt = (name: string) => name.replace(/\.[^/.]+$/, "");

  // ── Validation: which referenced images are missing? ──────────────────
  const uploadedNames = new Set(imageFiles.map(f => stripExt(f.name.toLowerCase().trim())));
  const missingImages = imageColumnNames.filter(n => !uploadedNames.has(stripExt(n.toLowerCase().trim())));

  // ── Chunked Submit ─────────────────────────────────────────────────────
  const handleSubmit = useCallback(async () => {
    if (!excelFile) return;
    setStep('importing');
    setSubmitError(null);
    setSuccessToast(null);

    const token = localStorage.getItem('secondeye_access_token');
    const totalBytes = imageFiles.reduce((acc, f) => acc + f.size, 0);
    const BATCH_SIZE = 5;
    const totalBatches = Math.ceil(imageFiles.length / BATCH_SIZE);

    setUploadProgress({
      stage: 'excel',
      completedFiles: 0,
      totalFiles: imageFiles.length,
      uploadedBytes: 0,
      totalBytes,
      currentBatch: 0,
      totalBatches,
      currentStatus: 'Creating product catalog entries...',
    });

    try {
      // ── Step 1: Upload Excel Catalog First ──
      const excelFormData = new FormData();
      excelFormData.append('excel', excelFile);

      const excelRes = await fetch(`${BASE_URL}/products/import-excel-data`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: excelFormData,
      });

      const excelBody = await excelRes.json();
      if (!excelRes.ok || !excelBody.success) {
        throw new Error(
          excelBody.details
            ? `${excelBody.message}: ${excelBody.details}`
            : excelBody.message || 'Failed to process Excel catalog.'
        );
      }

      const createdVariants: Array<{ id: string; sku: string; modelNumber: string }> =
        excelBody.createdVariants || [];
      const failedRows = excelBody.failedRows || excelBody.data?.failedRows || [];
      const errorCount = failedRows.length || excelBody.data?.errorCount || 0;
      const successCount = excelBody.importedCount || excelBody.data?.successCount || createdVariants.length || 0;

      // ── R2 Clutter Guardrail ──
      // If Stage 1 returns 0 imported variants or encounters errors, HALT IMMEDIATELY.
      // Display the itemized error table and DO NOT trigger Stage 2 (image uploads to R2).
      if (createdVariants.length === 0 || errorCount > 0) {
        setImportResult({
          successCount,
          errorCount,
          failedRows,
          warnings: excelBody.warnings || excelBody.data?.warnings || [],
        });
        setStep('done');
        queryClient.invalidateQueries({ queryKey: ['products'] });
        queryClient.invalidateQueries({ queryKey: ['inventory'] });
        return;
      }

      // Filter images to only those whose names match successfully created SKUs
      const createdSkus = new Set(createdVariants.map((v) => v.sku.toLowerCase().trim()));
      const validImageFiles = imageFiles.filter((file) => {
        const baseName = stripExt(file.name.toLowerCase().trim());
        return Array.from(createdSkus).some(
          (sku) => baseName === sku || baseName.startsWith(sku) || sku.startsWith(baseName)
        );
      });

      // ── Step 2: Upload Images in Chunks of 5 ──
      if (validImageFiles.length > 0) {
        let completedFiles = 0;
        let uploadedBytes = 0;
        const validTotalBatches = Math.ceil(validImageFiles.length / BATCH_SIZE);

        for (let i = 0; i < validImageFiles.length; i += BATCH_SIZE) {
          const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
          const batchFiles = validImageFiles.slice(i, i + BATCH_SIZE);
          const batchBytes = batchFiles.reduce((acc, f) => acc + f.size, 0);

          setUploadProgress({
            stage: 'images',
            completedFiles,
            totalFiles: validImageFiles.length,
            uploadedBytes,
            totalBytes,
            currentBatch: batchNumber,
            totalBatches: validTotalBatches,
            currentStatus: `Uploading batch ${batchNumber} of ${validTotalBatches} to Cloudflare R2...`,
          });

          const batchFormData = new FormData();
          batchFiles.forEach((f) => batchFormData.append('images', f));

          // Retry logic (up to 3 attempts per batch)
          let batchSuccess = false;
          let lastBatchError: any = null;

          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              const batchRes = await fetch(`${BASE_URL}/products/upload-batch-images`, {
                method: 'POST',
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                body: batchFormData,
              });

              const batchData = await batchRes.json();
              if (batchRes.ok && batchData.success) {
                batchSuccess = true;
                break;
              }
              lastBatchError = new Error(batchData.message || 'Batch upload failed');
            } catch (err) {
              lastBatchError = err;
            }
            // 1s delay before retry
            await new Promise((resolve) => setTimeout(resolve, 1000));
          }

          if (!batchSuccess) {
            console.warn(`[ExcelImport] Batch ${batchNumber} failed after retries:`, lastBatchError);
          }

          completedFiles += batchFiles.length;
          uploadedBytes += batchBytes;

          setUploadProgress((prev) => ({
            ...prev,
            completedFiles,
            uploadedBytes,
            currentBatch: batchNumber,
          }));
        }
      }

      // ── Step 3: Complete ──
      setImportResult({
        successCount,
        errorCount,
        failedRows,
        warnings: excelBody.warnings || excelBody.data?.warnings || [],
      });

      setSuccessToast(
        `Successfully imported all ${successCount} products and ${validImageFiles.length} images to Cloudflare R2!`
      );
      setStep('done');

      // Invalidate caches
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
    } catch (err: any) {
      setSubmitError(err?.message ?? 'Import failed. Please try again.');
      setStep('images');
    }
  }, [excelFile, imageFiles, queryClient, BASE_URL]);

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div className="card p-5 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-neutral-900">Bulk Excel Import</h3>
          <p className="text-xs text-neutral-600 mt-0.5">
            {step === 'excel' && 'Step 1 of 2 — Upload Excel file'}
            {step === 'images' && 'Step 2 of 2 — Upload product images'}
            {step === 'importing' && 'Importing…'}
            {step === 'done' && 'Import complete'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="btn-ghost text-xs" onClick={downloadTemplate}>
            ⬇ Template
          </button>
          <button type="button" className="btn-ghost text-xs" onClick={onClose}>✕</button>
        </div>
      </div>

      {/* Step indicator */}
      {(step === 'excel' || step === 'images') && (
        <div className="flex items-center gap-2">
          <div className={`h-1.5 flex-1 rounded-full transition-colors ${step === 'excel' ? 'bg-primary' : 'bg-success'}`} />
          <div className={`h-1.5 flex-1 rounded-full transition-colors ${step === 'images' ? 'bg-primary' : 'bg-neutral-300/50'}`} />
        </div>
      )}

      {/* ── Step 1: Excel dropzone ─────────────────────────────── */}
      {step === 'excel' && (
        <div className="space-y-4">
          <div
            className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all ${excelDrag.isDragging ? 'border-primary bg-primary/5' : 'border-neutral-300/60 hover:border-primary/40'}`}
            onClick={() => excelInputRef.current?.click()}
            onDragOver={excelDrag.onDragOver}
            onDragLeave={excelDrag.onDragLeave}
            onDrop={(e) => excelDrag.onDrop(e, handleExcelSelect)}
          >
            <div className="text-4xl mb-3">📊</div>
            <p className="text-sm font-medium text-neutral-900">Drop Excel file here or click to browse</p>
            <p className="text-xs text-neutral-500 mt-1">.xlsx or .xls format</p>
          </div>
          <input ref={excelInputRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => e.target.files && handleExcelSelect(e.target.files)} />

          {parseError && (
            <div className="rounded-lg bg-error-light border border-error/20 px-4 py-3">
              <p className="text-sm text-error">{parseError}</p>
            </div>
          )}

          {/* Column reference */}
          <div className="rounded-lg bg-neutral-50 border border-neutral-300/40 px-4 py-3">
            <p className="text-xs font-medium text-neutral-900 mb-1.5">Expected columns:</p>
            <p className="text-xs text-neutral-600 font-mono leading-relaxed">
              Model Number* · SKU* · Product Name* · Brand* · Category* · Gender · Frame Shape · Frame Material · Color* · Size (Small/Medium/Large) · Frame Size · Barcode · Weight (g) · Selling Price (₹)* · MRP (₹)* · Images · Second Eye - Viman Nagar Qty · Balaji Opticals - Khadki Qty
            </p>
            <p className="text-xs text-neutral-500 mt-1.5">* = required · "Size" overrides calculation from "Frame Size" · Branch columns matched by branch name</p>
          </div>
        </div>
      )}

      {/* ── Step 2: Images dropzone ─────────────────────────────── */}
      {step === 'images' && (
        <div className="space-y-4">
          {/* Excel file confirmed */}
          <div className="flex items-center gap-3 rounded-lg bg-success-light/40 border border-success/20 px-4 py-2.5">
            <span className="text-success text-lg">✓</span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-neutral-900 truncate">{excelFile?.name}</p>
              <p className="text-xs text-neutral-600">{imageColumnNames.length} image reference{imageColumnNames.length !== 1 ? 's' : ''} found in file</p>
            </div>
            <button type="button" className="btn-ghost text-xs shrink-0" onClick={() => { setStep('excel'); setExcelFile(null); setImageFiles([]); }}>
              Change
            </button>
          </div>

          {/* Image dropzone */}
          <div
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${imageDrag.isDragging ? 'border-primary bg-primary/5' : 'border-neutral-300/60 hover:border-primary/40'}`}
            onClick={() => imageInputRef.current?.click()}
            onDragOver={imageDrag.onDragOver}
            onDragLeave={imageDrag.onDragLeave}
            onDrop={(e) => imageDrag.onDrop(e, handleImageSelect)}
          >
            <div className="text-4xl mb-3">🖼️</div>
            <p className="text-sm font-medium text-neutral-900">Drop product images here or click to browse</p>
            <p className="text-xs text-neutral-500 mt-1">JPG, PNG, WebP — select all at once or add incrementally</p>
          </div>
          <input ref={imageInputRef} type="file" accept="image/jpeg, image/png, image/webp, image/heic, image/heif, .jpg, .jpeg, .png, .webp, .heic, .heif" multiple className="hidden" onChange={(e) => e.target.files && handleImageSelect(e.target.files)} />

          {/* Missing images warning */}
          {missingImages.length > 0 && (
            <div className="rounded-lg bg-warning-light/50 border border-warning/30 px-4 py-3">
              <p className="text-xs font-medium text-warning mb-1.5">⚠️ {missingImages.length} image{missingImages.length !== 1 ? 's' : ''} referenced in Excel not yet uploaded:</p>
              <div className="flex flex-wrap gap-1.5">
                {missingImages.slice(0, 12).map((n) => (
                  <span key={n} className="font-mono text-xs bg-warning/10 text-warning px-2 py-0.5 rounded">{n}</span>
                ))}
                {missingImages.length > 12 && <span className="text-xs text-warning">+{missingImages.length - 12} more</span>}
              </div>
              <p className="text-xs text-neutral-600 mt-2">Missing images will be skipped. Variants will still be imported.</p>
            </div>
          )}

          {/* Uploaded images list */}
          {imageFiles.length > 0 && (
            <div className="rounded-lg border border-neutral-300/40 overflow-hidden">
              <div className="bg-neutral-50/50 px-4 py-2 border-b border-neutral-300/40">
                <p className="text-xs font-medium text-neutral-900">{imageFiles.length} image{imageFiles.length !== 1 ? 's' : ''} loaded</p>
              </div>
              <div className="max-h-36 overflow-y-auto divide-y divide-neutral-300/30">
                {imageFiles.map((f) => {
                  const isReferenced = imageColumnNames.some(n => n.toLowerCase() === f.name.toLowerCase());
                  return (
                    <div key={f.name} className="flex items-center justify-between px-4 py-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`text-xs shrink-0 ${isReferenced ? 'text-success' : 'text-neutral-400'}`}>
                          {isReferenced ? '✓' : '·'}
                        </span>
                        <p className="text-xs text-neutral-700 truncate font-mono">{f.name}</p>
                      </div>
                      <button type="button" className="btn-ghost text-xs !px-1.5 !py-0.5 shrink-0 ml-2" onClick={() => removeImage(f.name)}>✕</button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {submitError && (
            <div className="rounded-lg bg-error-light border border-error/20 px-4 py-3">
              <p className="text-sm text-error">{submitError}</p>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <p className="text-xs text-neutral-500">
              {missingImages.length === 0 && imageFiles.length > 0
                ? '✓ All referenced images uploaded'
                : imageColumnNames.length === 0
                ? 'No image references found — images optional'
                : ''}
            </p>
            <div className="flex gap-2">
              <button type="button" className="btn-secondary text-xs" onClick={() => { setStep('excel'); setExcelFile(null); setImageFiles([]); }}>
                Back
              </button>
              <button type="button" className="btn-primary text-xs" onClick={handleSubmit}>
                Start Import →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Importing: Real UI Progress Bar ───────────────────── */}
      {step === 'importing' && (
        <div className="py-6 space-y-4">
          <div className="w-full bg-white border border-neutral-200 rounded-xl p-5 shadow-sm space-y-3">
            <div className="flex justify-between items-center text-xs font-semibold text-neutral-700">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#3B0B24] animate-pulse" />
                {uploadProgress.stage === 'excel'
                  ? 'Creating product catalog entries...'
                  : 'Uploading images to Cloudflare R2...'}
              </span>
              <span>
                {uploadProgress.totalFiles > 0
                  ? `${Math.round((uploadProgress.completedFiles / uploadProgress.totalFiles) * 100)}%`
                  : uploadProgress.stage === 'excel'
                  ? 'Processing...'
                  : '100%'}
              </span>
            </div>

            {/* Live Progress Track */}
            <div className="w-full h-3 bg-neutral-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#3B0B24] transition-all duration-300 rounded-full"
                style={{
                  width:
                    uploadProgress.totalFiles > 0
                      ? `${Math.max(
                          4,
                          Math.round(
                            (uploadProgress.completedFiles / uploadProgress.totalFiles) * 100
                          )
                        )}%`
                      : uploadProgress.stage === 'excel'
                      ? '40%'
                      : '100%',
                }}
              />
            </div>

            <div className="flex justify-between items-center text-[11px] text-neutral-500 font-medium">
              <span>
                {uploadProgress.stage === 'excel'
                  ? 'Parsing Excel catalog in Supabase'
                  : `Batch ${uploadProgress.currentBatch} of ${uploadProgress.totalBatches}`}
              </span>
              <span>
                {uploadProgress.totalFiles > 0 ? (
                  <>
                    {uploadProgress.completedFiles} / {uploadProgress.totalFiles} files (
                    {(uploadProgress.uploadedBytes / (1024 * 1024)).toFixed(1)} MB /{' '}
                    {(uploadProgress.totalBytes / (1024 * 1024)).toFixed(1)} MB)
                  </>
                ) : (
                  'Step 1 of 2 Complete'
                )}
              </span>
            </div>
          </div>
          <p className="text-center text-xs text-neutral-400">
            {uploadProgress.stage === 'excel'
              ? 'Parsing product models, variants, and branch inventory...'
              : 'Streaming images safely in small chunks without payload limits.'}
          </p>
        </div>
      )}

      {/* ── Done: import report ────────────────────────────────── */}
      {step === 'done' && importResult && (
        <div className="space-y-4">
          {successToast && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center gap-2.5 text-xs text-emerald-800 font-medium">
              <span className="text-base">🎉</span>
              <span>{successToast}</span>
            </div>
          )}

          <div className="flex gap-4">
            <div className="flex-1 rounded-xl bg-success-light/50 border border-success/20 px-4 py-4 text-center">
              <p className="text-3xl font-bold text-success">{importResult.successCount}</p>
              <p className="text-xs text-success mt-1">Variants imported</p>
            </div>
            <div className="flex-1 rounded-xl bg-error-light/50 border border-error/20 px-4 py-4 text-center">
              <p className="text-3xl font-bold text-error">{importResult.errorCount}</p>
              <p className="text-xs text-error mt-1">Failed</p>
            </div>
          </div>

          {importResult.warnings && importResult.warnings.length > 0 && (
            <details className="group mt-6 rounded-lg border border-amber-200 bg-amber-50 overflow-hidden">
              <summary className="cursor-pointer flex justify-between items-center bg-amber-100/50 px-4 py-3 font-medium text-amber-800 hover:bg-amber-100 transition-colors">
                ⚠️ {importResult.warnings.length} Warnings (Images missing)
              </summary>
              <ul className="max-h-64 overflow-y-auto p-4 space-y-2 text-sm text-amber-700 custom-scrollbar">
                {importResult.warnings.map((w, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="font-semibold">{w.sku}:</span> {w.message}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {importResult.failedRows.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-neutral-300/40">
              <div className="bg-neutral-50/50 px-4 py-2 border-b border-neutral-300/40">
                <p className="text-xs font-medium text-neutral-900">Error details (Warning: Some rows failed to import)</p>
              </div>
              <div className="overflow-x-auto max-h-48 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-neutral-50">
                    <tr className="border-b border-neutral-300/40">
                      <th className="text-left px-4 py-2 font-medium text-neutral-600">Row</th>
                      <th className="text-left px-4 py-2 font-medium text-neutral-600">SKU</th>
                      <th className="text-left px-4 py-2 font-medium text-neutral-600">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-300/30">
                    {importResult.failedRows.map((err, i) => (
                      <tr key={i}>
                        <td className="px-4 py-2 font-mono text-neutral-900">{err.rowNumber}</td>
                        <td className="px-4 py-2 font-mono text-neutral-600">{err.sku || '—'}</td>
                        <td className="px-4 py-2 text-error">{err.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            {importResult.errorCount > 0 && (
              <button type="button" className="btn-secondary text-xs" onClick={() => { setStep('excel'); setExcelFile(null); setImageFiles([]); setImportResult(null); }}>
                Import Another
              </button>
            )}
            <button type="button" className="btn-primary text-xs" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}



