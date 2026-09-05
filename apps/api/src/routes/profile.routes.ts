import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { notImplemented } from '../controllers/_stub.controller';
import { getProfile } from '../controllers/auth.controller';

const router = Router();
router.use(requireAuth);

router.get('/', getProfile);          // 3.1 Get Profile
router.put('/', notImplemented);      // 3.2 Update Profile
router.put('/password', notImplemented); // 3.3 Change Password

export default router;
