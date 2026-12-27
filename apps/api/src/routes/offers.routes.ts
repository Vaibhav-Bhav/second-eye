import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { offerSchema } from '@secondeye/validation';
import {
  listOffers,
  validatePromoCode,
  createOffer,
  updateOffer,
  deleteOffer,
  assignProducts,
} from '../controllers/offers.controller';

const router = Router();

router.get('/', listOffers);
router.post('/validate', validatePromoCode);
router.post('/', requireAuth, requireRole('Owner'), validateBody(offerSchema), createOffer);
router.put('/:id', requireAuth, requireRole('Owner'), updateOffer);
router.delete('/:id', requireAuth, requireRole('Owner'), deleteOffer);
router.post('/:id/products', requireAuth, requireRole('Owner'), assignProducts);

export default router;
