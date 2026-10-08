import { useState, useEffect } from 'react';
import { Link } from 'react-router';
import { Calendar, MapPin, User, Phone, Mail, CheckCircle2, Sparkles, ArrowRight, Clock, ShieldCheck } from 'lucide-react';
import { apiClient } from '../lib/api-client';

interface Branch {
  id: string;
  branch_name: string;
  city?: string;
  address?: string;
  phone?: string;
}

interface AppointmentSuccessData {
  id: string;
  reference: string;
  customerName: string;
  phone: string;
  preferredDate: string;
  branchName: string;
  branchAddress?: string;
}

export default function EyeTestRequest() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loadingBranches, setLoadingBranches] = useState(true);
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bookingResult, setBookingResult] = useState<AppointmentSuccessData | null>(null);

  const [formData, setFormData] = useState({
    customer_name: '',
    phone: '',
    email: '',
    branch_id: '',
    preferred_date: '',
    concerns: '',
  });

  // Calculate today's date formatted as YYYY-MM-DD for min date picker
  const todayDateString = new Date().toISOString().split('T')[0];

  // Load branches dynamically from backend
  useEffect(() => {
    let isMounted = true;
    async function fetchBranches() {
      try {
        setLoadingBranches(true);
        // Try /branches first, fallback to /settings/branches
        let data: Branch[] = [];
        try {
          data = await apiClient.get<Branch[]>('/branches');
        } catch {
          data = await apiClient.get<Branch[]>('/settings/branches');
        }

        if (isMounted && Array.isArray(data) && data.length > 0) {
          setBranches(data);
          setFormData((prev) => ({
            ...prev,
            branch_id: prev.branch_id || data[0].id,
          }));
        }
      } catch (err) {
        console.error('Failed to load branches:', err);
      } finally {
        if (isMounted) setLoadingBranches(false);
      }
    }

    fetchBranches();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!formData.customer_name.trim() || !formData.phone.trim() || !formData.preferred_date) {
      setErrorMessage('Please fill in your name, 10-digit mobile number, and preferred date.');
      return;
    }

    setStatus('submitting');
    try {
      const payload = {
        customer_name: formData.customer_name.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim() || null,
        branch_id: formData.branch_id || null,
        preferred_date: formData.preferred_date,
        concerns: formData.concerns.trim() || null,
      };

      const res = await apiClient.post<any>('/appointments', payload);

      const selectedBranch = branches.find((b) => b.id === formData.branch_id);
      const branchDisplay = res?.branchName || selectedBranch?.branch_name || 'Pune Flagship Store';

      setBookingResult({
        id: res?.id || 'APT-CONFIRMED',
        reference: res?.reference || (res?.id ? `APT-${res.id.slice(0, 8).toUpperCase()}` : 'APT-SECONDEYE'),
        customerName: formData.customer_name.trim(),
        phone: formData.phone.trim(),
        preferredDate: formData.preferred_date,
        branchName: branchDisplay,
        branchAddress: res?.branchAddress || selectedBranch?.address,
      });

      setStatus('success');
    } catch (err: any) {
      console.error('Failed to book eye test:', err);
      setStatus('error');
      setErrorMessage(err?.message || 'Could not submit your appointment request. Please call our store directly.');
    }
  };

  const handleReset = () => {
    setStatus('idle');
    setFormData({
      customer_name: '',
      phone: '',
      email: '',
      branch_id: branches[0]?.id || '',
      preferred_date: '',
      concerns: '',
    });
    setBookingResult(null);
  };

  // ── Success State ───────────────────────────────────────────────────────
  if (status === 'success' && bookingResult) {
    const formattedDate = new Date(bookingResult.preferredDate).toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    return (
      <div className="min-h-[80vh] bg-[#FCF9F9] flex items-center justify-center px-4 py-16">
        <div className="max-w-xl w-full bg-white rounded-3xl border border-neutral-200/90 shadow-xl p-8 sm:p-12 text-center animate-fade-in">
          {/* Success Icon */}
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 border border-emerald-200">
            <CheckCircle2 className="h-10 w-10 text-emerald-600" />
          </div>

          {/* Reference Badge */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#3B0B24]/10 text-[#3B0B24] border border-[#3B0B24]/15 mb-4">
            Ref: {bookingResult.reference}
          </div>

          <h2 className="text-2xl sm:text-3xl font-bold font-display text-neutral-900 tracking-tight mb-3">
            Appointment Request Confirmed!
          </h2>

          <div className="bg-amber-50/70 border border-amber-200/70 rounded-2xl p-4 sm:p-5 my-6 text-left">
            <p className="text-sm font-semibold text-neutral-800 leading-relaxed">
              Our team at <span className="text-[#3B0B24] font-bold">{bookingResult.branchName}</span> will call you to confirm your slot.
            </p>
            <p className="text-xs text-neutral-600 mt-1.5">
              An instant acknowledgment has been recorded with our clinic staff. Please keep your phone reachable at <strong>{bookingResult.phone}</strong>.
            </p>
          </div>

          {/* Summary Details Grid */}
          <div className="border border-neutral-200/80 rounded-2xl p-5 text-left text-xs sm:text-sm space-y-2.5 bg-neutral-50/60 mb-8">
            <div className="flex justify-between items-center text-neutral-600">
              <span>Patient Name:</span>
              <span className="font-semibold text-neutral-900">{bookingResult.customerName}</span>
            </div>
            <div className="flex justify-between items-center text-neutral-600">
              <span>Contact Phone:</span>
              <span className="font-semibold text-neutral-900">{bookingResult.phone}</span>
            </div>
            <div className="flex justify-between items-center text-neutral-600">
              <span>Preferred Date:</span>
              <span className="font-semibold text-[#3B0B24]">{formattedDate}</span>
            </div>
            <div className="flex justify-between items-center text-neutral-600">
              <span>Fulfilling Branch:</span>
              <span className="font-semibold text-neutral-900">{bookingResult.branchName}</span>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={handleReset}
              className="flex-1 py-3.5 px-5 rounded-xl text-xs sm:text-sm font-bold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors"
            >
              Book Another Test
            </button>
            <Link
              to="/products"
              className="flex-1 py-3.5 px-5 rounded-xl text-xs sm:text-sm font-bold text-white bg-[#3B0B24] hover:bg-[#2A081A] transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              <span>Explore Eyewear</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ── Form State ──────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[#FCF9F9] py-12 px-4 sm:px-6 lg:px-8">
      {/* Header Section */}
      <div className="max-w-3xl mx-auto text-center mb-10 sm:mb-12">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold tracking-wider uppercase bg-[#3B0B24]/10 text-[#3B0B24] border border-[#3B0B24]/20 mb-4">
          <Sparkles className="h-3.5 w-3.5 text-[#3B0B24]" />
          <span>Complimentary Clinical Eyecare</span>
        </div>

        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold font-display text-neutral-900 tracking-tight">
          Book an In-Store Eye Test
        </h1>

        <p className="mt-3 text-base sm:text-lg text-neutral-600 max-w-xl mx-auto leading-relaxed">
          Comprehensive 20-minute digital refraction by certified senior optometrists. 100% complimentary with zero purchase obligation.
        </p>

        {/* Perks pill list */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3 sm:gap-6 text-xs font-semibold text-neutral-700">
          <div className="inline-flex items-center gap-1.5 bg-white/90 px-3 py-1.5 rounded-full border border-neutral-200/80 shadow-xs">
            <Clock className="h-3.5 w-3.5 text-[#3B0B24]" />
            <span>20-Minute Refraction</span>
          </div>
          <div className="inline-flex items-center gap-1.5 bg-white/90 px-3 py-1.5 rounded-full border border-neutral-200/80 shadow-xs">
            <ShieldCheck className="h-3.5 w-3.5 text-[#3B0B24]" />
            <span>Certified Optometrists</span>
          </div>
          <div className="inline-flex items-center gap-1.5 bg-white/90 px-3 py-1.5 rounded-full border border-neutral-200/80 shadow-xs">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            <span>Instant Digital Slip</span>
          </div>
        </div>
      </div>

      {/* Main Booking Card */}
      <div className="max-w-2xl mx-auto">
        <div className="rounded-3xl border border-neutral-200/90 bg-white p-6 sm:p-10 shadow-sm">
          {errorMessage && (
            <div className="mb-6 rounded-xl bg-red-50 border border-red-200 p-4 text-xs sm:text-sm text-red-700 font-medium leading-relaxed">
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Row 1: Name and Phone */}
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-[#3B0B24]" />
                  <span>Full Name *</span>
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. Rahul Sharma"
                  className="w-full rounded-xl border border-neutral-300 bg-neutral-50/40 p-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#3B0B24] focus:bg-white focus:ring-1 focus:ring-[#3B0B24] transition-all"
                  value={formData.customer_name}
                  onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-[#3B0B24]" />
                  <span>10-Digit Mobile Number *</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-3 text-xs font-semibold text-neutral-500 font-mono">
                    +91
                  </span>
                  <input
                    required
                    type="tel"
                    maxLength={10}
                    placeholder="98765 43210"
                    className="w-full rounded-xl border border-neutral-300 bg-neutral-50/40 p-3 pl-12 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#3B0B24] focus:bg-white focus:ring-1 focus:ring-[#3B0B24] transition-all font-mono"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value.replace(/\D/g, '') })}
                  />
                </div>
              </div>
            </div>

            {/* Row 2: Branch and Date */}
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#3B0B24]" />
                  <span>Preferred Branch *</span>
                </label>
                <select
                  required
                  disabled={loadingBranches}
                  className="w-full rounded-xl border border-neutral-300 bg-neutral-50/40 p-3 text-sm text-neutral-900 focus:border-[#3B0B24] focus:bg-white focus:ring-1 focus:ring-[#3B0B24] transition-all disabled:opacity-60"
                  value={formData.branch_id}
                  onChange={(e) => setFormData({ ...formData, branch_id: e.target.value })}
                >
                  {loadingBranches ? (
                    <option value="">Loading active branches...</option>
                  ) : branches.length > 0 ? (
                    branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.branch_name} {b.city ? `— ${b.city}` : ''}
                      </option>
                    ))
                  ) : (
                    <option value="">Pune Flagship — Viman Nagar</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#3B0B24]" />
                  <span>Preferred Examination Date *</span>
                </label>
                <input
                  required
                  type="date"
                  min={todayDateString}
                  className="w-full rounded-xl border border-neutral-300 bg-neutral-50/40 p-3 text-sm text-neutral-900 focus:border-[#3B0B24] focus:bg-white focus:ring-1 focus:ring-[#3B0B24] transition-all"
                  value={formData.preferred_date}
                  onChange={(e) => setFormData({ ...formData, preferred_date: e.target.value })}
                />
              </div>
            </div>

            {/* Row 3: Email (Optional) */}
            <div>
              <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#3B0B24]" />
                <span>Email Address <span className="text-neutral-400 font-normal lowercase">(optional for digital report)</span></span>
              </label>
              <input
                type="email"
                placeholder="name@gmail.com"
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50/40 p-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#3B0B24] focus:bg-white focus:ring-1 focus:ring-[#3B0B24] transition-all"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />
            </div>

            {/* Row 4: Vision Concerns / Notes (Optional) */}
            <div>
              <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-2">
                Vision Concerns or Current Symptoms <span className="text-neutral-400 font-normal lowercase">(optional)</span>
              </label>
              <textarea
                rows={3}
                placeholder="e.g. Frequent screen fatigue, blurred distant vision, progressive lens checkup..."
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50/40 p-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#3B0B24] focus:bg-white focus:ring-1 focus:ring-[#3B0B24] transition-all resize-none"
                value={formData.concerns}
                onChange={(e) => setFormData({ ...formData, concerns: e.target.value })}
              />
            </div>

            {/* Submit Action Button */}
            <button
              type="submit"
              disabled={status === 'submitting'}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#3B0B24] py-4 text-sm font-bold tracking-wide text-white transition-all hover:bg-[#2A081A] active:scale-[0.99] disabled:opacity-60 shadow-md cursor-pointer"
            >
              {status === 'submitting' ? (
                <>
                  <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                  </svg>
                  <span>REQUESTING EXAMINATION SLOT...</span>
                </>
              ) : (
                <span>CONFIRM EYE TEST APPOINTMENT</span>
              )}
            </button>

            <p className="text-center text-[11px] text-neutral-500 leading-normal">
              No payment or credit card required. By submitting this request, you agree to receive an appointment confirmation call/WhatsApp from the SecondEye optical clinic.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}