import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Eye, EyeOff } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';

export default function Register() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login } = useAuth(); // Assuming we log them in immediately after registration

  const [formData, setFormData] = useState({
    fullName: '',
    phone: '',
    email: '',
    password: '',
  });
  
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const redirectTo = searchParams.get('redirect') || '/';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      // 1. Call your API to register the user
      await apiClient.post('/auth/register', formData);
      
      // 2. Automatically log them in
      if (login) {
        await login(formData.email, formData.password);
      }
      
      // 3. Redirect to wherever they were going (or home)
      navigate(redirectTo);
    } catch (err: any) {
      setError(err.message || 'Registration failed. This email might already be in use.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4 py-12 bg-gray-50">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
        
        <div className="mb-8 text-center">
          <h1 className="font-display text-3xl font-bold text-[#3D0324]">Create Account</h1>
          <p className="mt-2 text-sm text-neutral-600">
            Join SecondEye Opticals today.
          </p>
        </div>

        {error && (
          <div className="mb-6 rounded-lg bg-error-light border border-error/20 px-4 py-3 text-sm text-error">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-neutral-900 mb-1.5">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={formData.fullName}
              onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
              className="w-full rounded-md border border-gray-200 bg-gray-50 p-3 text-sm focus:border-[#3D0324] focus:outline-none focus:ring-1 focus:ring-[#3D0324]"
              placeholder="e.g. Rahul Sharma"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-900 mb-1.5">
              Mobile Number *
            </label>
            <input
              type="tel"
              required
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              className="w-full rounded-md border border-gray-200 bg-gray-50 p-3 text-sm focus:border-[#3D0324] focus:outline-none focus:ring-1 focus:ring-[#3D0324]"
              placeholder="e.g. 9876543210"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-900 mb-1.5">
              Email Address *
            </label>
            <input
              type="email"
              required
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="w-full rounded-md border border-gray-200 bg-gray-50 p-3 text-sm focus:border-[#3D0324] focus:outline-none focus:ring-1 focus:ring-[#3D0324]"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-900 mb-1.5">
              Password *
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="w-full rounded-md border border-gray-200 bg-gray-50 p-3 pr-10 text-sm focus:border-[#3D0324] focus:outline-none focus:ring-1 focus:ring-[#3D0324]"
                placeholder="Minimum 8 characters"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#3D0324]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="mt-6 flex w-full items-center justify-center rounded-md bg-[#3D0324] py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#2A0219] disabled:opacity-70"
          >
            {isLoading ? 'CREATING ACCOUNT...' : 'CREATE ACCOUNT'}
          </button>
        </form>

        <div className="mt-8 border-t border-gray-200 pt-6 text-center text-sm text-neutral-600">
          Already have an account?{' '}
          <Link to={`/login?redirect=${encodeURIComponent(redirectTo)}`} className="font-bold text-[#3D0324] hover:underline">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}