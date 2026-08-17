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

// ── POST /offers ─────────────────────────────────────────────────────
export async function createOffer(req: Request, res: Response, next: NextFunction) {
  try {
    const { offerName, offerType, discountValue, startDate, endDate, variantIds } = req.body;

    const { data: offer, error } = await supabaseAdmin
      .from('offers')
      .insert({
        offer_name: offerName,
        offer_type: offerType,
        discount_value: discountValue,
        start_date: startDate,
        end_date: endDate,
      })
      .select()
      .single();

    if (error) throw new ApiError(500, 'INSERT_ERROR', error.message);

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
    if (req.body.offerName) updates.offer_name = req.body.offerName;
    if (req.body.offerType) updates.offer_type = req.body.offerType;
    if (req.body.discountValue !== undefined) updates.discount_value = req.body.discountValue;
    if (req.body.startDate) updates.start_date = req.body.startDate;
    if (req.body.endDate) updates.end_date = req.body.endDate;
    if (req.body.isActive !== undefined) updates.is_active = req.body.isActive;

    const { data, error } = await supabaseAdmin
      .from('offers')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new ApiError(500, 'UPDATE_ERROR', error.message);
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
