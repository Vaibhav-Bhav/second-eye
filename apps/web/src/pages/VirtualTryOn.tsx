import { useRef, useState } from 'react';
import { WebcamFeed } from '../components/vto/WebcamFeed';
import { VtoCanvas } from '../components/vto/VtoCanvas';
import { useFaceTracking } from '../hooks/useFaceTracking';

export default function VirtualTryOn() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const { isReady, trackingDataRef } = useFaceTracking(videoRef);

  // Fallback to local test model during setup
  const [selectedModel] = useState<string>('/models/test-glasses.glb');

  return (
    <div className="relative w-screen h-screen bg-black overflow-hidden flex items-center justify-center">
      <WebcamFeed videoRef={videoRef} onReady={() => setCameraActive(true)} />

      {cameraActive && isReady && (
        <VtoCanvas modelUrl={selectedModel} trackingRef={trackingDataRef} />
      )}

      {(!cameraActive || !isReady) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 text-white z-10">
          <div className="w-10 h-10 border-4 border-white/20 border-t-white rounded-full animate-spin mb-4" />
          <p className="text-sm font-medium tracking-wide">
            {!cameraActive ? 'Starting camera stream...' : 'Initializing vision models...'}
          </p>
        </div>
      )}
    </div>
  );
}