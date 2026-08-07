"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const validation_1 = require("@secondeye/validation");
const rateLimit_middleware_1 = require("../middleware/rateLimit.middleware");
const _stub_controller_1 = require("../controllers/_stub.controller");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.requireAuth);
router.post('/checkout', (0, auth_middleware_1.requireRole)('Customer'), rateLimit_middleware_1.checkoutLimiter, (0, validate_middleware_1.validateBody)(validation_1.checkoutSchema), _stub_controller_1.notImplemented); // 8.1
router.get('/', _stub_controller_1.notImplemented); // 8.2 — scoped by role: own/branch/all
router.get('/:id', _stub_controller_1.notImplemented); // 8.3
router.post('/:id/cancel', (0, auth_middleware_1.requireRole)('Customer'), _stub_controller_1.notImplemented); // 8.4
router.get('/:id/invoice', _stub_controller_1.notImplemented); // 8.5
exports.default = router;
