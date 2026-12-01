import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';

interface VariantModelRow {
  id: string;
  productId: string;
  productName: string;
  modelNumber: string;
  sku: string;
  color: string;
  frameSize: string | null;
  model3dUrl: string | null;
  updatedAt: string | null;
}

interface Models3DResponse {
  variants: VariantModelRow[];
  summary: {
    total: number;
    withModel: number;
    missingModel: number;
  };
}

interface UploadModelResponse {
  model3dUrl: string;
  updatedVariantIds: string[];
  originalBytes: number;
  optimizedBytes: number;
  compressed: boolean;
}

type StatusFilter = 'all' | 'missing' | 'live';

interface BulkItem {
  id: string;
  file: File;
  matchedVariantId: string | null;
  manualSearch: string;
  uploadState: 'pending' | 'uploading' | 'done' | 'skipped' | 'error';
  resultText?: string;
  errorText?: string;
}

const WEB_BASE_URL = (import.meta.env.VITE_WEB_URL || 'https://secondeye.in').replace(/\/+$/, '');

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function normalizeSkuFromFilename(filename: string): string {
  return filename.replace(/\.glb$/i, '').trim().toLowerCase();
}

export default function Models3D() {
  const { user } = useAuth();
  const isOwner = user?.role === 'Owner';
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Single upload modal state
  const [singleTarget, setSingleTarget] = useState<VariantModelRow | null>(null);
  const [singleFile, setSingleFile] = useState<File | null>(null);
  const [singleApplyAllSizes, setSingleApplyAllSizes] = useState(true);
  const [singleUploading, setSingleUploading] = useState(false);
  const [singleError, setSingleError] = useState<string | null>(null);
  const [lastUploadBanner, setLastUploadBanner] = useState<string | null>(null);
  const singleFileInputRef = useRef<HTMLInputElement | null>(null);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<VariantModelRow | null>(null);
  const [deleteAllSizes, setDeleteAllSizes] = useState(true);
  const [deleting, setDeleting] = useState(false);

  // Bulk upload modal state
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkItems, setBulkItems] = useState<BulkItem[]>([]);
  const [bulkApplyAllSizes, setBulkApplyAllSizes] = useState(true);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkDoneCount, setBulkDoneCount] = useState(0);
  const [bulkDragActive, setBulkDragActive] = useState(false);
  const bulkInputRef = useRef<HTMLInputElement | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-models-3d'],
    queryFn: () => apiClient.get<Models3DResponse>('/products/admin/models-3d'),
  });

  const variants = data?.variants ?? [];
  const summary = data?.summary ?? {
    total: variants.length,
    withModel: variants.filter((v) => Boolean(v.model3dUrl)).length,
    missingModel: variants.filter((v) => !v.model3dUrl).length,
  };

  const skuLookup = useMemo(() => {
    const map = new Map<string, VariantModelRow>();
    for (const v of variants) {
      if (v.sku) map.set(v.sku.trim().toLowerCase(), v);
    }
    return map;
  }, [variants]);

  const variantById = useMemo(() => {
    const map = new Map<string, VariantModelRow>();
    for (const v of variants) map.set(v.id, v);
    return map;
  }, [variants]);

  const getSiblingSizes = (target: VariantModelRow) => {
    const targetColor = target.color.trim().toLowerCase();
    return variants.filter(
      (v) => v.productId === target.productId && v.color.trim().toLowerCase() === targetColor
    );
  };

  const filteredVariants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return variants.filter((v) => {
      if (statusFilter === 'missing' && v.model3dUrl) return false;
      if (statusFilter === 'live' && !v.model3dUrl) return false;
      if (!q) return true;
      return (
        v.sku.toLowerCase().includes(q) ||
        v.modelNumber.toLowerCase().includes(q) ||
        v.productName.toLowerCase().includes(q) ||
        v.color.toLowerCase().includes(q)
      );
    });
  }, [variants, statusFilter, search]);

  /* ----- Single upload handlers ----- */
  const openSingleUpload = (variant: VariantModelRow) => {
    setSingleTarget(variant);
    setSingleFile(null);
    setSingleApplyAllSizes(true);
    setSingleError(null);
  };

  const closeSingleUpload = () => {
    if (singleUploading) return;
    setSingleTarget(null);
    setSingleFile(null);
    setSingleError(null);
  };

  const handleSingleUploadSubmit = async () => {
    if (!singleTarget || !singleFile) return;
    setSingleUploading(true);
    setSingleError(null);

    try {
      const formData = new FormData();
      formData.append('file', singleFile);
      formData.append('applyToAllSizes', String(singleApplyAllSizes));

      const res = await apiClient.post<UploadModelResponse>(
        `/products/variants/${singleTarget.id}/model-3d`,
        formData
      );

      const savings = res.compressed
        ? `${formatBytes(res.originalBytes)} → ${formatBytes(res.optimizedBytes)}`
        : `${formatBytes(res.optimizedBytes)} (uncompressed)`;
      setLastUploadBanner(
        `Uploaded ${singleTarget.sku} (${savings}) across ${res.updatedVariantIds.length} variant(s).`
      );
      await queryClient.invalidateQueries({ queryKey: ['admin-models-3d'] });
      setSingleTarget(null);
      setSingleFile(null);
    } catch (err: any) {
      setSingleError(err?.message || 'Upload failed.');
    } finally {
      setSingleUploading(false);
    }
  };

  /* ----- Delete handlers ----- */
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.delete(
        `/products/variants/${deleteTarget.id}/model-3d?allSizes=${deleteAllSizes ? 'true' : 'false'}`
      );
      setLastUploadBanner(`Removed 3D model from ${deleteTarget.sku}.`);
      await queryClient.invalidateQueries({ queryKey: ['admin-models-3d'] });
      setDeleteTarget(null);
    } catch (err: any) {
      alert(err?.message || 'Failed to remove 3D model.');
    } finally {
      setDeleting(false);
    }
  };

  /* ----- Bulk upload handlers ----- */
  const addBulkFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const glbFiles = Array.from(fileList).filter((f) => f.name.toLowerCase().endsWith('.glb'));
    if (glbFiles.length === 0) {
      alert('Please select .glb files.');
      return;
    }

    const nextItems: BulkItem[] = glbFiles.map((file) => {
      const cleanSku = normalizeSkuFromFilename(file.name);
      const matched = skuLookup.get(cleanSku) ?? null;
      return {
        id: crypto.randomUUID(),
        file,
        matchedVariantId: matched ? matched.id : null,
        manualSearch: '',
        uploadState: 'pending',
      };
    });

    setBulkItems((prev) => [...prev, ...nextItems]);
  };

  const uploadableBulkCount = bulkItems.filter(
    (item) => item.matchedVariantId && item.uploadState !== 'done'
  ).length;

  const handleStartBulkUpload = async () => {
    if (bulkRunning) return;
    setBulkRunning(true);
    setBulkDoneCount(0);

    const queue = bulkItems.filter((item) => item.uploadState !== 'done');
    let processed = 0;

    for (const item of queue) {
      if (!item.matchedVariantId) {
        setBulkItems((prev) =>
          prev.map((row) => (row.id === item.id ? { ...row, uploadState: 'skipped' } : row))
        );
        processed++;
        setBulkDoneCount(processed);
        continue;
      }

      setBulkItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, uploadState: 'uploading', errorText: undefined } : row
        )
      );

      try {
        const formData = new FormData();
        formData.append('file', item.file);
        formData.append('applyToAllSizes', String(bulkApplyAllSizes));

        const res = await apiClient.post<UploadModelResponse>(
          `/products/variants/${item.matchedVariantId}/model-3d`,
          formData
        );

        const summaryText = res.compressed
          ? `Done (${formatBytes(res.originalBytes)} → ${formatBytes(res.optimizedBytes)})`
          : `Done (${formatBytes(res.optimizedBytes)})`;

        setBulkItems((prev) =>
          prev.map((row) =>
            row.id === item.id
              ? { ...row, uploadState: 'done', resultText: summaryText }
              : row
          )
        );
      } catch (err: any) {
        setBulkItems((prev) =>
          prev.map((row) =>
            row.id === item.id
              ? { ...row, uploadState: 'error', errorText: err?.message || 'Upload failed' }
              : row
          )
        );
      }

      processed++;
      setBulkDoneCount(processed);
    }

    await queryClient.invalidateQueries({ queryKey: ['admin-models-3d'] });
    setBulkRunning(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 font-display">3D Models</h2>
          <p className="text-xs text-neutral-600 mt-0.5">
            Upload, compress (WebP), and manage Tripo `.glb` models across product variants for 360° View &amp; Virtual Try-On.
          </p>
        </div>
        {isOwner && (
          <button
            type="button"
            onClick={() => {
              setBulkItems([]);
              setBulkDoneCount(0);
              setBulkOpen(true);
            }}
            className="btn-primary text-sm"
          >
            + Bulk Upload .glb
          </button>
        )}
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-4">
          <p className="text-xs font-medium text-neutral-600">Total Variants</p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">{summary.total}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-medium text-neutral-600">Live 3D Models</p>
          <p className="text-2xl font-bold text-success mt-1">{summary.withModel}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-medium text-neutral-600">Missing 3D Models</p>
          <p className="text-2xl font-bold text-warning mt-1">{summary.missingModel}</p>
        </div>
      </div>

      {lastUploadBanner && (
        <div className="flex items-center justify-between rounded-lg border border-success/30 bg-success-light px-4 py-2.5 text-sm text-success">
          <span>{lastUploadBanner}</span>
          <button
            type="button"
            onClick={() => setLastUploadBanner(null)}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="card p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'all', label: `All (${summary.total})` },
              { key: 'missing', label: `Missing 3D (${summary.missingModel})` },
              { key: 'live', label: `Has 3D (${summary.withModel})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === tab.key
                  ? 'bg-primary text-white'
                  : 'bg-neutral-50 text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="w-full md:w-80">
          <input
            type="text"
            className="input text-sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by SKU, model #, name, or color..."
          />
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="p-10 text-center text-sm text-neutral-600">Loading variants…</div>
        ) : error ? (
          <div className="p-10 text-center text-sm text-error">
            {(error as Error)?.message || 'Failed to load 3D model catalog.'}
          </div>
        ) : filteredVariants.length === 0 ? (
          <div className="p-10 text-center text-sm text-neutral-600">
            No variants match your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-neutral-300/40 bg-neutral-50/70 text-xs font-semibold uppercase tracking-wider text-neutral-600">
                <tr>
                  <th className="px-4 py-3">Model #</th>
                  <th className="px-4 py-3">Product Name</th>
                  <th className="px-4 py-3">Color</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">3D Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {filteredVariants.map((variant) => {
                  const hasModel = Boolean(variant.model3dUrl);
                  return (
                    <tr key={variant.id} className="hover:bg-neutral-50/50">
                      <td className="px-4 py-3 font-mono text-xs text-neutral-700 whitespace-nowrap">
                        {variant.modelNumber}
                      </td>
                      <td className="px-4 py-3 font-medium text-neutral-900">
                        {variant.productName}
                      </td>
                      <td className="px-4 py-3 text-neutral-700">{variant.color}</td>
                      <td className="px-4 py-3 text-neutral-600">{variant.frameSize || '—'}</td>
                      <td className="px-4 py-3 font-mono text-xs text-neutral-800 whitespace-nowrap">
                        {variant.sku}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {hasModel ? (
                          <span className="badge-success">Live</span>
                        ) : (
                          <span className="badge-warning">Missing</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={!isOwner}
                            onClick={() => openSingleUpload(variant)}
                            title={!isOwner ? 'Owner access required to upload 3D models' : undefined}
                            className="btn-secondary !px-2.5 !py-1.5 text-xs"
                          >
                            {hasModel ? 'Replace .glb' : 'Upload .glb'}
                          </button>

                          {hasModel && (
                            <a
                              href={`${WEB_BASE_URL}/virtual-try-on?variantId=${variant.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-ghost !px-2.5 !py-1.5 text-xs text-primary"
                            >
                              Test VTO ↗
                            </a>
                          )}

                          {hasModel && isOwner && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteAllSizes(true);
                                setDeleteTarget(variant);
                              }}
                              className="btn-ghost !px-2.5 !py-1.5 text-xs text-error hover:bg-error-light"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Single Upload Modal */}
      {singleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="card w-full max-w-md p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-neutral-900">
                  {singleTarget.model3dUrl ? 'Replace 3D Model' : 'Upload 3D Model'}
                </h3>
                <p className="text-xs text-neutral-600 mt-0.5">
                  {singleTarget.productName} • {singleTarget.color} ({singleTarget.sku})
                </p>
              </div>
              <button
                type="button"
                onClick={closeSingleUpload}
                className="text-neutral-500 hover:text-neutral-900 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div
                onClick={() => singleFileInputRef.current?.click()}
                className="cursor-pointer rounded-xl border-2 border-dashed border-neutral-300 bg-neutral-50/60 p-5 text-center hover:border-primary transition-colors"
              >
                <input
                  ref={singleFileInputRef}
                  type="file"
                  accept=".glb"
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0] ?? null;
                    setSingleFile(picked);
                    setSingleError(null);
                  }}
                />
                {singleFile ? (
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-neutral-900">{singleFile.name}</p>
                    <p className="text-xs text-neutral-600">{formatBytes(singleFile.size)}</p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-neutral-800">Click to choose a .glb file</p>
                    <p className="text-xs text-neutral-500">
                      Max 20 MB • Embedded textures auto-optimized to WebP
                    </p>
                  </div>
                )}
              </div>

              {(() => {
                const siblings = getSiblingSizes(singleTarget);
                return (
                  <label className="flex items-start gap-2.5 text-xs text-neutral-700 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5 rounded border-neutral-300 text-primary focus:ring-primary"
                      checked={singleApplyAllSizes}
                      onChange={(e) => setSingleApplyAllSizes(e.target.checked)}
                    />
                    <span>
                      Apply to all sizes of this color
                      {siblings.length > 1 && (
                        <span className="text-neutral-500">
                          {' '}
                          ({siblings.length} sizes:{' '}
                          {siblings.map((s) => s.frameSize || s.sku).join(', ')})
                        </span>
                      )}
                    </span>
                  </label>
                );
              })()}

              {singleError && (
                <div className="rounded-lg bg-error-light border border-error/20 px-3 py-2 text-xs text-error">
                  {singleError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closeSingleUpload}
                disabled={singleUploading}
                className="btn-secondary text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSingleUploadSubmit}
                disabled={!singleFile || singleUploading}
                className="btn-primary text-xs"
              >
                {singleUploading ? 'Optimizing & Uploading…' : 'Upload Model'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="card w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-bold text-neutral-900">Remove 3D Model?</h3>
            <p className="text-sm text-neutral-600">
              This will clear <span className="font-mono text-xs">model_3d_url</span> for{' '}
              <span className="font-semibold text-neutral-900">{deleteTarget.sku}</span> and delete
              the file from Cloudflare R2 if no other variant references it.
            </p>

            {getSiblingSizes(deleteTarget).length > 1 && (
              <label className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                <input
                  type="checkbox"
                  className="rounded border-neutral-300 text-primary focus:ring-primary"
                  checked={deleteAllSizes}
                  onChange={(e) => setDeleteAllSizes(e.target.checked)}
                />
                <span>Also remove from other sizes of {deleteTarget.color}</span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="btn-secondary text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="btn-danger text-xs"
              >
                {deleting ? 'Removing…' : 'Remove 3D Model'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Upload Modal */}
      {bulkOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="card w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-neutral-300/40 px-6 py-4">
              <div>
                <h3 className="text-lg font-bold text-neutral-900">Bulk Upload .glb Models</h3>
                <p className="text-xs text-neutral-600">
                  Name files as <span className="font-mono">&lt;SKU&gt;.glb</span> (e.g.{' '}
                  <span className="font-mono">M-5026-50-140-C5.glb</span>) for instant SKU matching.
                </p>
              </div>
              <button
                type="button"
                disabled={bulkRunning}
                onClick={() => setBulkOpen(false)}
                className="text-neutral-500 hover:text-neutral-900 text-sm font-bold disabled:opacity-40"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setBulkDragActive(true);
                }}
                onDragLeave={() => setBulkDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setBulkDragActive(false);
                  if (!bulkRunning) addBulkFiles(e.dataTransfer.files);
                }}
                onClick={() => !bulkRunning && bulkInputRef.current?.click()}
                className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                  bulkDragActive
                    ? 'border-primary bg-primary/5'
                    : 'border-neutral-300 bg-neutral-50/60 hover:border-primary'
                }`}
              >
                <input
                  ref={bulkInputRef}
                  type="file"
                  accept=".glb"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    addBulkFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <p className="text-sm font-semibold text-neutral-900">
                  Drag &amp; drop multiple .glb files here, or click to browse
                </p>
                <p className="text-xs text-neutral-500 mt-1">
                  Uploaded sequentially (1 file at a time) with automatic WebP texture compression.
                </p>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-neutral-800 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={bulkRunning}
                  className="rounded border-neutral-300 text-primary focus:ring-primary"
                  checked={bulkApplyAllSizes}
                  onChange={(e) => setBulkApplyAllSizes(e.target.checked)}
                />
                <span>Apply each model to all sizes (S/M/L) of the same product &amp; color</span>
              </label>

              {bulkRunning || bulkDoneCount > 0 ? (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-neutral-600">
                    <span>{bulkRunning ? 'Uploading models sequentially…' : 'Batch complete'}</span>
                    <span>
                      {bulkDoneCount} / {bulkItems.length}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-neutral-100 overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-300"
                      style={{
                        width: `${
                          bulkItems.length > 0 ? Math.round((bulkDoneCount / bulkItems.length) * 100) : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              ) : null}

              {bulkItems.length > 0 && (
                <div className="border border-neutral-300/40 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-50 border-b border-neutral-300/40 text-neutral-600 uppercase">
                      <tr>
                        <th className="px-3 py-2.5">File</th>
                        <th className="px-3 py-2.5">Match</th>
                        <th className="px-3 py-2.5">Target Variant</th>
                        <th className="px-3 py-2.5">Upload Status</th>
                        <th className="px-3 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-300/30">
                      {bulkItems.map((item) => {
                        const matched = item.matchedVariantId
                          ? variantById.get(item.matchedVariantId) ?? null
                          : null;
                        const isOverwrite = Boolean(matched?.model3dUrl);
                        const manualFilter = item.manualSearch.trim().toLowerCase();
                        const selectableVariants = manualFilter
                          ? variants.filter(
                              (v) =>
                                v.sku.toLowerCase().includes(manualFilter) ||
                                v.modelNumber.toLowerCase().includes(manualFilter) ||
                                v.productName.toLowerCase().includes(manualFilter) ||
                                v.color.toLowerCase().includes(manualFilter)
                            )
                          : variants;

                        return (
                          <tr key={item.id}>
                            <td className="px-3 py-2.5 font-mono text-neutral-900">
                              <div>{item.file.name}</div>
                              <div className="text-[11px] text-neutral-500">
                                {formatBytes(item.file.size)}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {!matched ? (
                                <span className="badge-error">Unmatched</span>
                              ) : isOverwrite ? (
                                <span className="badge-warning">Overwrite</span>
                              ) : (
                                <span className="badge-success">Matched</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 min-w-[260px]">
                              {matched ? (
                                <div className="flex items-center justify-between gap-2">
                                  <div>
                                    <div className="font-medium text-neutral-900">
                                      {matched.productName} • {matched.color}
                                      {matched.frameSize ? ` (${matched.frameSize})` : ''}
                                    </div>
                                    <div className="font-mono text-[11px] text-neutral-500">
                                      {matched.modelNumber} • {matched.sku}
                                    </div>
                                  </div>
                                  {!bulkRunning && item.uploadState === 'pending' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setBulkItems((prev) =>
                                          prev.map((r) =>
                                            r.id === item.id ? { ...r, matchedVariantId: null } : r
                                          )
                                        )
                                      }
                                      className="text-[11px] text-neutral-500 hover:text-neutral-900 underline"
                                    >
                                      Change
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <input
                                    type="text"
                                    disabled={bulkRunning}
                                    value={item.manualSearch}
                                    onChange={(e) =>
                                      setBulkItems((prev) =>
                                        prev.map((r) =>
                                          r.id === item.id ? { ...r, manualSearch: e.target.value } : r
                                        )
                                      )
                                    }
                                    placeholder="Filter SKU / model..."
                                    className="input !py-1 text-xs"
                                  />
                                  <select
                                    disabled={bulkRunning}
                                    value={item.matchedVariantId ?? ''}
                                    onChange={(e) =>
                                      setBulkItems((prev) =>
                                        prev.map((r) =>
                                          r.id === item.id
                                            ? { ...r, matchedVariantId: e.target.value || null }
                                            : r
                                        )
                                      )
                                    }
                                    className="input !py-1 text-xs"
                                  >
                                    <option value="">Skip (unmapped)</option>
                                    {selectableVariants.slice(0, 100).map((v) => (
                                      <option key={v.id} value={v.id}>
                                        {v.sku} — {v.productName} ({v.color}
                                        {v.frameSize ? ` / ${v.frameSize}` : ''})
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {item.uploadState === 'pending' && (
                                <span className="text-neutral-500">Pending</span>
                              )}
                              {item.uploadState === 'uploading' && (
                                <span className="text-primary font-medium animate-pulse">
                                  Optimizing &amp; Uploading…
                                </span>
                              )}
                              {item.uploadState === 'done' && (
                                <span className="text-success font-medium">{item.resultText}</span>
                              )}
                              {item.uploadState === 'skipped' && (
                                <span className="text-neutral-500">Skipped</span>
                              )}
                              {item.uploadState === 'error' && (
                                <span className="text-error font-medium">{item.errorText}</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              {!bulkRunning && item.uploadState !== 'uploading' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setBulkItems((prev) => prev.filter((r) => r.id !== item.id))
                                  }
                                  className="text-neutral-500 hover:text-error"
                                >
                                  Remove
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-neutral-300/40 px-6 py-4 bg-neutral-50/40">
              <span className="text-xs text-neutral-600">
                {uploadableBulkCount} matched file(s) ready to upload
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={bulkRunning}
                  onClick={() => setBulkOpen(false)}
                  className="btn-secondary text-xs"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={bulkRunning || uploadableBulkCount === 0}
                  onClick={handleStartBulkUpload}
                  className="btn-primary text-xs"
                >
                  {bulkRunning ? 'Uploading…' : `Start Upload (${uploadableBulkCount})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
