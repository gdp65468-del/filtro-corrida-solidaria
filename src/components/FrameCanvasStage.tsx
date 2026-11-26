import React, {useEffect, useRef, useState} from 'react';
import {ImagePlus, Upload} from 'lucide-react';
import type {
  CutoutBounds,
  PhotoAdjustments,
  PhotoTransform,
} from '../types/frame';
import {renderCompositeToCanvas} from '../utils/canvasEngine';

interface FrameCanvasStageProps {
  frameImg: HTMLImageElement | null;
  frameLoading: boolean;
  frameError: string | null;
  photoImg: HTMLImageElement | null;
  cutout: CutoutBounds;
  transform: PhotoTransform;
  adjustments: PhotoAdjustments;
  onChangeTransform: (updater: (prev: PhotoTransform) => PhotoTransform) => void;
  onResetTransform: () => void;
  onPickPhotoFile: (file: File) => void;
  onTriggerFilePicker: () => void;
}

interface PointerState {
  x: number;
  y: number;
}

export const FrameCanvasStage: React.FC<FrameCanvasStageProps> = ({
  frameImg,
  frameLoading,
  frameError,
  photoImg,
  cutout,
  transform,
  adjustments,
  onChangeTransform,
  onResetTransform,
  onPickPhotoFile,
  onTriggerFilePicker,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, PointerState>>(new Map());
  const pinchRef = useRef<{
    initialDist: number;
    initialScale: number;
    lastMidX: number;
    lastMidY: number;
  } | null>(null);
  const lastDragRef = useRef<{x: number; y: number} | null>(null);

  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [isDragOverFile, setIsDragOverFile] = useState(false);

  const frameW = frameImg?.naturalWidth || 941;
  const frameH = frameImg?.naturalHeight || 1672;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !frameImg) return;

    const previewMax = 1280;
    const ratio = Math.min(previewMax / frameW, previewMax / frameH, 1);
    const targetWidth = Math.max(1, Math.round(frameW * ratio));
    const targetHeight = Math.max(1, Math.round(frameH * ratio));

    renderCompositeToCanvas(
      canvas,
      frameImg,
      photoImg,
      cutout,
      transform,
      adjustments,
      {
        targetWidth,
        targetHeight,
        fillBackground: false,
      },
    );
  }, [frameImg, frameW, frameH, photoImg, cutout, transform, adjustments]);

  const getPixelScaleRatio = () => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 1;
    return frameW / rect.width;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!photoImg) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});

    if (pointersRef.current.size === 1) {
      lastDragRef.current = {x: e.clientX, y: e.clientY};
      pinchRef.current = null;
      setIsDraggingPhoto(true);
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from<PointerState>(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = {
        initialDist: Math.max(dist, 1),
        initialScale: transform.scale,
        lastMidX: (pts[0].x + pts[1].x) / 2,
        lastMidY: (pts[0].y + pts[1].y) / 2,
      };
      lastDragRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!photoImg || !pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});

    const ratio = getPixelScaleRatio();

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from<PointerState>(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;

      const dx = (midX - pinchRef.current.lastMidX) * ratio;
      const dy = (midY - pinchRef.current.lastMidY) * ratio;
      pinchRef.current.lastMidX = midX;
      pinchRef.current.lastMidY = midY;

      const nextScale = Math.min(
        3.2,
        Math.max(0.5, pinchRef.current.initialScale * (dist / pinchRef.current.initialDist)),
      );

      onChangeTransform((prev) => ({
        ...prev,
        scale: nextScale,
        offsetX: prev.offsetX + dx,
        offsetY: prev.offsetY + dy,
      }));
      return;
    }

    if (pointersRef.current.size === 1 && lastDragRef.current) {
      const dx = (e.clientX - lastDragRef.current.x) * ratio;
      const dy = (e.clientY - lastDragRef.current.y) * ratio;
      lastDragRef.current = {x: e.clientX, y: e.clientY};

      onChangeTransform((prev) => ({
        ...prev,
        offsetX: prev.offsetX + dx,
        offsetY: prev.offsetY + dy,
      }));
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      lastDragRef.current = null;
      pinchRef.current = null;
      setIsDraggingPhoto(false);
    } else if (pointersRef.current.size === 1) {
      const remaining = Array.from<PointerState>(pointersRef.current.values())[0];
      lastDragRef.current = {x: remaining.x, y: remaining.y};
      pinchRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!photoImg) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.07 : 0.93;
    onChangeTransform((prev) => ({
      ...prev,
      scale: Math.min(3.2, Math.max(0.5, prev.scale * factor)),
    }));
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragOverFile) setIsDragOverFile(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!stageRef.current?.contains(e.relatedTarget as Node)) {
      setIsDragOverFile(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOverFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onPickPhotoFile(file);
    }
  };

  return (
    <div
      ref={stageRef}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black"
    >
      {/* Full-height / full-width frame preserving exact aspect ratio */}
      <div
        className="relative h-full max-h-full max-w-full overflow-hidden bg-[#121215]"
        style={{aspectRatio: `${frameW} / ${frameH}`}}
      >
        {frameLoading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black text-zinc-300">
            <div className="h-9 w-9 rounded-full border-2 border-zinc-700 border-t-red-500 animate-spin" />
            <span className="text-sm font-medium">Carregando moldura...</span>
          </div>
        )}

        {frameError && !frameLoading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black p-6 text-center">
            <p className="text-base font-semibold text-red-400">{frameError}</p>
          </div>
        )}

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onWheel={handleWheel}
          onDoubleClick={() => {
            if (photoImg) onResetTransform();
          }}
          onClick={() => {
            if (!photoImg) onTriggerFilePicker();
          }}
          className={`block h-full w-full touch-none select-none ${
            photoImg
              ? isDraggingPhoto
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : 'cursor-pointer'
          }`}
          aria-label="Sua foto com a moldura"
        />

        {/* Friendly, unmistakable center tap prompt before choosing a photo */}
        {!photoImg && !frameLoading && !frameError && (
          <button
            type="button"
            onClick={onTriggerFilePicker}
            className="absolute left-1/2 top-[48%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center gap-3 rounded-2xl px-6 py-5 bg-zinc-950/85 hover:bg-zinc-900/95 active:scale-[0.98] border border-white/15 text-white shadow-2xl transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-red-600 text-white shadow-lg">
              <ImagePlus className="h-7 w-7" strokeWidth={2} />
            </span>
            <span className="text-base font-bold tracking-tight whitespace-nowrap">
              Toque para colocar sua foto
            </span>
          </button>
        )}

        {isDragOverFile && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 border-2 border-dashed border-red-400">
            <Upload className="h-10 w-10 text-red-400" />
            <span className="text-base font-semibold text-white">
              Solte sua foto aqui
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
