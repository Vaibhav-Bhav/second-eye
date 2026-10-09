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
  variantId?: string;
  productId?: string;
}

interface ImportSummary {
  successCount: number;
  errorCount: number;
  importedRows: ImportSuccess[];
  failedRows: ImportError[];
}

export interface CreatedVariantInfo {
  id: string;
  sku: string;
  modelNumber: string;
  productName: string;
  productId: string;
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

const stripExt = (name: string) => name.replace(/\.[^/.]+$/, '');

// ── Core Catalog Processing Function ──────────────────────────────────────
export async function processExcelCatalog(
  excelBuffer: Buffer,
  userId: string,
  imageFiles: Express.Multer.File[] = []
): Promise<{
  summary: ImportSummary;
  warnings: { sku: string; message: string }[];
  createdVariants: CreatedVariantInfo[];
}> {
  const warnings: { sku: string; message: string }[] = [];
  const createdVariants: CreatedVariantInfo[] = [];

  // 1. Parse Excel
  const workbook = XLSX.read(excelBuffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new ApiError(400, 'PARSE_ERROR', 'No sheets found in Excel file.');

  const rows = XLSX.utils.sheet_to_json<ExcelRow>(workbook.Sheets[sheetName], { defval: '' });
  if (rows.length === 0) throw new ApiError(400, 'EMPTY_FILE', 'No data rows in Excel file.');

  // 2. Pre-load lookup tables
  const [{ data: branches }, { data: categories }, { data: brands }] = await Promise.all([
    supabaseAdmin.from('branches').select('id, branch_name').eq('is_active', true),
    supabaseAdmin.from('categories').select('id, category_name'),
    supabaseAdmin.from('brands').select('id, brand_name'),
  ]);

  const normalizeStr = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const branchMap = new Map<string, string>(
    (branches ?? []).map((b) => [b.branch_name.toLowerCase().trim(), b.id])
  );
  
  const categoryMap = new Map<string, string>();
  (categories ?? []).forEach((c) => {
    categoryMap.set(c.category_name.toLowerCase().trim(), c.id);
    categoryMap.set(normalizeStr(c.category_name), c.id);
  });
  // Category aliases: "Computer Glasses" -> "Computer Lens", "Clip Ons" -> "Clip-ons"
  const compLensId = categoryMap.get('computerlens') || categoryMap.get('computer lens');
  if (compLensId) {
    categoryMap.set('computerglasses', compLensId);
    categoryMap.set('computer glasses', compLensId);
  }
  const clipOnsId = categoryMap.get('clipons') || categoryMap.get('clip-ons');
  if (clipOnsId) {
    categoryMap.set('clip ons', clipOnsId);
    categoryMap.set('clipons', clipOnsId);
  }
  const readingId = categoryMap.get('readinglenses') || categoryMap.get('reading lenses');
  if (readingId) {
    categoryMap.set('readingglasses', readingId);
    categoryMap.set('reading glasses', readingId);
  }

  const brandMap = new Map<string, string>();
  (brands ?? []).forEach((b) => {
    brandMap.set(b.brand_name.toLowerCase().trim(), b.id);
    brandMap.set(normalizeStr(b.brand_name), b.id);
  });

  const resolveBrandId = (input: string): string | undefined => {
    if (!input) return undefined;
    const trimmed = input.toLowerCase().trim();
    const norm = normalizeStr(input);
    return brandMap.get(trimmed) || brandMap.get(norm);
  };

  const resolveCategoryId = (input: string): string | undefined => {
    if (!input) return undefined;
    const trimmed = input.toLowerCase().trim();
    const norm = normalizeStr(input);
    return categoryMap.get(trimmed) || categoryMap.get(norm);
  };

  // Map uploaded images by lowercase filename without extension
  const imageFileMap = new Map<string, Express.Multer.File>(
    imageFiles.map((f) => [stripExt(f.originalname.toLowerCase().trim()), f])
  );

  // Detect branch quantity columns dynamically
  const branchQtyCols: { col: string; branchId: string }[] = [];
  if (rows.length > 0) {
    const normalizeBranch = (str: string) =>
      str.toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();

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

  // 3. Group rows by Model Number
  const summary: ImportSummary = { successCount: 0, errorCount: 0, importedRows: [], failedRows: [] };
  const modelGroups = new Map<string, { rowIndex: number; row: ExcelRow }[]>();

  rows.forEach((row, i) => {
    const modelNumber = getCol(row, 'Model Number', 'model number', 'model_number', 'Model', 'model', 'ModelNo');
    if (!modelNumber) return;
    const group = modelGroups.get(modelNumber) ?? [];
    group.push({ rowIndex: i + 2, row });
    modelGroups.set(modelNumber, group);
  });

  // 4. Process each model group
  for (const [modelNumber, group] of modelGroups.entries()) {
    const row0 = group[0].row;

    const productName = getCol(row0, 'Product Name', 'product name', 'product_name', 'Name', 'name');
    const brandName = getCol(row0, 'Brand', 'brand', 'Brand Name', 'brand_name');
    const categoryName = getCol(row0, 'Category', 'category', 'Category Name', 'category_name');
    const gender = getCol(row0, 'Gender', 'gender') || 'Unisex';
    const frameShape = getCol(row0, 'Shape', 'shape', 'Frame Shape', 'frame shape', 'frame_shape') || null;
    const frameMaterial = getCol(row0, 'Material', 'material', 'Frame Material', 'frame material', 'frame_material') || null;

    const brandId = resolveBrandId(brandName);
    const categoryId = resolveCategoryId(categoryName);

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

    // Find-or-create product by model number
    const { data: existingProduct, error: findProductError } = await supabaseAdmin
      .from('products')
      .select('id')
      .eq('model_number', modelNumber)
      .maybeSingle();

    if (findProductError) {
      for (const { rowIndex, row } of group) {
        summary.errorCount++;
        summary.failedRows.push({
          rowNumber: rowIndex,
          sku: getCol(row, 'SKU', 'sku', 'Sku') || '?',
          reason: `Product query failed: ${findProductError.message}`,
        });
      }
      continue;
    }

    let productId = existingProduct?.id;

    if (productId) {
      // Update existing product
      const { error: updateErr } = await supabaseAdmin
        .from('products')
        .update({
          product_name: productName,
          category_id: categoryId,
          brand_id: brandId,
          frame_shape: frameShape,
          frame_material: frameMaterial,
          gender: gender || 'Unisex',
          is_active: true,
          updated_at: new Date().toISOString(),
        })
        .eq('id', productId);

      if (updateErr) {
        for (const { rowIndex, row } of group) {
          summary.errorCount++;
          summary.failedRows.push({
            rowNumber: rowIndex,
            sku: getCol(row, 'SKU', 'sku', 'Sku') || '?',
            reason: `Product update failed: ${updateErr.message}`,
          });
        }
        continue;
      }
    } else {
      // Insert new product
      const { data: newProduct, error: insertErr } = await supabaseAdmin
        .from('products')
        .insert({
          model_number: modelNumber,
          product_name: productName,
          category_id: categoryId,
          brand_id: brandId,
          frame_shape: frameShape,
          frame_material: frameMaterial,
          gender: gender || 'Unisex',
          is_active: true,
        })
        .select('id')
        .single();

      if (insertErr || !newProduct) {
        for (const { rowIndex, row } of group) {
          summary.errorCount++;
          summary.failedRows.push({
            rowNumber: rowIndex,
            sku: getCol(row, 'SKU', 'sku', 'Sku') || '?',
            reason: `Product insert failed: ${insertErr?.message}`,
          });
        }
        continue;
      }

      productId = newProduct.id;
    }

    // 5. Process each variant row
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

        // Size resolution (Small / Medium / Large)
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

        // Ensure default branch inventory rows exist for all active branches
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

        // If images were uploaded synchronously in this request (legacy/fallback)
        const imagesColumn = getCol(row, 'Images', 'images');
        if (imagesColumn && imageFiles.length > 0) {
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
              const publicUrl = await StorageService.uploadFile(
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
            // Delete old images from R2 and Supabase
            const { data: oldImages } = await supabaseAdmin
              .from('product_images')
              .select('image_url')
              .eq('variant_id', variantId);

            if (oldImages && oldImages.length > 0) {
              for (const oi of oldImages) {
                if (oi.image_url) {
                  StorageService.deleteFile(oi.image_url).catch((err) =>
                    console.warn('Failed to delete old image from R2:', err)
                  );
                }
              }
            }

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

        // Branch inventory (additive via transaction)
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
            performed_by: userId,
            remarks: 'Bulk Excel Import',
          });
        }

        summary.successCount++;
        summary.importedRows.push({
          rowNumber: rowIndex,
          sku,
          productName,
          modelNumber,
          variantId,
          productId,
        });

        createdVariants.push({
          id: variantId,
          sku,
          modelNumber,
          productName,
          productId,
        });
      } catch (rowErr: any) {
        summary.errorCount++;
        summary.failedRows.push({ rowNumber: rowIndex, sku, reason: rowErr?.message ?? 'Unexpected error' });
      }
    }
  }

