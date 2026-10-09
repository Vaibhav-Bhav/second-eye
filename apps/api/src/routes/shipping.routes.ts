import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import {
  createShipment,
  getOrderTracking,
  handleShippingWebhook,
  checkServiceability,
} from '../controllers/shipping.controller';

const router = Router();

// Pincode serviceability & delivery estimation check
router.get('/serviceability', checkServiceability);

// Shiprocket webhook callback (unauthenticated server-to-server endpoint)
router.post('/webhook', handleShippingWebhook);

// Live / milestone order shipment tracking (available to authenticated users)
router.get('/track/:orderId', requireAuth, getOrderTracking);

// Create shipment endpoint (Admin / Manager only)
router.post(
  '/create',
  requireAuth,
  requireRole('Owner', 'Branch Manager'),
  createShipment
);

// Retain /mock/create for backwards compatibility
router.post(
  '/mock/create',
  requireAuth,
  requireRole('Owner', 'Branch Manager'),
  createShipment
);

export default router;
