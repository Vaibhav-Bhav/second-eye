import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';
import { generateInvoice } from '../services/billing.service';
import { generateOrderNumber } from '@secondeye/utils';
import { GST_DEFAULT_RATE_PERCENT } from '@secondeye/config';

// ── POST /billing/offline-sale ───────────────────────────────────────
// Walk-in sale by Branch Manager or Owner.
export async function createOfflineSale(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const { customerName, customerPhone, customerEmail, items, paymentMethod, branchId } = req.body;

    // Branch Manager can only sell from their branch
    if (user.role === 'Branch Manager' && user.branchId !== branchId) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only create sales for your own branch.');
    }

    // Look up or create a walk-in customer
    // For offline sales, we create a minimal user if one doesn't exist with this phone
    let customerId: string;
    const { data: existingCustomer } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('phone', customerPhone)
      .is('deleted_at', null)
      .maybeSingle();

    if (existingCustomer) {
      customerId = existingCustomer.id;
    } else {
      // Get Customer role
      const { data: customerRole } = await supabaseAdmin
        .from('roles')
        .select('id')
        .eq('role_name', 'Customer')
        .single();

      if (!customerRole) throw new ApiError(500, 'ROLE_NOT_FOUND', 'Customer role not found.');

      // Create a Supabase auth user with a random password (walk-in won't log in)
      const tempPassword = `SE_walkin_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email: customerEmail ?? `walkin_${customerPhone}@secondeye.local`,
        password: tempPassword,
        email_confirm: true,
      });

      if (authErr || !authData.user) {
        // If email already exists, try to find the user
        const { data: fallback } = await supabaseAdmin
          .from('users')
          .select('id')
          .eq('email', customerEmail ?? `walkin_${customerPhone}@secondeye.local`)
          .maybeSingle();
        if (fallback) {
          customerId = fallback.id;
        } else {
          throw new ApiError(500, 'USER_CREATE_ERROR', authErr?.message ?? 'Could not create walk-in customer.');
        }
      } else {
        await supabaseAdmin.from('users').insert({
          id: authData.user.id,
          role_id: customerRole.id,
          full_name: customerName,
          email: customerEmail ?? `walkin_${customerPhone}@secondeye.local`,
          phone: customerPhone,
        });
        customerId = authData.user.id;
      }
    }

    // Create a default address for the walk-in (required FK on orders)
    const { data: addr } = await supabaseAdmin
      .from('addresses')
      .select('id')
      .eq('user_id', customerId)
      .limit(1)
      .maybeSingle();

    let addressId: string;
    if (addr) {
      addressId = addr.id;
    } else {
      // Get branch address as fallback
      const { data: branch } = await supabaseAdmin
        .from('branches')
        .select('address, city, state, pincode')
        .eq('id', branchId)
        .single();

      const { data: newAddr, error: addrErr } = await supabaseAdmin
        .from('addresses')
        .insert({
          user_id: customerId,
          full_name: customerName,
          phone: customerPhone,
          address_line1: branch?.address ?? 'Walk-in',
          city: branch?.city ?? 'Unknown',
          state: branch?.state ?? 'Unknown',
          pincode: branch?.pincode ?? '000000',
          address_type: 'Other',
          is_default: true,
        })
        .select('id')
        .single();
      if (addrErr || !newAddr) throw new ApiError(500, 'INSERT_ERROR', addrErr?.message ?? 'Failed to create address.');
      addressId = newAddr.id;
    }

    // Build order items and calculate subtotal
    let subtotal = 0;
    const orderItems: { variant_id: string; lens_type_id: string | null; quantity: number; unit_price: number; total_price: number }[] = [];

    for (const item of items) {
      const { data: variant } = await supabaseAdmin
        .from('product_variants')
        .select('selling_price')
        .eq('id', item.variantId)
        .single();

      if (!variant) throw new ApiError(404, 'NOT_FOUND', `Variant ${item.variantId} not found.`);

      const unitPrice = Number(variant.selling_price);
      const totalPrice = unitPrice * item.quantity;
      subtotal += totalPrice;

      orderItems.push({
        variant_id: item.variantId,
        lens_type_id: item.lensTypeId ?? null,
        quantity: item.quantity,
        unit_price: unitPrice,
        total_price: totalPrice,
      });
    }

    // Create order
    const orderNumber = generateOrderNumber();
    const { data: order, error: orderErr } = await supabaseAdmin
      .from('orders')
      .insert({
        order_number: orderNumber,
        user_id: customerId,
        branch_id: branchId,
        address_id: addressId,
        subtotal,
        discount: 0,
        gst: 0, // will be updated by generateInvoice
        delivery_charge: 0,
        grand_total: subtotal, // pre-GST; invoice generation updates this
        order_status: 'Delivered', // offline sale is instant
        payment_status: 'Success',
      })
      .select()
      .single();

    if (orderErr) throw new ApiError(500, 'ORDER_ERROR', orderErr.message);

    // Insert order items
    const itemsWithOrder = orderItems.map((oi) => ({ ...oi, order_id: order.id }));
    await supabaseAdmin.from('order_items').insert(itemsWithOrder);

    // Create inventory transactions (OFFLINE_SALE)
    for (const item of items) {
      const { data: bi } = await supabaseAdmin
        .from('branch_inventory')
        .select('id')
        .eq('branch_id', branchId)
        .eq('variant_id', item.variantId)
        .single();

      if (bi) {
        const { error: txnErr } = await supabaseAdmin
          .from('inventory_transactions')
          .insert({
            branch_inventory_id: bi.id,
            transaction_type: 'OFFLINE_SALE',
            quantity: item.quantity,
            reference_id: order.id,
            performed_by: user.id,
          });

        if (txnErr && txnErr.code === '23514') {
          throw new ApiError(422, 'INSUFFICIENT_STOCK', `Not enough stock for variant ${item.variantId}.`);
        }
      }
    }

    // Generate invoice (shared logic)
    const invoice = await generateInvoice(
      order.id,
      subtotal,
      GST_DEFAULT_RATE_PERCENT,
      true, // assume intra-state for now
    );

    // Update order grand_total to include GST
    const grandTotal = subtotal + invoice.totalGst;
    await supabaseAdmin
      .from('orders')
      .update({ grand_total: grandTotal })
      .eq('id', order.id);

    // Create payment transaction
    await supabaseAdmin.from('payment_transactions').insert({
      order_id: order.id,
      payment_method: paymentMethod,
      amount: grandTotal,
      payment_status: 'Success',
      paid_at: new Date().toISOString(),
    });

    res.status(201).json({
      success: true,
      message: 'Offline sale completed.',
      data: {
        orderId: order.id,
        orderNumber,
        subtotal,
        gst: invoice.totalGst,
        grandTotal,
        invoice: {
          invoiceNumber: invoice.invoiceNumber,
          cgst: invoice.cgst,
          sgst: invoice.sgst,
          igst: invoice.igst,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

// ── GET /billing/invoices/:id ────────────────────────────────────────
export async function getInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { data, error } = await supabaseAdmin
      .from('invoices')
      .select('*, orders(order_number, subtotal, discount, gst, grand_total, user_id, users(full_name, email, phone))')
      .eq('id', id)
      .single();

    if (error || !data) throw new ApiError(404, 'NOT_FOUND', 'Invoice not found.');

    res.json({ success: true, message: 'Invoice retrieved.', data });
  } catch (err) {
    next(err);
  }
}

// ── POST /billing/invoices/:id/share ─────────────────────────────────
export async function shareInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    // Placeholder — will integrate with WhatsApp Cloud API / email
    res.json({
      success: true,
      message: 'Invoice sharing is not yet implemented.',
      data: {},
    });
  } catch (err) {
    next(err);
  }
}
