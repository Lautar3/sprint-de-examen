import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ImageElement, LocalAssetMetadata } from '../types/notes';
import { saveAsset } from './localAssets';
import { A4_PAGE_HEIGHT, A4_PAGE_WIDTH, getPageBounds } from './whiteboardMath';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

export const MAX_PDF_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_PDF_IMPORT_PAGES = 30;
export const MAX_PDF_CANVAS_HEIGHT = 2400;
const MAX_PDF_IMAGE_PIXELS = 4096 * 4096;
const PDF_MAGIC_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // "%PDF-"

export function hasPdfMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < PDF_MAGIC_BYTES.length) return false;
  for (let i = 0; i < PDF_MAGIC_BYTES.length; i++) {
    if (bytes[i] !== PDF_MAGIC_BYTES[i]) return false;
  }
  return true;
}

export interface PdfImportResult {
  elements: ImageElement[];
  pageCount: number;
  totalPagesInPdf: number;
  truncated: boolean;
  suggestedTitle: string;
  pdfAsset: LocalAssetMetadata;
}

export interface RenderedPdfPagesResult {
  urls: Record<number, string>;
  totalPagesInPdf: number;
  revoke: () => void;
}

function generatePdfPageId(pageIndex: number): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `pdf_page_${pageIndex}_${crypto.randomUUID()}`;
  }
  return `pdf_page_${pageIndex}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function extractSuggestedTitleFromPdf(filename: string): string {
  return filename
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatFileSizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function validatePdfFile(file: File): string | null {
  const isPdfMime = file.type === 'application/pdf';
  const isPdfExt = /\.pdf$/i.test(file.name);
  if (!isPdfMime && !isPdfExt) {
    return 'Seleccioná un archivo en formato PDF (.pdf).';
  }
  if (file.size === 0) {
    return 'El archivo PDF está vacío.';
  }
  if (file.size > MAX_PDF_SIZE_BYTES) {
    return 'El archivo PDF supera el máximo permitido de 50 MB.';
  }
  return null;
}

export async function validatePdfFileWithMagicBytes(file: File): Promise<Uint8Array> {
  const validationError = validatePdfFile(file);
  if (validationError) {
    throw new Error(validationError);
  }
  const arrayBuffer = await file.arrayBuffer();
  const pdfBytes = new Uint8Array(arrayBuffer);
  if (!hasPdfMagicBytes(pdfBytes)) {
    throw new Error('El archivo seleccionado no es un PDF válido.');
  }
  return pdfBytes;
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.85): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('No se pudo convertir la página del PDF a imagen.'));
        }
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Validates a PDF file, stores the binary Blob locally in IndexedDB (never base64 in Supabase),
 * and produces lightweight locked ImageElement placeholders fitted onto A4 whiteboard sheets.
 */
export async function preparePdfAssetForNotebook(
  file: File,
  userId?: string | null,
  options?: {
    existingAssetId?: string;
    driveFileId?: string | null;
    onProgress?: (currentPage: number, totalPages: number) => void;
  }
): Promise<PdfImportResult> {
  const pdfBytes = await validatePdfFileWithMagicBytes(file);

  // Copy bytes because PDF.js transfers the TypedArray buffer to its worker
  // Note: pdfjs-dist v6 permanently removed eval() support (no isEvalSupported option).
  const loadingTask = pdfjsLib.getDocument({
    data: pdfBytes.slice(),
    enableXfa: false,
    maxImageSize: MAX_PDF_IMAGE_PIXELS,
  });
  const pdfDoc = await loadingTask.promise;

  try {
    const totalPagesInPdf = pdfDoc.numPages;
    const pagesToRender = Math.min(totalPagesInPdf, MAX_PDF_IMPORT_PAGES);

    const saved = await saveAsset({
      id: options?.existingAssetId,
      userId,
      name: file.name,
      mimeType: 'application/pdf',
      size: file.size,
      blob: file,
      driveFileId: options?.driveFileId ?? null,
    });

    const pdfAsset: LocalAssetMetadata = {
      assetId: saved.id,
      fileName: saved.name,
      mimeType: 'application/pdf',
      size: saved.size,
      pageCount: Math.max(1, pagesToRender),
      driveFileId: saved.driveFileId ?? null,
    };

    const elements: ImageElement[] = [];

    for (let pageNum = 1; pageNum <= pagesToRender; pageNum++) {
      options?.onProgress?.(pageNum, pagesToRender);

      const page = await pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      page.cleanup();

      const pageIndex = pageNum - 1;
      const pageBounds = getPageBounds(pageIndex);
      const baseWidth = Math.max(1, baseViewport.width);
      const baseHeight = Math.max(1, baseViewport.height);
      const aspectRatio = baseWidth / baseHeight;
      const fitScale = Math.min(
        A4_PAGE_WIDTH / baseWidth,
        A4_PAGE_HEIGHT / baseHeight
      );
      const displayW = Math.round(baseWidth * fitScale);
      const displayH = Math.round(baseHeight * fitScale);
      const offsetX = Math.round((A4_PAGE_WIDTH - displayW) / 2);
      const offsetY = Math.round((A4_PAGE_HEIGHT - displayH) / 2);

      elements.push({
        id: generatePdfPageId(pageIndex),
        type: 'image',
        x: pageBounds.x + offsetX,
        y: pageBounds.y + offsetY,
        width: displayW,
        height: displayH,
        aspectRatio,
        assetId: saved.id,
        fileName: saved.name,
        mimeType: 'application/pdf',
        size: saved.size,
        pageCount: pdfAsset.pageCount,
        driveFileId: saved.driveFileId ?? null,
        locked: true,
        pdfPageIndex: pageIndex,
      });
    }

    return {
      elements,
      pageCount: Math.max(1, pagesToRender),
      totalPagesInPdf,
      truncated: totalPagesInPdf > MAX_PDF_IMPORT_PAGES,
      suggestedTitle: extractSuggestedTitleFromPdf(file.name),
      pdfAsset,
    };
  } finally {
    await pdfDoc.cleanup();
    await loadingTask.destroy();
  }
}

/**
 * Renders requested 0-based page indices from a local PDF Blob into in-memory Object URLs
 * for crisp whiteboard display or PDF export. Caller must invoke `revoke()` when done.
 */
export async function renderPdfBlobToPageUrls(
  blob: Blob,
  pageIndices: number[],
  onProgress?: (current: number, total: number) => void
): Promise<RenderedPdfPagesResult> {
  const arrayBuffer = await blob.arrayBuffer();
  const pdfBytes = new Uint8Array(arrayBuffer);
  if (!hasPdfMagicBytes(pdfBytes)) {
    throw new Error('El archivo PDF almacenado no es válido.');
  }

  const loadingTask = pdfjsLib.getDocument({
    data: pdfBytes,
    enableXfa: false,
    maxImageSize: MAX_PDF_IMAGE_PIXELS,
  });
  const pdfDoc = await loadingTask.promise;

  const createdUrls: string[] = [];
  const urls: Record<number, string> = {};

  const revoke = () => {
    for (const url of createdUrls) {
      URL.revokeObjectURL(url);
    }
    createdUrls.length = 0;
  };

  try {
    const totalPagesInPdf = pdfDoc.numPages;
    const uniqueIndices = Array.from(
      new Set(
        pageIndices
          .map((idx) => Math.floor(idx))
          .filter((idx) => idx >= 0 && idx < Math.min(totalPagesInPdf, MAX_PDF_IMPORT_PAGES))
      )
    ).sort((a, b) => a - b);

    for (let i = 0; i < uniqueIndices.length; i++) {
      const pageIndex = uniqueIndices[i];
      onProgress?.(i + 1, uniqueIndices.length);

      const page = await pdfDoc.getPage(pageIndex + 1);
      const baseViewport = page.getViewport({ scale: 1 });

      const targetPixelWidth = 1100;
      const baseWidth = Math.max(1, baseViewport.width);
      const baseHeight = Math.max(1, baseViewport.height);
      const widthScale = Math.min(2, Math.max(1, targetPixelWidth / baseWidth));
      const maxHeightScale = MAX_PDF_CANVAS_HEIGHT / baseHeight;
      const renderScale = Math.min(widthScale, maxHeightScale);
      const viewport = page.getViewport({ scale: renderScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(
        1,
        Math.min(MAX_PDF_CANVAS_HEIGHT, Math.round(viewport.height))
      );

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('No se pudo inicializar el lienzo para renderizar el PDF.');
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: ctx,
        viewport,
        canvas,
      }).promise;

      const jpegBlob = await canvasToJpegBlob(canvas, 0.85);
      page.cleanup();

      const objectUrl = URL.createObjectURL(jpegBlob);
      createdUrls.push(objectUrl);
      urls[pageIndex] = objectUrl;
    }

    return {
      urls,
      totalPagesInPdf,
      revoke,
    };
  } catch (err) {
    revoke();
    throw err;
  } finally {
    await pdfDoc.cleanup();
    await loadingTask.destroy();
  }
}
