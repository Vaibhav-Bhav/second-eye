"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.login = login;
exports.register = register;
exports.logout = logout;
exports.forgotPassword = forgotPassword;
const supabase_1 = require("../config/supabase");
const error_middleware_1 = require("../middleware/error.middleware");
// AUTH-002 / AUTH-001 — thin wrapper over Supabase Auth. Role/branch profile
// row (public.users) must exist before login will resolve a role — created
// at registration for customers, or by the Owner for managers.
async function login(req, res, next) {
    try {
        const { email, password } = req.body;
        const { data, error } = await supabase_1.supabaseAdmin.auth.signInWithPassword({ email, password });
        if (error || !data.session) {
            throw new error_middleware_1.ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
        }
        const { data: profile } = await supabase_1.supabaseAdmin
            .from('users')
            .select('id, full_name, email, is_active, roles(role_name), branch_id')
            .eq('id', data.user.id)
            .single();
        if (!profile?.is_active) {
            throw new error_middleware_1.ApiError(403, 'ACCOUNT_DISABLED', 'This account has been disabled.');
        }
        res.status(200).json({
            success: true,
            message: 'Login successful.',
            data: { accessToken: data.session.access_token, user: profile },
        });
    }
    catch (err) {
        next(err);
    }
}
async function register(req, res, next) {
    try {
        const { fullName, email, phone, password } = req.body;
        const { data: authData, error: authError } = await supabase_1.supabaseAdmin.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
        });
        if (authError || !authData.user) {
            throw new error_middleware_1.ApiError(409, 'EMAIL_EXISTS', authError?.message ?? 'Could not create account.');
        }
        const { data: customerRole } = await supabase_1.supabaseAdmin
            .from('roles')
            .select('id')
            .eq('role_name', 'Customer')
            .single();
        await supabase_1.supabaseAdmin.from('users').insert({
            id: authData.user.id,
            role_id: customerRole?.id,
            full_name: fullName,
            email,
            phone,
        });
        res.status(201).json({ success: true, message: 'Account created successfully.', data: {} });
    }
    catch (err) {
        next(err);
    }
}
async function logout(req, res, next) {
    try {
        // Supabase JWTs are stateless; "logout" is a client-side token discard.
        // This endpoint exists so the frontend has a symmetrical call to make
        // and so we can hook in server-side session revocation later if needed.
        res.status(200).json({ success: true, message: 'Logged out.', data: {} });
    }
    catch (err) {
        next(err);
    }
}
async function forgotPassword(req, res, next) {
    try {
        const { email } = req.body;
        await supabase_1.supabaseAdmin.auth.resetPasswordForEmail(email);
        res.status(200).json({ success: true, message: 'Password reset email sent if the account exists.', data: {} });
    }
    catch (err) {
        next(err);
    }
}
