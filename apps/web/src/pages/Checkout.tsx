import { useState } from 'react';
import { useNavigate, Link } from 'react-router';
import { ShieldCheck, MapPin, CreditCard } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { formatCurrencyINR } from '@secondeye/utils';

export default function Checkout() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { items = [], itemCount = 0 } = useCart();
  
  const [step, setStep] = useState<1 | 2>(1);

  // Address Form State (In a real app, use react-hook-form here)
  const [address, setAddress] = useState({
    fullName: user?.fullName || '',
    phone: '',
    addressLine1: '',
    city: '',
    state: '',
    pincode: '',
  });

  // Redirect if empty cart or not logged in
  if (!user || itemCount === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-primary mb-4">Invalid Checkout State</h1>
        <p className="text-neutral-600 mb-8">Your cart is empty or you are not logged in.</p>
        <Link to="/cart" className="btn-primary">Return to Cart</Link>
      </div>
    );
  }

  const subtotal = items.reduce(
    (total, item) => total + (item.variant?.sellingPrice || 0) * item.quantity,
    0
  );
  const gst = subtotal * 0.18; // Standard eyewear GST calculation
  const grandTotal = subtotal + gst;

  const handleAddressSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Validate address here, then move to payment step
    setStep(2);
  };

  const handlePayment = async () => {
    // TODO: Hook up Razorpay SDK per PRD Module 9.
    // 1. Call backend to create Razorpay Order
    // 2. Open Razorpay Checkout modal
    // 3. On success, navigate to order confirmation
    alert("Razorpay integration pending. Check console for details.");
    console.log("Processing Order:", { address, items, grandTotal });
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 lg:px-8 bg-surface">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="font-display text-3xl font-bold text-primary">Secure Checkout</h1>
        <div className="flex items-center gap-2 text-sm text-success font-medium">
          <ShieldCheck className="h-5 w-5" />
          <span>100% Secure</span>
        </div>
      </div>

      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        {/* Left Column: Checkout Steps */}
        <div className="flex-1 space-y-6">
          
          {/* STEP 1: Delivery Address */}
          <div className={`rounded-2xl border bg-white overflow-hidden transition-colors ${step === 1 ? 'border-primary shadow-sm' : 'border-neutral-300/60'}`}>
            <div className="flex items-center gap-3 bg-neutral-50 px-6 py-4 border-b border-neutral-300/40">
              <div className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${step === 1 ? 'bg-primary text-white' : 'bg-neutral-300 text-neutral-600'}`}>1</div>
              <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
                <MapPin className="h-5 w-5 text-primary" /> Delivery Address
              </h2>
              {step === 2 && (
                <button onClick={() => setStep(1)} className="ml-auto text-sm font-bold text-secondary-dark hover:underline">Edit</button>
              )}
            </div>

            {step === 1 ? (
              <div className="p-6">
                <form onSubmit={handleAddressSubmit} className="space-y-5">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-neutral-900 mb-1.5">Full Name *</label>
                      <input required type="text" className="w-full rounded-md border border-neutral-300 p-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary" 
                        value={address.fullName} onChange={e => setAddress({...address, fullName: e.target.value})} />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-900 mb-1.5">Mobile Number *</label>
                      <input required type="tel" className="w-full rounded-md border border-neutral-300 p-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary"
                        value={address.phone} onChange={e => setAddress({...address, phone: e.target.value})} />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-neutral-900 mb-1.5">Flat, House no., Building, Company, Apartment *</label>
                    <input required type="text" className="w-full rounded-md border border-neutral-300 p-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary"
                      value={address.addressLine1} onChange={e => setAddress({...address, addressLine1: e.target.value})} />
                  </div>
                  <div className="grid gap-5 sm:grid-cols-3">
                    <div>
                      <label className="block text-sm font-medium text-neutral-900 mb-1.5">Town/City *</label>
                      <input required type="text" className="w-full rounded-md border border-neutral-300 p-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary"
                        value={address.city} onChange={e => setAddress({...address, city: e.target.value})} />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-900 mb-1.5">State *</label>
                      <input required type="text" className="w-full rounded-md border border-neutral-300 p-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary"
                        value={address.state} onChange={e => setAddress({...address, state: e.target.value})} />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-900 mb-1.5">Pincode *</label>
                      <input required type="text" className="w-full rounded-md border border-neutral-300 p-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary"
                        value={address.pincode} onChange={e => setAddress({...address, pincode: e.target.value})} />
                    </div>
                  </div>
                  <button type="submit" className="mt-4 rounded-md bg-primary px-8 py-3 text-sm font-bold text-white transition-colors hover:bg-primary-hover">
                    Deliver Here
                  </button>
                </form>
              </div>
            ) : (
              <div className="p-6 text-sm text-neutral-600 bg-white">
                <p className="font-bold text-neutral-900 mb-1">{address.fullName} - {address.phone}</p>
                <p>{address.addressLine1}</p>
                <p>{address.city}, {address.state} {address.pincode}</p>
              </div>
            )}
          </div>

          {/* STEP 2: Payment */}
          <div className={`rounded-2xl border bg-white overflow-hidden transition-colors ${step === 2 ? 'border-primary shadow-sm' : 'border-neutral-300/60 opacity-60'}`}>
            <div className="flex items-center gap-3 bg-neutral-50 px-6 py-4 border-b border-neutral-300/40">
              <div className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${step === 2 ? 'bg-primary text-white' : 'bg-neutral-300 text-neutral-600'}`}>2</div>
              <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-primary" /> Payment Options
              </h2>
            </div>
            
            {step === 2 && (
              <div className="p-6 space-y-6">
                <div className="rounded-lg border border-neutral-300/60 p-4 bg-surface">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="radio" name="payment" defaultChecked className="h-4 w-4 text-primary focus:ring-primary border-neutral-300" />
                    <span className="font-medium text-neutral-900">Pay Online via Razorpay</span>
                  </label>
                  <p className="mt-2 ml-7 text-xs text-neutral-500">Supports UPI, Credit/Debit Cards, and Net Banking.</p>
                </div>
                
                <button
                  onClick={handlePayment}
                  className="w-full rounded-md bg-primary py-4 text-sm font-bold text-white transition-colors hover:bg-primary-hover shadow-sm"
                >
                  PAY {formatCurrencyINR(grandTotal)}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Order Summary */}
        <div className="w-full lg:w-[400px] shrink-0">
          <div className="rounded-2xl border border-neutral-300/60 bg-white p-6 sticky top-28 shadow-sm">
            <h2 className="text-lg font-bold text-neutral-900 mb-6">Order Summary</h2>
            
            {/* Mini Cart Items */}
            <div className="space-y-4 mb-6 max-h-60 overflow-y-auto pr-2">
              {items.map((item) => (
                <div key={item.id} className="flex gap-4 items-center">
                  <div className="h-16 w-16 shrink-0 rounded-lg bg-surface border border-neutral-300/40 p-1">
                    {item.variant?.images?.[0]?.imageUrl && (
                      <img src={item.variant.images[0].imageUrl} alt="Product" className="h-full w-full object-contain" />
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-bold text-primary line-clamp-1">{item.product?.productName}</p>
                    <p className="text-xs text-neutral-500">Qty: {item.quantity} | {item.variant?.color}</p>
                  </div>
                  <p className="text-sm font-bold text-neutral-900">
                    {formatCurrencyINR((item.variant?.sellingPrice || 0) * item.quantity)}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-4 text-sm border-t border-neutral-300/40 pt-6">
              <div className="flex justify-between text-neutral-600">
                <span>Subtotal (Pre-tax)</span>
                <span className="font-medium text-neutral-900">{formatCurrencyINR(subtotal)}</span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>GST (18%)</span>
                <span className="font-medium text-neutral-900">{formatCurrencyINR(gst)}</span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>Delivery Charges</span>
                <span className="font-medium text-success">Free</span>
              </div>

              <div className="my-4 border-t border-neutral-300/40" />

              <div className="flex justify-between items-center bg-surface p-4 rounded-lg">
                <span className="font-bold text-neutral-900">Amount Payable</span>
                <span className="text-xl font-bold text-primary">{formatCurrencyINR(grandTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}