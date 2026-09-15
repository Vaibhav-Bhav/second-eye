import { Request, Response, NextFunction } from 'express';
import * as XLSX from 'xlsx';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';
import { calculateFitSize } from '../utils/fitSize.util';


// ── Types ─────────────────────────────────────────────────────────────────
interface ImportError {
  rowNumber: number;
  sku: string;
  reason: string;
}

interface ImportSummary {
  successCount: number;
  errorCount: number;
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
  const n = parseFloat(val);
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

    // Detect branch quantity columns dynamically (e.g. "Branch 1 Qty", "Main Store Qty")
    const branchQtyCols: { col: string; branchId: string }[] = [];
    if (rows.length > 0) {
      for (const col of Object.keys(rows[0])) {
        const lc = col.toLowerCase().trim();
        if (lc.endsWith(' qty') || lc.endsWith(' quantity')) {
          const branchName = lc.replace(/ qty$/, '').replace(/ quantity$/, '').trim();
          const branchId = branchMap.get(branchName);
          if (branchId) branchQtyCols.push({ col, branchId });
        }
      }
    }

    // ── 3. Group rows by Model Number ──────────────────────────────────
    const summary: ImportSummary = { successCount: 0, errorCount: 0, failedRows: [] };
    const modelGroups = new Map<string, { rowIndex: number; row: ExcelRow }[]>();

    rows.forEach((row, i) => {
      const modelNumber = getCol(row, 'Model Number', 'model number', 'model_number');
      if (!modelNumber) return;
      const group = modelGroups.get(modelNumber) ?? [];
      group.push({ rowIndex: i + 2, row });
      modelGroups.set(modelNumber, group);
    });

