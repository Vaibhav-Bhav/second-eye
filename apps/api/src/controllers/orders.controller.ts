import { Request, Response, NextFunction } from 'express';
import puppeteer from 'puppeteer';
import Razorpay from 'razorpay';
import { supabaseAdmin } from '../config/supabase';
import { env } from '../config/env';
import { ApiError } from '../middleware/error.middleware';
import { renderTaxInvoiceHtml } from '../services/invoice-template.service';
import { ShiprocketService } from '../services/shiprocket.service';
import { NotificationService, resend } from '../services/notification.service';
import { StorageService } from '../services/storage.service';
import { processRazorpayRefund } from '../services/razorpay.service';

const razorpay = new Razorpay({
  key_id: env.RAZORPAY_KEY_ID,
  key_secret: env.RAZORPAY_KEY_SECRET,
});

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
      .select('*, addresses(*), users(full_name, email, phone), order_items(*, product_variants(*, products(*, categories(category_name))), lens_packages(name), lens_options(lens_name), prescriptions!order_items_prescription_id_fkey(*))', { count: 'exact' });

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

// ── GET /orders/:id ───────────────────────────────────────────────────
export async function getOrderById(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const user = req.user!;

    let query = supabaseAdmin
      .from('orders')
      .select(`
        *,
        addresses (*),
        payment_transactions (*),
        users (full_name, email, phone),
        order_items (
          id, quantity, unit_price, total_price, variant_id, custom_name, prescription, prescription_id, prescription_status, lens_customization,
          product_variants (
            id, sku, color, selling_price, mrp,
            products (id, product_name, model_number, brand_id, category_id, categories(category_name)),
            product_images (image_url, is_primary)
          ),
          lens_options (id, lens_name),
          lens_packages (id, name, price),
          prescriptions (*)
        )
      `);

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    if (isUuid) {
      query = query.or(`id.eq.${id},razorpay_order_id.eq.${id}`);
    } else {
      query = query.or(`order_number.eq.${id},razorpay_order_id.eq.${id}`);
    }

    if (user.role === 'Customer') {
      query = query.eq('user_id', user.id);
    } else if (user.role === 'Branch Manager') {
      if (!user.branchId) throw new ApiError(403, 'FORBIDDEN', 'Manager is not assigned to a branch.');
      query = query.eq('branch_id', user.branchId);
    }

    const { data: order, error } = await query.maybeSingle();
    if (error) {
      console.error('[getOrderById] query error:', error);
      throw error;
    }
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const shippingAddress = Array.isArray(order.addresses) ? order.addresses[0] : (order.addresses || null);
    const customer = Array.isArray(order.users) ? order.users[0] : (order.users || null);

    const grandTotal = Number(order.grand_total || order.total_amount || 0);
    let calculatedSubtotal = 0;
    let calculatedTax = 0;
    if (order.order_items && order.order_items.length > 0) {
      order.order_items.forEach((it: any) => {
        const itemTot = Number(it.total_price || (Number(it.unit_price || 0) * (it.quantity || 1)));
        const catName = it.product_variants?.products?.categories?.category_name || it.lens_customization?.category || '';
        const itemRate = (Number(it.lens_customization?.gst_rate) === 18 || catName.toLowerCase() === 'sunglasses') ? 1.18 : 1.05;
        const lineBase = itemTot / itemRate;
        calculatedSubtotal += lineBase;
        calculatedTax += (itemTot - lineBase);
      });
      calculatedSubtotal = Number(calculatedSubtotal.toFixed(2));
      calculatedTax = Number(calculatedTax.toFixed(2));
    } else {
      calculatedSubtotal = Number((grandTotal / 1.05).toFixed(2));
      calculatedTax = Number((grandTotal - calculatedSubtotal).toFixed(2));
    }
    const taxAmount = order.gst ? Number(order.gst) : calculatedTax;
    const cgst = Number((taxAmount / 2).toFixed(2));
    const sgst = Number((taxAmount / 2).toFixed(2));

    const formattedOrder = {
      ...order,
      subtotal: order.subtotal ? Number(order.subtotal) : calculatedSubtotal,
      tax_amount: order.gst ? Number(order.gst) : taxAmount,
      cgst,
      sgst,
      total_amount: grandTotal,
      customer,
      customer_email: customer?.email || order.customer_email || null,
      shipping_address: shippingAddress,
      order_items: (order.order_items || []).map((it: any) => {
        const variant = Array.isArray(it.product_variants) ? it.product_variants[0] : it.product_variants;
        const product = variant?.products ? (Array.isArray(variant.products) ? variant.products[0] : variant.products) : null;
        const images = variant?.product_images || [];
        const primaryImg = images.find((img: any) => img.is_primary)?.image_url || images[0]?.image_url || '';
        const lensOpt = Array.isArray(it.lens_options) ? it.lens_options[0] : it.lens_options;
        const lensPkg = Array.isArray(it.lens_packages) ? it.lens_packages[0] : it.lens_packages;

        return {
          ...it,
          product_name: it.custom_name || product?.product_name || product?.name || 'Eyewear',
          color: variant?.color || 'Standard',
          sku: variant?.sku || 'N/A',
          image_url: primaryImg,
          price: Number(it.unit_price || it.total_price || 0),
          lens_customization: it.lens_customization || ((lensOpt || lensPkg) ? {
            lens_name: lensOpt?.lens_name || '',
            power_type: lensOpt?.lens_name || '',
            package_name: lensPkg?.name || '',
            addon_name: '',
          } : null),
        };
      }),
    };

    return res.json({
      success: true,
      message: 'Order retrieved.',
      data: formattedOrder,
    });
  } catch (err) {
    next(err);
  }
}

