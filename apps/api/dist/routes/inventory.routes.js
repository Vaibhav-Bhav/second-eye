"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const validation_1 = require("@secondeye/validation");
const _stub_controller_1 = require("../controllers/_stub.controller");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Branch Manager', 'Owner'));
router.get('/', _stub_controller_1.notImplemented); // 12.1 — RLS scopes by branch automatically
router.get('/:id', _stub_controller_1.notImplemented); // 12.2
router.get('/:id/transactions', _stub_controller_1.notImplemented); // 12.3
router.post('/receive-stock', _stub_controller_1.notImplemented); // 11.4
router.post('/adjustment', (0, validate_middleware_1.validateBody)(validation_1.inventoryAdjustmentSchema), _stub_controller_1.notImplemented); // INV-003
router.get('/transfers', _stub_controller_1.notImplemented); // 12.4
router.post('/transfers', (0, validate_middleware_1.validateBody)(validation_1.stockTransferSchema), _stub_controller_1.notImplemented); // 12.5 / 11.5
router.post('/transfers/:id/complete', _stub_controller_1.notImplemented); // 12.6
exports.default = router;
