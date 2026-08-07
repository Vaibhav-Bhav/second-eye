"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const _stub_controller_1 = require("../controllers/_stub.controller");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Customer'));
router.post('/razorpay/order', _stub_controller_1.notImplemented); // 9.1 Create Razorpay Order
router.post('/razorpay/verify', _stub_controller_1.notImplemented); // 9.2 Verify Payment
router.get('/history', _stub_controller_1.notImplemented); // 9.3
exports.default = router;
