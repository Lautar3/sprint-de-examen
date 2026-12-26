import { jsPDF } from 'jspdf';
import type {
  BoardElement,
  BoardLayoutMode,
  BoardTheme,
  ImageElement,
  StickyElement,
  StickyTone,
  StrokeElement,
} from '../types/notes';
import { getAsset } from './localAssets';
import { renderPdfBlobToPageUrls } from './pdfImport';
import {
  A4_PAGE_HEIGHT,
  A4_PAGE_WIDTH,
  getGroupBounds,
  getPageBounds,
  getQuadraticControlPoint,
} from './whiteboardMath';

export type PdfBackgroundChoice = 'current' | BoardTheme;

export interface PdfExportOptions {
  title: string;
  elements: BoardElement[];
  currentBoardTheme: BoardTheme;
  layoutMode: BoardLayoutMode;
  pageCount: number;
  backgroundChoice: PdfBackgroundChoice;
  includeDotGrid: boolean;
  autoAdjustLightStrokes: boolean;
}

interface ThemeVisual {
  bg: string;
  dots: string;
  isLight: boolean;
}

const THEME_VISUALS: Record<BoardTheme, ThemeVisual> = {
  'cozy-light': { bg: '#FBF8F1', dots: '#D4C9B8', isLight: true },
  'cozy-dark': { bg: '#26211D', dots: '#4A423B', isLight: false },
  'classic-light': { bg: '#FFFFFF', dots: '#D8DCE2', isLight: true },
  'graphite-dark': { bg: '#222428', dots: '#434852', isLight: false },
};

const STICKY_STYLE_MAP: Record<StickyTone, { bg: string; text: string }> = {
  pergamino: { bg: '#F6EFE0', text: '#3A2E25' },
  salvia: { bg: '#DFEAD7', text: '#2C4024' },
  miel: { bg: '#F5E5C2', text: '#423018' },
  terracota: { bg: '#F2DCD4', text: '#4A2820' },
};

export function isLightBoardTheme(theme: BoardTheme): boolean {
  return THEME_VISUALS[theme].isLight;
}

