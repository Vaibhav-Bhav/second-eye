"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const _stub_controller_1 = require("../controllers/_stub.controller");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Customer'));
router.get('/', _stub_controller_1.notImplemented); // 5.1
router.post('/', _stub_controller_1.notImplemented); // 5.2
router.delete('/:id', _stub_controller_1.notImplemented); // 5.3
exports.default = router;
