export interface CutoutBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  hasTransparency: boolean;
}

export interface FrameConfig {
  id: string;
  name: string;
  src: string;
  width: number;
  height: number;
  cutout: CutoutBounds;
  isDefault: boolean;
}

export interface PhotoTransform {
  offsetX: number;
  offsetY: number;
  scale: number;
  baseScale: number;
  rotation: number;
  flipX: boolean;
}

export type FilterPresetId = 'original' | 'amanhecer' | 'vibrante' | 'filme' | 'pb';

export interface FilterPreset {
  id: FilterPresetId;
  label: string;
  cssFilter: string;
  previewGradient: string;
}

export interface PhotoAdjustments {
  preset: FilterPresetId;
  brightness: number; // 70 - 130 (default 100)
  contrast: number; // 70 - 130 (default 100)
  saturation: number; // 50 - 150 (default 100)
}

export type ExportFormat = 'png' | 'jpeg';

export type ControlTab = 'position' | 'filters' | 'frame';
