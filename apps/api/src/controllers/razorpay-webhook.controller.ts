import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase';
import { env } from '../config/env';

/**
 * POST /api/v1/webhooks/razorpay
 * Handles server-to-server webhook callbacks from Razorpay.
 */
export async function handleRazorpayWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const signature = (req.headers['x-razorpay-signature'] as string) || '';
    const webhookSecret =
      process.env.RAZORPAY_WEBHOOK_SECRET ||
      (env as any).RAZORPAY_WEBHOOK_SECRET ||
      process.env.RAZORPAY_KEY_SECRET ||
      env.RAZORPAY_KEY_SECRET;

    if (!signature) {
      console.warn('[Razorpay Webhook] Missing x-razorpay-signature header');
      return res.status(400).json({ success: false, message: 'Missing webhook signature' });
    }

    if (!webhookSecret) {
      console.error('[Razorpay Webhook] Neither RAZORPAY_WEBHOOK_SECRET nor RAZORPAY_KEY_SECRET is configured.');
      return res.status(500).json({ success: false, message: 'Webhook secret not configured on server' });
    }

    // Verify webhook signature using the raw body buffer if available, otherwise serialize body
    const rawBody = (req as any).rawBody ? (req as any).rawBody.toString('utf8') : JSON.stringify(req.body);
    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    if (expectedSignature !== signature) {
      console.error('[Razorpay Webhook] Signature verification failed. Check RAZORPAY_WEBHOOK_SECRET in Railway.');
      return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
    }

    const { event, payload } = req.body;
    console.log(`[Razorpay Webhook] Verified event received: ${event}`);

    // Process event types
    if (event === 'payment.captured' || event === 'order.paid') {
      const payment = payload?.payment?.entity;
      const rzpOrderId = payment?.order_id || payload?.order?.entity?.id;
      const rzpPaymentId = payment?.id;

      if (rzpOrderId) {
        // Find existing order in Supabase
        const { data: order, error: orderErr } = await supabaseAdmin
          .from('orders')
          .select('id, order_number, payment_status, total_amount, razorpay_payment_id')
          .eq('razorpay_order_id', rzpOrderId)
          .maybeSingle();

        if (orderErr) {
          console.error('[Razorpay Webhook] Error querying order:', orderErr);
        } else if (order) {
          if (order.payment_status !== 'Success') {
            await supabaseAdmin
              .from('orders')
              .update({
                payment_status: 'Success',
                order_status: 'Confirmed',
                razorpay_payment_id: rzpPaymentId || order.razorpay_payment_id,
              })
              .eq('id', order.id);

            // Log in payment_transactions if not already recorded
            const { data: existingTx } = await supabaseAdmin
              .from('payment_transactions')
              .select('id')
              .eq('order_id', order.id)
              .maybeSingle();

            if (!existingTx) {
              await supabaseAdmin
                .from('payment_transactions')
                .insert({
                  order_id: order.id,
                  payment_method: payment?.method || 'Razorpay',
                  transaction_id: rzpPaymentId || rzpOrderId,
                  amount: payment?.amount ? payment.amount / 100 : Number(order.total_amount),
                  payment_status: 'Success',
                  paid_at: new Date().toISOString(),
                });
            }
            console.log(`[Razorpay Webhook] Order #${order.order_number} marked as Success via webhook.`);
          }
        }
      }
    } else if (event === 'payment.failed') {
      const payment = payload?.payment?.entity;
      const rzpOrderId = payment?.order_id;

      if (rzpOrderId) {
        const { data: order } = await supabaseAdmin
          .from('orders')
          .select('id, payment_status')
          .eq('razorpay_order_id', rzpOrderId)
          .maybeSingle();

        if (order && order.payment_status === 'Pending') {
          await supabaseAdmin
            .from('orders')
            .update({ payment_status: 'Failed' })
            .eq('id', order.id);
          console.log(`[Razorpay Webhook] Order ${order.id} marked as Failed.`);
        }
      }
    } else if (event === 'refund.processed' || event === 'refund.created') {
      const refund = payload?.refund?.entity;
      const rzpPaymentId = refund?.payment_id;

      if (rzpPaymentId) {
        const { data: order } = await supabaseAdmin
          .from('orders')
          .select('id, payment_status, refund_id')
          .eq('razorpay_payment_id', rzpPaymentId)
          .maybeSingle();

        if (order) {
          await supabaseAdmin
            .from('orders')
            .update({
              payment_status: 'Refunded',
              refund_id: refund.id || order.refund_id,
            })
            .eq('id', order.id);
          console.log(`[Razorpay Webhook] Order ${order.id} marked as Refunded.`);
        }
      }
    }

    // Always respond 200 OK to Razorpay
    return res.status(200).json({ success: true, message: 'Webhook processed', event });
  } catch (err) {
    console.error('[Razorpay Webhook Handler Error]:', err);
    // Respond 200 so Razorpay does not disable the webhook
    return res.status(200).json({ success: false, error: 'Internal processing error' });
  }
}
