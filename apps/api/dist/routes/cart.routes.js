"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const validation_1 = require("@secondeye/validation");
const _stub_controller_1 = require("../controllers/_stub.controller");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRole)('Customer'));
router.get('/', _stub_controller_1.notImplemented); // 6.1
router.post('/', (0, validate_middleware_1.validateBody)(validation_1.cartItemSchema), _stub_controller_1.notImplemented); // 6.2
router.put('/:id', _stub_controller_1.notImplemented); // 6.3
router.delete('/:id', _stub_controller_1.notImplemented); // 6.4
router.delete('/', _stub_controller_1.notImplemented); // 6.5 Clear cart
exports.default = router;
