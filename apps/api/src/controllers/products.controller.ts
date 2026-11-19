import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';
import { calculateFitSize } from '../utils/fitSize.util';
import { StorageService } from '../services/storage.service';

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

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
function isUuid(val: unknown): boolean {
  return typeof val === 'string' && UUID_REGEX.test(val.trim());
}

function transformVariant(row: any) {
  const invList = Array.isArray(row.branch_inventory) ? row.branch_inventory : [];
  const totalStock = invList.reduce((acc: number, curr: any) => acc + (Number(curr.available_quantity) || 0), 0);

  return {
    id: row.id,
    productId: row.product_id,
    color: row.color,
    frameSize: row.frame_size,
    fitSize: row.fit_size,
    sku: row.sku,
    sellingPrice: Number(row.selling_price),
    mrp: Number(row.mrp),
    weight: row.weight !== null ? Number(row.weight) : undefined,
    isActive: row.is_active,
    barcode: row.barcode ?? undefined,
    averageRating: Number(row.average_rating),
    reviewCount: row.review_count,
    displayOrder: row.display_order ?? 0,
    display_order: row.display_order ?? 0,
    stockQuantity: totalStock,
    stock_quantity: totalStock,
    total_inventory: totalStock,
    images: (row.product_images ?? []).map(transformImage),
  };
}

function transformProduct(row: any) {
  const rawVariants = row.product_variants ?? [];
  const sortedVariants = [...rawVariants].sort(
    (a: any, b: any) => (a.display_order ?? 0) - (b.display_order ?? 0)
  );

  return {
    id: row.id,
    categoryId: row.category_id,
    brandId: row.brand_id,
    categoryName: row.categories?.category_name,
    brandName: row.brand?.brand_name || row.brands?.brand_name,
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
    gstRate: row.gst_rate !== null && row.gst_rate !== undefined ? Number(row.gst_rate) : 5,
    gst_rate: row.gst_rate !== null && row.gst_rate !== undefined ? Number(row.gst_rate) : 5,
    variants: sortedVariants.map(transformVariant),
    createdAt: row.created_at,
  };
}

