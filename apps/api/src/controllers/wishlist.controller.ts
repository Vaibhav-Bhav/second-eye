import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

/**
 * GET /api/v1/wishlist
 * Returns all wishlist items for the authenticated user
 */
export async function getWishlist(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');

    const { data, error } = await supabaseAdmin
      .from('wishlists')
      .select(`
        id,
        created_at,
        variant_id,
        product_variants (
          id,
          product_id,
          color,
          frame_size,
          sku,
          selling_price,
          mrp,
          is_active,
          products (
            id,
            product_name,
            model_number,
            description,
            frame_shape,
            gender,
            brand_id,
            category_id,
            is_featured,
            average_rating,
            review_count,
            is_active
          ),
          product_images (
            id,
            image_url,
            is_primary,
            display_order,
            alt_text
          )
        )
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new ApiError(500, 'DB_ERROR', error.message);
    }

    res.json({
      success: true,
      data: data || [],
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/wishlist
 * Adds a variant to the user's wishlist
 */
export async function addToWishlist(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');

    const { variantId } = req.body;
    if (!variantId) throw new ApiError(400, 'BAD_REQUEST', 'variantId is required.');

    // Check if already in wishlist
    const { data: existing } = await supabaseAdmin
      .from('wishlists')
      .select('id')
      .eq('user_id', userId)
      .eq('variant_id', variantId)
      .maybeSingle();

    if (existing) {
      return res.json({
        success: true,
        message: 'Item already in wishlist.',
        data: existing,
      });
    }

    const { data: created, error } = await supabaseAdmin
      .from('wishlists')
      .insert({
        user_id: userId,
        variant_id: variantId,
      })
      .select('id, variant_id, created_at')
      .single();

    if (error) {
      throw new ApiError(500, 'DB_ERROR', error.message);
    }

    res.status(201).json({
      success: true,
      message: 'Added to wishlist.',
      data: created,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/v1/wishlist/:id
 * Removes a variant from the user's wishlist by variant_id or wishlist id
 */
export async function removeFromWishlist(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');

    const { id } = req.params;
    if (!id) throw new ApiError(400, 'BAD_REQUEST', 'Item or variant ID is required.');

    // Try deleting by variant_id first, then by row id
    let { error } = await supabaseAdmin
      .from('wishlists')
      .delete()
      .eq('user_id', userId)
      .eq('variant_id', id);

    if (error) {
      const retry = await supabaseAdmin
        .from('wishlists')
        .delete()
        .eq('user_id', userId)
        .eq('id', id);
      error = retry.error;
    }

    if (error) {
      throw new ApiError(500, 'DB_ERROR', error.message);
    }

    res.json({
      success: true,
      message: 'Removed from wishlist.',
    });
  } catch (err) {
    next(err);
  }
}
