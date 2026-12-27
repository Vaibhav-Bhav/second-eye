import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { X, Eye, Layers, ClipboardList, Check, Loader2, UploadCloud, Clock, Edit3, FileText } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useCart } from '../../contexts/CartContext';
import { toast } from 'sonner';
import { formatCurrencyINR } from '@secondeye/utils';
import type { ProductVariant, Product } from '@secondeye/types';
import { PrescriptionValuePicker } from '../ui/PrescriptionValuePicker';
import { apiClient } from '../../lib/api-client';
import { PrescriptionOcrUploader } from '../ai/PrescriptionOcrUploader';
import { sanitizeUuid } from '../../lib/sanitize-uuid';

// ============================================================================
// TYPES
// ============================================================================

export interface LensOption {
  id: string;
  lens_name: string;
  name?: string;
  description: string;
  category: 'single_vision_group' | 'progressive_group';
  display_order: number;
}

export interface PowerTypeOption {
  id: string;
  name: string;
  lens_name?: string;
  description: string;
  category: 'single_vision_group' | 'progressive_group';
  display_order?: number;
}

export const POWER_TYPE_OPTIONS: PowerTypeOption[] = [
  {
    id: '7e66830d-3955-43c1-a96e-cb352461a34a',
    name: 'Single Vision',
    lens_name: 'Single Vision',
    description: 'Corrective lenses for a single field of vision (near or distance).',
    category: 'single_vision_group',
    display_order: 1,
  },
  {
    id: '0294ba8d-05db-4114-b3a9-c6e56b75adfe',
    name: 'Progressive Lenses',
    lens_name: 'Progressive Lenses',
    description: 'Seamless multifocal lenses for distance, intermediate, and near vision without dividing lines.',
    category: 'progressive_group',
    display_order: 2,
  },
  {
    id: 'c4577269-47ca-4f8d-8e16-07d71219a817',
    name: 'Zero Power',
    lens_name: 'Zero Power',
    description: 'Non-prescription blue-cut & anti-glare lenses for style or digital screens.',
    category: 'single_vision_group',
    display_order: 3,
  },
  {
    id: '7e66830d-3955-43c1-a96e-cb3524610003',
    name: 'Reading',
    lens_name: 'Reading',
    description: 'Dedicated near-vision magnification for clear, strain-free reading.',
    category: 'single_vision_group',
    display_order: 4,
  },
  {
    id: 'e1d20be5-98cf-4715-8e11-dade64008958',
    name: 'Bifocal',
    lens_name: 'Bifocal',
    description: 'Dual-segment lenses with distinct reading zone and distance vision.',
    category: 'progressive_group',
    display_order: 5,
  },
];

export interface LensPackage {
  id: string;
  name: string;
  description: string;
  price: number;
  features: string[];
  category: 'single_vision_group' | 'progressive_group';
  display_order: number;
}

export const FALLBACK_PACKAGES: LensPackage[] = [
  // Single Vision Group (Single Vision, Zero Power, Reading)
  {
    id: '8a000001-0000-0000-0000-000000000001',
    name: 'Standard BLUE Protection',
    description: 'Standard everyday blue light blocking protection',
    price: 750,
    features: ['Blue Light Block', 'UV400 Shield', 'Scratch Resistant'],
    category: 'single_vision_group',
    display_order: 1,
  },
  {
    id: '8a000001-0000-0000-0000-000000000002',
    name: 'Premium Low Reflection BLUE Protection',
    description: 'Easy to clean, anti-glare & blue light block',
    price: 999,
    features: ['Easy to clean', 'Anti-glare', 'Blue light block'],
    category: 'single_vision_group',
    display_order: 2,
  },
  {
    id: '8a000001-0000-0000-0000-000000000003',
    name: 'Driving Lenses',
    description: 'Specialized contrast-enhancing anti-glare for night and day driving',
    price: 1499,
    features: ['Drive Coat', 'Blue Light Block', 'Low Reflection'],
    category: 'single_vision_group',
    display_order: 3,
  },
  {
    id: '8a000001-0000-0000-0000-000000000004',
    name: 'High Index Lenses',
    description: 'Ultra-thin lightweight high index lenses for higher powers',
    price: 1999,
    features: ['Thinnest Lens', 'Blue Light Block', 'Low Reflection', 'Smudge Resistance'],
    category: 'single_vision_group',
    display_order: 4,
  },
  // Progressive Group (Progressive, Bifocal)
  {
    id: '8a000002-0000-0000-0000-000000000001',
    name: 'Standard BLUE Protection',
    description: 'Multifocal corridor with everyday digital blue protection',
    price: 999,
    features: ['Standard Corridor', 'Blue Light Block', 'Anti-Glare'],
    category: 'progressive_group',
    display_order: 1,
  },
  {
    id: '8a000002-0000-0000-0000-000000000002',
    name: 'Wider Low Reflection BLUE Protection',
    description: 'Expanded viewing zones with minimal side distortion',
    price: 1499,
    features: ['Wider Corridor', 'Blue Light Block', 'Easy to Clean'],
    category: 'progressive_group',
    display_order: 2,
  },
  {
    id: '8a000002-0000-0000-0000-000000000003',
    name: 'Driving Lenses',
    description: 'Optimized multi-distance corridor with anti-headlight drivecoat',
    price: 1999,
    features: ['Drivecoat', 'Blue Light Block', 'Anti-Glare'],
    category: 'progressive_group',
    display_order: 3,
  },
  {
    id: '8a000002-0000-0000-0000-000000000004',
    name: 'High Index Lenses',
    description: 'Ultra-light thin progressive lenses with high aesthetic appeal',
    price: 2499,
    features: ['Thinnest Lenses', 'Blue Light Block', 'Drive Coat', 'Smudge Resistance'],
    category: 'progressive_group',
    display_order: 4,
  },
];

export interface LensAddon {
  id: string;
  name: string;
  description: string;
  price: number;
  is_default: boolean;
}

