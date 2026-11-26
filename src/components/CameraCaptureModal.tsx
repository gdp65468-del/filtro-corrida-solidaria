import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Camera, RefreshCw, Upload, X} from 'lucide-react';

interface CameraCaptureModalProps {
  open: boolean;
  frameSrc: string;
  frameAspectRatio: number;
  onClose: () => void;
  onCaptureDataUrl: (dataUrl: string) => void;
  onFallbackFilePick: () => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  open,
  frameSrc,
  frameAspectRatio,
  onClose,
  onCaptureDataUrl,
  onFallbackFilePick,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [error, setError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsReady(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }

    let cancelled = false;
    setError(null);
    setIsReady(false);

    const startCamera = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError('Câmera indisponível neste navegador. Escolha uma foto da galeria.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode,
            width: {ideal: 1280},
            height: {ideal: 1920},
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setIsReady(true);
        }
      } catch {
        if (!cancelled) {
          setError(
            'Não conseguimos abrir a câmera. Você pode escolher uma foto da galeria.',
          );
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode, stopStream]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
    stopStream();
    onCaptureDataUrl(dataUrl);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tirar foto com a câmera"
      className="fixed inset-0 z-50 flex flex-col bg-black"
    >
      {/* Fullscreen viewfinder */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar câmera"
          className="absolute top-4 right-4 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-black/70 text-white border border-white/15 hover:bg-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
        >
          <X className="h-6 w-6" />
        </button>

        {error ? (
          <div className="flex flex-col items-center justify-center gap-5 p-8 text-center max-w-sm">
            <p className="text-base text-zinc-200 leading-relaxed">{error}</p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onFallbackFilePick();
              }}
              className="inline-flex items-center justify-center gap-2.5 h-14 px-6 rounded-2xl bg-red-600 hover:bg-red-500 text-white text-base font-bold transition-colors"
            >
              <Upload className="h-5 w-5" />
              <span>Escolher da galeria</span>
            </button>
          </div>
        ) : (
          <div
            className="relative h-full max-w-full overflow-hidden bg-black"
            style={{aspectRatio: String(frameAspectRatio)}}
          >
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-cover ${
                facingMode === 'user' ? 'scale-x-[-1]' : ''
              }`}
            />
            <img
              src={frameSrc}
              alt="Moldura ao vivo"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            />
            {!isReady && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/70">
                <div className="h-9 w-9 rounded-full border-2 border-zinc-700 border-t-red-500 animate-spin" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom thumb-zone camera shutter bar */}
      {!error && (
        <div className="shrink-0 bg-zinc-950/95 border-t border-white/10 px-4 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-md flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'))
              }
              aria-label="Virar câmera"
              className="flex h-14 px-4 items-center justify-center gap-2 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-white text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-5 w-5" />
              <span>Virar</span>
            </button>

            <button
              type="button"
              disabled={!isReady}
              onClick={handleCapture}
              className="flex-1 flex h-14 items-center justify-center gap-2.5 rounded-2xl bg-red-600 hover:bg-red-500 active:scale-[0.98] disabled:opacity-40 text-white text-base font-bold transition-transform whitespace-nowrap"
            >
              <Camera className="h-5 w-5" />
              <span>Tirar foto</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
