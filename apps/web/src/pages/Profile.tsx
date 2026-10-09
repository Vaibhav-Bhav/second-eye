import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { User, MapPin, Settings, CheckCircle2, FileText, AlertTriangle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SavedAddresses } from '../components/profile/SavedAddresses';
import { PrescriptionTab } from '../components/profile/PrescriptionTab';
import { apiClient } from '../lib/api-client';
import { toast } from 'sonner';

export default function Profile() {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'info' | 'addresses' | 'prescription' | 'settings'>('info');
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

  const [formData, setFormData] = useState({
    fullName: user?.fullName || user?.full_name || user?.name || '',
    phone: user?.phone || '',
    gender: user?.gender || '',
  });

  useEffect(() => {
    if (user) {
      setFormData({
        fullName: user.fullName || user.full_name || user.name || '',
        phone: user.phone || '',
        gender: user.gender || '',
      });
    }
  }, [user]);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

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
    if (!formData.fullName.trim()) {
      toast.error('Full name is required');
      return;
    }

    setIsUpdatingProfile(true);
    try {
      await apiClient.put('/profile', {
        fullName: formData.fullName.trim(),
        full_name: formData.fullName.trim(),
        phone: formData.phone.trim(),
        gender: formData.gender,
      });
      updateUser({
        ...user,
        fullName: formData.fullName.trim(),
        full_name: formData.fullName.trim(),
        name: formData.fullName.trim(),
        phone: formData.phone.trim(),
        gender: formData.gender,
      });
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

  const handleDeleteAccount = async () => {
    setIsDeletingAccount(true);
    try {
      await apiClient.delete('/auth/account');
      toast.success('Account deactivated successfully.');
      logout();
      navigate('/login');
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete account.');
      setIsDeletingAccount(false);
      setShowDeleteConfirm(false);
    }
  };

  const tabs: { id: 'info' | 'addresses' | 'prescription' | 'settings'; label: string; icon: typeof User }[] = [
    { id: 'info', label: 'Personal Info', icon: User },
    { id: 'addresses', label: 'Saved Addresses', icon: MapPin },
    { id: 'prescription', label: 'My Prescriptions', icon: FileText },
    { id: 'settings', label: 'Account Settings', icon: Settings },
  ];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 md:py-10 lg:px-8 bg-gray-50 min-h-screen">
      <h1 className="font-display text-2xl md:text-3xl font-bold text-[#3D0324] mb-4 md:mb-8">My Account</h1>

      {/* Mobile Horizontal Tabs */}
      <div className="md:hidden flex items-center gap-2 overflow-x-auto no-scrollbar pb-3 mb-4 border-b border-neutral-100">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`whitespace-nowrap px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              activeTab === tab.id
                ? 'bg-[#3B0B24] text-white shadow-xs'
                : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col md:flex-row gap-8">
        {/* Desktop Sidebar Tabs */}
        <div className="hidden md:flex flex-col space-y-1 w-64 shrink-0">
          {tabs.map((tab) => {
            const IconComp = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-bold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#3D0324]/10 text-[#3D0324]'
                    : 'text-gray-500 hover:bg-gray-100 hover:text-[#3D0324]'
                }`}
              >
                <IconComp className="h-5 w-5" /> {tab.label}
              </button>
            );
          })}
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
                    <input
                      name="fullName"
                      type="text"
                      value={formData.fullName}
                      onChange={e => setFormData(p => ({ ...p, fullName: e.target.value }))}
                      className="w-full rounded-md border border-gray-200 bg-gray-50 p-2.5 text-sm focus:border-[#5A0A2B] focus:outline-none focus:ring-1 focus:ring-[#5A0A2B]"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Phone Number</label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3 text-gray-500 text-sm border-r border-gray-200 pr-2">+91</span>
                      <input
                        name="phone"
                        type="tel"
                        value={formData.phone}
                        onChange={e => setFormData(p => ({ ...p, phone: e.target.value }))}
                        className="w-full rounded-md border border-gray-200 bg-gray-50 py-2.5 pl-14 pr-10 text-sm focus:border-[#5A0A2B] focus:outline-none focus:ring-1 focus:ring-[#5A0A2B]"
                      />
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
                    <select
                      name="gender"
                      value={formData.gender}
                      onChange={e => setFormData(p => ({ ...p, gender: e.target.value }))}
                      className="w-full rounded-md border border-gray-200 bg-gray-50 p-2.5 text-sm text-gray-700 focus:border-[#5A0A2B] focus:outline-none focus:ring-1 focus:ring-[#5A0A2B]"
                    >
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

                  <div className="pt-6 border-t border-gray-200">
                    <h3 className="font-bold text-red-600 mb-2">Danger Zone</h3>
                    <p className="text-sm text-neutral-500 mb-4">Once you delete your account, there is no going back. Please be certain.</p>
                    
                    {!showDeleteConfirm ? (
                      <button
                        type="button"
                        onClick={() => setShowDeleteConfirm(true)}
                        className="rounded-md border border-red-500 text-red-600 px-4 py-2 text-sm font-medium hover:bg-red-50 transition-colors"
                      >
                        Delete Account
                      </button>
                    ) : (
                      <div className="p-4 rounded-xl border border-red-200 bg-red-50/50 space-y-3 animate-in fade-in">
                        <div className="flex items-center gap-2 text-red-700 font-bold text-sm">
                          <AlertTriangle className="h-4 w-4" />
                          Are you sure you want to deactivate your account?
                        </div>
                        <p className="text-xs text-red-600">
                          This action will mark your account inactive and log you out immediately.
                        </p>
                        <div className="flex items-center gap-3 pt-1">
                          <button
                            type="button"
                            onClick={handleDeleteAccount}
                            disabled={isDeletingAccount}
                            className="rounded-md bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 transition-colors disabled:opacity-50"
                          >
                            {isDeletingAccount ? 'Deleting...' : 'Yes, Delete My Account'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowDeleteConfirm(false)}
                            disabled={isDeletingAccount}
                            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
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