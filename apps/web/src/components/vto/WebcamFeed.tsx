import { useEffect } from 'react';

interface WebcamFeedProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onReady?: () => void;
}

export function WebcamFeed({ videoRef, onReady }: WebcamFeedProps) {
  useEffect(() => {
    let stream: MediaStream | null = null;

    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: 'user',
          },
          audio: false,
        });

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current?.play();
            onReady?.();
          };
        }
      } catch (err) {
        console.error('Failed to access webcam:', err);
      }
    }

    startCamera();

    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [videoRef, onReady]);

  return (
    <video
      ref={videoRef}
      playsInline
      muted
      className="absolute top-0 left-0 w-full h-full object-cover -scale-x-100"
    />
  );
}