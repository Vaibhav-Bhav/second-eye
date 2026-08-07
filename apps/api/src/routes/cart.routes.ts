import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { cartItemSchema } from '@secondeye/validation';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();
router.use(requireAuth, requireRole('Customer'));

router.get('/', notImplemented);                              // 6.1
router.post('/', validateBody(cartItemSchema), notImplemented); // 6.2
router.put('/:id', notImplemented);                             // 6.3
router.delete('/:id', notImplemented);                          // 6.4
router.delete('/', notImplemented);                             // 6.5 Clear cart

export default router;
