import { useState, useRef } from 'react';
import { UploadCloud, ScanLine, CheckCircle2, AlertTriangle, X, Eye } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { toast } from 'sonner';

interface PrescriptionData {
  odSph: string | null;
  odCyl: string | null;
  odAxis: string | null;
  odAdd: string | null;
  osSph: string | null;
  osCyl: string | null;
  osAxis: string | null;
  osAdd: string | null;
  pd: string | null;
  confidenceScore: number;
}

interface Props {
  onVerified: (prescriptionData: PrescriptionData, file: File) => void;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api/v1';

export function PrescriptionOcrUploader({ onVerified }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [isScanning, setIsScanning] = useState(false);
  const [extractedData, setExtractedData] = useState<PrescriptionData | null>(null);
  const [showVerification, setShowVerification] = useState(false);
  const [error, setError] = useState<string>('');

  // Editable form state for user corrections
  const [formData, setFormData] = useState<PrescriptionData>({
    odSph: '', odCyl: '', odAxis: '', odAdd: '',
    osSph: '', osCyl: '', osAxis: '', osAdd: '',
    pd: '', confidenceScore: 0,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setError('');
    let processedFile = selectedFile;

    // ── HEIC Conversion Trap ──
    if (
      selectedFile.type === 'image/heic' ||
      selectedFile.name.toLowerCase().endsWith('.heic')
    ) {
      try {
        toast.info('Converting HEIC image...');
        const { default: heic2any } = await import('heic2any');
        const convertedBlob = await heic2any({
          blob: selectedFile,
          toType: 'image/jpeg',
          quality: 0.85,
        });
        const blob = Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob;
        processedFile = new File([blob], selectedFile.name.replace(/\.heic$/i, '.jpg'), {
          type: 'image/jpeg',
        });
      } catch (heicErr) {
        console.error('HEIC conversion failed:', heicErr);
        toast.error('Failed to convert HEIC image. Please use JPG or PNG.');
        setError('HEIC conversion failed. Try uploading a JPG or PNG instead.');
        return;
      }
    }

    setFile(processedFile);
    setPreviewUrl(URL.createObjectURL(processedFile));
    setIsScanning(true);

    // ── Upload to OCR endpoint ──
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token ?? null;

      const fd = new FormData();
      fd.append('prescriptionImage', processedFile);

      const res = await fetch(`${API_BASE}/prescriptions/extract`, {
        method: 'POST',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: fd,
      });

      const body = await res.json();

      if (!res.ok || !body.success) {
        throw new Error(body.message || 'OCR extraction failed.');
      }

      const data = body.data as PrescriptionData;
      setExtractedData(data);
      setFormData({
        odSph: data.odSph ?? '',
        odCyl: data.odCyl ?? '',
        odAxis: data.odAxis ?? '',
        odAdd: data.odAdd ?? '',
        osSph: data.osSph ?? '',
        osCyl: data.osCyl ?? '',
        osAxis: data.osAxis ?? '',
        osAdd: data.osAdd ?? '',
        pd: data.pd ?? '',
        confidenceScore: data.confidenceScore ?? 0,
      });
      setShowVerification(true);
    } catch (err: any) {
      console.error('OCR Error:', err);
      setError(err.message || 'Failed to extract prescription.');
      toast.error('AI could not read this prescription. Please enter details manually.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleFormChange = (field: keyof PrescriptionData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleConfirm = () => {
    if (!file) return;
    onVerified(formData, file);
    setShowVerification(false);
  };

  const handleCloseModal = () => {
    setShowVerification(false);
  };

  const confidenceColor = (score: number) => {
    if (score >= 80) return 'bg-emerald-100 text-emerald-700 border-emerald-300';
    if (score >= 50) return 'bg-amber-100 text-amber-700 border-amber-300';
    return 'bg-red-100 text-red-700 border-red-300';
  };

  const confidenceIcon = (score: number) => {
    if (score >= 80) return <CheckCircle2 className="w-4 h-4" />;
    return <AlertTriangle className="w-4 h-4" />;
  };

  // ── Input field helper ──
  const renderField = (label: string, field: keyof PrescriptionData) => (
    <div>
      <label className="block text-xs font-medium text-neutral-500 mb-1">{label}</label>
      <input
        type="text"
        value={formData[field]?.toString() ?? ''}
        onChange={(e) => handleFormChange(field, e.target.value)}
        className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm
                   focus:outline-none focus:ring-2 focus:ring-[#5A0A2B]/30 focus:border-[#5A0A2B]
                   transition-all duration-200 bg-white"
        placeholder="—"
      />
    </div>
  );

  return (
    <>
      {/* ── Default Upload Dropzone ── */}
      {!isScanning && !showVerification && (
        <div
          onClick={() => fileInputRef.current?.click()}
          className="relative cursor-pointer rounded-2xl border-2 border-dashed border-neutral-300
                     hover:border-[#5A0A2B] hover:bg-[#5A0A2B]/[0.02]
                     transition-all duration-300 p-8 text-center group"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/heic,application/pdf"
            onChange={handleFileUpload}
            className="hidden"
          />
          <div className="flex flex-col items-center gap-3">
            <div className="w-14 h-14 rounded-full bg-[#5A0A2B]/10 flex items-center justify-center
                            group-hover:bg-[#5A0A2B]/20 transition-colors duration-300">
              <UploadCloud className="w-7 h-7 text-[#5A0A2B]" />
            </div>
            <div>
              <p className="text-sm font-semibold text-neutral-700 group-hover:text-[#5A0A2B] transition-colors">
                Upload Prescription
              </p>
              <p className="text-xs text-neutral-400 mt-1">
                JPG, PNG, PDF, HEIC — Max 5MB
              </p>
            </div>
          </div>

          {/* Preview thumbnail if file was already picked */}
          {previewUrl && !error && (
            <div className="mt-4 flex items-center gap-3 justify-center">
              <img src={previewUrl} alt="Preview" className="h-12 w-12 rounded-lg object-cover border border-neutral-200" />
              <span className="text-xs text-neutral-500 truncate max-w-[200px]">{file?.name}</span>
            </div>
          )}

          {error && (
            <p className="mt-3 text-xs text-red-500 font-medium">{error}</p>
          )}
        </div>
      )}

      {/* ── Scanning Indicator ── */}
      {isScanning && (
        <div className="rounded-2xl border border-[#5A0A2B]/20 bg-[#5A0A2B]/[0.03] p-10 text-center">
          <div className="flex flex-col items-center gap-4">
            <div className="relative">
              <div className="w-16 h-16 rounded-full border-4 border-[#5A0A2B]/20 border-t-[#5A0A2B]
                              animate-spin" />
              <ScanLine className="w-6 h-6 text-[#5A0A2B] absolute top-1/2 left-1/2
                                   -translate-x-1/2 -translate-y-1/2" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#5A0A2B]">AI is decoding your prescription…</p>
              <p className="text-xs text-neutral-400 mt-1">This usually takes 15 to 20 seconds</p>
            </div>
          </div>
        </div>
      )}

      {/* ── Verification Modal ── */}
      {showVerification && extractedData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100 bg-neutral-50/80">
              <div className="flex items-center gap-3">
                <Eye className="w-5 h-5 text-[#5A0A2B]" />
                <h3 className="text-lg font-bold text-neutral-800">Verify Extracted Prescription</h3>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs
                                  font-semibold border ${confidenceColor(formData.confidenceScore as number)}`}>
                  {confidenceIcon(formData.confidenceScore as number)}
                  {formData.confidenceScore}% Confidence
                </span>
              </div>
              <button
                onClick={handleCloseModal}
                className="p-1.5 rounded-lg hover:bg-neutral-200 transition-colors"
              >
                <X className="w-5 h-5 text-neutral-500" />
              </button>
            </div>

            {/* Modal Body — Side by Side */}
            <div className="flex-1 overflow-y-auto p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                {/* Left Column: Original Image */}
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold text-neutral-600 uppercase tracking-wider">
                    Original Document
                  </h4>
                  <div className="rounded-xl border border-neutral-200 bg-neutral-50 overflow-hidden">
                    {file?.type === 'application/pdf' ? (
                      <iframe
                        src={previewUrl}
                        className="w-full h-[60vh] rounded border border-neutral-200"
                        title="Prescription PDF"
                      />
                    ) : (
                      <img
                        src={previewUrl}
                        alt="Uploaded prescription"
                        className="w-full h-auto max-h-[60vh] object-contain"
                      />
                    )}
                  </div>
                </div>

                {/* Right Column: Editable Form */}
                <div className="space-y-5">
                  <h4 className="text-sm font-semibold text-neutral-600 uppercase tracking-wider">
                    Extracted Data — Review & Correct
                  </h4>

                  {(formData.confidenceScore as number) < 80 && (
                    <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200">
                      <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
                      <p className="text-xs text-amber-700">
                        Low confidence — please carefully verify each value against your document.
                      </p>
                    </div>
                  )}

                  {/* OD (Right Eye) */}
                  <div>
                    <p className="text-xs font-bold text-[#5A0A2B] mb-2 uppercase tracking-wider">
                      OD — Right Eye
                    </p>
                    <div className="grid grid-cols-4 gap-3">
                      {renderField('SPH', 'odSph')}
                      {renderField('CYL', 'odCyl')}
                      {renderField('AXIS', 'odAxis')}
                      {renderField('ADD', 'odAdd')}
                    </div>
                  </div>

                  {/* OS (Left Eye) */}
                  <div>
                    <p className="text-xs font-bold text-[#5A0A2B] mb-2 uppercase tracking-wider">
                      OS — Left Eye
                    </p>
                    <div className="grid grid-cols-4 gap-3">
                      {renderField('SPH', 'osSph')}
                      {renderField('CYL', 'osCyl')}
                      {renderField('AXIS', 'osAxis')}
                      {renderField('ADD', 'osAdd')}
                    </div>
                  </div>

                  {/* PD */}
                  <div className="max-w-[120px]">
                    {renderField('PD (mm)', 'pd')}
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-neutral-100 bg-neutral-50/80 flex items-center justify-end gap-3">
              <button
                onClick={handleCloseModal}
                className="px-5 py-2.5 rounded-xl text-sm font-medium text-neutral-600
                           hover:bg-neutral-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirm}
                className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white
                           bg-[#5A0A2B] hover:bg-[#5A0A2B]/90 shadow-lg shadow-[#5A0A2B]/25
                           transition-all duration-200 active:scale-[0.98]"
              >
                Confirm & Save
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
