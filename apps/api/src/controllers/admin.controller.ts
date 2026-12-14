import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';
import { ShiprocketService } from '../services/shiprocket.service';
import { replenishOrderInventory } from '../services/inventory.service';
import { NotificationService } from '../services/notification.service';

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

    // ── Revenue: Paid orders excluding cancelled/refunded ──
    // Sums online and offline orders (including custom in-shop items) where payment succeeded and not cancelled.
    let revenueQuery = supabaseAdmin
      .from('orders')
      .select('grand_total, payment_status, order_status')
      .is('deleted_at', null);
    if (branchFilter) revenueQuery = revenueQuery.eq('branch_id', branchFilter);
    const { data: revenueRows, error: revenueError } = await revenueQuery;
    if (revenueError) throw revenueError;

    // Filter in Node with case-insensitivity:
    const validRevenueRows = (revenueRows ?? []).filter((r: any) => {
      const st = (r.order_status || '').toLowerCase();
      const ps = (r.payment_status || '').toLowerCase();
      const isCancelled = ['cancelled', 'refunded'].includes(st);
      const isPaid = ['success', 'paid'].includes(ps);
      return !isCancelled && isPaid;
    });

    const totalRevenue = validRevenueRows.reduce(
      (sum, r) => sum + Number(r.grand_total ?? 0),
      0,
    );

    // ── Order count: all active & fulfilled orders (excluding cancelled) ──
    let orderCountQuery = supabaseAdmin
      .from('orders')
      .select('id, order_status')
      .is('deleted_at', null);
    if (branchFilter) orderCountQuery = orderCountQuery.eq('branch_id', branchFilter);
    const { data: orderRows, error: orderCountError } = await orderCountQuery;
    if (orderCountError) throw orderCountError;

    const totalOrders = (orderRows ?? []).filter((o: any) => {
      const st = (o.order_status || '').toLowerCase();
      return !['cancelled', 'refunded'].includes(st);
    }).length;

    // Low stock count
    let lowStockQuery = supabaseAdmin
      .from('branch_inventory')
      .select('id', { count: 'exact', head: true })
      .lte('available_quantity', 5);
    if (branchFilter) lowStockQuery = lowStockQuery.eq('branch_id', branchFilter);
    const { count: lowStockCount, error: lowStockCountError } = await lowStockQuery;
    if (lowStockCountError) console.error('[Admin] lowStockCount error:', lowStockCountError);

    // Active product count
    const { count: activeProductCount, error: activeProductCountError } = await supabaseAdmin
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true)
      .is('deleted_at', null);
    if (activeProductCountError) console.error('[Admin] activeProductCount error:', activeProductCountError);

    // Recent orders for Revenue Chart & Feed (strictly exclude cancelled orders)
    let recentQuery = supabaseAdmin
      .from('orders')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });
    if (branchFilter) recentQuery = recentQuery.eq('branch_id', branchFilter);
    const { data: rawRecentOrders, error: recentOrdersError } = await recentQuery;
    if (recentOrdersError) console.error('[Admin] recentOrders error:', recentOrdersError);

    const recentOrders = (rawRecentOrders ?? [])
      .filter((o: any) => (o.order_status || '').toLowerCase() !== 'cancelled')
      .slice(0, 10);

    // Low stock items (≤ 5)
    // Use a manual join since the view may not be queryable via supabase-js
    let lowStockItemsQuery = supabaseAdmin
      .from('branch_inventory')
      .select(`
        branch_id,
        variant_id,
        available_quantity,
        branches!branch_inventory_branch_id_fkey(branch_name),
        product_variants!inner(sku, color, products!inner(product_name))
      `)
      .lte('available_quantity', 5)
      .limit(20);
    if (branchFilter) lowStockItemsQuery = lowStockItemsQuery.eq('branch_id', branchFilter);
    const { data: lowStockRaw, error: lowStockError } = await lowStockItemsQuery;
    if (lowStockError) console.error('[Admin] lowStock error:', lowStockError);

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

    // ── Top 5 Selling Products by total units sold (from non-cancelled orders only) ──
    let topSellingProducts: any[] = [];
    try {
      let items: any[] | null = null;

      // Try querying products(id, name)
      const { data: itemsWithName, error: errName } = await supabaseAdmin
        .from('order_items')
        .select(`
          quantity,
          unit_price,
          product_variants (
            product_id,
            products ( id, name )
          ),
          orders!inner ( order_status )
        `);

      if (!errName && itemsWithName) {
        items = itemsWithName;
      } else {
        // Fallback if DB column is product_name
        const { data: itemsWithProdName, error: errProdName } = await supabaseAdmin
          .from('order_items')
          .select(`
            quantity,
            unit_price,
            product_variants (
              product_id,
              products ( id, product_name )
            ),
            orders!inner ( order_status )
          `);

        if (errProdName) {
          console.error('[Dashboard] Error fetching order items for top products:', errName || errProdName);
        } else {
          items = itemsWithProdName;
        }
      }

      // Filter out line items belonging to cancelled or refunded orders
      const nonCancelledItems = (items ?? []).filter((item: any) => {
        const orderData = Array.isArray(item.orders) ? item.orders[0] : item.orders;
        const st = (orderData?.order_status || '').toLowerCase();
        return !['cancelled', 'refunded'].includes(st);
      });

      // Aggregate quantities by products.name to calculate the top 5 sellers
      const productStatsMap: Record<string, { productId: string; productName: string; totalUnitsSold: number; totalRevenue: number }> = {};

      for (const item of nonCancelledItems) {
        const variant = (item as any).product_variants;
        const product = Array.isArray(variant?.products) ? variant.products[0] : variant?.products;
        const productName = product?.name || product?.product_name || 'Unknown Product';
        const productId = product?.id || variant?.product_id || productName;

        if (!productStatsMap[productName]) {
          productStatsMap[productName] = {
            productId,
            productName,
            totalUnitsSold: 0,
            totalRevenue: 0,
          };
        }

        const qty = Number(item.quantity || 0);
        const price = Number(item.unit_price || 0);
        productStatsMap[productName].totalUnitsSold += qty;
        productStatsMap[productName].totalRevenue += (qty * price);
      }

      topSellingProducts = Object.values(productStatsMap)
        .sort((a, b) => b.totalUnitsSold - a.totalUnitsSold)
        .slice(0, 5);
    } catch (topErr) {
      console.error('Failed to compute topSellingProducts:', topErr);
    }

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
        topSellingProducts,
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
    const { data: role, error: roleError } = await supabaseAdmin
      .from('roles')
      .select('id')
      .eq('role_name', 'Branch Manager')
      .single();

    if (roleError || !role) throw new ApiError(500, 'ROLE_NOT_FOUND', 'Branch Manager role missing.');

    const { data: managers, error } = await supabaseAdmin
      .from('users')
      .select('id, full_name, email, phone, branch_id, is_active, created_at, branches!users_branch_id_fkey(branch_name)')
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
    const { data: current, error: currentError } = await supabaseAdmin
      .from('users')
      .select('is_active')
      .eq('id', id)
      .single();

    if (currentError || !current) throw new ApiError(404, 'NOT_FOUND', 'Manager not found.');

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

