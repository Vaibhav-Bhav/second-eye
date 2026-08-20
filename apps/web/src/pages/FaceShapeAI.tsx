import { useState } from 'react';
import { Link } from 'react-router';
import { ScanFace, Upload, Camera, Sparkles, RefreshCcw } from 'lucide-react';

type AIState = 'idle' | 'analyzing' | 'result';

export default function FaceShapeAI() {
  const [aiState, setAiState] = useState<AIState>('idle');
  const [detectedShape, setDetectedShape] = useState<string | null>(null);

  // Mock function to simulate the MediaPipe Face Mesh processing time
  const handleUploadClick = () => {
    setAiState('analyzing');
    // TODO: Integrate actual MediaPipe client-side tensor logic here
    setTimeout(() => {
      // Simulate random result
      const shapes = ['Oval', 'Round', 'Square', 'Heart'];
      setDetectedShape(shapes[Math.floor(Math.random() * shapes.length)]);
      setAiState('result');
    }, 2500);
  };

  return (
    <div className="bg-surface min-h-screen">
      <div className="mx-auto max-w-[1440px] px-4 py-12 lg:px-8">
        
        {/* Header */}
        <div className="mb-10 text-center max-w-2xl mx-auto">
          <div className="inline-flex items-center justify-center p-3 bg-primary/10 rounded-full mb-4">
            <ScanFace className="h-8 w-8 text-primary" />
          </div>
          <h1 className="font-display text-4xl font-bold text-primary mb-4">Discover Your Face Shape</h1>
          <p className="text-neutral-600 text-lg">
            Upload a photo to our AI engine. We'll analyze your facial structure and instantly recommend frames that suit you best.
          </p>
        </div>

        {/* Main Content Area */}
        <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-neutral-300/60 shadow-sm overflow-hidden">
          
          {/* IDLE STATE */}
          {aiState === 'idle' && (
            <div className="p-8 md:p-16 text-center">
              <div className="grid md:grid-cols-2 gap-8 items-center">
                <div className="space-y-4 text-left order-2 md:order-1">
                  <h3 className="font-display text-2xl font-bold text-primary">How it works:</h3>
                  <ul className="space-y-4 text-neutral-600">
                    <li className="flex items-center gap-3"><div className="h-6 w-6 rounded-full bg-surface flex items-center justify-center text-xs font-bold text-primary">1</div> Look straight at the camera.</li>
                    <li className="flex items-center gap-3"><div className="h-6 w-6 rounded-full bg-surface flex items-center justify-center text-xs font-bold text-primary">2</div> Ensure your face is well-lit.</li>
                    <li className="flex items-center gap-3"><div className="h-6 w-6 rounded-full bg-surface flex items-center justify-center text-xs font-bold text-primary">3</div> Remove glasses or hair blocking your face.</li>
                  </ul>
                  <p className="text-xs text-neutral-500 italic mt-6 border-t border-neutral-300/40 pt-4">
                    * Your privacy is guaranteed. Images are processed locally on your device and are never saved to our servers.
                  </p>
                </div>
                
                <div className="order-1 md:order-2 border-2 border-dashed border-neutral-300 rounded-2xl p-8 bg-surface flex flex-col items-center justify-center min-h-[300px]">
                  <Camera className="h-12 w-12 text-neutral-400 mb-4" />
                  <button onClick={handleUploadClick} className="btn-primary w-full flex items-center justify-center gap-2 mb-3">
                    <Camera className="h-4 w-4" /> TAKE PHOTO
                  </button>
                  <button onClick={handleUploadClick} className="w-full rounded-md border border-neutral-300 bg-white py-2.5 text-sm font-bold text-primary hover:bg-neutral-50 flex items-center justify-center gap-2">
                    <Upload className="h-4 w-4" /> UPLOAD IMAGE
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ANALYZING STATE */}
          {aiState === 'analyzing' && (
            <div className="p-16 text-center flex flex-col items-center justify-center min-h-[400px]">
              <div className="relative">
                <div className="h-24 w-24 rounded-full border-4 border-surface border-t-primary animate-spin"></div>
                <Sparkles className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-8 w-8 text-secondary-dark animate-pulse" />
              </div>
              <h2 className="mt-8 font-display text-2xl font-bold text-primary animate-pulse">Analyzing Facial Landmarks...</h2>
              <p className="mt-2 text-neutral-600">Mapping 468 points on your face.</p>
            </div>
          )}

          {/* RESULT STATE */}
          {aiState === 'result' && (
            <div className="p-8 md:p-12 text-center flex flex-col items-center">
              <div className="h-24 w-24 bg-success/10 rounded-full flex items-center justify-center mb-6">
                <ScanFace className="h-12 w-12 text-success" />
              </div>
              <p className="text-neutral-600 uppercase tracking-widest text-sm font-bold mb-2">Analysis Complete</p>
              <h2 className="font-display text-5xl font-bold text-primary mb-6">You have an <span className="text-secondary-dark border-b-4 border-secondary-dark pb-1">{detectedShape}</span> face.</h2>
              
              <p className="max-w-lg mx-auto text-neutral-600 mb-10">
                Based on your proportions, frames that contrast your natural shape will look best. We've curated a specific collection just for you.
              </p>

              <div className="flex flex-col sm:flex-row gap-4 w-full justify-center max-w-md">
                <Link to={`/products?shape=${detectedShape}`} className="btn-primary flex-1 py-4">
                  VIEW RECOMMENDED FRAMES
                </Link>
                <button onClick={() => setAiState('idle')} className="rounded-md border border-neutral-300 bg-white py-4 px-6 text-sm font-bold text-primary hover:bg-neutral-50 flex items-center justify-center gap-2">
                  <RefreshCcw className="h-4 w-4" /> RETRY
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}