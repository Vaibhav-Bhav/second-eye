import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase';
import { env } from '../config/env';

/**
 * Verifies Razorpay webhook signature against all candidate secrets and payload representations.
 * Handles:
 * 1. RAZORPAY_WEBHOOK_SECRET and RAZORPAY_KEY_SECRET across process.env and env config
 * 2. Unquoted and trimmed variants of secrets
 * 3. Raw Buffer, UTF-8 string, trimmed string, and JSON-stringified payloads
 * 4. Timing-safe comparison and case-insensitive hex comparison
 */
function verifyWebhookSignature(req: Request, signature: string): { valid: boolean; matchedSource?: string } {
  if (!signature) {
    return { valid: false };
  }

  const cleanSignature = signature.trim().toLowerCase();

  // 1. Collect all candidate secrets
  const candidates: { source: string; secret: string }[] = [];

  const addCandidate = (source: string, val: string | undefined | null) => {
    if (!val || typeof val !== 'string') return;
    const trimmed = val.trim();
    if (!trimmed) return;
    candidates.push({ source, secret: trimmed });

    // Strip surrounding single or double quotes if present in environment variables
    const unquoted = trimmed.replace(/^['"]|['"]$/g, '');
    if (unquoted && unquoted !== trimmed) {
      candidates.push({ source: `${source} (unquoted)`, secret: unquoted });
    }
  };

  addCandidate('process.env.RAZORPAY_WEBHOOK_SECRET', process.env.RAZORPAY_WEBHOOK_SECRET);
  addCandidate('env.RAZORPAY_WEBHOOK_SECRET', (env as any).RAZORPAY_WEBHOOK_SECRET);
  addCandidate('process.env.RAZORPAY_KEY_SECRET', process.env.RAZORPAY_KEY_SECRET);
  addCandidate('env.RAZORPAY_KEY_SECRET', env.RAZORPAY_KEY_SECRET);

  if (candidates.length === 0) {
    console.error('[Razorpay Webhook] Neither RAZORPAY_WEBHOOK_SECRET nor RAZORPAY_KEY_SECRET is configured.');
    return { valid: false };
  }

  // Deduplicate candidate secrets
  const seenSecrets = new Set<string>();
  const uniqueCandidates: { source: string; secret: string }[] = [];
  for (const item of candidates) {
    if (!seenSecrets.has(item.secret)) {
      seenSecrets.add(item.secret);
      uniqueCandidates.push(item);
    }
  }

  // 2. Collect candidate payloads
  const payloadCandidates: (Buffer | string)[] = [];
  const rawBuf = (req as any).rawBody;

  if (Buffer.isBuffer(rawBuf)) {
    payloadCandidates.push(rawBuf);
    const utf8 = rawBuf.toString('utf8');
    payloadCandidates.push(utf8);
    const trimmedUtf8 = utf8.trim();
    if (trimmedUtf8 !== utf8) {
      payloadCandidates.push(trimmedUtf8);
    }
  } else if (typeof rawBuf === 'string') {
    payloadCandidates.push(rawBuf);
    if (rawBuf.trim() !== rawBuf) {
      payloadCandidates.push(rawBuf.trim());
    }
  }

  if (req.body) {
    if (typeof req.body === 'string') {
      payloadCandidates.push(req.body);
    } else {
      try {
        payloadCandidates.push(JSON.stringify(req.body));
      } catch {
        // ignore
      }
    }
  }

  // 3. Test HMAC-SHA256 for each secret and payload candidate
  for (const { source, secret } of uniqueCandidates) {
    for (const payload of payloadCandidates) {
      try {
        const computed = crypto
          .createHmac('sha256', secret)
          .update(payload)
          .digest('hex')
          .toLowerCase();

        if (computed === cleanSignature) {
          return { valid: true, matchedSource: source };
        }

        if (computed.length === cleanSignature.length) {
          const compBuf = Buffer.from(computed);
          const sigBuf = Buffer.from(cleanSignature);
          if (crypto.timingSafeEqual(compBuf, sigBuf)) {
            return { valid: true, matchedSource: source };
          }
        }
      } catch {
        // continue trying next combination
      }
    }
  }

  // 4. Log detailed diagnostic information on mismatch
  const rawDesc = Buffer.isBuffer(rawBuf)
    ? `Buffer (${rawBuf.length} bytes)`
    : typeof rawBuf === 'string'
      ? `string (${rawBuf.length} chars)`
      : typeof rawBuf;

  console.error(
    '[Razorpay Webhook] Signature verification mismatch!\n' +
    `  Signature header received: ${signature.slice(0, 8)}... (length: ${signature.length})\n` +
    `  Raw body available: ${rawDesc}\n` +
    `  Secrets evaluated: ${uniqueCandidates.map((c) => `${c.source} [len: ${c.secret.length}]`).join(', ')}\n` +
    '  Please check Railway environment variables: ensure RAZORPAY_WEBHOOK_SECRET matches the Secret entered in Razorpay Dashboard > Settings > Webhooks.'
  );

  return { valid: false };
}

/**
 * POST /api/v1/webhooks/razorpay
 * Handles server-to-server webhook callbacks from Razorpay.
 */
export async function handleRazorpayWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const signature = ((req.headers['x-razorpay-signature'] as string) || '').trim();

    if (!signature) {
      console.warn('[Razorpay Webhook] Missing x-razorpay-signature header');
      return res.status(400).json({ success: false, message: 'Missing webhook signature' });
    }

    const { valid, matchedSource } = verifyWebhookSignature(req, signature);

    if (!valid) {
      return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
    }

    const { event, payload } = req.body;
    console.log(`[Razorpay Webhook] Verified event received: ${event} (validated via ${matchedSource})`);

    // Process event types
    if (event === 'payment.captured' || event === 'order.paid') {
      const payment = payload?.payment?.entity;
      const rzpOrderId = payment?.order_id || payload?.order?.entity?.id;
      const rzpPaymentId = payment?.id;

      if (rzpOrderId || rzpPaymentId) {
        // Find existing order in Supabase by razorpay_order_id first, then razorpay_payment_id
        let order: any = null;

        if (rzpOrderId) {
          const { data, error: orderErr } = await supabaseAdmin
            .from('orders')
            .select('id, order_number, payment_status, total_amount, razorpay_payment_id')
            .eq('razorpay_order_id', rzpOrderId)
            .maybeSingle();

          if (orderErr) {
            console.error('[Razorpay Webhook] Error querying order by razorpay_order_id:', orderErr);
          } else {
            order = data;
          }
        }

        if (!order && rzpPaymentId) {
          const { data, error: payErr } = await supabaseAdmin
            .from('orders')
            .select('id, order_number, payment_status, total_amount, razorpay_payment_id')
            .eq('razorpay_payment_id', rzpPaymentId)
            .maybeSingle();

          if (payErr) {
            console.error('[Razorpay Webhook] Error querying order by razorpay_payment_id:', payErr);
          } else {
            order = data;
          }
        }

        if (order) {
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
