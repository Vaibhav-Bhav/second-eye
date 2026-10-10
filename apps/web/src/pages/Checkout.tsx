import { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, MapPin, CreditCard, Trash2, Plus, ChevronRight, Loader2, Check, Home, Briefcase, Map, Glasses } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { supabase } from '../lib/supabase';
import { apiClient } from '../lib/api-client';
import { formatCurrencyINR } from '@secondeye/utils';
import { toast } from 'sonner';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { addressSchema } from '@secondeye/validation';
import type { z } from 'zod';

type AddressFormValues = z.infer<typeof addressSchema>;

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

interface CartItemJoined {
  id: string;
  variant_id: string;
  lens_type_id: string | null;
  lens_package_id: string | null;
  prescription: any;
  quantity: number;
  product_variants: {
    id: string;
    color: string;
    selling_price: number;
    mrp: number;
    sku: string;
    products: {
      id: string;
      product_name: string;
      frame_shape: string;
    };
    product_images: {
      image_url: string;
      is_primary: boolean;
    }[];
  };
  lens_options: { id: string; lens_name: string; additional_price: number } | null;
  lens_packages: { id: string; name: string; price: number } | null;
}

const ProductImageWithFallback = ({ src, alt, className = "w-12 h-12" }: { src?: string; alt?: string; className?: string }) => {
  const [imgError, setImgError] = useState(false);

  if (!src || imgError) {
    return (
      <div className={`${className} rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center text-[#3B0B24] shrink-0`}>
        <Glasses className="w-6 h-6 opacity-60" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || 'Product'}
      className={`${className} rounded-lg object-cover border border-gray-100 shrink-0`}
      onError={() => setImgError(true)}
    />
  );
};

