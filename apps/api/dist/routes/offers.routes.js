"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const validation_1 = require("@secondeye/validation");
const _stub_controller_1 = require("../controllers/_stub.controller");
const router = (0, express_1.Router)();
router.get('/', _stub_controller_1.notImplemented); // public — active offers
router.post('/', auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Owner'), (0, validate_middleware_1.validateBody)(validation_1.offerSchema), _stub_controller_1.notImplemented);
router.put('/:id', auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Owner'), _stub_controller_1.notImplemented);
router.delete('/:id', auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Owner'), _stub_controller_1.notImplemented);
router.post('/:id/products', auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Owner'), _stub_controller_1.notImplemented);
exports.default = router;
