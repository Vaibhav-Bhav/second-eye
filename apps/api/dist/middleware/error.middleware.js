"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiError = void 0;
exports.errorMiddleware = errorMiddleware;
exports.notFoundMiddleware = notFoundMiddleware;
class ApiError extends Error {
    constructor(statusCode, code, message) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
    }
}
exports.ApiError = ApiError;
// Central error handler — every route should throw ApiError (or let
// unexpected errors bubble here) so the response shape stays consistent
// with API_Design.docx §8.
function errorMiddleware(err, _req, res, _next) {
    if (err instanceof ApiError) {
        return res.status(err.statusCode).json({
            success: false,
            message: err.message,
            error: { code: err.code },
        });
    }
    console.error(err);
    return res.status(500).json({
        success: false,
        message: 'Internal server error.',
        error: { code: 'INTERNAL_ERROR' },
    });
}
function notFoundMiddleware(_req, res) {
    res.status(404).json({
        success: false,
        message: 'Route not found.',
        error: { code: 'NOT_FOUND' },
    });
}
