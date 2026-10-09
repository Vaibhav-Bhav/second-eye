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
    stockQuantity: totalStock,
    stock_quantity: totalStock,
    total_inventory: totalStock,
    images: (row.product_images ?? []).map(transformImage),
  };
}

function transformProduct(row: any) {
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
    variants: (row.product_variants ?? []).map(transformVariant),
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
    const {
      category,
      brand,
      gender,
      frameShape,
      featured,
      search,
      price,
      page = '1',
      limit = '100',
      sort = 'newest',
      color,
      status,
    } = req.query as Record<string, string>;

    const actualPriceQuery = req.query.price || req.query.priceRange;

    let categoryIdsToFilter = category ? category.split(',').map(s => s.trim()).filter(Boolean) : [];

    const slugs = categoryIdsToFilter.filter(id => !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(id));
    if (slugs.length > 0) {
      const orString = slugs.map(slug => `category_name.ilike.${slug}`).join(',');
      const { data: catData, error: catError } = await supabaseAdmin
        .from('categories')
        .select('id, category_name')
        .or(orString);

      if (!catError && catData) {
        categoryIdsToFilter = categoryIdsToFilter.map(item => {
          if (!slugs.includes(item)) return item;
          const matched = catData.find(c => c.category_name.toLowerCase() === item.toLowerCase());
          return matched ? matched.id : '00000000-0000-0000-0000-000000000000';
        });
      } else {
        categoryIdsToFilter = ['00000000-0000-0000-0000-000000000000'];
      }
    }

    let variantProductIds: string[] = [];
    if (search) {
      const { data: vData } = await supabaseAdmin
        .from('product_variants')
        .select('product_id')
        .or(`sku.ilike.%${search}%,barcode.ilike.%${search}%`);
      if (vData && vData.length > 0) {
        variantProductIds = Array.from(new Set(vData.map((v: any) => v.product_id)));
      }
    }

    let baseQuery = supabaseAdmin
      .from('products')
      .select(PRODUCT_SELECT);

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
      if (variantProductIds.length > 0) {
        baseQuery = baseQuery.or(`product_name.ilike.%${search}%,model_number.ilike.%${search}%,id.in.(${variantProductIds.join(',')})`);
      } else {
        baseQuery = baseQuery.or(`product_name.ilike.%${search}%,model_number.ilike.%${search}%`);
      }
    }

    const { data, error } = await baseQuery;
    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    let baseProducts = (data ?? []).map(transformProduct);

    const brandTerms = brand ? brand.split(',').map(s => s.trim()).filter(Boolean) : [];

    const parsedFilters = {
      categoryIds: categoryIdsToFilter,
      brandTerms,
      genders: gender ? gender.split(',').map(s => s.trim()).filter(Boolean) : [],
      shapes: frameShape ? frameShape.split(',').map(s => s.trim()).filter(Boolean) : [],
      colors: color ? color.split(',').map(c => c.trim().toLowerCase()).filter(Boolean) : [],
      priceRanges: actualPriceQuery ? (actualPriceQuery as string).split(',').map(s => s.trim()).filter(Boolean).map(r => {
         if (r === 'Under ₹1000') return { min: 0, max: 999 };
         if (r === '₹1000 - ₹1999') return { min: 1000, max: 1999 };
         if (r === '₹2000 - ₹2999') return { min: 2000, max: 2999 };
         if (r === '₹3000 & Above') return { min: 3000, max: Infinity };
         
         // Fallback if legacy hyphen format is used
         const [minStr, maxStr] = r.split('-');
         const min = minStr && minStr !== 'null' && !isNaN(Number(minStr)) ? Number(minStr) : 0;
         const max = maxStr && maxStr !== 'null' && !isNaN(Number(maxStr)) ? Number(maxStr) : Infinity;
         return { min, max };
      }) : []
    };

    const productMatchesFilters = (p: any, filters: any) => {
      if (filters.categoryIds && filters.categoryIds.length > 0 && !filters.categoryIds.includes(p.categoryId)) return false;
      
      if (filters.brandTerms && filters.brandTerms.length > 0) {
        const matchesBrand = filters.brandTerms.some((term: string) => {
          const termNorm = term.toLowerCase().replace(/\+/g, ' ').trim();
          // Match by brand_id (UUID)
          if (p.brandId && p.brandId.toLowerCase() === termNorm) return true;
          // Match by brand_name case-insensitively
          if (p.brandName) {
            const bNameNorm = p.brandName.toLowerCase().trim();
            if (bNameNorm === termNorm) return true;
            if (bNameNorm.replace(/\s+/g, '') === termNorm.replace(/\s+/g, '')) return true;
            if (bNameNorm.includes(termNorm) || termNorm.includes(bNameNorm)) return true;
          }
          return false;
        });
        if (!matchesBrand) return false;
      }

      if (filters.genders && filters.genders.length > 0 && !filters.genders.includes(p.gender)) return false;
      if (filters.shapes && filters.shapes.length > 0 && !filters.shapes.includes(p.frameShape)) return false;
      
      const activeVariants = p.variants.filter((v: any) => v.isActive);

      if (filters.colors && filters.colors.length > 0) {
        if (activeVariants.length === 0) return false;
        if (!activeVariants.some((v: any) => v.color && filters.colors.includes(v.color.toLowerCase()))) return false;
      }

      if (filters.priceRanges && filters.priceRanges.length > 0) {
         if (activeVariants.length === 0) return false;
         const prices = activeVariants.map((v: any) => v.sellingPrice);
         if (!prices.length) return false;
         const lowest = Math.min(...prices);
         const matchesPrice = filters.priceRanges.some((r: any) => lowest >= r.min && lowest <= r.max);
         if (!matchesPrice) return false;
      }
      return true;
    };

    const facets = {
      categories: {} as Record<string, number>,
      brands: {} as Record<string, number>,
      genders: { 'Men': 0, 'Women': 0, 'Unisex': 0, 'Kids': 0 } as Record<string, number>,
      frameShapes: { 'Rectangle': 0, 'Round': 0, 'Aviator': 0, 'Wayfarer': 0, 'Cat Eye': 0, 'Oval': 0 } as Record<string, number>,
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
  Oblong: ['Round', 'Square', 'Aviator', 'Wayfarer'],
  Round: ['Rectangle', 'Square', 'Geometric', 'Cat Eye'],
  Oval: ['Geometric', 'Rectangle', 'Round', 'Aviator'],
  Square: ['Round', 'Oval', 'Cat Eye', 'Aviator'],
  Heart: ['Round', 'Geometric', 'Cat Eye', 'Oval'],
};

