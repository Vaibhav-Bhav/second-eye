"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const _stub_controller_1 = require("../controllers/_stub.controller");
const router = (0, express_1.Router)();
// Razorpay hits this directly — no user JWT, verify via webhook signature
// instead (X-Razorpay-Signature header) inside the controller once built.
router.post('/razorpay', _stub_controller_1.notImplemented);
exports.default = router;
