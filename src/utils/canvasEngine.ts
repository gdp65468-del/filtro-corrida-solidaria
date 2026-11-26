import type {
  CutoutBounds,
  ExportFormat,
  FilterPreset,
  FilterPresetId,
  PhotoAdjustments,
  PhotoTransform,
} from '../types/frame';

export const DEFAULT_FRAME_URL =
  './assets/aistudio/Moldura_Retiro_Espiritual_2027__2__04d34d36.png';

export const DEFAULT_CUTOUT: CutoutBounds = {
  x: 0,
  y: 0,
  width: 941,
  height: 1672,
  centerX: 470.5,
  centerY: 836,
  hasTransparency: true,
};

export const SECONDARY_FRAME_URL = './moldura.png';

export const SECONDARY_FRAME_CUTOUT: CutoutBounds = {
  x: 158,
  y: 335,
  width: 724,
  height: 600,
  centerX: 520,
  centerY: 635,
  hasTransparency: true,
};

export const FILTER_PRESETS: FilterPreset[] = [
  {
    id: 'original',
    label: 'Original',
    cssFilter: '',
    previewGradient: 'linear-gradient(135deg, #27272a 0%, #52525b 100%)',
  },
  {
    id: 'amanhecer',
    label: 'Amanhecer',
    cssFilter: 'sepia(0.18) saturate(1.18) contrast(1.06)',
    previewGradient: 'linear-gradient(135deg, #92400e 0%, #f59e0b 100%)',
  },
  {
    id: 'vibrante',
    label: 'Vibrante',
    cssFilter: 'saturate(1.32) contrast(1.08)',
    previewGradient: 'linear-gradient(135deg, #b45309 0%, #ef4444 100%)',
  },
  {
    id: 'filme',
    label: 'Filme',
    cssFilter: 'contrast(1.12) saturate(0.86) sepia(0.14)',
    previewGradient: 'linear-gradient(135deg, #1c1917 0%, #78716c 100%)',
  },
  {
    id: 'pb',
    label: 'P&B',
    cssFilter: 'grayscale(1) contrast(1.14)',
    previewGradient: 'linear-gradient(135deg, #18181b 0%, #d4d4d8 100%)',
  },
];

export const DEFAULT_ADJUSTMENTS: PhotoAdjustments = {
  preset: 'original',
  brightness: 100,
  contrast: 100,
  saturation: 100,
};

export function loadImage(src: string, crossOrigin?: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível carregar a imagem.'));
    img.src = src;
  });
}

/**
 * Inspects the frame's alpha channel to locate the transparent photo cutout area.
 * Ignores a narrow outer margin so rounded-corner frames still locate their central window.
 */
