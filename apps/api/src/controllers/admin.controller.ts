import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

// ── GET /admin/dashboard ─────────────────────────────────────────────
// Returns KPIs, recent orders, and low-stock items.
// Branch Manager: scoped to their branch. Owner: sees everything or scoped to selected branch.
export async function getDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    let branchFilter = user.role === 'Branch Manager' ? user.branchId : null;

    if (user.role === 'Owner' || (user.role as string) === 'System Owner') {
      const queryBranch = req.query.branchId as string;
      if (queryBranch && queryBranch.toUpperCase() !== 'ALL') {
        branchFilter = queryBranch;
      }
    }

    // ── Revenue: payment_status = 'Success' AND order_status != 'Cancelled' ──
    // Only sum orders that were actually paid and not cancelled.
    let revenueQuery = supabaseAdmin
      .from('orders')
      .select('grand_total')
      .eq('payment_status', 'Success')   // exact case-sensitive match ('Success')
      .neq('order_status', 'Cancelled')  // exclude cancelled orders
      .is('deleted_at', null);
    if (branchFilter) revenueQuery = revenueQuery.eq('branch_id', branchFilter);
    const { data: revenueRows, error: revenueError } = await revenueQuery;
    if (revenueError) throw revenueError;

    // Sum grand_total in Node — Supabase JS SDK does not support SUM() natively.
    const totalRevenue = (revenueRows ?? []).reduce(
      (sum, r) => sum + Number(r.grand_total ?? 0),
      0,
    );

    // ── Order count: all non-cancelled orders (any payment status) ──
    let orderCountQuery = supabaseAdmin
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .neq('order_status', 'Cancelled')
      .is('deleted_at', null);
    if (branchFilter) orderCountQuery = orderCountQuery.eq('branch_id', branchFilter);
    const { count: totalOrders, error: orderCountError } = await orderCountQuery;
    if (orderCountError) throw orderCountError;

    // Low stock count
    let lowStockQuery = supabaseAdmin
      .from('branch_inventory')
      .select('id', { count: 'exact', head: true })
      .lte('available_quantity', 5);
    if (branchFilter) lowStockQuery = lowStockQuery.eq('branch_id', branchFilter);
    const { count: lowStockCount } = await lowStockQuery;

    // Active product count
    const { count: activeProductCount } = await supabaseAdmin
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true)
      .is('deleted_at', null);

    // Recent orders (last 10)
    let recentQuery = supabaseAdmin
      .from('orders')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(10);
    if (branchFilter) recentQuery = recentQuery.eq('branch_id', branchFilter);
    const { data: recentOrders } = await recentQuery;

    // Low stock items (≤ 5)
    // Use a manual join since the view may not be queryable via supabase-js
    let lowStockItemsQuery = supabaseAdmin
      .from('branch_inventory')
      .select(`
        branch_id,
        variant_id,
        available_quantity,
        branches!inner(branch_name),
        product_variants!inner(sku, color, products!inner(product_name))
      `)
      .lte('available_quantity', 5)
      .limit(20);
    if (branchFilter) lowStockItemsQuery = lowStockItemsQuery.eq('branch_id', branchFilter);
    const { data: lowStockRaw } = await lowStockItemsQuery;

    const lowStockItems = (lowStockRaw ?? []).map((row: Record<string, unknown>) => {
      const branches = row.branches as Record<string, unknown>;
      const variant = row.product_variants as Record<string, unknown>;
      const product = variant?.products as Record<string, unknown>;
      return {
        branchId: row.branch_id,
        branchName: branches?.branch_name ?? '',
        variantId: row.variant_id,
        sku: variant?.sku ?? '',
        productName: product?.product_name ?? '',
        color: variant?.color ?? '',
        availableQuantity: row.available_quantity,
      };
    });

    res.json({
      success: true,
      message: 'Dashboard data retrieved.',
      data: {
        totalRevenue,
        totalOrders: totalOrders ?? 0,
        lowStockCount: lowStockCount ?? 0,
        activeProductCount: activeProductCount ?? 0,
        recentOrders: recentOrders ?? [],
        lowStockItems,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ── GET /admin/managers ──────────────────────────────────────────────
// Owner only: list all Branch Manager users.
export async function getManagers(req: Request, res: Response, next: NextFunction) {
  try {
    // Fetch the Branch Manager role ID
    const { data: role } = await supabaseAdmin
      .from('roles')
      .select('id')
      .eq('role_name', 'Branch Manager')
      .single();

    if (!role) throw new ApiError(500, 'ROLE_NOT_FOUND', 'Branch Manager role missing.');

    const { data: managers, error } = await supabaseAdmin
      .from('users')
      .select('id, full_name, email, phone, branch_id, is_active, created_at, branches(branch_name)')
      .eq('role_id', role.id)
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    res.json({
      success: true,
      message: 'Managers retrieved.',
      data: managers ?? [],
    });
  } catch (err) {
    next(err);
  }
}

// ── POST /admin/managers ─────────────────────────────────────────────
// Owner only: create a new Branch Manager account.
export async function createManager(req: Request, res: Response, next: NextFunction) {
  try {
    const { fullName, email, phone, password, branchId } = req.body;

    // Create auth user
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (authError || !authData.user) {
      throw new ApiError(409, 'EMAIL_EXISTS', authError?.message ?? 'Could not create account.');
    }

    // Get Branch Manager role
    const { data: role } = await supabaseAdmin
      .from('roles')
      .select('id')
      .eq('role_name', 'Branch Manager')
      .single();

    if (!role) throw new ApiError(500, 'ROLE_NOT_FOUND', 'Branch Manager role missing.');

    // Create profile row
    const { data: manager, error: insertError } = await supabaseAdmin
      .from('users')
      .insert({
        id: authData.user.id,
        role_id: role.id,
        branch_id: branchId,
        full_name: fullName,
        email,
        phone,
      })
      .select()
      .single();

    if (insertError) throw new ApiError(500, 'INSERT_ERROR', insertError.message);

    res.status(201).json({
      success: true,
      message: 'Manager created successfully.',
      data: manager,
    });
  } catch (err) {
    next(err);
  }
}

// ── PUT /admin/managers/:id ──────────────────────────────────────────
// Owner only: update manager profile.
export async function updateManager(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const updates: Record<string, unknown> = {};
    if (req.body.fullName) updates.full_name = req.body.fullName;
    if (req.body.email) updates.email = req.body.email;
    if (req.body.phone) updates.phone = req.body.phone;
    if (req.body.branchId) updates.branch_id = req.body.branchId;

    const { data: manager, error } = await supabaseAdmin
      .from('users')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new ApiError(500, 'UPDATE_ERROR', error.message);
    if (!manager) throw new ApiError(404, 'NOT_FOUND', 'Manager not found.');

    res.json({ success: true, message: 'Manager updated.', data: manager });
  } catch (err) {
    next(err);
  }
}

// ── PUT /admin/managers/:id/disable ──────────────────────────────────
// Owner only: toggle manager is_active status.
export async function disableManager(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;

    // Fetch current state
    const { data: current } = await supabaseAdmin
      .from('users')
      .select('is_active')
      .eq('id', id)
      .single();

    if (!current) throw new ApiError(404, 'NOT_FOUND', 'Manager not found.');

    const { data: manager, error } = await supabaseAdmin
      .from('users')
      .update({ is_active: !current.is_active })
      .eq('id', id)
      .select()
      .single();

    if (error) throw new ApiError(500, 'UPDATE_ERROR', error.message);

    res.json({
      success: true,
      message: `Manager ${manager.is_active ? 'enabled' : 'disabled'}.`,
      data: manager,
    });
  } catch (err) {
    next(err);
  }
}

// ── GET /admin/reviews ──────────────────────────────────────────────
export async function getReviews(_req: Request, res: Response, next: NextFunction) {
  try {
    const { data, error } = await supabaseAdmin
      .from('product_reviews')
      .select(`
        *,
        users(full_name, email),
        product_variants(sku, color, products(product_name))
      `)
      .order('created_at', { ascending: false });

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);
    res.json({ success: true, message: 'Reviews retrieved.', data: data ?? [] });
  } catch (err) {
    next(err);
  }
}

// ── PATCH /admin/reviews/:id/approve ─────────────────────────────────
export async function approveReview(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { isApproved } = req.body;

    const { data, error } = await supabaseAdmin
      .from('product_reviews')
      .update({ is_approved: isApproved ?? true })
      .eq('id', id)
      .select()
      .single();

    if (error) throw new ApiError(500, 'UPDATE_ERROR', error.message);
    res.json({ success: true, message: 'Review approval status updated.', data });
  } catch (err) {
    next(err);
  }
}

