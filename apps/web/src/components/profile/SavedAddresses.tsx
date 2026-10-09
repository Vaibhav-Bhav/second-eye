import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { addressSchema } from '@secondeye/validation';
import type { z } from 'zod';
import { MapPin, Plus, Edit2, Trash2, Home, Briefcase, Map, ArrowLeft } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from 'sonner';

type AddressFormValues = z.infer<typeof addressSchema>;

// Need to map the DB row to our frontend type since we are bypassing the API
interface AddressRow {
  id: string;
  user_id: string;
  full_name: string;
  phone: string;
  address_line1: string;
  address_line2: string | null;
  city: string;
  state: string;
  pincode: string;
  address_type: 'Home' | 'Office' | 'Other';
  is_default: boolean;
}

export function SavedAddresses() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      addressType: 'Home',
      isDefault: false,
    },
  });

  const { data: addresses, isLoading } = useQuery({
    queryKey: ['addresses', user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('addresses')
        .select('*')
        .eq('user_id', user.id)
        .order('is_default', { ascending: false });
        
      if (error) throw error;
      return data as AddressRow[];
    },
    enabled: !!user,
  });

  const addMutation = useMutation({
    mutationFn: async (values: AddressFormValues) => {
      if (!user?.id) throw new Error('User not authenticated. Please log in again.');
      
      // If this is the first address, make it default automatically
      const isFirst = !addresses || addresses.length === 0;
      const shouldBeDefault = Boolean(values.isDefault || isFirst);

      if (shouldBeDefault && addresses && addresses.length > 0) {
        // Unset other defaults
        const { error: unsetErr } = await supabase
          .from('addresses')
          .update({ is_default: false })
          .eq('user_id', user.id);
        if (unsetErr) console.warn('Unset default address warning:', unsetErr);
      }

      const { data, error } = await supabase
        .from('addresses')
        .insert({
          user_id: user.id,
          full_name: values.fullName,
          phone: values.phone,
          address_line1: values.addressLine1,
          address_line2: values.addressLine2 || null,
          city: values.city,
          state: values.state,
          pincode: values.pincode,
          address_type: values.addressType,
          is_default: shouldBeDefault,
        })
        .select()
        .single();

      if (error) {
        console.error('[SavedAddresses] Insert error:', error);
        throw new Error(error.message || 'Failed to save address to database');
      }
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['addresses', user?.id] });
      setIsAdding(false);
      reset();
      toast.success('Address saved successfully!');
    },
    onError: (error: any) => {
      console.error('[SavedAddresses] Save failed:', error);
      toast.error(error?.message || 'Failed to save address. Please check all required fields.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('addresses').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['addresses', user?.id] });
      toast.success('Address removed');
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to delete address');
    },
  });

  const setAsDefaultMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!user) return;
      // First, unset all
      const { error: unsetErr } = await supabase.from('addresses').update({ is_default: false }).eq('user_id', user.id);
      if (unsetErr) console.warn('Unset default address warning:', unsetErr);
      // Then set the selected one
      const { error } = await supabase.from('addresses').update({ is_default: true }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['addresses', user?.id] });
      toast.success('Default address updated');
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (values: AddressFormValues) => {
      if (!user || !editingId) throw new Error('Not authenticated or no address selected');
      
      const shouldBeDefault = values.isDefault;
      if (shouldBeDefault) {
        const { error: unsetErr } = await supabase.from('addresses').update({ is_default: false }).eq('user_id', user.id);
        if (unsetErr) console.warn('Unset default address warning:', unsetErr);
      }

      const { data, error } = await supabase
        .from('addresses')
        .update({
          full_name: values.fullName,
          phone: values.phone,
          address_line1: values.addressLine1,
          address_line2: values.addressLine2 || null,
          city: values.city,
          state: values.state,
          pincode: values.pincode,
          address_type: values.addressType,
          is_default: shouldBeDefault,
        })
        .eq('id', editingId)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['addresses', user?.id] });
      setIsAdding(false);
      setEditingId(null);
      reset();
      toast.success('Address updated successfully!');
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to update address');
    },
  });

  const onSubmit = (values: AddressFormValues) => {
    if (editingId) {
      updateMutation.mutate(values);
    } else {
      addMutation.mutate(values);
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'Home': return <Home className="h-4 w-4" />;
      case 'Office': return <Briefcase className="h-4 w-4" />;
      default: return <Map className="h-4 w-4" />;
    }
  };

  if (isLoading) {
    return <div className="h-48 animate-pulse rounded-xl bg-neutral-100" />;
  }

  return (
    <div className="space-y-6">
      {/* Top Row: Title + Compact Button */}
      <div className="flex items-center justify-between gap-3 mb-1.5">
        <h2 className="font-serif text-lg md:text-xl font-bold text-[#3B0B24]">
          Saved Addresses
        </h2>
        {!isAdding && (
          <button 
            onClick={() => setIsAdding(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#3B0B24] text-white hover:bg-[#2D061A] transition-colors shrink-0 shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add New</span>
          </button>
        )}
      </div>

      {/* Full Width Subtitle */}
      <p className="text-xs text-neutral-500 mb-5 leading-relaxed">
        Manage your saved shipping and billing addresses for faster checkout.
      </p>

      {isAdding && (
        <div className="animate-in fade-in slide-in-from-top-4">
          <div className="mb-6">
            <button 
              onClick={() => { setIsAdding(false); setEditingId(null); reset(); }}
              className="flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to list</span>
            </button>
          </div>
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-6">
            <h3 className="font-bold text-lg text-neutral-900 mb-6">{editingId ? 'Edit Address' : 'Add New Address'}</h3>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Full Name</label>
                <input 
                  {...register('fullName')} 
                  className="w-full bg-white border border-gray-300 rounded-md p-2.5 text-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none" 
                  placeholder="John Doe"
                />
                {errors.fullName && <p className="text-xs text-error mt-1">{errors.fullName.message}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Phone Number</label>
                <input 
                  {...register('phone')} 
                  className="w-full bg-white border border-gray-300 rounded-md p-2.5 text-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none" 
                  placeholder="9876543210"
                />
                {errors.phone && <p className="text-xs text-error mt-1">{errors.phone.message}</p>}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1">Address Line 1</label>
              <input 
                {...register('addressLine1')} 
                className="w-full bg-white border border-gray-300 rounded-md p-2.5 text-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none" 
                placeholder="Flat/House No, Building, Street"
              />
              {errors.addressLine1 && <p className="text-xs text-error mt-1">{errors.addressLine1.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1">Address Line 2 (Optional)</label>
              <input 
                {...register('addressLine2')} 
                className="w-full bg-white border border-gray-300 rounded-md p-2.5 text-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none" 
                placeholder="Landmark, Area, etc."
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">City</label>
                <input 
                  {...register('city')} 
                  className="w-full bg-white border border-gray-300 rounded-md p-2.5 text-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none" 
                />
                {errors.city && <p className="text-xs text-error mt-1">{errors.city.message}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">State</label>
                <input 
                  {...register('state')} 
                  className="w-full bg-white border border-gray-300 rounded-md p-2.5 text-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none" 
                />
                {errors.state && <p className="text-xs text-error mt-1">{errors.state.message}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Pincode</label>
                <input 
                  {...register('pincode')} 
                  className="w-full bg-white border border-gray-300 rounded-md p-2.5 text-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none" 
                />
                {errors.pincode && <p className="text-xs text-error mt-1">{errors.pincode.message}</p>}
              </div>
            </div>

            <div className="flex gap-4 items-center pt-2">
              <label className="block text-sm font-medium text-neutral-700">Save As:</label>
              <div className="flex gap-3">
                {['Home', 'Office', 'Other'].map(type => (
                  <label key={type} className="flex items-center gap-1.5 text-sm cursor-pointer">
                    <input type="radio" value={type} {...register('addressType')} className="text-primary focus:ring-primary" />
                    {type}
                  </label>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <input type="checkbox" id="isDefault" {...register('isDefault')} className="rounded text-primary focus:ring-primary h-4 w-4" />
              <label htmlFor="isDefault" className="text-sm text-neutral-700 cursor-pointer">Make this my default address</label>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-cream-border">
              <button 
                type="button" 
                onClick={() => { setIsAdding(false); setEditingId(null); reset(); }}
                className="px-6 py-2.5 text-sm font-bold text-neutral-600 hover:bg-neutral-200 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                disabled={isSubmitting}
                className="px-6 py-2.5 text-sm font-bold text-white bg-primary hover:bg-primary-hover rounded-lg transition-colors disabled:opacity-50"
              >
                {isSubmitting ? 'Saving...' : 'Save Address'}
              </button>
            </div>
          </form>
          </div>
        </div>
      )}

      {!isAdding && (!addresses || addresses.length === 0) && (
        <div className="flex flex-col items-center justify-center h-64 bg-cream-light rounded-xl border-2 border-dashed border-cream-border text-neutral-500">
          <MapPin className="h-12 w-12 mb-4 text-neutral-300" />
          <p className="text-lg font-medium text-neutral-900 mb-2">No Saved Addresses</p>
          <p className="text-sm mb-6 text-center max-w-sm">You haven't added any addresses yet. Add a delivery address to make checkout faster.</p>
          <button 
            onClick={() => setIsAdding(true)}
            className="flex items-center gap-2 text-sm font-bold text-white bg-primary hover:bg-primary-hover transition-colors px-6 py-2.5 rounded-full shadow-md"
          >
            <Plus className="h-4 w-4" /> Add Address
          </button>
        </div>
      )}

      {!isAdding && addresses && addresses.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((address) => (
            <div
              key={address.id}
              className={`p-4 md:p-5 rounded-xl border ${
                address.is_default
                  ? 'border-[#3B0B24]/40 bg-[#3B0B24]/5 shadow-xs'
                  : 'border-neutral-200/80 bg-white shadow-xs'
              } relative hover:shadow-sm transition-shadow flex flex-col justify-between`}
            >
              {/* Top row: Address Name + Type badge on the left; DEFAULT badge pinned to the right */}
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 bg-neutral-100 text-neutral-600 rounded-md shrink-0">
                    {getIcon(address.address_type)}
                  </div>
                  <h3 className="font-bold text-sm text-neutral-900 truncate">{address.full_name}</h3>
                  <span className="px-2 py-0.5 bg-neutral-100 text-neutral-600 text-[11px] font-semibold rounded-md shrink-0">
                    {address.address_type}
                  </span>
                </div>
                {address.is_default && (
                  <span className="bg-[#3B0B24] text-white text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0">
                    Default
                  </span>
                )}
              </div>

              {/* Middle: Address lines in text-xs text-neutral-600 leading-relaxed */}
              <div className="text-xs text-neutral-600 leading-relaxed space-y-0.5 mb-3">
                <p>{address.address_line1}</p>
                {address.address_line2 && <p>{address.address_line2}</p>}
                <p>{address.city}, {address.state} - {address.pincode}</p>
              </div>

              {/* Bottom: Phone number + horizontal separator + Edit and Delete action buttons with proper spacing */}
              <div className="pt-2.5 border-t border-neutral-100 mt-auto">
                <p className="text-xs font-medium text-neutral-700 mb-2.5">
                  <span className="text-neutral-400">Phone: </span>{address.phone}
                </p>
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-neutral-100">
                  <div className="flex items-center gap-4">
                    <button 
                      onClick={() => {
                        setEditingId(address.id);
                        reset({
                          fullName: address.full_name,
                          phone: address.phone,
                          addressLine1: address.address_line1,
                          addressLine2: address.address_line2 || '',
                          city: address.city,
                          state: address.state,
                          pincode: address.pincode,
                          addressType: address.address_type as 'Home' | 'Office' | 'Other',
                          isDefault: address.is_default,
                        });
                        setIsAdding(true);
                      }}
                      className="flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-[#3B0B24] transition-colors"
                    >
                      <Edit2 className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button 
                      onClick={() => {
                        if (confirm('Are you sure you want to delete this address?')) {
                          deleteMutation.mutate(address.id);
                        }
                      }}
                      className="flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-red-600 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                  
                  {!address.is_default && (
                    <button 
                      onClick={() => setAsDefaultMutation.mutate(address.id)}
                      className="text-xs font-semibold text-[#3B0B24] hover:underline transition-colors"
                    >
                      Set as Default
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
