import type { BroteaColorId } from '../constants/palette';

export type NotebookColor = BroteaColorId;

export type BoardTheme =
  | 'cozy-light'
  | 'cozy-dark'
  | 'classic-light'
  | 'graphite-dark';

export type BoardLayoutMode = 'free' | 'paged';

export type BrushKind = 'fine' | 'marker' | 'highlighter';

export type ShapeKind = 'line' | 'curve' | 'circle' | 'oval';

export type StickyTone = 'pergamino' | 'salvia' | 'miel' | 'terracota';

export interface Point {
  x: number;
  y: number;
}

export interface StrokeElement {
  id: string;
  type: 'stroke';
  brush: BrushKind;
  color: string;
  size: number;
  opacity: number;
  points: Point[];
}

export interface ShapeElement {
  id: string;
  type: 'shape';
  shapeKind: ShapeKind;
  color: string;
  strokeWidth: number;
  // Used by 'line' and 'curve'
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  // Curve midpoint handle (on-curve peak through which the quadratic curve passes)
  mx?: number;
  my?: number;
  // Used by 'circle' and 'oval'
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StickyElement {
  id: string;
  type: 'sticky';
  x: number;
  y: number;
  width: number;
  height: number;
  tone: StickyTone;
  text: string;
}

export interface LocalAssetMetadata {
  assetId: string;
  fileName: string;
  mimeType: string;
  size: number;
  pageCount?: number;
  driveFileId?: string | null;
}

export interface ImageElement {
  id: string;
  type: 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  aspectRatio: number;
  /** Legacy inline base64 data URL (omitted for new IndexedDB-backed assets) */
  dataUrl?: string;
  /** Local IndexedDB asset reference (never embeds binary in Supabase/localStorage) */
  assetId?: string;
  fileName?: string;
  mimeType?: string;
  size?: number;
  pageCount?: number;
  /** Prepared for future Google Drive synchronization */
  driveFileId?: string | null;
  /** Rotation in degrees (default 0) */
  rotation?: number;
  /** Locked background elements (e.g. attached PDF pages) cannot be dragged or erased */
  locked?: boolean;
  pdfPageIndex?: number;
}

export type BoardElement =
  | StrokeElement
  | ShapeElement
  | StickyElement
  | ImageElement;

export interface Notebook {
  id: string;
  title: string;
  color: NotebookColor;
  boardTheme: BoardTheme;
  layoutMode: BoardLayoutMode;
  pageCount: number;
  panX: number;
  panY: number;
  zoom: number;
  elements: BoardElement[];
  /** Lightweight metadata for an attached PDF stored in local IndexedDB */
  pdfAsset?: LocalAssetMetadata | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateNotebookInput {
  title: string;
  color: NotebookColor;
  initialLayoutMode?: BoardLayoutMode;
  initialPageCount?: number;
  initialElements?: BoardElement[];
  initialBoardTheme?: BoardTheme;
  initialPdfAsset?: LocalAssetMetadata | null;
}
