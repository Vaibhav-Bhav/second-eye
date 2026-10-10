import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { supabase } from '../lib/supabase';

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

export default function Register() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { register } = useAuth();
  const { addToCart } = useCart();

  const [formData, setFormData] = useState({
    fullName: '',
    phone: '',
    email: '',
    password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const redirectTo = searchParams.get('redirect') || '/';

  const patch = (key: keyof typeof formData) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setFormData((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      // register() in AuthContext calls supabase.auth.signUp() with full_name
      // and phone passed inside options.data so Supabase triggers can write them
      // to public.users automatically.
      await register(formData);

      const pendingCartItemRaw = localStorage.getItem('secondeye_pending_cart_item');
      const redirectTarget = localStorage.getItem('secondeye_auth_redirect') || searchParams.get('redirect') || '/checkout';

      if (pendingCartItemRaw) {
        try {
          const pendingItem = JSON.parse(pendingCartItemRaw);
          await addToCart(pendingItem);
          localStorage.removeItem('secondeye_pending_cart_item');
          localStorage.removeItem('secondeye_auth_redirect');
        } catch (err) {
          console.error('[Pending Cart Restore Error]:', err);
        }
      }

      navigate(redirectTarget, { replace: true });
    } catch (err: any) {
      setError(err.message || 'Registration failed. This email might already be in use.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsGoogleLoading(true);
    setError(null);
    const { error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (oauthErr) {
      setError(oauthErr.message);
      setIsGoogleLoading(false);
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
            Join thousands who see the difference.
          </h2>
          <p className="text-sm text-white/70 text-center max-w-sm mx-auto">
            Create your account for exclusive member pricing, order tracking, and free virtual try-on.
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

          <div className="mb-8">
            <h1 className="font-display text-3xl font-bold text-primary">Create your account</h1>
            <p className="mt-1.5 text-sm text-slate-light">
              Join SecondEye — it's free
            </p>
          </div>

          {/* Google OAuth button */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isGoogleLoading}
            className="flex w-full items-center justify-center gap-3 rounded-lg border border-neutral-300 bg-white px-4 py-3 text-sm font-medium text-slate transition-colors hover:bg-cream-light disabled:opacity-60"
          >
            {isGoogleLoading ? (
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            ) : (
              <GoogleIcon />
            )}
            Continue with Google
          </button>

          {/* Divider */}
          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-neutral-200" />
            <span className="text-xs font-medium text-neutral-400 uppercase tracking-wider">or</span>
            <div className="h-px flex-1 bg-neutral-200" />
          </div>

          {/* Error */}
          {error && (
            <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Full Name */}
            <div>
              <label className="block text-sm font-medium text-slate mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={formData.fullName}
                onChange={patch('fullName')}
                className="w-full rounded-lg border border-neutral-300 bg-white px-4 py-3 text-sm text-slate placeholder-neutral-400 transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                placeholder="e.g. Rahul Sharma"
              />
            </div>

            {/* Phone */}
            <div>
              <label className="block text-sm font-medium text-slate mb-1.5">
                Mobile Number *
              </label>
              <input
                type="tel"
                required
                value={formData.phone}
                onChange={patch('phone')}
                className="w-full rounded-lg border border-neutral-300 bg-white px-4 py-3 text-sm text-slate placeholder-neutral-400 transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                placeholder="e.g. 9876543210"
              />
            </div>

            {/* Email */}
            <div>
              <label className="block text-sm font-medium text-slate mb-1.5">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={patch('email')}
                className="w-full rounded-lg border border-neutral-300 bg-white px-4 py-3 text-sm text-slate placeholder-neutral-400 transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                placeholder="you@example.com"
              />
            </div>

            {/* Password */}
            <div>
              <label className="block text-sm font-medium text-slate mb-1.5">
                Password *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={formData.password}
                  onChange={patch('password')}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-4 py-3 pr-11 text-sm text-slate placeholder-neutral-400 transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  placeholder="Minimum 8 characters"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-primary transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3.5 text-sm font-bold uppercase tracking-wide text-white transition-colors hover:bg-primary-hover disabled:opacity-70"
            >
              {isLoading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Creating Account…
                </>
              ) : (
                'Create Account'
              )}
            </button>

            <p className="text-center text-xs text-neutral-400 pt-1">
              By creating an account, you agree to our{' '}
              <a href="#" className="text-primary hover:underline">Terms</a> and{' '}
              <a href="#" className="text-primary hover:underline">Privacy Policy</a>.
            </p>
          </form>

          <p className="mt-6 text-center text-sm text-neutral-500">
            Already have an account?{' '}
            <Link
              to={`/login?redirect=${encodeURIComponent(redirectTo)}`}
              className="font-semibold text-primary hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}