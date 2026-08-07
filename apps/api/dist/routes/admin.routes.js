"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const _stub_controller_1 = require("../controllers/_stub.controller");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.requireAuth);
router.get('/dashboard', (0, auth_middleware_1.requireRole)('Owner', 'Branch Manager'), _stub_controller_1.notImplemented); // scoped by role
router.get('/managers', (0, auth_middleware_1.requireRole)('Owner'), _stub_controller_1.notImplemented);
router.post('/managers', (0, auth_middleware_1.requireRole)('Owner'), _stub_controller_1.notImplemented);
router.put('/managers/:id', (0, auth_middleware_1.requireRole)('Owner'), _stub_controller_1.notImplemented);
router.put('/managers/:id/disable', (0, auth_middleware_1.requireRole)('Owner'), _stub_controller_1.notImplemented);
router.get('/activity', (0, auth_middleware_1.requireRole)('Owner'), _stub_controller_1.notImplemented);
exports.default = router;
