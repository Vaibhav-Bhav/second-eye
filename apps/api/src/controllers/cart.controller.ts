import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POWER_TYPE_SLUG_MAP: Record<string, string> = {
  single_vision: '7e66830d-3955-43c1-a96e-cb352461a34a',
  progressive: '0294ba8d-05db-4114-b3a9-c6e56b75adfe',
  zero_power: 'c4577269-47ca-4f8d-8e16-07d71219a817',
  reading: '7e66830d-3955-43c1-a96e-cb3524610003',
  bifocal: 'e1d20be5-98cf-4715-8e11-dade64008958',
};

const LENS_PACKAGE_SLUG_MAP: Record<string, string> = {
  standard_blue: '8a000001-0000-0000-0000-000000000001',
  premium_low_reflection_blue: '8a000001-0000-0000-0000-000000000002',
  driving: '8a000001-0000-0000-0000-000000000003',
  high_index: '8a000001-0000-0000-0000-000000000004',
  wider_blue: '8a000002-0000-0000-0000-000000000001',
  progressive_standard_blue: '8a000002-0000-0000-0000-000000000001',
  wider_low_reflection: '8a000002-0000-0000-0000-000000000002',
  night_driving: '8a000002-0000-0000-0000-000000000003',
  progressive_driving: '8a000002-0000-0000-0000-000000000003',
  progressive_high_index: '8a000002-0000-0000-0000-000000000004',
};

/**
 * Helper to sanitize optional UUID strings:
 * Validates standard UUID regex or resolves known power type slug / package slug to UUID.
 */
function cleanUuid(val: unknown): string | null {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (UUID_REGEX.test(trimmed)) return trimmed;
    if (POWER_TYPE_SLUG_MAP[trimmed]) return POWER_TYPE_SLUG_MAP[trimmed];
    if (LENS_PACKAGE_SLUG_MAP[trimmed]) return LENS_PACKAGE_SLUG_MAP[trimmed];
  }
  return null;
}

