import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import {
  salesReport,
  inventoryReport,
  lowStockReport,
  branchPerformanceReport,
  customerReport,
} from '../controllers/reports.controller';

const router = Router();
router.use(requireAuth, requireRole('Branch Manager', 'Owner'));

router.get('/sales', salesReport);
router.get('/inventory', inventoryReport);
router.get('/low-stock', lowStockReport);
router.get('/branch-performance', requireRole('Owner'), branchPerformanceReport);
router.get('/customers', requireRole('Owner'), customerReport);

export default router;