export function detectTransparentCutout(img: HTMLImageElement): CutoutBounds {
  const natW = img.naturalWidth || 1024;
  const natH = img.naturalHeight || 1536;

  try {
    const maxSample = 256;
    const ratio = Math.min(maxSample / natW, maxSample / natH, 1);
    const sw = Math.max(1, Math.round(natW * ratio));
    const sh = Math.max(1, Math.round(natH * ratio));

    const offscreen = document.createElement('canvas');
    offscreen.width = sw;
    offscreen.height = sh;
    const ctx = offscreen.getContext('2d', {willReadFrequently: true});
    if (!ctx) {
      throw new Error('Contexto 2D indisponível');
    }

    ctx.drawImage(img, 0, 0, sw, sh);
    const {data} = ctx.getImageData(0, 0, sw, sh);

    const marginX = Math.max(2, Math.floor(sw * 0.04));
    const marginY = Math.max(2, Math.floor(sh * 0.04));

    let minX = sw;
    let minY = sh;
    let maxX = 0;
    let maxY = 0;
    let count = 0;

    for (let y = marginY; y < sh - marginY; y++) {
      for (let x = marginX; x < sw - marginX; x++) {
        const alpha = data[(y * sw + x) * 4 + 3];
        if (alpha < 128) {
          count++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (count < 24 || maxX <= minX || maxY <= minY) {
      return {
        x: 0,
        y: 0,
        width: natW,
        height: natH,
        centerX: natW / 2,
        centerY: natH / 2,
        hasTransparency: false,
      };
    }

    const x = Math.round((minX / sw) * natW);
    const y = Math.round((minY / sh) * natH);
    const width = Math.round(((maxX - minX) / sw) * natW);
    const height = Math.round(((maxY - minY) / sh) * natH);

    return {
      x,
      y,
      width,
      height,
      centerX: x + width / 2,
      centerY: y + height / 2,
      hasTransparency: true,
    };
  } catch {
    return {
      x: 0,
      y: 0,
      width: natW,
      height: natH,
      centerX: natW / 2,
      centerY: natH / 2,
      hasTransparency: false,
    };
  }
}

/**
 * Computes an initial transform that fills the cutout cleanly with a small bleed margin.
 */
export function computeInitialTransform(
  photoW: number,
  photoH: number,
  cutout: CutoutBounds,
): PhotoTransform {
  const safeW = Math.max(1, photoW);
  const safeH = Math.max(1, photoH);
  const bleed = 1.06;
  const baseScale = Math.max(
    (cutout.width * bleed) / safeW,
    (cutout.height * bleed) / safeH,
  );

  return {
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    baseScale,
    rotation: 0,
    flipX: false,
  };
}

export function buildCanvasFilterString(adjustments: PhotoAdjustments): string {
  const preset = FILTER_PRESETS.find((p) => p.id === adjustments.preset);
  const parts: string[] = [];

  if (preset && preset.cssFilter) {
    parts.push(preset.cssFilter);
  }
  if (adjustments.brightness !== 100) {
    parts.push(`brightness(${adjustments.brightness}%)`);
  }
  if (adjustments.contrast !== 100) {
    parts.push(`contrast(${adjustments.contrast}%)`);
  }
  if (adjustments.saturation !== 100) {
    parts.push(`saturate(${adjustments.saturation}%)`);
  }

  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function renderCompositeToCanvas(
  canvas: HTMLCanvasElement,
  frameImg: HTMLImageElement,
  photoImg: HTMLImageElement | null,
  cutout: CutoutBounds,
  transform: PhotoTransform,
  adjustments: PhotoAdjustments,
  options: {
    targetWidth: number;
    targetHeight: number;
    fillBackground?: boolean;
  },
): void {
  const {targetWidth, targetHeight, fillBackground = false} = options;
  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const frameW = frameImg.naturalWidth || 1024;
  const frameH = frameImg.naturalHeight || 1536;
  const scaleFactorX = targetWidth / frameW;
  const scaleFactorY = targetHeight / frameH;

  ctx.clearRect(0, 0, targetWidth, targetHeight);

  if (fillBackground) {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
  }

  if (photoImg) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const cx = (cutout.centerX + transform.offsetX) * scaleFactorX;
    const cy = (cutout.centerY + transform.offsetY) * scaleFactorY;

    ctx.translate(cx, cy);
    ctx.rotate((transform.rotation * Math.PI) / 180);

    const drawScale = transform.baseScale * transform.scale;
    ctx.scale(
      (transform.flipX ? -1 : 1) * drawScale * scaleFactorX,
      drawScale * scaleFactorY,
    );

    const filterStr = buildCanvasFilterString(adjustments);
    if ('filter' in ctx) {
      ctx.filter = filterStr;
    }

    const pw = photoImg.naturalWidth;
    const ph = photoImg.naturalHeight;
    ctx.drawImage(photoImg, -pw / 2, -ph / 2, pw, ph);
    ctx.restore();
  }

  // Draw the official frame PNG crisp on top
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(frameImg, 0, 0, targetWidth, targetHeight);
  ctx.restore();
}

export async function exportFramedImageBlob(
  frameImg: HTMLImageElement,
  photoImg: HTMLImageElement,
  cutout: CutoutBounds,
  transform: PhotoTransform,
  adjustments: PhotoAdjustments,
  format: ExportFormat,
): Promise<Blob> {
  const outCanvas = document.createElement('canvas');
  const nativeW = frameImg.naturalWidth || 1024;
  const nativeH = frameImg.naturalHeight || 1536;

  renderCompositeToCanvas(
    outCanvas,
    frameImg,
    photoImg,
    cutout,
    transform,
    adjustments,
    {
      targetWidth: nativeW,
      targetHeight: nativeH,
      fillBackground: format === 'jpeg',
    },
  );

  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const quality = format === 'jpeg' ? 0.94 : undefined;

  return new Promise((resolve, reject) => {
    try {
      outCanvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Falha ao gerar o arquivo da imagem.'));
          }
        },
        mime,
        quality,
      );
    } catch {
      reject(
        new Error(
          'Esta moldura externa bloqueia exportação por CORS. Baixe o PNG e envie pelo botão "Carregar moldura".',
        ),
      );
    }
  });
}
