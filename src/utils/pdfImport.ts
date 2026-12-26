import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ImageElement } from '../types/notes';
import { A4_PAGE_HEIGHT, A4_PAGE_WIDTH, getPageBounds } from './whiteboardMath';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

export const MAX_PDF_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_PDF_IMPORT_PAGES = 30;
export const MAX_PDF_CANVAS_HEIGHT = 2400;
const MAX_PDF_IMAGE_PIXELS = 4096 * 4096;
const PDF_MAGIC_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // "%PDF-"

function hasPdfMagicBytes(bytes: Uint8Array): boolean {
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
    return 'El archivo PDF supera el máximo permitido de 20 MB.';
  }
  return null;
}

/**
 * Renders PDF pages locally in the browser using PDF.js and converts them into
 * locked background ImageElements fitted onto Brotea's A4 paged whiteboard sheets.
 */
export async function renderPdfFileToBoardElements(
  file: File,
  onProgress?: (currentPage: number, totalPages: number) => void
): Promise<PdfImportResult> {
  const validationError = validatePdfFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const arrayBuffer = await file.arrayBuffer();
  const pdfBytes = new Uint8Array(arrayBuffer);
  if (!hasPdfMagicBytes(pdfBytes)) {
    throw new Error('El archivo seleccionado no es un PDF válido.');
  }

  // Note: pdfjs-dist v6 permanently removed eval() support (no isEvalSupported option).
  const loadingTask = pdfjsLib.getDocument({
    data: pdfBytes,
    enableXfa: false,
    maxImageSize: MAX_PDF_IMAGE_PIXELS,
  });
  const pdfDoc = await loadingTask.promise;

  try {
    const totalPagesInPdf = pdfDoc.numPages;
    const pagesToRender = Math.min(totalPagesInPdf, MAX_PDF_IMPORT_PAGES);
    const elements: ImageElement[] = [];

    for (let pageNum = 1; pageNum <= pagesToRender; pageNum++) {
      onProgress?.(pageNum, pagesToRender);

      const page = await pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });

      // Render crisp but compact (~1100px wide) and cap height to avoid extreme-aspect canvas spikes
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

      // Crisp paper white background behind transparent PDFs
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: ctx,
        viewport,
        canvas,
      }).promise;

      const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      page.cleanup();

      // Fit page proportionally inside the A4 sheet (794 x 1123)
      const pageIndex = pageNum - 1;
      const pageBounds = getPageBounds(pageIndex);
      const aspectRatio = baseViewport.width / Math.max(1, baseViewport.height);
      const fitScale = Math.min(
        A4_PAGE_WIDTH / Math.max(1, baseViewport.width),
        A4_PAGE_HEIGHT / Math.max(1, baseViewport.height)
      );
      const displayW = Math.round(baseViewport.width * fitScale);
      const displayH = Math.round(baseViewport.height * fitScale);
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
        dataUrl,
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
    };
  } finally {
    await pdfDoc.cleanup();
    await loadingTask.destroy();
  }
}
