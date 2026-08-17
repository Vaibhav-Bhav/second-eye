import { useState, useRef, useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../lib/api-client';
import * as XLSX from 'xlsx';

// ── Column mapping ──────────────────────────────────────────────────────
// Expected column headers in the Excel file (case-insensitive match).
// Maps spreadsheet column → productSchema field.
const PRODUCT_COLUMNS = {
  'product name': 'productName',
  'model number': 'modelNumber',
  'category': 'categoryName',        // resolved to categoryId at import time
  'brand': 'brandName',              // resolved to brandId at import time
  'frame shape': 'frameShape',
  'frame material': 'frameMaterial',
  'gender': 'gender',
  'featured': 'isFeatured',
  'description': 'description',
} as const;

const VARIANT_COLUMNS = {
  'color': 'color',
  'frame size': 'frameSize',
  'sku': 'sku',
  'selling price': 'sellingPrice',
  'mrp': 'mrp',
  'weight': 'weight',
  'barcode': 'barcode',
} as const;

// ── Validation ──────────────────────────────────────────────────────────
interface RowError {
  row: number;
  field: string;
  message: string;
}

interface ParsedProduct {
  rowNumber: number;
  product: {
    productName: string;
    modelNumber: string;
    categoryName: string;
    brandName: string;
    frameShape: string;
    frameMaterial?: string;
    gender?: string;
    isFeatured?: boolean;
    description?: string;
  };
  variant: {
    color: string;
    frameSize?: string;
    sku: string;
    sellingPrice: number;
    mrp: number;
    weight?: number;
    barcode?: string;
  };
  errors: RowError[];
}

function validateRow(row: Record<string, unknown>, rowNumber: number): ParsedProduct {
  const errors: RowError[] = [];

  const getString = (key: string): string => {
    const val = row[key];
    return val != null ? String(val).trim() : '';
  };

  const getNumber = (key: string): number => {
    const val = row[key];
    const num = Number(val);
    return isNaN(num) ? 0 : num;
  };

  const productName = getString('productName');
  const modelNumber = getString('modelNumber');
  const categoryName = getString('categoryName');
  const brandName = getString('brandName');
  const frameShape = getString('frameShape');
  const color = getString('color');
  const sku = getString('sku');
  const sellingPrice = getNumber('sellingPrice');
  const mrp = getNumber('mrp');

  // Required field checks
  if (!productName) errors.push({ row: rowNumber, field: 'Product Name', message: 'Required' });
  if (!modelNumber) errors.push({ row: rowNumber, field: 'Model Number', message: 'Required' });
  if (!categoryName) errors.push({ row: rowNumber, field: 'Category', message: 'Required' });
  if (!brandName) errors.push({ row: rowNumber, field: 'Brand', message: 'Required' });
  if (!frameShape) errors.push({ row: rowNumber, field: 'Frame Shape', message: 'Required' });
  if (!color) errors.push({ row: rowNumber, field: 'Color', message: 'Required' });
  if (!sku) errors.push({ row: rowNumber, field: 'SKU', message: 'Required' });
  if (sellingPrice <= 0) errors.push({ row: rowNumber, field: 'Selling Price', message: 'Must be > 0' });
  if (mrp <= 0) errors.push({ row: rowNumber, field: 'MRP', message: 'Must be > 0' });
  if (mrp > 0 && sellingPrice > 0 && mrp < sellingPrice) {
    errors.push({ row: rowNumber, field: 'MRP', message: 'Must be ≥ selling price' });
  }

  const genderRaw = getString('gender');
  const validGenders = ['Men', 'Women', 'Unisex', 'Kids'];
  const gender = validGenders.find(g => g.toLowerCase() === genderRaw.toLowerCase());
  if (genderRaw && !gender) {
    errors.push({ row: rowNumber, field: 'Gender', message: `Must be one of: ${validGenders.join(', ')}` });
  }

  return {
    rowNumber,
    product: {
      productName,
      modelNumber,
      categoryName,
      brandName,
      frameShape,
      frameMaterial: getString('frameMaterial') || undefined,
      gender: gender ?? 'Unisex',
      isFeatured: getString('isFeatured').toLowerCase() === 'true' || getString('isFeatured') === '1',
      description: getString('description') || undefined,
    },
    variant: {
      color,
      frameSize: getString('frameSize') || undefined,
      sku,
      sellingPrice,
      mrp,
      weight: getNumber('weight') || undefined,
      barcode: getString('barcode') || undefined,
    },
    errors,
  };
}

// ── Component ───────────────────────────────────────────────────────────

interface ExcelImportProps {
  onClose: () => void;
}

// TODO(PM-006.3): Template download deferred to next round — upload+validate+import ships first.

export default function ExcelImport({ onClose }: ExcelImportProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parsedRows, setParsedRows] = useState<ParsedProduct[]>([]);
  const [importState, setImportState] = useState<'idle' | 'parsed' | 'importing' | 'done'>('idle');
  const [importResults, setImportResults] = useState<{ succeeded: number; failed: { row: number; error: string }[] }>({ succeeded: 0, failed: [] });
  const [parseError, setParseError] = useState<string | null>(null);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = event.target?.result;
        const workbook = XLSX.read(data, { type: 'binary' });
        const sheetName = workbook.SheetNames[0];
        if (!sheetName) {
          setParseError('No sheets found in the Excel file.');
          return;
        }

        const sheet = workbook.Sheets[sheetName];
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

        if (jsonRows.length === 0) {
          setParseError('The sheet is empty — no data rows found.');
          return;
        }

        // Map column headers to internal field names
        const allMappings = { ...PRODUCT_COLUMNS, ...VARIANT_COLUMNS };
        const mapped = jsonRows.map((row, i) => {
          const normalised: Record<string, unknown> = {};
          for (const [rawKey, value] of Object.entries(row)) {
            const lowerKey = rawKey.toLowerCase().trim();
            const mappedKey = allMappings[lowerKey as keyof typeof allMappings];
            if (mappedKey) {
              normalised[mappedKey] = value;
            }
          }
          return validateRow(normalised, i + 2); // +2: 1-indexed + header row
        });

        setParsedRows(mapped);
        setImportState('parsed');
      } catch {
        setParseError('Could not parse the file. Make sure it is a valid .xlsx or .xls file.');
      }
    };
    reader.readAsBinaryString(file);
  }, []);

  const validRows = parsedRows.filter(r => r.errors.length === 0);
  const errorRows = parsedRows.filter(r => r.errors.length > 0);

  const handleImport = useCallback(async () => {
    setImportState('importing');
    const results: { succeeded: number; failed: { row: number; error: string }[] } = { succeeded: 0, failed: [] };

    for (const row of validRows) {
      try {
        await apiClient.post('/products', {
          ...row.product,
          variants: [row.variant],
        });
        results.succeeded++;
      } catch (err) {
        results.failed.push({
          row: row.rowNumber,
          error: err instanceof Error ? err.message : 'Unknown error',
        });
      }
    }

    setImportResults(results);
    setImportState('done');
    if (results.succeeded > 0) {
      queryClient.invalidateQueries({ queryKey: ['products'] });
    }
  }, [validRows, queryClient]);

  return (
    <div className="card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-neutral-900">Import Products from Excel</h3>
        <button type="button" className="btn-ghost text-xs" onClick={onClose}>
          ✕ Close
        </button>
      </div>

      {/* File upload */}
      {importState === 'idle' && (
        <div className="space-y-3">
          <div
            className="border-2 border-dashed border-neutral-300/60 rounded-lg p-8 text-center cursor-pointer hover:border-primary/40 transition-colors"
            onClick={() => fileInputRef.current?.click()}
          >
            <div className="text-3xl mb-2">📄</div>
            <p className="text-sm text-neutral-900 font-medium">
              Click to upload an Excel file
            </p>
            <p className="text-xs text-neutral-600 mt-1">
              .xlsx or .xls — first sheet will be used
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={handleFileSelect}
          />

          <div className="rounded-lg bg-neutral-50 border border-neutral-300/40 px-4 py-3">
            <p className="text-xs font-medium text-neutral-900 mb-1.5">Expected columns:</p>
            <p className="text-xs text-neutral-600">
              Product Name*, Model Number*, Category*, Brand*, Frame Shape*, Color*, SKU*,
              Selling Price*, MRP*, Gender, Frame Material, Frame Size, Weight, Barcode,
              Featured, Description
            </p>
            <p className="text-xs text-neutral-600 mt-1">* = required</p>
          </div>

          {parseError && (
            <div className="rounded-lg bg-error-light border border-error/20 px-4 py-3">
              <p className="text-sm text-error">{parseError}</p>
            </div>
          )}
        </div>
      )}

      {/* Validation results */}
      {importState === 'parsed' && (
        <div className="space-y-4">
          <div className="flex gap-4">
            <div className="flex-1 rounded-lg bg-success-light/50 border border-success/20 px-4 py-3 text-center">
              <p className="text-2xl font-bold text-success">{validRows.length}</p>
              <p className="text-xs text-success">Valid rows</p>
            </div>
            <div className="flex-1 rounded-lg bg-error-light/50 border border-error/20 px-4 py-3 text-center">
              <p className="text-2xl font-bold text-error">{errorRows.length}</p>
              <p className="text-xs text-error">Rows with errors</p>
            </div>
            <div className="flex-1 rounded-lg bg-neutral-50 border border-neutral-300/40 px-4 py-3 text-center">
              <p className="text-2xl font-bold text-neutral-900">{parsedRows.length}</p>
              <p className="text-xs text-neutral-600">Total rows</p>
            </div>
          </div>

          {/* Error table */}
          {errorRows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                    <th className="text-left px-3 py-2 font-medium text-neutral-600">Row</th>
                    <th className="text-left px-3 py-2 font-medium text-neutral-600">Field</th>
                    <th className="text-left px-3 py-2 font-medium text-neutral-600">Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-300/30">
                  {errorRows.flatMap((r) =>
                    r.errors.map((err, ei) => (
                      <tr key={`${r.rowNumber}-${ei}`}>
                        <td className="px-3 py-2 text-neutral-900 font-mono">{err.row}</td>
                        <td className="px-3 py-2 text-neutral-600">{err.field}</td>
                        <td className="px-3 py-2 text-error">{err.message}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              className="btn-secondary text-xs"
              onClick={() => {
                setParsedRows([]);
                setImportState('idle');
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            >
              Upload Different File
            </button>
            <button
              type="button"
              className="btn-primary text-xs"
              disabled={validRows.length === 0}
              onClick={handleImport}
            >
              Import {validRows.length} Valid Row{validRows.length !== 1 ? 's' : ''}
            </button>
          </div>
        </div>
      )}

      {/* Importing */}
      {importState === 'importing' && (
        <div className="flex flex-col items-center justify-center py-8">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent mb-3" />
          <p className="text-sm text-neutral-600">Importing products…</p>
        </div>
      )}

      {/* Done */}
      {importState === 'done' && (
        <div className="space-y-4">
          <div className="flex gap-4">
            <div className="flex-1 rounded-lg bg-success-light/50 border border-success/20 px-4 py-3 text-center">
              <p className="text-2xl font-bold text-success">{importResults.succeeded}</p>
              <p className="text-xs text-success">Imported</p>
            </div>
            <div className="flex-1 rounded-lg bg-error-light/50 border border-error/20 px-4 py-3 text-center">
              <p className="text-2xl font-bold text-error">{importResults.failed.length}</p>
              <p className="text-xs text-error">Failed</p>
            </div>
          </div>

          {importResults.failed.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                    <th className="text-left px-3 py-2 font-medium text-neutral-600">Row</th>
                    <th className="text-left px-3 py-2 font-medium text-neutral-600">Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-300/30">
                  {importResults.failed.map((f) => (
                    <tr key={f.row}>
                      <td className="px-3 py-2 text-neutral-900 font-mono">{f.row}</td>
                      <td className="px-3 py-2 text-error">{f.error}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-end">
            <button type="button" className="btn-primary text-xs" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
