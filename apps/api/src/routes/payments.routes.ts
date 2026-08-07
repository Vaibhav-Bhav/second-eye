import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();
router.use(requireAuth, requireRole('Customer'));

router.post('/razorpay/order', notImplemented);  // 9.1 Create Razorpay Order
router.post('/razorpay/verify', notImplemented); // 9.2 Verify Payment
router.get('/history', notImplemented);          // 9.3

export default router;
