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
    
    // FIX 1: Fallbacks to match whatever the frontend is sending
    const customerName = req.body.customerName || req.body.name;
    const customerPhone = req.body.customerPhone || req.body.phone;
    const customerEmail = req.body.customerEmail || req.body.email;
    const { items, paymentMethod, branchId } = req.body;

    if (!customerName || !customerPhone) {
      throw new ApiError(400, 'BAD_REQUEST', 'Customer name and phone are required.');
    }

    if (user.role === 'Branch Manager' && user.branchId !== branchId) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only create sales for your own branch.');
    }

    let customerId: string;
    const realEmail = customerEmail && customerEmail.trim() !== '' ? customerEmail.trim() : null;

    // ── 1. Find / Update / Create walk-in customer ───────────────────────────
    let existingUser = null;

    // A. Look up by phone first
    const { data: byPhone } = await supabaseAdmin
      .from('users')
      .select('id, email, phone')
      .eq('phone', customerPhone)
      .is('deleted_at', null)
      .limit(1)
      .maybeSingle();
      
    existingUser = byPhone;

    // B. Look up by email only if phone missed and email exists
    if (!existingUser && realEmail) {
      const { data: byEmail } = await supabaseAdmin
        .from('users')
        .select('id, email, phone')
        .eq('email', realEmail)
        .is('deleted_at', null)
        .limit(1)
        .maybeSingle();
      existingUser = byEmail;
    }

    if (existingUser) {
      customerId = existingUser.id;
      const updates: any = {};
      let needsAuthUpdate = false;

      // C. Merge: upgrade dummy email to real email
      const hasDummyEmail = existingUser.email?.startsWith('walkin_');
      if (realEmail && hasDummyEmail) {
        updates.email = realEmail;
        needsAuthUpdate = true;
      }

      // Backfill phone if they were found by email but phone was missing
      if (!existingUser.phone) {
        updates.phone = customerPhone;
      }

      if (Object.keys(updates).length > 0) {
        await supabaseAdmin.from('users').update(updates).eq('id', customerId);
        
        if (needsAuthUpdate) {
          await supabaseAdmin.auth.admin.updateUserById(customerId, { 
            email: realEmail, 
            email_confirm: true 
          });
        }
      }
    } else {
      // ── D. New walk-in customer ───────────────────────────────────────────────
      const { data: customerRole } = await supabaseAdmin
        .from('roles')
        .select('id')
        .eq('role_name', 'Customer')
        .single();

      if (!customerRole) throw new ApiError(500, 'ROLE_NOT_FOUND', 'Customer role not found.');

      const targetEmail = realEmail ?? `walkin_${customerPhone}@offline.secondeye.local`;

      // Create Supabase Auth
      const tempPassword = `SE_walkin_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      
      const { data: authByEmail } = await supabaseAdmin.auth.admin.listUsers();
      let authUser = authByEmail?.users.find((u) => u.email === targetEmail);

      if (!authUser) {
        const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
          email: targetEmail,
          password: tempPassword,
          email_confirm: true,
        });
        if (authErr || !authData.user) throw new ApiError(500, 'USER_CREATE_ERROR', authErr?.message ?? 'Could not create walk-in customer.');
        authUser = authData.user;
      }

      customerId = authUser.id;

      // FIX 2: Explicitly pass phone to ensure it saves
      await supabaseAdmin.from('users').upsert({
        id: customerId,
        role_id: customerRole.id,
        full_name: customerName,
        email: targetEmail,
        phone: customerPhone, 
      });
    }

    // ── 2. Create Address ────────────────────────────────────────────────────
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
      const { data: branch } = await supabaseAdmin.from('branches').select('address, city, state, pincode').eq('id', branchId).single();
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

    // ── 3. Build Order & Items ───────────────────────────────────────────────
    let subtotal = 0;
    const orderItems: any[] = [];

    for (const item of items) {
      const { data: variant } = await supabaseAdmin.from('product_variants').select('selling_price').eq('id', item.variantId).single();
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

    const orderNumber = generateOrderNumber();
    const { data: order, error: orderErr } = await supabaseAdmin
      .from('orders')
      .insert({
        order_number: orderNumber,
        user_id: customerId,
        branch_id: branchId, // Correctly tying the branch to the order, not the user
        address_id: addressId,
        subtotal,
        discount: 0,
        gst: 0,
        delivery_charge: 0,
        grand_total: subtotal,
        order_status: 'Delivered',
        payment_status: 'Success',
      })
      .select()
      .single();

    if (orderErr) throw new ApiError(500, 'ORDER_ERROR', orderErr.message);

    const itemsWithOrder = orderItems.map((oi) => ({ ...oi, order_id: order.id }));
    await supabaseAdmin.from('order_items').insert(itemsWithOrder);

    // ── 4. Inventory Transactions ────────────────────────────────────────────
    for (const item of items) {
      const { data: bi } = await supabaseAdmin.from('branch_inventory').select('id').eq('branch_id', branchId).eq('variant_id', item.variantId).single();
      if (bi) {
        const { error: txnErr } = await supabaseAdmin.from('inventory_transactions').insert({
            branch_inventory_id: bi.id,
            transaction_type: 'OFFLINE_SALE',
            quantity: item.quantity,
            reference_id: order.id,
            performed_by: user.id,
          });
        if (txnErr && txnErr.code === '23514') throw new ApiError(422, 'INSUFFICIENT_STOCK', `Not enough stock for variant ${item.variantId}.`);
      }
    }

    // ── 5. Invoice & Payments ────────────────────────────────────────────────
    // Prices are GST-inclusive, so grand_total = subtotal.
    // We extract the GST component via back-calculation so it can be stored
    // and displayed correctly in the admin Order Details modal.
    const gstRate = GST_DEFAULT_RATE_PERCENT / 100;
    const extractedGst = Math.round((subtotal - subtotal / (1 + gstRate)) * 100) / 100;
    const grandTotal = subtotal; // grand total equals subtotal for GST-inclusive pricing

    const invoice = await generateInvoice(order.id, subtotal, GST_DEFAULT_RATE_PERCENT, true);

    await supabaseAdmin
      .from('orders')
      .update({ grand_total: grandTotal, gst: extractedGst })
      .eq('id', order.id);

    await supabaseAdmin.from('payment_transactions').insert({
      order_id: order.id,
      payment_method: paymentMethod,
      amount: grandTotal,
      payment_status: 'Success',
      paid_at: new Date().toISOString(),
    });

    // customer_purchase_history is a Postgres VIEW (not a table) computed
    // directly from the orders rows we just inserted — it auto-updates.
    // No manual write needed here.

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
