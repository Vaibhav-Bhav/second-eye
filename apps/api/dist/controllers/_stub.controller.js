"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notImplemented = notImplemented;
// Placeholder for endpoints not yet built. Route wiring, auth, and
// validation middleware are already in place per API_Design.docx — only the
// business logic is pending, filled in module-by-module per the build
// order in docs/schema-decisions.md's companion planning doc.
function notImplemented(req, res) {
    res.status(501).json({
        success: false,
        message: `${req.method} ${req.path} is not implemented yet.`,
        error: { code: 'NOT_IMPLEMENTED' },
    });
}
