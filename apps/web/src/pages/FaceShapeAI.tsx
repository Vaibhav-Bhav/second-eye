import { useState, useRef, useEffect, useCallback } from 'react';
import { Link } from 'react-router';
import { ScanFace, Upload, Camera, Sparkles, RefreshCcw, ShoppingBag, Star, AlertCircle, Glasses } from 'lucide-react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { analyzeFaceShape, FaceAnalysisResult, LandmarkPoint } from '../components/ai/faceShapeMath';
import { apiClient } from '../lib/api-client';
import type { UIProduct } from '../types/ui-product';

type AIState = 'idle' | 'ready' | 'loading' | 'analyzing' | 'result' | 'error';

function ProductCardSkeleton() {
  return (
    <div className="animate-pulse rounded-2xl border border-neutral-200 bg-white overflow-hidden">
      <div className="aspect-square bg-neutral-200" />
      <div className="p-3 space-y-2">
        <div className="h-3 bg-neutral-200 rounded w-3/4" />
        <div className="h-3 bg-neutral-200 rounded w-1/2" />
        <div className="h-4 bg-neutral-200 rounded w-1/3" />
      </div>
    </div>
  );
}

function ProductCard({ product }: { product: UIProduct }) {
  const [imageError, setImageError] = useState(false);

  return (
    <Link to={`/products/${product.id}`} className="group rounded-2xl border border-neutral-200 bg-white overflow-hidden hover:shadow-lg hover:border-primary/30 transition-all duration-200">
      <div className="relative aspect-square bg-neutral-50 overflow-hidden flex items-center justify-center p-2">
        {product.imageUrl && !imageError ? (
          <img
            src={product.imageUrl}
            alt={product.name || 'Spectacle Frame'}
            className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            onError={() => setImageError(true)}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-neutral-50 text-neutral-400 p-4 border border-dashed border-neutral-200 rounded-xl">
            <Glasses className="w-8 h-8 stroke-1 mb-1 text-neutral-300" />
            <span className="text-[11px] font-medium text-neutral-500 text-center line-clamp-1">{product.name || 'Spectacle Frame'}</span>
          </div>
        )}
      </div>
      <div className="p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-primary/60 truncate">{product.brand}</p>
        <p className="mt-0.5 text-sm font-bold text-neutral-800 line-clamp-2 leading-tight">{product.name}</p>
        <div className="mt-1.5 flex items-center gap-1">
          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
          <span className="text-xs font-medium text-neutral-600">{product.rating.toFixed(1)}</span>
          <span className="text-xs text-neutral-400">({product.reviewCount})</span>
        </div>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className="text-base font-bold text-[#3B0B24]">
            &#8377;{Number(product.price || 0).toLocaleString('en-IN')}
          </span>
          {Number(product.originalPrice || 0) > Number(product.price || 0) && (
            <>
              <span className="text-xs text-neutral-400 line-through">
                &#8377;{Number(product.originalPrice).toLocaleString('en-IN')}
              </span>
              <span className="text-[10px] font-bold uppercase px-1 py-0.5 rounded bg-emerald-50 text-emerald-700">
                {Math.round(((Number(product.originalPrice) - Number(product.price)) / Number(product.originalPrice)) * 100)}% OFF
              </span>
            </>
          )}
        </div>
      </div>
    </Link>
  );
}

