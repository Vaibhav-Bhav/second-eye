"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateBody = validateBody;
const error_middleware_1 = require("./error.middleware");
// Wraps a Zod schema (from @secondeye/validation) as request-body validation.
function validateBody(schema) {
    return (req, _res, next) => {
        const result = schema.safeParse(req.body);
        if (!result.success) {
            return next(new error_middleware_1.ApiError(422, 'VALIDATION_ERROR', result.error.errors.map(e => e.message).join(', ')));
        }
        req.body = result.data;
        next();
    };
}
