import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';

/**
 * POST /api/v1/webhooks/mock
 * Simulates a courier webhook status update for testing UI and DB flow.
 */
export async function simulateStatusUpdate(req: Request, res: Response, next: NextFunction) {
  try {
    const { order_id, new_status } = req.body;

    if (!order_id || !new_status) {
      return res.status(400).json({ success: false, message: 'Missing order_id or new_status in payload' });
    }

    // Update Supabase order status directly
    const { error } = await supabaseAdmin
      .from('orders')
      .update({ order_status: new_status })
      .eq('id', order_id);

    if (error) {
      console.error(`Failed to update order ${order_id}:`, error);
      return res.status(500).json({ success: false, message: 'Database update failed' });
    }

    console.log(`Successfully updated order ${order_id} to status: ${new_status}`);
    
    res.status(200).json({ 
      success: true, 
      message: 'Mock webhook processed',
      data: {
        order_id,
        order_status: new_status
      }
    });
  } catch (error) {
    // Always respond 200 OK on POST so Meta retries don't stall on errors
    console.error('Mock Webhook Error:', error);
    res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
}

/**
 * GET /api/v1/webhooks/whatsapp (and /webhooks/whatsapp)
 * Handles Meta WhatsApp Cloud API webhook subscription verification handshake.
 */
export function verifyWhatsAppWebhook(req: Request, res: Response) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN;

  if (mode === 'subscribe' && expectedToken && token === expectedToken) {
    console.log('[WhatsApp Webhook] Verification handshake succeeded.');
    return res.status(200).send(String(challenge ?? ''));
  }

  console.warn('[WhatsApp Webhook] Verification handshake rejected.', {
    mode,
    hasExpectedToken: Boolean(expectedToken),
    tokenMatched: Boolean(expectedToken && token === expectedToken),
  });
  return res.sendStatus(403);
}

/**
 * POST /api/v1/webhooks/whatsapp (and /webhooks/whatsapp)
 * Receives Meta WhatsApp Cloud API delivery statuses and inbound messages.
 */
export async function handleWhatsAppWebhook(req: Request, res: Response) {
  try {
    const body = req.body || {};
    const entries = Array.isArray(body.entry) ? body.entry : [];

    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const value = change?.value || {};
        if (Array.isArray(value.statuses)) {
          for (const st of value.statuses) {
            if (st.status === 'failed' || st.errors) {
              console.error('[WhatsApp Delivery Failed]:', {
                id: st.id,
                recipient: st.recipient_id,
                status: st.status,
                errors: st.errors,
              });
            } else {
              console.log('[WhatsApp Status]:', {
                id: st.id,
                recipient: st.recipient_id,
                status: st.status,
              });
            }
          }
        }
        if (Array.isArray(value.messages)) {
          for (const msg of value.messages) {
            console.log('[WhatsApp Inbound Message]:', {
              from: msg.from,
              type: msg.type,
              id: msg.id,
            });
          }
        }
      }
    }

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('[WhatsApp Webhook Error]:', err);
    return res.status(200).json({ success: true });
  }
}
