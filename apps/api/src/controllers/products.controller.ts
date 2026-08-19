import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

/* ------------------------------------------------------------------ */
/* Row → API shape transforms (snake_case DB → camelCase per            */
/* @secondeye/types). Keep these in sync if the schema changes.         */
/* ------------------------------------------------------------------ */

function transformImage(row: any) {
  return {
    id: row.id,
    variantId: row.variant_id,
    imageUrl: row.image_url,
    displayOrder: row.display_order,
    isPrimary: row.is_primary,
    altText: row.alt_text ?? undefined,
  };
}

function transformVariant(row: any) {
  return {
    id: row.id,
    productId: row.product_id,
    color: row.color,
    frameSize: row.frame_size,
    sku: row.sku,
    sellingPrice: Number(row.selling_price),
    mrp: Number(row.mrp),
    weight: row.weight !== null ? Number(row.weight) : undefined,
    isActive: row.is_active,
    barcode: row.barcode ?? undefined,
    averageRating: Number(row.average_rating),
    reviewCount: row.review_count,
    images: (row.product_images ?? []).map(transformImage),
  };
}

function transformProduct(row: any) {
  return {
    id: row.id,
    categoryId: row.category_id,
    brandId: row.brand_id,
    modelNumber: row.model_number,
    productName: row.product_name,
    description: row.description ?? undefined,
    frameShape: row.frame_shape,
    frameMaterial: row.frame_material ?? undefined,
    gender: row.gender,
    isFeatured: row.is_featured,
    isActive: row.is_active,
    averageRating: Number(row.average_rating),
    reviewCount: row.review_count,
    variants: (row.product_variants ?? []).map(transformVariant),
  };
}

// Full nested select shared by list/detail/related — one place to change
// if the response shape needs to grow (e.g. lens options later).
const PRODUCT_SELECT = '*, product_variants(*, product_images(*))';

/* ------------------------------------------------------------------ */
/* GET /products  — also handles GET /products/search (same handler,   */
/* search is just the `q` query param)                                  */
/* ------------------------------------------------------------------ */
// NOTE on scale: minPrice/maxPrice filtering happens in-memory after the
// fetch, because it filters on a *variant's* price while pagination
// happens on the *product* row — Postgrest can't do that as a single
// query. Fine at ~200 products (BRD constraint); revisit with a proper
// SQL view/RPC if the catalog grows an order of magnitude.
export async function listProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const {
      category,
      brand,
      gender,
      frameShape,
      featured,
      q,
      minPrice,
      maxPrice,
      page = '1',
      limit = '20',
      sort = 'newest',
    } = req.query as Record<string, string>;

    let query = supabaseAdmin
      .from('products')
      .select(PRODUCT_SELECT)
      .is('deleted_at', null)
      .eq('is_active', true);

    if (category) query = query.eq('category_id', category);
    if (brand) query = query.eq('brand_id', brand);
    if (gender) query = query.eq('gender', gender);
    if (frameShape) query = query.eq('frame_shape', frameShape);
    if (featured) query = query.eq('is_featured', featured === 'true');
    if (q) query = query.or(`product_name.ilike.%${q}%,model_number.ilike.%${q}%,description.ilike.%${q}%`);

    if (sort === 'rating') query = query.order('average_rating', { ascending: false });
    else query = query.order('created_at', { ascending: false }); // 'newest' default

    const { data, error } = await query;
    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    let products = (data ?? []).map(transformProduct);

    // In-memory price filter, keyed off each product's cheapest active variant.
    if (minPrice || maxPrice) {
      const min = minPrice ? Number(minPrice) : 0;
      const max = maxPrice ? Number(maxPrice) : Infinity;
      products = products.filter((p) => {
        const prices = p.variants.filter((v: any) => v.isActive).map((v: any) => v.sellingPrice);
        if (!prices.length) return false;
        const lowest = Math.min(...prices);
        return lowest >= min && lowest <= max;
      });
    }

    if (sort === 'price_asc' || sort === 'price_desc') {
      products.sort((a, b) => {
        const aMin = Math.min(...a.variants.map((v: any) => v.sellingPrice), Infinity);
        const bMin = Math.min(...b.variants.map((v: any) => v.sellingPrice), Infinity);
        return sort === 'price_asc' ? aMin - bMin : bMin - aMin;
      });
    }

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const total = products.length;
    const start = (pageNum - 1) * limitNum;
    const paged = products.slice(start, start + limitNum);

    res.json({
      success: true,
      message: 'Products retrieved.',
      data: { products: paged, pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) } },
    });
  } catch (err) {
    next(err);
  }
}

/* ------------------------------------------------------------------ */
/* GET /products/:id                                                    */
/* ------------------------------------------------------------------ */
export async function getProductById(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;

    const { data, error } = await supabaseAdmin
      .from('products')
      .select(PRODUCT_SELECT)
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);
    if (!data) throw new ApiError(404, 'NOT_FOUND', 'Product not found.');

    res.json({ success: true, message: 'Product retrieved.', data: transformProduct(data) });
  } catch (err) {
    next(err);
  }
}

/* ------------------------------------------------------------------ */
/* GET /products/:id/variants                                           */
/* ------------------------------------------------------------------ */
export async function getProductVariants(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { data, error } = await supabaseAdmin
      .from('product_variants')
      .select('*, product_images(*)')
      .eq('product_id', id)
      .eq('is_active', true);

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    res.json({ success: true, message: 'Variants retrieved.', data: (data ?? []).map(transformVariant) });
  } catch (err) {
    next(err);
  }
}

