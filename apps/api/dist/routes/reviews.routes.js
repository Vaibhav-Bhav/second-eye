"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const validation_1 = require("@secondeye/validation");
const _stub_controller_1 = require("../controllers/_stub.controller");
const router = (0, express_1.Router)();
router.get('/product/:variantId', _stub_controller_1.notImplemented); // 17.1 — public, approved only
router.post('/', auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Customer'), (0, validate_middleware_1.validateBody)(validation_1.reviewSchema), _stub_controller_1.notImplemented); // 17.2 — verified purchase enforced in controller
router.put('/:id/hide', auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Owner'), _stub_controller_1.notImplemented); // 17.3 — soft-hide, not delete
exports.default = router;