export const FALLBACK_ADDONS: Record<string, LensAddon[]> = {
  single_vision_group: [
    { id: 'addon_sv_clear', name: 'Clear (Default)', description: 'Transparent optical lenses suitable for day and night use', price: 0, is_default: true },
    { id: 'addon_sv_photo', name: 'Photochromatic', description: 'Lenses turn dark like sunglasses outdoors in sunlight and stay clear indoors', price: 500, is_default: false },
  ],
  progressive_group: [
    { id: 'addon_prog_clear', name: 'Clear (Default)', description: 'Transparent multifocal lenses suitable for day and night use', price: 0, is_default: true },
    { id: 'addon_prog_photo', name: 'Photochromatic', description: 'Multifocal lenses darken outdoors under UV light and return clear indoors', price: 1000, is_default: false },
  ],
};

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
  { step: 1 as const, label: 'Power Type', icon: Eye },
  { step: 2 as const, label: 'Lens Package', icon: Layers },
  { step: 3 as const, label: 'Prescription', icon: ClipboardList },
];

export default function LensConfigurator({
  isOpen,
  onClose,
  variant,
  product,
  primaryImage,
  editCartItemId,
  initialLensTypeId,
  initialLensPackageId,
  initialPrescription,
}: LensConfiguratorProps) {
  const { user } = useAuth();
  const { addToCart } = useCart();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // ── State Management ──
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedOption, setSelectedOption] = useState<LensOption | null>(null);
  const [selectedPackage, setSelectedPackage] = useState<LensPackage | null>(null);
  const [selectedAddon, setSelectedAddon] = useState<LensAddon | null>(null);
  const [tempAddon, setTempAddon] = useState<LensAddon | null>(null);
  const [isAddonModalOpen, setIsAddonModalOpen] = useState(false);
  const [authError, setAuthError] = useState(false);

  // Prescription Step State
  const [powerSubmissionMethod, setPowerSubmissionMethod] = useState<PowerSubmissionMethod>(null);
  const [selectedSavedPrescriptionId, setSelectedSavedPrescriptionId] = useState<string | null>(null);
  const [activePicker, setActivePicker] = useState<{ field: keyof PrescriptionForm; type: 'sph_cyl' | 'axis'; title: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [prescription, setPrescription] = useState<PrescriptionForm>({
    rightSph: '', rightCyl: '', rightAxis: '', rightAdd: '',
    leftSph: '', leftCyl: '', leftAxis: '', leftAdd: '',
    patientName: user?.fullName || '', patientPhone: '',
  });

  // ── Supabase Queries ──
  // Load active power types
  const { data: optionsData } = useQuery<LensOption[]>({
    queryKey: ['lens-options-configurator'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lens_options')
        .select('*')
        .eq('is_active', true)
        .order('display_order', { ascending: true });
      if (error) throw error;
      return (data || []) as LensOption[];
    },
    enabled: isOpen,
  });

  const sortedOptions: LensOption[] = ((optionsData && optionsData.length > 0) ? optionsData : POWER_TYPE_OPTIONS).map((opt, idx) => ({
    id: opt.id,
    lens_name: opt.lens_name || (opt as any).name || '',
    name: (opt as any).name || opt.lens_name || '',
    description: opt.description,
    category: opt.category,
    display_order: opt.display_order || idx + 1,
  })).sort(
    (a, b) => (a.display_order || 0) - (b.display_order || 0)
  );
  const options = sortedOptions;

  // Load active packages
  const { data: dbPackages = [] } = useQuery<LensPackage[]>({
    queryKey: ['lens-packages-configurator'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lens_packages')
        .select('*')
        .eq('is_active', true)
        .order('display_order', { ascending: true });
      if (error) throw error;
      return (data || []) as LensPackage[];
    },
    enabled: isOpen,
  });

  const packages = dbPackages.length > 0 ? dbPackages : FALLBACK_PACKAGES;

  // Fetch saved prescriptions for user
  const { data: savedPrescriptions = [] } = useQuery({
    queryKey: ['saved-prescriptions', user?.id],
    queryFn: async () => {
      const data = await apiClient.get<any[]>('/prescriptions');
      return Array.isArray(data) ? data : [];
    },
    enabled: isOpen && !!user,
  });

  // Prepopulate if edit mode or initial props provided
  useEffect(() => {
    if (initialLensTypeId && options.length > 0 && !selectedOption) {
      const match = options.find((o) => o.id === initialLensTypeId);
      if (match) setSelectedOption(match);
    }
  }, [initialLensTypeId, options, selectedOption]);

  useEffect(() => {
    if (initialLensPackageId && packages.length > 0 && !selectedPackage) {
      const match = packages.find((p) => p.id === initialLensPackageId);
      if (match) setSelectedPackage(match);
    }
  }, [initialLensPackageId, packages, selectedPackage]);

  useEffect(() => {
    if (initialPrescription && typeof initialPrescription === 'object') {
      const d = initialPrescription.details || initialPrescription;
      setPrescription((prev) => ({
        ...prev,
        rightSph: d.odSph || d.od_sph || prev.rightSph,
        rightCyl: d.odCyl || d.od_cyl || prev.rightCyl,
        rightAxis: d.odAxis || d.od_axis || prev.rightAxis,
        rightAdd: d.odAdd || d.od_add || prev.rightAdd,
        leftSph: d.osSph || d.os_sph || prev.leftSph,
        leftCyl: d.osCyl || d.os_cyl || prev.leftCyl,
        leftAxis: d.osAxis || d.os_axis || prev.leftAxis,
        leftAdd: d.osAdd || d.os_add || prev.leftAdd,
      }));
      setPowerSubmissionMethod('manual');
    }
  }, [initialPrescription]);

  // Derived helpers
  const isZeroPower = selectedOption?.lens_name === 'Zero Power';
  const isMultifocal = Boolean(
    selectedOption &&
    (selectedOption.category === 'progressive_group' ||
     selectedOption.lens_name.toLowerCase().includes('progressive') ||
     selectedOption.lens_name.toLowerCase().includes('bifocal'))
  );

  // Available packages filtered by category
  const availablePackages = packages.filter((pkg) => pkg.category === selectedOption?.category);

  // Price calculations (normal frame selling_price + lens package + treatment)
  const framePrice = Number((variant as any)?.sellingPrice ?? (variant as any)?.selling_price ?? 0);
  const packagePrice = selectedPackage?.price ? Number(selectedPackage.price) : 0;
  const addonPrice = selectedAddon?.price ? Number(selectedAddon.price) : 0;
  const grandTotal = framePrice + packagePrice + addonPrice;

  // Step 3 validation
  const canProceedStep3 = () => {
    if (isZeroPower) return true;
    if (powerSubmissionMethod === 'later') return true;
    if (powerSubmissionMethod === 'upload') return false; // Handled by OCR confirm callback
    if (powerSubmissionMethod === 'saved') return !!selectedSavedPrescriptionId;
    if (powerSubmissionMethod === 'manual') {
      const hasPatient = prescription.patientName.trim() !== '' && prescription.patientPhone.trim() !== '';
      if (isMultifocal) {
        return hasPatient && prescription.rightAdd.trim() !== '' && prescription.leftAdd.trim() !== '';
      }
      return hasPatient;
    }
    return false;
  };

  // Add to Cart handler
  const handleAddToCart = async (overridePrescriptionId?: string, overrideType?: string, overridePrescriptionData?: any) => {
    if (!user) {
      const currentVariant = variant;
      const prescriptionData = overridePrescriptionData || {
        od_sph: prescription.rightSph,
        od_cyl: prescription.rightCyl,
        od_axis: prescription.rightAxis,
        od_add: prescription.rightAdd,
        os_sph: prescription.leftSph,
        os_cyl: prescription.leftCyl,
        os_axis: prescription.leftAxis,
        os_add: prescription.leftAdd,
      };
      const patientName = prescription.patientName || '';
      const patientPhone = prescription.patientPhone || '';
      const prescriptionMode = isZeroPower ? 'zero_power' : (overrideType || powerSubmissionMethod || 'manual');
      const prescriptionFileUrl = overridePrescriptionData?.file_url || overridePrescriptionData?.image_url || null;

      const variantImg = currentVariant.images?.[0]
        ? (typeof currentVariant.images[0] === 'string' ? currentVariant.images[0] : (currentVariant.images[0] as any).imageUrl || (currentVariant.images[0] as any).image_url)
        : (currentVariant as any).imageUrl || (currentVariant as any).image_url || primaryImage;

      const finalImage = variantImg || primaryImage || '';

      const rxPayload = {
        od: {
          sph: prescriptionData.od_sph ?? (prescriptionData as any).odSph ?? prescription.rightSph ?? '',
          cyl: prescriptionData.od_cyl ?? (prescriptionData as any).odCyl ?? prescription.rightCyl ?? '',
          axis: prescriptionData.od_axis ?? (prescriptionData as any).odAxis ?? prescription.rightAxis ?? '',
          add: prescriptionData.od_add ?? (prescriptionData as any).odAdd ?? prescription.rightAdd ?? '',
        },
        os: {
          sph: prescriptionData.os_sph ?? (prescriptionData as any).osSph ?? prescription.leftSph ?? '',
          cyl: prescriptionData.os_cyl ?? (prescriptionData as any).osCyl ?? prescription.leftCyl ?? '',
          axis: prescriptionData.os_axis ?? (prescriptionData as any).osAxis ?? prescription.leftAxis ?? '',
          add: prescriptionData.os_add ?? (prescriptionData as any).osAdd ?? prescription.leftAdd ?? '',
        },
        patient_name: patientName,
        patient_phone: patientPhone,
        file_url: prescriptionFileUrl || null,
      };

      const pendingItem = {
        productId: sanitizeUuid(product.id),
        variantId: sanitizeUuid(currentVariant.id),
        productName: (product as any).product_name || (product as any).name || product.productName,
        color: currentVariant.color,
        sku: currentVariant.sku,
        image: finalImage,
        imageUrl: finalImage,
        image_url: finalImage,
        price: grandTotal,
        lensTypeId: sanitizeUuid(selectedOption?.id),
        lensPackageId: sanitizeUuid(selectedPackage?.id),
        prescriptionType: prescriptionMode,
        prescription: rxPayload,
        prescriptionData: rxPayload,
        lensCustomization: {
          power_type: selectedOption?.lens_name,
          power_type_id: sanitizeUuid(selectedOption?.id),
          package_name: selectedPackage?.name,
          package_id: sanitizeUuid(selectedPackage?.id),
          package_price: selectedPackage?.price ? Number(selectedPackage.price) : 0,
          addon_name: selectedAddon?.name,
          addon_price: selectedAddon?.price ? Number(selectedAddon.price) : 0,
          prescription_mode: prescriptionMode, // 'manual' | 'upload'
          image_url: finalImage,
          color: currentVariant.color,
          prescription: rxPayload,
          prescription_data: rxPayload,
        },
      };

      localStorage.setItem('secondeye_pending_cart_item', JSON.stringify(pendingItem));
      localStorage.setItem('secondeye_auth_redirect', '/checkout');
      setAuthError(true);
      toast.error('Please sign in to add items to your cart.');

      // Redirect to login exactly 1 second after showing the alert
      setTimeout(() => {
        navigate('/login?redirect=/checkout');
      }, 1000);
      return;
    }

    setIsSubmitting(true);
    try {
      let finalPrescriptionId = sanitizeUuid(overridePrescriptionId) || null;
      let finalPrescriptionType = overrideType || 'saved';
      let prescriptionData = overridePrescriptionData || null;

      if (!isZeroPower && !overridePrescriptionId) {
        if (powerSubmissionMethod === 'later') {
          finalPrescriptionType = 'later';
          finalPrescriptionId = null;
        } else if (powerSubmissionMethod === 'saved') {
          finalPrescriptionType = 'saved';
          finalPrescriptionId = sanitizeUuid(selectedSavedPrescriptionId);
          const savedP = savedPrescriptions.find((p: any) => p.id === selectedSavedPrescriptionId);
          prescriptionData = savedP?.details || savedP || null;
        } else if (powerSubmissionMethod === 'manual') {
          prescriptionData = {
            odSph: prescription.rightSph,
            odCyl: prescription.rightCyl,
            odAxis: prescription.rightAxis,
            odAdd: prescription.rightAdd || '',
            osSph: prescription.leftSph,
            osCyl: prescription.leftCyl,
            osAxis: prescription.leftAxis,
            osAdd: prescription.leftAdd || '',
            patientName: prescription.patientName,
            patientPhone: prescription.patientPhone,
          };
          // Save manual prescription to user profile (non-blocking if it fails)
          try {
            const res: any = await apiClient.post('/prescriptions', {
              type: 'manual',
              name: `Manual Power - ${new Date().toLocaleDateString('en-IN')}`,
              details: prescriptionData,
            });
            if (res?.id) {
              finalPrescriptionType = 'saved';
              finalPrescriptionId = sanitizeUuid(res.id);
            }
          } catch (saveErr) {
            console.warn('[LensConfigurator] Optional prescription save to profile warning:', saveErr);
          }
        }
      } else if (isZeroPower) {
        finalPrescriptionType = 'none';
        finalPrescriptionId = null;
      }

      const cleanLensTypeId = sanitizeUuid(selectedOption?.id);
      const cleanLensPackageId = sanitizeUuid(selectedPackage?.id);
      const cleanPrescriptionId = sanitizeUuid(finalPrescriptionId);

      const customization = {
        power_type: selectedOption?.lens_name,
        power_type_id: cleanLensTypeId,
        package_name: selectedPackage?.name,
        package_id: cleanLensPackageId,
        package_price: selectedPackage?.price ? Number(selectedPackage.price) : 0,
        addon_name: selectedAddon?.name,
        addon_price: selectedAddon?.price ? Number(selectedAddon.price) : 0,
        prescription_data: prescriptionData,
        calculated_item_price: grandTotal,
      };

      if (editCartItemId) {
        // Edit mode
        await apiClient.put(`/cart/${editCartItemId}`, {
          lensTypeId: cleanLensTypeId,
          lensPackageId: cleanLensPackageId,
          prescriptionType: finalPrescriptionType || undefined,
          prescriptionId: cleanPrescriptionId,
          customization,
        });
        queryClient.invalidateQueries({ queryKey: ['cart-items'] });
        toast.success('Lens details updated!');
        onClose();
      } else {
        // If user is already authenticated:
        const currentVariant = variant;
        const variantImg = currentVariant.images?.[0]
          ? (typeof currentVariant.images[0] === 'string' ? currentVariant.images[0] : (currentVariant.images[0] as any).imageUrl || (currentVariant.images[0] as any).image_url)
          : (currentVariant as any).imageUrl || (currentVariant as any).image_url || primaryImage;

        const finalImage = variantImg || primaryImage || '';

        const item = {
          productId: sanitizeUuid(product.id),
          variantId: sanitizeUuid(currentVariant.id),
          productName: (product as any).product_name || (product as any).name || product.productName,
          color: currentVariant.color,
          sku: currentVariant.sku,
          image: finalImage,
          imageUrl: finalImage,
          image_url: finalImage,
          price: grandTotal,
          lensTypeId: cleanLensTypeId,
          lensPackageId: cleanLensPackageId,
          prescriptionId: cleanPrescriptionId,
          prescriptionType: finalPrescriptionType || undefined,
          prescriptionData,
          prescription: prescriptionData,
          customization: {
            ...customization,
            image_url: finalImage,
            color: currentVariant.color,
            prescription: prescriptionData,
          },
          lensCustomization: {
            ...customization,
            image_url: finalImage,
            color: currentVariant.color,
            prescription: prescriptionData,
          },
        };

        await addToCart(item);
        toast.success('Added to cart!');
        onClose();
      }
    } catch (err: any) {
      console.error('Cart insert failed:', err);
      toast.error(err.message || 'Failed to add to cart.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4 bg-white shrink-0">
          <div className="flex items-center gap-3">
            {primaryImage && (
              <img src={primaryImage} alt="" className="h-10 w-14 rounded-lg object-contain border border-neutral-100 bg-neutral-50 p-1" />
            )}
            <div>
              <h2 className="font-display text-base font-bold text-neutral-900">{product.productName}</h2>
              <p className="text-xs text-neutral-500">{variant.color} • <span className="font-semibold text-neutral-800">Frame: ₹{framePrice.toLocaleString('en-IN')}</span></p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-full p-2 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="flex items-center gap-2 px-6 py-3 bg-neutral-50 border-b border-neutral-200 shrink-0">
          {STEPS.map((s, i) => (
            <div key={s.label} className="flex items-center gap-2 flex-1">
              <div className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                step > s.step ? 'bg-emerald-600 text-white' :
                step === s.step ? 'bg-[#3B0B24] text-white shadow-sm' :
                'bg-neutral-200 text-neutral-500'
              }`}>
                {step > s.step ? <Check className="h-4 w-4" /> : s.step}
              </div>
              <span className={`text-xs font-medium ${step === s.step ? 'text-[#3B0B24] font-bold' : 'text-neutral-500'}`}>
                {s.label}
              </span>
              {i < STEPS.length - 1 && <div className="flex-1 h-px bg-neutral-200" />}
            </div>
          ))}
        </div>

        {/* Red warning banner when not signed in */}
        {authError && (
          <div className="mx-6 mt-3 p-3.5 rounded-xl border border-red-200 bg-red-50 text-red-700 flex items-center justify-between animate-in fade-in duration-200 shadow-sm shrink-0">
            <div className="flex items-center gap-2.5">
              <span className="text-base font-bold text-red-600">⚠️</span>
              <p className="text-xs sm:text-sm font-bold text-red-700">Please sign in to add items to your cart.</p>
            </div>
            <span className="text-[11px] font-semibold text-red-600 bg-red-100 px-2 py-0.5 rounded">
              Redirecting to login...
            </span>
          </div>
        )}

        {/* Modal Scrollable Body */}
        <div className="px-6 py-6 overflow-y-auto bg-white flex-1">
          {/* ================================================================ */}
          {/* STEP 1: Power Type (NO PRICES SHOWN)                              */}
          {/* ================================================================ */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-neutral-900">Select your power type</h3>
                <p className="text-xs text-neutral-500 mt-0.5">Choose the type of lens suitable for your vision needs.</p>
              </div>

              <div className="space-y-3">
                {sortedOptions.map((opt) => {
                  const isSelected = selectedOption?.id === opt.id;
                  return (
                    <div
                      key={opt.id}
                      onClick={() => {
                        setSelectedOption(opt);
                        // If category changes, reset package & addon
                        if (selectedOption?.category !== opt.category) {
                          setSelectedPackage(null);
                          setSelectedAddon(null);
                        }
                      }}
                      className={`w-full flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#3B0B24] bg-[#3B0B24]/5 shadow-sm'
                          : 'border-neutral-200 hover:border-neutral-300 bg-white'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-full border-2 mt-0.5 flex items-center justify-center shrink-0 ${
                        isSelected ? 'border-[#3B0B24]' : 'border-neutral-300'
                      }`}>
                        {isSelected && <span className="w-2 h-2 rounded-full bg-[#3B0B24]" />}
                      </span>
                      <div className="flex-1">
                        <p className="font-bold text-neutral-900 text-sm">{opt.lens_name || opt.name}</p>
                        {opt.description && (
                          <p className="mt-1 text-xs text-neutral-500 leading-relaxed">{opt.description}</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* STEP 2: Dynamic Lens Package (Filtered by Category)             */}
          {/* ================================================================ */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-neutral-900">Choose lens package</h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Showing {selectedOption?.category === 'progressive_group' ? 'Progressive & Multifocal' : 'Single Vision'} packages
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs font-semibold text-[#3B0B24] hover:underline"
                >
                  Change Power Type
                </button>
              </div>

              <div className="space-y-3">
                {availablePackages.map((pkg) => {
                  const isSelected = selectedPackage?.id === pkg.id;
                  return (
                    <div
                      key={pkg.id}
                      onClick={() => {
                        setSelectedPackage(pkg);
                        if (selectedOption?.category) {
                          setTempAddon(FALLBACK_ADDONS[selectedOption.category]?.[0] || null);
                        }
                        setIsAddonModalOpen(true);
                      }}
                      className={`w-full rounded-xl border-2 p-4 text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#3B0B24] bg-[#3B0B24]/5 shadow-sm'
                          : 'border-neutral-200 hover:border-neutral-300 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              isSelected ? 'border-[#3B0B24]' : 'border-neutral-300'
                            }`}>
                              {isSelected && <span className="w-2 h-2 rounded-full bg-[#3B0B24]" />}
                            </span>
                            <h4 className="font-bold text-neutral-900 text-sm">{pkg.name}</h4>
                          </div>

                          {pkg.description && (
                            <p className="mt-1 text-xs text-neutral-500 pl-6 leading-relaxed">{pkg.description}</p>
                          )}

                          <div className="flex flex-wrap gap-1.5 mt-2.5 pl-6">
                            {(pkg.id === '8a000001-0000-0000-0000-000000000002' || pkg.name.toLowerCase().includes('premium low reflection')) ? (
                              <span
                                className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-neutral-100 text-neutral-700 border border-neutral-200"
                              >
                                ✓ Easy to clean • Anti-glare • Blue light block
                              </span>
                            ) : (
                              pkg.features?.map((feat: string, i: number) => (
                                <span
                                  key={i}
                                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-neutral-100 text-neutral-700 border border-neutral-200"
                                >
                                  ✓ {feat}
                                </span>
                              ))
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-base font-bold text-[#3B0B24]">
                            ₹{Number(pkg.price).toLocaleString('en-IN')}
                          </span>
                          {isSelected && selectedAddon && (
                            <div className="text-[11px] text-neutral-500 mt-1">
                              {selectedAddon.name} {selectedAddon.price > 0 && `(+₹${selectedAddon.price})`}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* STEP 3: Prescription Form / Submission                           */}
          {/* ================================================================ */}
          {step === 3 && (
            <div className="space-y-5">
              {isZeroPower ? (
                /* Zero Power Summary Screen */
                <div className="py-8 text-center space-y-4">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 mb-2">
                    <Check className="h-8 w-8" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-neutral-900">Zero Power Selected</h3>
                    <p className="text-xs text-neutral-500 max-w-sm mx-auto mt-1">
                      No prescription is needed. Your blue-cut anti-glare protection lenses will be fitted with zero optical power.
                    </p>
                  </div>
                  <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-4 max-w-sm mx-auto text-left text-xs space-y-2">
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Lens Type:</span>
                      <span className="font-bold text-neutral-900">{selectedOption?.lens_name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Lens Package:</span>
                      <span className="font-bold text-neutral-900">{selectedPackage?.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Treatment:</span>
                      <span className="font-bold text-neutral-900">{selectedAddon?.name || 'Clear (Default)'}</span>
                    </div>
                  </div>
                </div>
              ) : !powerSubmissionMethod ? (
                /* Choose Prescription Submission Method */
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900">How would you like to provide your power?</h3>
                    <p className="text-xs text-neutral-500 mt-0.5">Select your preferred method to attach optical values.</p>
                  </div>

                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setPowerSubmissionMethod('later')}
                      className="w-full flex items-center gap-4 rounded-xl border-2 border-neutral-200 bg-neutral-50/50 p-4 text-left hover:border-[#3B0B24] hover:bg-[#3B0B24]/5 transition-all"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white border border-neutral-200 text-[#3B0B24]">
                        <Clock className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-bold text-neutral-900 text-sm">Submit Power Later</p>
                        <p className="mt-0.5 text-xs text-neutral-500">Checkout now and share prescription with us anytime within 15 days.</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPowerSubmissionMethod('upload')}
                      className="w-full flex items-center gap-4 rounded-xl border-2 border-neutral-200 bg-neutral-50/50 p-4 text-left hover:border-[#3B0B24] hover:bg-[#3B0B24]/5 transition-all"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white border border-neutral-200 text-[#3B0B24]">
                        <UploadCloud className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-bold text-neutral-900 text-sm">Upload Prescription</p>
                        <p className="mt-0.5 text-xs text-neutral-500">Upload a photo or PDF of doctor prescription.</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPowerSubmissionMethod('manual')}
                      className="w-full flex items-center gap-4 rounded-xl border-2 border-neutral-200 bg-neutral-50/50 p-4 text-left hover:border-[#3B0B24] hover:bg-[#3B0B24]/5 transition-all"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white border border-neutral-200 text-[#3B0B24]">
                        <Edit3 className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-bold text-neutral-900 text-sm">Enter Power Manually</p>
                        <p className="mt-0.5 text-xs text-neutral-500">Type in SPH, CYL, and AXIS values for each eye.</p>
                      </div>
                    </button>

                    {user && (
                      <button
                        type="button"
                        onClick={() => setPowerSubmissionMethod('saved')}
                        className="w-full flex items-center gap-4 rounded-xl border-2 border-neutral-200 bg-neutral-50/50 p-4 text-left hover:border-[#3B0B24] hover:bg-[#3B0B24]/5 transition-all"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white border border-neutral-200 text-[#3B0B24]">
                          <ClipboardList className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-bold text-neutral-900 text-sm">Choose from Saved Prescriptions</p>
                          <p className="mt-0.5 text-xs text-neutral-500">Select a verified prescription stored in your account.</p>
                        </div>
                      </button>
                    )}
                  </div>
                </div>
              ) : powerSubmissionMethod === 'upload' ? (
                /* OCR Uploader */
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-neutral-900">Upload Prescription</h3>
                      <p className="text-xs text-neutral-500 mt-0.5">Our optical scanner extracts values automatically.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPowerSubmissionMethod(null)}
                      className="text-xs font-bold text-[#3B0B24] hover:underline"
                    >
                      Change Method
                    </button>
                  </div>
                  <PrescriptionOcrUploader
                    onVerified={async (extractedData, file) => {
                      setIsSubmitting(true);
                      try {
                        let publicUrl = '';

                        // 1. Primary: Upload to Cloudflare R2 via backend API
                        try {
                          const formData = new FormData();
                          formData.append('prescriptionImage', file);
                          const uploadRes = await apiClient.post<{ imageUrl?: string; publicUrl?: string; image_url?: string }>('/prescriptions/upload', formData as any);
                          publicUrl = uploadRes?.imageUrl || uploadRes?.publicUrl || uploadRes?.image_url || '';
                        } catch (apiUploadErr) {
                          console.warn('Backend R2 prescription upload failed, falling back to Supabase storage:', apiUploadErr);
                        }

                        // 2. Fallback: Upload to Supabase Storage if R2 upload did not return publicUrl
                        if (!publicUrl) {
                          const fileExt = file.name.split('.').pop() || 'jpg';
                          const fileName = `${Math.random().toString(36).substring(7)}_${Date.now()}.${fileExt}`;
                          const filePath = `user_uploads/${fileName}`;

                          const { error: uploadError } = await supabase.storage
                            .from('prescriptions')
                            .upload(filePath, file);

                          if (uploadError) {
                            console.error('Supabase storage fallback error:', uploadError);
                            throw new Error('Failed to upload prescription image. Please try again.');
                          }

                          const { data: { publicUrl: sbUrl } } = supabase.storage
                            .from('prescriptions')
                            .getPublicUrl(filePath);
                          publicUrl = sbUrl;
                        }

                        if (!user) {
                          await handleAddToCart(undefined, 'upload', {
                            ...extractedData,
                            file_url: publicUrl,
                            image_url: publicUrl,
                          });
                          return;
                        }

                        let savedId: string | undefined = undefined;
                        try {
                          const res: any = await apiClient.post('/prescriptions', {
                            name: `Checkout Upload - ${new Date().toLocaleDateString('en-IN')}`,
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
                            },
                          });
                          savedId = res?.id;
                          toast.success('Prescription verified and saved!');
                        } catch (apiErr) {
                          console.warn('Prescription API save warning, proceeding with cart:', apiErr);
                        }

                        await handleAddToCart(savedId, savedId ? 'saved' : 'upload', {
                          ...extractedData,
                          file_url: publicUrl,
                          image_url: publicUrl,
                        });
                      } catch (err: any) {
                        console.error(err);
                        toast.error(err.message || 'Failed to process prescription upload');
                        setIsSubmitting(false);
                      }
                    }}
                  />
                </div>
              ) : powerSubmissionMethod === 'manual' ? (
                /* Manual Entry Form */
                <>
                  <div className="flex items-center justify-between mb-1">
                    <div>
                      <h3 className="text-sm font-bold text-neutral-900">Enter your prescription</h3>
                      <p className="text-xs text-neutral-500 mt-0.5">Values can be found on your optometrist card.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPowerSubmissionMethod(null)}
                      className="text-xs font-bold text-[#3B0B24] hover:underline"
                    >
                      Change Method
                    </button>
                  </div>

                  {/* Right Eye (OD) */}
                  <div>
                    <p className="text-xs font-bold text-neutral-700 mb-2">Right Eye (OD)</p>
                    <div className={`grid ${isMultifocal ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} gap-3`}>
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-500 mb-1">SPH</label>
                        <button
                          type="button"
                          onClick={() => setActivePicker({ field: 'rightSph', type: 'sph_cyl', title: 'Right Eye SPH' })}
                          className="w-full text-left rounded-lg border border-neutral-200 px-3 py-2 text-sm bg-white hover:border-[#3B0B24] transition-colors min-h-[38px]"
                        >
                          {prescription.rightSph || <span className="text-neutral-400">Select</span>}
                        </button>
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-500 mb-1">CYL</label>
                        <button
                          type="button"
                          onClick={() => setActivePicker({ field: 'rightCyl', type: 'sph_cyl', title: 'Right Eye CYL' })}
                          className="w-full text-left rounded-lg border border-neutral-200 px-3 py-2 text-sm bg-white hover:border-[#3B0B24] transition-colors min-h-[38px]"
                        >
                          {prescription.rightCyl || <span className="text-neutral-400">Select</span>}
                        </button>
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-500 mb-1">AXIS</label>
                        <button
                          type="button"
                          onClick={() => setActivePicker({ field: 'rightAxis', type: 'axis', title: 'Right Eye AXIS' })}
                          className="w-full text-left rounded-lg border border-neutral-200 px-3 py-2 text-sm bg-white hover:border-[#3B0B24] transition-colors min-h-[38px]"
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
                            onChange={(e) => setPrescription((p) => ({ ...p, rightAdd: e.target.value }))}
                            className={`w-full rounded-lg border px-3 py-2 text-sm bg-white min-h-[38px] font-medium transition-colors ${
                              !prescription.rightAdd ? 'border-amber-400 bg-amber-50/20' : 'border-neutral-200'
                            }`}
                            required
                          >
                            <option value="">Select</option>
                            {['+0.75', '+1.00', '+1.25', '+1.50', '+1.75', '+2.00', '+2.25', '+2.50', '+2.75', '+3.00', '+3.25', '+3.50'].map((val) => (
                              <option key={val} value={val}>{val}</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Left Eye (OS) */}
                  <div>
                    <p className="text-xs font-bold text-neutral-700 mb-2">Left Eye (OS)</p>
                    <div className={`grid ${isMultifocal ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} gap-3`}>
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-500 mb-1">SPH</label>
                        <button
                          type="button"
                          onClick={() => setActivePicker({ field: 'leftSph', type: 'sph_cyl', title: 'Left Eye SPH' })}
                          className="w-full text-left rounded-lg border border-neutral-200 px-3 py-2 text-sm bg-white hover:border-[#3B0B24] transition-colors min-h-[38px]"
                        >
                          {prescription.leftSph || <span className="text-neutral-400">Select</span>}
                        </button>
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-500 mb-1">CYL</label>
                        <button
                          type="button"
                          onClick={() => setActivePicker({ field: 'leftCyl', type: 'sph_cyl', title: 'Left Eye CYL' })}
                          className="w-full text-left rounded-lg border border-neutral-200 px-3 py-2 text-sm bg-white hover:border-[#3B0B24] transition-colors min-h-[38px]"
                        >
                          {prescription.leftCyl || <span className="text-neutral-400">Select</span>}
                        </button>
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-500 mb-1">AXIS</label>
                        <button
                          type="button"
                          onClick={() => setActivePicker({ field: 'leftAxis', type: 'axis', title: 'Left Eye AXIS' })}
                          className="w-full text-left rounded-lg border border-neutral-200 px-3 py-2 text-sm bg-white hover:border-[#3B0B24] transition-colors min-h-[38px]"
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
                            onChange={(e) => setPrescription((p) => ({ ...p, leftAdd: e.target.value }))}
                            className={`w-full rounded-lg border px-3 py-2 text-sm bg-white min-h-[38px] font-medium transition-colors ${
                              !prescription.leftAdd ? 'border-amber-400 bg-amber-50/20' : 'border-neutral-200'
                            }`}
                            required
                          >
                            <option value="">Select</option>
                            {['+0.75', '+1.00', '+1.25', '+1.50', '+1.75', '+2.00', '+2.25', '+2.50', '+2.75', '+3.00', '+3.25', '+3.50'].map((val) => (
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

                  <div className="border-t border-neutral-200 pt-4 mt-6">
                    <p className="text-xs font-bold text-neutral-700 mb-2">Patient Details</p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-500 mb-1">Name *</label>
                        <input
                          type="text"
                          required
                          className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm focus:border-[#3B0B24] focus:ring-1 focus:ring-[#3B0B24]"
                          value={prescription.patientName}
                          onChange={(e) => setPrescription((p) => ({ ...p, patientName: e.target.value }))}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-500 mb-1">Phone *</label>
                        <input
                          type="tel"
                          required
                          className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm focus:border-[#3B0B24] focus:ring-1 focus:ring-[#3B0B24]"
                          value={prescription.patientPhone}
                          onChange={(e) => setPrescription((p) => ({ ...p, patientPhone: e.target.value }))}
                        />
                      </div>
                    </div>
                  </div>
                </>
              ) : powerSubmissionMethod === 'later' ? (
                /* Submit Power Later Screen */
                <div className="py-6 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#3B0B24]/10 mb-4">
                    <Check className="h-8 w-8 text-[#3B0B24]" />
                  </div>
                  <h3 className="text-lg font-bold text-neutral-900 mb-2">We'll get your power later!</h3>
                  <p className="text-sm text-neutral-600 max-w-md mx-auto">
                    You can proceed with checkout now. Our optical care team will contact you to collect your prescription, or you can update it in your profile within 15 days.
                  </p>
                  <button
                    type="button"
                    onClick={() => setPowerSubmissionMethod(null)}
                    className="mt-6 text-sm font-bold text-[#3B0B24] hover:underline"
                  >
                    Choose a different option
                  </button>
                </div>
              ) : powerSubmissionMethod === 'saved' ? (
                /* Saved Prescriptions */
                <div className="space-y-4">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-neutral-900">Select a Saved Prescription</h3>
                    <button
                      type="button"
                      onClick={() => setPowerSubmissionMethod(null)}
                      className="text-xs font-bold text-[#3B0B24] hover:underline"
                    >
                      Change Method
                    </button>
                  </div>
                  {savedPrescriptions.length === 0 ? (
                    <p className="text-sm text-neutral-500 text-center py-4">No saved prescriptions found in your profile.</p>
                  ) : (
                    <div className="space-y-3">
                      {savedPrescriptions.map((p: any) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedSavedPrescriptionId(p.id)}
                          className={`w-full text-left p-4 border-2 rounded-xl transition-all ${
                            selectedSavedPrescriptionId === p.id
                              ? 'border-[#3B0B24] bg-[#3B0B24]/5 shadow-sm'
                              : 'border-neutral-200 hover:border-neutral-300 bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-4">
                            <div className="h-12 w-12 shrink-0 rounded bg-neutral-100 flex items-center justify-center overflow-hidden border border-neutral-200">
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
                                    }}
                                  />
                                ) : (
                                  <ClipboardList className="h-5 w-5 text-neutral-400" />
                                )
                              ) : (
                                <Edit3 className="h-5 w-5 text-neutral-400" />
                              )}
                            </div>
                            <div>
                              <h4 className="font-bold text-sm text-neutral-900">{p.name || 'Unnamed Prescription'}</h4>
                              <p className="text-xs text-neutral-500 font-medium uppercase tracking-wider mt-1">
                                {p.type === 'upload' ? 'Uploaded Scan' : 'Manual Entry'}
                              </p>
                              <div className="text-xs font-medium text-neutral-700 mt-1">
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

        {/* ================================================================ */}
        {/* Dynamic Pricing Summary Footer                                   */}
        {/* ================================================================ */}
        <div className="border-t border-neutral-200 bg-white px-6 py-4 flex items-center justify-between shrink-0">
          <div>
            <div className="flex items-baseline gap-2 text-xs text-neutral-500">
              <span className="font-semibold text-neutral-700">Frame: ₹{framePrice.toLocaleString('en-IN')}</span>
              {packagePrice > 0 && <span>+ Lens: ₹{packagePrice.toLocaleString('en-IN')}</span>}
              {addonPrice > 0 && <span>+ Treatment: ₹{addonPrice.toLocaleString('en-IN')}</span>}
            </div>
            <div className="text-xl font-bold text-neutral-900">
              ₹{grandTotal.toLocaleString('en-IN')}
            </div>
          </div>

          {step === 1 && (
            <button
              type="button"
              disabled={!selectedOption}
              onClick={() => setStep(2)}
              className="px-6 py-2.5 bg-[#3B0B24] text-white rounded-xl text-xs font-bold disabled:opacity-50 hover:bg-[#4E0E30] transition-colors shadow-sm"
            >
              Continue →
            </button>
          )}

          {step === 2 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2.5 border border-neutral-200 rounded-xl text-xs font-bold text-neutral-700 hover:bg-neutral-50"
              >
                Back
              </button>
              <button
                type="button"
                disabled={!selectedPackage}
                onClick={() => setIsAddonModalOpen(true)}
                className="px-6 py-2.5 bg-[#3B0B24] text-white rounded-xl text-xs font-bold disabled:opacity-50 hover:bg-[#4E0E30] transition-colors shadow-sm"
              >
                Choose Treatment →
              </button>
            </div>
          )}

          {step === 3 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2.5 border border-neutral-200 rounded-xl text-xs font-bold text-neutral-700 hover:bg-neutral-50"
              >
                Back
              </button>
              <button
                type="button"
                disabled={!canProceedStep3() || isSubmitting}
                onClick={() => handleAddToCart()}
                className="px-6 py-2.5 bg-[#3B0B24] text-white rounded-xl text-xs font-bold disabled:opacity-50 hover:bg-[#4E0E30] transition-colors shadow-sm flex items-center gap-2"
              >
                {isSubmitting ? (
                  <><Loader2 className="h-4 w-4 animate-spin" /> Adding...</>
                ) : (
                  <>ADD TO CART</>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ================================================================ */}
      {/* Treatment / Photochromatic Add-on Pop-up                          */}
      {/* ================================================================ */}
      {isAddonModalOpen && selectedOption && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-neutral-100">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-neutral-900">Choose Lens Treatment</h3>
                <p className="text-xs text-neutral-500 mt-0.5">Select clear lenses or sun-reactive photochromatic</p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddonModalOpen(false)}
                className="text-neutral-400 hover:text-neutral-600 p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              {(FALLBACK_ADDONS[selectedOption.category] || []).map((addon) => {
                const isSelected = tempAddon?.id === addon.id;
                return (
                  <div
                    key={addon.id}
                    onClick={() => setTempAddon(addon)}
                    className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex items-start justify-between ${
                      isSelected
                        ? 'border-[#3B0B24] bg-[#3B0B24]/5 shadow-sm'
                        : 'border-neutral-200 hover:border-neutral-300 bg-white'
                    }`}
                  >
                    <div className="pr-3">
                      <div className="flex items-center gap-2">
                        <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                          isSelected ? 'border-[#3B0B24]' : 'border-neutral-300'
                        }`}>
                          {isSelected && <span className="w-2 h-2 rounded-full bg-[#3B0B24]" />}
                        </span>
                        <span className="text-sm font-bold text-neutral-900">{addon.name}</span>
                      </div>
                      <p className="text-xs text-neutral-500 mt-1 pl-6 leading-relaxed">{addon.description}</p>
                    </div>
                    <span className={`text-xs font-bold whitespace-nowrap ${addon.price === 0 ? 'text-emerald-700' : 'text-[#3B0B24]'}`}>
                      {addon.price === 0 ? 'Free' : `+₹${addon.price}`}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-3 mt-6">
              <button
                type="button"
                onClick={() => setIsAddonModalOpen(false)}
                className="flex-1 py-2.5 border border-neutral-200 text-neutral-700 text-xs font-bold rounded-xl hover:bg-neutral-50"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedAddon(tempAddon);
                  setIsAddonModalOpen(false);
                  setStep(3); // Directly transitions to Step 3: Prescription
                }}
                className="flex-1 py-2.5 bg-[#3B0B24] text-white text-xs font-bold rounded-xl hover:bg-[#4E0E30] shadow-sm"
              >
                Confirm & Proceed
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual SPH/CYL/AXIS Picker modal */}
      <PrescriptionValuePicker
        isOpen={!!activePicker}
        onClose={() => setActivePicker(null)}
        onSelect={(val) => {
          if (activePicker) {
            setPrescription((p) => ({ ...p, [activePicker.field]: val }));
          }
        }}
        title={activePicker?.title || ''}
        type={activePicker?.type || 'sph_cyl'}
      />
    </div>
  );
}
