import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { branchSchema } from '@secondeye/validation';
import {
  getCompanySettings,
  updateCompanySettings,
  listBranches,
  createBranch,
  updateBranch,
  updatePaymentSettings,
} from '../controllers/settings.controller';

const router = Router();
router.use(requireAuth, requireRole('Owner'));

router.get('/company', getCompanySettings);
router.put('/company', updateCompanySettings);
router.get('/branches', listBranches);
router.post('/branches', validateBody(branchSchema), createBranch);
router.put('/branches/:id', updateBranch);
router.put('/payment', updatePaymentSettings);

export default router;
