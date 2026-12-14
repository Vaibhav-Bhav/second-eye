import { Router } from 'express';
import { handleRazorpayWebhook } from '../controllers/razorpay-webhook.controller';
import { verifyWhatsAppWebhook, handleWhatsAppWebhook } from '../controllers/webhook.controller';

const router = Router();

// Razorpay hits this directly — no user JWT, verify via webhook signature (X-Razorpay-Signature header)
router.post('/razorpay', handleRazorpayWebhook);

// Meta WhatsApp Cloud API webhooks — unauthenticated handshake & event receiver
router.get('/whatsapp', verifyWhatsAppWebhook);
router.post('/whatsapp', handleWhatsAppWebhook);

export default router;
