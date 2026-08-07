"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const _stub_controller_1 = require("../controllers/_stub.controller");
const router = (0, express_1.Router)();
router.post('/product-images', auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Owner'), _stub_controller_1.notImplemented); // 16.1
router.post('/profile-image', auth_middleware_1.requireAuth, _stub_controller_1.notImplemented); // 16.2
router.post('/face-image', _stub_controller_1.notImplemented); // 16.3 — public
exports.default = router;