// Full nested select shared by list/detail/related — one place to change
// if the response shape needs to grow (e.g. lens options later).
const PRODUCT_SELECT = '*, categories(category_name), brand:brands(id, brand_name), product_variants(*, product_images(*), branch_inventory(available_quantity))';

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
    const rawShape = (req.query.shape || req.query.frameShape) as string | undefined;
    const rawColor = (req.query.color || req.query.frameColor) as string | undefined;
    const rawMaterial = (req.query.material || req.query.frameMaterial) as string | undefined;
    const rawSearch = (req.query.search || req.query.q) as string | undefined;
    const rawBrand = req.query.brand as string | undefined;
    const rawCategory = req.query.category as string | undefined;
    const rawGender = req.query.gender as string | undefined;
    const rawPrice = (req.query.price || req.query.priceRange) as string | undefined;

    const {
      featured,
      page = '1',
      limit = '100',
      sort = 'newest',
      status,
    } = req.query as Record<string, string>;

    const normalizeStr = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    // Resolve category filtering
    let categoryIdsToFilter: string[] = [];
    if (rawCategory) {
      const rawCatTerms = rawCategory.split(',').map((s) => s.trim()).filter(Boolean);
      const uuidTerms = rawCatTerms.filter((id) => /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(id));
      const nonUuidTerms = rawCatTerms.filter((id) => !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(id));

      categoryIdsToFilter.push(...uuidTerms);

      if (nonUuidTerms.length > 0) {
        const { data: catData } = await supabaseAdmin
          .from('categories')
          .select('id, category_name');

        if (catData && catData.length > 0) {
          for (const term of nonUuidTerms) {
            const termNorm = normalizeStr(term);
            const matched = catData.find((c) => {
              const cNorm = normalizeStr(c.category_name);
              if (cNorm === termNorm || cNorm.includes(termNorm) || termNorm.includes(cNorm)) return true;
              // Aliases
              if (termNorm.includes('computer') && cNorm.includes('computer')) return true;
              if (termNorm.includes('clip') && cNorm.includes('clip')) return true;
              if (termNorm.includes('reading') && cNorm.includes('reading')) return true;
              return false;
            });
            if (matched && !categoryIdsToFilter.includes(matched.id)) {
              categoryIdsToFilter.push(matched.id);
            }
          }
        }
      }
    }

    const search = String(req.query.search || req.query.q || '').trim();
    let variantProductIds: string[] = [];
    let brandIds: string[] = [];
    let categoryIds: string[] = [];

    if (search) {
      // Sanitize search string for PostgREST .or() filter
      const cleanSearch = search.replace(/[,()]/g, ' ').trim();

      // 1. Resolve matching Brands
      const { data: matchedBrands } = await supabaseAdmin
        .from('brands')
        .select('id')
        .ilike('brand_name', `%${cleanSearch}%`);
      brandIds = (matchedBrands || []).map((b: any) => b.id);

      // 2. Resolve matching Categories
      const { data: matchedCategories } = await supabaseAdmin
        .from('categories')
        .select('id')
        .ilike('category_name', `%${cleanSearch}%`);
      categoryIds = (matchedCategories || []).map((c: any) => c.id);

      // 3. Resolve matching Variants by Color or SKU
      const { data: matchedVariants } = await supabaseAdmin
        .from('product_variants')
        .select('product_id')
        .or(`color.ilike.%${cleanSearch}%,sku.ilike.%${cleanSearch}%`);
      variantProductIds = Array.from(
        new Set((matchedVariants || []).map((v: any) => v.product_id).filter(Boolean))
      );
    }

    let baseQuery = supabaseAdmin
      .from('products')
      .select(PRODUCT_SELECT)
      .order('display_order', { referencedTable: 'product_variants', ascending: true });

    if (status === 'archived') {
      baseQuery = baseQuery.not('deleted_at', 'is', null);
    } else {
      baseQuery = baseQuery.is('deleted_at', null);
      if (status === 'inactive') {
        baseQuery = baseQuery.eq('is_active', false);
      } else if (status === 'active') {
        baseQuery = baseQuery.eq('is_active', true);
      }
    }

    if (featured) baseQuery = baseQuery.eq('is_featured', featured === 'true');
    if (search) {
      const cleanSearch = search.replace(/[,()]/g, ' ').trim();

      // 4. Build composite OR clause across all relevant product fields
      const orClauses = [
        `product_name.ilike.%${cleanSearch}%`,
        `model_number.ilike.%${cleanSearch}%`,
        `frame_shape.ilike.%${cleanSearch}%`,
        `frame_material.ilike.%${cleanSearch}%`,
        `gender.ilike.%${cleanSearch}%`,
        `description.ilike.%${cleanSearch}%`
      ];

      if (brandIds.length > 0) {
        orClauses.push(`brand_id.in.(${brandIds.join(',')})`);
      }
      if (categoryIds.length > 0) {
        orClauses.push(`category_id.in.(${categoryIds.join(',')})`);
      }
      if (variantProductIds.length > 0) {
        orClauses.push(`id.in.(${variantProductIds.slice(0, 100).join(',')})`);
      }

      baseQuery = baseQuery.or(orClauses.join(','));
    }

    const { data, error } = await baseQuery;
    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    let baseProducts = (data ?? []).map(transformProduct);

    const brandTerms = rawBrand ? rawBrand.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const shapeTerms = rawShape ? rawShape.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const colorTerms = rawColor ? rawColor.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const materialTerms = rawMaterial ? rawMaterial.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const genderTerms = rawGender ? rawGender.split(',').map((s) => s.trim()).filter(Boolean) : [];

    const parsedFilters = {
      categoryIds: categoryIdsToFilter,
      brandTerms,
      genders: genderTerms,
      shapes: shapeTerms,
      colors: colorTerms,
      materials: materialTerms,
      search: search,
      priceRanges: rawPrice ? rawPrice.split(',').map((s) => s.trim()).filter(Boolean).map((r) => {
         if (r === 'Under ₹1000') return { min: 0, max: 999 };
         if (r === '₹1000 - ₹1999') return { min: 1000, max: 1999 };
         if (r === '₹2000 - ₹2999') return { min: 2000, max: 2999 };
         if (r === '₹3000 & Above') return { min: 3000, max: Infinity };
         
         const [minStr, maxStr] = r.split('-');
         const min = minStr && minStr !== 'null' && !isNaN(Number(minStr)) ? Number(minStr) : 0;
         const max = maxStr && maxStr !== 'null' && !isNaN(Number(maxStr)) ? Number(maxStr) : Infinity;
         return { min, max };
      }) : []
    };

    const productMatchesFilters = (p: any, filters: typeof parsedFilters) => {
      if (filters.categoryIds && filters.categoryIds.length > 0 && !filters.categoryIds.includes(p.categoryId)) {
        return false;
      }
      
      if (filters.brandTerms && filters.brandTerms.length > 0) {
        const matchesBrand = filters.brandTerms.some((term: string) => {
          const termNorm = normalizeStr(term);
          if (p.brandId && p.brandId.toLowerCase() === term.toLowerCase()) return true;
          if (p.brandName) {
            const bNameNorm = normalizeStr(p.brandName);
            if (bNameNorm === termNorm || bNameNorm.includes(termNorm) || termNorm.includes(bNameNorm)) return true;
          }
          return false;
        });
        if (!matchesBrand) return false;
      }

      if (filters.genders && filters.genders.length > 0) {
        const matchesGender = filters.genders.some((g: string) => {
          const gNorm = g.toLowerCase();
          const pNorm = (p.gender || '').toLowerCase();
          return pNorm === gNorm || pNorm === 'unisex';
        });
        if (!matchesGender) return false;
      }

      if (filters.shapes && filters.shapes.length > 0) {
        const pShapeNorm = normalizeStr(p.frameShape || '');
        const matchesShape = filters.shapes.some((s: string) => {
          const sNorm = normalizeStr(s);
          return pShapeNorm === sNorm || pShapeNorm.includes(sNorm) || sNorm.includes(pShapeNorm);
        });
        if (!matchesShape) return false;
      }

      if (filters.materials && filters.materials.length > 0) {
        const pMatNorm = normalizeStr(p.frameMaterial || '');
        const matchesMaterial = filters.materials.some((m: string) => {
          const mNorm = normalizeStr(m);
          return pMatNorm === mNorm || pMatNorm.includes(mNorm) || mNorm.includes(pMatNorm);
        });
        if (!matchesMaterial) return false;
      }
      
      const activeVariants = p.variants.filter((v: any) => v.isActive);

      if (filters.colors && filters.colors.length > 0) {
        if (activeVariants.length === 0) return false;
        const matchesColor = activeVariants.some((v: any) => {
          const vColorNorm = normalizeStr(v.color || '');
          return filters.colors.some((c: string) => {
            const cNorm = normalizeStr(c);
            return vColorNorm === cNorm || vColorNorm.includes(cNorm) || cNorm.includes(vColorNorm);
          });
        });
        if (!matchesColor) return false;
      }

      if (filters.priceRanges && filters.priceRanges.length > 0) {
         if (activeVariants.length === 0) return false;
         const prices = activeVariants.map((v: any) => v.sellingPrice);
         if (!prices.length) return false;
         const lowest = Math.min(...prices);
         const matchesPrice = filters.priceRanges.some((r: any) => lowest >= r.min && lowest <= r.max);
         if (!matchesPrice) return false;
      }

      if (filters.search) {
        const qNorm = filters.search.toLowerCase();
        const pName = (p.productName || '').toLowerCase();
        const pModel = (p.modelNumber || '').toLowerCase();
        const bName = (p.brandName || '').toLowerCase();
        const cName = (p.categoryName || '').toLowerCase();
        const pDesc = (p.description || '').toLowerCase();
        const pShape = (p.frameShape || '').toLowerCase();
        const pMat = (p.frameMaterial || '').toLowerCase();
        const pGender = (p.gender || '').toLowerCase();
        const hasVariantMatch = activeVariants.some((v: any) =>
          (v.sku && v.sku.toLowerCase().includes(qNorm)) ||
          (v.color && v.color.toLowerCase().includes(qNorm))
        );
        const matchesSearch =
          pName.includes(qNorm) ||
          pModel.includes(qNorm) ||
          bName.includes(qNorm) ||
          cName.includes(qNorm) ||
          pDesc.includes(qNorm) ||
          pShape.includes(qNorm) ||
          pMat.includes(qNorm) ||
          pGender.includes(qNorm) ||
          hasVariantMatch;
        if (!matchesSearch) return false;
      }

      return true;
    };

    const facets = {
      categories: {} as Record<string, number>,
      brands: {} as Record<string, number>,
      genders: { 'Men': 0, 'Women': 0, 'Unisex': 0, 'Kids': 0 } as Record<string, number>,
      frameShapes: { 'Square': 0, 'Rectangle': 0, 'Cat Eye': 0, 'Round': 0, 'Wayfarer': 0 } as Record<string, number>,
      materials: { 'Acetate': 0, 'TR90': 0 } as Record<string, number>,
      colors: {} as Record<string, number>,
      priceRanges: {
        'Under ₹1000': 0,
        '₹1000 - ₹1999': 0,
        '₹2000 - ₹2999': 0,
        '₹3000 & Above': 0
      }
    };

    for (const p of baseProducts) {
       if (productMatchesFilters(p, { ...parsedFilters, categoryIds: [] })) {
          if (p.categoryName) facets.categories[p.categoryName] = (facets.categories[p.categoryName] || 0) + 1;
       }
       if (productMatchesFilters(p, { ...parsedFilters, brandTerms: [] })) {
          if (p.brandName) facets.brands[p.brandName] = (facets.brands[p.brandName] || 0) + 1;
       }
       if (productMatchesFilters(p, { ...parsedFilters, genders: [] })) {
          if (p.gender) facets.genders[p.gender] = (facets.genders[p.gender] || 0) + 1;
       }
       if (productMatchesFilters(p, { ...parsedFilters, shapes: [] })) {
          if (p.frameShape) facets.frameShapes[p.frameShape] = (facets.frameShapes[p.frameShape] || 0) + 1;
       }
       if (productMatchesFilters(p, { ...parsedFilters, materials: [] })) {
          if (p.frameMaterial) facets.materials[p.frameMaterial] = (facets.materials[p.frameMaterial] || 0) + 1;
       }
       if (productMatchesFilters(p, { ...parsedFilters, colors: [] })) {
          const activeVariants = p.variants.filter((v: any) => v.isActive);
          const colors = new Set<string>();
          for (const v of activeVariants) if (v.color) colors.add(v.color.toLowerCase());
          for (const c of colors) {
             const titleColor = c.charAt(0).toUpperCase() + c.slice(1);
             facets.colors[titleColor] = (facets.colors[titleColor] || 0) + 1;
          }
       }
       if (productMatchesFilters(p, { ...parsedFilters, priceRanges: [] })) {
          const activeVariants = p.variants.filter((v: any) => v.isActive);
          if (activeVariants.length > 0) {
             let minPriceForProduct = Infinity;
             for (const v of activeVariants) if (v.sellingPrice < minPriceForProduct) minPriceForProduct = v.sellingPrice;
             if (minPriceForProduct < 1000) facets.priceRanges['Under ₹1000']++;
             else if (minPriceForProduct <= 1999) facets.priceRanges['₹1000 - ₹1999']++;
             else if (minPriceForProduct <= 2999) facets.priceRanges['₹2000 - ₹2999']++;
             else if (minPriceForProduct !== Infinity) facets.priceRanges['₹3000 & Above']++;
          }
       }
    }

    let products = baseProducts.filter(p => productMatchesFilters(p, parsedFilters));

    if (sort === 'price_asc' || sort === 'price_desc') {
      products.sort((a, b) => {
        const aMin = Math.min(...a.variants.map((v: any) => v.sellingPrice), Infinity);
        const bMin = Math.min(...b.variants.map((v: any) => v.sellingPrice), Infinity);
        return sort === 'price_asc' ? aMin - bMin : bMin - aMin;
      });
    } else if (sort === 'rating') {
      products.sort((a, b) => b.averageRating - a.averageRating);
    } else {
      products.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const total = products.length;
    const start = (pageNum - 1) * limitNum;
    const paged = products.slice(start, start + limitNum);
    const hasMore = total > start + limitNum;

    res.json({
      success: true,
      message: 'Products retrieved.',
      data: { 
        products: paged, 
        facets,
        pagination: { 
          page: pageNum, 
          limit: limitNum, 
          total, 
          totalPages: Math.ceil(total / limitNum),
          hasMore
        } 
      },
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
      .order('display_order', { referencedTable: 'product_variants', ascending: true })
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
      .select('*, product_images(*), branch_inventory(available_quantity)')
      .eq('product_id', id)
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    const sorted = (data ?? []).sort((a: any, b: any) => (a.display_order ?? 0) - (b.display_order ?? 0));
    res.json({ success: true, message: 'Variants retrieved.', data: sorted.map(transformVariant) });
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
/* GET /products/:id/similar                                           */
/* Fallback logic for small inventory: Match Category+Shape+Gender,    */
/* then Category+Shape, then Category. Exclude self, limit 4.           */
/* ------------------------------------------------------------------ */
export async function getSimilarProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;

    const { data: current, error: currentErr } = await supabaseAdmin
      .from('products')
      .select('category_id, frame_shape, gender')
      .eq('id', id)
      .maybeSingle();

    if (currentErr) throw new ApiError(500, 'QUERY_ERROR', currentErr.message);
    if (!current) throw new ApiError(404, 'NOT_FOUND', 'Product not found.');

    let results: any[] = [];
    const limit = 4;

    // Condition 1: category, frame_shape, gender
    const { data: cond1 } = await supabaseAdmin
      .from('products')
      .select(PRODUCT_SELECT)
      .eq('category_id', current.category_id)
      .eq('frame_shape', current.frame_shape)
      .eq('gender', current.gender)
      .neq('id', id)
      .is('deleted_at', null)
      .eq('is_active', true)
      .limit(limit);

    if (cond1) results.push(...cond1);

    // Condition 2: category, frame_shape
    if (results.length < limit) {
      const existingIds = results.map(r => r.id);
      const { data: cond2 } = await supabaseAdmin
        .from('products')
        .select(PRODUCT_SELECT)
        .eq('category_id', current.category_id)
        .eq('frame_shape', current.frame_shape)
        .neq('id', id)
        .not('id', 'in', `(${existingIds.length ? existingIds.join(',') : '00000000-0000-0000-0000-000000000000'})`)
        .is('deleted_at', null)
        .eq('is_active', true)
        .limit(limit - results.length);

      if (cond2) results.push(...cond2);
    }

    // Condition 3: category only
    if (results.length < limit) {
      const existingIds = results.map(r => r.id);
      const { data: cond3 } = await supabaseAdmin
        .from('products')
        .select(PRODUCT_SELECT)
        .eq('category_id', current.category_id)
        .neq('id', id)
        .not('id', 'in', `(${existingIds.length ? existingIds.join(',') : '00000000-0000-0000-0000-000000000000'})`)
        .is('deleted_at', null)
        .eq('is_active', true)
        .limit(limit - results.length);

      if (cond3) results.push(...cond3);
    }

    res.json({ success: true, message: 'Similar products retrieved.', data: results.map(transformProduct) });
  } catch (err) {
    next(err);
  }
}

/* ------------------------------------------------------------------ */
/* GET /products/recommendations                                       */
/* Query: ?faceShape=Oblong|Round|Oval|Square|Heart                   */
/* ------------------------------------------------------------------ */
const FACE_SHAPE_MAP: Record<string, string[]> = {
  Oval: ['Wayfarer', 'Rectangle', 'Square'],
  Round: ['Rectangle', 'Square', 'Wayfarer'],
  Square: ['Round', 'Cat Eye'],
  Heart: ['Round', 'Cat Eye', 'Wayfarer'],
  Oblong: ['Square', 'Round', 'Wayfarer'],
};

export async function getFaceShapeRecommendations(req: Request, res: Response, next: NextFunction) {
  try {
    const rawFaceShape = (req.query.faceShape as string || '').trim();
    const matchedKey = Object.keys(FACE_SHAPE_MAP).find(
      (k) => k.toLowerCase() === rawFaceShape.toLowerCase()
    );

    const recommendedShapes = matchedKey
      ? FACE_SHAPE_MAP[matchedKey]
      : ['Wayfarer', 'Rectangle', 'Square', 'Round', 'Cat Eye'];

    const orCondition = recommendedShapes.map((s) => `frame_shape.ilike.%${s}%`).join(',');

    const { data, error } = await supabaseAdmin
      .from('products')
      .select(`*, brands(id, brand_name), categories(id, category_name), product_variants(*, product_images(*), branch_inventory(available_quantity))`)
      .eq('is_active', true)
      .is('deleted_at', null)
      .or(orCondition)
      .order('created_at', { ascending: false })
      .limit(16);

    if (error) {
      console.error('[ProductsController] Face shape recommendation query error:', error);
      throw new ApiError(500, 'DB_ERROR', error.message);
    }

    const FALLBACK_IMG = 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&q=80&w=400&h=400';

    const products = (data || []).map((row: any) => {
      const variants = row.product_variants || [];
      const firstVariant = variants[0] || {};
      const images = firstVariant.product_images || [];
      const primaryImg = images.find((i: any) => i.is_primary)?.image_url || images[0]?.image_url || FALLBACK_IMG;

      const price = Number(firstVariant.selling_price) || 0;
      const originalPrice = Number(firstVariant.mrp) || price;
      const discount = originalPrice > price ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;
      const colors = [...new Set(variants.map((v: any) => v.color).filter(Boolean))] as string[];

      return {
        id: row.id,
        name: row.product_name,
        productName: row.product_name,
        brand: row.brands?.brand_name || 'SecondEye',
        brandName: row.brands?.brand_name || 'SecondEye',
        price,
        sellingPrice: price,
        originalPrice,
        mrp: originalPrice,
        discount,
        rating: Number(row.average_rating) || 4.5,
        reviewCount: row.review_count || 12,
        frameWidth: firstVariant.frame_size || '135mm',
        faceWidth: 'Medium',
        colors,
        category: row.categories?.category_name || 'Eyeglasses',
        categoryName: row.categories?.category_name || 'Eyeglasses',
        gender: row.gender || 'Unisex',
        shape: row.frame_shape || 'Square',
        frameShape: row.frame_shape || 'Square',
        tags: row.is_featured ? ['Bestseller'] : [],
        imageUrl: primaryImg,
        variants: variants.map(transformVariant),
        defaultVariantId: firstVariant.id,
        _raw: row,
      };
    });

    res.json({ success: true, data: products });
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
    const {
      categoryId,
      category_id,
      brandId,
      brand_id,
      modelNumber,
      productName,
      description,
      frameShape,
      frameMaterial,
      gender,
      isFeatured,
      isActive,
      variants,
    } = req.body;

    const rawCategory = categoryId || category_id;
    const rawBrand = brandId || brand_id;

    if (!rawCategory) {
      throw new ApiError(400, 'INVALID_CATEGORY', 'Category is required.');
    }
    if (!rawBrand) {
      throw new ApiError(400, 'INVALID_BRAND', 'Brand is required.');
    }

    // Resolve Category by UUID or exact name
    let resolvedCategoryId = String(rawCategory).trim();
    if (!isUuid(resolvedCategoryId)) {
      const { data: catData } = await supabaseAdmin
        .from('categories')
        .select('id')
        .ilike('category_name', resolvedCategoryId)
        .maybeSingle();

      if (!catData?.id) {
        throw new ApiError(400, 'INVALID_CATEGORY', `Category "${resolvedCategoryId}" not found.`);
      }
      resolvedCategoryId = catData.id;
    }

    // Resolve Brand by UUID or exact name
    let resolvedBrandId = String(rawBrand).trim();
    if (!isUuid(resolvedBrandId)) {
      const { data: brandData } = await supabaseAdmin
        .from('brands')
        .select('id')
        .ilike('brand_name', resolvedBrandId)
        .maybeSingle();

      if (!brandData?.id) {
        throw new ApiError(400, 'INVALID_BRAND', `Brand "${resolvedBrandId}" not found.`);
      }
      resolvedBrandId = brandData.id;
    }

    const files = (req.files as Express.Multer.File[]) || [];
    const fileMap = new Map<string, Express.Multer.File>();
    files.forEach(f => fileMap.set(f.originalname, f));

    // 1. Generate IDs so we can upload files first
    const productId = randomUUID();
    const processedVariants = Array.isArray(variants) ? variants.map((v: any) => ({
      ...v,
      id: randomUUID(),
      processedImages: [] as any[]
    })) : [];

    // 2. Upload Images first! Abort if any fail.
    for (const v of processedVariants) {
      if (Array.isArray(v.images) && v.images.length > 0) {
        for (let idx = 0; idx < v.images.length; idx++) {
          const img = v.images[idx];
          let finalUrl = img.imageUrl;
          const matchedFile = fileMap.get(img.imageUrl);

          if (matchedFile) {
             const cleanFileName = matchedFile.originalname.replace(/^variant_\d+_image_\d+_/, '');
             try {
               finalUrl = await StorageService.uploadBuffer(
                 'products',
                 `${productId}-${v.id}-${cleanFileName}`,
                 matchedFile.buffer,
                 matchedFile.mimetype
               );
             } catch (uploadError) {
               console.error('Image upload failed:', uploadError);
               throw new ApiError(500, 'UPLOAD_ERROR', `Failed to upload image: ${cleanFileName}`);
             }
          }

          v.processedImages.push({
             id: (img.id && isUuid(img.id)) ? img.id : randomUUID(),
             variant_id: v.id,
             image_url: finalUrl,
             display_order: idx,
             is_primary: idx === 0,
             alt_text: `${productName} ${v.color || 'Variant'} - Image ${idx + 1}`.trim()
          });
        }
      }
    }

    // 3. Database Inserts
    const { data: product, error } = await supabaseAdmin
      .from('products')
      .insert({
        id: productId,
        category_id: resolvedCategoryId,
        brand_id: resolvedBrandId,
        model_number: String(modelNumber).trim(),
        product_name: String(productName).trim(),
        description: description ? String(description).trim() : null,
        frame_shape: frameShape ? String(frameShape).trim() : null,
        frame_material: frameMaterial ? String(frameMaterial).trim() : null,
        gender: gender ?? 'Unisex',
        is_featured: Boolean(isFeatured),
        is_active: isActive !== undefined ? Boolean(isActive) : true,
        gst_rate: (req.body.gst_rate ?? req.body.gstRate) != null ? Number(req.body.gst_rate ?? req.body.gstRate) : 5.00,
      })
      .select()
      .single();

    if (error) {
      console.error('Product insert error:', error);
      const isDuplicateModel = error.message?.includes('uq_products_model_number_active') || 
                               (error as any).details?.includes('uq_products_model_number_active');
      
      if (isDuplicateModel) {
        return res.status(409).json({ 
          success: false, 
          message: 'A product with this Model Number already exists. Please edit the existing product to add new variants.' 
        });
      }

      return res.status(400).json({ success: false, message: 'DB Insert Failed (Product)', details: error.message });
    }

    if (processedVariants.length) {
      const rows = processedVariants.map((v: any, idx: number) => {
        const color = (v.color || 'Standard').trim();
        const sku = (v.sku || `${modelNumber || 'SE'}-${color.toUpperCase().replace(/\s+/g, '')}-${idx + 1}`).trim();
        const sellingPrice = Number(v.sellingPrice ?? v.selling_price) || 0;
        let mrp = Number(v.mrp) || sellingPrice;
        if (mrp < sellingPrice) {
          mrp = sellingPrice;
        }

        return {
          id: v.id,
          product_id: product.id,
          color,
          frame_size: v.frameSize || v.frame_size || null,
          fit_size: v.fitSize || v.fit_size || calculateFitSize(v.frameSize || v.frame_size),
          sku,
          selling_price: sellingPrice,
          mrp,
          weight: v.weight != null ? Number(v.weight) : null,
          barcode: v.barcode || null,
          display_order: Number(v.display_order ?? v.displayOrder ?? idx) || 0,
        };
      });

      const { data: insertedVariants, error: variantErr } = await supabaseAdmin
        .from('product_variants')
        .insert(rows)
        .select();

      if (variantErr) {
        console.error('Variant insert error:', variantErr);
        return res.status(400).json({ success: false, message: 'DB Insert Failed (Variants)', details: variantErr.message });
      }

      // Automatically insert default inventory rows in branch_inventory (available_quantity: 0) for each active branch
      const { data: activeBranches } = await supabaseAdmin
        .from('branches')
        .select('id')
        .eq('is_active', true);

      if (activeBranches && activeBranches.length > 0 && insertedVariants && insertedVariants.length > 0) {
        const inventoryRows: any[] = [];
        for (const variant of insertedVariants) {
          for (const branch of activeBranches) {
            inventoryRows.push({
              branch_id: branch.id,
              variant_id: variant.id,
              available_quantity: 0,
              reserved_quantity: 0,
            });
          }
        }
        if (inventoryRows.length > 0) {
          const { error: invErr } = await supabaseAdmin
            .from('branch_inventory')
            .upsert(inventoryRows, { onConflict: 'branch_id,variant_id', ignoreDuplicates: true });
          if (invErr) {
            console.error('[createProduct] Warning: Failed to insert default branch_inventory rows:', invErr);
          }
        }
      }

      // Insert images
      const imageRows: any[] = [];
      for (const v of processedVariants) {
        if (v.processedImages.length > 0) {
          imageRows.push(...v.processedImages);
        }
      }
      
      if (imageRows.length > 0) {
        const { error: imgErr } = await supabaseAdmin.from('product_images').insert(imageRows);
        if (imgErr) {
          console.error('Image insert error:', imgErr);
          return res.status(400).json({ success: false, message: 'DB Insert Failed (Images)', details: imgErr.message });
        }
      }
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
    const { categoryId, brandId, modelNumber, productName, description, frameShape, frameMaterial, gender, isFeatured, isActive, variants } = req.body;

    const files = (req.files as Express.Multer.File[]) || [];
    const fileMap = new Map<string, Express.Multer.File>();
    files.forEach(f => fileMap.set(f.originalname, f));

    // Phase 1: Upload images for all variants BEFORE DB operations
    if (Array.isArray(variants)) {
      for (const v of variants) {
        if (!v.id) v.id = randomUUID(); // Generate ID for new variants so upload path is deterministic

        if (Array.isArray(v.images)) {
          for (let idx = 0; idx < v.images.length; idx++) {
            const img = v.images[idx];
            const matchedFile = fileMap.get(img.imageUrl);

            if (matchedFile) {
               const cleanFileName = matchedFile.originalname.replace(/^variant_\d+_image_\d+_/, '');
               try {
                 img.imageUrl = await StorageService.uploadBuffer(
                   'products',
                   `${id}-${v.id}-${cleanFileName}`,
                   matchedFile.buffer,
                   matchedFile.mimetype
                 );
               } catch (uploadError) {
                 console.error('Image upload failed:', uploadError);
                 throw new ApiError(500, 'UPLOAD_ERROR', `Failed to upload image: ${cleanFileName}`);
               }
            }
          }
        }
      }
    }

    // Phase 2: DB Updates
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
    if (isActive !== undefined) updates.is_active = Boolean(isActive);
    const gstRateVal = req.body.gst_rate ?? req.body.gstRate;
    if (gstRateVal !== undefined && gstRateVal !== null && !isNaN(Number(gstRateVal))) {
      updates.gst_rate = Number(gstRateVal);
    }

    const { data: updated, error } = await supabaseAdmin
      .from('products')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new ApiError(500, 'UPDATE_ERROR', error.message);
    if (!updated) throw new ApiError(404, 'NOT_FOUND', 'Product not found.');

    if (Array.isArray(variants)) {
      for (let vIdx = 0; vIdx < variants.length; vIdx++) {
        const v = variants[vIdx];
        const payload = {
          id: v.id, // we ensure v.id exists from phase 1
          product_id: id,
          color: v.color,
          frame_size: v.frameSize || null,
          fit_size: v.fitSize || v.fit_size || calculateFitSize(v.frameSize),
          sku: v.sku,
          selling_price: Number(v.sellingPrice) || 0,
          mrp: Number(v.mrp) || 0,
          weight: v.weight != null ? Number(v.weight) : null,
          barcode: v.barcode || null,
          display_order: Number(v.display_order ?? v.displayOrder ?? vIdx) || 0,
        };

        // Upsert variant
        const { error: upsertErr } = await supabaseAdmin.from('product_variants').upsert(payload);
        if (upsertErr) {
          console.error('Variant upsert error:', upsertErr);
          return res.status(400).json({ success: false, message: 'DB Upsert Failed (Variant)', details: upsertErr.message });
        }

        // Sync images for this variant
        if (Array.isArray(v.images)) {
          const { data: existingImages, error: fetchErr } = await supabaseAdmin
            .from('product_images')
            .select('id, image_url')
            .eq('variant_id', v.id);

          if (fetchErr) {
            console.error('Failed to fetch existing images:', fetchErr);
            return res.status(500).json({ success: false, message: 'DB Error fetching images', details: fetchErr.message });
          }

          const incomingUrls = new Set(v.images.map((img: any) => img.imageUrl).filter(Boolean));
          const missingImages = (existingImages || []).filter((extImg: any) => !incomingUrls.has(extImg.image_url));
          const missingIds = missingImages.map((extImg: any) => extImg.id);

          // Smart Delete: Delete only the rows that are missing
          if (missingIds.length > 0) {
            for (const mi of missingImages) {
              if (mi.image_url) {
                StorageService.deleteFile(mi.image_url).catch((err) =>
                  console.warn('Failed to delete removed product image from R2:', err)
                );
              }
            }
            const { error: delErr } = await supabaseAdmin.from('product_images').delete().in('id', missingIds);
            if (delErr) {
              console.error('Image delete error:', delErr);
            }
          }

          if (v.images.length > 0) {
            const existingRows: any[] = [];
            const newRows: any[] = [];

            for (let idx = 0; idx < v.images.length; idx++) {
              const img = v.images[idx];
              const finalUrl = img.imageUrl; // already updated in phase 1
              let existingId: string | null = null;

              const extImg = (existingImages || []).find((e: any) => e.image_url === finalUrl);
              if (extImg) {
                existingId = extImg.id;
              } else if (img.id && isUuid(img.id) && (existingImages || []).some((e: any) => e.id === img.id)) {
                existingId = img.id;
              }

              const baseRow = {
                variant_id: v.id,
                image_url: finalUrl,
                display_order: idx,
                is_primary: idx === 0,
                alt_text: `${productName || updated.product_name} ${v.color} - Image ${idx + 1}`.trim(),
              };

              if (existingId) {
                existingRows.push({
                  ...baseRow,
                  id: existingId,
                });
              } else {
                newRows.push({
                  ...baseRow,
                  id: (img.id && isUuid(img.id)) ? img.id : randomUUID(),
                });
              }
            }

            if (existingRows.length > 0) {
              const { error: upsertErr } = await supabaseAdmin.from('product_images').upsert(existingRows);
              if (upsertErr) {
                console.error('Image update error (existing images):', upsertErr);
                return res.status(400).json({ success: false, message: 'DB Update Failed (Existing Images)', details: upsertErr.message });
              }
            }

            if (newRows.length > 0) {
              const { error: insertErr } = await supabaseAdmin.from('product_images').insert(newRows);
              if (insertErr) {
                console.error('Image insert error (new images):', insertErr);
                return res.status(400).json({ success: false, message: 'DB Insert Failed (New Images)', details: insertErr.message });
              }
            }
          }
        }
      }
    }

    const { data: full } = await supabaseAdmin
      .from('products')
      .select(PRODUCT_SELECT)
      .eq('id', id)
      .order('display_order', { referencedTable: 'product_variants', ascending: true })
      .single();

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

/* ------------------------------------------------------------------ */
/* PUT /products/:id/restore (Owner) — restore an archived product.     */
/* ------------------------------------------------------------------ */
export async function restoreProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { error } = await supabaseAdmin
      .from('products')
      .update({ deleted_at: null, is_active: false })
      .eq('id', id);

    if (error) throw new ApiError(500, 'RESTORE_ERROR', error.message);
    res.json({ success: true, message: 'Product restored to Draft.', data: {} });
  } catch (err) {
    next(err);
  }
}

/* ------------------------------------------------------------------ */
/* DELETE /products/images/:id (Owner) — delete image and purge R2   */
/* ------------------------------------------------------------------ */
export async function deleteProductImage(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { data: img } = await supabaseAdmin
      .from('product_images')
      .select('image_url')
      .eq('id', id)
      .maybeSingle();

    if (img?.image_url) {
      await StorageService.deleteFile(img.image_url).catch((e) =>
        console.warn('Failed to delete image from R2:', e)
      );
    }

    const { error } = await supabaseAdmin.from('product_images').delete().eq('id', id);
    if (error) throw new ApiError(500, 'DELETE_ERROR', error.message);

    res.json({ success: true, message: 'Product image deleted from DB and R2.', data: {} });
  } catch (err) {
    next(err);
  }
}

/* ------------------------------------------------------------------ */
/* GET /products/:id/reviews                                          */
/* ------------------------------------------------------------------ */
export async function getProductReviews(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;

    const { data: reviews, error } = await supabaseAdmin
      .from('product_reviews')
      .select('id, rating, title, comment, images, is_approved, created_at, user_id, users!product_reviews_user_id_fkey(full_name)')
      .eq('product_id', id)
      .eq('is_approved', true)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[ProductsController] getProductReviews error:', error);
      throw new ApiError(500, 'DB_ERROR', error.message);
    }

    const list = reviews || [];
    const total = list.length;
    const breakdown: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    list.forEach((r: any) => {
      const star = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5)));
      breakdown[star] = (breakdown[star] || 0) + 1;
    });

    const breakdownPct: Record<number, number> = {
      5: total ? Math.round((breakdown[5] / total) * 100) : 0,
      4: total ? Math.round((breakdown[4] / total) * 100) : 0,
      3: total ? Math.round((breakdown[3] / total) * 100) : 0,
      2: total ? Math.round((breakdown[2] / total) * 100) : 0,
      1: total ? Math.round((breakdown[1] / total) * 100) : 0,
    };

    const avgRating = total > 0
      ? Number((list.reduce((acc: number, r: any) => acc + (Number(r.rating) || 0), 0) / total).toFixed(1))
      : 0;

    const formattedReviews = list.map((r: any) => ({
      id: r.id,
      rating: Number(r.rating),
      title: r.title || '',
      comment: r.comment || '',
      images: Array.isArray(r.images) ? r.images : [],
      createdAt: r.created_at,
      userName: r.users?.full_name || 'Verified Customer',
    }));

    const responseData = {
      averageRating: avgRating,
      reviewCount: total,
      breakdown: breakdownPct,
      reviews: formattedReviews,
    };

    return res.json({
      success: true,
      data: responseData,
      ...responseData,
    });
  } catch (err) {
    next(err);
  }
}

