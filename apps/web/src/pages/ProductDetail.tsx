import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router';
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
import { useWishlistIds } from '../hooks/useWishlistIds';
import { useCart } from '../contexts/CartContext';
import {
  MapPin, Box, RefreshCw, ShieldCheck, Share2, Heart, Check,
  Star, Navigation, Maximize, Eye, Plus, Minus,
  ChevronDown, ChevronUp
} from 'lucide-react';

export default function ProductDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { addItem } = useCart();
  const { wishlistIds } = useWishlistIds();
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [showConfigurator, setShowConfigurator] = useState(false);
  const [openAccordion, setOpenAccordion] = useState<string | null>('details');
  const [pincode, setPincode] = useState('');
  const [mainImage, setMainImage] = useState<string | null>(null);

  const { data: product, isLoading } = useQuery({
    queryKey: ['product', id],
    queryFn: () => apiClient.get<Product>(`/products/${id}`),
    enabled: !!id,
  });

  const { data: similarProducts, isLoading: isLoadingSimilar } = useQuery({
    queryKey: ['similarProducts', id],
    queryFn: async () => {
      const response = await apiClient.get<Product[]>(`/products/${id}/similar`);
      return (response || []).map((p: any) => {
        const variants = p.variants || [];
        const firstVariant = variants.find((v: any) => v.isActive) || variants[0] || {};
        const images = firstVariant.images || [];
        const primaryImg = images.find((i: any) => i.isPrimary)?.imageUrl || images[0]?.imageUrl || 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&q=80&w=400&h=400';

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
          rating: p.averageRating || 4.5,
          reviewCount: p.reviewCount || 120,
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

  const activeVariants = product?.variants?.filter((v) => v.isActive) || [];
  const currentVariant =
    activeVariants.find((v) => v.id === selectedVariantId) || activeVariants[0];

  const selectedVariant = currentVariant;
  const isCurrentVariantOutOfStock = ((selectedVariant as any)?.inventory_count ?? (selectedVariant as any)?.stock_quantity ?? (selectedVariant as any)?.stockQuantity ?? (selectedVariant as any)?.total_inventory ?? 1) <= 0;

  const primaryImage =
    currentVariant?.images?.find((img) => img.isPrimary)?.imageUrl ||
    currentVariant?.images?.[0]?.imageUrl;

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

  const handleBuyNow = () => {
    if (!user) {
      toast.error('Please sign in to add items to your cart.');
      return;
    }
    if (!currentVariant || !product || isCurrentVariantOutOfStock) return;

    addItem({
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

    navigate('/cart');
  };

  const handleShare = async () => {
    const shareData = {
      title: product?.productName || 'SecondEye Eyewear',
      text: `Check out this frame on SecondEye!`,
      url: window.location.href,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(window.location.href);
        toast('Link copied to clipboard!', {
          style: { background: '#3D0324', color: '#FFFFFF', border: 'none' }
        });
      }
    } catch (err) {
      console.error('Error sharing:', err);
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
    <div className="mx-auto max-w-[1440px] px-4 py-8 lg:px-8 bg-white min-h-screen">
      {/* Breadcrumbs */}
      <nav className="mb-6 flex text-xs text-neutral-500 font-medium">
        <Link to="/" className="hover:text-[#5A0A2B] transition-colors">Home</Link>
        <span className="mx-2">/</span>
        <Link to="/products" className="hover:text-[#5A0A2B] transition-colors">Products</Link>
        <span className="mx-2">/</span>
        <span className="text-[#3D0324] font-bold">{product.productName}</span>
      </nav>

      {/* Global Layout: 12-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 relative items-start">

        {/* Left Side: Image Gallery (7 Columns) */}
        <div className="lg:col-span-7 flex gap-4 h-full">
          {/* Vertical Thumbnails */}
          {currentVariant?.images && currentVariant.images.length > 1 && (
            <div className="flex flex-col gap-3 w-20 shrink-0">
              {currentVariant.images.map((img) => {
                const isActive = (mainImage || primaryImage) === img.imageUrl;
                return (
                  <div
                    key={img.id}
                    onClick={() => setMainImage(img.imageUrl)}
                    className={`h-20 w-20 rounded-xl overflow-hidden cursor-pointer transition-colors ${isActive ? 'border-[3px] border-[#5A0A2B] opacity-100' : 'border border-[#D4AF37] opacity-60 hover:opacity-100'}`}
                  >
                    <img src={img.imageUrl} alt="Thumbnail" className="h-full w-full object-cover rounded-lg" />
                  </div>
                );
              })}
            </div>
          )}

          {/* Main Image */}
          <div className="flex-1 flex flex-col gap-6">
            <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white p-4 border border-neutral-100 relative shadow-sm">
              {/* Rating Pill */}
              <div className="absolute top-4 right-4 bg-white/90 backdrop-blur-sm border border-neutral-200 shadow-sm rounded-full px-3 py-1 flex items-center gap-1 z-10">
                <span className="text-sm font-bold text-neutral-900">{product.averageRating || '4.9'}</span>
                <Star className="w-3.5 h-3.5 fill-[#D4AF37] text-[#D4AF37]" />
                <span className="text-xs text-neutral-500 ml-1 border-l pl-2">{product.reviewCount || '1495'}</span>
              </div>

              {(mainImage || primaryImage) ? (
                <img
                  src={mainImage || primaryImage}
                  alt={product.productName}
                  className="h-full w-full object-contain object-center"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-neutral-400">
                  No image available
                </div>
              )}
            </div>

            {/* Action Chips */}
            <div className="flex flex-wrap gap-3">
              <Link to="/stores" className="flex items-center gap-2 px-4 py-2 rounded-full border border-neutral-200 bg-white text-sm font-medium text-[#3D0324] hover:bg-neutral-50 hover:border-[#3D0324] transition-all">
                <MapPin className="w-4 h-4" /> Nearby Stores
              </Link>
              <button className="flex items-center gap-2 px-4 py-2 rounded-full border border-neutral-200 bg-white text-sm font-medium text-[#3D0324] hover:bg-neutral-50 hover:border-[#3D0324] transition-all">
                <Maximize className="w-4 h-4" /> 360° View
              </button>
              <button className="flex items-center gap-2 px-4 py-2 rounded-full border border-neutral-200 bg-white text-sm font-medium text-[#3D0324] hover:bg-neutral-50 hover:border-[#3D0324] transition-all">
                <Eye className="w-4 h-4" /> Virtual Try-On
              </button>
              <button 
                onClick={() => document.getElementById('similar-products-section')?.scrollIntoView({ behavior: 'smooth' })}
                className="flex items-center gap-2 px-4 py-2 rounded-full border border-neutral-200 bg-white text-sm font-medium text-[#3D0324] hover:bg-neutral-50 hover:border-[#3D0324] transition-all"
              >
                <Navigation className="w-4 h-4" /> Similar
              </button>
            </div>
          </div>
        </div>

        {/* Right Side: Product Information (5 Columns, Sticky) */}
        <div className="lg:col-span-5 sticky top-24 flex flex-col gap-8 pb-12">

          {/* Header */}
          <div className="flex flex-col">
            <div className="flex justify-between items-start mb-2">
              <div className="flex items-center gap-2">
                <p className="text-[#D4AF37] uppercase text-xs font-bold tracking-widest">
                  {(product as any).brand?.name || 'SECONDEYE EXCLUSIVE'}
                </p>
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
          </div>

          {/* Pricing & Offer Banner */}
          {currentVariant && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <span className="text-3xl font-bold text-neutral-900">
                  {formatCurrencyINR(currentVariant.sellingPrice)}
                </span>
                {currentVariant.mrp > currentVariant.sellingPrice && (
                  <>
                    <span className="text-base text-neutral-400 line-through font-medium">
                      {formatCurrencyINR(currentVariant.mrp)}
                    </span>
                    <span className="text-sm font-bold text-[#D4AF37]">
                      {Math.round(((currentVariant.mrp - currentVariant.sellingPrice) / currentVariant.mrp) * 100)}% OFF
                    </span>
                  </>
                )}
                {isCurrentVariantOutOfStock && (
                  <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                    Out of Stock
                  </span>
                )}
              </div>
              {currentVariant.sku && (
                <p className="text-xs text-neutral-400 font-mono">
                  SKU: {currentVariant.sku}
                </p>
              )}
              <p className="text-xs text-neutral-500 font-medium tracking-wide uppercase">
                With 100% UV Protection
              </p>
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
                  {activeVariants.map((variant) => {
                    const variantStock = (variant as any).inventory_count ?? (variant as any).stock_quantity ?? (variant as any).stockQuantity ?? (variant as any).total_inventory ?? 1;
                    const isVariantOutOfStock = variantStock <= 0;

                    return (
                      <button
                        key={variant.id}
                        onClick={() => { setSelectedVariantId(variant.id); setMainImage(null); }}
                        className={`w-8 h-8 rounded-full transition-all relative ${
                          currentVariant?.id === variant.id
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
              <div className="flex gap-3">
                {['S', 'M', 'L'].map((size) => {
                  const isAvailable = size === 'M'; // Mock: Only M is available
                  return (
                    <button
                      key={size}
                      disabled={!isAvailable}
                      className={`w-12 h-12 rounded-full font-bold text-sm transition-colors ${isAvailable
                        ? 'bg-[#3D0324] text-white border-2 border-[#3D0324]'
                        : 'relative overflow-hidden opacity-40 cursor-not-allowed bg-gray-50 text-gray-500 after:content-[\'\'] after:absolute after:w-full after:h-[1px] after:bg-gray-400 after:-rotate-45 after:top-1/2 after:left-0'
                        }`}
                    >
                      {size}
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
                  placeholder="Enter pincode"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  className="flex-1 border border-neutral-300 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-[#5A0A2B] focus:ring-1 focus:ring-[#5A0A2B]"
                />
                <button className="bg-[#5A0A2B] text-white px-6 py-3 rounded-lg text-sm font-bold hover:bg-[#3D0324] transition-colors">
                  CHECK
                </button>
              </div>
              <p className="text-xs text-[#5A0A2B] bg-rose-50 p-3 rounded-lg border border-rose-100">
                Express delivery might be applicable for your location.
              </p>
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
              <p className="text-xs font-bold text-neutral-800 leading-tight">365 days<br />Warranty</p>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="flex flex-col gap-3 pt-4">
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={handleBuyNow}
                disabled={!currentVariant || isCurrentVariantOutOfStock}
                className={`font-bold py-4 rounded-lg transition-colors shadow-md ${
                  isCurrentVariantOutOfStock
                    ? 'opacity-50 cursor-not-allowed bg-neutral-300 text-neutral-500'
                    : 'bg-[#5A0A2B] text-white hover:bg-[#3D0324] hover:shadow-lg'
                }`}
              >
                {isCurrentVariantOutOfStock ? 'Selected Variant Out of Stock' : 'Buy Now'}
              </button>
              <button
                onClick={handleSelectLenses}
                disabled={!currentVariant || isCurrentVariantOutOfStock}
                className={`font-bold py-4 rounded-lg transition-colors ${
                  isCurrentVariantOutOfStock
                    ? 'opacity-50 cursor-not-allowed border border-neutral-300 bg-neutral-100 text-neutral-400'
                    : 'bg-white text-[#5A0A2B] border border-[#5A0A2B] hover:bg-gray-50'
                }`}
              >
                {isCurrentVariantOutOfStock ? 'Selected Variant Out of Stock' : 'Add Power'}
              </button>
            </div>
            {isCurrentVariantOutOfStock && (
              <p className="text-xs text-rose-600 font-medium text-center">
                This selected variant is currently out of stock. Please select another variant or check back soon.
              </p>
            )}
          </div>

        </div>
      </div>

      {/* Lower Page Content: Accordions & Cross-Sell */}
      <div className="mt-20 max-w-4xl border-t border-neutral-200">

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
            <h2 className="font-display text-xl font-bold text-neutral-900">Ratings & Reviews</h2>
            {openAccordion === 'reviews' ? <Minus className="w-5 h-5 text-neutral-400" /> : <Plus className="w-5 h-5 text-neutral-400" />}
          </button>

          <div className={`overflow-hidden transition-all duration-300 ease-in-out ${openAccordion === 'reviews' ? 'max-h-[2000px] pb-8 opacity-100' : 'max-h-0 opacity-0'}`}>

            {/* Visual Summary */}
            <div className="flex flex-col md:flex-row gap-8 mb-10 bg-neutral-50 p-6 rounded-2xl">
              <div className="flex flex-col items-center justify-center min-w-[150px]">
                <span className="text-5xl font-display font-bold text-neutral-900">{product.averageRating || '4.9'}</span>
                <div className="flex gap-1 mt-2 mb-1">
                  {[1, 2, 3, 4, 5].map(i => <Star key={i} className="w-4 h-4 fill-[#D4AF37] text-[#D4AF37]" />)}
                </div>
                <span className="text-xs text-neutral-500 font-medium">{product.reviewCount || '1495'} Reviews</span>
              </div>

              <div className="flex-1 flex flex-col gap-2">
                {[
                  { stars: 5, pct: '85%' },
                  { stars: 4, pct: '10%' },
                  { stars: 3, pct: '3%' },
                  { stars: 2, pct: '1%' },
                  { stars: 1, pct: '1%' },
                ].map(row => (
                  <div key={row.stars} className="flex items-center gap-3 text-sm">
                    <span className="w-3 text-neutral-600 font-medium">{row.stars}</span>
                    <Star className="w-3 h-3 text-neutral-400" />
                    <div className="flex-1 h-2 rounded-full bg-neutral-200 overflow-hidden">
                      <div className="h-full bg-[#D4AF37] rounded-full" style={{ width: row.pct }}></div>
                    </div>
                    <span className="w-8 text-right text-neutral-500 text-xs">{row.pct}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Dummy Reviews */}
            <div className="flex flex-col gap-6">
              <div className="border-b border-neutral-100 pb-6">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h4 className="font-bold text-neutral-900 text-sm">Rohan Sharma</h4>
                    <span className="text-xs text-neutral-400">Verified Buyer • 2 days ago</span>
                  </div>
                  <div className="flex">
                    {[1, 2, 3, 4, 5].map(i => <Star key={i} className="w-3.5 h-3.5 fill-[#D4AF37] text-[#D4AF37]" />)}
                  </div>
                </div>
                <p className="text-sm text-neutral-600">Absolutely love these frames! The color is stunning and they fit perfectly. Delivery was super fast too. Highly recommend!</p>
              </div>
              <div className="border-b border-neutral-100 pb-6">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h4 className="font-bold text-neutral-900 text-sm">Priya Desai</h4>
                    <span className="text-xs text-neutral-400">Verified Buyer • 1 week ago</span>
                  </div>
                  <div className="flex">
                    {[1, 2, 3, 4].map(i => <Star key={i} className="w-3.5 h-3.5 fill-[#D4AF37] text-[#D4AF37]" />)}
                    <Star className="w-3.5 h-3.5 text-neutral-300" />
                  </div>
                </div>
                <p className="text-sm text-neutral-600">Great build quality and very lightweight. They took a day or two to get used to, but now I don't even feel I'm wearing them.</p>
              </div>
            </div>

            <button className="mt-6 text-sm font-bold text-[#5A0A2B] hover:underline">Read All Reviews &rarr;</button>
          </div>
        </div>
      </div>

      {/* Cross-Selling (Similar Products) */}
      <div id="similar-products-section" className="mt-20 pt-10 border-t border-neutral-200">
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
    </div>
  );
}