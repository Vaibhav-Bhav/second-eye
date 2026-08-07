"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const _stub_controller_1 = require("../controllers/_stub.controller");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.requireAuth);
router.get('/invoices/:id', _stub_controller_1.notImplemented);
router.post('/offline-sale', (0, auth_middleware_1.requireRole)('Branch Manager', 'Owner'), _stub_controller_1.notImplemented); // 11.3
router.post('/invoices/:id/share', _stub_controller_1.notImplemented); // BILL-004
exports.default = router;
