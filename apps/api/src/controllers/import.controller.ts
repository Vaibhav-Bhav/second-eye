import { Request, Response, NextFunction } from 'express';
import * as XLSX from 'xlsx';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';
import { calculateFitSize } from '../utils/fitSize.util';
import { StorageService } from '../services/storage.service';


// ── Types ─────────────────────────────────────────────────────────────────
interface ImportError {
  rowNumber: number;
  sku: string;
  reason: string;
}

interface ImportSuccess {
  rowNumber: number;
  sku: string;
  productName: string;
  modelNumber: string;
}

interface ImportSummary {
  successCount: number;
  errorCount: number;
  importedRows: ImportSuccess[];
  failedRows: ImportError[];
}

type ExcelRow = Record<string, string | number | undefined>;

// ── Helpers ───────────────────────────────────────────────────────────────
function getCol(row: ExcelRow, ...keys: string[]): string {
  for (const key of keys) {
    for (const [k, v] of Object.entries(row)) {
      if (k.toLowerCase().trim() === key.toLowerCase().trim() && v != null) {
        return String(v).trim();
      }
    }
  }
  return '';
}

function getNum(row: ExcelRow, ...keys: string[]): number {
  const val = getCol(row, ...keys);
  const cleaned = val.replace(/[^0-9.-]/g, '');
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
}

