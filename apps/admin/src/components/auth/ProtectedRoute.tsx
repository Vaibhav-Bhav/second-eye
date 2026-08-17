import { Navigate, Outlet } from 'react-router';
import type { UserRole } from '@secondeye/types';
import { useAuth } from '../../contexts/AuthContext';

interface ProtectedRouteProps {
  /** If set, only these roles may access the child routes. */
  allowedRoles?: UserRole[];
}

/**
 * Route guard — wraps routes that require authentication.
 *
 * - Not logged in → redirect to /login
 * - Logged in but role not in `allowedRoles` → redirect to / (dashboard)
 * - Loading → full-screen spinner
 */
export default function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <span className="text-sm text-neutral-600">Loading…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
