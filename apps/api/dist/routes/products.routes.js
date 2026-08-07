"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const rateLimit_middleware_1 = require("../middleware/rateLimit.middleware");
const _stub_controller_1 = require("../controllers/_stub.controller");
const router = (0, express_1.Router)();
// Public browsing — Module 2
router.get('/', rateLimit_middleware_1.searchLimiter, _stub_controller_1.notImplemented); // 4.1 Get Products
router.get('/search', rateLimit_middleware_1.searchLimiter, _stub_controller_1.notImplemented); // 4.5 Search Products
router.get('/compare', _stub_controller_1.notImplemented); // 4.6 Product Comparison (frontend-only per PRD Module 15; this just proxies bulk fetch)
router.get('/:id', _stub_controller_1.notImplemented); // 4.2 Get Product Details
router.get('/:id/variants', _stub_controller_1.notImplemented); // 4.3 Get Product Variants
router.get('/:id/related', _stub_controller_1.notImplemented); // 4.4 Get Related Products
// Owner-only management — Module 7
router.post('/', auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Owner'), _stub_controller_1.notImplemented);
router.put('/:id', auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Owner'), _stub_controller_1.notImplemented);
router.delete('/:id', auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Owner'), _stub_controller_1.notImplemented); // archive, not hard delete
router.post('/import', auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Owner'), _stub_controller_1.notImplemented); // Excel import
exports.default = router;