// ── GET /admin/prescriptions ──────────────────────────────────────────
export async function getAdminPrescriptions(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const statusFilter = req.query.status as string; // 'All', 'Pending Submission', 'Pending Review', 'Verified'
    
    let query = supabaseAdmin
      .from('orders')
      .select(`
        id,
        order_number,
        order_status,
        payment_status,
        created_at,
        prescription_status,
        branch_id,
        users ( id, full_name, phone, email ),
        addresses:address_id ( full_name, phone, city, state ),
        shipping_address:address_id ( full_name, phone, city, state ),
        order_items (
          id,
          quantity,
          unit_price,
          total_price,
          prescription_status,
          prescription_id,
          product_variants (
            id,
            color,
            products ( id, name:product_name )
          ),
          lens_options ( id, name:lens_name ),
          lens_packages ( id, name ),
          prescriptions:prescription_id (
            id,
            prescription_name:name,
            prescription_type,
            details,
            image_url
          )
        )
      `)
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    if (user.role === 'Branch Manager') {
      query = query.eq('branch_id', user.branchId);
    }

    const { data: rawOrders, error } = await query;
    if (error) throw error;

    // Filter and shape orders with prescription requirements
    const prescriptionOrders = (rawOrders || []).map((order: any) => {
      // Shape items so productName and lensPackage are directly available and properly mapped
      const shapedItems = (order.order_items || []).map((item: any) => {
        const variant = Array.isArray(item.product_variants) ? item.product_variants[0] : item.product_variants;
        const product = variant?.products ? (Array.isArray(variant.products) ? variant.products[0] : variant.products) : null;
        const lensPkg = Array.isArray(item.lens_packages) ? item.lens_packages[0] : item.lens_packages;
        const lensOpt = Array.isArray(item.lens_options) ? item.lens_options[0] : item.lens_options;
        const presc = Array.isArray(item.prescriptions) ? item.prescriptions[0] : item.prescriptions;

        const productName = product?.name || product?.product_name || 'Eyewear Frame';
        const lensPackage = lensPkg?.name || lensOpt?.name || lensOpt?.lens_name || 'Frame Only';

        // Keep compatibility across both property conventions
        if (product) product.product_name = productName;
        if (lensOpt) lensOpt.lens_name = lensOpt.name;

        return {
          ...item,
          productName,
          lensPackage,
          prescriptions: presc,
        };
      });

      // Find prescription-requiring items
      const rxItems = shapedItems.filter((item: any) => {
        return item.lens_packages || item.lens_options || item.prescription || item.prescriptions || (item.prescription_status && item.prescription_status !== 'Not Applicable');
      });

      // Determine effective prescription status
      let effectiveStatus = order.prescription_status;
      if (!effectiveStatus || effectiveStatus === 'Not Applicable') {
        const hasSubmitLater = shapedItems.some((i: any) => 
          i.prescription?.type === 'later' || (i as any).prescription_type === 'later' || i.prescriptions?.prescription_type === 'later'
        );
        const hasPendingReview = shapedItems.some((i: any) => 
          i.prescription?.type === 'manual' || i.prescription?.type === 'upload' || i.prescriptions || i.prescription
        );
        if (hasSubmitLater) effectiveStatus = 'Pending Submission';
        else if (hasPendingReview) effectiveStatus = 'Pending Review';
        else effectiveStatus = 'Not Applicable';
      }

      return {
        ...order,
        prescription_status: effectiveStatus,
        prescription_items: rxItems.length > 0 ? rxItems : shapedItems,
        order_items: shapedItems,
      };
    }).filter((order: any) => {
      const hasRxReq = order.prescription_items?.some((i: any) => i.lens_packages || i.lens_options || i.prescription || i.prescriptions || (order.prescription_status && order.prescription_status !== 'Not Applicable'));
      if (!hasRxReq && order.prescription_status === 'Not Applicable') return false;

      if (statusFilter && statusFilter !== 'All') {
        return order.prescription_status === statusFilter;
      }
      return true;
    });

    res.json({
      success: true,
      message: 'Prescriptions retrieved.',
      data: prescriptionOrders,
    });
  } catch (err) {
    next(err);
  }
}