/* ------------------------------------------------------------------ */
/* GET /products/:id/related                                           */
/* Same category, excluding self, capped at 8 — used for PDP "you may   */
/* also like" and doubles as Comparison's suggestion source.            */
/* ------------------------------------------------------------------ */
export async function getRelatedProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;

    const { data: current, error: currentErr } = await supabaseAdmin
      .from('products')
      .select('category_id')
      .eq('id', id)
      .maybeSingle();

    if (currentErr) throw new ApiError(500, 'QUERY_ERROR', currentErr.message);
    if (!current) throw new ApiError(404, 'NOT_FOUND', 'Product not found.');

    const { data, error } = await supabaseAdmin
      .from('products')
      .select(PRODUCT_SELECT)
      .eq('category_id', current.category_id)
      .neq('id', id)
      .is('deleted_at', null)
      .eq('is_active', true)
      .limit(8);

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    res.json({ success: true, message: 'Related products retrieved.', data: (data ?? []).map(transformProduct) });
  } catch (err) {
    next(err);
  }
}

/* ------------------------------------------------------------------ */
/* POST /products  (Owner)                                              */
/* Body: productSchema fields + variants: VariantRow[] (see admin's      */
/* ProductForm.tsx — variants aren't part of productSchema itself).      */
/* ------------------------------------------------------------------ */
export async function createProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const { categoryId, brandId, modelNumber, productName, description, frameShape, frameMaterial, gender, isFeatured, variants } = req.body;

    const { data: product, error } = await supabaseAdmin
      .from('products')
      .insert({
        category_id: categoryId,
        brand_id: brandId,
        model_number: modelNumber,
        product_name: productName,
        description,
        frame_shape: frameShape,
        frame_material: frameMaterial,
        gender: gender ?? 'Unisex',
        is_featured: Boolean(isFeatured),
      })
      .select()
      .single();

    if (error) throw new ApiError(409, 'INSERT_ERROR', error.message); // most likely: model_number already active

    if (Array.isArray(variants) && variants.length) {
      const rows = variants.map((v: any) => ({
        product_id: product.id,
        color: v.color,
        frame_size: v.frameSize || null,
        sku: v.sku,
        selling_price: v.sellingPrice,
        mrp: v.mrp,
        weight: v.weight ?? null,
        barcode: v.barcode || null,
      }));
      const { error: variantErr } = await supabaseAdmin.from('product_variants').insert(rows);
      if (variantErr) throw new ApiError(409, 'VARIANT_INSERT_ERROR', variantErr.message);
    }

    const { data: full } = await supabaseAdmin.from('products').select(PRODUCT_SELECT).eq('id', product.id).single();

    res.status(201).json({ success: true, message: 'Product created.', data: transformProduct(full) });
  } catch (err) {
    next(err);
  }
}

/* ------------------------------------------------------------------ */
/* PUT /products/:id  (Owner)                                           */
/* Variants: upserted by id (existing) or inserted (new, no id).        */
/* NOTE: does not delete variants removed from the payload — a variant  */
/* with existing orders/inventory shouldn't vanish silently. Deactivate */
/* it via isActive instead if it needs to stop selling.                 */
/* ------------------------------------------------------------------ */
export async function updateProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { categoryId, brandId, modelNumber, productName, description, frameShape, frameMaterial, gender, isFeatured, variants } = req.body;

    const updates: Record<string, unknown> = {};
    if (categoryId) updates.category_id = categoryId;
    if (brandId) updates.brand_id = brandId;
    if (modelNumber) updates.model_number = modelNumber;
    if (productName) updates.product_name = productName;
    if (description !== undefined) updates.description = description;
    if (frameShape) updates.frame_shape = frameShape;
    if (frameMaterial !== undefined) updates.frame_material = frameMaterial;
    if (gender) updates.gender = gender;
    if (isFeatured !== undefined) updates.is_featured = Boolean(isFeatured);

    const { data: updated, error } = await supabaseAdmin
      .from('products')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new ApiError(500, 'UPDATE_ERROR', error.message);
    if (!updated) throw new ApiError(404, 'NOT_FOUND', 'Product not found.');

    if (Array.isArray(variants)) {
      for (const v of variants) {
        const payload = {
          product_id: id,
          color: v.color,
          frame_size: v.frameSize || null,
          sku: v.sku,
          selling_price: v.sellingPrice,
          mrp: v.mrp,
          weight: v.weight ?? null,
          barcode: v.barcode || null,
        };
        if (v.id) {
          const { error: upErr } = await supabaseAdmin.from('product_variants').update(payload).eq('id', v.id);
          if (upErr) throw new ApiError(409, 'VARIANT_UPDATE_ERROR', upErr.message);
        } else {
          const { error: insErr } = await supabaseAdmin.from('product_variants').insert(payload);
          if (insErr) throw new ApiError(409, 'VARIANT_INSERT_ERROR', insErr.message);
        }
      }
    }

    const { data: full } = await supabaseAdmin.from('products').select(PRODUCT_SELECT).eq('id', id).single();

    res.json({ success: true, message: 'Product updated.', data: transformProduct(full) });
  } catch (err) {
    next(err);
  }
}

/* ------------------------------------------------------------------ */
/* DELETE /products/:id  (Owner) — archive, not hard delete.            */
/* ------------------------------------------------------------------ */
export async function archiveProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { error } = await supabaseAdmin
      .from('products')
      .update({ deleted_at: new Date().toISOString(), is_active: false })
      .eq('id', id);

    if (error) throw new ApiError(500, 'DELETE_ERROR', error.message);
    res.json({ success: true, message: 'Product archived.', data: {} });
  } catch (err) {
    next(err);
  }
}
