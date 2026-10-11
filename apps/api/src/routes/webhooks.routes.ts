import { Router } from 'express';
import { handleRazorpayWebhook } from '../controllers/razorpay-webhook.controller';

const router = Router();

// Razorpay hits this directly — no user JWT, verify via webhook signature (X-Razorpay-Signature header)
router.post('/razorpay', handleRazorpayWebhook);

export default router;