// Alias for getAdminPrescriptions
export const getPrescriptions = getAdminPrescriptions;

// ── PATCH /admin/prescriptions/:orderId/verify ────────────────────────
export async function updatePrescriptionStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { orderId } = req.params;
    const { status = 'Verified' } = req.body;

    // Update orders table
    const { error: orderUpdateErr } = await supabaseAdmin
      .from('orders')
      .update({ prescription_status: status })
      .eq('id', orderId);

    // Also update order_items table
    await supabaseAdmin
      .from('order_items')
      .update({ prescription_status: status })
      .eq('order_id', orderId);

    if (orderUpdateErr && !orderUpdateErr.message?.includes('prescription_status')) {
      throw orderUpdateErr;
    }

    // Send prescription review/verification WhatsApp update (`secondeye_prescription_update`)
    try {
      const { data: rxOrder } = await supabaseAdmin
        .from('orders')
        .select('order_number, users(full_name, phone), addresses(full_name, phone)')
        .eq('id', orderId)
        .maybeSingle();

      const u = Array.isArray(rxOrder?.users) ? rxOrder?.users[0] : rxOrder?.users;
      const a = Array.isArray(rxOrder?.addresses) ? rxOrder?.addresses[0] : rxOrder?.addresses;
      const custPhone = u?.phone || a?.phone || '';
      const custName = u?.full_name || a?.full_name || 'Valued Customer';
      if (custPhone && rxOrder?.order_number) {
        const lowerStatus = String(status).toLowerCase();
        const labNote =
          (req.body?.note as string) ||
          (lowerStatus.includes('verif')
            ? 'Your prescription has been verified and sent to our optical lab.'
            : 'Our optometry team needs a quick clarification before cutting your lenses.');

        NotificationService.sendPrescriptionUpdateWhatsApp(custPhone, {
          customerName: custName,
          orderNumber: rxOrder.order_number,
          status: String(status),
          labNote,
        }).catch((waErr) => console.error('[Admin Rx Verify WhatsApp Error]:', waErr));
      }
    } catch (notifErr) {
      console.warn('[Admin Rx Verify Notification Warning]:', notifErr);
    }

    res.json({
      success: true,
      message: `Prescription status updated to ${status}.`,
      data: { orderId, status },
    });
  } catch (err) {
    next(err);
  }
}