export async function getFaceShapeRecommendations(req: Request, res: Response, next: NextFunction) {
  try {
    const rawFaceShape = (req.query.faceShape as string || '').trim();
    const matchedKey = Object.keys(FACE_SHAPE_MAP).find(
      (k) => k.toLowerCase() === rawFaceShape.toLowerCase()
    );

    const recommendedShapes = matchedKey
      ? FACE_SHAPE_MAP[matchedKey]
      : ['Round', 'Square', 'Rectangle', 'Oval'];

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

    const isUuid = (val: string) => /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(String(val).trim());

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
            const imageRows: any[] = [];
            for (let idx = 0; idx < v.images.length; idx++) {
              const img = v.images[idx];
              const finalUrl = img.imageUrl; // already updated in phase 1
              let existingId: string | null = null;

              const extImg = (existingImages || []).find((e: any) => e.image_url === finalUrl);
              if (extImg) existingId = extImg.id;

              const row: any = {
                variant_id: v.id,
                image_url: finalUrl,
                display_order: idx,
                is_primary: idx === 0,
                alt_text: `${productName || updated.product_name} ${v.color} - Image ${idx + 1}`.trim()
              };

              if (existingId) {
                row.id = existingId;
              }

              imageRows.push(row);
            }

            const { error: imgErr } = await supabaseAdmin.from('product_images').upsert(imageRows);
            if (imgErr) {
              console.error('Image update error:', imgErr);
              return res.status(400).json({ success: false, message: 'DB Update Failed (Images)', details: imgErr.message });
            }
          }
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

