import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { checkoutSchema } from '@secondeye/validation';
import { checkoutLimiter } from '../middleware/rateLimit.middleware';
import { notImplemented } from '../controllers/_stub.controller';
import { listOrders, getOrderById, downloadInvoice, cancelOrder } from '../controllers/orders.controller';
import { updateOrderStatus } from '../controllers/admin.controller';
import { createRazorpayOrder, verifyPayment, createCodOrder } from '../controllers/checkout.controller';
import { handleRazorpayWebhook } from '../controllers/razorpay-webhook.controller';

const router = Router();

// Unauthenticated server-to-server webhook endpoint
router.post('/razorpay/webhook', handleRazorpayWebhook);

router.use(requireAuth);

router.post('/checkout', requireRole('Customer'), checkoutLimiter, validateBody(checkoutSchema), notImplemented); // 8.1
router.post('/razorpay/order', createRazorpayOrder);
router.post('/razorpay/verify', verifyPayment);
router.post('/cod/order', createCodOrder);
router.get('/', listOrders);
router.get('/:id', getOrderById);                 // 8.3
router.patch('/:id/status', requireRole('Owner', 'Branch Manager'), updateOrderStatus);
router.post('/:id/cancel', requireAuth, cancelOrder); // 8.4
router.get('/:id/invoice', requireAuth, downloadInvoice);

export default router;