// ── PATCH /admin/orders/:orderId/status ──────────────────────────────
export async function updateOrderStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { orderId, id } = req.params;
    const targetOrderId = orderId || id;
    const { status, order_status } = req.body;
    const newStatus = status || order_status;

    if (!targetOrderId) {
      throw new ApiError(400, 'BAD_REQUEST', 'orderId parameter is required.');
    }
    if (!newStatus) {
      throw new ApiError(400, 'BAD_REQUEST', 'order_status is required.');
    }

    let shiprocketData = null;

    if (newStatus === 'Ready for Dispatch') {
      // Fetch full order details including relations (users, addresses, order_items)
      const { data: fullOrder, error: fetchErr } = await supabaseAdmin
        .from('orders')
        .select(`
          *,
          users(email, full_name, phone),
          addresses(*),
          order_items(
            *,
            product_variants(
              sku,
              color,
              products(product_name)
            )
          )
        `)
        .eq('id', targetOrderId)
        .single();

      if (fetchErr) {
        console.error('Failed to fetch full order for Shiprocket:', fetchErr);
      }

      if (fullOrder) {
        try {
          // Blast it off to Shiprocket
          shiprocketData = await ShiprocketService.createOrder(
            fullOrder,
            fullOrder.addresses,
            fullOrder.order_items
          );

          // Save Shiprocket's tracking AWB or internal shipment_id back to orders table
          if (shiprocketData?.shipment_id) {
            await supabaseAdmin
              .from('orders')
              .update({ 
                shipment_id: String(shiprocketData.shipment_id),
                awb_code: shiprocketData.awb_code || null 
              })
              .eq('id', targetOrderId);
          }
        } catch (shiprocketErr: any) {
          console.error('Shiprocket order creation error:', shiprocketErr.message || shiprocketErr);
        }
      }
    }

    // Update order status in orders table
    const updatePayload: any = { order_status: newStatus };
    const isCancelled = newStatus.toLowerCase() === 'cancelled';
    if (isCancelled) {
      updatePayload.cancelled_at = new Date().toISOString();
    }

    const { data: updatedOrder, error: statusErr } = await supabaseAdmin
      .from('orders')
      .update(updatePayload)
      .eq('id', targetOrderId)
      .select()
      .single();

    if (statusErr) {
      throw new ApiError(500, 'UPDATE_ERROR', statusErr.message);
    }

    // Automatically replenish inventory stock with audit record & idempotency check
    if (isCancelled) {
      await replenishOrderInventory(targetOrderId, req.user?.id);
    }

    // Send WhatsApp template notification for status updates or cancellations
    try {
      const { data: notifOrder } = await supabaseAdmin
        .from('orders')
        .select('order_number, grand_total, total_amount, payment_status, shipment_id, awb_code, users(full_name, email, phone), addresses(full_name, phone)')
        .eq('id', targetOrderId)
        .maybeSingle();

      const u = Array.isArray(notifOrder?.users) ? notifOrder?.users[0] : notifOrder?.users;
      const a = Array.isArray(notifOrder?.addresses) ? notifOrder?.addresses[0] : notifOrder?.addresses;
      const custPhone = u?.phone || a?.phone || '';
      const custName = u?.full_name || a?.full_name || 'Valued Customer';
      const custEmail = u?.email || '';

      if (notifOrder?.order_number) {
        if (isCancelled) {
          const cancelAmount = notifOrder.grand_total || notifOrder.total_amount || 0;
          const isPrepaid = ['success', 'paid', 'refunded'].includes(
            String(notifOrder.payment_status || '').toLowerCase()
          );
          if (custPhone) {
            NotificationService.sendOrderCancellationWhatsApp(custPhone, {
              customerName: custName,
              orderNumber: notifOrder.order_number,
              amount: cancelAmount,
              refundNote: isPrepaid
                ? 'Full refund initiated via Razorpay (5-7 working days)'
                : 'No payment was deducted (COD / unpaid)',
            }).catch((err) => console.error('[Admin Cancel Customer WhatsApp Error]:', err));
          }
          NotificationService.sendOrderCancellationEmail(custEmail, {
            customerName: custName,
            orderNumber: notifOrder.order_number,
            grandTotal: cancelAmount,
            isPrepaid,
          }).catch((err) => console.error('[Admin Cancel Email Error]:', err));

          for (const ownerNum of NotificationService.getOwnerWhatsAppNumbers()) {
            NotificationService.sendOwnerOrderCancellationWhatsApp(ownerNum, {
              orderNumber: notifOrder.order_number,
              customerName: custName,
              customerPhone: custPhone || 'N/A',
              amount: cancelAmount,
              systemAction: 'Cancelled via OMS Admin & stock restored to inventory',
            }).catch((err) => console.error('[Admin Cancel Owner WhatsApp Error]:', err));
          }
        } else if (custPhone && newStatus.toLowerCase() !== 'pending') {
          const awb = (shiprocketData as any)?.awb_code || notifOrder.awb_code;
          const trackingDetails = awb
            ? `AWB: ${awb} (Shiprocket Express)`
            : newStatus === 'Ready for Dispatch'
            ? 'Passed 5-point optical inspection & queued for courier pickup'
            : newStatus === 'Delivered'
            ? 'Package delivered to your shipping address'
            : `Order moved to ${newStatus} stage at SecondEye Optical Lab`;

          NotificationService.sendOrderStatusUpdateWhatsApp(custPhone, {
            customerName: custName,
            orderNumber: notifOrder.order_number,
            status: newStatus,
            trackingDetails,
          }).catch((err) => console.error('[Admin Status WhatsApp Error]:', err));
        }
      }
    } catch (waErr) {
      console.warn('[Admin Status WhatsApp Notification Warning]:', waErr);
    }

    res.json({
      success: true,
      message: `Order status updated to ${newStatus}.`,
      data: {
        order: updatedOrder,
        shiprocket: shiprocketData,
      },
    });
  } catch (err) {
    next(err);
  }
}

