import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

// ── GET /orders ───────────────────────────────────────────────────────
// List orders. Customer: scoped to themselves. Manager: scoped to their branch. Owner: all.
export async function listOrders(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const statusFilter = req.query.status as string | undefined;
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const offset = (page - 1) * limit;

    let query = supabaseAdmin
      .from('orders')
      .select('*, addresses(*), users(full_name, email, phone)', { count: 'exact' });

    if (user.role === 'Customer') {
      query = query.eq('user_id', user.id);
    } else if (user.role === 'Branch Manager') {
      if (!user.branchId) throw new ApiError(403, 'FORBIDDEN', 'Manager is not assigned to a branch.');
      query = query.eq('branch_id', user.branchId);
    }
    // Owner role doesn't get branch filtering, they see all orders

    if (statusFilter) {
      query = query.eq('order_status', statusFilter);
    }

    query = query.order('created_at', { ascending: false }).range(offset, offset + limit - 1);

    const { data, count, error } = await query;
    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    res.json({
      success: true,
      message: 'Orders retrieved.',
      data: { orders: data ?? [], total: count ?? 0, page, limit },
    });
  } catch (err) {
    next(err);
  }
}
