import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';
import { generateToken } from '../utils/jwt.util';

// AUTH-002 / AUTH-001 — Unified Authentication with backend JWT
export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = req.body;
    const { data, error } = await supabaseAdmin.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    let { data: profile, error: profileError } = await supabaseAdmin
      .from('users')
      .select('id, full_name, email, phone, gender, is_active, roles!users_role_id_fkey(role_name), branch_id, branches!users_branch_id_fkey(branch_name)')
      .eq('id', data.user.id)
      .maybeSingle();

    if (!profile && data.user.email) {
      const { data: profileByEmail } = await supabaseAdmin
        .from('users')
        .select('id, full_name, email, phone, gender, is_active, roles!users_role_id_fkey(role_name), branch_id, branches!users_branch_id_fkey(branch_name)')
        .ilike('email', data.user.email.toLowerCase().trim())
        .maybeSingle();
      if (profileByEmail) {
        profile = profileByEmail;
        profileError = null;
      }
    }

    if (profileError || !profile) {
      console.error('[Auth Error] Profile lookup failed:', profileError);
      throw new ApiError(404, 'USER_NOT_FOUND', 'User profile not found.');
    }

    if (!profile.is_active) {
      throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account has been disabled.');
    }

    const roleName = (
      Array.isArray(profile.roles)
        ? (profile.roles[0] as any)?.role_name
        : (profile.roles as any)?.role_name
    ) ?? 'Customer';

    const token = generateToken({
      id: profile.id,
      email: profile.email,
      role: roleName,
      branchId: profile.branch_id,
    });

    const branchName = Array.isArray((profile as any).branches)
      ? (profile as any).branches[0]?.branch_name
      : (profile as any).branches?.branch_name;

    const responseData = {
      ...profile,
      fullName: profile.full_name || '',
      name: profile.full_name || '',
      gender: profile.gender ?? null,
      role: roleName,
      branch_name: branchName,
    };
    delete (responseData as any).branches;

    res.status(200).json({
      success: true,
      message: 'Login successful.',
      data: { accessToken: token, user: responseData },
    });
  } catch (err) {
    next(err);
  }
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const { fullName, email, phone, password } = req.body;

    // Check if user already exists in public.users by email
    const { data: existingUser } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (existingUser) {
      throw new ApiError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (authError || !authData.user) {
      throw new ApiError(409, 'EMAIL_EXISTS', authError?.message ?? 'Could not create account.');
    }

    const CUSTOMER_ROLE_ID = '8392c06a-7f67-4346-88df-94ce51b88301';

    const { data: customerRole, error: roleError } = await supabaseAdmin
      .from('roles')
      .select('id, role_name')
      .eq('role_name', 'Customer')
      .maybeSingle();

    if (roleError) {
      console.warn('[Register] Could not query customer role, falling back to default:', roleError);
    }

    const roleId = customerRole?.id || CUSTOMER_ROLE_ID;

    const { error: insertError } = await supabaseAdmin.from('users').insert({
      id: authData.user.id,
      role_id: roleId,
      full_name: fullName,
      email,
      phone,
      is_active: true,
    });

    if (insertError) {
      console.error('Failed to create user in public.users:', insertError);
      throw new ApiError(500, 'USER_CREATION_FAILED', insertError.message);
    }

    const token = generateToken({
      id: authData.user.id,
      email,
      role: 'Customer',
      branchId: null,
    });

    res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      data: {
        accessToken: token,
        user: {
          id: authData.user.id,
          fullName: fullName || '',
          name: fullName || '',
          full_name: fullName || '',
          email,
          phone,
          role: 'Customer',
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

// Google OAuth sync: resolves user in public.users and issues backend JWT
export async function googleSync(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, name, phone } = req.body;
    if (!email) {
      throw new ApiError(400, 'BAD_REQUEST', 'Email is required.');
    }

    const cleanEmail = email.toLowerCase().trim();
    const CUSTOMER_ROLE_ID = '8392c06a-7f67-4346-88df-9493419f79b4';

    // 1. Check if user already exists in public.users by email (case-insensitive) using maybeSingle to avoid PGRST116
    const { data: existingUser, error: existingUserError } = await supabaseAdmin
      .from('users')
      .select('id, full_name, email, phone, gender, is_active, branch_id, roles!users_role_id_fkey(role_name)')
      .ilike('email', cleanEmail)
      .maybeSingle();

    if (existingUserError) {
      console.warn('[GoogleSync] Existing user lookup warning:', existingUserError);
    }

    const { data: customerRole, error: roleError } = await supabaseAdmin
      .from('roles')
      .select('id, role_name')
      .eq('role_name', 'Customer')
      .maybeSingle();

    if (roleError) {
      console.warn('[GoogleSync] Customer role lookup warning:', roleError);
    }

    const roleId = customerRole?.id || CUSTOMER_ROLE_ID;

    let userRecord = existingUser;

    if (existingUser) {
      // User already exists: update auth provider, full name and updated_at
      await supabaseAdmin
        .from('users')
        .update({
          auth_provider: 'google',
          full_name: existingUser.full_name || name || cleanEmail.split('@')[0],
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingUser.id);
      userRecord = existingUser;
    } else {
      // New user: insert cleanly
      const newUserId = crypto.randomUUID();
      const { data: insertedUser, error: insertError } = await supabaseAdmin
        .from('users')
        .insert({
          id: newUserId,
          email: cleanEmail,
          full_name: name || cleanEmail.split('@')[0],
          phone: phone || null,
          role_id: roleId,
          auth_provider: 'google',
          is_active: true,
        })
        .select('id, full_name, email, phone, gender, is_active, branch_id, roles!users_role_id_fkey(role_name)')
        .maybeSingle();

      if (insertError) {
        console.error('Failed to insert new Google OAuth user:', insertError);
        // Handle 23505 collision gracefully
        if (insertError.code === '23505') {
          const { data: retryUser } = await supabaseAdmin
            .from('users')
            .select('id, full_name, email, phone, gender, is_active, branch_id, roles!users_role_id_fkey(role_name)')
            .ilike('email', cleanEmail)
            .maybeSingle();
          if (retryUser) {
            userRecord = retryUser;
          } else {
            return res.status(500).json({ success: false, message: 'OAuth user creation failed' });
          }
        } else if (insertError.code === '42501') {
          console.error(
            '❌ [GoogleSync RLS 42501 Error] Database rejected user insertion due to Row Level Security!\n' +
            'Ensure that SUPABASE_SERVICE_ROLE_KEY in Railway is set to the service_role key (sb_secret_...) and not the publishable anon key.'
          );
          return res.status(500).json({
            success: false,
            message: 'Server configuration error: Database permissions (RLS) prevented user creation. Ensure SUPABASE_SERVICE_ROLE_KEY is configured.',
            error: { code: 'RLS_POLICY_VIOLATION' },
          });
        } else {
          return res.status(500).json({ success: false, message: 'OAuth user creation failed' });
        }
      } else {
        userRecord = insertedUser;
      }
    }

    if (!userRecord) {
      throw new ApiError(500, 'USER_CREATION_FAILED', 'Failed to resolve user profile.');
    }

    if (!userRecord.is_active) {
      throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account has been disabled.');
    }

    const roleName = (
      Array.isArray(userRecord.roles)
        ? (userRecord.roles[0] as any)?.role_name
        : (userRecord.roles as any)?.role_name
    ) ?? 'Customer';
    const token = generateToken({
      id: userRecord.id,
      email: userRecord.email,
      role: roleName,
      branchId: userRecord.branch_id || null,
    });

    res.status(200).json({
      success: true,
      message: 'Google authentication synced successfully.',
      data: {
        accessToken: token,
        user: {
          id: userRecord.id,
          fullName: userRecord.full_name || '',
          name: userRecord.full_name || '',
          full_name: userRecord.full_name || '',
          email: userRecord.email,
          phone: userRecord.phone || undefined,
          role: roleName,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(_req: Request, res: Response, _next: NextFunction) {
  try {
    return res.status(200).json({ success: true, message: 'Logged out.', data: {} });
  } catch (_err) {
    return res.status(200).json({ success: true, message: 'Logged out.', data: {} });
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
      .select('id, full_name, email, phone, gender, is_active, roles!users_role_id_fkey(role_name), branch_id, branches!users_branch_id_fkey(branch_name)')
      .eq('id', userId)
      .maybeSingle();

    if (error || !profile) {
      throw new ApiError(404, 'USER_NOT_FOUND', 'User profile not found.');
    }

    if (!profile.is_active) {
      throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account has been disabled.');
    }

    const branchName = Array.isArray((profile as any).branches)
      ? (profile as any).branches[0]?.branch_name
      : (profile as any).branches?.branch_name;

    // Flatten the branch_name so it matches the expected profile.branch_name shape
    const responseData = {
      ...profile,
      fullName: profile.full_name || '',
      name: profile.full_name || '',
      gender: profile.gender ?? null,
      branch_name: branchName,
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
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('users')
      .select('email')
      .eq('id', userId)
      .maybeSingle();

    if (profileError || !profile?.email) {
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

export async function deleteAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const { error } = await supabaseAdmin
      .from('users')
      .update({
        is_active: false,
        deleted_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (error) {
      throw new ApiError(500, 'DELETE_FAILED', error.message || 'Failed to deactivate account.');
    }

    res.status(200).json({ success: true, message: 'Account deleted successfully.', data: {} });
  } catch (err) {
    next(err);
  }
}
