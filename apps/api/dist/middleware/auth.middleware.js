"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAuth = requireAuth;
exports.requireRole = requireRole;
exports.requireOwnBranch = requireOwnBranch;
const supabase_1 = require("../config/supabase");
const error_middleware_1 = require("./error.middleware");
// Verifies the Supabase JWT, then resolves role/branch via a DB lookup
// (see docs/schema-decisions.md item 9 for why — not JWT custom claims).
async function requireAuth(req, _res, next) {
    try {
        const header = req.headers.authorization;
        if (!header?.startsWith('Bearer ')) {
            throw new error_middleware_1.ApiError(401, 'UNAUTHORIZED', 'Missing or invalid Authorization header.');
        }
        const token = header.slice('Bearer '.length);
        const { data: authData, error: authError } = await supabase_1.supabaseAdmin.auth.getUser(token);
        if (authError || !authData.user) {
            throw new error_middleware_1.ApiError(401, 'UNAUTHORIZED', 'Invalid or expired token.');
        }
        const { data: profile, error: profileError } = await supabase_1.supabaseAdmin
            .from('users')
            .select('id, branch_id, is_active, roles(role_name)')
            .eq('id', authData.user.id)
            .single();
        if (profileError || !profile || !profile.is_active) {
            throw new error_middleware_1.ApiError(403, 'ACCOUNT_DISABLED', 'Account not found or disabled.');
        }
        req.user = {
            id: profile.id,
            // @ts-expect-error — supabase-js join typing; role_name comes through at runtime
            role: profile.roles.role_name,
            branchId: profile.branch_id,
        };
        next();
    }
    catch (err) {
        next(err);
    }
}
function requireRole(...roles) {
    return (req, _res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return next(new error_middleware_1.ApiError(403, 'FORBIDDEN', 'You do not have access to this resource.'));
        }
        next();
    };
}
// For Branch Manager routes that must stay scoped to their own branch —
// Owner bypasses this check.
function requireOwnBranch(getBranchId) {
    return (req, _res, next) => {
        if (!req.user)
            return next(new error_middleware_1.ApiError(401, 'UNAUTHORIZED', 'Not authenticated.'));
        if (req.user.role === 'Owner')
            return next();
        const targetBranchId = getBranchId(req);
        if (req.user.role === 'Branch Manager' && req.user.branchId === targetBranchId) {
            return next();
        }
        return next(new error_middleware_1.ApiError(403, 'FORBIDDEN', 'Not authorized for this branch.'));
    };
}
