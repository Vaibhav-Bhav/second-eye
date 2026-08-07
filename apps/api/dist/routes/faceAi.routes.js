"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const _stub_controller_1 = require("../controllers/_stub.controller");
const router = (0, express_1.Router)();
// Public — no login required per PRD Module 11 permissions.
router.post('/upload', _stub_controller_1.notImplemented); // 14.1 — face landmark detection happens client-side (MediaPipe); this stores/scores the result
router.get('/recommendations/:shape', _stub_controller_1.notImplemented); // 14.2 — rule-based engine
exports.default = router;
