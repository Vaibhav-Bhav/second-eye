import { Router } from 'express';
import multer from 'multer';
import { requireAuth, optionalAuth } from '../middleware/auth.middleware';
import { uploadMiddleware, extractPrescription } from '../controllers/ocr.controller';
import {
  getPrescriptions,
  createPrescription,
  deletePrescription,
  createWalkInPrescription,
  getPrescriptionPrintHtml,
  sharePrescription,
  uploadPrescription,
} from '../controllers/prescription.controller';

const upload = multer({ storage: multer.memoryStorage() });

const router = Router();

// OCR extraction
router.post('/extract', uploadMiddleware, extractPrescription);

// Walk-in Eye Checkup Prescription endpoints
router.post('/walk-in', requireAuth, createWalkInPrescription);
router.get('/:id/print', getPrescriptionPrintHtml);
router.post('/:id/share', requireAuth, sharePrescription);

// Protected customer prescription management endpoints
router.get('/', requireAuth, getPrescriptions);
router.post('/upload', optionalAuth, upload.single('prescriptionImage'), uploadPrescription);
router.post('/', requireAuth, upload.single('prescriptionImage'), createPrescription);
router.delete('/:id', requireAuth, deletePrescription);

export default router;

