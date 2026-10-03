import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { uploadMiddleware, extractPrescription } from '../controllers/ocr.controller';
import {
  getPrescriptions,
  createPrescription,
  deletePrescription,
} from '../controllers/prescription.controller';

const router = Router();

// OCR extraction
router.post('/extract', uploadMiddleware, extractPrescription);

// Protected prescription management endpoints
router.get('/', requireAuth, getPrescriptions);
router.post('/', requireAuth, createPrescription);
router.delete('/:id', requireAuth, deletePrescription);

export default router;
