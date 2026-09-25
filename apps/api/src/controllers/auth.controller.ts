import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

// AUTH-002 / AUTH-001 — thin wrapper over Supabase Auth. Role/branch profile
// row (public.users) must exist before login will resolve a role — created
// at registration for customers, or by the Owner for managers.
export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = req.body;
    const { data, error } = await supabaseAdmin.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const { data: profile } = await supabaseAdmin
      .from('users')
      .select('id, full_name, email, is_active, roles(role_name), branch_id, branches(branch_name)')
      .eq('id', data.user.id)
      .single();

    if (!profile?.is_active) {
      throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account has been disabled.');
    }

    const responseData = {
      ...profile,
      branch_name: (profile as any).branches?.branch_name,
    };
    delete (responseData as any).branches;

    res.status(200).json({
      success: true,
      message: 'Login successful.',
      data: { accessToken: data.session.access_token, user: responseData },
    });
  } catch (err) {
    next(err);
  }
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const { fullName, email, phone, password } = req.body;

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (authError || !authData.user) {
      throw new ApiError(409, 'EMAIL_EXISTS', authError?.message ?? 'Could not create account.');
    }

    const { data: customerRole } = await supabaseAdmin
      .from('roles')
      .select('id')
      .eq('role_name', 'Customer')
      .single();

    await supabaseAdmin.from('users').insert({
      id: authData.user.id,
      role_id: customerRole?.id,
      full_name: fullName,
      email,
      phone,
    });

    res.status(201).json({ success: true, message: 'Account created successfully.', data: {} });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    // Supabase JWTs are stateless; "logout" is a client-side token discard.
    // This endpoint exists so the frontend has a symmetrical call to make
    // and so we can hook in server-side session revocation later if needed.
    res.status(200).json({ success: true, message: 'Logged out.', data: {} });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = req.body;
    await supabaseAdmin.auth.resetPasswordForEmail(email);
    res.status(200).json({ success: true, message: 'Password reset email sent if the account exists.', data: {} });
  } catch (err) {
    next(err);
  }
}

export async function getProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const { data: profile, error } = await supabaseAdmin
      .from('users')
      .select('id, full_name, email, phone, gender, is_active, roles(role_name), branch_id, branches(branch_name)')
      .eq('id', userId)
      .single();

    if (error || !profile) {
      throw new ApiError(404, 'USER_NOT_FOUND', 'User profile not found.');
    }

    if (!profile.is_active) {
      throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account has been disabled.');
    }

    // Flatten the branch_name so it matches the expected profile.branch_name shape
    const responseData = {
      ...profile,
      branch_name: (profile as any).branches?.branch_name,
    };
    delete (responseData as any).branches;

    res.status(200).json({
      success: true,
      message: 'Profile retrieved successfully.',
      data: responseData,
    });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    // Fetch user email to verify current password
    const { data: profile } = await supabaseAdmin
      .from('users')
      .select('email')
      .eq('id', userId)
      .single();

    if (!profile?.email) {
      throw new ApiError(404, 'USER_NOT_FOUND', 'User profile not found.');
    }

    // Verify current password by attempting to sign in
    const { data: signInData, error: signInError } = await supabaseAdmin.auth.signInWithPassword({
      email: profile.email,
      password: currentPassword,
    });

    if (signInError || !signInData.session) {
      throw new ApiError(401, 'INVALID_PASSWORD', 'Current password is incorrect.');
    }

    // Update the password
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: newPassword,
    });

    if (updateError) {
      throw new ApiError(500, 'UPDATE_FAILED', 'Failed to update password.');
    }

    res.status(200).json({ success: true, message: 'Password updated successfully.', data: {} });
  } catch (err) {
    next(err);
  }
}
