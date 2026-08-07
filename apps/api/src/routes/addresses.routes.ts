import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { addressSchema } from '@secondeye/validation';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();
router.use(requireAuth, requireRole('Customer'));

router.get('/', notImplemented);
router.post('/', validateBody(addressSchema), notImplemented);
router.put('/:id', validateBody(addressSchema), notImplemented);
router.delete('/:id', notImplemented);
router.put('/:id/default', notImplemented);

export default router;
