"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const _stub_controller_1 = require("../controllers/_stub.controller");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.requireAuth);
router.get('/', _stub_controller_1.notImplemented); // 3.1 Get Profile
router.put('/', _stub_controller_1.notImplemented); // 3.2 Update Profile
router.put('/password', _stub_controller_1.notImplemented); // 3.3 Change Password
exports.default = router;