// GET /api/v1/cart - Fetches all cart items for authenticated user
export async function getCart(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const { data, error } = await supabaseAdmin
      .from('cart')
      .select(`
        id,
        user_id,
        variant_id,
        quantity,
        lens_type_id,
        lens_package_id,
        prescription_id,
        prescriptions!cart_prescription_id_fkey (
          id,
          prescription_type,
          customer_name,
          sph_od,
          cyl_od,
          axis_od,
          sph_os,
          cyl_os,
          axis_os,
          details,
          image_url,
          name
        ),
        product_variants (
          id,
          sku,
          color,
          selling_price,
          mrp,
          frame_size,
          product_id,
          products ( id, name:product_name, product_name, brand_id, category_id ),
          product_images ( image_url, is_primary )
        ),
        lens_options ( id, name:lens_name, additional_price ),
        lens_packages ( id, name, price )
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[CartController] Failed to fetch cart:', error);
      throw new ApiError(500, 'CART_FETCH_FAILED', error.message);
    }

    const items = (data || []).map((row: any) => {
      const variant = Array.isArray(row.product_variants) ? row.product_variants[0] : row.product_variants;
      const product = variant?.products ? (Array.isArray(variant.products) ? variant.products[0] : variant.products) : null;
      const images = variant?.product_images || [];
      const primaryImg = images.find((img: any) => img.is_primary)?.image_url || images[0]?.image_url;

      const lensOpt = Array.isArray(row.lens_options) ? row.lens_options[0] : row.lens_options;
      const lensPkg = Array.isArray(row.lens_packages) ? row.lens_packages[0] : row.lens_packages;
      const presc = Array.isArray(row.prescriptions) ? row.prescriptions[0] : row.prescriptions;

      return {
        id: row.id,
        variantId: row.variant_id,
        quantity: row.quantity,
        lensTypeId: row.lens_type_id || undefined,
        lensPackageId: row.lens_package_id || undefined,
        prescriptionType: presc?.prescription_type || undefined,
        prescriptionId: row.prescription_id || undefined,
        prescriptions: presc ? { ...presc, prescription_name: presc.name || presc.prescription_name } : undefined,
        variant: {
          id: variant?.id,
          productId: variant?.product_id,
          color: variant?.color,
          frameSize: variant?.frame_size,
          sku: variant?.sku,
          sellingPrice: Number(variant?.selling_price || 0),
          mrp: Number(variant?.mrp || 0),
          productName: product?.name || product?.product_name || 'Eyewear Frame',
          imageUrl: primaryImg,
        },
        lensOption: lensOpt ? {
          id: lensOpt.id,
          lensName: lensOpt.name || lensOpt.lens_name,
          additionalPrice: Number(lensOpt.additional_price || 0),
        } : undefined,
        lensPackage: lensPkg ? {
          id: lensPkg.id,
          name: lensPkg.name,
          price: Number(lensPkg.price || 0),
        } : undefined,
      };
    });

    res.status(200).json({
      success: true,
      message: 'Cart items retrieved successfully.',
      data: items,
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/v1/cart - Adds or updates an item in the cart
export async function addToCart(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const {
      variantId,
      variant_id,
      quantity,
      lensTypeId,
      lens_type_id,
      lensPackageId,
      lens_package_id,
      prescriptionId,
      prescription_id,
      prescriptionType,
      prescription_type,
      prescription,
      prescriptionData,
    } = req.body;

    const finalVariantId = cleanUuid(variantId || variant_id);
    if (!finalVariantId) {
      throw new ApiError(400, 'BAD_REQUEST', 'variantId is required.');
    }

    const finalLensTypeId = cleanUuid(lensTypeId || lens_type_id);
    const finalLensPackageId = cleanUuid(lensPackageId || lens_package_id);

    let resolvedPrescriptionId = cleanUuid(prescriptionId || prescription_id);
    const rawPresc = prescription || prescriptionData;

    // If raw prescription object provided without existing prescription_id, insert row in public.prescriptions
    if (!resolvedPrescriptionId && rawPresc) {
      const isUpload = !!(rawPresc.image_url || rawPresc.file_url || rawPresc.imageUrl);
      const prescName = rawPresc.name || rawPresc.prescription_name || (isUpload ? `Upload - ${new Date().toLocaleDateString()}` : 'Manual Prescription');
      const imgUrl = rawPresc.image_url || rawPresc.file_url || rawPresc.imageUrl || null;
      const prescDetails = rawPresc.details || rawPresc;

      const { data: newPresc, error: prescErr } = await supabaseAdmin
        .from('prescriptions')
        .insert({
          user_id: userId,
          name: prescName,
          prescription_type: isUpload ? 'upload' : (rawPresc.type || rawPresc.prescription_type || 'manual'),
          details: prescDetails,
          image_url: imgUrl,
        })
        .select('id')
        .single();

      if (prescErr) {
        console.error('[CartController] Failed to auto-create prescription from payload:', prescErr);
      } else if (newPresc) {
        resolvedPrescriptionId = newPresc.id;
      }
    }

    const finalPrescriptionType = prescriptionType || prescription_type || (resolvedPrescriptionId ? 'saved' : null);
    const finalQuantity = Math.max(1, Number(quantity) || 1);

    // Check if matching cart row already exists for this user, variant, and lens configuration
    let findQuery = supabaseAdmin
      .from('cart')
      .select('id, quantity')
      .eq('user_id', userId)
      .eq('variant_id', finalVariantId);

    if (finalLensTypeId) findQuery = findQuery.eq('lens_type_id', finalLensTypeId);
    else findQuery = findQuery.is('lens_type_id', null);

    if (finalLensPackageId) findQuery = findQuery.eq('lens_package_id', finalLensPackageId);
    else findQuery = findQuery.is('lens_package_id', null);

    if (resolvedPrescriptionId) findQuery = findQuery.eq('prescription_id', resolvedPrescriptionId);
    else findQuery = findQuery.is('prescription_id', null);

    const { data: existing, error: findError } = await findQuery.maybeSingle();

    if (findError) {
      console.error('[CartController] Error checking existing cart item:', findError);
    }

    if (existing) {
      // Increment quantity for identical frame + lens configuration
      const updateData: Record<string, any> = {
        quantity: (existing.quantity || 0) + finalQuantity,
        updated_at: new Date().toISOString(),
      };

      const { data: updated, error: updateError } = await supabaseAdmin
        .from('cart')
        .update(updateData)
        .eq('id', existing.id)
        .select()
        .single();

      if (updateError) {
        console.error('[CartController] Failed to update cart item:', updateError);
        throw new ApiError(500, 'CART_UPDATE_FAILED', updateError.message);
      }

      return res.status(200).json({
        success: true,
        message: 'Cart item updated.',
        data: updated,
      });
    }

    // Insert into cart using only valid schema columns
    const cartPayload = {
      user_id: userId,
      variant_id: finalVariantId,
      lens_type_id: finalLensTypeId,
      lens_package_id: finalLensPackageId,
      prescription_id: resolvedPrescriptionId,
      quantity: finalQuantity,
    };

    const { data: inserted, error: insertError } = await supabaseAdmin
      .from('cart')
      .insert(cartPayload)
      .select()
      .single();

    if (insertError) {
      console.error('[CartController] Failed to insert cart item:', insertError);
      throw new ApiError(500, 'CART_INSERT_FAILED', insertError.message);
    }

    res.status(201).json({
      success: true,
      message: 'Item added to cart.',
      data: inserted,
    });
  } catch (err) {
    next(err);
  }
}

// PUT /api/v1/cart/:itemId - Updates item quantity or configuration
export async function updateCartItem(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const { itemId } = req.params;
    if (!itemId) {
      throw new ApiError(400, 'BAD_REQUEST', 'Item ID is required.');
    }

    const {
      quantity,
      lensTypeId,
      lens_type_id,
      lensPackageId,
      lens_package_id,
      prescriptionId,
      prescription_id,
      prescriptionType,
      prescription_type,
    } = req.body;

    const updatePayload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (quantity !== undefined) {
      const qty = Number(quantity);
      if (isNaN(qty) || qty < 1) {
        throw new ApiError(400, 'BAD_REQUEST', 'Quantity must be at least 1.');
      }
      updatePayload.quantity = qty;
    }

    if (lensTypeId !== undefined || lens_type_id !== undefined) {
      updatePayload.lens_type_id = cleanUuid(lensTypeId || lens_type_id);
    }
    if (lensPackageId !== undefined || lens_package_id !== undefined) {
      updatePayload.lens_package_id = cleanUuid(lensPackageId || lens_package_id);
    }
    if (prescriptionId !== undefined || prescription_id !== undefined) {
      updatePayload.prescription_id = cleanUuid(prescriptionId || prescription_id);
    }

    const { data: updated, error } = await supabaseAdmin
      .from('cart')
      .update(updatePayload)
      .eq('id', itemId)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) {
      console.error('[CartController] Failed to update cart item:', error);
      throw new ApiError(500, 'CART_UPDATE_FAILED', error.message);
    }

    res.status(200).json({
      success: true,
      message: 'Cart item updated successfully.',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/v1/cart/:itemId - Removes a single item from the cart
export async function removeCartItem(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const { itemId } = req.params;
    if (!itemId) {
      throw new ApiError(400, 'BAD_REQUEST', 'Item ID is required.');
    }

    const { error } = await supabaseAdmin
      .from('cart')
      .delete()
      .eq('id', itemId)
      .eq('user_id', userId);

    if (error) {
      console.error('[CartController] Failed to delete cart item:', error);
      throw new ApiError(500, 'CART_DELETE_FAILED', error.message);
    }

    res.status(200).json({
      success: true,
      message: 'Cart item removed successfully.',
      data: {},
    });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/v1/cart - Clears user's entire cart
export async function clearCart(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const { error } = await supabaseAdmin
      .from('cart')
      .delete()
      .eq('user_id', userId);

    if (error) {
      console.error('[CartController] Failed to clear cart:', error);
      throw new ApiError(500, 'CART_CLEAR_FAILED', error.message);
    }

    res.status(200).json({
      success: true,
      message: 'Cart cleared successfully.',
      data: {},
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/v1/cart/sync - Syncs local cart items to database upon login
export async function syncCart(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const { items } = req.body;
    if (Array.isArray(items) && items.length > 0) {
      for (const itm of items) {
        const variantId = itm.variantId || itm.variant_id;
        if (!variantId) continue;

        const qty = Math.max(1, Number(itm.quantity || 1));
        const lensTypeId = cleanUuid(itm.lensTypeId || itm.lens_type_id);
        const lensPackageId = cleanUuid(itm.lensPackageId || itm.lens_package_id);
        const prescriptionId = cleanUuid(itm.prescriptionId || itm.prescription_id);

        let query = supabaseAdmin
          .from('cart')
          .select('id, quantity')
          .eq('user_id', userId)
          .eq('variant_id', variantId);

        if (lensTypeId) query = query.eq('lens_type_id', lensTypeId);
        else query = query.is('lens_type_id', null);

        if (lensPackageId) query = query.eq('lens_package_id', lensPackageId);
        else query = query.is('lens_package_id', null);

        if (prescriptionId) query = query.eq('prescription_id', prescriptionId);
        else query = query.is('prescription_id', null);

        const { data: existing } = await query.maybeSingle();

        if (existing) {
          await supabaseAdmin
            .from('cart')
            .update({ quantity: existing.quantity + qty, updated_at: new Date().toISOString() })
            .eq('id', existing.id);
        } else {
          await supabaseAdmin.from('cart').insert({
            user_id: userId,
            variant_id: variantId,
            quantity: qty,
            lens_type_id: lensTypeId,
            lens_package_id: lensPackageId,
            prescription_id: prescriptionId,
          });
        }
      }
    }

    return getCart(req, res, next);
  } catch (err) {
    next(err);
  }
}
