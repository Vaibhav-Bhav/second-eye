import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { createRazorpayOrder, verifyPayment, createCodOrder } from '../controllers/checkout.controller';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();
router.use(requireAuth, requireRole('Customer'));

router.post('/razorpay/order', createRazorpayOrder);
router.post('/razorpay/verify', verifyPayment);
router.post('/cod/order', createCodOrder);
router.get('/history', notImplemented);

export default router;
