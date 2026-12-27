import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

// ── GET /offers ──────────────────────────────────────────────────────
// Public — returns active offers with linked product variants.
// CAUTION: response shape is consumed by apps/web product cards for promo
// badges — do not change without checking Home.tsx / ProductListing.tsx.
export async function listOffers(_req: Request, res: Response, next: NextFunction) {
  try {
    const { data, error } = await supabaseAdmin
      .from('offers')
      .select('*, offer_products(variant_id)')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    res.json({ success: true, message: 'Offers retrieved.', data: data ?? [] });
  } catch (err) {
    next(err);
  }
}

// ── Helper: Today's date in YYYY-MM-DD (IST) ─────────────────────────
function getTodayIsoDate(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

// ── POST /offers/validate ────────────────────────────────────────────
// Public — validates a promo code strictly against active rows in public.offers
// and returns the server-computed discount amount.
export async function validatePromoCode(req: Request, res: Response, next: NextFunction) {
  try {
    const rawCode = (req.body?.code || req.body?.couponCode || req.body?.coupon_code || '').toString().trim().toUpperCase();
    const subtotal = Math.max(0, Number(req.body?.subtotal || 0));

    if (!rawCode) {
      throw new ApiError(400, 'INVALID_COUPON', 'Please enter a promo code.');
    }

    const { data: offer, error } = await supabaseAdmin
      .from('offers')
      .select('id, offer_name, coupon_code, offer_type, discount_value, start_date, end_date, is_active, deleted_at')
      .ilike('coupon_code', rawCode)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    if (!offer || !offer.is_active) {
      throw new ApiError(404, 'INVALID_COUPON', 'Invalid or inactive promo code.');
    }

    const today = getTodayIsoDate();
    if (offer.start_date && today < String(offer.start_date).slice(0, 10)) {
      throw new ApiError(400, 'COUPON_NOT_STARTED', 'This promo code is not active yet.');
    }
    if (offer.end_date && today > String(offer.end_date).slice(0, 10)) {
      throw new ApiError(400, 'COUPON_EXPIRED', 'This promo code has expired.');
    }

    const discountValue = Number(offer.discount_value || 0);
    let discountAmount = 0;

    if (offer.offer_type === 'Percentage') {
      const clampedPct = Math.min(100, Math.max(0, discountValue));
      discountAmount = Math.round((subtotal * (clampedPct / 100)) * 100) / 100;
    } else if (offer.offer_type === 'Flat') {
      discountAmount = Math.min(subtotal, Math.round(Math.max(0, discountValue) * 100) / 100);
    } else {
      throw new ApiError(400, 'INVALID_COUPON', 'This promo code type is no longer supported.');
    }

    const finalTotal = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);

    res.json({
      success: true,
      message: `Promo code ${offer.coupon_code} applied!`,
      data: {
        valid: true,
        id: offer.id,
        couponCode: offer.coupon_code,
        offerName: offer.offer_name,
        offerType: offer.offer_type,
        discountValue,
        discountAmount,
        finalTotal,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ── POST /offers ─────────────────────────────────────────────────────
export async function createOffer(req: Request, res: Response, next: NextFunction) {
  try {
    const { offerName, offerType, discountValue, startDate, endDate, variantIds } = req.body;
    const rawCoupon = req.body.couponCode ?? req.body.coupon_code;
    const couponCode = typeof rawCoupon === 'string' && rawCoupon.trim() !== ''
      ? rawCoupon.trim().toUpperCase()
      : null;
    const isActive = req.body.isActive ?? req.body.is_active ?? true;

    if (offerType === 'Percentage' && (Number(discountValue) <= 0 || Number(discountValue) > 100)) {
      throw new ApiError(422, 'VALIDATION_ERROR', 'Percentage discount must be between 1 and 100.');
    }

    const { data: offer, error } = await supabaseAdmin
      .from('offers')
      .insert({
        offer_name: offerName,
        coupon_code: couponCode,
        offer_type: offerType,
        discount_value: discountValue,
        start_date: startDate,
        end_date: endDate,
        is_active: Boolean(isActive),
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new ApiError(409, 'DUPLICATE_COUPON', `Promo code "${couponCode}" already exists.`);
      }
      throw new ApiError(500, 'INSERT_ERROR', error.message);
    }

    // Link products
    if (variantIds?.length) {
      const links = variantIds.map((vid: string) => ({
        offer_id: offer.id,
        variant_id: vid,
      }));
      await supabaseAdmin.from('offer_products').insert(links);
    }

    res.status(201).json({ success: true, message: 'Offer created.', data: offer });
  } catch (err) {
    next(err);
  }
}

// ── PUT /offers/:id ──────────────────────────────────────────────────
export async function updateOffer(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const updates: Record<string, unknown> = {};
    if (req.body.offerName !== undefined) updates.offer_name = req.body.offerName;
    if (req.body.offer_name !== undefined) updates.offer_name = req.body.offer_name;
    if (req.body.couponCode !== undefined || req.body.coupon_code !== undefined) {
      const rawCoupon = req.body.couponCode ?? req.body.coupon_code;
      updates.coupon_code = typeof rawCoupon === 'string' && rawCoupon.trim() !== ''
        ? rawCoupon.trim().toUpperCase()
        : null;
    }
    if (req.body.offerType !== undefined) updates.offer_type = req.body.offerType;
    if (req.body.offer_type !== undefined) updates.offer_type = req.body.offer_type;
    if (req.body.discountValue !== undefined) updates.discount_value = req.body.discountValue;
    if (req.body.discount_value !== undefined) updates.discount_value = req.body.discount_value;
    if (req.body.startDate !== undefined) updates.start_date = req.body.startDate;
    if (req.body.start_date !== undefined) updates.start_date = req.body.start_date;
    if (req.body.endDate !== undefined) updates.end_date = req.body.endDate;
    if (req.body.end_date !== undefined) updates.end_date = req.body.end_date;
    if (req.body.isActive !== undefined) updates.is_active = req.body.isActive;
    if (req.body.is_active !== undefined) updates.is_active = req.body.is_active;

    const { data, error } = await supabaseAdmin
      .from('offers')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new ApiError(409, 'DUPLICATE_COUPON', 'That promo code is already in use.');
      }
      throw new ApiError(500, 'UPDATE_ERROR', error.message);
    }
    if (!data) throw new ApiError(404, 'NOT_FOUND', 'Offer not found.');

    res.json({ success: true, message: 'Offer updated.', data });
  } catch (err) {
    next(err);
  }
}

// ── DELETE /offers/:id ───────────────────────────────────────────────
// Soft-delete
export async function deleteOffer(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { error } = await supabaseAdmin
      .from('offers')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);

    if (error) throw new ApiError(500, 'DELETE_ERROR', error.message);

    res.json({ success: true, message: 'Offer deleted.', data: {} });
  } catch (err) {
    next(err);
  }
}

// ── POST /offers/:id/products ────────────────────────────────────────
export async function assignProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { variantIds } = req.body;

    if (!variantIds?.length) {
      throw new ApiError(422, 'VALIDATION_ERROR', 'variantIds array is required.');
    }

    const links = variantIds.map((vid: string) => ({
      offer_id: id,
      variant_id: vid,
    }));

    const { error } = await supabaseAdmin.from('offer_products').upsert(links, {
      onConflict: 'offer_id,variant_id',
    });

    if (error) throw new ApiError(500, 'INSERT_ERROR', error.message);

    res.json({ success: true, message: 'Products assigned to offer.', data: {} });
  } catch (err) {
    next(err);
  }
}
