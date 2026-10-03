import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { createMockShipment } from '../controllers/shipping.controller';

const router = Router();

// Mock shipment creation (typically an admin action)
router.post(
  '/mock/create',
  requireAuth,
  requireRole('Owner', 'Branch Manager'),
  createMockShipment
);

export default router;
