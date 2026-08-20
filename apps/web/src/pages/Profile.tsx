import { User, MapPin, Settings } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function Profile() {
  const { user } = useAuth();

  if (!user) return null; // Or redirect to login

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 lg:px-8 bg-surface min-h-screen">
      <h1 className="font-display text-3xl font-bold text-primary mb-8">My Account</h1>

      <div className="flex flex-col md:flex-row gap-8">
        {/* Sidebar */}
        <div className="w-full md:w-64 shrink-0 space-y-2">
          <button className="flex w-full items-center gap-3 rounded-lg bg-primary/10 px-4 py-3 text-sm font-bold text-primary">
            <User className="h-5 w-5" /> Personal Info
          </button>
          <button className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-neutral-600 hover:bg-white hover:text-primary transition-colors">
            <MapPin className="h-5 w-5" /> Saved Addresses
          </button>
          <button className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-neutral-600 hover:bg-white hover:text-primary transition-colors">
            <Settings className="h-5 w-5" /> Account Settings
          </button>
        </div>

        {/* Main Content */}
        <div className="flex-1 space-y-6">
          <div className="rounded-2xl border border-neutral-300/60 bg-white p-6 md:p-8 shadow-sm">
            <h2 className="text-xl font-bold text-neutral-900 mb-6 border-b border-neutral-300/40 pb-4">Personal Information</h2>
            
            <form className="space-y-5 max-w-lg">
              <div>
                <label className="block text-sm font-medium text-neutral-900 mb-1.5">Full Name</label>
                <input type="text" defaultValue={user.fullName} className="w-full rounded-md border border-neutral-300 p-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary" />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-900 mb-1.5">Email Address</label>
                <input type="email" defaultValue={user.email} disabled className="w-full rounded-md border border-neutral-300 p-2.5 text-sm bg-neutral-50 text-neutral-500 cursor-not-allowed" />
                <p className="text-xs text-neutral-500 mt-1">Email cannot be changed.</p>
              </div>
              <button type="submit" className="mt-4 rounded-md bg-primary px-8 py-3 text-sm font-bold text-white transition-colors hover:bg-primary-hover">
                SAVE CHANGES
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}