// ── Controller ────────────────────────────────────────────────────────────
export async function importProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const warnings: { sku: string; message: string }[] = [];
    const user = req.user!;
    if (user.role !== 'Owner') throw new ApiError(403, 'FORBIDDEN', 'Only Owners can import products.');

    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    const excelFiles = files?.['excel'];
    const imageFiles = files?.['images'] ?? [];

    if (!excelFiles || excelFiles.length === 0) {
      throw new ApiError(400, 'MISSING_FILE', 'No Excel file provided.');
    }

    // ── 1. Parse Excel ─────────────────────────────────────────────────
    const workbook = XLSX.read(excelFiles[0].buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) throw new ApiError(400, 'PARSE_ERROR', 'No sheets in file.');

    const rows = XLSX.utils.sheet_to_json<ExcelRow>(workbook.Sheets[sheetName], { defval: '' });
    if (rows.length === 0) throw new ApiError(400, 'EMPTY_FILE', 'No data rows in Excel.');

    // ── 2. Pre-load lookup tables ──────────────────────────────────────
    const [{ data: branches }, { data: categories }, { data: brands }] = await Promise.all([
      supabaseAdmin.from('branches').select('id, branch_name').eq('is_active', true),
      supabaseAdmin.from('categories').select('id, category_name'),
      supabaseAdmin.from('brands').select('id, brand_name'),
    ]);

    const branchMap = new Map<string, string>(
      (branches ?? []).map((b) => [b.branch_name.toLowerCase().trim(), b.id])
    );
    const categoryMap = new Map<string, string>(
      (categories ?? []).map((c) => [c.category_name.toLowerCase().trim(), c.id])
    );
    const brandMap = new Map<string, string>(
      (brands ?? []).map((b) => [b.brand_name.toLowerCase().trim(), b.id])
    );

    // Map uploaded images by lowercase filename without extension
    const stripExt = (name: string) => name.replace(/\.[^/.]+$/, "");
    const imageFileMap = new Map<string, Express.Multer.File>(
      imageFiles.map((f) => [stripExt(f.originalname.toLowerCase().trim()), f])
    );

    // Detect branch quantity columns dynamically (e.g. "Second Eye - Viman Nagar Qty", "Balaji Opticals - Khadki Qty")
    const branchQtyCols: { col: string; branchId: string }[] = [];
    if (rows.length > 0) {
      const normalizeBranch = (str: string) => str.toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();

      for (const col of Object.keys(rows[0])) {
        const lc = col.toLowerCase().trim();
        if (lc.endsWith(' qty') || lc.endsWith(' quantity')) {
          const rawBranchName = lc.replace(/ qty$/, '').replace(/ quantity$/, '').trim();
          let branchId = branchMap.get(rawBranchName);

          if (!branchId) {
            const normCol = normalizeBranch(rawBranchName);
            for (const [bName, bId] of branchMap.entries()) {
              const normBName = normalizeBranch(bName);
              if (normBName === normCol || normBName.includes(normCol) || normCol.includes(normBName)) {
                branchId = bId;
                break;
              }
            }
          }

          if (branchId) branchQtyCols.push({ col, branchId });
        }
      }
    }

    // ── 3. Group rows by Model Number ──────────────────────────────────
    const summary: ImportSummary = { successCount: 0, errorCount: 0, importedRows: [], failedRows: [] };
    const modelGroups = new Map<string, { rowIndex: number; row: ExcelRow }[]>();

    rows.forEach((row, i) => {
      const modelNumber = getCol(row, 'Model Number', 'model number', 'model_number', 'Model', 'model', 'ModelNo');
      if (!modelNumber) return;
      const group = modelGroups.get(modelNumber) ?? [];
      group.push({ rowIndex: i + 2, row });
      modelGroups.set(modelNumber, group);
    });

    // ── 4. Process each model group ────────────────────────────────────
    for (const [modelNumber, group] of modelGroups.entries()) {
      const row0 = group[0].row;

      const productName = getCol(row0, 'Product Name', 'product name', 'product_name', 'Name', 'name');
      const brandName = getCol(row0, 'Brand', 'brand', 'Brand Name', 'brand_name');
      const categoryName = getCol(row0, 'Category', 'category', 'Category Name', 'category_name');
      const gender = getCol(row0, 'Gender', 'gender') || 'Unisex';
      const frameShape = getCol(row0, 'Shape', 'shape', 'Frame Shape', 'frame shape', 'frame_shape') || null;
      const frameMaterial = getCol(row0, 'Material', 'material', 'Frame Material', 'frame material', 'frame_material') || null;

      const brandId = brandMap.get(brandName.toLowerCase());
      const categoryId = categoryMap.get(categoryName.toLowerCase());

      if (!productName || !brandId || !categoryId) {
        for (const { rowIndex, row } of group) {
          const sku = getCol(row, 'SKU', 'sku', 'Sku');
          summary.errorCount++;
          summary.failedRows.push({
            rowNumber: rowIndex,
            sku: sku || '?',
            reason: !productName
              ? 'Missing Product Name'
              : !brandId
              ? `Brand not found: "${brandName}"`
              : `Category not found: "${categoryName}"`,
          });
        }
        continue;
      }

      // Upsert product
      const { data: productData, error: productError } = await supabaseAdmin
        .from('products')
        .upsert(
          {
            model_number: modelNumber,
            product_name: productName,
            brand_id: brandId,
            category_id: categoryId,
            gender,
            frame_shape: frameShape,
            frame_material: frameMaterial,
            is_active: true,
          },
          { onConflict: 'model_number', ignoreDuplicates: false }
        )
        .select('id')
        .single();

      if (productError || !productData) {
        for (const { rowIndex, row } of group) {
          summary.errorCount++;
          summary.failedRows.push({
            rowNumber: rowIndex,
            sku: getCol(row, 'SKU', 'sku', 'Sku') || '?',
            reason: `Product upsert: ${productError?.message}`,
          });
        }
        continue;
      }

      const productId = productData.id;

      // ── 5. Process each variant row ──────────────────────────────
      for (const { rowIndex, row } of group) {
        const sku = getCol(row, 'SKU', 'sku', 'Sku');
        if (!sku) {
          summary.errorCount++;
          summary.failedRows.push({ rowNumber: rowIndex, sku: '?', reason: 'Missing SKU' });
          continue;
        }

        try {
          const color = getCol(row, 'Color', 'color', 'Colour', 'colour');
          let frameSize = getCol(row, 'Frame Size', 'frame size', 'frame_size') || null;
          const rawSize = getCol(row, 'Size', 'size', 'Fit Size', 'fit size', 'fit_size');
          const barcode = getCol(row, 'Barcode', 'barcode') || null;
          const weight = getNum(row, 'Weight (g)', 'weight (g)', 'Weight', 'weight') || null;
          let sellingPrice = getNum(row, 'Price', 'price', 'Selling Price (₹)', 'selling price (₹)', 'Selling Price', 'selling price', 'selling_price');
          let mrp = getNum(row, 'MRP (₹)', 'mrp (₹)', 'MRP', 'mrp', 'Mrp');

          if (mrp <= 0 && sellingPrice > 0) mrp = sellingPrice;
          if (sellingPrice <= 0 && mrp > 0) sellingPrice = mrp;
          if (mrp < sellingPrice) mrp = sellingPrice;

          if (!color || sellingPrice <= 0) {
            summary.errorCount++;
            summary.failedRows.push({
              rowNumber: rowIndex,
              sku,
              reason: !color
                ? 'Missing Color'
                : `Invalid price: sellingPrice=${sellingPrice}, mrp=${mrp}`,
            });
            continue;
          }

          // ── Size resolution (Small / Medium / Large) ──
          // The "Size" column explicitly overrides calculated fit size from "Frame Size".
          // If "Size" is missing/empty, it falls back to calculateFitSize(frameSize).
          let fitSize: string;
          const cleanSize = rawSize.trim().toLowerCase();

          if (cleanSize === 'small' || cleanSize === 's') {
            fitSize = 'Small';
          } else if (cleanSize === 'medium' || cleanSize === 'm' || cleanSize === 'med') {
            fitSize = 'Medium';
          } else if (cleanSize === 'large' || cleanSize === 'l') {
            fitSize = 'Large';
          } else if (cleanSize === 'extra large' || cleanSize === 'xl' || cleanSize === 'extra-large') {
            fitSize = 'Extra Large';
          } else if (cleanSize) {
            fitSize = cleanSize.charAt(0).toUpperCase() + cleanSize.slice(1);
          } else {
            fitSize = calculateFitSize(frameSize);
          }

          // If frameSize was omitted but rawSize contains dimensions like "52-18-140", populate frameSize
          if (!frameSize && /\d/.test(rawSize) && rawSize.includes('-')) {
            frameSize = rawSize;
          }

          // Upsert variant
          const { data: variantData, error: variantError } = await supabaseAdmin
            .from('product_variants')
            .upsert(
              {
                product_id: productId,
                sku,
                color,
                frame_size: frameSize,
                fit_size: fitSize,
                barcode,
                weight,
                selling_price: sellingPrice,
                mrp,
                is_active: true,
              },
              { onConflict: 'sku', ignoreDuplicates: false }
            )
            .select('id')
            .single();

          if (variantError || !variantData) {
            summary.errorCount++;
            summary.failedRows.push({
              rowNumber: rowIndex,
              sku,
              reason: `Variant upsert: ${variantError?.message}`,
            });
            continue;
          }

          const variantId = variantData.id;

          // ── Ensure default branch inventory rows exist for all active branches ──
          if (branches && branches.length > 0) {
            const defaultInvRows = branches.map((b) => ({
              branch_id: b.id,
              variant_id: variantId,
              available_quantity: 0,
              reserved_quantity: 0,
            }));
            await supabaseAdmin
              .from('branch_inventory')
              .upsert(defaultInvRows, { onConflict: 'branch_id,variant_id', ignoreDuplicates: true });
          }

          // ── 6. Upload images ────────────────────────────────────
          const imagesColumn = getCol(row, 'Images', 'images');
          if (imagesColumn) {
            const imageNames = imagesColumn.split(',').map((s) => s.trim()).filter(Boolean);
            const uploadedUrls: string[] = [];

            for (const imgName of imageNames) {
              const searchName = stripExt(imgName.toLowerCase().trim());
              const file = imageFileMap.get(searchName);
              if (!file) {
                warnings.push({ sku, message: `Image file not found in upload: ${imgName}` });
                continue;
              }

              const ext = file.originalname.toLowerCase().match(/\.[^/.]+$/)?.[0] || '';
              const baseName = stripExt(imgName);
              try {
                const publicUrl = await StorageService.uploadBuffer(
                  'products',
                  `${productId}-${variantId}-${baseName}${ext}`,
                  file.buffer,
                  file.mimetype
                );
                uploadedUrls.push(publicUrl);
              } catch (uploadError) {
                console.error(`R2 UPLOAD ERROR for ${imgName}:`, uploadError);
              }
            }

            if (uploadedUrls.length > 0) {
              await supabaseAdmin.from('product_images').delete().eq('variant_id', variantId);
              await supabaseAdmin.from('product_images').insert(
                uploadedUrls.map((url, idx) => ({
                  variant_id: variantId,
                  image_url: url,
                  display_order: idx,
                  is_primary: idx === 0,
                  alt_text: `${productName} ${color} - Image ${idx + 1}`.trim(),
                }))
              );
            }
          }

          // ── 7. Branch inventory (additive via transaction) ──────
          for (const { col, branchId } of branchQtyCols) {
            const qty = getNum(row, col);
            if (qty <= 0) continue;

            const { data: existingBi } = await supabaseAdmin
              .from('branch_inventory')
              .select('id')
              .eq('branch_id', branchId)
              .eq('variant_id', variantId)
              .maybeSingle();

            let biId: string;
            if (existingBi) {
              biId = existingBi.id;
            } else {
              const { data: created, error: createErr } = await supabaseAdmin
                .from('branch_inventory')
                .insert({ branch_id: branchId, variant_id: variantId, available_quantity: 0, reserved_quantity: 0 })
                .select('id')
                .single();
              if (createErr || !created) continue;
              biId = created.id;
            }

            await supabaseAdmin.from('inventory_transactions').insert({
              branch_inventory_id: biId,
              transaction_type: 'STOCK_RECEIVED',
              quantity: qty,
              performed_by: user.id,
              remarks: 'Bulk Excel Import',
            });
          }

          summary.successCount++;
          summary.importedRows.push({
            rowNumber: rowIndex,
            sku,
            productName,
            modelNumber,
          });
        } catch (rowErr: any) {
          summary.errorCount++;
          summary.failedRows.push({ rowNumber: rowIndex, sku, reason: rowErr?.message ?? 'Unexpected error' });
        }
      }
    }

    res.status(200).json({
      success: true,
      message: `Import complete. ${summary.successCount} variant(s) succeeded, ${summary.errorCount} failed.`,
      importedCount: summary.successCount,
      failedRows: summary.failedRows,
      importedRows: summary.importedRows,
      warnings,
      data: summary,
    });
  } catch (err) {
    next(err);
  }
}

export const bulkImportProducts = importProducts;
