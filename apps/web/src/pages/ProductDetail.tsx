import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { useParams, Link, useNavigate, useSearchParams, useLocation } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { toast } from 'sonner';
import type { Product } from '@secondeye/types';
import type { UIProduct } from '../types/ui-product';
import { formatCurrencyINR } from '@secondeye/utils';
import LensConfigurator from '../components/product/LensConfigurator';
import ProductCard, { BASE_COLORS, getSwatchStyle } from '../components/product/ProductCard';
import { ModelErrorBoundary } from '../components/vto/ModelErrorBoundary';
import { useWishlistIds } from '../hooks/useWishlistIds';
import { useCart } from '../contexts/CartContext';
import {
  MapPin, Box, RefreshCw, ShieldCheck, Share2, Heart, Check,
  Star, Navigation, Maximize, Eye, Plus, Minus,
  ChevronDown, ChevronUp, RotateCcw, Sparkles, Glasses
} from 'lucide-react';

const Product3DViewer = lazy(() => import('../components/product/Product3DViewer'));

const getBrandBadge = (brandName?: string) => {
  const normalized = (brandName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (normalized.includes('specsair')) return 'Specs Air Essential';
  if (normalized.includes('secondeye')) return 'Second Eye Premium';
  if (normalized.includes('muba')) return 'MUBA Exclusive';
  return `${brandName || 'Second Eye'} Collection`;
};

export default function ProductDetail() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { addItem } = useCart();
  const { wishlistIds } = useWishlistIds();
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [showConfigurator, setShowConfigurator] = useState(false);
  const hasAutoOpenedLensRef = useRef(false);
  const [openAccordion, setOpenAccordion] = useState<string | null>('details');
  const [pincode, setPincode] = useState('');
  const [pincodeStatus, setPincodeStatus] = useState<{
    checked: boolean;
    serviceable: boolean;
    estimatedDate?: string;
    courierName?: string;
    message?: string;
  }>({ checked: false, serviceable: false });
  const [isCheckingPincode, setIsCheckingPincode] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [imageError, setImageError] = useState(false);
  const [show3DView, setShow3DView] = useState(false);
  const carouselRef = useRef<HTMLDivElement>(null);

  const handleCarouselScroll = () => {
    if (carouselRef.current) {
      const scrollLeft = carouselRef.current.scrollLeft;
      const width = carouselRef.current.offsetWidth;
      const newIndex = Math.round(scrollLeft / width);
      setActiveImageIndex(newIndex);
    }
  };

  const scrollToSimilar = () => {
    document.getElementById('similar-products-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    setActiveImageIndex(0);
    if (carouselRef.current) {
      carouselRef.current.scrollLeft = 0;
    }
  }, [selectedVariantId]);

  // Review states
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [selectedImages, setSelectedImages] = useState<File[]>([]);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [mainImage, setMainImage] = useState<string | null>(null);

  const { data: product, isLoading } = useQuery({
    queryKey: ['product', id],
    queryFn: () => apiClient.get<Product>(`/products/${id}`),
    enabled: !!id,
  });

  // Fallback read of variant model_3d_url directly from Supabase so 360° View
  // and Virtual Try-On work immediately even if the API hasn't redeployed yet.
  const { data: variantModelsMap } = useQuery({
    queryKey: ['productVariantModels', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('product_variants')
        .select('id, model_3d_url')
        .eq('product_id', id!)
        .not('model_3d_url', 'is', null);
      if (error || !data) return {} as Record<string, string>;
      return Object.fromEntries(
        data
          .filter((row: any) => Boolean(row.model_3d_url))
          .map((row: any) => [row.id as string, row.model_3d_url as string])
      );
    },
    enabled: !!id,
    staleTime: 60_000,
  });

  const { data: reviewsData, isLoading: isLoadingReviews } = useQuery({
    queryKey: ['productReviews', id],
    queryFn: () => apiClient.get<any>(`/products/${id}/reviews`),
    enabled: !!id,
  });

  const reviewData = reviewsData?.data || reviewsData || {};
  const reviews = Array.isArray(reviewData.reviews) ? reviewData.reviews : [];
  const breakdown: Record<number, number> = reviewData.breakdown || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  const reviewCount = reviewData.reviewCount ?? product?.reviewCount ?? 0;
  const averageRating = reviewData.averageRating ?? (product?.averageRating ? Number(product.averageRating) : 0);

  const { data: similarProducts, isLoading: isLoadingSimilar } = useQuery({
    queryKey: ['similarProducts', id],
    queryFn: async () => {
      const response = await apiClient.get<Product[]>(`/products/${id}/similar`);
      return (response || []).map((p: any) => {
        const variants = p.variants || [];
        const firstVariant = variants.find((v: any) => v.isActive) || variants[0] || {};
        const images = firstVariant.images || [];
        const primaryImg = images.find((i: any) => i.isPrimary)?.imageUrl || images[0]?.imageUrl || '';

        const price = firstVariant.sellingPrice || 0;
        const originalPrice = firstVariant.mrp || 0;
        const discount = originalPrice > price ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;

        const colors = [...new Set(variants.map((v: any) => v.color).filter(Boolean))] as string[];

        return {
          id: p.id,
          name: p.productName,
          brand: p.brandName || 'SecondEye',
          price,
          originalPrice,
          discount,
          rating: p.averageRating ? Number(p.averageRating) : 0,
          reviewCount: p.reviewCount ? Number(p.reviewCount) : 0,
          frameWidth: firstVariant.frameSize || 'Medium',
          faceWidth: firstVariant.fitSize || 'Average',
          colors,
          category: p.categoryName || 'Eyeglasses',
          gender: p.gender || 'Unisex',
          shape: p.frameShape || 'Rectangle',
          tags: [],
          imageUrl: primaryImg,
          _raw: p,
          defaultVariantId: firstVariant.id
        } as UIProduct;
      });
    },
    enabled: !!id,
  });

  const activeVariants = (product?.variants?.filter((v: any) => v.isActive) || []).sort(
    (a: any, b: any) => (a.display_order ?? a.displayOrder ?? 0) - (b.display_order ?? b.displayOrder ?? 0)
  );

  // Robust Variant Matching from URL query parameters (hydration & browser navigation)
  useEffect(() => {
    // Do NOT execute while product data is loading or if variants are empty
    if (isLoading || !product?.variants?.length) return;

    const variantQuery = (
      searchParams.get('variant') ||
      searchParams.get('variantId') ||
      searchParams.get('sku')
    )?.trim();
    const colorQuery = searchParams.get('color')?.trim();

    if (variantQuery) {
      const cleanQuery = variantQuery.toLowerCase();
      const match = product.variants.find(
        (v: any) =>
          String(v.id).toLowerCase() === cleanQuery ||
          (v.sku && String(v.sku).toLowerCase() === cleanQuery)
      );

      if (match) {
        setSelectedVariantId(match.id);
        setActiveImageIndex(0);
        return;
      }
    }

    if (colorQuery) {
      const cleanColor = colorQuery.toLowerCase();
      const matchColor = product.variants.find(
        (v: any) => v.color && String(v.color).toLowerCase() === cleanColor
      );

      if (matchColor) {
        setSelectedVariantId(matchColor.id);
        setActiveImageIndex(0);
        return;
      }
    }

    // Do NOT strip ?variant=...: Never wipe search query if user arrived via direct link.
    // If no match is found, simply default selectedVariantId to product.variants[0].id
    // without deleting the search params from the browser URL.
    if (!selectedVariantId) {
      const active = (product.variants.filter((v: any) => v.isActive) || []).sort(
        (a: any, b: any) => (a.display_order ?? a.displayOrder ?? 0) - (b.display_order ?? b.displayOrder ?? 0)
      );
      const defaultVariant = active[0] || product.variants[0];
      if (defaultVariant) {
        setSelectedVariantId(defaultVariant.id);
      }
    }
  }, [isLoading, product, searchParams]);

  const currentVariant =
    (product?.variants || []).find((v: any) => v.id === selectedVariantId) ||
    activeVariants.find((v: any) => v.id === selectedVariantId) ||
    activeVariants[0] ||
    product?.variants?.[0];

  const selectedVariant = currentVariant;
  const activeModelUrl: string | null =
    (selectedVariant as any)?.model3dUrl ||
    (selectedVariant as any)?.model_3d_url ||
    (selectedVariant?.id ? variantModelsMap?.[selectedVariant.id] : null) ||
    null;
  const isCurrentVariantOutOfStock = ((selectedVariant as any)?.inventory_count ?? (selectedVariant as any)?.stock_quantity ?? (selectedVariant as any)?.stockQuantity ?? (selectedVariant as any)?.total_inventory ?? 1) <= 0;

  useEffect(() => {
    if (!activeModelUrl) {
      setShow3DView(false);
    }
  }, [activeModelUrl]);

  // Automatically open lens configurator when arriving from VTO "Buy Now"
  useEffect(() => {
    if (isLoading || !currentVariant || hasAutoOpenedLensRef.current) return;
    const wantsLensSelector =
      searchParams.get('openLensSelector') === 'true' ||
      Boolean((location.state as { openLensSelector?: boolean } | null)?.openLensSelector);

    if (!wantsLensSelector) return;

    hasAutoOpenedLensRef.current = true;
    if (!isCurrentVariantOutOfStock) {
      setShowConfigurator(true);
    }

    if (searchParams.has('openLensSelector')) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('openLensSelector');
          return next;
        },
        { replace: true }
      );
    }
  }, [isLoading, currentVariant, isCurrentVariantOutOfStock, searchParams, location.state, setSearchParams]);

  const primaryImage =
    currentVariant?.images?.find((img: any) => img.isPrimary)?.imageUrl ||
    currentVariant?.images?.[0]?.imageUrl || '';

  const images: string[] = (currentVariant?.images && currentVariant.images.length > 0)
    ? currentVariant.images.map((img: any) => img.imageUrl).filter(Boolean)
    : (primaryImage ? [primaryImage] : []);

  const selectedImage = mainImage || primaryImage || images[0];
  const setSelectedImage = (url: string) => setMainImage(url);

  const handleSelectVariant = (v: any) => {
    if (!v?.id) return;
    setSelectedVariantId(v.id);
    setMainImage(null);
    setActiveImageIndex(0);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('variant', v.id);
        next.delete('variantId');
        next.delete('sku');
        next.delete('color');
        return next;
      },
      { replace: true }
    );
  };

  const handleWishlistToggle = () => handleWishlist();

  const getColorHex = (colorName: string) => {
    const style = getSwatchStyle(colorName);
    return (style as any).backgroundColor || (style as any).background || '#CCCCCC';
  };

  const pincodeInput = pincode;
  const setPincodeInput = (val: string) => {
    setPincode(val);
    if (pincodeStatus.checked) {
      setPincodeStatus({ checked: false, serviceable: false });
    }
  };

  const isWishlisted = currentVariant ? wishlistIds.some((item: any) => item.variant_id === currentVariant.id) : false;

  const handleSelectLenses = () => {
    if (!user) {
      toast.error('Please sign in to add items to your cart.');
      return;
    }
    if (!currentVariant || isCurrentVariantOutOfStock) return;
    setShowConfigurator(true);
  };

  const handleWishlist = async () => {
    if (!user) {
      toast.error('Please sign in to add items to your wishlist.');
      return;
    }

    if (!currentVariant) return;

    try {
      if (isWishlisted) {
        const existing = wishlistIds.find((item: any) => item.variant_id === currentVariant.id);

        if (existing) {
          const { error } = await supabase
            .from('wishlists')
            .delete()
            .eq('id', existing.id);
          if (error) throw error;
        }

        queryClient.setQueryData(['wishlistIds', user.id], (old: any) =>
          old ? old.filter((item: any) => item.variant_id !== currentVariant.id) : []
        );

        queryClient.invalidateQueries({ queryKey: ['wishlistIds'] });
        queryClient.invalidateQueries({ queryKey: ['wishlist'] });
        toast.success('Removed from wishlist', {
          style: {
            background: '#FFFFFF',
            color: '#171717',
            border: '1px solid #D4AF37',
            fontWeight: '600',
          },
          icon: <Heart className="w-4 h-4 text-[#D4AF37] fill-[#D4AF37]" />
        });
      } else {
        const { error } = await supabase.from('wishlists').insert({
          user_id: user.id,
          variant_id: currentVariant.id,
        });

        if (error && error.code !== '23505') {
          throw error;
        }

        if (!error || error.code === '23505') {
          queryClient.setQueryData(['wishlistIds', user.id], (old: any) => {
            if (!old) return [{ id: 'temp', variant_id: currentVariant.id }];
            if (!old.some((item: any) => item.variant_id === currentVariant.id)) {
              return [...old, { id: 'temp', variant_id: currentVariant.id }];
            }
            return old;
          });
        }

        queryClient.invalidateQueries({ queryKey: ['wishlistIds'] });
        queryClient.invalidateQueries({ queryKey: ['wishlist'] });

        if (!error) {
          toast.success('Added to wishlist!', {
            style: {
              background: '#F0FDF4',
              color: '#166534',
              border: '1px solid #BBF7D0',
              fontWeight: '600',
            },
            icon: <Check className="w-4 h-4 text-[#166534]" />
          });
        }
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to update wishlist');
    }
  };

  const handleBuyNow = async () => {
    if (!currentVariant || !product || isCurrentVariantOutOfStock) return;
    if (!user) {
      toast.error('Please sign in to add items to your cart.');
      navigate(`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }

    try {
      await addItem({
        variantId: currentVariant.id,
        quantity: 1,
        variant: {
          id: currentVariant.id,
          productId: product.id,
          color: currentVariant.color,
          frameSize: currentVariant.frameSize || 'M',
          sku: currentVariant.sku,
          sellingPrice: currentVariant.sellingPrice,
          mrp: currentVariant.mrp,
          productName: product.productName,
          imageUrl: primaryImage,
        },
      });
      toast.success('Frame added to cart! Continue shopping or visit your cart.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to add frame to cart.');
    }
  };

  const handleShare = async () => {
    const url = new URL(window.location.href);
    if (currentVariant?.id) {
      url.searchParams.set('variant', currentVariant.id);
    }
    const shareUrl = url.toString();

    const shareData = {
      title: product?.productName || 'SecondEye Eyewear',
      text: `Check out ${product?.productName ? `${product.productName} in ${currentVariant?.color || 'this frame'}` : 'this frame'} on SecondEye!`,
      url: shareUrl,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(shareUrl);
        toast('Variant link copied to clipboard!', {
          style: { background: '#3D0324', color: '#FFFFFF', border: 'none' }
        });
      }
    } catch (err) {
      console.error('Error sharing:', err);
    }
  };

  const handleCheckPincode = async () => {
    const cleanPincode = pincode.trim();
    if (!cleanPincode || cleanPincode.length !== 6 || !/^[1-9][0-9]{5}$/.test(cleanPincode)) {
      toast.error('Please enter a valid 6-digit Indian PIN code');
      setPincodeStatus({ checked: true, serviceable: false, message: 'Invalid 6-digit Indian PIN code' });
      return;
    }
    setIsCheckingPincode(true);
    try {
      const res = await apiClient.get<any>('/shipping/serviceability', { params: { pincode: cleanPincode } });
      console.log('[Shiprocket Check]:', res);
      const data = res?.data || res;
      if (data && data.serviceable) {
        setPincodeStatus({
          checked: true,
          serviceable: true,
          estimatedDate: data.estimatedDate || data.deliveryDate,
          courierName: data.courierName,
          message: `Delivery available at ${cleanPincode} • Estimated Delivery: ${data.estimatedDate || data.deliveryDate || 'Within 4-5 business days'}${data.courierName ? ` (${data.courierName})` : ''}`,
        });
      } else {
        setPincodeStatus({
          checked: true,
          serviceable: false,
          message: data?.message || 'Delivery currently unavailable for this pincode.',
        });
      }
    } catch (err: any) {
      console.warn('[Shiprocket Check Error]:', err);
      setPincodeStatus({
        checked: true,
        serviceable: false,
        message: err.response?.data?.message || err.message || 'Unable to verify courier serviceability at this moment.',
      });
    } finally {
      setIsCheckingPincode(false);
    }
  };

  const handleOpenReviewModal = () => {
    if (!user) {
      toast.error('Please sign in to write a review.');
      return;
    }
    setShowReviewModal(true);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error('Please sign in to write a review.');
      return;
    }
    if (!reviewComment.trim()) {
      toast.error('Please write a brief comment for your review.');
      return;
    }

    setIsSubmittingReview(true);
    try {
      const formData = new FormData();
      formData.append('rating', String(reviewRating));
      if (reviewTitle.trim()) {
        formData.append('title', reviewTitle.trim());
      }
      formData.append('comment', reviewComment.trim());
      if (currentVariant?.id) {
        formData.append('variantId', currentVariant.id);
      }
      selectedImages.forEach((file) => {
        formData.append('images', file);
      });

      await apiClient.post(`/products/${id}/reviews`, formData);
      toast.success('Thank you! Your review has been submitted.');
      setShowReviewModal(false);
      setReviewTitle('');
      setReviewComment('');
      setReviewRating(5);
      setSelectedImages([]);
      queryClient.invalidateQueries({ queryKey: ['productReviews', id] });
      queryClient.invalidateQueries({ queryKey: ['product', id] });
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit review');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 lg:px-8 flex gap-10 animate-pulse">
        <div className="w-full md:w-2/3 h-[500px] bg-neutral-300/30 rounded-2xl" />
        <div className="w-full md:w-1/3 h-[400px] bg-neutral-300/30 rounded-2xl" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
        <h2 className="font-display text-2xl font-bold text-primary">Product Not Found</h2>
        <Link to="/products" className="mt-4 text-sm font-bold text-secondary-dark hover:underline">
          &larr; Back to Catalog
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] w-full max-w-full overflow-x-hidden px-4 lg:px-8 py-4 lg:py-8 bg-white min-h-screen">
      {/* Breadcrumbs */}
      <nav className="mb-4 px-4 lg:px-0 flex text-xs text-neutral-500 font-medium">
        <Link to="/" className="hover:text-[#5A0A2B] transition-colors">Home</Link>
        <span className="mx-2">/</span>
        <Link to="/products" className="hover:text-[#5A0A2B] transition-colors">Products</Link>
        <span className="mx-2">/</span>
        <span className="text-[#3D0324] font-bold">{product.productName}</span>
      </nav>

      {/* Mobile-Only Header: Brand + Title + Action Icons */}
      <div className="block lg:hidden px-4 pt-2 pb-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#A3702C]">
            {getBrandBadge((product as any).brand?.brand_name || (product as any).brand?.name || (product as any).brandName || (product as any).brand)}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={handleShare}
              className="w-9 h-9 flex items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-600 active:scale-95 transition-transform"
              aria-label="Share"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleWishlistToggle}
              className={`w-9 h-9 flex items-center justify-center rounded-full border transition-all active:scale-95 ${isWishlisted
                  ? 'border-[#3B0B24] bg-[#3B0B24] text-white shadow-sm'
                  : 'border-neutral-200 bg-white text-neutral-600'
                }`}
              aria-label="Wishlist"
            >
              <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-white' : ''}`} />
            </button>
          </div>
        </div>
        <h1 className="font-serif text-2xl font-semibold text-neutral-900 mt-1 leading-snug">
          {product.productName || (product as any).name || (product as any).product_name}
        </h1>
      </div>

      {/* Global Layout: 12-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 relative items-start">

        {/* Left Side: Image Gallery & Mobile Configuration (7 Columns) */}
        <div className="lg:col-span-7">
          {/* MOBILE CAROUSEL / 3D VIEW: Hidden on Desktop (lg:hidden) */}
          <div className="block lg:hidden px-4">
            {show3DView && activeModelUrl ? (
              <div className="relative w-full rounded-2xl bg-[#f8f9fa] border border-neutral-100 shadow-sm aspect-[4/3] max-h-[300px] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShow3DView(false)}
                  className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#3B0B24] shadow-sm border border-neutral-200 backdrop-blur-sm hover:bg-white transition-colors"
                >
                  <span>&larr; Back to Photos</span>
                </button>
                <Suspense
                  fallback={
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-neutral-500">
                      <div className="w-7 h-7 border-2 border-[#3B0B24]/20 border-t-[#3B0B24] rounded-full animate-spin" />
                      <span className="text-xs font-medium">Loading 3D model...</span>
                    </div>
                  }
                >
                  <ModelErrorBoundary
                    key={activeModelUrl}
                    modelUrl={activeModelUrl}
                    onBack={() => setShow3DView(false)}
                    backLabel="Back to Photos"
                  >
                    <Product3DViewer modelUrl={activeModelUrl} />
                  </ModelErrorBoundary>
                </Suspense>
              </div>
            ) : (
              <>
                <div
                  ref={carouselRef}
                  onScroll={handleCarouselScroll}
                  className="flex w-full overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar rounded-2xl bg-white border border-neutral-100 shadow-sm aspect-[4/3] max-h-[300px]"
                >
                  {images.length > 0 ? (
                    images.map((imgUrl: string, idx: number) => (
                      <div
                        key={idx}
                        className="min-w-full h-full flex-shrink-0 snap-center flex items-center justify-center p-3"
                      >
                        <img
                          src={imgUrl}
                          alt={`${(product as any).product_name || product.productName} view ${idx + 1}`}
                          className="max-w-full max-h-full w-auto h-auto object-contain pointer-events-none select-none"
                          loading="eager"
                        />
                      </div>
                    ))
                  ) : (
                    <div className="min-w-full h-full flex-shrink-0 snap-center flex items-center justify-center p-3">
                      <div className="w-full h-full flex flex-col items-center justify-center bg-neutral-50 text-neutral-400 p-4 border border-dashed border-neutral-200 rounded-xl">
                        <Glasses className="w-10 h-10 stroke-1 mb-1 text-neutral-300" />
                        <span className="text-xs font-medium text-neutral-500 text-center">{product.productName || 'Spectacle Frame'}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Dots Indicator */}
                {images.length > 1 && (
                  <div className="flex items-center justify-center gap-1.5 mt-3">
                    {images.map((_: any, idx: number) => (
                      <span
                        key={idx}
                        className={`transition-all duration-300 rounded-full h-1.5 ${activeImageIndex === idx
                            ? 'w-5 bg-[#3B0B24]'
                            : 'w-1.5 bg-neutral-300'
                          }`}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Mobile Action Pills (Streamlined horizontal strip) */}
          <div className="block lg:hidden px-4 mt-3">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
              {/* Similar */}
              <button
                onClick={scrollToSimilar}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-neutral-200 bg-white text-[11px] font-medium text-neutral-700 whitespace-nowrap active:bg-neutral-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#A3702C]" />
                <span>Similar</span>
              </button>

              {/* 360 View */}
              {activeModelUrl ? (
                <button
                  type="button"
                  onClick={() => setShow3DView((prev) => !prev)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-medium whitespace-nowrap transition-colors ${show3DView
                      ? 'border-[#3B0B24] bg-[#3B0B24] text-white'
                      : 'border-neutral-200 bg-white text-[#3D0324] active:bg-neutral-50'
                    }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{show3DView ? 'Back to Photos' : '360° View'}</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-neutral-100 bg-neutral-50/80 text-[11px] font-medium text-neutral-500 whitespace-nowrap">
                  <RotateCcw className="w-3.5 h-3.5 text-neutral-400" />
                  <span>360° View</span>
                  <span className="text-[9px] bg-neutral-200/80 text-neutral-600 px-1.5 py-0.2 rounded-full font-bold">SOON</span>
                </div>
              )}

              {/* Virtual Try-On */}
              {activeModelUrl ? (
                <Link
                  to={selectedVariant?.id ? `/virtual-try-on?variantId=${selectedVariant.id}` : '/virtual-try-on'}
                  state={{
                    modelUrl: activeModelUrl,
                    productId: product.id,
                    productName: product.productName,
                    colorName: selectedVariant?.color,
                    variantColor: selectedVariant?.color,
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-neutral-200 bg-white text-[11px] font-medium text-[#3D0324] whitespace-nowrap active:bg-neutral-50"
                >
                  <Eye className="w-3.5 h-3.5 text-[#5A0A2B]" />
                  <span>Virtual Try-On</span>
                </Link>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-neutral-100 bg-neutral-50/80 text-[11px] font-medium text-neutral-500 whitespace-nowrap">
                  <Eye className="w-3.5 h-3.5 text-neutral-400" />
                  <span>Virtual Try-On</span>
                  <span className="text-[9px] bg-neutral-200/80 text-neutral-600 px-1.5 py-0.2 rounded-full font-bold">SOON</span>
                </div>
              )}

              {/* Nearby Stores */}
              <Link
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-neutral-200 bg-white text-[11px] font-medium text-neutral-700 whitespace-nowrap active:bg-neutral-50"
                to="/stores"
              >
                <MapPin className="w-3.5 h-3.5 text-[#3B0B24]" />
                <span>Nearby Stores</span>
              </Link>
            </div>
          </div>

          {/* Mobile Specs & Selection Card */}
          <div className="block lg:hidden px-4 mt-4 space-y-5">
            {/* Price & SKU */}
            <div className="border-b border-neutral-100 pb-3">
              {(() => {
                const sp = Number(currentVariant?.sellingPrice ?? (currentVariant as any)?.selling_price ?? 0);
                const mrpVal = Number(currentVariant?.mrp ?? (product as any).mrp ?? 0);
                const hasDisc = mrpVal > sp && sp > 0;
                const pct = hasDisc ? Math.round(((mrpVal - sp) / mrpVal) * 100) : 0;
                return (
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-3xl font-extrabold text-[#3B0B24]">
                      ₹{sp.toLocaleString('en-IN')}
                    </span>
                    {hasDisc && (
                      <>
                        <span className="text-sm text-neutral-400 line-through">
                          ₹{mrpVal.toLocaleString('en-IN')}
                        </span>
                        <span className="text-xs font-bold text-emerald-800 bg-emerald-100/70 px-2.5 py-1 rounded-full">
                          {pct}% OFF
                        </span>
                      </>
                    )}
                  </div>
                );
              })()}
              <p className="text-xs text-neutral-500 mt-1">
                Inclusive of all taxes • Buy Frame Only or add prescription lenses
              </p>
              <p className="text-[11px] text-neutral-400 mt-1 uppercase font-mono">
                SKU: {currentVariant?.sku || 'N/A'}
              </p>
            </div>

            {/* Color Selection */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-semibold text-neutral-800">Frame Color</span>
                <span className="text-xs text-neutral-500 font-medium capitalize">
                  {currentVariant?.color || 'Selected'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 py-1">
                {(product.variants || activeVariants)?.map((v: any) => {
                  const isSelected = v.id === currentVariant?.id;
                  const colorHex = getColorHex(v.color);
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleSelectVariant(v)}
                      className={`w-7 h-7 rounded-full relative flex items-center justify-center transition-all ${isSelected ? 'ring-2 ring-offset-2 ring-[#3B0B24] scale-105' : 'hover:scale-105'
                        }`}
                    >
                      <span
                        className="w-full h-full rounded-full border border-black/15 shadow-inner"
                        style={{ ...getSwatchStyle(v.color), backgroundColor: colorHex }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Frame Size */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-neutral-800">Frame Size</span>
                {(currentVariant?.frameSize || (currentVariant as any)?.frame_size) && (
                  <span className="text-[11px] text-neutral-400 font-mono">
                    {currentVariant?.frameSize || (currentVariant as any)?.frame_size}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {['S', 'M', 'L'].map((sz) => {
                  const matchingVariant = product.variants?.find((v: any) =>
                    (v.frame_size_category || '').toUpperCase() === sz ||
                    (v.frame_size || '').toUpperCase().includes(sz) ||
                    (v.frameSize || '').toUpperCase().includes(sz)
                  );
                  const isSelected =
                    ((currentVariant as any)?.frame_size_category || '').toUpperCase() === sz ||
                    ((currentVariant as any)?.frame_size || '').toUpperCase().includes(sz) ||
                    ((currentVariant as any)?.frameSize || '').toUpperCase().includes(sz) ||
                    (((currentVariant as any)?.frame_size_category || 'M') === sz);

                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => matchingVariant && handleSelectVariant(matchingVariant)}
                      disabled={!matchingVariant}
                      className={`w-10 h-10 rounded-xl text-xs font-bold transition-all flex items-center justify-center ${isSelected
                          ? 'bg-[#3B0B24] text-white shadow-sm ring-2 ring-[#3B0B24]/20'
                          : matchingVariant
                            ? 'bg-neutral-100 text-neutral-800 hover:bg-neutral-200 border border-neutral-200'
                            : 'bg-neutral-50 text-neutral-300 border border-neutral-100 cursor-not-allowed line-through'
                        }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Delivery Details */}
            <div className="pt-1">
              <label className="block text-xs font-semibold text-neutral-800 mb-2">
                Delivery Details
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={pincodeInput}
                  onChange={(e) => setPincodeInput(e.target.value.replace(/\D/g, ''))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCheckPincode();
                    }
                  }}
                  placeholder="Enter 6-digit pincode"
                  className="flex-1 h-11 px-3.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#3B0B24] focus:bg-white transition-colors"
                />
                <button
                  type="button"
                  onClick={handleCheckPincode}
                  disabled={isCheckingPincode}
                  className="h-11 px-5 bg-[#3B0B24] text-white rounded-xl text-xs font-bold active:scale-95 transition-all shadow-sm disabled:opacity-50"
                >
                  {isCheckingPincode ? '...' : 'CHECK'}
                </button>
              </div>

              {/* Pincode response alerts */}
              {pincodeStatus.checked && (
                <div className={`mt-2.5 p-3 rounded-xl text-xs space-y-0.5 ${pincodeStatus.serviceable
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border border-rose-200 text-rose-800'
                  }`}>
                  <p className="font-semibold">{pincodeStatus.message}</p>
                  {pincodeStatus.serviceable && (
                    <p className="text-[11px] text-emerald-700">
                      Lens customisation &amp; fitting requires an additional 4–5 business days.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Trust Badges */}
            <div className="grid grid-cols-3 gap-2 pt-4 border-t border-neutral-100">
              <div className="flex flex-col items-center text-center gap-1.5 p-2 rounded-xl bg-neutral-50/60">
                <div className="w-8 h-8 rounded-full bg-[#3B0B24]/5 flex items-center justify-center">
                  <Box className="w-4 h-4 text-[#3B0B24]" />
                </div>
                <p className="text-[11px] font-bold text-neutral-800 leading-tight">Fast<br />Delivery</p>
              </div>
              <div className="flex flex-col items-center text-center gap-1.5 p-2 rounded-xl bg-neutral-50/60">
                <div className="w-8 h-8 rounded-full bg-[#3B0B24]/5 flex items-center justify-center">
                  <RefreshCw className="w-4 h-4 text-[#3B0B24]" />
                </div>
                <p className="text-[11px] font-bold text-neutral-800 leading-tight">Easy 14 day<br />Exchange</p>
              </div>
              <div className="flex flex-col items-center text-center gap-1.5 p-2 rounded-xl bg-neutral-50/60">
                <div className="w-8 h-8 rounded-full bg-[#3B0B24]/5 flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4 text-[#3B0B24]" />
                </div>
                <p className="text-[11px] font-bold text-neutral-800 leading-tight">6 months<br />Warranty</p>
              </div>
            </div>

            {/* Action CTAs */}
            <div className="w-full mt-4 space-y-2.5">
              <button
                type="button"
                onClick={() => setShowConfigurator(true)}
                disabled={!currentVariant || isCurrentVariantOutOfStock}
                className="w-full py-4 bg-[#3B0B24] text-white text-sm font-bold rounded-2xl shadow-lg hover:bg-[#4E0E30] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>Select Lenses / Add Prescription</span>
                <span>→</span>
              </button>
              <button
                type="button"
                onClick={handleBuyNow}
                disabled={!currentVariant || isCurrentVariantOutOfStock}
                className="w-full py-3.5 bg-white text-[#3B0B24] border-2 border-[#3B0B24] text-sm font-bold rounded-2xl hover:bg-[#3B0B24]/5 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>Add Frame Only to Cart</span>
              </button>
              {isCurrentVariantOutOfStock && (
                <p className="text-xs text-rose-600 font-medium text-center mt-2">
                  This selected variant is currently out of stock. Please select another variant or check back soon.
                </p>
              )}
            </div>
          </div>

          {/* DESKTOP GALLERY: Retain Thumbnails + Main Photo for lg: screens */}
          <div className="hidden lg:flex gap-4 h-full">
            {/* Desktop thumbnails sidebar */}
            {images.length > 1 && (
              <div className="flex flex-col gap-2.5 w-20 shrink-0">
                {images.map((imgUrl: string, idx: number) => {
                  const isActive = (mainImage || primaryImage) === imgUrl;
                  return (
                    <button
                      key={idx}
                      onClick={() => setSelectedImage(imgUrl)}
                      className={`aspect-square rounded-xl border p-1 transition-all overflow-hidden ${isActive
                          ? 'border-[#3B0B24] ring-2 ring-[#3B0B24]/10 shadow-sm'
                          : 'border-neutral-200 hover:border-neutral-300 opacity-70 hover:opacity-100'
                        }`}
                    >
                      <img src={imgUrl} alt="" className="w-full h-full object-contain" />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Desktop main display */}
            <div className="flex-1 flex flex-col gap-6">
              <div
                className={`aspect-[4/3] w-full overflow-hidden rounded-2xl border border-neutral-100 relative shadow-sm flex items-center justify-center ${show3DView && activeModelUrl ? 'bg-[#f8f9fa]' : 'bg-white p-6'
                  }`}
              >
                {/* Rating Pill */}
                {reviewCount > 0 && (
                  <div className="absolute top-4 right-4 bg-white/90 backdrop-blur-sm border border-neutral-200 shadow-sm rounded-full px-3 py-1 flex items-center gap-1 z-10">
                    <span className="text-sm font-bold text-neutral-900">
                      {Number(averageRating).toFixed(1)}
                    </span>
                    <Star className="w-3.5 h-3.5 fill-[#D4AF37] text-[#D4AF37]" />
                    <span className="text-xs text-neutral-500 ml-1 border-l pl-2">
                      {reviewCount}
                    </span>
                  </div>
                )}

                {show3DView && activeModelUrl ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShow3DView(false)}
                      className="absolute top-4 left-4 z-10 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-[#3D0324] shadow-sm border border-neutral-200 backdrop-blur-sm hover:bg-white hover:border-[#3D0324] transition-all"
                    >
                      <span>&larr; Back to Photos</span>
                    </button>
                    <Suspense
                      fallback={
                        <div className="w-full h-full min-h-[420px] flex flex-col items-center justify-center gap-3 text-neutral-500">
                          <div className="w-8 h-8 border-2 border-[#3B0B24]/20 border-t-[#3B0B24] rounded-full animate-spin" />
                          <span className="text-xs font-medium">Loading 3D viewer...</span>
                        </div>
                      }
                    >
                      <ModelErrorBoundary
                        key={activeModelUrl}
                        modelUrl={activeModelUrl}
                        onBack={() => setShow3DView(false)}
                        backLabel="Back to Photos"
                      >
                        <Product3DViewer modelUrl={activeModelUrl} />
                      </ModelErrorBoundary>
                    </Suspense>
                  </>
                ) : selectedImage && !imageError ? (
                  <img
                    src={selectedImage}
                    alt={product.productName}
                    onError={() => setImageError(true)}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-neutral-50 text-neutral-400 p-4 border border-dashed border-neutral-200 rounded-xl">
                    <Glasses className="w-12 h-12 stroke-1 mb-2 text-neutral-300" />
                    <span className="text-sm font-medium text-neutral-500 text-center">{product.productName || 'Spectacle Frame'}</span>
                  </div>
                )}
              </div>

              {/* Action Chips */}
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={scrollToSimilar}
                  className="flex items-center gap-2 px-4 py-2 rounded-full border border-neutral-200 bg-white text-sm font-medium text-[#3D0324] hover:bg-neutral-50 hover:border-[#3D0324] transition-all"
                >
                  <Sparkles className="w-4 h-4 text-[#A3702C]" /> Similar
                </button>
                {activeModelUrl ? (
                  <button
                    type="button"
                    onClick={() => setShow3DView((prev) => !prev)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-medium transition-all ${show3DView
                        ? 'border-[#3D0324] bg-[#3D0324] text-white shadow-sm'
                        : 'border-neutral-200 bg-white text-[#3D0324] hover:bg-neutral-50 hover:border-[#3D0324]'
                      }`}
                  >
                    <Maximize className="w-4 h-4" />
                    <span>{show3DView ? 'Back to Photos' : '360° View'}</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2 px-3.5 py-2 rounded-full border border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-400 cursor-not-allowed select-none">
                    <Maximize className="w-3.5 h-3.5 text-neutral-400" />
                    <span>360° View</span>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-full bg-neutral-200 text-neutral-600">Coming Soon</span>
                  </div>
                )}
                {activeModelUrl ? (
                  <Link
                    to={selectedVariant?.id ? `/virtual-try-on?variantId=${selectedVariant.id}` : '/virtual-try-on'}
                    state={{
                      modelUrl: activeModelUrl,
                      productId: product.id,
                      productName: product.productName,
                      colorName: selectedVariant?.color,
                      variantColor: selectedVariant?.color,
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-full border border-neutral-200 bg-white text-sm font-medium text-[#3D0324] hover:bg-neutral-50 hover:border-[#3D0324] transition-all"
                  >
                    <Eye className="w-4 h-4 text-[#5A0A2B]" />
                    <span>Virtual Try-On</span>
                  </Link>
                ) : (
                  <div className="flex items-center gap-2 px-3.5 py-2 rounded-full border border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-400 cursor-not-allowed select-none">
                    <Eye className="w-3.5 h-3.5 text-neutral-400" />
                    <span>Virtual Try-On</span>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-full bg-[#5A0A2B]/10 text-[#5A0A2B]">Coming Soon</span>
                  </div>
                )}
                <Link to="/stores" className="flex items-center gap-2 px-4 py-2 rounded-full border border-neutral-200 bg-white text-sm font-medium text-[#3D0324] hover:bg-neutral-50 hover:border-[#3D0324] transition-all">
                  <MapPin className="w-4 h-4" /> Nearby Stores
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side: Product Information (5 Columns, Sticky on Desktop) */}
        <div className="hidden lg:flex lg:col-span-5 sticky top-24 flex-col gap-8 pb-12">

          {/* Header */}
          <div className="flex flex-col">
            <div className="flex justify-between items-start mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#A3702C]">
                  {getBrandBadge((product as any).brand?.brand_name || (product as any).brand?.name || (product as any).brandName || (product as any).brand)}
                </span>
                {isCurrentVariantOutOfStock && (
                  <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                    Out of Stock
                  </span>
                )}
              </div>
              <div className="flex gap-3">
                <button onClick={handleShare} className="w-10 h-10 rounded-full border border-neutral-200 flex items-center justify-center text-neutral-600 hover:text-[#5A0A2B] hover:border-[#5A0A2B] transition-colors">
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  onClick={handleWishlist}
                  className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${isWishlisted
                    ? 'border-[#5A0A2B] bg-[#5A0A2B]/5 text-[#5A0A2B]'
                    : 'border-neutral-200 text-neutral-600 hover:text-[#5A0A2B] hover:border-[#5A0A2B]'
                    }`}
                >
                  <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-[#5A0A2B]' : ''}`} />
                </button>
              </div>
            </div>
            <h1 className="font-display text-3xl font-bold text-neutral-900 leading-tight">
              {product.productName}
            </h1>
            {reviewCount > 0 ? (
              <div className="flex items-center gap-1.5 mt-2">
                <div className="flex items-center text-amber-500 text-xs">
                  {'★'.repeat(Math.max(0, Math.min(5, Math.round(Number(averageRating) || 0))))}
                  {'☆'.repeat(Math.max(0, 5 - Math.min(5, Math.round(Number(averageRating) || 0))))}
                </div>
                <span className="text-xs font-semibold text-neutral-700">{Number(averageRating).toFixed(1)}</span>
                <span className="text-xs text-neutral-400">({reviewCount} reviews)</span>
              </div>
            ) : null}
          </div>

          {/* Pricing */}
          {currentVariant && (
            <div className="flex flex-col gap-2">
              {(() => {
                const sp = Number(currentVariant?.sellingPrice ?? (currentVariant as any)?.selling_price ?? 0);
                const mrpVal = Number(currentVariant?.mrp ?? (product as any).mrp ?? 0);
                const hasDisc = mrpVal > sp && sp > 0;
                const pct = hasDisc ? Math.round(((mrpVal - sp) / mrpVal) * 100) : 0;
                return (
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-3xl font-extrabold text-[#3B0B24]">
                      ₹{sp.toLocaleString('en-IN')}
                    </span>
                    {hasDisc && (
                      <>
                        <span className="text-sm text-neutral-400 line-through">
                          ₹{mrpVal.toLocaleString('en-IN')}
                        </span>
                        <span className="text-xs font-bold text-emerald-800 bg-emerald-100/70 px-2.5 py-1 rounded-full">
                          {pct}% OFF
                        </span>
                      </>
                    )}
                  </div>
                );
              })()}
              <p className="text-xs text-neutral-500">
                Inclusive of all taxes • Buy Frame Only or add prescription lenses
              </p>
              {currentVariant.sku && (
                <p className="text-xs text-neutral-400 font-mono">
                  SKU: {currentVariant.sku}
                </p>
              )}
            </div>
          )}

          {/* Selectors */}
          <div className="flex flex-col gap-6 pt-6 border-t border-neutral-100">
            {/* Frame Color */}
            {activeVariants.length > 0 && (
              <div className="flex flex-col gap-3">
                <div className="flex justify-between items-end">
                  <h3 className="text-sm font-bold text-neutral-900">Frame Color</h3>
                  <span className="text-sm text-neutral-500">{currentVariant?.color}</span>
                </div>
                <div className="flex flex-wrap gap-4">
                  {activeVariants.map((variant: any) => {
                    const variantStock = (variant as any).inventory_count ?? (variant as any).stock_quantity ?? (variant as any).stockQuantity ?? (variant as any).total_inventory ?? 1;
                    const isVariantOutOfStock = variantStock <= 0;

                    return (
                      <button
                        key={variant.id}
                        onClick={() => handleSelectVariant(variant)}
                        className={`w-8 h-8 rounded-full transition-all relative ${currentVariant?.id === variant.id
                            ? 'ring-2 ring-offset-2 ring-[#5A0A2B] scale-110'
                            : 'border border-neutral-200 hover:border-neutral-400'
                          } ${isVariantOutOfStock ? 'opacity-50' : ''}`}
                        style={getSwatchStyle(variant.color)}
                        title={`${variant.color}${isVariantOutOfStock ? ' (Out of Stock)' : ''}`}
                      >
                        {isVariantOutOfStock && (
                          <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <span className="w-full h-[2px] bg-rose-500 transform -rotate-45 rounded-full" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Frame Size */}
            <div className="flex flex-col gap-3">
              <div className="flex justify-between items-end">
                <h3 className="text-sm font-bold text-neutral-900">Frame Size</h3>
              </div>
              <div className="flex items-center gap-2">
                {['S', 'M', 'L'].map((sz) => {
                  const matchingVariant = product.variants?.find((v: any) =>
                    (v.frame_size_category || '').toUpperCase() === sz ||
                    (v.frame_size || '').toUpperCase().includes(sz) ||
                    (v.frameSize || '').toUpperCase().includes(sz)
                  );
                  const isSelected =
                    ((currentVariant as any)?.frame_size_category || '').toUpperCase() === sz ||
                    ((currentVariant as any)?.frame_size || '').toUpperCase().includes(sz) ||
                    ((currentVariant as any)?.frameSize || '').toUpperCase().includes(sz) ||
                    (((currentVariant as any)?.frame_size_category || 'M') === sz);

                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => matchingVariant && handleSelectVariant(matchingVariant)}
                      disabled={!matchingVariant}
                      className={`w-12 h-12 rounded-xl text-xs font-bold transition-all flex items-center justify-center ${isSelected
                          ? 'bg-[#3B0B24] text-white shadow-sm ring-2 ring-[#3B0B24]/20'
                          : matchingVariant
                            ? 'bg-neutral-100 text-neutral-800 hover:bg-neutral-200 border border-neutral-200'
                            : 'bg-neutral-50 text-neutral-300 border border-neutral-100 cursor-not-allowed line-through'
                        }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Delivery Details */}
            <div className="flex flex-col gap-3 mt-2">
              <h3 className="text-sm font-bold text-neutral-900">Delivery Details</h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  placeholder="Enter 6-digit pincode"
                  value={pincode}
                  onChange={(e) => {
                    setPincode(e.target.value.replace(/\D/g, ''));
                    if (pincodeStatus.checked) {
                      setPincodeStatus({ checked: false, serviceable: false });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCheckPincode();
                    }
                  }}
                  className="flex-1 border border-neutral-300 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-[#5A0A2B] focus:ring-1 focus:ring-[#5A0A2B]"
                />
                <button
                  type="button"
                  onClick={handleCheckPincode}
                  disabled={isCheckingPincode}
                  className="bg-[#5A0A2B] text-white px-6 py-3 rounded-lg text-sm font-bold hover:bg-[#3D0324] transition-colors disabled:opacity-50"
                >
                  {isCheckingPincode ? 'CHECKING...' : 'CHECK'}
                </button>
              </div>

              {pincodeStatus.checked && (
                pincodeStatus.serviceable ? (
                  <div className="mt-3 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-900 text-xs space-y-1">
                    <div className="flex items-center gap-2 font-semibold">
                      <span className="h-2 w-2 rounded-full bg-emerald-600 inline-block animate-pulse" />
                      <span>
                        Delivery available at {pincode.trim()} • Estimated Delivery: {pincodeStatus.estimatedDate}
                        {pincodeStatus.courierName ? ` (${pincodeStatus.courierName})` : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-800/80 pl-4">
                      Lens customisation &amp; fitting requires an additional 4–5 business days.
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 p-3 rounded-lg text-xs font-medium border bg-rose-50 text-rose-700 border-rose-200">
                    <p className="font-semibold">{pincodeStatus.message || 'Delivery currently unavailable for this pincode.'}</p>
                  </div>
                )
              )}
            </div>
          </div>

          {/* Trust Badges */}
          <div className="grid grid-cols-3 gap-4 pt-6 border-t border-neutral-100">
            <div className="flex flex-col items-center text-center gap-2">
              <div className="w-10 h-10 rounded-full bg-[#5A0A2B]/5 flex items-center justify-center">
                <Box className="w-5 h-5 text-[#5A0A2B]" />
              </div>
              <p className="text-xs font-bold text-neutral-800 leading-tight">Fast<br />Delivery</p>
            </div>
            <div className="flex flex-col items-center text-center gap-2">
              <div className="w-10 h-10 rounded-full bg-[#5A0A2B]/5 flex items-center justify-center">
                <RefreshCw className="w-5 h-5 text-[#5A0A2B]" />
              </div>
              <p className="text-xs font-bold text-neutral-800 leading-tight">Easy 14 day<br />Exchange</p>
            </div>
            <div className="flex flex-col items-center text-center gap-2">
              <div className="w-10 h-10 rounded-full bg-[#5A0A2B]/5 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-[#5A0A2B]" />
              </div>
              <p className="text-xs font-bold text-neutral-800 leading-tight">6 months<br />Warranty</p>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="w-full mt-6 space-y-3">
            <button
              type="button"
              onClick={() => setShowConfigurator(true)}
              disabled={!currentVariant || isCurrentVariantOutOfStock}
              className="w-full py-4 bg-[#3B0B24] text-white text-sm font-bold rounded-2xl shadow-lg hover:bg-[#4E0E30] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>Select Lenses / Add Prescription</span>
              <span>→</span>
            </button>
            <button
              type="button"
              onClick={handleBuyNow}
              disabled={!currentVariant || isCurrentVariantOutOfStock}
              className="w-full py-3.5 bg-white text-[#3B0B24] border-2 border-[#3B0B24] text-sm font-bold rounded-2xl hover:bg-[#3B0B24]/5 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>Add Frame Only to Cart</span>
            </button>
            {isCurrentVariantOutOfStock && (
              <p className="text-xs text-rose-600 font-medium text-center mt-2">
                This selected variant is currently out of stock. Please select another variant or check back soon.
              </p>
            )}
          </div>

        </div>
      </div>

      {/* Lower Page Content: Accordions & Cross-Sell */}
      <div className="mt-20 max-w-4xl border-t border-neutral-200 px-4 lg:px-0">

        {/* Accordion: Product Details */}
        <div className="border-b border-neutral-200">
          <button
            onClick={() => setOpenAccordion(openAccordion === 'details' ? null : 'details')}
            className="w-full flex justify-between items-center py-6 hover:text-[#5A0A2B] transition-colors"
          >
            <h2 className="font-display text-xl font-bold text-neutral-900">Product Details</h2>
            {openAccordion === 'details' ? <Minus className="w-5 h-5 text-neutral-400" /> : <Plus className="w-5 h-5 text-neutral-400" />}
          </button>

          <div className={`overflow-hidden transition-all duration-300 ease-in-out ${openAccordion === 'details' ? 'max-h-[1000px] pb-8 opacity-100' : 'max-h-0 opacity-0'}`}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div>
                <h3 className="text-sm font-bold text-neutral-900 mb-4 uppercase tracking-widest text-[#D4AF37]">Specifications</h3>
                <dl className="space-y-3 text-sm">
                  <div className="flex justify-between border-b border-neutral-100 pb-2">
                    <dt className="text-neutral-500">Frame Material</dt>
                    <dd className="font-medium text-neutral-900">{(product as any).frameMaterial || 'Acetate'}</dd>
                  </div>
                  <div className="flex justify-between border-b border-neutral-100 pb-2">
                    <dt className="text-neutral-500">Frame Shape</dt>
                    <dd className="font-medium text-neutral-900">{product.frameShape}</dd>
                  </div>
                  <div className="flex justify-between border-b border-neutral-100 pb-2">
                    <dt className="text-neutral-500">Frame Size</dt>
                    <dd className="font-medium text-neutral-900">{(product as any).frameSize || 'Medium'}</dd>
                  </div>
                  <div className="flex justify-between border-b border-neutral-100 pb-2">
                    <dt className="text-neutral-500">Weight</dt>
                    <dd className="font-medium text-neutral-900">18g (Lightweight)</dd>
                  </div>
                </dl>
              </div>
              <div>
                <h3 className="text-sm font-bold text-neutral-900 mb-4 uppercase tracking-widest text-[#D4AF37]">Description</h3>
                <p className="text-sm text-neutral-600 leading-relaxed">
                  {product.description || 'These premium frames are meticulously crafted to deliver unparalleled comfort and style. The lightweight construction ensures all-day wearability without leaving marks, while the scratch-resistant lenses provide crystal-clear vision.'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Accordion: Ratings & Reviews */}
        <div className="border-b border-neutral-200">
          <button
            onClick={() => setOpenAccordion(openAccordion === 'reviews' ? null : 'reviews')}
            className="w-full flex justify-between items-center py-6 hover:text-[#5A0A2B] transition-colors"
          >
            <h2 className="font-display text-xl font-bold text-neutral-900">Ratings &amp; Reviews</h2>
            {openAccordion === 'reviews' ? <Minus className="w-5 h-5 text-neutral-400" /> : <Plus className="w-5 h-5 text-neutral-400" />}
          </button>

          <div className={`overflow-hidden transition-all duration-300 ease-in-out ${openAccordion === 'reviews' ? 'max-h-[3000px] pb-8 opacity-100' : 'max-h-0 opacity-0'}`}>

            {/* Reviews Content */}
            {isLoadingReviews ? (
              <div className="space-y-4 animate-pulse">
                {[1, 2].map((i) => (
                  <div key={i} className="border-b border-neutral-100 pb-6 space-y-2">
                    <div className="h-4 bg-neutral-200 w-1/4 rounded" />
                    <div className="h-3 bg-neutral-200 w-3/4 rounded" />
                  </div>
                ))}
              </div>
            ) : (reviewCount === 0 || reviews.length === 0) ? (
              <div className="border border-neutral-100 rounded-2xl p-8 text-center bg-neutral-50/50 my-6">
                <h4 className="text-sm font-semibold text-neutral-800 mb-1">
                  No reviews yet
                </h4>
                <p className="text-xs text-neutral-500 mb-4 max-w-sm mx-auto">
                  Be the first to share your experience with this frame!
                </p>
                <button
                  type="button"
                  onClick={handleOpenReviewModal}
                  className="px-5 py-2.5 bg-[#3B0B24] text-white text-xs font-semibold rounded-xl hover:bg-[#4E0E30] transition-colors"
                >
                  Write a Review
                </button>
              </div>
            ) : (
              <>
                {/* Visual Summary */}
                <div className="flex flex-col md:flex-row gap-8 mb-8 bg-neutral-50 p-6 rounded-2xl items-center md:items-start justify-between">
                  <div className="flex flex-col items-center justify-center min-w-[150px]">
                    <span className="text-5xl font-display font-bold text-neutral-900">
                      {Number(averageRating).toFixed(1)}
                    </span>
                    <div className="flex gap-1 mt-2 mb-1">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Star
                          key={i}
                          className={`w-4 h-4 ${i <= Math.round(Number(averageRating)) ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-neutral-300'}`}
                        />
                      ))}
                    </div>
                    <span className="text-xs text-neutral-500 font-medium">
                      {reviewCount} Reviews
                    </span>
                  </div>

                  <div className="flex-1 w-full max-w-md flex flex-col gap-2">
                    {[5, 4, 3, 2, 1].map((stars) => {
                      const pct = typeof breakdown[stars] === 'number' ? breakdown[stars] : (parseInt(breakdown[stars]) || 0);
                      return (
                        <div key={stars} className="flex items-center gap-3 text-sm">
                          <span className="w-3 text-neutral-600 font-medium">{stars}</span>
                          <Star className="w-3 h-3 text-neutral-400" />
                          <div className="flex-1 h-2 rounded-full bg-neutral-200 overflow-hidden">
                            <div
                              className="h-full bg-[#D4AF37] rounded-full transition-all duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-8 text-right text-neutral-500 text-xs">{pct}%</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex md:flex-col justify-center items-center">
                    <button
                      type="button"
                      onClick={handleOpenReviewModal}
                      className="px-5 py-2.5 rounded-full bg-[#5A0A2B] text-white text-xs font-bold hover:bg-[#3D0324] transition-colors shadow-sm shrink-0"
                    >
                      Write a Review
                    </button>
                  </div>
                </div>

                {/* Reviews List */}
                <div className="space-y-6 mt-8">
                  {reviews.map((r: any) => (
                    <div key={r.id} className="border-b border-neutral-100 pb-6 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-neutral-900">{r.userName}</span>
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                            Verified Buyer
                          </span>
                        </div>
                        <span className="text-xs text-neutral-400">
                          {new Date(r.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                      </div>

                      {/* Star Rating */}
                      <div className="flex items-center text-amber-400 text-xs">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <span key={star}>{star <= r.rating ? '★' : '☆'}</span>
                        ))}
                      </div>

                      {/* Title & Comment */}
                      {r.title && <h4 className="font-bold text-sm text-neutral-800">{r.title}</h4>}
                      {r.comment && <p className="text-xs text-neutral-600 leading-relaxed">{r.comment}</p>}

                      {/* Uploaded Customer Photos */}
                      {r.images && r.images.length > 0 && (
                        <div className="flex gap-2 pt-2">
                          {r.images.map((imgUrl: string, idx: number) => (
                            <a key={idx} href={imgUrl} target="_blank" rel="noopener noreferrer">
                              <img
                                src={imgUrl}
                                alt={`Customer photo ${idx + 1}`}
                                className="w-16 h-16 object-cover rounded-lg border border-neutral-200 hover:opacity-90 transition-opacity"
                              />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Cross-Selling (Similar Products) */}
      <div id="similar-products-section" className="mt-20 pt-10 border-t border-neutral-200 px-4 lg:px-0">
        <h2 className="font-display text-2xl font-bold text-neutral-900 mb-8 text-center">You May Also Like</h2>

        {isLoadingSimilar ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 animate-pulse">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="flex flex-col gap-3">
                <div className="aspect-[4/3] bg-neutral-200 rounded-xl" />
                <div className="h-3 bg-neutral-200 w-1/3 rounded" />
                <div className="h-4 bg-neutral-200 w-3/4 rounded" />
                <div className="h-4 bg-neutral-200 w-1/2 rounded" />
              </div>
            ))}
          </div>
        ) : (similarProducts && similarProducts.length > 0) ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {similarProducts.map((similarProduct) => (
              <ProductCard
                key={similarProduct.id}
                product={similarProduct}
                view="grid"
              />
            ))}
          </div>
        ) : (
          <p className="text-center text-neutral-500">No similar products found.</p>
        )}
      </div>

      {/* Lens Configurator Modal */}
      {currentVariant && product && (
        <LensConfigurator
          isOpen={showConfigurator}
          onClose={() => setShowConfigurator(false)}
          variant={currentVariant}
          product={product}
          primaryImage={primaryImage}
        />
      )}

      {/* Write a Review Modal */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl relative border border-neutral-200 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => {
                setShowReviewModal(false);
                setSelectedImages([]);
              }}
              className="absolute top-4 right-4 text-neutral-400 hover:text-neutral-700 text-lg font-bold"
            >
              ✕
            </button>

            <h3 className="font-display text-xl font-bold text-neutral-900 mb-1">
              Write a Review
            </h3>
            <p className="text-xs text-neutral-500 mb-6">
              Share your thoughts on {product.productName}
            </p>

            <form onSubmit={handleSubmitReview} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                  Your Rating
                </label>
                <div className="flex gap-2 items-center">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      className="p-1 hover:scale-110 transition-transform"
                    >
                      <Star
                        className={`w-6 h-6 ${star <= reviewRating
                            ? 'fill-[#D4AF37] text-[#D4AF37]'
                            : 'text-neutral-300'
                          }`}
                      />
                    </button>
                  ))}
                  <span className="text-sm font-semibold text-neutral-700 ml-2">
                    {reviewRating} of 5 stars
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                  Review Headline (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Stunning craftsmanship & super lightweight!"
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  className="w-full border border-neutral-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-[#5A0A2B] focus:ring-1 focus:ring-[#5A0A2B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                  Your Review
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Tell us what you liked about the frame, fit, quality, or styling..."
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  className="w-full border border-neutral-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-[#5A0A2B] focus:ring-1 focus:ring-[#5A0A2B]"
                />
              </div>

              {/* Uploaded Customer Photos */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                  Add Photos (Optional, up to 4)
                </label>
                <div className="flex flex-wrap gap-3 items-center">
                  {selectedImages.map((file, idx) => (
                    <div key={idx} className="relative w-16 h-16 rounded-lg overflow-hidden border border-neutral-200 group">
                      <img
                        src={URL.createObjectURL(file)}
                        alt={`Customer photo preview ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setSelectedImages((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 bg-black/70 hover:bg-black text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px]"
                        title="Remove image"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  {selectedImages.length < 4 && (
                    <label className="w-16 h-16 flex flex-col items-center justify-center border-2 border-dashed border-neutral-300 rounded-lg cursor-pointer hover:border-[#5A0A2B] text-neutral-500 hover:text-[#5A0A2B] transition-colors">
                      <Plus className="w-5 h-5" />
                      <span className="text-[9px] font-semibold mt-0.5">Photo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files) {
                            const newFiles = Array.from(e.target.files);
                            setSelectedImages((prev) => [...prev, ...newFiles].slice(0, 4));
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowReviewModal(false);
                    setSelectedImages([]);
                  }}
                  className="px-4 py-2 rounded-lg border border-neutral-300 text-sm font-medium text-neutral-700 hover:bg-neutral-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReview}
                  className="px-6 py-2 rounded-lg bg-[#5A0A2B] text-white text-sm font-bold hover:bg-[#3D0324] transition-colors disabled:opacity-50"
                >
                  {isSubmittingReview ? 'Submitting...' : 'Submit Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}