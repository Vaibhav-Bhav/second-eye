import { useState, useRef } from 'react';
import { X, ChevronRight, ChevronLeft, Eye, Layers, ClipboardList, Check, Loader2, UploadCloud, Clock, Edit3, FileText } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from 'sonner';
import { formatCurrencyINR } from '@secondeye/utils';
import type { LensOption, ProductVariant, Product } from '@secondeye/types';
import { PrescriptionValuePicker } from '../ui/PrescriptionValuePicker';
import { apiClient } from '../../lib/api-client';
import { PrescriptionOcrUploader } from '../ai/PrescriptionOcrUploader';

interface LensPackageRow {
  id: string;
  name: string;
  description: string | null;
  price: number;
  is_active: boolean;
}

interface LensOptionRow {
  id: string;
  lens_name: string;
  description: string | null;
  additional_price: number;
  is_active: boolean;
}

interface PrescriptionForm {
  rightSph: string;
  rightCyl: string;
  rightAxis: string;
  rightAdd: string;
  leftSph: string;
  leftCyl: string;
  leftAxis: string;
  leftAdd: string;
  patientName: string;
  patientPhone: string;
}

type PowerSubmissionMethod = 'manual' | 'upload' | 'later' | 'saved' | null;

interface LensConfiguratorProps {
  isOpen: boolean;
  onClose: () => void;
  variant: ProductVariant;
  product: Product;
  primaryImage?: string;
  /** When set, the configurator is in "edit" mode — it updates the existing cart row instead of inserting. */
  editCartItemId?: string;
  initialLensTypeId?: string;
  initialLensPackageId?: string;
  initialPrescription?: any;
}

const STEPS = [
  { label: 'Power Type', icon: Eye },
  { label: 'Lens Package', icon: Layers },
  { label: 'Prescription', icon: ClipboardList },
];

