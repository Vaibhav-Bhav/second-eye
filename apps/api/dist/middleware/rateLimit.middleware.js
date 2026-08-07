"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.eyeTestLimiter = exports.adminLimiter = exports.checkoutLimiter = exports.searchLimiter = exports.forgotPasswordLimiter = exports.registerLimiter = exports.loginLimiter = void 0;
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
// Limits per API_Design.docx §20.
exports.loginLimiter = (0, express_rate_limit_1.default)({ windowMs: 60000, max: 5 });
exports.registerLimiter = (0, express_rate_limit_1.default)({ windowMs: 60000, max: 5 });
exports.forgotPasswordLimiter = (0, express_rate_limit_1.default)({ windowMs: 60000, max: 3 });
exports.searchLimiter = (0, express_rate_limit_1.default)({ windowMs: 60000, max: 100 });
exports.checkoutLimiter = (0, express_rate_limit_1.default)({ windowMs: 60000, max: 20 });
exports.adminLimiter = (0, express_rate_limit_1.default)({ windowMs: 60000, max: 100 });
// Eye Test Request: 1 per phone number per hour (PRD Module 16 business
// rule). express-rate-limit keys by IP by default — this keys by the phone
// number in the request body instead, which is what actually needs limiting.
exports.eyeTestLimiter = (0, express_rate_limit_1.default)({
    windowMs: 60 * 60000,
    max: 1,
    keyGenerator: (req) => req.body?.phone ?? req.ip,
    message: {
        success: false,
        message: 'You can only submit one eye test request per hour.',
        error: { code: 'RATE_LIMITED' },
    },
});
