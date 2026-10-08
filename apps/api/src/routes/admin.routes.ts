import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { managerCreateSchema, managerUpdateSchema } from '@secondeye/validation';
import {
  getDashboard,
  getManagers,
  createManager,
  updateManager,
  disableManager,
  getReviews,
  approveReview,
  getAdminPrescriptions,
  updatePrescriptionStatus,
  updateOrderStatus,
} from '../controllers/admin.controller';

const router = Router();
router.use(requireAuth);

router.get('/dashboard', requireRole('Owner', 'Branch Manager'), getDashboard);
router.get('/managers', requireRole('Owner'), getManagers);
router.post('/managers', requireRole('Owner'), validateBody(managerCreateSchema), createManager);
router.put('/managers/:id', requireRole('Owner'), validateBody(managerUpdateSchema), updateManager);
router.put('/managers/:id/disable', requireRole('Owner'), disableManager);
router.get('/reviews', requireRole('Owner', 'Branch Manager'), getReviews);
router.patch('/reviews/:id/approve', requireRole('Owner'), approveReview);

// Lab & Prescriptions Verification
router.get('/prescriptions', requireRole('Owner', 'Branch Manager'), getAdminPrescriptions);
router.patch('/prescriptions/:orderId/verify', requireRole('Owner', 'Branch Manager'), updatePrescriptionStatus);

// Order Status & Dispatching
router.patch('/orders/:orderId/status', requireRole('Owner', 'Branch Manager'), updateOrderStatus);
router.patch('/orders/:id/status', requireRole('Owner', 'Branch Manager'), updateOrderStatus);

export default router;
