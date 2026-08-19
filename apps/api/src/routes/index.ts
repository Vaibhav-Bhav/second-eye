import { Router } from 'express';

import authRoutes from './auth.routes';
import profileRoutes from './profile.routes';
import productRoutes from './products.routes';
import categoryRoutes from './categories.routes';
import brandRoutes from './brands.routes';
import wishlistRoutes from './wishlist.routes';
import cartRoutes from './cart.routes';
import addressRoutes from './addresses.routes';
import orderRoutes from './orders.routes';
import paymentRoutes from './payments.routes';
import billingRoutes from './billing.routes';
import inventoryRoutes from './inventory.routes';
import offerRoutes from './offers.routes';
import faceAiRoutes from './faceAi.routes';
import reportRoutes from './reports.routes';
import reviewRoutes from './reviews.routes';
import adminRoutes from './admin.routes';
import settingsRoutes from './settings.routes';
import uploadRoutes from './uploads.routes';
import eyeTestRoutes from './eyeTest.routes';
import webhookRoutes from './webhooks.routes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/profile', profileRoutes);
router.use('/products', productRoutes);
router.use('/categories', categoryRoutes);
router.use('/brands', brandRoutes);
router.use('/wishlist', wishlistRoutes);
router.use('/cart', cartRoutes);
router.use('/addresses', addressRoutes);
router.use('/orders', orderRoutes);
router.use('/payments', paymentRoutes);
router.use('/billing', billingRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/offers', offerRoutes);
router.use('/face-ai', faceAiRoutes);
router.use('/reports', reportRoutes);
router.use('/reviews', reviewRoutes);
router.use('/admin', adminRoutes);
router.use('/settings', settingsRoutes);
router.use('/uploads', uploadRoutes);
router.use('/eye-test-request', eyeTestRoutes);
router.use('/webhooks', webhookRoutes);

export default router;