  return { summary, warnings, createdVariants };
}

// ── 1. POST /api/v1/products/import-excel-data ─────────────────────────────
export async function importExcelData(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    if (user.role !== 'Owner') {
      throw new ApiError(403, 'FORBIDDEN', 'Only Owners can import products.');
    }

    const file = req.file;
    if (!file) {
      throw new ApiError(400, 'MISSING_FILE', 'No Excel file provided.');
    }

    const { summary, warnings, createdVariants } = await processExcelCatalog(file.buffer, user.id);

    res.status(200).json({
      success: true,
      message: `Catalog created: ${summary.successCount} variant(s) succeeded, ${summary.errorCount} failed.`,
      createdVariants,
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

// ── 2. POST /api/v1/products/upload-batch-images ───────────────────────────
export async function uploadBatchImages(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    if (user.role !== 'Owner') {
      throw new ApiError(403, 'FORBIDDEN', 'Only Owners can upload product images.');
    }

    const files = (req.files as Express.Multer.File[]) || (req.file ? [req.file] : []);
    if (!files || files.length === 0) {
      throw new ApiError(400, 'MISSING_FILES', 'No image files provided in batch.');
    }

    // Pre-fetch all active product variants to match by SKU
    const { data: variants, error: varErr } = await supabaseAdmin
      .from('product_variants')
      .select('id, product_id, sku, color, products(product_name, model_number)')
      .eq('is_active', true);

    if (varErr) {
      throw new ApiError(500, 'DB_ERROR', `Failed to query variants: ${varErr.message}`);
    }

    const uploadedKeys: Array<{
      fileName: string;
      key: string;
      sku?: string;
      variantId?: string;
      linked: boolean;
      warning?: string;
    }> = [];

    for (const file of files) {
      const originalBase = stripExt(file.originalname.trim());
      const baseLower = originalBase.toLowerCase();

      // Find matching variant
      // 1. Exact SKU match
      let matched = (variants || []).find((v) => v.sku.toLowerCase() === baseLower);

      // 2. Suffix stripping (e.g. SKU-1, SKU_1, SKU-front, SKU_2)
      if (!matched) {
        const cleanedSku = baseLower.replace(/[-_]([0-9]+|front|back|side|top|angle|model|hero)$/i, '');
        matched = (variants || []).find((v) => v.sku.toLowerCase() === cleanedSku);
      }

      // 3. Prefix match: if baseLower starts with v.sku
      if (!matched) {
        matched = (variants || [])
          .filter((v) => baseLower.startsWith(v.sku.toLowerCase()))
          .sort((a, b) => b.sku.length - a.sku.length)[0];
      }

      // Extract model number for subfolder organization: products/${modelNumber}/${filename}
      let modelNumber = (matched?.products as any)?.model_number;
      if (!modelNumber && matched?.sku) {
        const parts = matched.sku.split('-');
        modelNumber = parts.length >= 2 ? `${parts[0]}-${parts[1]}` : parts[0];
      }
      if (!modelNumber) {
        const parts = originalBase.split('-');
        modelNumber = parts.length >= 2 ? `${parts[0]}-${parts[1]}` : 'general';
      }

      const cleanModel = modelNumber.replace(/[^a-zA-Z0-9_-]/g, '').trim() || 'general';
      const cleanFileName = file.originalname.replace(/\s+/g, '_');

      // Upload to Cloudflare R2 with model subfolder: products/${cleanModel}/${cleanFileName}
      const publicUrl = await StorageService.uploadProductImage(
        file.buffer,
        cleanFileName,
        file.mimetype,
        cleanModel
      );

      if (matched) {
        // Query existing images for this variant
        const { data: existingImgs } = await supabaseAdmin
          .from('product_images')
          .select('id, image_url, display_order')
          .eq('variant_id', matched.id)
          .order('display_order', { ascending: true });

        const alreadyLinked = (existingImgs || []).some((img) => img.image_url === publicUrl);
        if (!alreadyLinked) {
          const displayOrder = existingImgs?.length || 0;
          const isPrimary = displayOrder === 0;
          const productName = (matched.products as any)?.product_name || 'Product';

          await supabaseAdmin.from('product_images').insert({
            variant_id: matched.id,
            image_url: publicUrl,
            display_order: displayOrder,
            is_primary: isPrimary,
            alt_text: `${productName} ${matched.color || ''} - Image ${displayOrder + 1}`.trim(),
          });
        }

        uploadedKeys.push({
          fileName: file.originalname,
          key: publicUrl,
          sku: matched.sku,
          variantId: matched.id,
          linked: true,
        });
      } else {
        uploadedKeys.push({
          fileName: file.originalname,
          key: publicUrl,
          linked: false,
          warning: `No matching variant SKU found for image basename "${originalBase}"`,
        });
      }
    }

    res.status(200).json({
      success: true,
      uploadedCount: files.length,
      uploadedKeys,
    });
  } catch (err) {
    next(err);
  }
}

// ── 3. POST /api/v1/products/import (Legacy All-in-One Fallback) ───────────
export async function importProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    if (user.role !== 'Owner') {
      throw new ApiError(403, 'FORBIDDEN', 'Only Owners can import products.');
    }

    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    const excelFiles = files?.['excel'];
    const imageFiles = files?.['images'] ?? [];

    if (!excelFiles || excelFiles.length === 0) {
      throw new ApiError(400, 'MISSING_FILE', 'No Excel file provided.');
    }

    const { summary, warnings, createdVariants } = await processExcelCatalog(
      excelFiles[0].buffer,
      user.id,
      imageFiles
    );

    res.status(200).json({
      success: true,
      message: `Import complete. ${summary.successCount} variant(s) succeeded, ${summary.errorCount} failed.`,
      createdVariants,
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
