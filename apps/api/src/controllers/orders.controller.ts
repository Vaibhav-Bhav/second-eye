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
      .select('*, addresses(*), users(full_name, email, phone), order_items(*, product_variants(*, products(*)), lens_packages(name), lens_options(lens_name), prescriptions!order_items_prescription_id_fkey(*))', { count: 'exact' });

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
          id, quantity, unit_price, total_price, variant_id, custom_name, prescription, prescription_id, prescription_status,
          product_variants (
            id, sku, color, selling_price, mrp,
            products (id, product_name, model_number, brand_id, category_id),
            product_images (image_url, is_primary)
          ),
          lens_options (id, lens_name),
          lens_packages (id, name, price),
          prescriptions (*)
        )
      `)
      .eq('id', id);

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

    res.json({
      success: true,
      message: 'Order retrieved.',
      data: order,
    });
  } catch (err) {
    next(err);
  }
}

export { createRazorpayOrder, createCodOrder, verifyPayment } from './checkout.controller';

// ── GET /orders/:id/invoice ──────────────────────────────────────────
export async function downloadInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const user = req.user!;

    let query = supabaseAdmin
      .from('orders')
      .select('*, addresses(*), users(*), payment_transactions(*), order_items(*, product_variants(*, products(*)), lens_packages(name), lens_options(lens_name), prescriptions!order_items_prescription_id_fkey(*))')
      .eq('id', id);

    if (user.role === 'Customer') {
      query = query.eq('user_id', user.id);
    }

    const { data: order, error: dbError } = await query.single();

    if (dbError) {
      console.error("SUPABASE INVOICE QUERY ERROR:", dbError);
    }

    if (dbError || !order) {
      throw new ApiError(404, 'NOT_FOUND', 'Order not found.');
    }

    if (user.role === 'Customer' && order.user_id !== user.id) throw new ApiError(403, 'FORBIDDEN', 'Access denied.');
    if (user.role === 'Branch Manager' && order.branch_id !== user.branchId) throw new ApiError(403, 'FORBIDDEN', 'Access denied.');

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

    const invoiceFileName = `Invoice-${order.order_number || id}.pdf`;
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
    let newPaymentStatus = 'Cancelled';
    let refundId: string | null = null;

    if (order.payment_status === 'Success' && order.razorpay_payment_id) {
      try {
        const refund = await razorpay.payments.refund(order.razorpay_payment_id, {
          amount: Math.round(Number(order.grand_total) * 100), // in paise
          notes: {
            reason: isStaff ? 'Staff cancelled order' : 'Customer cancelled order within 24 hours',
            order_number: order.order_number,
          },
        });
        refundId = (refund as any)?.id || null;
      } catch (refundErr) {
        console.error('[Razorpay Refund Error]:', refundErr);
      }

      // Record in payment_transactions
      const paymentTxnPayload = {
        order_id: order.id,
        payment_method: 'Razorpay Refund',
        amount: order.grand_total,
        payment_status: 'Refunded',
        transaction_id: refundId,
      };

      const { error: txnErr } = await supabaseAdmin
        .from('payment_transactions')
        .insert(paymentTxnPayload);

      if (txnErr && txnErr.code === '23514') {
        // Fallback if check constraint doesn't accept 'Refunded'
        await supabaseAdmin
          .from('payment_transactions')
          .insert({
            ...paymentTxnPayload,
            payment_status: 'Success',
          });
      }

      newPaymentStatus = 'Refunded';
    } else {
      // If COD or other unpaid
      newPaymentStatus = 'Cancelled';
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

    // 5. Update Order Record
    let { error: updateError } = await supabaseAdmin
      .from('orders')
      .update({
        order_status: 'Cancelled',
        payment_status: newPaymentStatus,
      })
      .eq('id', order.id);

    if (updateError && updateError.code === '23514') {
      // If payment_status constraint rejects 'Refunded' or 'Cancelled', fallback to updating only order_status
      const { error: fallbackErr } = await supabaseAdmin
        .from('orders')
        .update({
          order_status: 'Cancelled',
        })
        .eq('id', order.id);
      if (fallbackErr) throw new ApiError(500, 'UPDATE_ERROR', fallbackErr.message);
    } else if (updateError) {
      throw new ApiError(500, 'UPDATE_ERROR', updateError.message);
    }

    // 6. Automated Multi-Channel Alerts
    const customerName = order.users?.full_name || (Array.isArray(order.addresses) ? order.addresses[0]?.full_name : order.addresses?.full_name) || 'Valued Customer';
    const customerPhone = order.users?.phone || (Array.isArray(order.addresses) ? order.addresses[0]?.phone : order.addresses?.phone) || '';
    const customerEmail = order.users?.email || '';
    const isPrepaid = newPaymentStatus === 'Refunded' || order.payment_status === 'Success';

    // A. Customer WhatsApp Alert
    if (customerPhone) {
      const customerMsg = `Hello ${customerName}, your SecondEye order #${order.order_number} has been cancelled successfully. ${isPrepaid ? 'A full refund of ₹' + order.grand_total + ' has been initiated and will reflect in 5-7 working days.' : 'No charges will be collected.'}`;
      try {
        await NotificationService.sendTextMessage(customerPhone, customerMsg);
      } catch (custWaErr) {
        console.error('[Customer WhatsApp Cancellation Error]:', custWaErr);
      }
    }

    // B. Customer Email Alert
    if (customerEmail) {
      try {
        if (!process.env.RESEND_API_KEY || process.env.RESEND_API_KEY.includes('mock')) {
          console.log(`[Email Preview] Customer cancellation email for order #${order.order_number} would be sent to ${customerEmail}`);
        } else {
          await resend.emails.send({
            from: 'SecondEye Optical <orders@secondeye.co>',
            to: customerEmail,
            subject: `Order #${order.order_number} Cancelled - SecondEye Optical`,
            html: `
              <div style="font-family: Arial, sans-serif; color: #1a1a1a; max-width: 600px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #3B0B24;">Order #${order.order_number} Cancelled</h2>
                <p>Hello ${customerName},</p>
                <p>Your order #${order.order_number} placed on SecondEye Optical has been cancelled successfully.</p>
                <p><strong>Total Amount:</strong> ₹${order.grand_total}</p>
                <p>${isPrepaid ? 'A full refund has been initiated and will reflect in your account within 5–7 working days.' : 'As this was a Cash on Delivery order, no amount was charged.'}</p>
                <p>If you have any questions, feel free to reply to this email or reach us on WhatsApp at +91 91722 94410.</p>
                <p>Warm regards,<br><strong>SecondEye Optical Team</strong></p>
              </div>
            `,
          });
        }
      } catch (custEmailErr) {
        console.error('[Customer Email Cancellation Error]:', custEmailErr);
      }
    }

    // C. Store Owner WhatsApp Alerts
    const ownerMsg = 