export default function Checkout() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { items: cartItems, isLoading: cartLoading, removeItem, clearCart, inclusiveTotal, baseTotal, gstAmount } = useCart();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'online' | 'cod'>('online');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [isCheckingCoupon, setIsCheckingCoupon] = useState(false);

  useEffect(() => {
    const scriptSrc = 'https://checkout.razorpay.com/v1/checkout.js';
    if (!document.querySelector(`script[src="${scriptSrc}"]`)) {
      const script = document.createElement('script');
      script.src = scriptSrc;
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: { addressType: 'Home', isDefault: false },
  });

  // ── Fetch saved addresses ──
  const { data: addresses = [], isLoading: addressLoading } = useQuery({
    queryKey: ['addresses', user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('addresses')
        .select('*')
        .eq('user_id', user.id)
        .order('is_default', { ascending: false });

      if (error) throw error;

      const rows = data as AddressRow[];
      // Auto-select default address
      if (!selectedAddressId) {
        const def = rows.find(a => a.is_default);
        if (def) setSelectedAddressId(def.id);
      }
      return rows;
    },
    enabled: !!user,
  });

  // ── Coupon Verification & Application ──
  const handleApplyCoupon = async (codeToApply?: string) => {
    const rawCode = (codeToApply || couponInput).trim().toUpperCase();
    if (!rawCode) {
      toast.error('Please enter a coupon code.');
      return;
    }

    setIsCheckingCoupon(true);
    try {
      // Check offers table in Supabase
      const { data: offerRecord, error: offerError } = await supabase
        .from('offers')
        .select('*')
        .ilike('offer_name', rawCode)
        .eq('is_active', true)
        .maybeSingle();

      if (offerError) {
        console.warn('Coupon lookup warning:', offerError);
      }

      const matchedName = offerRecord?.offer_name?.toUpperCase() || rawCode;

      if (matchedName === 'NAVRATRI') {
        const hasLens = cartItems.some(
          (item) => Boolean(item.lensPackage?.id || item.lensPackageId || item.lensOption)
        );
        if (!hasLens) {
          toast.error('Navratri Free Frame offer applies only when lens protection is added.');
          return;
        }
        setAppliedCoupon('NAVRATRI');
        toast.success('Navratri offer applied! Frame price discounted to ₹0.');
        return;
      }

      if (matchedName === 'DIWALI') {
        const totalFrames = cartItems.reduce((sum, item) => sum + (item.quantity || 1), 0);
        if (totalFrames < 2) {
          toast.error('Diwali BOGO offer applies when purchasing 2 or more frames.');
          return;
        }
        setAppliedCoupon('DIWALI');
        toast.success('Diwali BOGO applied! Lowest priced frame is free.');
        return;
      }

      if (offerRecord) {
        setAppliedCoupon(offerRecord.offer_name.toUpperCase());
        toast.success(`Coupon ${offerRecord.offer_name} applied!`);
        return;
      }

      toast.error('Invalid or expired coupon code.');
    } catch (err: any) {
      if (rawCode === 'NAVRATRI') {
        const hasLens = cartItems.some(
          (item) => Boolean(item.lensPackage?.id || item.lensPackageId || item.lensOption)
        );
        if (!hasLens) {
          toast.error('Navratri Free Frame offer applies only when lens protection is added.');
          return;
        }
        setAppliedCoupon('NAVRATRI');
        toast.success('Navratri offer applied! Frame price discounted to ₹0.');
        return;
      }
      if (rawCode === 'DIWALI') {
        const totalFrames = cartItems.reduce((sum, item) => sum + (item.quantity || 1), 0);
        if (totalFrames < 2) {
          toast.error('Diwali BOGO offer applies when purchasing 2 or more frames.');
          return;
        }
        setAppliedCoupon('DIWALI');
        toast.success('Diwali BOGO applied! Lowest priced frame is free.');
        return;
      }
      toast.error('Invalid or expired coupon code.');
    } finally {
      setIsCheckingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    toast.info('Coupon removed.');
  };

  // ── Discount Calculations ──
  const couponDiscount = useMemo(() => {
    if (!appliedCoupon) return 0;

    if (appliedCoupon === 'NAVRATRI') {
      let discount = 0;
      for (const item of cartItems) {
        const hasLens = Boolean(item.lensPackage?.id || item.lensPackageId || item.lensOption);
        if (hasLens) {
          const framePrice = item.variant?.sellingPrice ?? 0;
          discount += framePrice * item.quantity;
        }
      }
      return discount;
    }

    if (appliedCoupon === 'DIWALI') {
      const framePrices: number[] = [];
      for (const item of cartItems) {
        const p = item.variant?.sellingPrice ?? 0;
        for (let q = 0; q < item.quantity; q++) {
          framePrices.push(p);
        }
      }
      if (framePrices.length >= 2) {
        framePrices.sort((a, b) => a - b);
        const freeCount = Math.floor(framePrices.length / 2);
        return framePrices.slice(0, freeCount).reduce((sum, p) => sum + p, 0);
      }
    }

    return 0;
  }, [appliedCoupon, cartItems]);

  const payableTotal = Math.max(0, inclusiveTotal - couponDiscount);
  const payableBaseTotal = payableTotal / 1.05;
  const payableGstAmount = payableTotal - payableBaseTotal;

  // ── Remove cart item ──
  const handleRemoveItem = async (cartId: string) => {
    removeItem(cartId);
  };

  // ── Add new address ──
  const handleAddAddress = async (data: AddressFormValues) => {
    if (!user) return;
    const { error } = await supabase.from('addresses').insert({
      user_id: user.id,
      full_name: data.fullName,
      phone: data.phone,
      address_line1: data.addressLine1,
      address_line2: data.addressLine2 || null,
      city: data.city,
      state: data.state,
      pincode: data.pincode,
      address_type: data.addressType,
      is_default: data.isDefault || false,
    });

    if (error) {
      toast.error(error.message);
      return;
    }

    queryClient.invalidateQueries({ queryKey: ['addresses'] });
    toast.success('Address saved!');
    reset();
    setShowAddForm(false);
  };

  // ── Pay with Razorpay ──
  const handlePayment = async () => {
    if (!selectedAddressId) {
      toast.error('Please select a delivery address.');
      return;
    }
    if (cartItems.length === 0) {
      toast.error('Your cart is empty.');
      return;
    }

    setIsPaying(true);
    try {
      // 1. Create Razorpay order on backend
      const rawRes = await apiClient.post<any>(
        '/payments/razorpay/order',
        { coupon_code: appliedCoupon, address_id: selectedAddressId }
      );
      const orderResponse = {
        data: rawRes?.data || rawRes,
      };

      const selectedAddress = addresses.find(a => a.id === selectedAddressId);

      // 2. Open Razorpay checkout modal
      const options = {
        key: orderResponse.data.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: orderResponse.data.amount,
        currency: orderResponse.data.currency || 'INR',
        name: 'SecondEye Opticals',
        description: 'Eyewear Purchase',
        order_id: orderResponse.data.orderId || orderResponse.data.razorpayOrderId,
        handler: async (response: any) => {
          try {
            const verifyRes: any = await apiClient.post('/orders/razorpay/verify', {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              address_id: selectedAddressId,
              coupon_code: appliedCoupon,
              order_id: orderResponse.data.order?.id || orderResponse.data.orderId,
            });
            clearCart();
            queryClient.invalidateQueries({ queryKey: ['cart-items'] });
            // Use internal DB order ID or order number, NEVER razorpay_order_id
            const targetOrderId = 
              verifyRes?.data?.orderNumber || 
              verifyRes?.data?.orderId || 
              verifyRes?.data?.order?.order_number || 
              verifyRes?.data?.order?.id || 
              verifyRes?.orderNumber || 
              verifyRes?.orderId ||
              orderResponse.data.order?.order_number ||
              orderResponse.data.order?.id;
            navigate(`/order-success/${targetOrderId}`);
          } catch (verifyErr: any) {
            console.error('Payment verification failed:', verifyErr);
            toast.error(verifyErr.message || 'Payment verification failed.');
          }
        },
        prefill: {
          name: (selectedAddress as any)?.name || selectedAddress?.full_name || user?.full_name || user?.fullName,
          contact: selectedAddress?.phone || user?.phone,
          email: user?.email,
        },
        theme: { color: '#3B0B24' },
        modal: {
          ondismiss: () => {
            setIsPaying(false);
            toast.info('Payment cancelled.');
          },
        },
      };

      const razorpay = new (window as any).Razorpay(options);
      razorpay.on('payment.failed', (err: any) => {
        console.error('Payment failed:', err);
        alert('Payment Failed: ' + (err.error?.description || 'Transaction declined'));
        setIsPaying(false);
      });
      razorpay.open();
    } catch (err: any) {
      console.error('Razorpay order init error:', err);
      if (err.message?.includes('Cart is empty') || err.error?.code === 'EMPTY_CART' || err.status === 400) {
        clearCart();
        toast.error('Your cart is empty or out of sync. Please add items again.');
      } else {
        toast.error(err.message || 'Failed to initiate payment.');
      }
    } finally {
      setIsPaying(false);
    }
  };

  // ── Unified Place Order Handler (Razorpay Online vs Cash on Delivery) ──
  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      toast.error('Please select a delivery address.');
      return;
    }
    if (cartItems.length === 0) {
      toast.error('Your cart is empty.');
      return;
    }

    if (paymentMethod === 'online') {
      handlePayment();
    } else {
      setIsPaying(true);
      try {
        const res: any = await apiClient.post('/payments/cod/order', {
          address_id: selectedAddressId,
          coupon_code: appliedCoupon,
        });

        clearCart();
        queryClient.invalidateQueries({ queryKey: ['cart-items'] });
        toast.success('Order placed successfully with Cash on Delivery!');
        navigate(`/order-success/${res.orderId || res.data?.orderId}`);
      } catch (err: any) {
        console.error('COD Order Placement error:', err);
        toast.error(err.message || 'Failed to place COD order.');
      } finally {
        setIsPaying(false);
      }
    }
  };

  const addressIcon = (type: string) => {
    if (type === 'Home') return <Home className="h-4 w-4" />;
    if (type === 'Office') return <Briefcase className="h-4 w-4" />;
    return <Map className="h-4 w-4" />;
  };

  // ── Guard ──
  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-primary mb-4">Please Sign In</h1>
        <p className="text-neutral-600 mb-8">You need to be logged in to checkout.</p>
        <Link to="/login?redirect=/checkout" className="btn-primary px-8">SIGN IN</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 lg:px-8 bg-gray-50 min-h-[70vh]">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="font-display text-3xl font-bold text-primary">Secure Checkout</h1>
        <div className="flex items-center gap-2 text-sm text-success font-medium">
          <ShieldCheck className="h-5 w-5" />
          <span>100% Secure</span>
        </div>
      </div>

      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        {/* Left Column */}
        <div className="flex-1 space-y-6">

          {/* STEP 1: Cart Review */}
          <div className={`rounded-2xl border bg-white overflow-hidden transition-colors ${step >= 1 ? 'border-primary/30 shadow-sm' : 'border-gray-200'}`}>
            <div className="flex items-center gap-3 bg-white px-6 py-4 border-b border-gray-200">
              <div className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${step > 1 ? 'bg-success text-white' : step === 1 ? 'bg-primary text-white' : 'bg-neutral-200 text-neutral-500'}`}>
                {step > 1 ? <Check className="h-4 w-4" /> : '1'}
              </div>
              <h2 className="text-lg font-bold text-neutral-900">Review Cart</h2>
              {step > 1 && <button onClick={() => setStep(1)} className="ml-auto text-sm font-bold text-secondary-dark hover:underline">Edit</button>}
            </div>

            {step === 1 && (
              <div className="p-6">
                {cartLoading ? (
                  <div className="space-y-4">
                    {[1, 2].map(i => <div key={i} className="h-24 animate-pulse rounded-xl bg-neutral-100" />)}
                  </div>
                ) : cartItems.length === 0 ? (
                  <div className="py-12 text-center">
                    <p className="text-neutral-600 mb-4">Your cart is empty. Add items from the catalog.</p>
                    <Link to="/products" className="btn-primary px-6">Browse Products</Link>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {cartItems.map((item) => {
                      const primaryImg = item.variant?.imageUrl;
                      const lensOpt = item.lensOption;
                      const lensPkg = item.lensPackage;
                      const itemTotal = (item.variant?.sellingPrice ?? 0) + (lensOpt?.additionalPrice ?? 0) + (lensPkg?.price ?? 0);

                      return (
                        <div key={item.id} className="flex gap-4 rounded-xl border border-gray-200 p-4">
                          <ProductImageWithFallback src={primaryImg} alt={item.variant?.productName} className="h-20 w-24" />
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-primary truncate">{item.variant?.productName || 'Product'}</p>
                            <p className="text-xs text-neutral-500 mt-0.5">{item.variant?.color} • Qty: {item.quantity}</p>
                            {lensOpt && <p className="text-xs text-neutral-500">Lens: {lensOpt.lensName}</p>}
                            {lensPkg && lensPkg.price > 0 && <p className="text-xs text-neutral-500">Package: {lensPkg.name} (+{formatCurrencyINR(lensPkg.price)})</p>}
                          </div>
                          <div className="text-right flex flex-col items-end gap-2">
                            <p className="font-bold text-neutral-900">{formatCurrencyINR(itemTotal)}</p>
                            <button onClick={() => handleRemoveItem(item.id)} className="text-neutral-400 hover:text-error transition-colors">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    <button onClick={() => setStep(2)} disabled={cartItems.length === 0} className="w-full rounded-lg bg-primary py-3.5 text-sm font-bold text-white hover:bg-primary-hover transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                      Continue to Address <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* STEP 2: Address Selection */}
          <div className={`rounded-2xl border bg-white overflow-hidden transition-colors ${step === 2 ? 'border-primary/30 shadow-sm' : step > 2 ? 'border-success/30' : 'border-gray-200 opacity-60'}`}>
            <div className="flex items-center gap-3 bg-white px-6 py-4 border-b border-gray-200">
              <div className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${step > 2 ? 'bg-success text-white' : step === 2 ? 'bg-primary text-white' : 'bg-neutral-200 text-neutral-500'}`}>
                {step > 2 ? <Check className="h-4 w-4" /> : '2'}
              </div>
              <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2"><MapPin className="h-5 w-5 text-primary" /> Delivery Address</h2>
              {step > 2 && <button onClick={() => setStep(2)} className="ml-auto text-sm font-bold text-secondary-dark hover:underline">Edit</button>}
            </div>

            {step === 2 && (
              <div className="p-6">
                {addressLoading ? (
                  <div className="space-y-3">{[1, 2].map(i => <div key={i} className="h-20 animate-pulse rounded-xl bg-neutral-100" />)}</div>
                ) : (
                  <>
                    <div className="space-y-3 mb-4">
                      {addresses.map((addr) => (
                        <button
                          key={addr.id}
                          onClick={() => setSelectedAddressId(addr.id)}
                          className={`w-full text-left rounded-xl border-2 p-4 transition-all ${selectedAddressId === addr.id ? 'border-primary bg-primary/5' : 'border-gray-200 hover:border-neutral-300'
                            }`}
                        >
                          <div className="flex items-center gap-2 mb-1">
                            {addressIcon(addr.address_type)}
                            <span className="text-xs font-bold uppercase text-neutral-500">{addr.address_type}</span>
                            {addr.is_default && <span className="ml-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">DEFAULT</span>}
                          </div>
                          <p className="text-sm font-bold text-neutral-900">{addr.full_name} — {addr.phone}</p>
                          <p className="text-xs text-neutral-600 mt-0.5">{addr.address_line1}{addr.address_line2 ? `, ${addr.address_line2}` : ''}, {addr.city}, {addr.state} {addr.pincode}</p>
                        </button>
                      ))}
                    </div>

                    {/* Add New Address Toggle */}
                    {!showAddForm ? (
                      <button onClick={() => setShowAddForm(true)} className="flex items-center gap-2 text-sm font-bold text-secondary-dark hover:underline mb-4">
                        <Plus className="h-4 w-4" /> Add New Address
                      </button>
                    ) : (
                      <form onSubmit={handleSubmit(handleAddAddress)} className="space-y-4 rounded-xl border border-gray-200 p-4 mb-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-medium text-neutral-700 mb-1">Full Name *</label>
                            <input {...register('fullName')} className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary" />
                            {errors.fullName && <p className="text-xs text-error mt-1">{errors.fullName.message}</p>}
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-neutral-700 mb-1">Phone *</label>
                            <input {...register('phone')} className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary" />
                            {errors.phone && <p className="text-xs text-error mt-1">{errors.phone.message}</p>}
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-neutral-700 mb-1">Address Line 1 *</label>
                          <input {...register('addressLine1')} className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary" />
                          {errors.addressLine1 && <p className="text-xs text-error mt-1">{errors.addressLine1.message}</p>}
                        </div>
                        <div className="grid gap-4 sm:grid-cols-3">
                          <div>
                            <label className="block text-xs font-medium text-neutral-700 mb-1">City *</label>
                            <input {...register('city')} className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary" />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-neutral-700 mb-1">State *</label>
                            <input {...register('state')} className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary" />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-neutral-700 mb-1">Pincode *</label>
                            <input {...register('pincode')} className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary" />
                          </div>
                        </div>
                        <div className="flex gap-3">
                          <button type="submit" disabled={isSubmitting} className="rounded-lg bg-primary px-6 py-2.5 text-sm font-bold text-white hover:bg-primary-hover disabled:opacity-50">
                            {isSubmitting ? 'Saving...' : 'Save Address'}
                          </button>
                          <button type="button" onClick={() => { setShowAddForm(false); reset(); }} className="rounded-lg border border-neutral-300 px-6 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50">
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                    <button
                      onClick={() => setStep(3)}
                      disabled={!selectedAddressId}
                      className="w-full rounded-lg bg-primary py-3.5 text-sm font-bold text-white hover:bg-primary-hover transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      Continue to Payment <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            )}

            {step > 2 && selectedAddressId && (
              <div className="px-6 py-4 text-sm text-neutral-600 bg-white">
                {(() => {
                  const addr = addresses.find(a => a.id === selectedAddressId);
                  if (!addr) return null;
                  return (
                    <>
                      <p className="font-bold text-neutral-900 mb-0.5">{addr.full_name} — {addr.phone}</p>
                      <p>{addr.address_line1}, {addr.city}, {addr.state} {addr.pincode}</p>
                    </>
                  );
                })()}
              </div>
            )}
          </div>

          {/* STEP 3: Payment */}
          <div className={`rounded-2xl border bg-white overflow-hidden transition-colors ${step === 3 ? 'border-primary/30 shadow-sm' : 'border-gray-200 opacity-60'}`}>
            <div className="flex items-center gap-3 bg-white px-6 py-4 border-b border-gray-200">
              <div className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${step === 3 ? 'bg-primary text-white' : 'bg-neutral-200 text-neutral-500'}`}>3</div>
              <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2"><CreditCard className="h-5 w-5 text-primary" /> Payment</h2>
            </div>

            {step === 3 && (
              <div className="p-6 space-y-6">
                <div className="space-y-3">
                  {/* Option 1: Razorpay Online */}
                  <div
                    onClick={() => setPaymentMethod('online')}
                    className={`rounded-xl border p-4 cursor-pointer transition-all ${
                      paymentMethod === 'online'
                        ? 'border-primary bg-primary/5 ring-1 ring-primary'
                        : 'border-gray-200 bg-white hover:border-neutral-300'
                    }`}
                  >
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="radio"
                        name="payment"
                        value="online"
                        checked={paymentMethod === 'online'}
                        onChange={() => setPaymentMethod('online')}
                        className="h-4 w-4 text-primary focus:ring-primary border-neutral-300"
                      />
                      <span className="font-bold text-neutral-900">Pay Online via Razorpay</span>
                      <span className="ml-auto text-[10px] font-bold uppercase tracking-wider bg-success/10 text-success px-2 py-0.5 rounded-full">Recommended</span>
                    </label>
                    <p className="mt-1.5 ml-7 text-xs text-neutral-500">Supports UPI, Credit/Debit Cards, Net Banking & Wallets.</p>
                  </div>

                  {/* Option 2: Cash on Delivery (COD) */}
                  <div
                    onClick={() => setPaymentMethod('cod')}
                    className={`rounded-xl border p-4 cursor-pointer transition-all ${
                      paymentMethod === 'cod'
                        ? 'border-primary bg-primary/5 ring-1 ring-primary'
                        : 'border-gray-200 bg-white hover:border-neutral-300'
                    }`}
                  >
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="radio"
                        name="payment"
                        value="cod"
                        checked={paymentMethod === 'cod'}
                        onChange={() => setPaymentMethod('cod')}
                        className="h-4 w-4 text-primary focus:ring-primary border-neutral-300"
                      />
                      <span className="font-bold text-neutral-900">Cash on Delivery (COD)</span>
                    </label>
                    <p className="mt-1.5 ml-7 text-xs text-neutral-500">Pay cash or UPI to delivery agent when order arrives at your doorstep.</p>
                  </div>
                </div>

                <button
                  onClick={handlePlaceOrder}
                  disabled={isPaying}
                  className="w-full rounded-lg bg-primary py-4 text-sm font-bold text-white transition-colors hover:bg-primary-hover disabled:opacity-50 shadow-sm flex items-center justify-center gap-2"
                >
                  {isPaying ? (
                    <><Loader2 className="h-4 w-4 animate-spin" /> Processing Order...</>
                  ) : paymentMethod === 'online' ? (
                    <>PAY {formatCurrencyINR(payableTotal)}</>
                  ) : (
                    <>PLACE COD ORDER ({formatCurrencyINR(payableTotal)})</>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Order Summary */}
        <div className="w-full lg:w-[400px] shrink-0">
          <div className="rounded-2xl border border-gray-200 bg-white p-6 sticky top-28 shadow-sm">
            <h2 className="text-lg font-bold text-neutral-900 mb-6">Order Summary</h2>

            <div className="space-y-3 mb-6 max-h-48 overflow-y-auto pr-2">
              {cartItems.map((item) => {
                const primaryImg = item.variant?.imageUrl;

                return (
                  <div key={item.id} className="flex gap-3 items-center">
                    <ProductImageWithFallback src={primaryImg} alt={item.variant?.productName} className="h-12 w-12" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-primary truncate">{item.variant?.productName}</p>
                      <p className="text-[10px] text-neutral-500">Qty: {item.quantity}</p>
                      {item.lensPackage && (
                        <p className="text-[10px] text-primary/80 truncate">Package: {item.lensPackage.name}</p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-emerald-700">₹0 <span className="text-[10px] text-neutral-400 line-through">₹{Number(item.variant?.mrp || item.variant?.sellingPrice || 2000).toLocaleString('en-IN')}</span></p>
                      {item.lensPackage && item.lensPackage.price > 0 && (
                        <p className="text-[10px] font-semibold text-neutral-600">Lens: ₹{item.lensPackage.price.toLocaleString('en-IN')}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Festive Offer & Coupon Engine */}
            <div className="border-t border-gray-200 pt-5 pb-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-2">
                Have a Coupon or Festive Offer?
              </label>
              {appliedCoupon ? (
                <div className="flex items-center justify-between p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <div>
                    <span className="text-xs font-black text-emerald-800 tracking-wider">
                      {appliedCoupon} APPLIED
                    </span>
                    <p className="text-[11px] text-emerald-700 font-medium mt-0.5">
                      {appliedCoupon === 'NAVRATRI'
                        ? 'Frame price discounted to ₹0'
                        : appliedCoupon === 'DIWALI'
                        ? 'BOGO frame discount applied'
                        : 'Festive discount active'}
                    </p>
                  </div>
                  <button
                    onClick={handleRemoveCoupon}
                    className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline px-2 py-1"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="e.g. NAVRATRI or DIWALI"
                    className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-mono font-bold tracking-wider uppercase text-neutral-800 focus:border-primary focus:bg-white focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                  <button
                    onClick={() => handleApplyCoupon()}
                    disabled={isCheckingCoupon || !couponInput.trim()}
                    className="rounded-xl bg-[#3D0324] px-4 py-2 text-xs font-bold text-white hover:bg-[#2A0219] transition-colors disabled:opacity-50"
                  >
                    {isCheckingCoupon ? '...' : 'APPLY'}
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-3 text-sm border-t border-gray-200 pt-5">
              <div className="flex justify-between text-neutral-600">
                <span>Subtotal (Excl. 5% GST)</span>
                <span className="font-medium text-neutral-900">{formatCurrencyINR(payableBaseTotal)}</span>
              </div>
              {couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Offer Discount ({appliedCoupon})</span>
                  <span>-{formatCurrencyINR(couponDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-neutral-600">
                <span>GST (5%)</span>
                <span className="font-medium text-neutral-900">{formatCurrencyINR(payableGstAmount)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-neutral-400 pl-2">
                <span>CGST (2.5%) + SGST (2.5%)</span>
                <span>{formatCurrencyINR(payableGstAmount / 2)} each</span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>Delivery</span>
                <span className="font-medium text-success">Free</span>
              </div>
              <div className="my-3 border-t border-gray-200" />
              <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl">
                <span className="font-bold text-neutral-900">Total</span>
                <span className="text-xl font-bold text-primary">{formatCurrencyINR(payableTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}