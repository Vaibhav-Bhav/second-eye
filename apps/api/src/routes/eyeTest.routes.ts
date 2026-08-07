import { Router } from 'express';
import { submitEyeTestRequest } from '../controllers/eyeTest.controller';
import { validateBody } from '../middleware/validate.middleware';
import { eyeTestRequestSchema } from '@secondeye/validation';
import { eyeTestLimiter } from '../middleware/rateLimit.middleware';

const router = Router();

router.post('/', eyeTestLimiter, validateBody(eyeTestRequestSchema), submitEyeTestRequest);

export default router;
