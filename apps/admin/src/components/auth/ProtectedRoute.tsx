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
 * Evaluation order is strictly enforced:
 *   1. isLoading === true  → show full-page spinner, render nothing else.
 *   2. user === null       → redirect to /login.
 *   3. role not allowed    → redirect to / (dashboard).
 *   4. Otherwise           → render child routes.
 */
export default function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();

  // STRICT GATE: do NOT evaluate user until isLoading is false.
  // This prevents the flash-redirect-to-login on page refresh while the
  // async session check (INITIAL_SESSION → hydrateUser) is still in flight.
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

  // Only reached when isLoading is strictly false.
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
