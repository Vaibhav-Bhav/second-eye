import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { notImplemented } from '../controllers/_stub.controller';
import { getProfile } from '../controllers/auth.controller';
import { getPrescription, savePrescription, uploadPrescription, updateProfile, updatePrescription } from '../controllers/profile.controller';

const router = Router();
router.use(requireAuth);

router.get('/', getProfile);          // 3.1 Get Profile
router.put('/', updateProfile);       // 3.2 Update Profile
router.patch('/', updateProfile);

router.get('/prescription', getPrescription);
router.post('/prescription', savePrescription);
router.put('/prescription/:id', updatePrescription);
router.post('/prescription/upload', uploadPrescription);

export default router;
