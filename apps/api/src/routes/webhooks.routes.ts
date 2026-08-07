import { Router } from 'express';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();

// Razorpay hits this directly — no user JWT, verify via webhook signature
// instead (X-Razorpay-Signature header) inside the controller once built.
router.post('/razorpay', notImplemented);

export default router;
