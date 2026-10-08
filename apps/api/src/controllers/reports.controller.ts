import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

export async function salesReport(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    if (user.role === 'Branch Manager') {
      const { data, error } = await supabaseAdmin
        .from('branch_sales')
        .select('*')
        .eq('branch_id', user.branchId)
        .order('sale_date', { ascending: false });
      if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);
      return res.json({ success: true, message: 'Sales report.', data: data ?? [] });
    }

    const { data, error } = await supabaseAdmin
      .from('sales_summary')
      .select('*')
      .order('sale_date', { ascending: false });
    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);
    res.json({ success: true, message: 'Sales report.', data: data ?? [] });
  } catch (err) {
    next(err);
  }
}

export async function inventoryReport(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    let query = supabaseAdmin
      .from('branch_inventory')
      .select(`
        id, branch_id, available_quantity, reserved_quantity,
        branches!branch_inventory_branch_id_fkey(branch_name),
        product_variants(sku, color, selling_price, products(product_name))
      `);

    if (user.role === 'Branch Manager') {
      query = query.eq('branch_id', user.branchId);
    }

    const { data, error } = await query;
    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);
    res.json({ success: true, message: 'Inventory report.', data: data ?? [] });
  } catch (err) {
    next(err);
  }
}

export async function lowStockReport(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    let query = supabaseAdmin.from('low_stock_products').select('*');
    if (user.role === 'Branch Manager') {
      query = query.eq('branch_id', user.branchId);
    }
    const { data, error } = await query;
    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);
    res.json({ success: true, message: 'Low stock report.', data: data ?? [] });
  } catch (err) {
    next(err);
  }
}

export async function branchPerformanceReport(_req: Request, res: Response, next: NextFunction) {
  try {
    const { data, error } = await supabaseAdmin
      .from('branch_sales')
      .select('*')
      .order('sale_date', { ascending: false });
    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);
    res.json({ success: true, message: 'Branch performance report.', data: data ?? [] });
  } catch (err) {
    next(err);
  }
}

export async function customerReport(_req: Request, res: Response, next: NextFunction) {
  try {
    const { data, error } = await supabaseAdmin
      .from('customer_purchase_history')
      .select('*, users:user_id(full_name, email, phone)')
      .order('lifetime_value', { ascending: false });
    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);
    res.json({ success: true, message: 'Customer report.', data: data ?? [] });
  } catch (err) {
    next(err);
  }
}