export { createRazorpayOrder, createCodOrder, verifyPayment } from './checkout.controller';
export { sendOrderConfirmationEmails } from '../services/resend.service';

// ── GET /orders/:id/invoice ──────────────────────────────────────────
export async function downloadInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const rawId = String(req.params.id || req.params.orderId || '').trim();
    if (!rawId) {
      return res.status(400).json({ success: false, message: 'Order ID is required.' });
    }
    const user = req.user!;

    // 1. Detect if the parameter is a standard UUID
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId);

    // 2. Fetch the target order using the appropriate column to prevent Postgres 22P02 syntax errors
    let orderQuery = supabaseAdmin
      .from('orders')
      .select('*, addresses(*), users(*), payment_transactions(*), order_items(*, product_variants(*, products(*, categories(category_name))), lens_packages(name), lens_options(lens_name), prescriptions!order_items_prescription_id_fkey(*))');

    if (isUuid) {
      orderQuery = orderQuery.or(`id.eq.${rawId},razorpay_order_id.eq.${rawId}`);
    } else {
      orderQuery = orderQuery.or(`order_number.eq.${rawId},razorpay_order_id.eq.${rawId}`);
    }

    if (user.role === 'Customer') {
      orderQuery = orderQuery.eq('user_id', user.id);
    } else if (user.role === 'Branch Manager') {
      if (!user.branchId) throw new ApiError(403, 'FORBIDDEN', 'Manager is not assigned to a branch.');
      orderQuery = orderQuery.eq('branch_id', user.branchId);
    }

    const { data: order, error: orderError } = await orderQuery.maybeSingle();

    if (orderError) {
      console.error('SUPABASE INVOICE ORDER QUERY ERROR:', orderError);
      return res.status(500).json({ success: false, message: 'Failed to query order for invoice.' });
    }

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found for invoice generation.' });
    }

    if (user.role === 'Customer' && order.user_id !== user.id) throw new ApiError(403, 'FORBIDDEN', 'Access denied.');
    if (user.role === 'Branch Manager' && order.branch_id !== user.branchId) throw new ApiError(403, 'FORBIDDEN', 'Access denied.');

    // 3. Query the invoice table using the guaranteed UUID (order.id)
    const { data: invoice, error: invoiceError } = await supabaseAdmin
      .from('invoices')
      .select('*')
      .eq('order_id', order.id)
      .maybeSingle();

    if (invoiceError) {
      console.error('SUPABASE INVOICE QUERY ERROR:', invoiceError);
    }

    if (invoice) {
      order.invoices = invoice;
    }

    const htmlContent = renderTaxInvoiceHtml(order);

    if (req.query.format === 'html') {
      res.setHeader('Content-Type', 'text/html');
      return res.send(htmlContent);
    }

    const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
    const page = await browser.newPage();
    await page.setContent(htmlContent, { waitUntil: 'load' });
    const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true });
    await browser.close();

    const invoiceFileName = `Invoice-${order.order_number || order.id || rawId}.pdf`;
    try {
      const invoiceUrl = await StorageService.uploadBuffer(
        'invoices',
        invoiceFileName,
        Buffer.from(pdfBuffer),
        'application/pdf'
      );
      await supabaseAdmin
        .from('invoices')
        .update({ invoice_pdf_url: invoiceUrl })
        .eq('order_id', order.id);
    } catch (saveErr) {
      console.warn('[OrdersController] Could not save invoice PDF to Cloudflare R2:', saveErr);
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoiceFileName}"`);
    res.send(Buffer.from(pdfBuffer));
  } catch (err) {
    next(err);
  }
}

