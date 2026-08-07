import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { searchLimiter } from '../middleware/rateLimit.middleware';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();

// Public browsing — Module 2
router.get('/', searchLimiter, notImplemented);          // 4.1 Get Products
router.get('/search', searchLimiter, notImplemented);    // 4.5 Search Products
router.get('/compare', notImplemented);                  // 4.6 Product Comparison (frontend-only per PRD Module 15; this just proxies bulk fetch)
router.get('/:id', notImplemented);                       // 4.2 Get Product Details
router.get('/:id/variants', notImplemented);               // 4.3 Get Product Variants
router.get('/:id/related', notImplemented);                 // 4.4 Get Related Products

// Owner-only management — Module 7
router.post('/', requireAuth, requireRole('Owner'), notImplemented);
router.put('/:id', requireAuth, requireRole('Owner'), notImplemented);
router.delete('/:id', requireAuth, requireRole('Owner'), notImplemented); // archive, not hard delete
router.post('/import', requireAuth, requireRole('Owner'), notImplemented); // Excel import

export default router;