    // ── 4. Process each model group ────────────────────────────────────
    for (const [modelNumber, group] of modelGroups.entries()) {
      const row0 = group[0].row;

      const productName = getCol(row0, 'Product Name', 'product name');
      const brandName = getCol(row0, 'Brand', 'brand');
      const categoryName = getCol(row0, 'Category', 'category');
      const gender = getCol(row0, 'Gender', 'gender') || 'Unisex';
      const frameShape = getCol(row0, 'Frame Shape', 'frame shape') || null;
      const frameMaterial = getCol(row0, 'Frame Material', 'frame material') || null;

      const brandId = brandMap.get(brandName.toLowerCase());
      const categoryId = categoryMap.get(categoryName.toLowerCase());

      if (!productName || !brandId || !categoryId) {
        for (const { rowIndex, row } of group) {
          const sku = getCol(row, 'SKU', 'sku');
          summary.errorCount++;
          summary.failedRows.push({
            rowNumber: rowIndex, sku,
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
          { model_number: modelNumber, product_name: productName, brand_id: brandId, category_id: categoryId, gender, frame_shape: frameShape, frame_material: frameMaterial, is_active: true },
          { onConflict: 'model_number', ignoreDuplicates: false }
        )
        .select('id')
        .single();

      if (productError || !productData) {
        for (const { rowIndex, row } of group) {
          summary.errorCount++;
          summary.failedRows.push({ rowNumber: rowIndex, sku: getCol(row, 'SKU', 'sku'), reason: `Product upsert: ${productError?.message}` });
        }
        continue;
      }

      const productId = productData.id;

      // ── 5. Process each variant row ──────────────────────────────
      for (const { rowIndex, row } of group) {
        const sku = getCol(row, 'SKU', 'sku');
        if (!sku) {
          summary.errorCount++;
          summary.failedRows.push({ rowNumber: rowIndex, sku: '?', reason: 'Missing SKU' });
          continue;
        }

        try {
          const color = getCol(row, 'Color', 'color');
          const frameSize = getCol(row, 'Frame Size', 'frame size') || null;
          const barcode = getCol(row, 'Barcode', 'barcode') || null;
          const weight = getNum(row, 'Weight (g)', 'weight (g)', 'weight') || null;
          const sellingPrice = getNum(row, 'Selling Price (₹)', 'selling price (₹)', 'selling price', 'selling_price');
          const mrp = getNum(row, 'MRP (₹)', 'mrp (₹)', 'mrp');

          if (!color || sellingPrice <= 0 || mrp <= 0) {
            summary.errorCount++;
            summary.failedRows.push({ rowNumber: rowIndex, sku, reason: `Missing required variant fields (color=${color || 'empty'}, sellingPrice=${sellingPrice}, mrp=${mrp})` });
            continue;
          }

          const fitSize = calculateFitSize(frameSize);

          // Upsert variant
          const { data: variantData, error: variantError } = await supabaseAdmin
            .from('product_variants')
            .upsert(
              { product_id: productId, sku, color, frame_size: frameSize, fit_size: fitSize, barcode, weight, selling_price: sellingPrice, mrp, is_active: true },
              { onConflict: 'sku', ignoreDuplicates: false }
            )
            .select('id')
            .single();

          if (variantError || !variantData) {
            summary.errorCount++;
            summary.failedRows.push({ rowNumber: rowIndex, sku, reason: `Variant upsert: ${variantError?.message}` });
            continue;
          }

          const variantId = variantData.id;

          // ── 6. Upload images ────────────────────────────────────
          console.log(`\n👉 Reading Excel Row for SKU:`, row['SKU'] || row['sku']);
          console.log(`🔍 Found Columns in this row:`, Object.keys(row));
            const imagesColumn = getCol(row, 'Images', 'images');
            if (imagesColumn) {
              const imageNames = imagesColumn.split(',').map((s) => s.trim()).filter(Boolean);
              const uploadedUrls: string[] = [];

              console.log(`\n--- [DEBUG] Image Upload for Variant: ${variantId} ---`);
              console.log(`[DEBUG] Looking for:`, imageNames.map(n => n.toLowerCase()));
              console.log(`[DEBUG] Available files in map:`, Array.from(imageFileMap.keys()));

              for (const imgName of imageNames) {
                const searchName = stripExt(imgName.toLowerCase().trim());
                const file = imageFileMap.get(searchName);
                if (!file) {
                  console.log(`[DEBUG] ❌ SKIP: File not found in map: ${imgName}`);
                  warnings.push({ sku, message: 'Data imported, but images were missing.' });
                  continue;
                }

                console.log(`[DEBUG] ✅ MATCH: Uploading ${imgName}...`);
                const ext = file.originalname.toLowerCase().match(/\.[^/.]+$/)?.[0] || '';
                const baseName = stripExt(imgName);
                const storagePath = `products/${productId}/${variantId}/${baseName}${ext}`;
                const { error: uploadError } = await supabaseAdmin.storage
                  .from('product-images')
                  .upload(storagePath, file.buffer, { contentType: file.mimetype, upsert: true });

                if (uploadError) {
                  console.error(`[DEBUG] ❌ SUPABASE ERROR for ${imgName}:`, uploadError);
              } else {
                console.log(`[DEBUG] ✅ SUCCESS: Uploaded ${imgName}`);
                const { data: urlData } = supabaseAdmin.storage.from('product-images').getPublicUrl(storagePath);
                if (urlData?.publicUrl) uploadedUrls.push(urlData.publicUrl);
              }
            }

            if (uploadedUrls.length > 0) {
              console.log(`[DEBUG] 💾 Saving ${uploadedUrls.length} URLs to database...`);
              await supabaseAdmin.from('product_images').delete().eq('variant_id', variantId);
              await supabaseAdmin.from('product_images').insert(
                uploadedUrls.map((url, idx) => ({ variant_id: variantId, image_url: url, display_order: idx, is_primary: idx === 0, alt_text: `${productName} ${color} - Image ${idx + 1}`.trim() }))
              );
            } else {
              console.log(`[DEBUG] ⚠️ No images were successfully uploaded for this variant.`);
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
                .insert({ branch_id: branchId, variant_id: variantId, available_quantity: 0 })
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
      warnings,
      data: summary,
    });
  } catch (err) {
    next(err);
  }
}
