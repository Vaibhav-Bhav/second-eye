import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '@secondeye/validation';
import { useAuth } from '../contexts/AuthContext';
import type { z } from 'zod';

type LoginForm = z.infer<typeof loginSchema>;

export default function Login() {
  const { login, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    getValues,
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (data: LoginForm) => {
    setError(null);
    try {
      await login(data.email, data.password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Something went wrong. Please try again.',
      );
    }
  };

  const handleForgotPassword = async () => {
    const email = getValues('email');
    if (!email) {
      setError('Enter your email address first, then click "Forgot password?"');
      return;
    }
    try {
      // Use the API endpoint directly
      await fetch(
        `${import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api/v1'}/auth/forgot-password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        },
      );
      setForgotSent(true);
      setError(null);
    } catch {
      setError('Could not send reset email. Please try again.');
    }
  };

  if (authLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-surface">
      {/* Left panel — branding */}
      <div className="hidden lg:flex lg:w-1/2 items-center justify-center bg-primary relative overflow-hidden">
        {/* Decorative gradient circles */}
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-white/5" />
        <div className="absolute -bottom-20 -right-20 h-72 w-72 rounded-full bg-white/5" />
        <div className="relative z-10 text-center px-12">
          <div className="mx-auto mb-8 flex h-20 w-20 items-center justify-center rounded-2xl bg-white/10 backdrop-blur-sm">
            <span className="text-3xl font-bold text-white font-display">SE</span>
          </div>
          <h1 className="text-4xl font-bold text-white font-display mb-4">
            SecondEye
          </h1>
          <p className="text-lg text-white/70">
            Admin Portal
          </p>
          <p className="mt-6 text-sm text-white/50 max-w-sm mx-auto">
            Manage your optical retail business — products, inventory, orders,
            billing, and branch operations from one place.
          </p>
        </div>
      </div>

      {/* Right panel — login form */}
      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          {/* Mobile brand mark */}
          <div className="lg:hidden flex items-center gap-3 mb-10">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white font-bold">
              SE
            </div>
            <div>
              <h1 className="text-xl font-bold text-neutral-900 font-display">
                SecondEye
              </h1>
              <p className="text-xs text-neutral-600">Admin Portal</p>
            </div>
          </div>

          <h2 className="text-2xl font-bold text-neutral-900 font-display">
            Sign in
          </h2>
          <p className="mt-1.5 text-sm text-neutral-600">
            Enter your credentials to access the admin portal.
          </p>

          {/* Error alert */}
          {error && (
            <div className="mt-6 rounded-lg bg-error-light border border-error/20 px-4 py-3">
              <p className="text-sm text-error">{error}</p>
            </div>
          )}

          {/* Forgot password confirmation */}
          {forgotSent && (
            <div className="mt-6 rounded-lg bg-success-light border border-success/20 px-4 py-3">
              <p className="text-sm text-success">
                If that email is registered, you'll receive a password reset link shortly.
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
            {/* Email */}
            <div>
              <label
                htmlFor="login-email"
                className="block text-sm font-medium text-neutral-900 mb-1.5"
              >
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                className={`input ${errors.email ? 'border-error focus:border-error focus:ring-error' : ''}`}
                placeholder="you@secondeye.in"
                {...register('email')}
              />
              {errors.email && (
                <p className="mt-1 text-xs text-error">{errors.email.message}</p>
              )}
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-neutral-900 mb-1.5"
              >
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                className={`input ${errors.password ? 'border-error focus:border-error focus:ring-error' : ''}`}
                placeholder="••••••••"
                {...register('password')}
              />
              {errors.password && (
                <p className="mt-1 text-xs text-error">{errors.password.message}</p>
              )}
            </div>

            {/* Forgot password link */}
            {!showForgot ? (
              <button
                type="button"
                className="text-sm text-primary hover:text-primary-hover transition-colors"
                onClick={() => setShowForgot(true)}
              >
                Forgot password?
              </button>
            ) : (
              <button
                type="button"
                className="text-sm text-primary hover:text-primary-hover transition-colors"
                onClick={handleForgotPassword}
              >
                Send reset link to the email above
              </button>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-primary w-full"
            >
              {isSubmitting ? (
                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Signing in…
                </span>
              ) : (
                'Sign in'
              )}
            </button>
          </form>

          <p className="mt-10 text-center text-xs text-neutral-600">
            Staff accounts are managed by the Owner.
            <br />
            Contact your administrator if you need access.
          </p>
        </div>
      </div>
    </div>
  );
}
