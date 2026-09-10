/**
 * VirtualTryOn.tsx
 *
 * Route: /virtual-try-on?productId=<id>
 * Isolated from FaceShapeAI.tsx / faceShapeMath.ts — shares no state or imports
 * with the existing analyzer beyond the LandmarkPoint shape convention.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { AlertTriangle, ArrowLeft, Heart, Loader2, ShoppingBag, VideoOff } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { toast } from 'sonner';
import { apiClient } from '../lib/api-client';
import {
  computeFrameTransform,
  computeObjectCoverTransform,
  createTransformSmoother,
  drawGlassesFrame,
  getYawFeedback,
  loadFrameImage,
  type FrameTransform,
} from '../components/ai/vtoMath';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const MEDIAPIPE_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';
const FACE_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const BRAND = {
  deepBurgundy: '#5A0A2B',
  darkBurgundy: '#3D0324',
  gold: '#D4AF37',
};

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface VTOProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  compareAtPrice: number | null;
  frameImageUrl: string; // transparent, straight-on PNG (falls back to first product image)
  thumbnailUrl: string;
  frameToPdRatio?: number;
  defaultVariantId: string;
}

type PermissionState = 'idle' | 'requesting' | 'granted' | 'denied' | 'unsupported';
type ModelState = 'loading' | 'ready' | 'error';

// ---------------------------------------------------------------------------
// Data hook — adjusted to match real DB schema (products → product_variants → product_images)
// ---------------------------------------------------------------------------

function useVTOProducts() {
  const [products, setProducts] = useState<VTOProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // 🛑 HARDCODED FOR TESTING VTO 🛑
    const testProduct: VTOProduct = {
      id: 'test-frame-001',
      name: 'Cat Eye Test Frame',
      category: 'Women',
      price: 1499,
      compareAtPrice: 1999,
      // This path assumes the image is directly in your public/ folder
      frameImageUrl: '/M-1001-52-17-142-C1-basic-vto.png',
      thumbnailUrl: '/M-1001-52-17-142-C1-basic-vto.png',
      frameToPdRatio: 2.7,
      defaultVariantId: 'test-variant-001',
    };

    setProducts([testProduct]);
    setLoading(false);
  }, []);

  return { products, loading, error };
}

// function useVTOProducts() {
//   const [products, setProducts] = useState<VTOProduct[]>([]);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState<string | null>(null);

//   useEffect(() => {
//     let cancelled = false;

//     async function load() {
//       try {
//         // Fetch from your Express API instead of a direct Supabase query
//         // so it handles the complex variant/image joins automatically.
//         const response = await apiClient.get<{ data: { products: any[] } }>('/products?limit=30');

//         if (!cancelled) {
//           const fetchedProducts = response.data?.products || [];

//           const mapped: VTOProduct[] = fetchedProducts.map((p: any) => {
//             // Safely extract variant and image data from the API response
//             const firstVariant = p.variants?.[0] || {};
//             const primaryImage = firstVariant.images?.find((img: any) => img.isPrimary)?.imageUrl
//               || firstVariant.images?.[0]?.imageUrl
//               || '';

//             return {
//               id: p.id,
//               name: p.productName,
//               category: p.categoryName || p.brandName || 'Eyewear',
//               price: firstVariant.sellingPrice || 0,
//               compareAtPrice: firstVariant.mrp || null,
//               frameImageUrl: primaryImage,
//               thumbnailUrl: primaryImage,
//               frameToPdRatio: undefined,
//               defaultVariantId: firstVariant.id || p.id,
//             };
//           }).filter((p: VTOProduct) => p.frameImageUrl); // Only keep products that have images

//           setProducts(mapped);
//         }
//       } catch (e: any) {
//         if (!cancelled) setError(e?.message ?? 'Failed to load frames.');
//       } finally {
//         if (!cancelled) setLoading(false);
//       }
//     }

//     load();
//     return () => {
//       cancelled = true;
//     };
//   }, []);

//   return { products, loading, error };
// }

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function VirtualTryOn() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // --- Contexts ---
  const { user } = useAuth();
  const { items: cartItems, addItem } = useCart();
  const queryClient = useQueryClient();
  const cartCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);

  // Wishlist count — same pattern as SiteLayout
  const { data: wishlistItems = [] } = useQuery({
    queryKey: ['wishlist', user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data } = await supabase.from('wishlists').select('id').eq('user_id', user.id);
      return data || [];
    },
    enabled: !!user,
  });
  const wishlistCount = wishlistItems.length;

  const { products, loading: productsLoading, error: productsError } = useVTOProducts();
  const [activeProduct, setActiveProduct] = useState<VTOProduct | null>(null);

  const [permission, setPermission] = useState<PermissionState>('idle');
  const [modelState, setModelState] = useState<ModelState>('loading');
  const [noFaceDetected, setNoFaceDetected] = useState(false);
  const [yawHint, setYawHint] = useState<string | null>(null);
  const [addingToCart, setAddingToCart] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const smootherRef = useRef(createTransformSmoother());

  // Refs mirror state that the RAF loop needs without forcing the loop to be
  // torn down/recreated on every thumbnail tap.
  const activeProductRef = useRef<VTOProduct | null>(null);
  const frameImageRef = useRef<HTMLImageElement | null>(null);
  const noFaceDetectedRef = useRef(false);
  const yawHintRef = useRef<string | null>(null);

  useEffect(() => {
    activeProductRef.current = activeProduct;
  }, [activeProduct]);

  // --- Deep link: /virtual-try-on?productId=<id> ---
  useEffect(() => {
    if (!products.length) return;
    const requestedId = searchParams.get('productId');
    const match = requestedId ? products.find((p) => p.id === requestedId) : undefined;
    setActiveProduct(match ?? products[0]);
  }, [products, searchParams]);

  // --- Load the active product's frame PNG ---
  useEffect(() => {
    let cancelled = false;
    if (!activeProduct) {
      frameImageRef.current = null;
      return;
    }
    loadFrameImage(activeProduct.frameImageUrl)
      .then((img) => {
        if (!cancelled) frameImageRef.current = img;
      })
      .catch((err) => console.error('[VirtualTryOn] frame image failed to load', err));
    return () => {
      cancelled = true;
    };
  }, [activeProduct]);

  // --- Load the FaceLandmarker model once, with GPU → CPU fallback ---
  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);

        const options = {
          baseOptions: {
            modelAssetPath: FACE_LANDMARKER_MODEL_URL,
            delegate: 'GPU' as const,
          },
          runningMode: 'VIDEO' as const,
          numFaces: 1,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: false,
        };

        let landmarker: FaceLandmarker;
        try {
          // Try GPU first for best performance
          landmarker = await FaceLandmarker.createFromOptions(fileset, options);
        } catch (gpuErr) {
          console.warn('[VirtualTryOn] GPU delegate failed, falling back to CPU', gpuErr);
          // Fall back to CPU for older mobile browsers
          landmarker = await FaceLandmarker.createFromOptions(fileset, {
            ...options,
            baseOptions: { ...options.baseOptions, delegate: 'CPU' as const },
          });
        }

        if (cancelled) {
          landmarker.close();
          return;
        }
        landmarkerRef.current = landmarker;
        setModelState('ready');
      } catch (err) {
        console.error('[VirtualTryOn] failed to load FaceLandmarker', err);
        if (!cancelled) setModelState('error');
      }
    }

    init();
    return () => {
      cancelled = true;
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, []);

  // --- Camera permission + stream ---
  const requestCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setPermission('unsupported');
      return;
    }
    setPermission('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setPermission('granted');
    } catch (err) {
      console.error('[VirtualTryOn] camera permission error', err);
      setPermission('denied');
    }
  }, []);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // --- Detection loop ---
  const detect = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const landmarker = landmarkerRef.current;

    if (!video || !canvas || !container || !landmarker || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(detect);
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const now = performance.now();
    const result = landmarker.detectForVideo(video, now);
    const landmarks = result.faceLandmarks?.[0];

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const image = frameImageRef.current;
    if (landmarks && image) {
      const raw: FrameTransform | null = computeFrameTransform(landmarks, video.videoWidth, video.videoHeight, {
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
        frameToPdRatio: activeProductRef.current?.frameToPdRatio,
      });
      const smoothed = smootherRef.current.smooth(raw);

      if (noFaceDetectedRef.current) {
        noFaceDetectedRef.current = false;
        setNoFaceDetected(false);
      }

      if (smoothed) {
        const message = getYawFeedback(smoothed.yawRatio).message;
        if (yawHintRef.current !== message) {
          yawHintRef.current = message;
          setYawHint(message);
        }

        const cover = computeObjectCoverTransform(canvas.width, canvas.height, video.videoWidth, video.videoHeight);
        ctx.save();
        ctx.setTransform(cover.scale, 0, 0, cover.scale, -cover.offsetX, -cover.offsetY);
        drawGlassesFrame(ctx, image, smoothed);
        ctx.restore();
      }
    } else {
      smootherRef.current.reset();
      if (!noFaceDetectedRef.current) {
        noFaceDetectedRef.current = true;
        setNoFaceDetected(true);
      }
    }

    rafRef.current = requestAnimationFrame(detect);
  }, []);

  useEffect(() => {
    if (permission === 'granted' && modelState === 'ready') {
      rafRef.current = requestAnimationFrame(detect);
    }
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [permission, modelState, detect]);

  // --- Actions ---
  function handleSelectProduct(product: VTOProduct) {
    setActiveProduct(product);
    setSearchParams({ productId: product.id }, { replace: true });
  }

  async function handleAddToCart() {
    if (!activeProduct) return;
    if (!user) {
      toast.error('Please sign in to add items to your cart.');
      return;
    }
    setAddingToCart(true);
    try {
      // addItem requires a variantId; use the defaultVariantId resolved from the query
      addItem({
        variantId: activeProduct.defaultVariantId,
        quantity: 1,
      });
    } finally {
      setAddingToCart(false);
    }
  }

  async function handleToggleWishlist() {
    if (!activeProduct) return;
    if (!user) {
      toast.error('Please sign in to add items to your wishlist.');
      return;
    }
    try {
      const variantId = activeProduct.defaultVariantId;
      const { data: existing } = await supabase
        .from('wishlists')
        .select('id')
        .eq('user_id', user.id)
        .eq('variant_id', variantId)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase.from('wishlists').delete().eq('id', existing.id);
        if (error) throw error;
        toast.success('Removed from wishlist');
      } else {
        const { error } = await supabase.from('wishlists').insert({ user_id: user.id, variant_id: variantId });
        if (error) throw error;
        toast.success('Added to wishlist!');
      }
      queryClient.invalidateQueries({ queryKey: ['wishlist'] });
    } catch (err: any) {
      toast.error(err.message || 'Failed to update wishlist');
    }
  }

  const discountPct =
    activeProduct?.compareAtPrice && activeProduct.compareAtPrice > activeProduct.price
      ? Math.round((1 - activeProduct.price / activeProduct.compareAtPrice) * 100)
      : null;

  const isBooting = productsLoading || modelState === 'loading';

  return (
    <div ref={containerRef} className="relative h-screen w-full overflow-hidden bg-black">
      {/* Mirrored camera feed + glasses overlay */}
      <div className="absolute inset-0 [transform:scaleX(-1)]">
        <video
          ref={videoRef}
          muted
          playsInline
          disablePictureInPicture
          className="h-full w-full object-cover"
        />
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      </div>

      {/* Floating header */}
      <div className="absolute top-0 z-50 flex w-full items-center justify-between bg-gradient-to-b from-black/60 to-transparent p-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <span className="text-sm font-medium tracking-wide text-white" style={{ color: BRAND.gold }}>
          SecondEye Try-On
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleWishlist}
            aria-label={`Wishlist, ${wishlistCount} items`}
            className="relative flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm"
          >
            <Heart className="h-5 w-5" />
            {wishlistCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[10px] font-semibold text-black">
                {wishlistCount}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-label={`Cart, ${cartCount} items`}
            onClick={() => navigate('/cart')}
            className="relative flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm"
          >
            <ShoppingBag className="h-5 w-5" />
            {cartCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[10px] font-semibold text-black">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* In-frame hints */}
      {permission === 'granted' && modelState === 'ready' && noFaceDetected && (
        <div className="absolute left-1/2 top-1/2 z-40 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/60 px-4 py-2 text-sm text-white">
          Position your face in the frame
        </div>
      )}
      {permission === 'granted' && modelState === 'ready' && !noFaceDetected && yawHint && (
        <div className="absolute left-1/2 top-[14%] z-40 -translate-x-1/2 rounded-full bg-black/60 px-4 py-2 text-sm text-white">
          {yawHint}
        </div>
      )}

      {/* Boot / permission / error states */}
      {permission !== 'granted' && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-black/70 px-8 text-center text-white">
          {isBooting && permission === 'idle' && (
            <>
              <Loader2 className="h-8 w-8 animate-spin" style={{ color: BRAND.gold }} />
              <p className="text-sm text-white/80">Loading your frames…</p>
            </>
          )}

          {!isBooting && permission === 'idle' && (
            <>
              <p className="max-w-xs text-sm text-white/80">
                Turn on your camera to see how these frames look on you.
              </p>
              <button
                type="button"
                onClick={requestCamera}
                className="rounded-full px-6 py-3 text-sm font-semibold text-white"
                style={{ backgroundColor: BRAND.deepBurgundy }}
              >
                Enable Camera
              </button>
            </>
          )}

          {permission === 'requesting' && (
            <Loader2 className="h-8 w-8 animate-spin" style={{ color: BRAND.gold }} />
          )}

          {permission === 'denied' && (
            <>
              <VideoOff className="h-8 w-8 text-white/80" />
              <p className="max-w-xs text-sm text-white/80">
                Camera access was denied. Enable it in your browser's site settings, then try again.
              </p>
              <button
                type="button"
                onClick={requestCamera}
                className="rounded-full px-6 py-3 text-sm font-semibold text-white"
                style={{ backgroundColor: BRAND.deepBurgundy }}
              >
                Try Again
              </button>
            </>
          )}

          {permission === 'unsupported' && (
            <>
              <AlertTriangle className="h-8 w-8 text-white/80" />
              <p className="max-w-xs text-sm text-white/80">
                Your browser doesn't support camera access. Try Chrome, Safari, or Edge on a device with a camera.
              </p>
            </>
          )}

          {modelState === 'error' && (
            <p className="max-w-xs text-sm text-white/80">
              Couldn't load the try-on engine. Check your connection and reload.
            </p>
          )}
        </div>
      )}

      {/* Bottom sheet */}
      {!isBooting && (
        <div className="absolute bottom-0 z-50 mx-auto w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl left-1/2 -translate-x-1/2">
          {productsError && <p className="mb-3 text-sm text-red-600">{productsError}</p>}

          {!activeProduct ? (
            <p className="py-4 text-center text-sm text-neutral-500">No try-on ready frames available yet.</p>
          ) : (
            <>
              {/* Row 1: active product info */}
              <div className="mb-4">
                <p className="text-xs font-medium uppercase tracking-wide text-neutral-400">
                  {activeProduct.category}
                </p>
                <h2 className="text-lg font-semibold text-neutral-900">{activeProduct.name}</h2>
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-lg font-bold" style={{ color: BRAND.deepBurgundy }}>
                    {currency.format(activeProduct.price)}
                  </span>
                  {activeProduct.compareAtPrice && (
                    <span className="text-sm text-neutral-400 line-through">
                      {currency.format(activeProduct.compareAtPrice)}
                    </span>
                  )}
                  {discountPct && (
                    <span className="text-sm font-medium" style={{ color: BRAND.gold }}>
                      {discountPct}% off
                    </span>
                  )}
                </div>
              </div>

              {/* Row 2: product carousel */}
              <div className="mb-5 flex w-full snap-x gap-3 overflow-x-auto pb-1">
                {products.map((product) => {
                  const isActive = product.id === activeProduct.id;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => handleSelectProduct(product)}
                      className={`h-16 w-16 flex-shrink-0 snap-start overflow-hidden rounded-xl border-2 bg-neutral-50 ${isActive ? 'border-[#5A0A2B]' : 'border-transparent'
                        }`}
                      aria-label={`Try on ${product.name}`}
                      aria-pressed={isActive}
                    >
                      <img
                        src={product.thumbnailUrl}
                        alt={product.name}
                        className="h-full w-full object-contain p-1"
                      />
                    </button>
                  );
                })}
              </div>

              {/* Row 3: actions */}
              <div className="flex gap-3">
                <Link
                  to={`/products/${activeProduct.id}`}
                  className="flex-1 rounded-full border border-neutral-300 py-3 text-center text-sm font-semibold text-neutral-800"
                >
                  View Product
                </Link>
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={addingToCart}
                  className="flex-1 rounded-full py-3 text-center text-sm font-semibold text-white disabled:opacity-60"
                  style={{ backgroundColor: BRAND.deepBurgundy }}
                >
                  {addingToCart ? 'Adding…' : 'Add to Cart'}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
