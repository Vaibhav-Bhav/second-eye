import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';
import { calculateFitSize } from '../utils/fitSize.util';
import { StorageService } from '../services/storage.service';
import { optimizeGlbBuffer } from '../services/glbOptimizer.service';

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
    model3dUrl: row.model_3d_url ?? null,
    model_3d_url: row.model_3d_url ?? null,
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
const normalizeStr = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const COLOR_TYPO_MAP: Array<[RegExp, string]> = [
  [/transperant/gi, 'transparent'],
  [/transparant/gi, 'transparent'],
  [/gray/gi, 'grey'],
];

function normalizeColorText(raw?: string | null): string {
  let val = (raw || '').toLowerCase().trim();
  for (const [pattern, replacement] of COLOR_TYPO_MAP) {
    val = val.replace(pattern, replacement);
  }
  return val;
}

function extractColorTokens(raw?: string | null): string[] {
  const normalized = normalizeColorText(raw);
  if (!normalized) return [];
  const parts = normalized
    .split(/[+/,&]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const tokens = new Set<string>();
  const knownColors = [
    'black',
    'blue',
    'brown',
    'green',
    'grey',
    'purple',
    'red',
    'pink',
    'gold',
    'transparent',
    'peach',
    'white',
    'orange',
  ];

  for (const part of parts) {
    // Handle space-separated tokens like "transparent blue" or "dark blue"
    const words = part.split(/\s+/).filter(Boolean);
    let matchedKnown = false;
    for (const kc of knownColors) {
      if (words.includes(kc)) {
        tokens.add(kc);
        matchedKnown = true;
      }
    }
    if (!matchedKnown) {
      tokens.add(part);
    }
  }

  return Array.from(tokens);
}

function titleCaseWord(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function canonicalShapeLabel(raw?: string | null): string {
  const norm = normalizeStr(raw || '');
  if (!norm) return '';
  if (norm === 'cateye') return 'Cat Eye';
  if (norm === 'softsquare') return 'Soft-Square';
  if (norm === 'boldwayfarer') return 'Bold Wayfarer';
  if (norm === 'boldrectangular') return 'Bold Rectangular';
  if (norm === 'rectangle') return 'Rectangle';
  if (norm === 'square') return 'Square';
  if (norm === 'round') return 'Round';
  if (norm === 'wayfarer') return 'Wayfarer';
  if (norm === 'navigator') return 'Navigator';
  return (raw || '').trim();
}

function canonicalMaterialLabel(raw?: string | null): string {
  const norm = normalizeStr(raw || '');
  if (!norm) return '';
  if (norm === 'tr90') return 'TR90';
  if (norm === 'acetate') return 'Acetate';
  return (raw || '').trim();
}

function canonicalGenderLabel(raw?: string | null): string {
  const norm = normalizeStr(raw || '');
  if (norm === 'men') return 'Men';
  if (norm === 'women') return 'Women';
  if (norm === 'unisex') return 'Unisex';
  if (norm === 'kids') return 'Kids';
  return raw ? titleCaseWord(raw.trim()) : '';
}

function canonicalSizeLabel(raw?: string | null): string {
  const norm = normalizeStr(raw || '');
  if (norm === 's' || norm === 'small') return 'Small';
  if (norm === 'm' || norm === 'medium') return 'Medium';
  if (norm === 'l' || norm === 'large') return 'Large';
  return raw ? titleCaseWord(raw.trim()) : '';
}

function getEffectiveTierPrice(v: any): number {
  const mrp = Number(v.mrp) || 0;
  const selling = Number(v.sellingPrice) || 0;
  return mrp > 0 ? mrp : selling;
}

function parsePriceRangeTerm(raw: string): { min: number; max: number } | null {
  const trimmed = raw.trim();
  const norm = normalizeStr(trimmed);
  if (trimmed === 'Under ₹1000' || norm === 'under1000' || norm === '01000') {
    return { min: 0, max: 999.99 };
  }
  if (trimmed === '₹1000 - ₹1999' || norm === '10001999') {
    return { min: 1000, max: 1999.99 };
  }
  if (trimmed === '₹2000 - ₹2999' || norm === '20002999') {
    return { min: 2000, max: 2999.99 };
  }
  if (trimmed === '₹3000 & Above' || norm === '3000above' || norm === '3000') {
    return { min: 3000, max: Infinity };
  }

  const [minStr, maxStr] = trimmed.split('-');
  const min = minStr && minStr !== 'null' && !isNaN(Number(minStr)) ? Number(minStr) : 0;
  const max = maxStr && maxStr !== 'null' && !isNaN(Number(maxStr)) ? Number(maxStr) : Infinity;
  return { min, max };
}

export async function listProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const rawShape = (req.query.shape || req.query.frameShape) as string | undefined;
    const rawSize = (req.query.size || req.query.frameSize || req.query.fitSize) as string | undefined;
    const rawColor = (req.query.color || req.query.frameColor) as string | undefined;
    const rawMaterial = (req.query.material || req.query.frameMaterial) as string | undefined;
    const rawBrand = (req.query.brand || req.query.brandId) as string | undefined;
    const rawCategory = (req.query.category || req.query.categoryId) as string | undefined;
    const rawGender = req.query.gender as string | undefined;
    const rawPrice = (req.query.price || req.query.priceRange) as string | undefined;

    const {
      featured,
      page = '1',
      limit = '100',
      sort = 'newest',
      status,
      isActive,
    } = req.query as Record<string, string>;

    // Resolve category filtering
    const rawCatTerms = rawCategory
      ? rawCategory.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const hasCategoryFilter = rawCatTerms.length > 0;
    const categoryIdsToFilter: string[] = [];
    let categoryKidsFallback = false;

    const { data: allCategories } = await supabaseAdmin
      .from('categories')
      .select('id, category_name, is_active')
      .is('deleted_at', null);

    if (hasCategoryFilter) {
      const uuidTerms = rawCatTerms.filter((id) => isUuid(id));
      const nonUuidTerms = rawCatTerms.filter((id) => !isUuid(id));

      categoryIdsToFilter.push(...uuidTerms);

      if (nonUuidTerms.length > 0) {
        const catData = allCategories ?? [];
        for (const term of nonUuidTerms) {
          const termNorm = normalizeStr(term);
          if (termNorm === 'kids' || termNorm === 'kid') {
            categoryKidsFallback = true;
          }
          const matched = catData.find((c: any) => {
            const cNorm = normalizeStr(c.category_name);
            if (cNorm === termNorm || cNorm.includes(termNorm) || termNorm.includes(cNorm)) return true;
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
      if (status === 'inactive' || isActive === 'false') {
        baseQuery = baseQuery.eq('is_active', false);
      } else if (status === 'active' || isActive === 'true') {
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

    const baseProducts = (data ?? []).map(transformProduct);

    const brandTerms = rawBrand ? rawBrand.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const shapeTerms = rawShape ? rawShape.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const sizeTerms = rawSize ? rawSize.split(',').map((s) => canonicalSizeLabel(s)).filter(Boolean) : [];
    const colorTerms = rawColor ? rawColor.split(',').map((s) => normalizeColorText(s)).filter(Boolean) : [];
    const materialTerms = rawMaterial ? rawMaterial.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const genderTerms = rawGender ? rawGender.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const priceRanges = rawPrice
      ? rawPrice
          .split(',')
          .map((s) => parsePriceRangeTerm(s))
          .filter((r): r is { min: number; max: number } => r !== null)
      : [];

    const parsedFilters = {
      hasCategoryFilter,
      categoryIds: categoryIdsToFilter,
      categoryKidsFallback,
      brandTerms,
      genders: genderTerms,
      shapes: shapeTerms,
      sizes: sizeTerms,
      colors: colorTerms,
      materials: materialTerms,
      search,
      priceRanges,
    };

    const variantMatchesFilters = (v: any, filters: typeof parsedFilters): boolean => {
      if (v.isActive === false) return false;

      if (filters.sizes.length > 0) {
        const vFit = canonicalSizeLabel(v.fitSize || calculateFitSize(v.frameSize));
        if (!vFit || !filters.sizes.some((sz) => sz.toLowerCase() === vFit.toLowerCase())) {
          return false;
        }
      }

      if (filters.colors.length > 0) {
        const vColorNorm = normalizeColorText(v.color);
        const vTokens = extractColorTokens(v.color);
        const matchesColor = filters.colors.some((c) => {
          const cNorm = normalizeColorText(c);
          return vTokens.includes(cNorm) || vColorNorm.includes(cNorm);
        });
        if (!matchesColor) return false;
      }

      if (filters.priceRanges.length > 0) {
        const tierPrice = getEffectiveTierPrice(v);
        const matchesPrice = filters.priceRanges.some(
          (r) => tierPrice >= r.min && tierPrice <= r.max
        );
        if (!matchesPrice) return false;
      }

      return true;
    };

    const productMatchesFilters = (p: any, filters: typeof parsedFilters) => {
      if (filters.hasCategoryFilter) {
        const matchesCatId = filters.categoryIds.includes(p.categoryId);
        const matchesKidsFallback =
          filters.categoryKidsFallback && normalizeStr(p.gender) === 'kids';
        if (!matchesCatId && !matchesKidsFallback) return false;
      }

      if (filters.brandTerms.length > 0) {
        const matchesBrand = filters.brandTerms.some((term: string) => {
          const termNorm = normalizeStr(term);
          if (p.brandId && p.brandId.toLowerCase() === term.toLowerCase()) return true;
          if (p.brandName) {
            const bNameNorm = normalizeStr(p.brandName);
            if (bNameNorm === termNorm || bNameNorm.includes(termNorm) || termNorm.includes(bNameNorm)) {
              return true;
            }
          }
          return false;
        });
        if (!matchesBrand) return false;
      }

      if (filters.genders.length > 0) {
        const pNorm = normalizeStr(p.gender || '');
        const matchesGender = filters.genders.some((g: string) => {
          const gNorm = normalizeStr(g);
          if (gNorm === 'men' || gNorm === 'women') {
            return pNorm === gNorm || pNorm === 'unisex';
          }
          return pNorm === gNorm;
        });
        if (!matchesGender) return false;
      }

      if (filters.shapes.length > 0) {
        const pShapeNorm = normalizeStr(p.frameShape || '');
        const matchesShape = filters.shapes.some((s: string) => {
          const sNorm = normalizeStr(s);
          if (pShapeNorm === sNorm || pShapeNorm.includes(sNorm) || sNorm.includes(pShapeNorm)) {
            return true;
          }
          if (sNorm === 'rectangle' && pShapeNorm.includes('rectangular')) return true;
          return false;
        });
        if (!matchesShape) return false;
      }

      if (filters.materials.length > 0) {
        const pMatNorm = normalizeStr(p.frameMaterial || '');
        const matchesMaterial = filters.materials.some((m: string) => {
          const mNorm = normalizeStr(m);
          return pMatNorm === mNorm || pMatNorm.includes(mNorm) || mNorm.includes(pMatNorm);
        });
        if (!matchesMaterial) return false;
      }

      const activeVariants = (p.variants || []).filter((v: any) => v.isActive !== false);
      const hasVariantLevelFilters =
        filters.sizes.length > 0 ||
        filters.colors.length > 0 ||
        filters.priceRanges.length > 0;

      if (hasVariantLevelFilters) {
        if (activeVariants.length === 0) return false;
        if (!activeVariants.some((v: any) => variantMatchesFilters(v, filters))) {
          return false;
        }
      }

      if (filters.search) {
        const qNorm = filters.search.toLowerCase();
        const qColorNorm = normalizeColorText(filters.search);
        const pName = (p.productName || '').toLowerCase();
        const pModel = (p.modelNumber || '').toLowerCase();
        const bName = (p.brandName || '').toLowerCase();
        const cName = (p.categoryName || '').toLowerCase();
        const pDesc = (p.description || '').toLowerCase();
        const pShape = (p.frameShape || '').toLowerCase();
        const pMat = (p.frameMaterial || '').toLowerCase();
        const pGender = (p.gender || '').toLowerCase();
        const hasVariantMatch = activeVariants.some(
          (v: any) =>
            (v.sku && v.sku.toLowerCase().includes(qNorm)) ||
            (v.color && normalizeColorText(v.color).includes(qColorNorm))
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
      genders: {} as Record<string, number>,
      frameShapes: {} as Record<string, number>,
      sizes: {} as Record<string, number>,
      materials: {} as Record<string, number>,
      colors: {} as Record<string, number>,
      priceRanges: {
        'Under ₹1000': 0,
        '₹1000 - ₹1999': 0,
        '₹2000 - ₹2999': 0,
        '₹3000 & Above': 0,
      } as Record<string, number>,
    };

    // Seed active categories & brands from catalog so options reflect live DB rows
    for (const c of allCategories ?? []) {
      if (c.is_active && c.category_name) {
        facets.categories[c.category_name] = 0;
      }
    }

    for (const p of baseProducts) {
      const activeVariants = (p.variants || []).filter((v: any) => v.isActive !== false);

      if (
        productMatchesFilters(p, {
          ...parsedFilters,
          hasCategoryFilter: false,
          categoryIds: [],
          categoryKidsFallback: false,
        })
      ) {
        if (p.categoryName) {
          facets.categories[p.categoryName] = (facets.categories[p.categoryName] || 0) + 1;
        }
      }
      if (productMatchesFilters(p, { ...parsedFilters, brandTerms: [] })) {
        if (p.brandName) {
          facets.brands[p.brandName] = (facets.brands[p.brandName] || 0) + 1;
        }
      }
      if (productMatchesFilters(p, { ...parsedFilters, genders: [] })) {
        const gLabel = canonicalGenderLabel(p.gender);
        if (gLabel) {
          facets.genders[gLabel] = (facets.genders[gLabel] || 0) + 1;
        }
      }
      if (productMatchesFilters(p, { ...parsedFilters, shapes: [] })) {
        const sLabel = canonicalShapeLabel(p.frameShape);
        if (sLabel) {
          facets.frameShapes[sLabel] = (facets.frameShapes[sLabel] || 0) + 1;
        }
      }
      if (productMatchesFilters(p, { ...parsedFilters, materials: [] })) {
        const mLabel = canonicalMaterialLabel(p.frameMaterial);
        if (mLabel) {
          facets.materials[mLabel] = (facets.materials[mLabel] || 0) + 1;
        }
      }
      if (productMatchesFilters(p, { ...parsedFilters, sizes: [] })) {
        const sizeSet = new Set<string>();
        const sizeFilterBase = { ...parsedFilters, sizes: [] };
        for (const v of activeVariants) {
          if (!variantMatchesFilters(v, sizeFilterBase)) continue;
          const sz = canonicalSizeLabel(v.fitSize || calculateFitSize(v.frameSize));
          if (sz) sizeSet.add(sz);
        }
        for (const sz of sizeSet) {
          facets.sizes[sz] = (facets.sizes[sz] || 0) + 1;
        }
      }
      if (productMatchesFilters(p, { ...parsedFilters, colors: [] })) {
        const colorSet = new Set<string>();
        const colorFilterBase = { ...parsedFilters, colors: [] };
        for (const v of activeVariants) {
          if (!variantMatchesFilters(v, colorFilterBase)) continue;
          for (const tok of extractColorTokens(v.color)) {
            colorSet.add(titleCaseWord(tok));
          }
        }
        for (const c of colorSet) {
          facets.colors[c] = (facets.colors[c] || 0) + 1;
        }
      }
      if (productMatchesFilters(p, { ...parsedFilters, priceRanges: [] })) {
        const priceFilterBase = { ...parsedFilters, priceRanges: [] };
        const matchedBuckets = new Set<string>();
        for (const v of activeVariants) {
          if (!variantMatchesFilters(v, priceFilterBase)) continue;
          const tierPrice = getEffectiveTierPrice(v);
          if (tierPrice < 1000) matchedBuckets.add('Under ₹1000');
          else if (tierPrice < 2000) matchedBuckets.add('₹1000 - ₹1999');
          else if (tierPrice < 3000) matchedBuckets.add('₹2000 - ₹2999');
          else matchedBuckets.add('₹3000 & Above');
        }
        for (const b of matchedBuckets) {
          facets.priceRanges[b] = (facets.priceRanges[b] || 0) + 1;
        }
      }
    }

    const products = baseProducts.filter((p) => productMatchesFilters(p, parsedFilters));

    if (sort === 'price_asc' || sort === 'price_desc') {
      products.sort((a, b) => {
        const aMin = Math.min(...a.variants.map((v: any) => getEffectiveTierPrice(v)), Infinity);
        const bMin = Math.min(...b.variants.map((v: any) => getEffectiveTierPrice(v)), Infinity);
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
          hasMore,
        },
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
/* GET /products/variants/:variantId                                    */
/* Fetch a single variant (e.g. for /virtual-try-on?variantId=...)      */
/* ------------------------------------------------------------------ */
export async function getVariantById(req: Request, res: Response, next: NextFunction) {
  try {
    const { variantId } = req.params;
    const { data, error } = await supabaseAdmin
      .from('product_variants')
      .select('*, product_images(*), branch_inventory(available_quantity), products(id, product_name, model_number, category_id, brand_id, frame_shape, frame_material, gender)')
      .eq('id', variantId)
      .maybeSingle();

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);
    if (!data) throw new ApiError(404, 'NOT_FOUND', 'Product variant not found.');

    const transformed = transformVariant(data);
    const sortedImages = [...(transformed.images || [])].sort((a: any, b: any) => {
      if (Boolean(b.isPrimary) !== Boolean(a.isPrimary)) return b.isPrimary ? 1 : -1;
      return (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
    });
    const prod = (data as any).products;

    res.json({
      success: true,
      message: 'Variant retrieved.',
      data: {
        ...transformed,
        imageUrl: sortedImages[0]?.imageUrl ?? null,
        productName: prod?.product_name ?? '',
        modelNumber: prod?.model_number ?? '',
        categoryId: prod?.category_id ?? null,
        brandId: prod?.brand_id ?? null,
        frameShape: prod?.frame_shape ?? null,
        frameMaterial: prod?.frame_material ?? null,
        gender: prod?.gender ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
}

/* ------------------------------------------------------------------ */
/* Admin 3D Model Management                                            */
/* ------------------------------------------------------------------ */

function stripQueryString(url: string): string {
  return url.split('?')[0];
}

async function resolveTargetVariants(
  baseVariant: { id: string; product_id: string; color: string; model_3d_url: string | null },
  includeAllSizes: boolean
): Promise<Array<{ id: string; model_3d_url: string | null }>> {
  if (!includeAllSizes) return [baseVariant];

  const { data: siblings, error } = await supabaseAdmin
    .from('product_variants')
    .select('id, color, model_3d_url')
    .eq('product_id', baseVariant.product_id);

  if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

  const targetColor = (baseVariant.color || '').trim().toLowerCase();
  const matched = (siblings ?? []).filter(
    (s: any) => (s.color || '').trim().toLowerCase() === targetColor
  );
  return matched.length > 0 ? matched : [baseVariant];
}

async function deleteR2ModelIfUnreferenced(baseUrls: Set<string>, excludeBaseUrl?: string) {
  for (const baseUrl of baseUrls) {
    if (!baseUrl || baseUrl === excludeBaseUrl) continue;
    const { data: refs } = await supabaseAdmin
      .from('product_variants')
      .select('id')
      .like('model_3d_url', `${baseUrl}%`)
      .limit(1);

    if (!refs || refs.length === 0) {
      await StorageService.deleteVariantModel3D(baseUrl).catch((err) =>
        console.warn('[deleteR2ModelIfUnreferenced] Failed to delete R2 3D model:', err)
      );
    }
  }
}

/* GET /products/models-3d (Public — active variants with live 3D models) */
export async function listPublicModels3D(_req: Request, res: Response, next: NextFunction) {
  try {
    const { data, error } = await supabaseAdmin
      .from('product_variants')
      .select(
        'id, product_id, sku, color, frame_size, mrp, selling_price, display_order, model_3d_url, product_images(image_url, is_primary, display_order), products!inner(id, product_name, model_number, category_id, brand_id, frame_shape, frame_material, gender, is_active, deleted_at)'
      )
      .not('model_3d_url', 'is', null)
      .eq('is_active', true)
      .is('products.deleted_at', null)
      .eq('products.is_active', true);

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    const variants = (data ?? [])
      .map((row: any) => {
        const imgs = Array.isArray(row.product_images) ? [...row.product_images] : [];
        imgs.sort((a: any, b: any) => {
          if (Boolean(b.is_primary) !== Boolean(a.is_primary)) return b.is_primary ? 1 : -1;
          return (a.display_order ?? 0) - (b.display_order ?? 0);
        });
        const prod = row.products;

        return {
          id: row.id,
          productId: row.product_id,
          productName: prod?.product_name || '',
          modelNumber: prod?.model_number || '',
          sku: row.sku,
          color: row.color,
          frameSize: row.frame_size ?? null,
          model3dUrl: row.model_3d_url,
          imageUrl: imgs[0]?.image_url ?? null,
          mrp: Number(row.mrp) || 0,
          sellingPrice: Number(row.selling_price) || 0,
          displayOrder: row.display_order ?? 0,
          categoryId: prod?.category_id ?? null,
          brandId: prod?.brand_id ?? null,
          frameShape: prod?.frame_shape ?? null,
          frameMaterial: prod?.frame_material ?? null,
          gender: prod?.gender ?? null,
        };
      })
      .sort((a, b) => {
        const nameCmp = a.productName.localeCompare(b.productName);
        if (nameCmp !== 0) return nameCmp;
        if ((a.displayOrder ?? 0) !== (b.displayOrder ?? 0)) {
          return (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
        }
        return a.sku.localeCompare(b.sku);
      });

    res.json({
      success: true,
      message: 'Live 3D models retrieved.',
      data: { variants },
    });
  } catch (err) {
    next(err);
  }
}

/* GET /products/admin/models-3d (Owner / Branch Manager) */
export async function listAdminModels3D(_req: Request, res: Response, next: NextFunction) {
  try {
    const { data, error } = await supabaseAdmin
      .from('product_variants')
      .select('id, product_id, sku, color, frame_size, model_3d_url, updated_at, products!inner(id, product_name, model_number, deleted_at)')
      .is('products.deleted_at', null);

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    const variants = (data ?? [])
      .map((row: any) => ({
        id: row.id,
        productId: row.product_id,
        productName: row.products?.product_name || '',
        modelNumber: row.products?.model_number || '',
        sku: row.sku,
        color: row.color,
        frameSize: row.frame_size ?? null,
        model3dUrl: row.model_3d_url ?? null,
        updatedAt: row.updated_at ?? null,
      }))
      .sort((a, b) => {
        const modelCmp = a.modelNumber.localeCompare(b.modelNumber);
        if (modelCmp !== 0) return modelCmp;
        return a.sku.localeCompare(b.sku);
      });

    const total = variants.length;
    const withModel = variants.filter((v) => Boolean(v.model3dUrl)).length;
    const missingModel = total - withModel;

    res.json({
      success: true,
      message: '3D model catalog retrieved.',
      data: {
        variants,
        summary: {
          total,
          withModel,
          missingModel,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

/* POST /products/variants/:variantId/model-3d (Owner) */
export async function uploadVariantModel3D(req: Request, res: Response, next: NextFunction) {
  try {
    const { variantId } = req.params;
    const file = req.file;
    if (!file || !file.buffer) {
      throw new ApiError(400, 'MISSING_FILE', 'Please attach a .glb file in the "file" field.');
    }

    const { data: variant, error: varErr } = await supabaseAdmin
      .from('product_variants')
      .select('id, product_id, sku, color, model_3d_url')
      .eq('id', variantId)
      .maybeSingle();

    if (varErr) throw new ApiError(500, 'QUERY_ERROR', varErr.message);
    if (!variant) throw new ApiError(404, 'NOT_FOUND', 'Product variant not found.');

    const optimized = await optimizeGlbBuffer(file.buffer);
    const applyToAllSizes =
      req.body?.applyToAllSizes === 'true' || req.body?.applyToAllSizes === true;

    const targetVariants = await resolveTargetVariants(variant, applyToAllSizes);

    const previousBaseUrls = new Set<string>(
      targetVariants
        .map((v) => v.model_3d_url)
        .filter((u): u is string => Boolean(u))
        .map(stripQueryString)
    );

    const model3dUrl = await StorageService.uploadVariantModel3D(optimized.buffer, variant.sku);
    const updatedVariantIds = targetVariants.map((v) => v.id);

    const { error: updateErr } = await supabaseAdmin
      .from('product_variants')
      .update({ model_3d_url: model3dUrl })
      .in('id', updatedVariantIds);

    if (updateErr) throw new ApiError(500, 'UPDATE_ERROR', updateErr.message);

    // Clean up any old R2 object that is no longer referenced by any variant
    await deleteR2ModelIfUnreferenced(previousBaseUrls, stripQueryString(model3dUrl));

    res.json({
      success: true,
      message: '3D model uploaded and linked successfully.',
      data: {
        model3dUrl,
        updatedVariantIds,
        originalBytes: optimized.originalBytes,
        optimizedBytes: optimized.optimizedBytes,
        compressed: optimized.compressed,
      },
    });
  } catch (err) {
    next(err);
  }
}

/* DELETE /products/variants/:variantId/model-3d (Owner) */
export async function deleteVariantModel3D(req: Request, res: Response, next: NextFunction) {
  try {
    const { variantId } = req.params;
    const allSizes = req.query.allSizes === 'true';

    const { data: variant, error: varErr } = await supabaseAdmin
      .from('product_variants')
      .select('id, product_id, color, model_3d_url')
      .eq('id', variantId)
      .maybeSingle();

    if (varErr) throw new ApiError(500, 'QUERY_ERROR', varErr.message);
    if (!variant) throw new ApiError(404, 'NOT_FOUND', 'Product variant not found.');

    const targetVariants = await resolveTargetVariants(variant, allSizes);

    const clearedVariantIds = targetVariants.map((v) => v.id);
    const oldBaseUrls = new Set<string>(
      targetVariants
        .map((v) => v.model_3d_url)
        .filter((u): u is string => Boolean(u))
        .map(stripQueryString)
    );

    const { error: clearErr } = await supabaseAdmin
      .from('product_variants')
      .update({ model_3d_url: null })
      .in('id', clearedVariantIds);

    if (clearErr) throw new ApiError(500, 'UPDATE_ERROR', clearErr.message);

    await deleteR2ModelIfUnreferenced(oldBaseUrls);

    res.json({
      success: true,
      message: '3D model removed.',
      data: {
        clearedVariantIds,
      },
    });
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
          model_3d_url: (v.model3dUrl ?? v.model_3d_url) ? String(v.model3dUrl ?? v.model_3d_url).trim() : null,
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
        const rawModel3dUrl = v.model3dUrl !== undefined ? v.model3dUrl : v.model_3d_url;
        const payload: Record<string, unknown> = {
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
        if (rawModel3dUrl !== undefined) {
          payload.model_3d_url = rawModel3dUrl ? String(rawModel3dUrl).trim() : null;
        }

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


