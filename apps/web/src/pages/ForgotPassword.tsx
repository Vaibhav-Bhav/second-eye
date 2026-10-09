import { useState } from 'react';
import { Link } from 'react-router';
import { Mail, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function ForgotPassword() {
  const { forgotPassword } = useAuth();

  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      await forgotPassword(email);
      setSent(true);
    } catch (err: any) {
      setError(err.message || 'Could not send reset link. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      {/* ── Left: Branding panel ────────────────────────────────────────────── */}
      <div className="hidden md:flex flex-col items-center justify-center bg-primary relative overflow-hidden">
        {/* Decorative gradient circles */}
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-white/5" />
        <div className="absolute -bottom-20 -right-20 h-72 w-72 rounded-full bg-white/5" />
        <div className="relative z-10 text-center px-12">
          <Link to="/">
            <img src="/logo-reverse.png" className="h-24 w-auto mx-auto mb-6" alt="SecondEye Logo" />
          </Link>
          <h1 className="text-4xl font-serif text-white text-center mb-2">SecondEye</h1>
          <h2 className="text-2xl text-white/90 text-center mb-4">
            We'll get you back in.
          </h2>
          <p className="text-sm text-white/70 text-center max-w-sm mx-auto">
            Enter your email address and we'll send you a secure link to reset your password.
          </p>
        </div>
      </div>

      {/* ── Right: Form panel ───────────────────────────────────────────────── */}
      <div className="flex min-h-screen items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-md">
          {/* Logo & Brand Header */}
          <div className="flex flex-col items-center justify-center mb-6">
            <Link className="flex flex-col items-center gap-2 group" to="/">
              <img
                src="/logo.svg"
                alt="SecondEye"
                className="h-10 w-auto group-hover:scale-105 transition-transform"
              />
              <span className="font-serif text-2xl font-bold tracking-tight text-[#3B0B24]">
                SecondEye
              </span>
            </Link>
          </div>

          {sent ? (
            /* ── Success state ─────────────────────────────────────────────── */
            <div className="text-center">
              <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-green-50">
                <CheckCircle2 className="h-8 w-8 text-green-500" />
              </div>
              <h1 className="font-display text-2xl font-bold text-primary">Check your email</h1>
              <p className="mt-3 text-sm text-slate-light leading-relaxed">
                We sent a password reset link to{' '}
                <span className="font-semibold text-slate">{email}</span>.
                <br />
                It may take a minute to arrive. Check your spam folder if you don't see it.
              </p>
              <Link
                to="/login"
                className="mt-8 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Sign In
              </Link>
            </div>
          ) : (
            /* ── Form state ────────────────────────────────────────────────── */
            <>
              <div className="mb-8">
                <h1 className="font-display text-3xl font-bold text-primary">Forgot password?</h1>
                <p className="mt-1.5 text-sm text-slate-light">
                  No worries — we'll email you a reset link.
                </p>
              </div>

              {error && (
                <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="block text-sm font-medium text-slate mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-lg border border-neutral-300 bg-white pl-10 pr-4 py-3 text-sm text-slate placeholder-neutral-400 transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                      placeholder="you@example.com"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3.5 text-sm font-bold uppercase tracking-wide text-white transition-colors hover:bg-primary-hover disabled:opacity-70"
                >
                  {isLoading ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Sending…
                    </>
                  ) : (
                    'Send Reset Link'
                  )}
                </button>
              </form>

              <div className="mt-8 text-center">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-500 hover:text-primary transition-colors"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to Sign In
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
