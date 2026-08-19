import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

// ── GET /brands ──────────────────────────────────────────────────────
// Public. Same shape/purpose as categories.controller.ts — powers the
// product listing filter sidebar and admin's ProductForm dropdown.
export async function listBrands(_req: Request, res: Response, next: NextFunction) {
  try {
    const { data, error } = await supabaseAdmin
      .from('brands')
      .select('id, brand_name, description, logo_url, is_active')
      .is('deleted_at', null)
      .eq('is_active', true)
      .order('brand_name', { ascending: true });

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    res.json({ success: true, message: 'Brands retrieved.', data: data ?? [] });
  } catch (err) {
    next(err);
  }
}

export async function createBrand(req: Request, res: Response, next: NextFunction) {
  try {
    const { brandName, description, logoUrl } = req.body;
    const { data, error } = await supabaseAdmin
      .from('brands')
      .insert({ brand_name: brandName, description, logo_url: logoUrl })
      .select()
      .single();

    if (error) throw new ApiError(409, 'INSERT_ERROR', error.message);
    res.status(201).json({ success: true, message: 'Brand created.', data });
  } catch (err) {
    next(err);
  }
}
