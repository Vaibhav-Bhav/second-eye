import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

// ── GET /categories ─────────────────────────────────────────────────
// Public. Powers Home's "shop by category" section and the product
// listing filter sidebar. Active categories only, ordered for display.
export async function listCategories(_req: Request, res: Response, next: NextFunction) {
  try {
    const { data, error } = await supabaseAdmin
      .from('categories')
      .select('id, category_name, description, display_order, is_active')
      .is('deleted_at', null)
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    res.json({ success: true, message: 'Categories retrieved.', data: data ?? [] });
  } catch (err) {
    next(err);
  }
}

// ── POST /categories ────────────────────────────────────────────────
export async function createCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const { categoryName, description, displayOrder } = req.body;
    const { data, error } = await supabaseAdmin
      .from('categories')
      .insert({ category_name: categoryName, description, display_order: displayOrder ?? 1 })
      .select()
      .single();

    if (error) throw new ApiError(409, 'INSERT_ERROR', error.message); // most likely cause: name already active
    res.status(201).json({ success: true, message: 'Category created.', data });
  } catch (err) {
    next(err);
  }
}

// ── PUT /categories/:id ─────────────────────────────────────────────
export async function updateCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const updates: Record<string, unknown> = {};
    if (req.body.categoryName) updates.category_name = req.body.categoryName;
    if (req.body.description !== undefined) updates.description = req.body.description;
    if (req.body.displayOrder !== undefined) updates.display_order = req.body.displayOrder;
    if (req.body.isActive !== undefined) updates.is_active = req.body.isActive;

    const { data, error } = await supabaseAdmin
      .from('categories')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new ApiError(500, 'UPDATE_ERROR', error.message);
    if (!data) throw new ApiError(404, 'NOT_FOUND', 'Category not found.');

    res.json({ success: true, message: 'Category updated.', data });
  } catch (err) {
    next(err);
  }
}

// ── DELETE /categories/:id ──────────────────────────────────────────
// Soft delete — archive, don't destroy (see docs/schema-decisions.md #1).
export async function archiveCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { error } = await supabaseAdmin
      .from('categories')
      .update({ deleted_at: new Date().toISOString(), is_active: false })
      .eq('id', id);

    if (error) throw new ApiError(500, 'DELETE_ERROR', error.message);
    res.json({ success: true, message: 'Category archived.', data: {} });
  } catch (err) {
    next(err);
  }
}
