import { useState } from 'react';
import { User, MapPin, Settings } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SavedAddresses } from '../components/profile/SavedAddresses';

export default function Profile() {
  const { user, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'info' | 'addresses' | 'settings'>('info');
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

  if (!user) return null; // Or redirect to login

  const handleUpdateProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const fullName = formData.get('fullName') as string;

    if (!fullName || fullName === user.fullName) return;

    setIsUpdatingProfile(true);
    try {
      const { supabase } = await import('../lib/supabase');
      const { error } = await supabase
        .from('users')
        .update({ full_name: fullName })
        .eq('id', user.id);

      if (error) throw error;
      
      updateUser({ fullName });
      const { toast } = await import('sonner');
      toast.success('Profile updated successfully');
    } catch (err: any) {
      const { toast } = await import('sonner');
      toast.error(err.message || 'Failed to update profile');
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 lg:px-8 bg-cream-light min-h-screen">
      <h1 className="font-display text-3xl font-bold text-primary mb-8">My Account</h1>

      <div className="flex flex-col md:flex-row gap-8">
        {/* Sidebar */}
        <div className="w-full md:w-64 shrink-0 space-y-2">
          <button 
            onClick={() => setActiveTab('info')}
            className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-bold transition-colors ${activeTab === 'info' ? 'bg-primary/10 text-primary' : 'text-neutral-600 hover:bg-cream-hover hover:text-primary'}`}
          >
            <User className="h-5 w-5" /> Personal Info
          </button>
          <button 
            onClick={() => setActiveTab('addresses')}
            className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-bold transition-colors ${activeTab === 'addresses' ? 'bg-primary/10 text-primary' : 'text-neutral-600 hover:bg-cream-hover hover:text-primary'}`}
          >
            <MapPin className="h-5 w-5" /> Saved Addresses
          </button>
          <button 
            onClick={() => setActiveTab('settings')}
            className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-bold transition-colors ${activeTab === 'settings' ? 'bg-primary/10 text-primary' : 'text-neutral-600 hover:bg-cream-hover hover:text-primary'}`}
          >
            <Settings className="h-5 w-5" /> Account Settings
          </button>
        </div>

        {/* Main Content */}
        <div className="flex-1 space-y-6">
          <div className="rounded-2xl border border-cream-border bg-cream-surface p-6 md:p-8 shadow-sm min-h-[400px]">
            {activeTab === 'info' && (
              <>
                <h2 className="text-xl font-bold text-neutral-900 mb-6 border-b border-cream-border pb-4">Personal Information</h2>
                <form className="space-y-5 max-w-lg" onSubmit={handleUpdateProfile}>
                  <div>
                    <label className="block text-sm font-medium text-neutral-900 mb-1.5">Full Name</label>
                    <input name="fullName" type="text" defaultValue={user.fullName} className="w-full rounded-md border border-cream-border bg-cream-input p-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-neutral-900 mb-1.5">Email Address</label>
                    <input type="email" defaultValue={user.email} disabled className="w-full rounded-md border border-cream-border p-2.5 text-sm bg-cream-light text-neutral-500 cursor-not-allowed" />
                    <p className="text-xs text-neutral-500 mt-1">Email cannot be changed.</p>
                  </div>
                  <button type="submit" disabled={isUpdatingProfile} className="mt-4 rounded-md bg-primary px-8 py-3 text-sm font-bold text-white transition-colors hover:bg-primary-hover disabled:opacity-50">
                    {isUpdatingProfile ? 'SAVING...' : 'SAVE CHANGES'}
                  </button>
                </form>
              </>
            )}

            {activeTab === 'addresses' && (
              <SavedAddresses />
            )}

            {activeTab === 'settings' && (
              <>
                <h2 className="text-xl font-bold text-neutral-900 mb-6 border-b border-cream-border pb-4">Account Settings</h2>
                <div className="space-y-6 max-w-lg">
                  <div>
                    <h3 className="font-bold text-neutral-900 mb-2">Change Password</h3>
                    <button className="rounded-md border border-cream-border bg-cream-surface px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-cream-hover">
                      Send Reset Link
                    </button>
                  </div>
                  <div className="pt-4 border-t border-cream-border">
                    <h3 className="font-bold text-error mb-2">Danger Zone</h3>
                    <p className="text-sm text-neutral-500 mb-4">Once you delete your account, there is no going back. Please be certain.</p>
                    <button className="rounded-md border border-error text-error px-4 py-2 text-sm font-medium hover:bg-error hover:text-white transition-colors">
                      Delete Account
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}