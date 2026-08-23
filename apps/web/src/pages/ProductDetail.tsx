import { useState } from 'react';
import { useParams, Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { toast } from 'sonner';
import type { Product } from '@secondeye/types';
import { formatCurrencyINR } from '@secondeye/utils';
import LensConfigurator from '../components/product/LensConfigurator';

export default function ProductDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [showConfigurator, setShowConfigurator] = useState(false);

  const { data: product, isLoading } = useQuery({
    queryKey: ['product', id],
    queryFn: () => apiClient.get<Product>(`/products/${id}`),
    enabled: !!id,
  });

  const activeVariants = product?.variants?.filter((v) => v.isActive) || [];
  const currentVariant =
    activeVariants.find((v) => v.id === selectedVariantId) || activeVariants[0];

  const primaryImage =
    currentVariant?.images?.find((img) => img.isPrimary)?.imageUrl ||
    currentVariant?.images?.[0]?.imageUrl;

  // Check initial wishlist state
  useQuery({
    queryKey: ['wishlistCheck', user?.id, currentVariant?.id],
    queryFn: async () => {
      if (!user || !currentVariant) return false;
      const { data, error } = await supabase
        .from('wishlists')
        .select('id')
        .eq('user_id', user.id)
        .eq('variant_id', currentVariant.id)
        .maybeSingle();
      
      if (error) {
        console.error('Failed to check wishlist status:', error);
        return false;
      }
      
      const isSaved = !!data;
      setIsWishlisted(isSaved);
      return isSaved;
    },
    enabled: !!user && !!currentVariant,
  });

  const handleSelectLenses = () => {
    if (!user) {
      toast.error('Please sign in to add items to your cart.');
      return;
    }
    if (!currentVariant) return;
    setShowConfigurator(true);
  };

  const handleWishlist = async () => {
    if (!user) {
      toast.error('Please sign in to add items to your wishlist.');
      return;
    }
    
    if (!currentVariant) return;

    try {
      // Always check DB state to prevent stale local state from causing unique constraint errors
      const { data: existing } = await supabase
        .from('wishlists')
        .select('id')
        .eq('user_id', user.id)
        .eq('variant_id', currentVariant.id)
        .maybeSingle();

      if (existing) {
        // Row exists — remove it
        const { error } = await supabase
          .from('wishlists')
          .delete()
          .eq('id', existing.id);
        if (error) throw error;
        setIsWishlisted(false);
        queryClient.invalidateQueries({ queryKey: ['wishlist'] });
        toast.success('Removed from wishlist');
      } else {
        // Row does not exist — insert it
        const { error } = await supabase.from('wishlists').insert({
          user_id: user.id,
          variant_id: currentVariant.id,
        });
        if (error) throw error;
        setIsWishlisted(true);
        queryClient.invalidateQueries({ queryKey: ['wishlist'] });
        toast.success('Added to wishlist!');
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to update wishlist');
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
    <div className="mx-auto max-w-[1440px] px-4 py-8 lg:px-8">
      {/* Breadcrumbs */}
      <nav className="mb-6 flex text-xs text-neutral-600">
        <Link to="/" className="hover:text-primary transition-colors">Home</Link>
        <span className="mx-2">/</span>
        <Link to="/products" className="hover:text-primary transition-colors">Products</Link>
        <span className="mx-2">/</span>
        <span className="font-semibold text-primary">{product.productName}</span>
      </nav>

      <div className="flex flex-col gap-12 md:flex-row">
        {/* Left Column: Image Gallery */}
        <div className="w-full md:w-3/5">
          <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-neutral-50 border border-neutral-300/40">
            {primaryImage ? (
              <img
                src={primaryImage}
                alt={product.productName}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-neutral-600">
                No image available
              </div>
            )}
          </div>
          
          {/* Thumbnail Strip (If multiple images exist) */}
          {currentVariant?.images && currentVariant.images.length > 1 && (
            <div className="mt-4 flex gap-4 overflow-x-auto pb-2">
              {currentVariant.images.map((img) => (
                <div key={img.id} className="h-20 w-24 shrink-0 rounded-lg border border-neutral-300/50 bg-neutral-50 p-1 cursor-pointer hover:border-primary transition-colors">
                  <img src={img.imageUrl} alt="Thumbnail" className="h-full w-full object-cover rounded-md" />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Product Info & Actions */}
        <div className="w-full md:w-2/5 flex flex-col">
          <p className="text-xs font-bold uppercase tracking-widest text-secondary-dark mb-2">
            {product.frameShape} • {product.gender}
          </p>
          <h1 className="font-display text-3xl font-bold text-primary mb-2">
            {product.productName}
          </h1>
          <p className="text-sm text-neutral-600 mb-6">Model: {product.modelNumber}</p>

          {/* Pricing */}
          {currentVariant && (
            <div className="mb-8 border-b border-neutral-300/40 pb-6">
              <div className="flex items-baseline gap-3">
                <span className="text-2xl font-bold text-neutral-900">
                  {formatCurrencyINR(currentVariant.sellingPrice)}
                </span>
                {currentVariant.mrp > currentVariant.sellingPrice && (
                  <span className="text-sm text-neutral-600 line-through">
                    {formatCurrencyINR(currentVariant.mrp)}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Color Selection */}
          {activeVariants.length > 0 && (
            <div className="mb-8">
              <h3 className="text-sm font-bold text-neutral-900 mb-3">
                Color: <span className="font-normal text-neutral-600">{currentVariant?.color}</span>
              </h3>
              <div className="flex flex-wrap gap-3">
                {activeVariants.map((variant) => (
                  <button
                    key={variant.id}
                    onClick={() => setSelectedVariantId(variant.id)}
                    className={`rounded-md border px-4 py-2 text-sm transition-all ${
                      currentVariant?.id === variant.id
                        ? 'border-primary bg-primary/5 font-bold text-primary'
                        : 'border-neutral-300 text-neutral-600 hover:border-secondary-dark'
                    }`}
                  >
                    {variant.color}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Add to Cart / Actions */}
          <div className="mt-auto space-y-4 pt-6">
            <button
              onClick={handleSelectLenses}
              disabled={!currentVariant}
              className="w-full rounded-md py-4 text-sm font-bold transition-colors disabled:opacity-50 bg-primary text-white hover:bg-primary-hover"
            >
              SELECT LENSES & ADD TO CART
            </button>
            <div className="grid grid-cols-2 gap-4">
              <Link
                to="/face-shape-ai"
                className="flex items-center justify-center rounded-md border border-primary py-3 text-sm font-bold text-primary transition-colors hover:bg-primary/5"
              >
                TRY IN 3D
              </Link>
              <button 
                onClick={handleWishlist}
                className={`flex items-center justify-center rounded-md border py-3 text-sm font-bold transition-colors ${
                  isWishlisted 
                    ? 'border-error text-error bg-error/5' 
                    : 'border-neutral-300 text-neutral-900 hover:bg-surface'
                }`}
              >
                {isWishlisted ? '♥ WISHLISTED' : '♡ WISHLIST'}
              </button>
            </div>
          </div>

          {/* Description */}
          {product.description && (
            <div className="mt-10 border-t border-neutral-300/40 pt-6">
              <h3 className="text-sm font-bold text-neutral-900 mb-3">Product Description</h3>
              <p className="text-sm text-neutral-600 leading-relaxed">
                {product.description}
              </p>
            </div>
          )}
        </div>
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