export function sanitizePdfFilename(title: string): string {
  const normalized = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${normalized || 'Cuaderno-Brotea'}.pdf`;
}

function getHexLuminance(color: string): number {
  const hex = color.trim().replace('#', '');
  if (hex.length !== 6) return 0;
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function resolveStrokeColor(
  color: string,
  targetIsLight: boolean,
  autoAdjustLightStrokes: boolean
): string {
  if (autoAdjustLightStrokes && targetIsLight && getHexLuminance(color) >= 0.78) {
    return '#2A231E';
  }
  return color;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (para.trim() === '') {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          lines.push(currentLine);
          currentLine = '';
        }
        // Handle single very long word gracefully
        if (ctx.measureText(word).width <= maxWidth) {
          currentLine = word;
        } else {
          let chunk = '';
          for (const char of word) {
            if (ctx.measureText(chunk + char).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = char;
            } else {
              chunk += char;
            }
          }
          currentLine = chunk;
        }
      }
    }
    if (currentLine) lines.push(currentLine);
  }

  return lines;
}

function loadImageElement(src?: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawStrokeOnCanvas(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeElement,
  resolvedColor: string
) {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.strokeStyle = resolvedColor;
  ctx.lineWidth = stroke.size;
  ctx.globalAlpha = stroke.opacity;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();

  if (pts.length === 1) {
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[0].x + 0.1, pts[0].y + 0.1);
  } else if (pts.length === 2) {
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
  } else {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const curr = pts[i];
      const next = pts[i + 1];
      ctx.quadraticCurveTo(
        curr.x,
        curr.y,
        (curr.x + next.x) / 2,
        (curr.y + next.y) / 2
      );
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  ctx.stroke();
  ctx.restore();
}

function drawStickyOnCanvas(
  ctx: CanvasRenderingContext2D,
  sticky: StickyElement
) {
  const style = STICKY_STYLE_MAP[sticky.tone] ?? STICKY_STYLE_MAP.pergamino;
  ctx.save();
  ctx.shadowColor = 'rgba(58, 46, 37, 0.14)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  drawRoundedRectPath(ctx, sticky.x, sticky.y, sticky.width, sticky.height, 14);
  ctx.fillStyle = style.bg;
  ctx.fill();
  ctx.restore();

  if (!sticky.text) return;

  ctx.save();
  drawRoundedRectPath(ctx, sticky.x, sticky.y, sticky.width, sticky.height, 14);
  ctx.clip();

  const padX = 15;
  const padY = 14;
  const lineHeight = 20;
  ctx.font = '600 14px Nunito, system-ui, sans-serif';
  ctx.fillStyle = style.text;
  ctx.textBaseline = 'top';

  const lines = wrapTextLines(ctx, sticky.text, Math.max(40, sticky.width - padX * 2));
  lines.forEach((line, idx) => {
    const y = sticky.y + padY + idx * lineHeight;
    if (y < sticky.y + sticky.height - 8) {
      ctx.fillText(line, sticky.x + padX, y);
    }
  });
  ctx.restore();
}

function renderRegionToDataUrl(params: {
  regionX: number;
  regionY: number;
  regionW: number;
  regionH: number;
  elements: BoardElement[];
  loadedImages: Map<string, HTMLImageElement>;
  visual: ThemeVisual;
  includeDotGrid: boolean;
  autoAdjustLightStrokes: boolean;
  scale?: number;
}): string {
  const scale = params.scale ?? 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(params.regionW * scale));
  canvas.height = Math.max(1, Math.round(params.regionH * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas for PDF export');
  }

  ctx.scale(scale, scale);

  // 1. Background fill
  ctx.fillStyle = params.visual.bg;
  ctx.fillRect(0, 0, params.regionW, params.regionH);

  // 2. Optional dotted grid (aligned to 24px world coordinates)
  if (params.includeDotGrid) {
    const spacing = 24;
    const startX =
      ((Math.ceil(params.regionX / spacing) * spacing) - params.regionX);
    const startY =
      ((Math.ceil(params.regionY / spacing) * spacing) - params.regionY);
    ctx.fillStyle = params.visual.dots;
    for (let x = startX; x <= params.regionW; x += spacing) {
      for (let y = startY; y <= params.regionH; y += spacing) {
        ctx.beginPath();
        ctx.arc(x, y, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Translate into world coordinate space for the cropped region
  ctx.save();
  ctx.translate(-params.regionX, -params.regionY);

  // 3a. Locked PDF background pages first (crisp full-page fit, no corner clipping)
  for (const el of params.elements) {
    if (el.type === 'image' && el.locked) {
      const img = params.loadedImages.get(el.id);
      if (img) {
        ctx.drawImage(img, el.x, el.y, el.width, el.height);
      }
    }
  }

  // 3b. User Images & Sticky Notes (HTML layer order above PDF pages)
  for (const el of params.elements) {
    if (el.type === 'image' && !el.locked) {
      const img = params.loadedImages.get(el.id);
      if (img) {
        ctx.save();
        const rot = el.rotation ?? 0;
        if (rot) {
          const cx = el.x + el.width / 2;
          const cy = el.y + el.height / 2;
          ctx.translate(cx, cy);
          ctx.rotate((rot * Math.PI) / 180);
          drawRoundedRectPath(ctx, -el.width / 2, -el.height / 2, el.width, el.height, 10);
          ctx.clip();
          ctx.drawImage(img, -el.width / 2, -el.height / 2, el.width, el.height);
        } else {
          drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, 10);
          ctx.clip();
          ctx.drawImage(img, el.x, el.y, el.width, el.height);
        }
        ctx.restore();
      }
    } else if (el.type === 'sticky') {
      drawStickyOnCanvas(ctx, el);
    }
  }

  // 4. Vector Strokes & Shapes (SVG layer order)
  for (const el of params.elements) {
    if (el.type === 'stroke') {
      const col = resolveStrokeColor(
        el.color,
        params.visual.isLight,
        params.autoAdjustLightStrokes
      );
      drawStrokeOnCanvas(ctx, el, col);
    } else if (el.type === 'shape') {
      const col = resolveStrokeColor(
        el.color,
        params.visual.isLight,
        params.autoAdjustLightStrokes
      );
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = el.strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (el.shapeKind === 'line') {
        ctx.beginPath();
        ctx.moveTo(el.x1, el.y1);
        ctx.lineTo(el.x2, el.y2);
        ctx.stroke();
      } else if (el.shapeKind === 'curve') {
        const ctrl = getQuadraticControlPoint(el);
        ctx.beginPath();
        ctx.moveTo(el.x1, el.y1);
        ctx.quadraticCurveTo(ctrl.x, ctrl.y, el.x2, el.y2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(
          el.x + el.width / 2,
          el.y + el.height / 2,
          Math.max(1, el.width / 2),
          Math.max(1, el.height / 2),
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  ctx.restore();

  return canvas.toDataURL('image/png');
}

export async function exportNotebookToPdf(
  options: PdfExportOptions
): Promise<void> {
  const effectiveTheme: BoardTheme =
    options.backgroundChoice === 'current'
      ? options.currentBoardTheme
      : options.backgroundChoice;
  const visual = THEME_VISUALS[effectiveTheme];

  // Preload all images in parallel (supports legacy dataUrl + IndexedDB local assets)
  const imageElements = options.elements.filter(
    (el): el is ImageElement => el.type === 'image'
  );
  const cleanupFns: (() => void)[] = [];
  const resolvedSrcByElementId = new Map<string, string>();

  try {
    const pdfElementsByAssetId = new Map<string, ImageElement[]>();
    for (const imgEl of imageElements) {
      if (
        !imgEl.dataUrl &&
        imgEl.assetId &&
        imgEl.locked &&
        typeof imgEl.pdfPageIndex === 'number'
      ) {
        const list = pdfElementsByAssetId.get(imgEl.assetId) ?? [];
        list.push(imgEl);
        pdfElementsByAssetId.set(imgEl.assetId, list);
      }
    }

    for (const [assetId, pdfEls] of pdfElementsByAssetId.entries()) {
      const record = await getAsset(assetId);
      if (!record) continue;
      const pageIndices = pdfEls.map((el) => el.pdfPageIndex ?? 0);
      const rendered = await renderPdfBlobToPageUrls(record.blob, pageIndices);
      cleanupFns.push(rendered.revoke);
      for (const el of pdfEls) {
        const url = rendered.urls[el.pdfPageIndex ?? 0];
        if (url) {
          resolvedSrcByElementId.set(el.id, url);
        }
      }
    }

    for (const imgEl of imageElements) {
      if (imgEl.dataUrl) {
        resolvedSrcByElementId.set(imgEl.id, imgEl.dataUrl);
      } else if (imgEl.assetId && !imgEl.locked) {
        const record = await getAsset(imgEl.assetId);
        if (record) {
          const objectUrl = URL.createObjectURL(record.blob);
          cleanupFns.push(() => URL.revokeObjectURL(objectUrl));
          resolvedSrcByElementId.set(imgEl.id, objectUrl);
        }
      }
    }

    const loadedEntries = await Promise.all(
      imageElements.map(async (imgEl) => [
        imgEl.id,
        await loadImageElement(resolvedSrcByElementId.get(imgEl.id)),
      ] as const)
    );
    const loadedImages = new Map<string, HTMLImageElement>();
    for (const [id, img] of loadedEntries) {
      if (img) loadedImages.set(id, img);
    }

    const filename = sanitizePdfFilename(options.title);

    // Mode 1: Paged A4 — exactly 1 A4 page in PDF per sheet in notebook
    if (options.layoutMode === 'paged') {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pages = Math.max(1, options.pageCount);
      for (let i = 0; i < pages; i++) {
        if (i > 0) pdf.addPage('a4', 'portrait');
        const bounds = getPageBounds(i);
        const dataUrl = renderRegionToDataUrl({
          regionX: bounds.x,
          regionY: bounds.y,
          regionW: bounds.width,
          regionH: bounds.height,
          elements: options.elements,
          loadedImages,
          visual,
          includeDotGrid: options.includeDotGrid,
          autoAdjustLightStrokes: options.autoAdjustLightStrokes,
          scale: 2,
        });
        pdf.addImage(dataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
      }

      pdf.save(filename);
      return;
    }

    // Mode 2: Free Canvas — fit bounding box with 40px margin (or slice into A4 pages if tall)
    const contentBounds = getGroupBounds(options.elements);
    if (!contentBounds) {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });
      const dataUrl = renderRegionToDataUrl({
        regionX: 0,
        regionY: 0,
        regionW: A4_PAGE_WIDTH,
        regionH: A4_PAGE_HEIGHT,
        elements: [],
        loadedImages,
        visual,
        includeDotGrid: options.includeDotGrid,
        autoAdjustLightStrokes: options.autoAdjustLightStrokes,
        scale: 2,
      });
      pdf.addImage(dataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
      pdf.save(filename);
      return;
    }

    const margin = 40;
    const regionX = contentBounds.x - margin;
    const regionY = contentBounds.y - margin;
    const regionW = Math.max(320, contentBounds.width + margin * 2);
    const regionH = Math.max(240, contentBounds.height + margin * 2);

    // If very tall, split cleanly into A4 portrait pages scaled to content width
    if (regionH > regionW * 1.65) {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });
      const a4Ratio = 297 / 210;
      const sliceH = regionW * a4Ratio;
      const numPages = Math.max(1, Math.ceil(regionH / sliceH));

      for (let i = 0; i < numPages; i++) {
        if (i > 0) pdf.addPage('a4', 'portrait');
        const dataUrl = renderRegionToDataUrl({
          regionX,
          regionY: regionY + i * sliceH,
          regionW,
          regionH: sliceH,
          elements: options.elements,
          loadedImages,
          visual,
          includeDotGrid: options.includeDotGrid,
          autoAdjustLightStrokes: options.autoAdjustLightStrokes,
          scale: 2,
        });
        pdf.addImage(dataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
      }

      pdf.save(filename);
      return;
    }

    // Fit single PDF page cleanly to the content's proportions
    const isLandscape = regionW > regionH;
    const pdfW = isLandscape ? 297 : 210;
    const pdfH = Math.max(90, Number(((pdfW * regionH) / regionW).toFixed(1)));

    const pdf = new jsPDF({
      orientation: isLandscape ? 'landscape' : 'portrait',
      unit: 'mm',
      format: [pdfW, pdfH],
    });

    const dataUrl = renderRegionToDataUrl({
      regionX,
      regionY,
      regionW,
      regionH,
      elements: options.elements,
      loadedImages,
      visual,
      includeDotGrid: options.includeDotGrid,
      autoAdjustLightStrokes: options.autoAdjustLightStrokes,
      scale: 2,
    });

    pdf.addImage(dataUrl, 'PNG', 0, 0, pdfW, pdfH, undefined, 'FAST');
    pdf.save(filename);
  } finally {
    for (const cleanup of cleanupFns) {
      cleanup();
    }
  }
}