export default function FaceShapeAI() {
  const [aiState, setAiState] = useState<AIState>('loading');
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [faceResult, setFaceResult] = useState<FaceAnalysisResult | null>(null);
  const [recommendedShapes, setRecommendedShapes] = useState<string[]>([]);
  const [recommendedProducts, setRecommendedProducts] = useState<UIProduct[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Results scroll ref
  const resultsRef = useRef<HTMLDivElement>(null);

  // Camera States
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // MediaPipe Lifecycle Refs
  const landmarkerRef = useRef<FaceLandmarker | null>(null);

  // Initialize MediaPipe
  useEffect(() => {
    const initModel = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm"
        );
        const landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            delegate: "GPU"
          },
          outputFacialTransformationMatrixes: true,
          runningMode: "IMAGE",
          numFaces: 1
        });
        landmarkerRef.current = landmarker;
        setAiState('ready');
      } catch (err) {
        console.error("MediaPipe Init Error:", err);
        setAiState('error');
      }
    };
    initModel();

    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      streamRef.current = stream;

      // 1. Tell React to update the UI and render the <video> tag
      setIsCameraOpen(true);

      // 2. Wait 50 milliseconds for the DOM to update, then attach the video feed
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);

    } catch (err) {
      console.error("Error accessing webcam", err);
      alert("Could not access camera. Please check your browser permissions.");
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  };

  const executeAnalysis = async (imgElement: HTMLImageElement | HTMLCanvasElement) => {
    if (landmarkerRef.current) {
      try {
        const result = landmarkerRef.current.detect(imgElement);
        if (result.faceLandmarks && result.faceLandmarks.length > 0) {
          const landmarks = result.faceLandmarks[0];

          const nose = landmarks[1];
          const leftCheek = landmarks[234];
          const rightCheek = landmarks[454];
          const dLeft = Math.hypot(nose.x - leftCheek.x, nose.y - leftCheek.y);
          const dRight = Math.hypot(nose.x - rightCheek.x, nose.y - rightCheek.y);
          const ratio = Math.max(dLeft, dRight) / Math.min(dLeft, dRight);

          if (ratio > 1.25) {
            setErrorMessage("Your head is turned. Please face the camera directly.");
            setAiState('error');
            return;
          }

          // HTMLImageElement uses naturalWidth/naturalHeight; HTMLCanvasElement uses width/height directly.
          const imgWidth = 'naturalWidth' in imgElement ? imgElement.naturalWidth : imgElement.width;
          const imgHeight = 'naturalHeight' in imgElement ? imgElement.naturalHeight : imgElement.height;
          const analysis = analyzeFaceShape(landmarks, result, imgWidth, imgHeight);

          setFaceResult(analysis);
          setRecommendedShapes(analysis.recommendation);
          setAiState('result');

          const detectedShape = analysis.shape;
          setIsLoadingProducts(true);
          setProductsError(null);
          try {
            const res = await apiClient.get<any>(`/products/recommendations?faceShape=${detectedShape}`);
            setRecommendedProducts(Array.isArray(res) ? res : (res?.data || []));
          } catch (fetchErr: any) {
            console.error('Failed to fetch recommendations:', fetchErr);
            setProductsError(fetchErr?.message || 'Failed to load recommendations');
            setRecommendedProducts([]);
          } finally {
            setIsLoadingProducts(false);
          }

          setTimeout(() => {
            resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 200);
        } else {
          setAiState('error');
        }
      } catch (e) {
        console.error("Detection failed", e);
        setAiState('error');
      }
    }
  };

  const capturePhoto = () => {
    if (videoRef.current) {
      const video = videoRef.current;

      // Ensure the video has actually loaded its dimensions
      if (video.videoWidth === 0 || video.videoHeight === 0) {
        console.error("Video dimensions not ready yet.");
        return;
      }

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        // Mirror the canvas so the photo looks like a natural mirror
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);

        stopCamera();
        setImageSrc(dataUrl);
        setAiState('analyzing');

        const imgObj = new Image();
        imgObj.src = dataUrl;
        imgObj.onload = () => {
          executeAnalysis(imgObj);
        };
      }
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onloadend = () => {
      setImageSrc(reader.result as string);
      setAiState('analyzing');

      const imgObj = new Image();
      imgObj.src = reader.result as string;
      imgObj.onload = () => {
        executeAnalysis(imgObj);
      };
    };
  };

  const resetAnalysis = () => {
    setImageSrc(null);
    setFaceResult(null);
    setRecommendedShapes([]);
    setRecommendedProducts([]);
    setProductsError(null);
    setErrorMessage(null);
    setAiState('ready');
  };

  return (
    <div className="bg-white min-h-screen">
      <div className="mx-auto max-w-[1440px] px-4 py-12 lg:px-8">

        {/* Header */}
        <div className="mb-10 text-center max-w-2xl mx-auto">
          <div className="inline-flex items-center justify-center p-3 bg-primary/10 rounded-full mb-4">
            <ScanFace className="h-8 w-8 text-primary" />
          </div>
          <h1 className="font-display text-4xl font-bold text-primary mb-4">Discover Your Face Shape</h1>
          <p className="text-[#262626] text-lg">
            Upload a photo to our AI engine. We'll analyze your facial structure and instantly recommend frames that suit you best.
          </p>
        </div>

        {/* Main Content Area */}
        <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-neutral-300/60 shadow-sm overflow-hidden mb-16">

          {/* LOADING INIT STATE */}
          {aiState === 'loading' && (
            <div className="p-16 text-center flex flex-col items-center justify-center min-h-[400px]">
              <div className="h-12 w-12 rounded-full border-4 border-neutral-100 border-t-[#5A0A2B] animate-spin mb-4"></div>
              <p className="text-[#262626]">Initializing AI Model...</p>
            </div>
          )}

          {/* IDLE / READY STATE */}
          {(aiState === 'idle' || aiState === 'ready') && (
            <div className="p-8 md:p-16 text-center">
              <div className="grid md:grid-cols-2 gap-8 items-center">
                <div className="space-y-4 text-left order-2 md:order-1">
                  <h3 className="font-display text-2xl font-bold text-[#171717]">How it works:</h3>
                  <ul className="space-y-4 text-[#262626]">
                    <li className="flex items-center gap-3"><div className="h-6 w-6 rounded-full bg-white border border-neutral-200 flex items-center justify-center text-xs font-bold text-[#171717]">1</div> Keep phone/webcam at eye level.</li>
                    <li className="flex items-center gap-3"><div className="h-6 w-6 rounded-full bg-white border border-neutral-200 flex items-center justify-center text-xs font-bold text-[#171717]">2</div> Face a light source directly to avoid heavy shadows.</li>
                    <li className="flex items-center gap-3"><div className="h-6 w-6 rounded-full bg-white border border-neutral-200 flex items-center justify-center text-xs font-bold text-[#171717]">3</div> Tie hair back and remove glasses.</li>
                    <li className="flex items-center gap-3"><div className="h-6 w-6 rounded-full bg-white border border-neutral-200 flex items-center justify-center text-xs font-bold text-[#171717]">4</div> Keep a neutral expression and fit face inside the oval.</li>
                  </ul>
                  <p className="text-xs text-neutral-500 italic mt-6 border-t border-neutral-300/40 pt-4">
                    * Your privacy is guaranteed. Images are processed locally on your device and are never saved to our servers.
                  </p>
                </div>

                <div className="order-1 md:order-2 border-2 border-dashed border-neutral-200 rounded-2xl p-8 bg-neutral-50 flex flex-col items-center justify-center min-h-[300px] overflow-hidden">
                  {isCameraOpen ? (
                    <div className="w-full flex flex-col items-center">

                      {/* Camera Container */}
                      <div className="relative w-full max-w-sm rounded-2xl bg-black aspect-[3/4] overflow-hidden mb-4 shadow-lg border border-neutral-200/50">
                        {/* Video Feed */}
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className="absolute inset-0 w-full h-full object-cover -scale-x-100"
                        ></video>

                        {/* Perfect SVG Cutout Overlay */}
                        <div className="absolute inset-0 z-10 pointer-events-none">
                          <svg className="absolute inset-0 w-full h-full" preserveAspectRatio="none">
                            <defs>
                              <mask id="face-hole">
                                <rect width="100%" height="100%" fill="white" />
                                {/* rx and ry control the oval width/height. cy=55% shifts it down slightly for headroom */}
                                <ellipse cx="50%" cy="55%" rx="38%" ry="35%" fill="black" />
                              </mask>
                            </defs>
                            {/* Dimmed background outside the oval */}
                            <rect width="100%" height="100%" fill="rgba(0,0,0,0.6)" mask="url(#face-hole)" />
                            {/* Dashed Border */}
                            <ellipse cx="50%" cy="55%" rx="38%" ry="35%" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="3" strokeDasharray="12 12" />
                          </svg>

                          {/* Instruction Text - Safely positioned above the oval */}
                          <div className="absolute top-[8%] left-0 w-full flex justify-center">
                            <span className="text-white text-xs font-bold uppercase tracking-widest bg-black/40 px-4 py-1.5 rounded-full backdrop-blur-md border border-white/20 shadow-sm">
                              Align Face Inside
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex gap-4 w-full max-w-sm">
                        <button onClick={capturePhoto} className="flex-1 rounded-xl border border-[#5A0A2B] bg-[#5A0A2B] py-3.5 text-sm font-bold text-white hover:bg-[#3D0324] flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md">
                          <Camera className="h-4 w-4" /> CAPTURE
                        </button>
                        <button onClick={stopCamera} className="flex-1 rounded-xl border border-neutral-200 bg-white py-3.5 text-sm font-bold text-[#171717] hover:bg-neutral-50 flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm">
                          CANCEL
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <Camera className="h-12 w-12 text-neutral-400 mb-4" />
                      <button onClick={startCamera} className="w-full rounded-md border border-[#5A0A2B] bg-[#5A0A2B] py-3 text-sm font-bold text-white hover:bg-[#3D0324] flex items-center justify-center gap-2 mb-3 cursor-pointer transition-colors">
                        <Camera className="h-4 w-4" /> TAKE PHOTO
                      </button>

                      <input type="file" onChange={handleFileUpload} accept="image/*" className="hidden" id="upload-file" />
                      <label htmlFor="upload-file" className="w-full cursor-pointer">
                        <div className="w-full rounded-md border border-[#5A0A2B] bg-white py-3 text-sm font-bold text-[#5A0A2B] hover:bg-neutral-50 flex items-center justify-center gap-2 cursor-pointer transition-colors">
                          <Upload className="h-4 w-4" /> UPLOAD IMAGE
                        </div>
                      </label>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ERROR STATE */}
          {aiState === 'error' && (
            <div className="p-16 text-center flex flex-col items-center justify-center min-h-[400px]">
              <div className="h-24 w-24 bg-red-100 rounded-full flex items-center justify-center mb-6">
                <AlertCircle className="h-12 w-12 text-red-500" />
              </div>
              <h2 className="mt-4 font-display text-2xl font-bold text-primary">Oops! Analysis Failed</h2>
              <p className="mt-2 text-neutral-600 mb-6">{errorMessage || "We couldn't detect a face properly or the model failed to load. Please try again with a clearer picture."}</p>
              <button onClick={resetAnalysis} className="rounded-md border border-neutral-300 bg-white py-3 px-6 text-sm font-bold text-primary hover:bg-neutral-50 flex items-center justify-center gap-2">
                <RefreshCcw className="h-4 w-4" /> TRY AGAIN
              </button>
            </div>
          )}

          {/* ANALYZING & RESULT STATE (Showing Image) */}
          {(aiState === 'analyzing' || aiState === 'result') && imageSrc && (
            <div className="grid md:grid-cols-2">
              {/* Left side: Uploaded Image with Canvas Overlay */}
              <div className="relative border-r border-neutral-300/60 bg-neutral-100 min-h-[400px] flex items-center justify-center overflow-hidden">
                <img src={imageSrc} className="absolute inset-0 object-contain w-full h-full pointer-events-none" alt="Uploaded face" />
                <canvas
                  width={640}
                  height={640}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                ></canvas>

                {aiState === 'analyzing' && (
                  <div className="absolute inset-0 bg-white/70 backdrop-blur-sm flex flex-col items-center justify-center z-10">
                    <div className="relative">
                      <div className="h-16 w-16 rounded-full border-4 border-neutral-100 border-t-[#5A0A2B] animate-spin"></div>
                      <Sparkles className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-6 w-6 text-[#5A0A2B] animate-pulse" />
                    </div>
                    <p className="mt-4 font-bold text-[#171717] animate-pulse">Analyzing...</p>
                  </div>
                )}
              </div>

              {/* Right side: Results */}
              <div className="p-8 flex flex-col justify-center items-center text-center">
                {aiState === 'result' && faceResult && (
                  <>
                    <div className="h-20 w-20 bg-success/10 rounded-full flex items-center justify-center mb-4">
                      <ScanFace className="h-10 w-10 text-success" />
                    </div>
                    <p className="text-neutral-600 uppercase tracking-widest text-xs font-bold mb-1">Analysis Complete</p>
                    <h2 className="font-display text-4xl font-bold text-primary mb-2">{faceResult.shape}</h2>
                    <p className="text-sm text-neutral-500 mb-6">Confidence: {faceResult.confidence}%</p>

                    <p className="text-neutral-600 mb-8 text-sm">
                      Based on your proportions, frames that contrast your natural shape will look best.
                    </p>

                    <button onClick={resetAnalysis} className="w-full rounded-md border border-neutral-300 bg-white py-3 px-4 text-sm font-bold text-primary hover:bg-neutral-50 flex items-center justify-center gap-2">
                      <RefreshCcw className="h-4 w-4" /> TEST ANOTHER PHOTO
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Recommended Products Section */}
        {aiState === 'result' && (recommendedShapes?.length ?? 0) > 0 && (
          <section ref={resultsRef} aria-label="Recommended frames">
            <div className="flex items-center justify-between mb-6">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Sparkles className="h-5 w-5 text-[#D4AF37]" />
                  <h2 className="font-display text-2xl font-bold text-primary">Curated Just for You</h2>
                </div>
                <p className="text-sm text-neutral-600">
                  Frames suited for your <span className="font-semibold text-primary">{faceResult?.shape}</span> face:{' '}
                  {recommendedShapes.slice(0, 3).map((s, i) => (
                    <span key={s}>{i > 0 && ', '}<span className="font-semibold text-primary">{s}</span></span>
                  ))}
                </p>
              </div>
              <Link to={`/products?frameShape=${recommendedShapes.join(',')}`}
                className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-primary/30 bg-white px-4 py-2 text-sm font-bold text-primary hover:bg-primary/5 transition-colors">
                <ShoppingBag className="h-4 w-4" /> View All
              </Link>
            </div>
            {productsError && (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50 py-16 text-center">
                <AlertCircle className="h-10 w-10 text-red-400 mb-3" />
                <p className="font-semibold text-red-700">Failed to load recommendations</p>
                <p className="text-sm text-red-500 mt-1">{productsError}</p>
              </div>
            )}
            {isLoadingProducts && (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => <ProductCardSkeleton key={i} />)}
              </div>
            )}
            {!isLoadingProducts && !productsError && recommendedProducts.length > 0 && (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {recommendedProducts.map((product) => <ProductCard key={product.id} product={product} />)}
              </div>
            )}
            {!isLoadingProducts && !productsError && recommendedProducts.length === 0 && (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-neutral-200 bg-white py-16 text-center">
                <ShoppingBag className="h-10 w-10 text-neutral-300 mb-3" />
                <p className="font-semibold text-primary">No matching frames found</p>
                <p className="text-sm text-neutral-600 mt-1 max-w-xs">
                  We couldn't find frames for {recommendedShapes.join(', ')} shapes in our catalog right now.
                </p>
                <Link to="/products" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary/90 transition-colors">
                  Browse All Frames
                </Link>
              </div>
            )}
            {!isLoadingProducts && recommendedProducts.length > 0 && (
              <div className="mt-8 flex justify-center sm:hidden">
                <Link to={`/products?frameShape=${recommendedShapes.join(',')}`}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-bold text-white hover:bg-primary/90 transition-colors">
                  <ShoppingBag className="h-4 w-4" /> View All Recommended Frames
                </Link>
              </div>
            )}
          </section>
        )}

      </div>
    </div>
  );
}