import { NextFunction, Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from './error.middleware';
import { verifyToken } from '../utils/jwt.util';

export interface AuthedUser {
  id: string;
  role: 'Owner' | 'Branch Manager' | 'Customer';
  branchId: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthedUser;
    }
  }
}

// Verifies either the backend JWT or Supabase JWT, then resolves role/branch via DB lookup
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Missing or invalid Authorization header.');
    }
    const token = header.slice('Bearer '.length);

    let userId: string | null = null;

    // 1. Try verifying backend JWT
    const decoded = verifyToken(token);
    if (decoded && decoded.id) {
      userId = decoded.id;
    } else {
      // 2. Fallback to Supabase getUser
      const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(token);
      if (!authError && authData.user) {
        userId = authData.user.id;
      }
    }

    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Invalid or expired token.');
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('users')
      .select('id, branch_id, is_active, roles!users_role_id_fkey(role_name)')
      .eq('id', userId)
      .single();

    if (profileError) {
      console.error('Supabase Profile Lookup Error:', profileError);
      throw new ApiError(500, 'INTERNAL_SERVER_ERROR', profileError.message);
    }

    if (!profile || !profile.is_active) {
      throw new ApiError(403, 'ACCOUNT_DISABLED', 'Account not found or disabled.');
    }

    const roleName = Array.isArray(profile.roles)
      ? profile.roles[0]?.role_name
      : (profile.roles as any)?.role_name;

    if (!roleName) {
      throw new ApiError(403, 'FORBIDDEN', 'User role not found.');
    }

    req.user = {
      id: profile.id,
      role: roleName,
      branchId: profile.branch_id,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles: AuthedUser['role'][]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, 'FORBIDDEN', 'You do not have access to this resource.'));
    }
    next();
  };
}

// For Branch Manager routes that must stay scoped to their own branch —
// Owner bypasses this check.
export function requireOwnBranch(getBranchId: (req: Request) => string | undefined) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.'));
    if (req.user.role === 'Owner') return next();
    const targetBranchId = getBranchId(req);
    if (req.user.role === 'Branch Manager' && req.user.branchId === targetBranchId) {
      return next();
    }
    return next(new ApiError(403, 'FORBIDDEN', 'Not authorized for this branch.'));
  };
}

// Attaches req.user if a valid token is provided, but continues without error if unauthenticated
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return next();
    }
    const token = header.slice('Bearer '.length);
    let userId: string | null = null;

    const decoded = verifyToken(token);
    if (decoded && decoded.id) {
      userId = decoded.id;
    } else {
      const { data: authData } = await supabaseAdmin.auth.getUser(token);
      if (authData?.user) {
        userId = authData.user.id;
      }
    }

    if (userId) {
      const { data: profile } = await supabaseAdmin
        .from('users')
        .select('id, branch_id, is_active, roles!users_role_id_fkey(role_name)')
        .eq('id', userId)
        .maybeSingle();

      if (profile && profile.is_active) {
        const roleName = Array.isArray(profile.roles)
          ? profile.roles[0]?.role_name
          : (profile.roles as any)?.role_name;

        req.user = {
          id: profile.id,
          role: roleName || 'Customer',
          branchId: profile.branch_id,
        };
      }
    }
    next();
  } catch {
    next();
  }
}
