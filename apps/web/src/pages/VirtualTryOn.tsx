import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Camera,
  CameraOff,
  ChevronLeft,
  ChevronRight,
  Heart,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  WebcamFeed,
  classifyCameraError,
  type CameraErrorInfo,
  type CameraErrorType,
} from '../components/vto/WebcamFeed';
import { VtoCanvas } from '../components/vto/VtoCanvas';
import { ModelErrorBoundary } from '../components/vto/ModelErrorBoundary';
import { DEFAULT_MODEL_ROTATION_Y } from '../components/vto/modelUtils';
import { useFaceTracking } from '../hooks/useFaceTracking';
import { useAuth } from '../contexts/AuthContext';
import { useWishlistIds } from '../hooks/useWishlistIds';
import { apiClient } from '../lib/api-client';
import { supabase } from '../lib/supabase';
import { getSwatchStyle } from '../utils/colorSwatches';

interface VtoLocationState {
  modelUrl?: string;
  productId?: string;
  productName?: string;
  colorName?: string;
  variantColor?: string;
}

interface LiveVtoVariant {
  id: string;
  productId: string;
  productName: string;
  modelNumber?: string;
  sku?: string;
  color: string;
  frameSize?: string | null;
  model3dUrl: string;
  imageUrl?: string | null;
  mrp?: number;
  sellingPrice?: number;
  displayOrder?: number;
  categoryId?: string | null;
  brandId?: string | null;
  frameShape?: string | null;
  frameMaterial?: string | null;
  gender?: string | null;
}

interface LiveVtoModel {
  productId: string;
  productName: string;
  modelNumber?: string;
  categoryId?: string | null;
  brandId?: string | null;
  frameShape?: string | null;
  frameMaterial?: string | null;
  gender?: string | null;
  variants: LiveVtoVariant[];
}

function isRemoteOrLiveUrl(url?: string | null): url is string {
  return Boolean(url && !url.startsWith('/models/'));
}

function pickPrimaryImageUrl(images?: any[]): string | null {
  if (!Array.isArray(images) || images.length === 0) return null;
  const sorted = [...images].sort((a, b) => {
    const aPrimary = Boolean(a.is_primary ?? a.isPrimary);
    const bPrimary = Boolean(b.is_primary ?? b.isPrimary);
    if (aPrimary !== bPrimary) return bPrimary ? 1 : -1;
    return (a.display_order ?? a.displayOrder ?? 0) - (b.display_order ?? b.displayOrder ?? 0);
  });
  return sorted[0]?.image_url || sorted[0]?.imageUrl || null;
}

