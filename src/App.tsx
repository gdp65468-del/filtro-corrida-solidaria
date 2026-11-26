import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Camera,
  Download,
  ImagePlus,
  RotateCw,
  Share2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {FrameConfig, PhotoTransform} from './types/frame';
import {
  computeInitialTransform,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_CUTOUT,
  DEFAULT_FRAME_URL,
  detectTransparentCutout,
  exportFramedImageBlob,
  loadImage,
} from './utils/canvasEngine';
import {FrameCanvasStage} from './components/FrameCanvasStage';
import {CameraCaptureModal} from './components/CameraCaptureModal';

const DEFAULT_FRAME_CONFIG: FrameConfig = {
  id: 'corrida-solidaria',
  name: '2ª Corrida Solidária — Mutirão de Natal',
  src: DEFAULT_FRAME_URL,
  width: 941,
  height: 1672,
  cutout: DEFAULT_CUTOUT,
  isDefault: true,
};

const INITIAL_TRANSFORM: PhotoTransform = {
  offsetX: 0,
  offsetY: 0,
  scale: 1,
  baseScale: 1,
  rotation: 0,
  flipX: false,
};

function sanitizeFileSlug(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'minha-foto-moldura'
  );
}

export default function App() {
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const photoObjectUrlRef = useRef<string | null>(null);

  const [frameConfig, setFrameConfig] = useState<FrameConfig>(DEFAULT_FRAME_CONFIG);
  const [frameImg, setFrameImg] = useState<HTMLImageElement | null>(null);
  const [frameLoading, setFrameLoading] = useState(true);
  const [frameError, setFrameError] = useState<string | null>(null);

  const [photoImg, setPhotoImg] = useState<HTMLImageElement | null>(null);
  const [transform, setTransform] = useState<PhotoTransform>(INITIAL_TRANSFORM);
  const [isExporting, setIsExporting] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3000);
  }, []);

  // Load default frame (or silent ?moldura= URL parameter if shared with a custom PNG)
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const paramFrame = params.get('moldura');
    const paramTitle = params.get('titulo');
    const hasCustomUrl = Boolean(paramFrame && /^https?:\/\//i.test(paramFrame));
    const src = hasCustomUrl ? paramFrame! : DEFAULT_FRAME_URL;
    const name = paramTitle?.trim() || DEFAULT_FRAME_CONFIG.name;

    setFrameLoading(true);
    setFrameError(null);

    loadImage(src, hasCustomUrl ? 'anonymous' : undefined)
      .then((img) => {
        if (cancelled) return;
        const cutout = hasCustomUrl
          ? detectTransparentCutout(img)
          : DEFAULT_CUTOUT;
        setFrameImg(img);
        setFrameConfig({
          id: hasCustomUrl ? 'custom' : 'corrida-solidaria',
          name,
          src,
          width: img.naturalWidth || 941,
          height: img.naturalHeight || 1672,
          cutout,
          isDefault: !hasCustomUrl,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setFrameError('Não foi possível carregar a moldura.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setFrameLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (photoObjectUrlRef.current) URL.revokeObjectURL(photoObjectUrlRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const applyPhotoSource = useCallback(
    async (src: string, revokeAfterUrl?: string) => {
      try {
        const img = await loadImage(src);
        if (
          photoObjectUrlRef.current &&
          photoObjectUrlRef.current !== revokeAfterUrl
        ) {
          URL.revokeObjectURL(photoObjectUrlRef.current);
        }
        photoObjectUrlRef.current = revokeAfterUrl ?? null;

        setPhotoImg(img);
        setTransform(
          computeInitialTransform(
            img.naturalWidth,
            img.naturalHeight,
            frameConfig.cutout,
          ),
        );
      } catch {
        showToast('Não foi possível abrir esta foto. Tente outra imagem.');
      }
    },
    [frameConfig.cutout, showToast],
  );

  const handlePickPhotoFile = useCallback(
    (file: File) => {
      const objectUrl = URL.createObjectURL(file);
      applyPhotoSource(objectUrl, objectUrl);
    },
    [applyPhotoSource],
  );

  const handlePhotoInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handlePickPhotoFile(file);
    }
    e.target.value = '';
  };

  const handleCaptureCameraDataUrl = (dataUrl: string) => {
    setCameraOpen(false);
    applyPhotoSource(dataUrl);
  };

  const handleResetTransform = useCallback(() => {
    if (!photoImg) return;
    setTransform(
      computeInitialTransform(
        photoImg.naturalWidth,
        photoImg.naturalHeight,
        frameConfig.cutout,
      ),
    );
  }, [photoImg, frameConfig.cutout]);

  const handleZoomStep = (delta: number) => {
    setTransform((prev) => ({
      ...prev,
      scale: Math.min(3.2, Math.max(0.5, Number((prev.scale + delta).toFixed(2)))),
    }));
  };

  const handleRotate90 = () => {
    setTransform((prev) => {
      const next = prev.rotation + 90;
      return {...prev, rotation: next > 180 ? next - 360 : next};
    });
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);
  };

  const handleDownload = async () => {
    if (!frameImg || !photoImg || isExporting) return;
    setIsExporting(true);
    try {
      const blob = await exportFramedImageBlob(
        frameImg,
        photoImg,
        frameConfig.cutout,
        transform,
        DEFAULT_ADJUSTMENTS,
        'png',
      );
      const filename = `${sanitizeFileSlug(frameConfig.name)}.png`;
      triggerBlobDownload(blob, filename);
      showToast('Foto pronta! Salva no seu aparelho.');
    } catch {
      showToast('Não foi possível salvar a foto. Tente novamente.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareImage = async () => {
    if (!frameImg || !photoImg || isExporting) return;
    setIsExporting(true);
    try {
      const blob = await exportFramedImageBlob(
        frameImg,
        photoImg,
        frameConfig.cutout,
        transform,
        DEFAULT_ADJUSTMENTS,
        'png',
      );
      const filename = `${sanitizeFileSlug(frameConfig.name)}.png`;
      const file = new File([blob], filename, {type: 'image/png'});

      if (navigator.canShare && navigator.canShare({files: [file]})) {
        await navigator.share({
          files: [file],
          title: frameConfig.name,
        });
      } else {
        triggerBlobDownload(blob, filename);
        showToast('Foto salva! Agora é só postar.');
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      showToast('Não foi possível compartilhar. Use "Salvar foto".');
    } finally {
      setIsExporting(false);
    }
  };

  const hasPhoto = Boolean(photoImg);

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-black text-white flex flex-col lg:flex-row lg:items-center lg:justify-center">
      {/* Native gallery/photo picker */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoInputChange}
        className="hidden"
      />

      {/* Fullscreen Image Stage */}
      <main className="relative flex-1 min-h-0 w-full lg:h-full lg:w-auto lg:flex-none lg:flex lg:items-center lg:justify-center lg:py-3">
        <FrameCanvasStage
          frameImg={frameImg}
          frameLoading={frameLoading}
          frameError={frameError}
          photoImg={photoImg}
          cutout={frameConfig.cutout}
          transform={transform}
          adjustments={DEFAULT_ADJUSTMENTS}
          onChangeTransform={setTransform}
          onResetTransform={handleResetTransform}
          onPickPhotoFile={handlePickPhotoFile}
          onTriggerFilePicker={() => photoInputRef.current?.click()}
        />
      </main>

      {/* Clean, ultra-simple Thumb-Zone Action Bar (Bottom on Mobile, Clean Side Dock on Desktop) */}
      <footer className="shrink-0 w-full bg-zinc-950/95 border-t border-white/10 px-4 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] lg:w-[340px] lg:border-t-0 lg:border-l lg:border-white/10 lg:h-full lg:flex lg:flex-col lg:justify-center lg:px-7 lg:py-8">
        <div className="mx-auto w-full max-w-md space-y-3">
          {!hasPhoto ? (
            /* Step 1: Just 1 tap to add photo */
            <>
              <div className="hidden lg:block mb-5">
                <h1 className="text-2xl font-bold tracking-tight text-white text-balance">
                  Coloque sua foto na moldura
                </h1>
                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                  Escolha uma foto da galeria ou tire na hora com a câmera.
                </p>
              </div>

              <div className="flex items-center gap-2.5 lg:flex-col">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="flex-1 lg:w-full h-14 px-5 rounded-2xl bg-red-600 hover:bg-red-500 active:scale-[0.98] text-white text-base font-bold inline-flex items-center justify-center gap-2.5 shadow-lg shadow-red-950/40 transition-transform whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                >
                  <ImagePlus className="h-5 w-5 shrink-0" />
                  <span>Escolher foto</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className="h-14 px-5 lg:w-full rounded-2xl bg-zinc-900 hover:bg-zinc-800 active:scale-[0.98] border border-zinc-800 text-white text-base font-semibold inline-flex items-center justify-center gap-2 transition-transform whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                >
                  <Camera className="h-5 w-5 shrink-0 text-red-400" />
                  <span>Câmera</span>
                </button>
              </div>
            </>
          ) : (
            /* Step 2: Simple age-friendly adjustments + 1-tap Save / Share */
            <>
              <div className="hidden lg:block mb-4">
                <h1 className="text-xl font-bold tracking-tight text-white">
                  Ajuste e salve sua foto
                </h1>
                <p className="mt-1.5 text-sm text-zinc-400">
                  Arraste a foto para posicionar ou use os botões abaixo.
                </p>
              </div>

              {/* Easy 1-tap labeled controls accessible for any age */}
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => handleZoomStep(-0.15)}
                  aria-label="Afastar foto"
                  className="min-h-[52px] py-1.5 px-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 active:scale-95 border border-zinc-800 text-zinc-100 flex flex-col items-center justify-center gap-1 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  <ZoomOut className="h-4 w-4" />
                  <span className="text-[11px] font-medium leading-none">Afastar</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleZoomStep(0.15)}
                  aria-label="Aproximar foto"
                  className="min-h-[52px] py-1.5 px-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 active:scale-95 border border-zinc-800 text-zinc-100 flex flex-col items-center justify-center gap-1 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  <ZoomIn className="h-4 w-4" />
                  <span className="text-[11px] font-medium leading-none">Aproximar</span>
                </button>

                <button
                  type="button"
                  onClick={handleRotate90}
                  aria-label="Girar foto"
                  className="min-h-[52px] py-1.5 px-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 active:scale-95 border border-zinc-800 text-zinc-100 flex flex-col items-center justify-center gap-1 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  <RotateCw className="h-4 w-4" />
                  <span className="text-[11px] font-medium leading-none">Girar</span>
                </button>

                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  aria-label="Trocar foto"
                  className="min-h-[52px] py-1.5 px-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 active:scale-95 border border-zinc-800 text-zinc-100 flex flex-col items-center justify-center gap-1 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  <ImagePlus className="h-4 w-4 text-red-400" />
                  <span className="text-[11px] font-medium leading-none">Trocar</span>
                </button>
              </div>

              {/* Primary Save & Share row */}
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-1">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleDownload}
                  className="h-14 px-4 rounded-2xl bg-white hover:bg-zinc-100 active:scale-[0.98] disabled:opacity-50 text-zinc-950 text-base font-bold inline-flex items-center justify-center gap-2 transition-transform whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                >
                  <Download className="h-5 w-5 shrink-0" />
                  <span>{isExporting ? 'Salvando...' : 'Salvar foto'}</span>
                </button>

                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleShareImage}
                  className="h-14 px-4 rounded-2xl bg-red-600 hover:bg-red-500 active:scale-[0.98] disabled:opacity-50 text-white text-base font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-red-950/40 transition-transform whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                >
                  <Share2 className="h-5 w-5 shrink-0" />
                  <span>Compartilhar</span>
                </button>
              </div>
            </>
          )}
        </div>
      </footer>

      {/* Fullscreen Live Camera Modal */}
      <CameraCaptureModal
        open={cameraOpen}
        frameSrc={frameConfig.src}
        frameAspectRatio={frameConfig.width / frameConfig.height}
        onClose={() => setCameraOpen(false)}
        onCaptureDataUrl={handleCaptureCameraDataUrl}
        onFallbackFilePick={() => photoInputRef.current?.click()}
      />

      {/* Friendly Floating Confirmation Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-5 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-zinc-900/95 border border-white/15 text-white text-sm font-semibold shadow-2xl max-w-[90vw] text-center"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