/* ------------------------------------------------------------------ */
/* POST /products/:id/reviews (Authenticated)                         */
/* ------------------------------------------------------------------ */
export async function createProductReview(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const user = req.user!;
    const { rating, title, comment, variantId } = req.body;

    const numRating = Math.min(5, Math.max(1, Math.round(Number(rating))));
    if (isNaN(numRating) || numRating < 1 || numRating > 5) {
      throw new ApiError(400, 'BAD_REQUEST', 'Rating must be a number between 1 and 5.');
    }

    // Handle up to 4 user-uploaded review photos to Cloudflare R2
    const files = (req.files as Express.Multer.File[]) || [];
    const uploadedUrls: string[] = [];

    for (const file of files) {
      try {
        const url = await StorageService.uploadReviewImage(
          file.buffer,
          file.originalname,
          file.mimetype,
          id
        );
        uploadedUrls.push(url);
      } catch (uploadErr) {
        console.error('[createProductReview] Failed to upload review image:', uploadErr);
      }
    }

    const imageUrls = [
      ...uploadedUrls,
      ...(Array.isArray(req.body.imageUrls) ? req.body.imageUrls : req.body.imageUrls ? [req.body.imageUrls] : []),
      ...(Array.isArray(req.body.images) ? req.body.images : typeof req.body.images === 'string' ? [req.body.images] : []),
    ];

    const { data: newReview, error: insertErr } = await supabaseAdmin
      .from('product_reviews')
      .insert({
        product_id: req.params.id,
        product_variant_id: variantId || null,
        user_id: (req as any).user.id,
        rating: Number(rating),
        title: title?.trim() || null,
        comment: comment?.trim() || null,
        images: imageUrls || [],
        is_approved: true,
      })
      .select('*, users!product_reviews_user_id_fkey(full_name)')
      .single();

    if (insertErr) {
      console.error('[ProductsController] createProductReview error:', insertErr);
      throw new ApiError(500, 'REVIEW_INSERT_FAILED', insertErr.message);
    }

    return res.status(201).json({
      success: true,
      message: 'Review submitted successfully.',
      data: {
        id: newReview.id,
        rating: Number(newReview.rating),
        title: newReview.title || '',
        comment: newReview.comment || '',
        images: Array.isArray(newReview.images) ? newReview.images : imageUrls,
        createdAt: newReview.created_at,
        userName: newReview.users?.full_name || 'Verified Customer',
      },
      review: {
        id: newReview.id,
        rating: Number(newReview.rating),
        title: newReview.title || '',
        comment: newReview.comment || '',
        images: Array.isArray(newReview.images) ? newReview.images : imageUrls,
        createdAt: newReview.created_at,
        userName: newReview.users?.full_name || 'Verified Customer',
      },
    });
  } catch (err) {
    next(err);
  }
}


