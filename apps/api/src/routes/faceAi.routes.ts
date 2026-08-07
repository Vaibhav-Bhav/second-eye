import { Router } from 'express';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();

// Public — no login required per PRD Module 11 permissions.
router.post('/upload', notImplemented);          // 14.1 — face landmark detection happens client-side (MediaPipe); this stores/scores the result
router.get('/recommendations/:shape', notImplemented); // 14.2 — rule-based engine

export default router;