`⚠️ *ORDER CANCELLED BY CUSTOMER* ⚠️
• Order #: ${order.order_number}
• Customer: ${customerName} (${customerPhone || 'N/A'})
• Amount: ₹${order.grand_total}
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

    // D. Store Owner Email Alert
    try {
      if (!process.env.RESEND_API_KEY || process.env.RESEND_API_KEY.includes('mock')) {
        console.log(`[Email Preview] Owner cancellation alert for order #${order.order_number} would be sent to secondeye.co@gmail.com`);
      } else {
        await resend.emails.send({
          from: 'SecondEye System <alerts@secondeye.co>',
          to: 'secondeye.co@gmail.com',
          subject: `⚠️ Order #${order.order_number} Cancelled by Customer`,
          html: `
            <div style="font-family: Arial, sans-serif; color: #1a1a1a; max-width: 600px; margin: 0 auto; padding: 20px;">
              <h2 style="color: #c53030;">⚠️ Order Cancelled by Customer</h2>
              <p><strong>Order #:</strong> ${order.order_number}</p>
              <p><strong>Customer:</strong> ${customerName} (${customerPhone || 'N/A'})</p>
              <p><strong>Total Amount:</strong> ₹${order.grand_total}</p>
              <p><strong>Payment Status:</strong> ${newPaymentStatus}</p>
              <p><strong>Inventory:</strong> Restocked back to fulfilling branch.</p>
              <p><strong>Shiprocket:</strong> ${order.shipment_id ? 'Cancelled in Shiprocket dashboard.' : 'No shipment created yet.'}</p>
            </div>
          `,
        });
      }
    } catch (ownerEmailErr) {
      console.error('[Owner Email Cancellation Error]:', ownerEmailErr);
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


