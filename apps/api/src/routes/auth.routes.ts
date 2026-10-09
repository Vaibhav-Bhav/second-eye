import { Router } from 'express';
import { login, register, logout, forgotPassword, changePassword, deleteAccount, googleSync } from '../controllers/auth.controller';
import { validateBody } from '../middleware/validate.middleware';
import { loginSchema, registerSchema } from '@secondeye/validation';
import { loginLimiter, registerLimiter, forgotPasswordLimiter } from '../middleware/rateLimit.middleware';
import { requireAuth } from '../middleware/auth.middleware';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();

router.post('/login', loginLimiter, validateBody(loginSchema), login);
router.post('/register', registerLimiter, validateBody(registerSchema), register);
router.post('/google-sync', googleSync);
router.post('/oauth-callback', googleSync);
router.post('/logout', logout);
router.post('/change-password', requireAuth, changePassword);
router.delete('/account', requireAuth, deleteAccount);
router.post('/refresh', notImplemented);
router.post('/forgot-password', forgotPasswordLimiter, forgotPassword);
router.post('/reset-password', notImplemented);

export default router;
