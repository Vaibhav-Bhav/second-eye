import { useState } from 'react';
import { Calendar, MapPin, User, Phone, Mail } from 'lucide-react';
import { apiClient } from '../lib/api-client';

export default function EyeTestRequest() {
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    branchId: 'branch-1', // Default to first branch
    preferredDate: '',
    notes: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('submitting');
    try {
      // Calls your lightweight notification-only endpoint
      await apiClient.post('/eye-test-request', formData);
      setStatus('success');
    } catch (err) {
      setStatus('error');
    }
  };

  if (status === 'success') {
    return (
      <div className="flex min-h-[70vh] items-center justify-center bg-surface px-4 py-12">
        <div className="max-w-md rounded-2xl bg-white p-8 text-center shadow-sm border border-neutral-300/60">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-success/10">
            <Calendar className="h-8 w-8 text-success" />
          </div>
          <h2 className="font-display text-3xl font-bold text-primary mb-4">Request Sent!</h2>
          <p className="text-neutral-600 mb-8 leading-relaxed">
            Thank you, {formData.name}. We have received your eye test request. Our branch manager will call you shortly at {formData.phone} to confirm your appointment time.
          </p>
          <button
            onClick={() => setStatus('idle')}
            className="btn-primary w-full py-3.5"
          >
            BOOK ANOTHER TEST
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-surface min-h-screen pb-20">
      <div className="bg-primary px-4 py-12 text-center lg:px-8">
        <h1 className="font-display text-4xl font-bold text-white">Book an Eye Test</h1>
        <p className="mt-3 text-white/80 max-w-xl mx-auto">
          Get your eyes checked by our certified optometrists. Fill out the form below and we'll contact you to confirm the time.
        </p>
      </div>

      <div className="mx-auto max-w-3xl px-4 pt-10 lg:px-8">
        <div className="rounded-2xl border border-neutral-300/60 bg-white p-6 md:p-10 shadow-sm">
          {status === 'error' && (
            <div className="mb-6 rounded-lg bg-error-light border border-error/20 px-4 py-3 text-sm text-error">
              Something went wrong. Please try again or call us directly.
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <label className="block text-sm font-bold text-primary mb-2 flex items-center gap-2">
                  <User className="h-4 w-4 text-secondary-dark" /> Full Name *
                </label>
                <input required type="text" className="w-full rounded-md border border-neutral-300 p-3 text-sm focus:border-primary focus:ring-1 focus:ring-primary bg-surface/50"
                  value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-bold text-primary mb-2 flex items-center gap-2">
                  <Phone className="h-4 w-4 text-secondary-dark" /> Mobile Number *
                </label>
                <input required type="tel" className="w-full rounded-md border border-neutral-300 p-3 text-sm focus:border-primary focus:ring-1 focus:ring-primary bg-surface/50"
                  value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <label className="block text-sm font-bold text-primary mb-2 flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-secondary-dark" /> Preferred Branch *
                </label>
                <select className="w-full rounded-md border border-neutral-300 p-3 text-sm focus:border-primary focus:ring-1 focus:ring-primary bg-surface/50"
                  value={formData.branchId} onChange={(e) => setFormData({ ...formData, branchId: e.target.value })}>
                  <option value="branch-1">SecondEye Downtown</option>
                  <option value="branch-2">SecondEye North</option>
                  <option value="branch-3">SecondEye West</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-primary mb-2 flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-secondary-dark" /> Preferred Date *
                </label>
                <input required type="date" className="w-full rounded-md border border-neutral-300 p-3 text-sm focus:border-primary focus:ring-1 focus:ring-primary bg-surface/50"
                  value={formData.preferredDate} onChange={(e) => setFormData({ ...formData, preferredDate: e.target.value })} />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-primary mb-2 flex items-center gap-2">
                <Mail className="h-4 w-4 text-secondary-dark" /> Email Address (Optional)
              </label>
              <input type="email" className="w-full rounded-md border border-neutral-300 p-3 text-sm focus:border-primary focus:ring-1 focus:ring-primary bg-surface/50"
                value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
            </div>

            <div>
              <label className="block text-sm font-bold text-primary mb-2">Any specific concerns? (Optional)</label>
              <textarea rows={3} className="w-full rounded-md border border-neutral-300 p-3 text-sm focus:border-primary focus:ring-1 focus:ring-primary bg-surface/50"
                value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} />
            </div>

            <button
              type="submit"
              disabled={status === 'submitting'}
              className="mt-4 flex w-full items-center justify-center rounded-md bg-primary py-4 text-sm font-bold tracking-wide text-white transition-colors hover:bg-primary-hover disabled:opacity-70"
            >
              {status === 'submitting' ? 'SENDING REQUEST...' : 'REQUEST APPOINTMENT'}
            </button>
            <p className="text-center text-xs text-neutral-500 mt-4">
              By submitting this form, you agree to receive a call/WhatsApp from our team.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}