function deduplicateByProductAndColor(
  variants: LiveVtoVariant[],
  preferredVariantId: string | null
): LiveVtoVariant[] {
  const byKey = new Map<string, LiveVtoVariant>();

  for (const v of variants) {
    const key = `${v.productId}::${(v.color || '').trim().toLowerCase()}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, v);
    } else if (preferredVariantId && v.id === preferredVariantId) {
      // Always preserve the exact variantId clicked on the PDP
      byKey.set(key, v);
    }
  }

  return Array.from(byKey.values());
}

function groupVariantsByModel(variants: LiveVtoVariant[]): LiveVtoModel[] {
  const byProduct = new Map<string, LiveVtoModel>();

  for (const v of variants) {
    let model = byProduct.get(v.productId);
    if (!model) {
      model = {
        productId: v.productId,
        productName: v.productName,
        modelNumber: v.modelNumber,
        categoryId: v.categoryId,
        brandId: v.brandId,
        frameShape: v.frameShape,
        frameMaterial: v.frameMaterial,
        gender: v.gender,
        variants: [],
      };
      byProduct.set(v.productId, model);
    }
    model.variants.push(v);
  }

  return Array.from(byProduct.values());
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function normStr(val?: string | null): string {
  return (val || '').trim().toLowerCase();
}

/**
 * Mirrors ProductDetail's "You May Also Like" (`getSimilarProducts`) matching tiers:
 * Tier 1: categoryId + frameShape + gender
 * Tier 2: categoryId + frameShape
 * Tier 3: categoryId
 * Then secondary shape/gender matches, then remaining live 3D models.
 */
function similarityScore(candidate: LiveVtoModel, anchor: LiveVtoModel): number {
  const sameCategory =
    Boolean(anchor.categoryId) &&
    Boolean(candidate.categoryId) &&
    candidate.categoryId === anchor.categoryId;
  const sameShape =
    Boolean(normStr(anchor.frameShape)) &&
    normStr(candidate.frameShape) === normStr(anchor.frameShape);
  const sameGender =
    Boolean(normStr(anchor.gender)) &&
    normStr(candidate.gender) === normStr(anchor.gender);

  if (sameCategory && sameShape && sameGender) return 4;
  if (sameCategory && sameShape) return 3;
  if (sameCategory) return 2;
  if (sameShape || sameGender) return 1;
  return 0;
}

const CAMERA_ERROR_COPY: Record<
  CameraErrorType,
  { title: string; description: string; instructions: string }
> = {
  NotAllowedError: {
    title: 'Camera Permission Required',
    description: 'Camera permission was denied or blocked in this browser.',
    instructions:
      'Tap the site-settings or lock icon in the address bar, allow Camera access, and tap Retry Camera.',
  },
  NotReadableError: {
    title: 'Camera Currently in Use',
    description: 'Your camera is already being used by another app or browser tab.',
    instructions:
      'Close any other app or tab using the camera, then tap Retry Camera.',
  },
  NotFoundError: {
    title: 'No Front Camera Detected',
    description: 'No front camera was detected on this device.',
    instructions:
      'Connect or enable a front-facing camera in your device settings, then tap Retry Camera.',
  },
  TimeoutError: {
    title: 'Camera Took Too Long to Start',
    description: 'The camera stream did not finish starting within 10 seconds.',
    instructions:
      'Check that camera permission is allowed for this site, then tap Retry Camera.',
  },
  UnsupportedError: {
    title: 'Camera Access Unavailable',
    description: 'This browser view does not allow camera access here.',
    instructions:
      'Open this page over HTTPS in Chrome or Safari to use Virtual Try-On.',
  },
  UnknownError: {
    title: 'Unable to Start Camera',
    description: 'We could not start your camera stream.',
    instructions:
      'Check your browser camera permissions and tap Retry Camera to try again.',
  },
};

export default function VirtualTryOn() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<CameraErrorInfo | null>(null);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const { isReady, trackingDataRef } = useFaceTracking(videoRef);

  const handleCameraReady = useCallback(() => {
    setCameraError(null);
    setNeedsTapToPlay(false);
    setCameraActive(true);
  }, []);

  const handleCameraError = useCallback((error: CameraErrorInfo) => {
    setCameraActive(false);
    setNeedsTapToPlay(false);
    setCameraError(error);
  }, []);

  const handleNeedsTapToPlay = useCallback(() => {
    setCameraActive(false);
    setCameraError(null);
    setNeedsTapToPlay(true);
  }, []);

  const handleRetryCamera = useCallback(() => {
    setCameraError(null);
    setNeedsTapToPlay(false);
    setCameraActive(false);
    setRetryCount((prev) => prev + 1);
  }, []);

  const handleTapToStartCamera = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', 'true');
      await video.play();
      setNeedsTapToPlay(false);
      setCameraError(null);
      setCameraActive(true);
    } catch (err) {
      console.error('Failed to access webcam:', err);
      setNeedsTapToPlay(false);
      setCameraActive(false);
      setCameraError(classifyCameraError(err));
    }
  }, []);

  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const { user } = useAuth();
  const { wishlistIds } = useWishlistIds();
  const queryClient = useQueryClient();

  const state = (location.state as VtoLocationState | null) ?? null;
  const initialVariantId = useMemo(
    () => searchParams.get('variantId')?.trim() || null,
    // Lock entry variantId for the initial ordering pass
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [carouselModels, setCarouselModels] = useState<LiveVtoModel[]>([]);
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [selectedVariantByProduct, setSelectedVariantByProduct] = useState<Record<string, string>>(
    {}
  );
  const [loadingModels, setLoadingModels] = useState(true);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const scrollDebounceRef = useRef<number | null>(null);
  const programmaticScrollRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function fetchLiveModels() {
      setLoadingModels(true);
      let rawList: LiveVtoVariant[] = [];

      // 1. Try public API endpoint first
      try {
        const res = await apiClient.get<{ variants?: LiveVtoVariant[] }>('/products/models-3d');
        const list = Array.isArray(res) ? res : res?.variants ?? [];
        rawList = list.filter((v) => isRemoteOrLiveUrl(v?.model3dUrl));
      } catch {
        // Fallback to direct Supabase read below if API hasn't redeployed yet
      }

      // 2. Fallback to direct Supabase query if API returned nothing / errored
      if (rawList.length === 0) {
        try {
          const { data } = await supabase
            .from('product_variants')
            .select(
              'id, product_id, sku, color, frame_size, mrp, selling_price, display_order, model_3d_url, product_images(image_url, is_primary, display_order), products!inner(id, product_name, model_number, category_id, brand_id, frame_shape, frame_material, gender, is_active, deleted_at)'
            )
            .not('model_3d_url', 'is', null)
            .eq('is_active', true)
            .is('products.deleted_at', null)
            .eq('products.is_active', true);

          if (data) {
            rawList = data
              .filter((r: any) => isRemoteOrLiveUrl(r.model_3d_url))
              .map((r: any) => ({
                id: r.id,
                productId: r.product_id,
                productName: r.products?.product_name || 'Frame',
                modelNumber: r.products?.model_number || '',
                sku: r.sku,
                color: r.color,
                frameSize: r.frame_size ?? null,
                model3dUrl: r.model_3d_url,
                imageUrl: pickPrimaryImageUrl(r.product_images),
                mrp: Number(r.mrp) || 0,
                sellingPrice: Number(r.selling_price) || 0,
                displayOrder: r.display_order ?? 0,
                categoryId: r.products?.category_id ?? null,
                brandId: r.products?.brand_id ?? null,
                frameShape: r.products?.frame_shape ?? null,
                frameMaterial: r.products?.frame_material ?? null,
                gender: r.products?.gender ?? null,
              }))
              .sort((a, b) => a.productName.localeCompare(b.productName));
          }
        } catch {
          // ignore
        }
      }

      if (cancelled) return;

      // 3. If ?variantId=... was requested and isn't in the active list, try single-variant lookup
      if (initialVariantId && !rawList.some((v) => v.id === initialVariantId)) {
        let singleVariant: LiveVtoVariant | null = null;
        try {
          const single = await apiClient.get<any>(`/products/variants/${initialVariantId}`);
          if (isRemoteOrLiveUrl(single?.model3dUrl || single?.model_3d_url)) {
            singleVariant = {
              id: single.id,
              productId: single.productId,
              productName: single.productName || state?.productName || 'Frame',
              modelNumber: single.modelNumber || '',
              sku: single.sku,
              color: single.color || state?.colorName || state?.variantColor || '',
              frameSize: single.frameSize ?? null,
              model3dUrl: single.model3dUrl || single.model_3d_url,
              imageUrl: single.imageUrl || pickPrimaryImageUrl(single.images),
              mrp: Number(single.mrp) || 0,
              sellingPrice: Number(single.sellingPrice) || 0,
              categoryId: single.categoryId ?? null,
              brandId: single.brandId ?? null,
              frameShape: single.frameShape ?? null,
              frameMaterial: single.frameMaterial ?? null,
              gender: single.gender ?? null,
            };
          }
        } catch {
          // fallback to Supabase single variant
        }

        if (!singleVariant) {
          try {
            const { data } = await supabase
              .from('product_variants')
              .select(
                'id, product_id, sku, color, frame_size, mrp, selling_price, model_3d_url, product_images(image_url, is_primary, display_order), products(id, product_name, model_number, category_id, brand_id, frame_shape, frame_material, gender)'
              )
              .eq('id', initialVariantId)
              .maybeSingle();

            if (isRemoteOrLiveUrl((data as any)?.model_3d_url)) {
              const row = data as any;
              singleVariant = {
                id: row.id,
                productId: row.product_id,
                productName: row.products?.product_name || state?.productName || 'Frame',
                modelNumber: row.products?.model_number || '',
                sku: row.sku,
                color: row.color || state?.colorName || state?.variantColor || '',
                frameSize: row.frame_size ?? null,
                model3dUrl: row.model_3d_url,
                imageUrl: pickPrimaryImageUrl(row.product_images),
                mrp: Number(row.mrp) || 0,
                sellingPrice: Number(row.selling_price) || 0,
                categoryId: row.products?.category_id ?? null,
                brandId: row.products?.brand_id ?? null,
                frameShape: row.products?.frame_shape ?? null,
                frameMaterial: row.products?.frame_material ?? null,
                gender: row.products?.gender ?? null,
              };
            }
          } catch {
            // ignore
          }
        }

        if (singleVariant) {
          rawList = [singleVariant, ...rawList];
        }
      }

      if (cancelled) return;

      // Deduplicate by (productId, color), preserving initialVariantId if present,
      // then group into distinct frame models (1 card per productId).
      const deduped = deduplicateByProductAndColor(rawList, initialVariantId);
      const groupedModels = groupVariantsByModel(deduped);

      let orderedModels: LiveVtoModel[];
      if (initialVariantId) {
        const anchorModel = groupedModels.find((m) =>
          m.variants.some((v) => v.id === initialVariantId)
        );
        if (anchorModel) {
          const rest = groupedModels
            .filter((m) => m.productId !== anchorModel.productId)
            .sort((a, b) => similarityScore(b, anchorModel) - similarityScore(a, anchorModel));
          orderedModels = [anchorModel, ...rest];
        } else {
          orderedModels = shuffleArray(groupedModels);
        }
      } else {
        // Direct navbar entry: shuffle distinct models once on load
        orderedModels = shuffleArray(groupedModels);
      }

      const initialSelection: Record<string, string> = {};
      for (const model of orderedModels) {
        if (initialVariantId && model.variants.some((v) => v.id === initialVariantId)) {
          initialSelection[model.productId] = initialVariantId;
        } else if (model.variants[0]) {
          initialSelection[model.productId] = model.variants[0].id;
        }
      }

      setCarouselModels(orderedModels);
      setSelectedVariantByProduct(initialSelection);
      setActiveProductId(orderedModels[0]?.productId ?? null);
      setLoadingModels(false);
    }

    fetchLiveModels();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialVariantId]);

  const activeIndex = useMemo(
    () => carouselModels.findIndex((m) => m.productId === activeProductId),
    [carouselModels, activeProductId]
  );

  const activeModel =
    (activeIndex >= 0 ? carouselModels[activeIndex] : carouselModels[0]) ?? null;

  const activeVariant = useMemo(() => {
    if (!activeModel) return null;
    const chosenId = selectedVariantByProduct[activeModel.productId];
    return (
      activeModel.variants.find((v) => v.id === chosenId) ?? activeModel.variants[0] ?? null
    );
  }, [activeModel, selectedVariantByProduct]);

  const activeModelUrl = activeVariant?.model3dUrl || null;

  const scrollModelIntoCenter = useCallback((productId: string, smooth = true) => {
    const container = carouselRef.current;
    const itemEl = itemRefs.current.get(productId);
    if (!container || !itemEl) return;

    const targetLeft =
      itemEl.offsetLeft - (container.clientWidth - itemEl.clientWidth) / 2;

    programmaticScrollRef.current = true;
    container.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: smooth ? 'smooth' : 'auto',
    });
    window.setTimeout(() => {
      programmaticScrollRef.current = false;
    }, smooth ? 380 : 50);
  }, []);

  // Ensure initial active model card starts centered once models render
  useEffect(() => {
    if (!activeProductId || carouselModels.length === 0) return;
    const id = requestAnimationFrame(() => {
      scrollModelIntoCenter(activeProductId, false);
    });
    return () => cancelAnimationFrame(id);
    // Run only when the carousel list first populates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carouselModels]);

  const selectModel = useCallback(
    (model: LiveVtoModel) => {
      setActiveProductId(model.productId);
      scrollModelIntoCenter(model.productId, true);
    },
    [scrollModelIntoCenter]
  );

  const handleSelectColorVariant = (productId: string, variantId: string) => {
    setSelectedVariantByProduct((prev) => ({
      ...prev,
      [productId]: variantId,
    }));
  };

  const handleCarouselScroll = () => {
    if (programmaticScrollRef.current || carouselModels.length === 0) return;

    if (scrollDebounceRef.current) {
      window.clearTimeout(scrollDebounceRef.current);
    }

    scrollDebounceRef.current = window.setTimeout(() => {
      const container = carouselRef.current;
      if (!container) return;

      const viewportCenter = container.scrollLeft + container.clientWidth / 2;
      let closestProductId: string | null = null;
      let minDistance = Infinity;

      for (const model of carouselModels) {
        const el = itemRefs.current.get(model.productId);
        if (!el) continue;
        const elCenter = el.offsetLeft + el.clientWidth / 2;
        const distance = Math.abs(elCenter - viewportCenter);
        if (distance < minDistance) {
          minDistance = distance;
          closestProductId = model.productId;
        }
      }

      if (closestProductId && closestProductId !== activeProductId) {
        setActiveProductId(closestProductId);
      }
    }, 120);
  };

  useEffect(() => {
    return () => {
      if (scrollDebounceRef.current) window.clearTimeout(scrollDebounceRef.current);
    };
  }, []);

  // Keyboard ArrowLeft / ArrowRight navigation across distinct models
  useEffect(() => {
    if (carouselModels.length <= 1) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const idx = activeIndex >= 0 ? activeIndex : 0;
      const nextIdx =
        e.key === 'ArrowRight'
          ? Math.min(carouselModels.length - 1, idx + 1)
          : Math.max(0, idx - 1);
      if (nextIdx !== idx && carouselModels[nextIdx]) {
        e.preventDefault();
        selectModel(carouselModels[nextIdx]);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [carouselModels, activeIndex, selectModel]);

  const isWishlisted = activeVariant
    ? wishlistIds.some((item: any) => item.variant_id === activeVariant.id)
    : false;

  const handleWishlistToggle = async () => {
    if (!user) {
      toast.error('Please sign in to add items to your wishlist.');
      return;
    }
    if (!activeVariant) return;

    try {
      if (isWishlisted) {
        const { error } = await supabase
          .from('wishlists')
          .delete()
          .eq('user_id', user.id)
          .eq('variant_id', activeVariant.id);
        if (error) throw error;

        queryClient.setQueryData(['wishlistIds', user.id], (old: any) =>
          old ? old.filter((item: any) => item.variant_id !== activeVariant.id) : []
        );
        queryClient.invalidateQueries({ queryKey: ['wishlistIds'] });
        queryClient.invalidateQueries({ queryKey: ['wishlist'] });
        toast.success('Removed from wishlist', {
          icon: <Heart className="w-4 h-4 text-[#D4AF37] fill-[#D4AF37]" />,
        });
      } else {
        const { error } = await supabase.from('wishlists').insert({
          user_id: user.id,
          variant_id: activeVariant.id,
        });
        if (error && error.code !== '23505') throw error;

        queryClient.setQueryData(['wishlistIds', user.id], (old: any) => {
          if (!old) return [{ id: 'temp', variant_id: activeVariant.id }];
          if (!old.some((item: any) => item.variant_id === activeVariant.id)) {
            return [...old, { id: 'temp', variant_id: activeVariant.id }];
          }
          return old;
        });
        queryClient.invalidateQueries({ queryKey: ['wishlistIds'] });
        queryClient.invalidateQueries({ queryKey: ['wishlist'] });
        toast.success('Added to wishlist!');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update wishlist');
    }
  };

  const handleShare = async () => {
    if (!activeVariant) return;
    const shareUrl = `${window.location.origin}/virtual-try-on?variantId=${activeVariant.id}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: activeVariant.productName,
          text: `Try on ${activeVariant.productName} (${activeVariant.color}) on SecondEye!`,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        toast.success('Link copied!');
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        try {
          await navigator.clipboard.writeText(shareUrl);
          toast.success('Link copied!');
        } catch {
          toast.error('Unable to share link.');
        }
      }
    }
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  const showEmptyState = !loadingModels && !activeModelUrl;
  const displayMrp = Number(activeVariant?.mrp || 0);
  const displaySellingPrice = Number(activeVariant?.sellingPrice || 0);
  const activeErrorCopy = cameraError ? CAMERA_ERROR_COPY[cameraError.type] : null;

  return (
    <div className="relative w-screen h-[100dvh] bg-[#F5F2E8] overflow-hidden flex items-center justify-center">
      {!showEmptyState && (
        <WebcamFeed
          videoRef={videoRef}
          retryCount={retryCount}
          isVisible={cameraActive && !cameraError && !needsTapToPlay}
          onReady={handleCameraReady}
          onError={handleCameraError}
          onNeedsTapToPlay={handleNeedsTapToPlay}
        />
      )}

      {/* Top floating bar: Back (left) + Wishlist (right) */}
      <div className="absolute top-4 left-4 right-4 z-30 flex items-center justify-between pointer-events-none">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Back"
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-white/70 hover:bg-white/90 text-[#3B062C] backdrop-blur-md border border-white/60 shadow-sm active:scale-95 transition-all"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        {activeVariant && (
          <button
            type="button"
            onClick={handleWishlistToggle}
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-white/70 hover:bg-white/90 text-[#3B062C] backdrop-blur-md border border-white/60 shadow-sm active:scale-95 transition-all"
          >
            <Heart
              className={`w-5 h-5 ${
                isWishlisted ? 'fill-[#3B062C] text-[#3B062C]' : 'text-[#3B062C]'
              }`}
            />
          </button>
        )}
      </div>

      {showEmptyState ? (
        <div className="relative z-20 flex flex-col items-center justify-center px-6 py-8 mx-4 text-center rounded-2xl bg-white/85 backdrop-blur-lg border border-[#3B062C]/15 shadow-lg max-w-md">
          <p className="font-display text-lg font-bold text-[#3B062C]">
            No 3D frames available yet — browse our catalog
          </p>
          <p className="text-xs text-[#3A4A52] mt-1.5">
            None of our frames have a 3D try-on model uploaded yet.
          </p>
          <Link
            to="/products"
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-[#3B062C] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#2D0421] transition-colors shadow-sm"
          >
            Browse Catalog
          </Link>
        </div>
      ) : (
        <>
          {cameraActive && isReady && activeModelUrl && (
            <ModelErrorBoundary
              key={activeModelUrl}
              modelUrl={activeModelUrl}
              variant="light"
              onBack={handleBack}
              backLabel="Back"
            >
              <VtoCanvas
                modelUrl={activeModelUrl}
                trackingRef={trackingDataRef}
                videoRef={videoRef}
                modelRotationY={DEFAULT_MODEL_ROTATION_Y}
              />
            </ModelErrorBoundary>
          )}

          {cameraError && activeErrorCopy ? (
            <div
              className={`absolute inset-0 z-20 flex items-center justify-center bg-[#F5F2E8]/90 backdrop-blur-md px-4 ${
                activeModel && activeVariant ? 'pb-44 md:pb-36' : ''
              }`}
            >
              <div className="w-full max-w-md rounded-2xl bg-white border border-[#3B062C]/20 shadow-xl p-6 text-center">
                <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-full bg-[#3B062C]/10 text-[#3B062C]">
                  <CameraOff className="w-6 h-6" />
                </div>
                <h2 className="font-display text-lg font-bold text-[#3B062C]">
                  {activeErrorCopy.title}
                </h2>
                <p className="mt-1.5 text-sm font-medium text-[#3A4A52]">
                  {activeErrorCopy.description}
                </p>
                <p className="mt-2 text-xs text-[#3A4A52]/90 leading-relaxed">
                  {activeErrorCopy.instructions}
                </p>
                <div className="mt-3.5 rounded-xl bg-[#3B062C]/5 border border-[#3B062C]/15 px-3.5 py-2.5 text-xs text-[#3B062C] leading-relaxed">
                  Opened inside an app? Tap the ⋮ menu and choose &apos;Open in Chrome&apos; or
                  &apos;Open in Safari&apos; for camera access.
                </div>
                <button
                  type="button"
                  onClick={handleRetryCamera}
                  className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#3B062C] hover:bg-[#2D0421] px-5 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.99] transition-all"
                >
                  <RefreshCw className="w-4 h-4" />
                  Retry Camera
                </button>
              </div>
            </div>
          ) : needsTapToPlay ? (
            <div
              className={`absolute inset-0 z-20 flex items-center justify-center bg-[#F5F2E8]/90 backdrop-blur-md px-4 ${
                activeModel && activeVariant ? 'pb-44 md:pb-36' : ''
              }`}
            >
              <div className="w-full max-w-sm rounded-2xl bg-white border border-[#3B062C]/20 shadow-xl p-6 text-center">
                <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-full bg-[#3B062C]/10 text-[#3B062C]">
                  <Camera className="w-6 h-6" />
                </div>
                <h2 className="font-display text-lg font-bold text-[#3B062C]">
                  Camera Ready
                </h2>
                <p className="mt-1.5 text-xs text-[#3A4A52] leading-relaxed">
                  Your browser requires a quick tap to start the live camera preview.
                </p>
                <button
                  type="button"
                  onClick={handleTapToStartCamera}
                  className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#3B062C] hover:bg-[#2D0421] px-5 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.99] transition-all"
                >
                  <Camera className="w-4 h-4" />
                  Tap to Start Camera
                </button>
              </div>
            </div>
          ) : (
            (!cameraActive || !isReady || loadingModels || !activeModelUrl) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#F5F2E8]/85 backdrop-blur-md text-[#3B062C] z-10">
                <div className="w-10 h-10 border-4 border-[#3B062C]/20 border-t-[#3B062C] rounded-full animate-spin mb-4" />
                <p className="text-sm font-medium tracking-wide">
                  {!cameraActive
                    ? 'Starting camera stream...'
                    : !isReady
                    ? 'Initializing vision models...'
                    : 'Loading 3D frame...'}
                </p>
              </div>
            )
          )}

          {/* Bottom Dock: Models-Only Slider + Color Swatches + Product Info & Actions */}
          {activeModel && activeVariant && (
            <div className="fixed inset-x-0 bottom-0 z-20 flex justify-center pointer-events-none md:px-4">
              <div className="pointer-events-auto w-full md:max-w-xl md:mb-5 bg-white/[0.72] md:bg-white/65 backdrop-blur-lg border-t border-white/60 md:rounded-2xl md:border md:border-white/60 md:shadow-xl pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
                {/* Swipeable Center-Snap Models Strip (1 card per productId) */}
                <div className="relative flex items-center">
                  {carouselModels.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const prevIdx = Math.max(0, (activeIndex >= 0 ? activeIndex : 0) - 1);
                        if (carouselModels[prevIdx]) selectModel(carouselModels[prevIdx]);
                      }}
                      disabled={activeIndex <= 0}
                      aria-label="Previous model"
                      className="hidden md:flex absolute left-2 z-10 h-8 w-8 items-center justify-center rounded-full bg-white/80 hover:bg-white text-[#3B062C] border border-black/10 shadow-sm disabled:opacity-30 disabled:pointer-events-none transition-all"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  )}

                  <div
                    ref={carouselRef}
                    onScroll={handleCarouselScroll}
                    className="flex w-full items-center gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar px-[calc(50%-36px)] md:px-[calc(50%-42px)] py-1.5"
                  >
                    {carouselModels.map((model) => {
                      const isSelectedModel = model.productId === activeModel.productId;
                      const chosenVariantId = selectedVariantByProduct[model.productId];
                      const displayVariant =
                        model.variants.find((v) => v.id === chosenVariantId) ?? model.variants[0];
                      const thumbUrl = displayVariant?.imageUrl;

                      return (
                        <button
                          key={model.productId}
                          ref={(el) => {
                            if (el) itemRefs.current.set(model.productId, el);
                            else itemRefs.current.delete(model.productId);
                          }}
                          type="button"
                          onClick={() => selectModel(model)}
                          className={`snap-center shrink-0 w-[72px] h-[54px] md:w-[84px] md:h-[62px] rounded-xl p-1.5 flex items-center justify-center overflow-hidden transition-all duration-200 ${
                            isSelectedModel
                              ? 'bg-white ring-2 ring-[#3B062C] scale-105 shadow-md opacity-100'
                              : 'bg-white/85 border border-black/10 opacity-85 hover:opacity-100'
                          }`}
                          title={`${model.productName}${displayVariant ? ` • ${displayVariant.color}` : ''}`}
                        >
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={model.productName}
                              className="max-h-full max-w-full object-contain pointer-events-none select-none"
                              loading="lazy"
                            />
                          ) : (
                            <span className="text-[10px] font-semibold text-neutral-700 leading-tight text-center line-clamp-2 px-1">
                              {model.productName}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {carouselModels.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextIdx = Math.min(
                          carouselModels.length - 1,
                          (activeIndex >= 0 ? activeIndex : 0) + 1
                        );
                        if (carouselModels[nextIdx]) selectModel(carouselModels[nextIdx]);
                      }}
                      disabled={activeIndex >= carouselModels.length - 1}
                      aria-label="Next model"
                      className="hidden md:flex absolute right-2 z-10 h-8 w-8 items-center justify-center rounded-full bg-white/80 hover:bg-white text-[#3B062C] border border-black/10 shadow-sm disabled:opacity-30 disabled:pointer-events-none transition-all"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Product Info + Color Palette + Action Bar */}
                <div className="px-4 pt-2 space-y-2">
                  {/* Top row: Product Name & Color (left) + Pricing (right) */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h1 className="font-display text-sm md:text-base font-bold text-[#3B062C] truncate">
                        {activeModel.productName}
                      </h1>
                      <p className="text-xs font-medium text-[#3A4A52] truncate capitalize">
                        {activeVariant.color}
                      </p>
                    </div>

                    <div className="shrink-0 flex flex-col items-end">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-base md:text-lg font-extrabold text-[#3B062C]">
                          ₹{displaySellingPrice.toLocaleString('en-IN')}
                        </span>
                        {displayMrp > displaySellingPrice && displaySellingPrice > 0 && (
                          <span className="text-xs text-[#3A4A52]/70 line-through">
                            ₹{displayMrp.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                      {displayMrp > displaySellingPrice && displaySellingPrice > 0 && (
                        <span className="mt-0.5 rounded-full bg-emerald-50/95 border border-emerald-700/20 px-2 py-0.5 text-[10px] font-bold tracking-wide text-emerald-800">
                          {Math.round(((displayMrp - displaySellingPrice) / displayMrp) * 100)}% OFF
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Circular Color Palette Row (directly above Share / View Details / Buy Now) */}
                  {activeModel.variants.length > 0 && (
                    <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar px-2.5 py-2 -mx-2.5">
                      {activeModel.variants.map((variant) => {
                        const isColorActive = variant.id === activeVariant.id;
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            onClick={() =>
                              handleSelectColorVariant(activeModel.productId, variant.id)
                            }
                            title={variant.color}
                            aria-label={`Select ${variant.color} color`}
                            aria-pressed={isColorActive}
                            className={`w-6 h-6 rounded-full shrink-0 border border-black/15 transition-all ${
                              isColorActive
                                ? 'ring-2 ring-[#3B062C] ring-offset-2 ring-offset-white/85 scale-110'
                                : 'opacity-85 hover:opacity-100'
                            }`}
                            style={getSwatchStyle(variant.color)}
                          />
                        );
                      })}
                    </div>
                  )}

                  {/* Bottom row: Share + View Details + Buy Now */}
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleShare}
                      aria-label="Share"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#3B062C]/40 bg-white/70 hover:bg-white/95 text-[#3B062C] active:scale-95 transition-all"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/products/${activeVariant.productId}?variant=${activeVariant.id}`)
                      }
                      className="flex-1 h-10 rounded-xl border border-[#3B062C]/40 bg-white/70 hover:bg-white/95 px-3 text-xs md:text-sm font-semibold text-[#3B062C] active:scale-[0.99] transition-all"
                    >
                      View Details
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/products/${activeVariant.productId}?variant=${activeVariant.id}&openLensSelector=true`,
                          { state: { openLensSelector: true } }
                        )
                      }
                      className="flex-1 h-10 rounded-xl bg-[#3B062C] hover:bg-[#2D0421] px-3 text-xs md:text-sm font-bold text-white active:scale-[0.99] transition-all shadow-sm"
                    >
                      Buy Now
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
