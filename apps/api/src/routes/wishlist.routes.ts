import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();
router.use(requireAuth, requireRole('Customer'));

router.get('/', notImplemented);       // 5.1
router.post('/', notImplemented);      // 5.2
router.delete('/:id', notImplemented); // 5.3

export default router;
