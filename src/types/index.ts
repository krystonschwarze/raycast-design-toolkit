// ===== Icon Search Types =====

export interface FigmaConfig {
  apiKey: string;
  fileId: string;
  frameName: string;
}

export interface Icon {
  id: string;
  name: string;
  svg: string;
  width: number;
  height: number;
  description?: string;
}

export type LoadingState = "idle" | "loading" | "success" | "error";

export interface LoadingProgress {
  current: number;
  total: number;
  currentIcon?: string;
  step: "connecting" | "fetching" | "processing" | "complete";
}

export interface IconSearchPreferences {
  apiKey: string;
  fileId: string;
  frameName: string;
}

// ===== CSS Variables Types =====

export interface CSSVariable {
  name: string;
  value: string;
  category?: string;
}

export interface CSSCacheEntry {
  mtime: number;
  variables: CSSVariable[];
  isUrl: boolean;
}

export interface CSSVariablesPreferences {
  cssFilePath: string;
  cssFileUrl: string;
  showColorPreview: boolean;
  filterPrefix: string;
}
