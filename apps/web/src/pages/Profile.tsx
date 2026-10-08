import { useState } from 'react';
import { User, MapPin, Settings, CheckCircle2, FileText } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SavedAddresses } from '../components/profile/SavedAddresses';
import { PrescriptionTab } from '../components/profile/PrescriptionTab';
import { apiClient } from '../lib/api-client';
import { toast } from 'sonner';

export default function Profile() {
  const { user, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'info' | 'addresses' | 'prescription' | 'settings'>('info');
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  if (!user) return null; // Or redirect to login

  const getInitials = (name?: string) => {
    const safeName = (name || user?.fullName || user?.full_name || user?.name || user?.email || '').trim();
    if (!safeName) return 'U';
    const words = safeName.split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'U';
    if (words.length === 1) return (words[0] || '').charAt(0).toUpperCase();
    return ((words[0] || '').charAt(0) + (words[words.length - 1] || '').charAt(0)).toUpperCase();
  };

  const handleUpdateProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const fullName = formData.get('fullName') as string;
    const phone = formData.get('phone') as string;
    const gender = formData.get('gender') as string;

    if (!fullName) return;

    setIsUpdatingProfile(true);
    try {
      await apiClient.put('/profile', { fullName, phone, gender });
      updateUser({ ...user, fullName });
      toast.success('Profile updated successfully');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update profile');
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handlePasswordUpdate = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      return toast.error('Please fill out all password fields');
    }
    if (newPassword !== confirmPassword) {
      return toast.error('New passwords do not match');
    }

    setIsUpdatingPassword(true);
    try {
      await apiClient.post('/auth/change-password', { currentPassword, newPassword });
      toast.success('Password updated successfully');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update password');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 lg:px-8 bg-gray-50 min-h-screen">
      <h1 className="font-display text-3xl font-bold text-[#3D0324] mb-8">My Account</h1>

      <div className="flex flex-col md:flex-row gap-8">
        {/* Sidebar */}
        <div className="w-full md:w-64 shrink-0 space-y-2">
          <button
            onClick={() => setActiveTab('info')}
            className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-bold transition-colors ${activeTab === 'info' ? 'bg-[#3D0324]/10 text-[#3D0324]' : 'text-gray-500 hover:bg-gray-100 hover:text-[#3D0324]'}`}
          >
            <User className="h-5 w-5" /> Personal Info
          </button>
          <button
            onClick={() => setActiveTab('addresses')}
            className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-bold transition-colors ${activeTab === 'addresses' ? 'bg-[#3D0324]/10 text-[#3D0324]' : 'text-gray-500 hover:bg-gray-100 hover:text-[#3D0324]'}`}
          >
            <MapPin className="h-5 w-5" /> Saved Addresses
          </button>
          <button
            onClick={() => setActiveTab('prescription')}
            className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-bold transition-colors ${activeTab === 'prescription' ? 'bg-[#3D0324]/10 text-[#3D0324]' : 'text-gray-500 hover:bg-gray-100 hover:text-[#3D0324]'}`}
          >
            <FileText className="h-5 w-5" /> My Prescriptions
          </button>
          <button
            onClick={() => setActiveTab('settings')}
            className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-bold transition-colors ${activeTab === 'settings' ? 'bg-[#3D0324]/10 text-[#3D0324]' : 'text-gray-500 hover:bg-gray-100 hover:text-[#3D0324]'}`}
          >
            <Settings className="h-5 w-5" /> Account Settings
          </button>
        </div>

        {/* Main Content */}
        <div className="flex-1 space-y-6">
          <div className="rounded-2xl border border-gray-200 bg-white p-6 md:p-8 shadow-sm min-h-[400px]">
            {activeTab === 'info' && (
              <>
                <h2 className="text-xl font-bold text-gray-900 mb-6 border-b border-gray-100 pb-4">Personal Information</h2>
                <form className="space-y-5 max-w-lg" onSubmit={handleUpdateProfile}>
                  <div className="flex items-center gap-6 mb-6">
                    <div className="relative h-20 w-20 rounded-full bg-gray-200 border-2 border-white shadow-sm flex items-center justify-center">
                      <span className="text-2xl font-bold text-gray-500">{getInitials(user?.fullName || user?.full_name || user?.name)}</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Full Name</label>
                    <input name="fullName" type="text" defaultValue={user?.fullName || user?.full_name || user?.name || ''} className="w-full rounded-md border border-gray-200 bg-gray-50 p-2.5 text-sm focus:border-[#5A0A2B] focus:outline-none focus:ring-1 focus:ring-[#5A0A2B]" />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Phone Number</label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3 text-gray-500 text-sm border-r border-gray-200 pr-2">+91</span>
                      <input name="phone" type="tel" defaultValue={user.phone || ''} className="w-full rounded-md border border-gray-200 bg-gray-50 py-2.5 pl-14 pr-10 text-sm focus:border-[#5A0A2B] focus:outline-none focus:ring-1 focus:ring-[#5A0A2B]" />
                      <div className="absolute right-3 flex items-center">
                        <CheckCircle2 className="h-4 w-4 text-green-500" />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Email Address</label>
                    <input type="email" defaultValue={user.email} disabled className="w-full rounded-md border border-gray-100 p-2.5 text-sm bg-gray-100 text-gray-400 cursor-not-allowed focus:outline-none" />
                    <p className="text-xs text-gray-400 mt-1">Email cannot be changed.</p>
                  </div>

                  <div className="max-w-[50%]">
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Gender</label>
                    <select name="gender" defaultValue={user.gender || ''} className="w-full rounded-md border border-gray-200 bg-gray-50 p-2.5 text-sm text-gray-700 focus:border-[#5A0A2B] focus:outline-none focus:ring-1 focus:ring-[#5A0A2B]">
                      <option value="">Select Gender</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <button type="submit" disabled={isUpdatingProfile} className="mt-6 rounded-md bg-[#5A0A2B] px-8 py-3 text-sm font-bold text-white transition-colors hover:bg-[#3D0324] disabled:opacity-50">
                    {isUpdatingProfile ? 'SAVING...' : 'SAVE CHANGES'}
                  </button>
                </form>
              </>
            )}

            {activeTab === 'addresses' && (
              <SavedAddresses />
            )}

            {activeTab === 'prescription' && (
              <PrescriptionTab />
            )}

            {activeTab === 'settings' && (
              <>
                <h2 className="text-xl font-bold text-gray-900 mb-6 border-b border-gray-100 pb-4">Account Settings</h2>
                <div className="space-y-8 max-w-lg">
                  <div>
                    <h3 className="font-bold text-gray-900 mb-4">Change Password</h3>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Current Password</label>
                        <input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="••••••••" className="w-full rounded-md border border-gray-200 bg-gray-50 p-2.5 text-sm focus:border-[#5A0A2B] focus:outline-none focus:ring-1 focus:ring-[#5A0A2B]" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">New Password</label>
                        <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="••••••••" className="w-full rounded-md border border-gray-200 bg-gray-50 p-2.5 text-sm focus:border-[#5A0A2B] focus:outline-none focus:ring-1 focus:ring-[#5A0A2B]" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Confirm New Password</label>
                        <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="••••••••" className="w-full rounded-md border border-gray-200 bg-gray-50 p-2.5 text-sm focus:border-[#5A0A2B] focus:outline-none focus:ring-1 focus:ring-[#5A0A2B]" />
                      </div>
                      <button type="button" onClick={handlePasswordUpdate} disabled={isUpdatingPassword} className="mt-2 rounded-md bg-[#5A0A2B] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#3D0324] disabled:opacity-50">
                        {isUpdatingPassword ? 'Updating...' : 'Update Password'}
                      </button>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-gray-200">
                    <h3 className="font-bold text-gray-900 mb-4">Communication Preferences</h3>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium text-gray-900">Order Updates via SMS</p>
                          <p className="text-xs text-gray-500">Receive tracking links on your phone</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" className="sr-only peer" defaultChecked />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#5A0A2B]"></div>
                        </label>
                      </div>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium text-gray-900">Promotional Emails</p>
                          <p className="text-xs text-gray-500">Exclusive offers and new arrivals</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" className="sr-only peer" />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#5A0A2B]"></div>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="pt-6 border-t border-gray-200">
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