// ── POST /orders/:id/cancel ───────────────────────────────────────────
export async function cancelOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const user = req.user!;

    // 1. Fetch order
    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .select('*, users(full_name, email, phone), addresses(*)')
      .eq('id', id)
      .single();

    if (orderError || !order) {
      throw new ApiError(404, 'NOT_FOUND', 'Order not found.');
    }

    // Verify user ownership (or admin staff role)
    const isStaff = ['Owner', 'Branch Manager', 'Admin'].includes(user.role);
    if (!isStaff && order.user_id !== user.id) {
      throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to cancel this order.');
    }

    // 24-Hour Guard (customers must be within 24h, staff can cancel on customer's behalf)
    const orderAgeHours = (Date.now() - new Date(order.created_at).getTime()) / (1000 * 60 * 60);
    if (!isStaff && orderAgeHours > 24) {
      throw new ApiError(400, 'BAD_REQUEST', 'Orders can only be self-cancelled within 24 hours of placement. Please contact customer support.');
    }

    // Status Guard
    if (['Shipped', 'Delivered', 'Cancelled'].includes(order.order_status)) {
      throw new ApiError(400, 'BAD_REQUEST', `Order cannot be cancelled because it is already ${order.order_status}.`);
    }

    // 2. Shiprocket Sync
    if (order.shipment_id) {
      try {
        await ShiprocketService.cancelOrder(order.shipment_id);
        console.log('[Shiprocket] Order cancelled in Shiprocket for shipment ID:', order.shipment_id);
      } catch (srErr) {
        console.error('[Shiprocket Cancellation Error]:', srErr);
      }
    }

    // 3. Payment & Razorpay Refund
    let newPaymentStatus = 'cancelled';
    let refundId: string | null = null;
    const isPaid = (order.payment_status === 'paid' || order.payment_status === 'Success' || order.payment_status === 'Paid') && !!order.razorpay_payment_id;
    const amountToRefund = Number(order.total_amount || order.grand_total || 0);

    if (isPaid && order.razorpay_payment_id) {
      try {
        const refund = await processRazorpayRefund(order.razorpay_payment_id, amountToRefund);
        refundId = (refund as any)?.id || null;
        newPaymentStatus = 'refunded';

        await supabaseAdmin.from('orders').update({
          order_status: 'cancelled',
          payment_status: 'refunded',
          refund_id: refundId,
          cancelled_at: new Date().toISOString(),
        }).eq('id', order.id);

        // Record in payment_transactions
        await supabaseAdmin
          .from('payment_transactions')
          .insert({
            order_id: order.id,
            payment_method: 'Razorpay Refund',
            amount: amountToRefund,
            payment_status: 'Refunded',
            transaction_id: refundId,
          });
      } catch (err: any) {
        console.error('[Refund Error]:', err.message);
        throw new Error('Failed to process Razorpay refund: ' + err.message);
      }
    } else {
      await supabaseAdmin.from('orders').update({
        order_status: 'cancelled',
        payment_status: newPaymentStatus,
        cancelled_at: new Date().toISOString(),
      }).eq('id', order.id);
    }

    // 4. Inventory Restocking
    const { data: orderItems } = await supabaseAdmin
      .from('order_items')
      .select('*')
      .eq('order_id', order.id);

    if (orderItems && orderItems.length > 0) {
      for (const item of orderItems) {
        if (!item.variant_id) continue;

        const { data: invRow } = await supabaseAdmin
          .from('branch_inventory')
          .select('id, available_quantity')
          .eq('branch_id', order.branch_id)
          .eq('variant_id', item.variant_id)
          .maybeSingle();

        if (invRow) {
          // Attempt RETURN_RESTOCK first
          const { error: invTxnErr } = await supabaseAdmin
            .from('inventory_transactions')
            .insert({
              branch_inventory_id: invRow.id,
              performed_by: user.id,
              transaction_type: 'RETURN_RESTOCK',
              quantity: item.quantity,
              reference_id: order.id,
              remarks: 'Auto restock: Order cancelled within 24h window',
            });

          if (invTxnErr) {
            // Fallback to ADJUSTMENT_INCREASE (handled automatically by apply_inventory_transaction trigger)
            const { error: adjErr } = await supabaseAdmin
              .from('inventory_transactions')
              .insert({
                branch_inventory_id: invRow.id,
                performed_by: user.id,
                transaction_type: 'ADJUSTMENT_INCREASE',
                quantity: item.quantity,
                reference_id: order.id,
                remarks: 'Auto restock: Order cancelled within 24h window (RETURN_RESTOCK)',
              });

            if (adjErr) {
              console.error('[Inventory Restock Error]:', adjErr);
              // Fallback manual increment if trigger couldn't run
              await supabaseAdmin
                .from('branch_inventory')
                .update({ available_quantity: (invRow.available_quantity || 0) + item.quantity })
                .eq('id', invRow.id);
            }
          }
        }
      }
    }

    // 6. Automated Multi-Channel Alerts
    const customerName = order.users?.full_name || (Array.isArray(order.addresses) ? order.addresses[0]?.full_name : order.addresses?.full_name) || 'Valued Customer';
    const customerPhone = order.users?.phone || (Array.isArray(order.addresses) ? order.addresses[0]?.phone : order.addresses?.phone) || '';
    const customerEmail = order.users?.email || '';
    const isPrepaid = newPaymentStatus === 'refunded' || newPaymentStatus === 'Refunded' || order.payment_status === 'Success' || order.payment_status === 'paid';

    // A. Customer WhatsApp Alert
    if (customerPhone) {
      const customerMsg = NotificationService.generateCancellationWhatsApp({
        orderNumber: order.order_number,
        total: order.grand_total || order.total_amount || 0,
      });
      try {
        await NotificationService.sendTextMessage(customerPhone, customerMsg);
      } catch (custWaErr) {
        console.error('[Customer WhatsApp Cancellation Error]:', custWaErr);
      }
    }

    // B. Centralized Email Alerts (Customer + Store Owner)
    try {
      await NotificationService.sendOrderCancellationEmail(customerEmail, {
        customerName,
        orderNumber: order.order_number,
        grandTotal: order.grand_total || order.total_amount || 0,
        isPrepaid,
      });
    } catch (emailErr) {
      console.error('[Order Cancellation Email Error]:', emailErr);
    }

    // C. Store Owner WhatsApp Alerts
    const ownerMsg = 
`⚠️ *ORDER CANCELLED BY CUSTOMER* ⚠️
• Order #: ${order.order_number}
• Customer: ${customerName} (${customerPhone || 'N/A'})
• Amount: ₹${order.grand_total || order.total_amount || 0}
• Stock: Automatically restored to inventory
• Shiprocket: Cancelled in courier dashboard`;

    const ownerNumbers = [
      process.env.OWNER_WHATSAPP_NUMBER_1,
      process.env.OWNER_WHATSAPP_NUMBER_2,
    ].filter(Boolean) as string[];

    for (const num of ownerNumbers) {
      try {
        await NotificationService.sendTextMessage(num, ownerMsg);
      } catch (ownerWaErr) {
        console.error(`[Owner WhatsApp Cancellation Error for ${num}]:`, ownerWaErr);
      }
    }

    res.json({
      success: true,
      message: 'Order has been cancelled successfully.',
      data: {
        orderId: order.id,
        orderStatus: 'Cancelled',
        paymentStatus: newPaymentStatus,
        refundId,
      },
    });
  } catch (err) {
    next(err);
  }
}


