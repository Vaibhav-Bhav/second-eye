import { Navigate, Outlet } from 'react-router';
import { useAuth } from '../../contexts/AuthContext';

/**
 * Route guard — wraps routes that require customer authentication.
 *
 * - Not logged in → redirect to /login
 * - Loading → full-screen spinner
 */
export default function ProtectedRoute() {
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

  return <Outlet />;
}
