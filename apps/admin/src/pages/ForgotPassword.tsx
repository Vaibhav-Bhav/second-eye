import { useState } from 'react';
import { Link } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { supabase } from '../lib/supabase';

const forgotSchema = z.object({
  email: z.string().email('Please enter a valid email address.'),
});

type ForgotForm = z.infer<typeof forgotSchema>;

export default function ForgotPassword() {
  const [error, setError] = useState<string | null>(null);
  const [forgotSent, setForgotSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotForm>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (data: ForgotForm) => {
    setError(null);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(data.email, {
        redirectTo: window.location.origin + '/reset-password',
      });
      if (resetError) throw resetError;
      setForgotSent(true);
    } catch (err: any) {
      setError(err.message || 'Could not send reset email. Please try again.');
    }
  };

  return (
    <div className="flex min-h-screen bg-surface">
      {/* Left panel — branding */}
      <div className="hidden lg:flex lg:w-1/2 items-center justify-center bg-primary relative overflow-hidden">
        {/* Decorative gradient circles */}
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-white/5" />
        <div className="absolute -bottom-20 -right-20 h-72 w-72 rounded-full bg-white/5" />
        <div className="relative z-10 text-center px-12">
          <img src="/logo-reverse.png" alt="SecondEye Logo" className="mx-auto mb-4 h-20 w-auto" />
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

      {/* Right panel — forgot password form */}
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
            Reset Password
          </h2>
          <p className="mt-1.5 text-sm text-neutral-600">
            Enter your email to receive a password reset link.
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

          {!forgotSent ? (
            <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
              {/* Email */}
              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-sm font-medium text-neutral-900 mb-1.5"
                >
                  Email address
                </label>
                <input
                  id="reset-email"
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

              {/* Submit */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary w-full mt-4"
              >
                {isSubmitting ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Sending…
                  </span>
                ) : (
                  'Send Reset Link'
                )}
              </button>
            </form>
          ) : (
            <div className="mt-8">
              <Link to="/login" className="btn-primary w-full block text-center">
                Return to Sign In
              </Link>
            </div>
          )}

          <div className="mt-10 text-center">
            <Link
              to="/login"
              className="text-sm text-neutral-600 hover:text-primary transition-colors"
            >
              Back to sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
