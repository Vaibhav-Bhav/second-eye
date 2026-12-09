import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';
import { printHtmlFromEndpoint } from '../utils/printHtml';

interface EyeCheckupFormValues {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  branchId: string;
  optometristName: string;
  sphOd: string;
  cylOd: string;
  axisOd: string;
  addOd: string;
  sphOs: string;
  cylOs: string;
  axisOs: string;
  addOs: string;
  pd: string;
  notes: string;
}

interface SavedPrescription {
  prescriptionId: string;
  prescriptionNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  date: string;
  sphOd: string;
  cylOd: string;
  axisOd: string;
  addOd: string;
  sphOs: string;
  cylOs: string;
  axisOs: string;
  addOs: string;
  pd: string;
  notes?: string;
}

export default function EyeCheckup() {
  const { user } = useAuth();
  const [savedPrescriptionId, setSavedPrescriptionId] = useState<string | null>(null);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [savedRx, setSavedRx] = useState<SavedPrescription | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sendingWhatsApp, setSendingWhatsApp] = useState(false);
  const [whatsappSuccess, setWhatsappSuccess] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailSuccess, setEmailSuccess] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);

  // Fetch active store branches
  const { data: branches } = useQuery({
    queryKey: ['settings', 'branches'],
    queryFn: () => apiClient.get<any[]>('/settings/branches'),
  });

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    reset,
    formState: { isSubmitting },
  } = useForm<EyeCheckupFormValues>({
    defaultValues: {
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      branchId: user?.branchId ?? '',
      optometristName: user?.role === 'Branch Manager' ? 'SecondEye Optometrist (Store Lab)' : 'Dr. Mayur (Senior Optometrist)',
      sphOd: '',
      cylOd: '',
      axisOd: '',
      addOd: '',
      sphOs: '',
      cylOs: '',
      axisOs: '',
      addOs: '',
      pd: '',
      notes: '',
    },
  });

  // Helper to copy OD to OS
  const handleCopyOdToOs = () => {
    const values = getValues();
    setValue('sphOs', values.sphOd);
    setValue('cylOs', values.cylOd);
    setValue('axisOs', values.axisOd);
    setValue('addOs', values.addOd);
  };

  const onSubmit = async (data: EyeCheckupFormValues) => {
    try {
      setSubmitError(null);
      setPrintError(null);
      setWhatsappSuccess(false);
      setEmailSuccess(false);

      const payload = {
        customer_name: data.customerName,
        customer_phone: data.customerPhone,
        customer_email: data.customerEmail || null,
        branch_id: data.branchId || null,
        optometrist_name: data.optometristName,
        sph_od: data.sphOd,
        cyl_od: data.cylOd,
        axis_od: data.axisOd,
        add_od: data.addOd,
        sph_os: data.sphOs,
        cyl_os: data.cylOs,
        axis_os: data.axisOs,
        add_os: data.addOs,
        pd: data.pd,
        notes: data.notes,
      };

      const res: any = await apiClient.post('/prescriptions/walk-in', payload);

      // Robustly extract the generated UUID primary key 'id'
      const createdRecord = res?.data?.data || res?.data || res;
      const newId = createdRecord?.id || createdRecord?.prescription?.id;

      if (!newId) {
        console.error('Failed to locate prescription ID in response:', res);
        alert('Prescription saved but could not retrieve ID from server response.');
        return;
      }

      setSavedPrescriptionId(newId);
      setIsSuccessModalOpen(true);

      const createdNumber =
        createdRecord?.prescriptionNumber ||
        createdRecord?.prescription_number ||
        `RX-${String(newId).slice(0, 8).toUpperCase()}`;

      setSavedRx({
        prescriptionId: newId,
        prescriptionNumber: createdNumber,
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        customerEmail: data.customerEmail,
        date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
        sphOd: data.sphOd,
        cylOd: data.cylOd,
        axisOd: data.axisOd,
        addOd: data.addOd,
        sphOs: data.sphOs,
        cylOs: data.cylOs,
        axisOs: data.axisOs,
        addOs: data.addOs,
        pd: data.pd,
        notes: data.notes,
      });
    } catch (err: any) {
      console.error('Failed to save prescription:', err);
      setSubmitError(err?.response?.data?.message || err?.message || 'Failed to save eye examination record.');
    }
  };

  // Print Prescription Slip Handler (hidden iframe -> native browser Print Dialog)
  const handlePrint = async () => {
    if (!savedPrescriptionId) {
      setPrintError('Prescription record ID is missing. Please save again.');
      return;
    }
    try {
      setPrintError(null);
      setIsPrinting(true);
      await printHtmlFromEndpoint(`/prescriptions/${savedPrescriptionId}/print`);
    } catch (err: any) {
      console.error('Failed to print prescription slip:', err);
      setPrintError(err?.message || 'Could not load prescription slip for printing.');
    } finally {
      setIsPrinting(false);
    }
  };

  // Share via WhatsApp Backend Handler
  const handleSendWhatsApp = async () => {
    if (!savedPrescriptionId) {
      alert('Prescription record ID is missing. Please save again.');
      return;
    }
    try {
      setSendingWhatsApp(true);
      await apiClient.post(`/prescriptions/${savedPrescriptionId}/share`, { channel: 'whatsapp' });
      setWhatsappSuccess(true);
    } catch (err: any) {
      console.error('WhatsApp share error:', err);
      alert(err?.response?.data?.message || err?.message || 'Could not send WhatsApp message.');
    } finally {
      setSendingWhatsApp(false);
    }
  };

  // Share via Email Backend Handler
  const handleSendEmail = async () => {
    if (!savedPrescriptionId) {
      alert('Prescription record ID is missing. Please save again.');
      return;
    }
    if (!savedRx?.customerEmail) return;
    try {
      setSendingEmail(true);
      await apiClient.post(`/prescriptions/${savedPrescriptionId}/share`, { channel: 'email' });
      setEmailSuccess(true);
    } catch (err: any) {
      console.error('Email share error:', err);
      alert(err?.response?.data?.message || err?.message || 'Could not send prescription email.');
    } finally {
      setSendingEmail(false);
    }
  };

  // Pre-filled WhatsApp message text
  const whatsAppMessageText = savedRx
    ? `👓 *SECONDEYE OPTICAL - EYE PRESCRIPTION REPORT* 👓\n` +
      `*Patient:* ${savedRx.customerName}\n` +
      `*Date:* ${savedRx.date}\n` +
      `*Ref #:* ${savedRx.prescriptionNumber}\n` +
      `*Clinic Contact:* +91 7030654027\n\n` +
      `*Optical Powers:*\n` +
      `• Right Eye (OD): SPH ${savedRx.sphOd || '0.00'} | CYL ${savedRx.cylOd || '0.00'} | AXIS ${savedRx.axisOd ? `${savedRx.axisOd}°` : '0°'} | ADD ${savedRx.addOd || '+0.00'}\n` +
      `• Left Eye (OS): SPH ${savedRx.sphOs || '0.00'} | CYL ${savedRx.cylOs || '0.00'} | AXIS ${savedRx.axisOs ? `${savedRx.axisOs}°` : '0°'} | ADD ${savedRx.addOs || '+0.00'}\n` +
      (savedRx.pd ? `• Pupillary Distance (PD): ${savedRx.pd} mm\n\n` : '\n') +
      (savedRx.notes ? `*Clinical Notes:* ${savedRx.notes}\n\n` : '') +
      `Your prescription is safely saved with us! Show this message in-store or visit secondeye.co anytime to order your frames & lenses.`
    : '';

  // Open WhatsApp Direct URI Encoding
  const handleOpenWhatsAppDirect = () => {
    const patientPhone = savedRx?.customerPhone || '';
    const cleanPhone = patientPhone.replace(/\D/g, '');
    const formattedPhone = cleanPhone.startsWith('91') ? cleanPhone : `91${cleanPhone}`;
    const encodedText = encodeURIComponent(whatsAppMessageText);
    window.open(`https://wa.me/${formattedPhone}?text=${encodedText}`, '_blank');
  };

  const handleStartNewTest = () => {
    setSavedRx(null);
    setSavedPrescriptionId(null);
    setIsSuccessModalOpen(false);
    setSubmitError(null);
    setPrintError(null);
    setWhatsappSuccess(false);
    setEmailSuccess(false);
    reset({
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      branchId: user?.branchId ?? '',
      optometristName: 'Dr. Mayur (Senior Optometrist)',
      sphOd: '',
      cylOd: '',
      axisOd: '',
      addOd: '',
      sphOs: '',
      cylOs: '',
      axisOs: '',
      addOs: '',
      pd: '',
      notes: '',
    });
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3B0B24] text-white shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
          </div>
          <div>
            <h2 className="text-xl font-bold text-neutral-900 font-display">New Walk-in Eye Examination</h2>
            <p className="text-xs text-neutral-500">Record patient optical powers and issue prescription slip</p>
          </div>
        </div>
      </div>

      {submitError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-700">
          ⚠️ {submitError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Patient Information Card */}
        <div className="card p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-neutral-100 pb-3">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#3B0B24]/10 text-[#3B0B24] font-bold text-xs">
              1
            </span>
            <h3 className="text-sm font-bold text-neutral-900 uppercase tracking-wider">Patient Details</h3>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Full Name *</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Rahul Sharma"
                {...register('customerName', { required: true })}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Phone Number (10 Digits) *</label>
              <input
                type="tel"
                className="input font-mono"
                placeholder="e.g. 9822012345"
                maxLength={10}
                {...register('customerPhone', { required: true })}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Email Address (Optional)</label>
              <input
                type="email"
                className="input"
                placeholder="patient@gmail.com"
                {...register('customerEmail')}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Fulfilling Branch *</label>
              <select
                className="input"
                {...register('branchId')}
                disabled={user?.role === 'Branch Manager' && Boolean(user?.branchId)}
              >
                <option value="">-- Pune Flagship / Primary Branch --</option>
                {branches?.map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.branch_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Examining Optometrist Name</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Dr. Mayur (Senior Optometrist)"
                {...register('optometristName')}
              />
            </div>
          </div>
        </div>

        {/* Optical Powers Grid Card */}
        <div className="card p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#3B0B24]/10 text-[#3B0B24] font-bold text-xs">
                2
              </span>
              <h3 className="text-sm font-bold text-neutral-900 uppercase tracking-wider">Refraction & Powers (OD / OS)</h3>
            </div>
            <button
              type="button"
              onClick={handleCopyOdToOs}
              className="text-xs font-bold text-[#3B0B24] hover:text-[#2A081A] hover:underline self-start sm:self-auto flex items-center gap-1"
            >
              <span>Duplicate OD ➔ OS</span>
            </button>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {/* Right Eye (OD) */}
            <div className="rounded-xl border border-neutral-200 bg-neutral-50/50 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-neutral-200/80 pb-2">
                <span className="text-xs font-bold text-[#3B0B24] uppercase tracking-wider">Right Eye (OD)</span>
                <span className="text-[11px] text-neutral-500 font-medium">Oculus Dexter</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Sphere (SPH)</label>
                  <input
                    type="text"
                    className="input !py-1.5 text-xs font-mono font-bold"
                    placeholder="0.00"
                    {...register('sphOd')}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Cylinder (CYL)</label>
                  <input
                    type="text"
                    className="input !py-1.5 text-xs font-mono font-bold"
                    placeholder="0.00"
                    {...register('cylOd')}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Axis (°)</label>
                  <input
                    type="text"
                    className="input !py-1.5 text-xs font-mono"
                    placeholder="0°"
                    {...register('axisOd')}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Near Add (ADD)</label>
                  <input
                    type="text"
                    className="input !py-1.5 text-xs font-mono"
                    placeholder="+0.00"
                    {...register('addOd')}
                  />
                </div>
              </div>
            </div>

            {/* Left Eye (OS) */}
            <div className="rounded-xl border border-neutral-200 bg-neutral-50/50 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-neutral-200/80 pb-2">
                <span className="text-xs font-bold text-[#3B0B24] uppercase tracking-wider">Left Eye (OS)</span>
                <span className="text-[11px] text-neutral-500 font-medium">Oculus Sinister</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Sphere (SPH)</label>
                  <input
                    type="text"
                    className="input !py-1.5 text-xs font-mono font-bold"
                    placeholder="0.00"
                    {...register('sphOs')}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Cylinder (CYL)</label>
                  <input
                    type="text"
                    className="input !py-1.5 text-xs font-mono font-bold"
                    placeholder="0.00"
                    {...register('cylOs')}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Axis (°)</label>
                  <input
                    type="text"
                    className="input !py-1.5 text-xs font-mono"
                    placeholder="0°"
                    {...register('axisOs')}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Near Add (ADD)</label>
                  <input
                    type="text"
                    className="input !py-1.5 text-xs font-mono"
                    placeholder="+0.00"
                    {...register('addOs')}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Pupillary Distance (PD) & Clinical Notes */}
          <div className="grid gap-4 sm:grid-cols-3 pt-2">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Pupillary Distance (PD mm) *
              </label>
              <input
                type="text"
                className="input font-mono font-bold"
                placeholder="e.g. 62"
                {...register('pd')}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Clinical Remarks & Lens Recommendations (Optional)
              </label>
              <textarea
                className="input !h-20 text-xs"
                placeholder="e.g. Recommended Blue-cut lenses for high screen usage. Mild astigmatism present."
                {...register('notes')}
              />
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-primary !bg-[#3B0B24] hover:!bg-[#2A081A] px-8 py-3 text-sm font-bold shadow-md transition-all disabled:opacity-50"
          >
            {isSubmitting ? 'Recording Examination...' : 'Save & Issue Prescription'}
          </button>
        </div>
      </form>

      {/* Success Modal */}
      {isSuccessModalOpen && savedRx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="text-center mb-5">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-neutral-900 font-display">Eye Examination Completed!</h3>
              <p className="text-xs text-neutral-500 mt-1">Official prescription record has been saved.</p>
            </div>

            {/* Prescription Details Grid */}
            <div className="bg-neutral-50 rounded-xl p-4 border border-neutral-200/80 mb-5 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-neutral-500">Report Ref #</span>
                <span className="font-mono font-bold text-neutral-900">{savedRx.prescriptionNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Patient Name</span>
                <span className="font-semibold text-neutral-900">{savedRx.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Contact Phone</span>
                <span className="font-mono text-neutral-900">{savedRx.customerPhone}</span>
              </div>
              {savedRx.customerEmail && (
                <div className="flex justify-between">
                  <span className="text-neutral-500">Email</span>
                  <span className="text-neutral-900">{savedRx.customerEmail}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-neutral-500">Examination Date</span>
                <span className="text-neutral-900">{savedRx.date}</span>
              </div>

              {/* Quick Powers Table in Modal */}
              <div className="mt-2 pt-2 border-t border-neutral-200">
                <table className="w-full text-center text-[11px]">
                  <thead>
                    <tr className="text-neutral-500 border-b border-neutral-200">
                      <th className="text-left py-1 font-semibold">Eye</th>
                      <th className="py-1 font-semibold">SPH</th>
                      <th className="py-1 font-semibold">CYL</th>
                      <th className="py-1 font-semibold">AXIS</th>
                      <th className="py-1 font-semibold">ADD</th>
                      <th className="py-1 font-semibold">PD</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 font-mono">
                    <tr>
                      <td className="text-left py-1 font-sans font-bold text-[#3B0B24]">OD</td>
                      <td className="py-1">{savedRx.sphOd || '0.00'}</td>
                      <td className="py-1">{savedRx.cylOd || '0.00'}</td>
                      <td className="py-1">{savedRx.axisOd ? `${savedRx.axisOd}°` : '0°'}</td>
                      <td className="py-1">{savedRx.addOd || '+0.00'}</td>
                      <td className="py-1" rowSpan={2}>{savedRx.pd ? `${savedRx.pd} mm` : '—'}</td>
                    </tr>
                    <tr>
                      <td className="text-left py-1 font-sans font-bold text-[#3B0B24]">OS</td>
                      <td className="py-1">{savedRx.sphOs || '0.00'}</td>
                      <td className="py-1">{savedRx.cylOs || '0.00'}</td>
                      <td className="py-1">{savedRx.axisOs ? `${savedRx.axisOs}°` : '0°'}</td>
                      <td className="py-1">{savedRx.addOs || '+0.00'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2.5">
              {printError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  ⚠️ {printError}
                </div>
              )}

              {/* Print Slip Button */}
              <button
                type="button"
                onClick={handlePrint}
                disabled={isPrinting}
                className="w-full flex items-center justify-center gap-2 bg-[#3B0B24] hover:bg-[#2A081A] text-white py-2.5 px-4 rounded-lg font-bold text-xs transition-colors shadow-sm disabled:opacity-50"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
                <span>{isPrinting ? 'Preparing Print Slip...' : 'Print Prescription Slip'}</span>
              </button>

              {/* WhatsApp Sharing */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleSendWhatsApp}
                  disabled={sendingWhatsApp || whatsappSuccess}
                  className="flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white py-2 px-3 rounded-lg font-semibold text-xs transition-colors shadow-sm disabled:opacity-50"
                >
                  <span>
                    {sendingWhatsApp
                      ? 'Sending...'
                      : whatsappSuccess
                      ? '✓ Sent to WhatsApp'
                      : 'Send to WhatsApp'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenWhatsAppDirect}
                  className="flex items-center justify-center gap-1.5 border border-emerald-600 text-emerald-700 hover:bg-emerald-50 py-2 px-3 rounded-lg font-semibold text-xs transition-colors text-center"
                >
                  <span>Open WhatsApp Direct ↗</span>
                </button>
              </div>

              {/* Email Sharing */}
              <button
                type="button"
                onClick={handleSendEmail}
                disabled={sendingEmail || emailSuccess || !savedRx.customerEmail}
                className="w-full flex items-center justify-center gap-2 border border-neutral-300 text-neutral-700 hover:bg-neutral-50 py-2 px-4 rounded-lg font-semibold text-xs transition-colors disabled:opacity-40"
              >
                <svg className="w-3.5 h-3.5 text-neutral-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                <span>
                  {sendingEmail
                    ? 'Sending Email...'
                    : emailSuccess
                    ? '✓ Sent via Email'
                    : savedRx.customerEmail
                    ? `Send to ${savedRx.customerEmail}`
                    : 'No Email Provided'}
                </span>
              </button>

              {/* Start New Examination */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleStartNewTest}
                  className="w-full py-2 px-4 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-800 font-bold text-xs transition-colors"
                >
                  Start New Eye Examination
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