export default function LensConfigurator({ isOpen, onClose, variant, product, primaryImage, editCartItemId, initialLensTypeId, initialLensPackageId, initialPrescription }: LensConfiguratorProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [step, setStep] = useState(0);
  const [selectedLensOption, setSelectedLensOption] = useState<LensOptionRow | null>(null);
  const [selectedPackage, setSelectedPackage] = useState<LensPackageRow | null>(null);
  const [powerSubmissionMethod, setPowerSubmissionMethod] = useState<PowerSubmissionMethod>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [selectedSavedPrescriptionId, setSelectedSavedPrescriptionId] = useState<string | null>(null);
  
  const [activePicker, setActivePicker] = useState<{ field: keyof PrescriptionForm, type: 'sph_cyl' | 'axis', title: string } | null>(null);
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [prescription, setPrescription] = useState<PrescriptionForm>({
    rightSph: '', rightCyl: '', rightAxis: '', rightAdd: '',
    leftSph: '', leftCyl: '', leftAxis: '', leftAdd: '',
    patientName: user?.fullName || '', patientPhone: '',
  });

  // Fetch lens_options (power types)
  const { data: lensOptions = [] } = useQuery({
    queryKey: ['lens-options'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lens_options')
        .select('*')
        .eq('is_active', true)
        .order('additional_price');
      if (error) throw error;
      return data as LensOptionRow[];
    },
    enabled: isOpen,
  });

  // Fetch lens_packages (upgrade tiers)
  const { data: lensPackages = [] } = useQuery({
    queryKey: ['lens-packages'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lens_packages')
        .select('*')
        .eq('is_active', true)
        .order('price');
      if (error) throw error;
      return data as LensPackageRow[];
    },
    enabled: isOpen,
  });

  // Fetch dynamic lens package prices matrix
  const { data: packagePrices = [] } = useQuery({
    queryKey: ['lens-package-prices'],
    queryFn: async () => {
      try {
        const { data, error } = await supabase.from('lens_package_prices').select('*');
        if (error) {
          console.warn('lens_package_prices fetch warning:', error.message);
          return [];
        }
        return data || [];
      } catch {
        return [];
      }
    },
    enabled: isOpen,
  });

  // Fetch saved prescriptions
  const { data: savedPrescriptions = [] } = useQuery({
    queryKey: ['saved-prescriptions'],
    queryFn: async () => {
      const data = await apiClient.get<any[]>('/prescriptions');
      return Array.isArray(data) ? data : [];
    },
    enabled: isOpen && !!user,
  });

  const isMultifocal = Boolean(
    selectedLensOption &&
    (selectedLensOption.lens_name.toLowerCase().includes('progressive') ||
     selectedLensOption.lens_name.toLowerCase().includes('bifocal'))
  );

  // Hide package 'Basic Screen Protection' during sale
  const visiblePackages = lensPackages
    .filter((pkg) => pkg.is_active)
    .filter((pkg) => pkg.name.toLowerCase().trim() !== 'basic screen protection');

  const getPackagePrice = (pkg: LensPackageRow): number => {
    if (selectedLensOption) {
      // 1. Look up from packagePrices table by IDs
      const match = packagePrices.find(
        (p: any) => p.lens_option_id === selectedLensOption.id && p.lens_package_id === pkg.id
      );
      if (match && typeof match.price === 'number') {
        return match.price;
      }

      // 2. Progressive dynamic matrix (₹2,999 / ₹5,000 / ₹7,000)
      const optName = selectedLensOption.lens_name.toLowerCase();
      if (optName.includes('progressive')) {
        const pkgName = pkg.name.toLowerCase();
        if (pkgName.includes('classic') || pkgName.includes('standard') || pkgName.includes('basic')) return 2999;
        if (pkgName.includes('anti-glare') || pkgName.includes('premium')) return 5000;
        if (pkgName.includes('blu') || pkgName.includes('screen') || pkgName.includes('elite')) return 7000;
        return 2999;
      }

      // 3. Single Vision dynamic matrix (₹1,499 / ₹2,000 / ₹3,000)
      if (optName.includes('single')) {
        const pkgName = pkg.name.toLowerCase();
        if (pkgName.includes('classic') || pkgName.includes('standard') || pkgName.includes('basic')) return 1499;
        if (pkgName.includes('anti-glare') || pkgName.includes('premium')) return 2000;
        if (pkgName.includes('blu') || pkgName.includes('screen') || pkgName.includes('elite')) return 3000;
      }
    }
    return pkg.price;
  };

  const isZeroPower = selectedLensOption?.lens_name === 'Zero Power';
  const totalSteps = isZeroPower ? 2 : 3;

  const currentPackagePrice = selectedPackage ? getPackagePrice(selectedPackage) : 0;
  const lensPrice = (selectedLensOption?.additional_price || 0) + currentPackagePrice;
  const totalPrice = variant.sellingPrice + lensPrice;

  const handleAddToCart = async (overridePrescriptionId?: string, overrideType?: string) => {
    if (!user) {
      toast.error('Please sign in to add items to your cart.');
      return;
    }

    setIsSubmitting(true);
    try {
      let finalPrescriptionId = overridePrescriptionId || null;
      let finalPrescriptionType = overrideType || 'saved';

      if (!isZeroPower && !overridePrescriptionId) {
        if (powerSubmissionMethod === 'later') {
          finalPrescriptionType = 'later';
          finalPrescriptionId = null;
        } else if (powerSubmissionMethod === 'saved') {
          finalPrescriptionType = 'saved';
          finalPrescriptionId = selectedSavedPrescriptionId;
        } else if (powerSubmissionMethod === 'manual') {
          // POST manual data to save it in profile
          const res: any = await apiClient.post('/prescriptions', { 
            type: 'manual', 
            name: 'Checkout Manual - ' + new Date().toLocaleDateString(),
            details: {
              odSph: prescription.rightSph, odCyl: prescription.rightCyl, odAxis: prescription.rightAxis, odAdd: prescription.rightAdd || '',
              osSph: prescription.leftSph, osCyl: prescription.leftCyl, osAxis: prescription.leftAxis, osAdd: prescription.leftAdd || '',
              pd: ''
            }
          });
          finalPrescriptionType = 'saved';
          finalPrescriptionId = res.id;
        }
      } else if (isZeroPower) {
        finalPrescriptionType = 'none';
        finalPrescriptionId = null;
      }

      const cleanLensTypeId = selectedLensOption?.id && String(selectedLensOption.id).trim() !== '' ? selectedLensOption.id : null;
      const cleanLensPackageId = selectedPackage?.id && String(selectedPackage.id).trim() !== '' ? selectedPackage.id : null;
      const cleanPrescriptionId = finalPrescriptionId && String(finalPrescriptionId).trim() !== '' ? finalPrescriptionId : null;

      if (editCartItemId) {
        // Edit mode: update existing cart item via backend API
        await apiClient.put(`/cart/${editCartItemId}`, {
          lensTypeId: cleanLensTypeId,
          lensPackageId: cleanLensPackageId,
          prescriptionType: finalPrescriptionType || undefined,
          prescriptionId: cleanPrescriptionId,
        });
        queryClient.invalidateQueries({ queryKey: ['cart-items'] });
        toast.success('Lens details updated!');
        onClose();
      } else {
        // Add new cart item via backend API
        await apiClient.post('/cart', {
          variantId: variant.id,
          lensTypeId: cleanLensTypeId,
          lensPackageId: cleanLensPackageId,
          prescriptionId: cleanPrescriptionId,
          prescriptionType: finalPrescriptionType || undefined,
          quantity: 1,
        });
        queryClient.invalidateQueries({ queryKey: ['cart-items'] });
        toast.success('Added to cart with lens configuration!');
        onClose();
      }
    } catch (err: any) {
      console.error('Cart insert failed:', err);
      toast.error(err.message || 'Failed to add to cart.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const canProceed = () => {
    if (step === 0) return !!selectedLensOption;
    if (step === 1) return !!selectedPackage;
    if (step === 2) {
      if (powerSubmissionMethod === 'later') return true;
      if (powerSubmissionMethod === 'upload') return false; // Handled by uploader internal confirm
      if (powerSubmissionMethod === 'saved') return !!selectedSavedPrescriptionId;
      if (powerSubmissionMethod === 'manual') {
        const hasPatient = prescription.patientName.trim() !== '' && prescription.patientPhone.trim() !== '';
        if (isMultifocal) {
          return hasPatient && prescription.rightAdd.trim() !== '' && prescription.leftAdd.trim() !== '';
        }
        return hasPatient;
      }
      return false; 
    }
    return false;
  };

  const handleNext = () => {
    if (step === 1 && isZeroPower) {
      handleAddToCart();
      return;
    }
    if (step === 2 && !powerSubmissionMethod) {
      toast.error('Please select how you want to submit your power.');
      return;
    }
    if (step === 2 && powerSubmissionMethod === 'manual' && isMultifocal) {
      if (!prescription.rightAdd.trim() || !prescription.leftAdd.trim()) {
        toast.error('ADD power is required for Multifocal/Progressive prescriptions.');
        return;
      }
    }
    if (step === totalSteps - 1) {
      handleAddToCart();
      return;
    }
    setStep((s) => s + 1);
  };


  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 bg-white">
          <div className="flex items-center gap-3">
            {primaryImage && (
              <img src={primaryImage} alt="" className="h-10 w-14 rounded-lg object-cover border border-gray-200" />
            )}
            <div>
              <h2 className="font-display text-lg font-bold text-primary">{product.productName}</h2>
              <p className="text-xs text-neutral-500">{variant.color} • {formatCurrencyINR(variant.sellingPrice)}</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-full p-2 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step Progress */}
        <div className="flex items-center gap-2 px-6 py-3 bg-gray-50 border-b border-gray-200">
          {STEPS.slice(0, totalSteps).map((s, i) => (
            <div key={s.label} className="flex items-center gap-2 flex-1">
              <div className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                i < step ? 'bg-success text-white' :
                i === step ? 'bg-primary text-white' :
                'bg-neutral-200 text-neutral-500'
              }`}>
                {i < step ? <Check className="h-4 w-4" /> : i + 1}
              </div>
              <span className={`text-xs font-medium ${i === step ? 'text-primary' : 'text-neutral-500'}`}>
                {s.label}
              </span>
              {i < totalSteps - 1 && <div className="flex-1 h-px bg-neutral-200" />}
            </div>
          ))}
        </div>

        {/* Content */}
        <div className="px-6 py-6 max-h-[60vh] overflow-y-auto bg-white">
          {/* STEP 0: Power Type Selection */}
          {step === 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-neutral-900 mb-4">Select your lens type</h3>
              {lensOptions.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setSelectedLensOption(opt)}
                  className={`w-full flex items-center justify-between rounded-xl border-2 p-4 text-left transition-all ${
                    selectedLensOption?.id === opt.id
                      ? 'border-primary bg-primary/5 shadow-sm'
                      : 'border-gray-200 hover:border-neutral-300 bg-gray-50'
                  }`}
                >
                  <div>
                    <p className="font-bold text-neutral-900">{opt.lens_name}</p>
                    {opt.description && <p className="mt-1 text-xs text-neutral-500">{opt.description}</p>}
                  </div>
                  {opt.additional_price > 0 ? (
                    <span className="text-sm font-bold text-secondary-dark">+{formatCurrencyINR(opt.additional_price)}</span>
                  ) : (
                    <span className="text-xs font-bold text-success">FREE</span>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* STEP 1: Lens Package Selection */}
          {step === 1 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-neutral-900 mb-4">Choose your lens package</h3>
              {visiblePackages.map((pkg) => {
                const pkgPrice = getPackagePrice(pkg);
                return (
                  <button
                    key={pkg.id}
                    onClick={() => setSelectedPackage(pkg)}
                    className={`w-full flex items-center justify-between rounded-xl border-2 p-4 text-left transition-all ${
                      selectedPackage?.id === pkg.id
                        ? 'border-primary bg-primary/5 shadow-sm'
                        : 'border-gray-200 hover:border-neutral-300 bg-gray-50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-neutral-900">{pkg.name}</p>
                        {pkgPrice === 0 && <span className="rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-bold text-success">INCLUDED</span>}
                      </div>
                      {pkg.description && <p className="mt-1 text-xs text-neutral-500">{pkg.description}</p>}
                    </div>
                    {pkgPrice > 0 ? (
                      <span className="text-sm font-bold text-secondary-dark whitespace-nowrap">+{formatCurrencyINR(pkgPrice)}</span>
                    ) : (
                      <span className="text-xs font-bold text-success">FREE</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* STEP 2: Prescription Form / Selection */}
          {step === 2 && !isZeroPower && (
            <div className="space-y-5">
              {!powerSubmissionMethod ? (
                <>
                  <h3 className="text-sm font-bold text-neutral-900 mb-4">How would you like to provide your power?</h3>
                  <div className="space-y-3">
                    <button
                      onClick={() => setPowerSubmissionMethod('later')}
                      className="w-full flex items-center gap-4 rounded-xl border-2 border-gray-200 bg-gray-50 p-4 text-left hover:border-primary hover:bg-primary/5 transition-all"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white border border-gray-200 text-primary">
                        <Clock className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-bold text-neutral-900">Submit Power Later</p>
                        <p className="mt-1 text-xs text-neutral-500">Checkout now and share it with us within 15 days.</p>
                      </div>
                    </button>
                    
                    <button
                      onClick={() => setPowerSubmissionMethod('upload')}
                      className="w-full flex items-center gap-4 rounded-xl border-2 border-gray-200 bg-gray-50 p-4 text-left hover:border-primary hover:bg-primary/5 transition-all"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white border border-gray-200 text-primary">
                        <UploadCloud className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-bold text-neutral-900">Upload Prescription</p>
                        <p className="mt-1 text-xs text-neutral-500">Upload a photo or PDF of your prescription.</p>
                      </div>
                    </button>

                    <button
                      onClick={() => setPowerSubmissionMethod('manual')}
                      className="w-full flex items-center gap-4 rounded-xl border-2 border-gray-200 bg-gray-50 p-4 text-left hover:border-primary hover:bg-primary/5 transition-all"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white border border-gray-200 text-primary">
                        <Edit3 className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-bold text-neutral-900">Enter Power Manually</p>
                        <p className="mt-1 text-xs text-neutral-500">Type in your SPH, CYL, and AXIS values.</p>
                      </div>
                    </button>

                    {user && (
                      <button
                        onClick={() => setPowerSubmissionMethod('saved')}
                        className="w-full flex items-center gap-4 rounded-xl border-2 border-gray-200 bg-gray-50 p-4 text-left hover:border-primary hover:bg-primary/5 transition-all"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white border border-gray-200 text-primary">
                          <ClipboardList className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-bold text-neutral-900">Choose from Saved Prescriptions</p>
                          <p className="mt-1 text-xs text-neutral-500">Select a prescription you have saved to your profile.</p>
                        </div>
                      </button>
                    )}
                  </div>
                </>
              ) : powerSubmissionMethod === 'upload' ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-neutral-900">Upload Prescription</h3>
                      <p className="text-xs text-neutral-500 mt-1">Our AI will automatically extract the values.</p>
                    </div>
                    <button onClick={() => setPowerSubmissionMethod(null)} className="text-xs font-bold text-primary hover:underline">Change</button>
                  </div>
                  <PrescriptionOcrUploader 
                    onVerified={async (extractedData, file) => {
                      setIsSubmitting(true);
                      try {
                        const { supabase } = await import('../../lib/supabase');
                        const fileExt = file.name.split('.').pop();
                        const fileName = `${Math.random().toString(36).substring(7)}_${Date.now()}.${fileExt}`;
                        const filePath = `user_uploads/${fileName}`;

                        const { error: uploadError } = await supabase.storage
                          .from('prescriptions')
                          .upload(filePath, file);

                        if (uploadError) throw uploadError;

                        const { data: { publicUrl } } = supabase.storage
                          .from('prescriptions')
                          .getPublicUrl(filePath);

                        const res: any = await apiClient.post('/prescriptions', {
                          name: `Checkout Upload - ${new Date().toLocaleDateString()}`,
                          type: 'upload',
                          imageUrl: publicUrl,
                          details: {
                            odSph: extractedData.odSph?.toString() || '',
                            odCyl: extractedData.odCyl?.toString() || '',
                            odAxis: extractedData.odAxis?.toString() || '',
                            odAdd: extractedData.odAdd?.toString() || '',
                            osSph: extractedData.osSph?.toString() || '',
                            osCyl: extractedData.osCyl?.toString() || '',
                            osAxis: extractedData.osAxis?.toString() || '',
                            osAdd: extractedData.osAdd?.toString() || '',
                            pd: extractedData.pd?.toString() || '',
                          }
                        });
                        
                        toast.success('Prescription verified and saved!');
                        await handleAddToCart(res.id, 'saved');
                      } catch (err: any) {
                        console.error(err);
                        toast.error(err.message || 'Failed to process prescription upload');
                        setIsSubmitting(false); // only reset if error, success navigates away
                      }
                    }} 
                  />
                </div>
              ) : powerSubmissionMethod === 'manual' ? (
                <>
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-sm font-bold text-neutral-900">Enter your prescription</h3>
                    <button onClick={() => setPowerSubmissionMethod(null)} className="text-xs font-bold text-primary hover:underline">Change</button>
                  </div>
                  <p className="text-xs text-neutral-500 mb-4">You can find these values on your eye prescription from your optometrist.</p>
                  
                  {/* Right Eye */}
                  <div>
                    <p className="text-xs font-bold text-neutral-700 mb-2">Right Eye (OD)</p>
                    <div className={`grid ${isMultifocal ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} gap-3`}>
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-500 mb-1">SPH</label>
                        <button 
                          onClick={() => setActivePicker({ field: 'rightSph', type: 'sph_cyl', title: 'Right Eye SPH' })}
                          className="w-full text-left rounded-lg border border-gray-200 px-3 py-2 text-sm bg-white hover:border-primary transition-colors min-h-[38px]"
                        >
                          {prescription.rightSph || <span className="text-neutral-400">Select</span>}
                        </button>
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-500 mb-1">CYL</label>
                        <button 
                          onClick={() => setActivePicker({ field: 'rightCyl', type: 'sph_cyl', title: 'Right Eye CYL' })}
                          className="w-full text-left rounded-lg border border-gray-200 px-3 py-2 text-sm bg-white hover:border-primary transition-colors min-h-[38px]"
                        >
                          {prescription.rightCyl || <span className="text-neutral-400">Select</span>}
                        </button>
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-500 mb-1">AXIS</label>
                        <button 
                          onClick={() => setActivePicker({ field: 'rightAxis', type: 'axis', title: 'Right Eye AXIS' })}
                          className="w-full text-left rounded-lg border border-gray-200 px-3 py-2 text-sm bg-white hover:border-primary transition-colors min-h-[38px]"
                        >
                          {prescription.rightAxis || <span className="text-neutral-400">Select</span>}
                        </button>
                      </div>
                      {isMultifocal && (
                        <div>
                          <label className="block text-[10px] font-bold text-neutral-700 mb-1">
                            ADD <span className="text-red-600">*</span>
                          </label>
                          <select
                            value={prescription.rightAdd}
                            onChange={(e) => setPrescription(p => ({ ...p, rightAdd: e.target.value }))}
                            className={`w-full rounded-lg border px-3 py-2 text-sm bg-white min-h-[38px] font-medium transition-colors ${
                              !prescription.rightAdd ? 'border-amber-400 bg-amber-50/20' : 'border-gray-200'
                            }`}
                            required
                          >
                            <option value="">Select</option>
                            {['+0.75', '+1.00', '+1.25', '+1.50', '+1.75', '+2.00', '+2.25', '+2.50', '+2.75', '+3.00', '+3.25', '+3.50'].map(val => (
                              <option key={val} value={val}>{val}</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
              
                  {/* Left Eye */}
                  <div>
                    <p className="text-xs font-bold text-neutral-700 mb-2">Left Eye (OS)</p>
                    <div className={`grid ${isMultifocal ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} gap-3`}>
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-500 mb-1">SPH</label>
                        <button 
                          onClick={() => setActivePicker({ field: 'leftSph', type: 'sph_cyl', title: 'Left Eye SPH' })}
                          className="w-full text-left rounded-lg border border-gray-200 px-3 py-2 text-sm bg-white hover:border-primary transition-colors min-h-[38px]"
                        >
                          {prescription.leftSph || <span className="text-neutral-400">Select</span>}
                        </button>
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-500 mb-1">CYL</label>
                        <button 
                          onClick={() => setActivePicker({ field: 'leftCyl', type: 'sph_cyl', title: 'Left Eye CYL' })}
                          className="w-full text-left rounded-lg border border-gray-200 px-3 py-2 text-sm bg-white hover:border-primary transition-colors min-h-[38px]"
                        >
                          {prescription.leftCyl || <span className="text-neutral-400">Select</span>}
                        </button>
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-500 mb-1">AXIS</label>
                        <button 
                          onClick={() => setActivePicker({ field: 'leftAxis', type: 'axis', title: 'Left Eye AXIS' })}
                          className="w-full text-left rounded-lg border border-gray-200 px-3 py-2 text-sm bg-white hover:border-primary transition-colors min-h-[38px]"
                        >
                          {prescription.leftAxis || <span className="text-neutral-400">Select</span>}
                        </button>
                      </div>
                      {isMultifocal && (
                        <div>
                          <label className="block text-[10px] font-bold text-neutral-700 mb-1">
                            ADD <span className="text-red-600">*</span>
                          </label>
                          <select
                            value={prescription.leftAdd}
                            onChange={(e) => setPrescription(p => ({ ...p, leftAdd: e.target.value }))}
                            className={`w-full rounded-lg border px-3 py-2 text-sm bg-white min-h-[38px] font-medium transition-colors ${
                              !prescription.leftAdd ? 'border-amber-400 bg-amber-50/20' : 'border-gray-200'
                            }`}
                            required
                          >
                            <option value="">Select</option>
                            {['+0.75', '+1.00', '+1.25', '+1.50', '+1.75', '+2.00', '+2.25', '+2.50', '+2.75', '+3.00', '+3.25', '+3.50'].map(val => (
                              <option key={val} value={val}>{val}</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>

                  {isMultifocal && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                      <span className="font-extrabold text-amber-700 mt-0.5">*</span>
                      <span>
                        <strong>ADD power is required for Multifocal/Progressive prescriptions</strong> (+0.75 to +3.50).
                      </span>
                    </div>
                  )}

              <div className="border-t border-gray-200 pt-4 mt-6">
                <p className="text-xs font-bold text-neutral-700 mb-2">Patient Details</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-medium text-neutral-500 mb-1">Name *</label>
                    <input type="text" required className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary"
                      value={prescription.patientName} onChange={(e) => setPrescription(p => ({ ...p, patientName: e.target.value }))} />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-neutral-500 mb-1">Phone *</label>
                    <input type="tel" required className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary"
                      value={prescription.patientPhone} onChange={(e) => setPrescription(p => ({ ...p, patientPhone: e.target.value }))} />
                  </div>
                </div>
              </div>
            </>
            ) : powerSubmissionMethod === 'later' ? (
              <div className="py-6 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 mb-4">
                  <Check className="h-8 w-8 text-primary" />
                </div>
                <h3 className="text-lg font-bold text-neutral-900 mb-2">We'll get your power later!</h3>
                <p className="text-sm text-neutral-600">You can proceed with checkout now. Our team will contact you to collect your prescription, or you can update it in your account within 15 days.</p>
                <button onClick={() => setPowerSubmissionMethod(null)} className="mt-6 text-sm font-bold text-primary hover:underline">Choose a different option</button>
              </div>
            ) : powerSubmissionMethod === 'saved' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-neutral-900">Select a Saved Prescription</h3>
                  <button onClick={() => setPowerSubmissionMethod(null)} className="text-xs font-bold text-primary hover:underline">Change</button>
                </div>
                {savedPrescriptions.length === 0 ? (
                  <p className="text-sm text-neutral-500 text-center py-4">No saved prescriptions found in your profile.</p>
                ) : (
                  <div className="space-y-3">
                    {savedPrescriptions.map(p => (
                      <button
                        key={p.id}
                        onClick={() => setSelectedSavedPrescriptionId(p.id)}
                        className={`w-full text-left p-4 border-2 rounded-xl transition-all ${
                          selectedSavedPrescriptionId === p.id ? 'border-primary bg-primary/5 shadow-sm' : 'border-gray-200 hover:border-neutral-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-4">
                          <div className="h-12 w-12 shrink-0 rounded bg-gray-100 flex items-center justify-center overflow-hidden border border-gray-200">
                            {p.type === 'upload' ? (
                              (p.imageUrl || '').toLowerCase().endsWith('.pdf') ? (
                                <FileText className="w-6 h-6 text-red-500" />
                              ) : p.imageUrl ? (
                                <img 
                                  src={p.imageUrl} 
                                  alt="Prescription" 
                                  className="h-full w-full object-cover"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                    if (e.currentTarget.parentElement) {
                                      e.currentTarget.parentElement.innerHTML = '<svg class="w-6 h-6 text-gray-400" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>';
                                    }
                                  }}
                                />
                              ) : (
                                <ClipboardList className="h-5 w-5 text-gray-400" />
                              )
                            ) : (
                              <Edit3 className="h-5 w-5 text-gray-400" />
                            )}
                          </div>
                          <div>
                            <h4 className="font-bold text-sm text-neutral-900">{p.name || 'Unnamed Prescription'}</h4>
                            <p className="text-xs text-gray-500 font-medium uppercase tracking-wider mt-1">{p.type === 'upload' ? 'Uploaded PDF' : 'Manual Entry'}</p>
                            <p className="text-xs text-neutral-400 mt-1">Added on {new Date(p.createdAt).toLocaleDateString()}</p>
                            <div className="text-sm font-medium text-gray-900 mt-1">
                              OD: {p.od_sph || p.details?.odSph || 0} | OS: {p.os_sph || p.details?.osSph || 0}
                            </div>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
            </div>
          )}
        </div>

        {/* Footer — Price Summary + Navigation */}
        <div className="border-t border-gray-200 bg-gray-50 px-6 py-4">
          {/* Running Total */}
          <div className="flex items-center justify-between mb-4">
            <div className="text-sm text-neutral-600">
              <span>Frame: {formatCurrencyINR(variant.sellingPrice)}</span>
              {lensPrice > 0 && <span className="ml-2">+ Lenses: {formatCurrencyINR(lensPrice)}</span>}
            </div>
            <div className="text-lg font-bold text-primary">{formatCurrencyINR(totalPrice)}</div>
          </div>

          <div className="flex items-center gap-3">
            {step > 0 && (
              <button
                onClick={() => setStep((s) => s - 1)}
                className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm font-medium text-neutral-700 hover:bg-gray-50 transition-colors"
              >
                <ChevronLeft className="h-4 w-4" /> Back
              </button>
            )}
            <button
              onClick={handleNext}
              disabled={!canProceed() || isSubmitting}
              className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-bold text-white transition-colors hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Adding...</>
              ) : step === totalSteps - 1 || (step === 1 && isZeroPower) ? (
                <>ADD TO CART</>
              ) : (
                <>Continue <ChevronRight className="h-4 w-4" /></>
              )}
            </button>
          </div>
        </div>
      </div>

      <PrescriptionValuePicker 
        isOpen={!!activePicker}
        onClose={() => setActivePicker(null)}
        onSelect={(val) => {
          if (activePicker) {
            setPrescription(p => ({ ...p, [activePicker.field]: val }));
          }
        }}
        title={activePicker?.title || ''}
        type={activePicker?.type || 'sph_cyl'}
      />
    </div>
  );
}
