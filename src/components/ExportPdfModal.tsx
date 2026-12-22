import { useEffect, useState } from 'react';
import { FileDown, X } from 'lucide-react';
import type { BoardElement, BoardLayoutMode, BoardTheme } from '../types/notes';
import {
  exportNotebookToPdf,
  isLightBoardTheme,
  type PdfBackgroundChoice,
} from '../utils/pdfExport';

interface ExportPdfModalProps {
  title: string;
  elements: BoardElement[];
  currentBoardTheme: BoardTheme;
  layoutMode: BoardLayoutMode;
  pageCount: number;
  onClose: () => void;
}

const CURRENT_THEME_SWATCH: Record<BoardTheme, { bg: string; dots: string; name: string }> = {
  'cozy-light': { bg: '#FBF8F1', dots: '#D4C9B8', name: 'Cozy Claro' },
  'cozy-dark': { bg: '#26211D', dots: '#4A423B', name: 'Cozy Oscuro' },
  'classic-light': { bg: '#FFFFFF', dots: '#D8DCE2', name: 'Clásico Claro' },
  'graphite-dark': { bg: '#222428', dots: '#434852', name: 'Grafito Oscuro' },
};

export function ExportPdfModal({
  title,
  elements,
  currentBoardTheme,
  layoutMode,
  pageCount,
  onClose,
}: ExportPdfModalProps) {
  const [backgroundChoice, setBackgroundChoice] =
    useState<PdfBackgroundChoice>('current');
  const [includeDotGrid, setIncludeDotGrid] = useState<boolean>(true);
  const [autoAdjustLightStrokes, setAutoAdjustLightStrokes] = useState<boolean>(
    false
  );
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const currentIsDark = !isLightBoardTheme(currentBoardTheme);
  const effectiveTheme: BoardTheme =
    backgroundChoice === 'current' ? currentBoardTheme : backgroundChoice;
  const targetIsLight = isLightBoardTheme(effectiveTheme);

  // Automatically enable smart contrast adjustment when exporting a dark board onto a light PDF background
  useEffect(() => {
    if (currentIsDark && targetIsLight) {
      setAutoAdjustLightStrokes(true);
    } else if (!targetIsLight) {
      setAutoAdjustLightStrokes(false);
    }
  }, [currentIsDark, targetIsLight]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isExporting, onClose]);

  const currentMeta = CURRENT_THEME_SWATCH[currentBoardTheme];

  const bgOptions: {
    id: PdfBackgroundChoice;
    label: string;
    hint?: string;
    bg: string;
    dots: string;
  }[] = [
    {
      id: 'current',
      label: 'Igual a la pizarra actual',
      hint: currentMeta.name,
      bg: currentMeta.bg,
      dots: currentMeta.dots,
    },
    {
      id: 'classic-light',
      label: 'Blanco clásico',
      hint: 'Ideal para imprimir',
      bg: '#FFFFFF',
      dots: '#D8DCE2',
    },
    {
      id: 'cozy-light',
      label: 'Cozy Claro',
      hint: '#FBF8F1',
      bg: '#FBF8F1',
      dots: '#D4C9B8',
    },
    {
      id: 'cozy-dark',
      label: 'Cozy Oscuro',
      hint: '#26211D',
      bg: '#26211D',
      dots: '#4A423B',
    },
    {
      id: 'graphite-dark',
      label: 'Grafito Oscuro',
      hint: '#222428',
      bg: '#222428',
      dots: '#434852',
    },
  ];

  const handleExport = async () => {
    setError(null);
    setIsExporting(true);
    try {
      await exportNotebookToPdf({
        title,
        elements,
        currentBoardTheme,
        layoutMode,
        pageCount,
        backgroundChoice,
        includeDotGrid,
        autoAdjustLightStrokes,
      });
      onClose();
    } catch {
      setError('No se pudo generar el PDF. Intentá nuevamente.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-pdf-title"
      onClick={() => {
        if (!isExporting) onClose();
      }}
    >
      <div
        className="modal-card"
        style={{ maxWidth: 480 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="export-pdf-title" className="modal-title">
              Exportar a PDF
            </h2>
            <p className="modal-subtitle">
              {layoutMode === 'paged'
                ? `Se generará un documento A4 de ${pageCount} ${
                    pageCount === 1 ? 'página' : 'páginas'
                  } en alta nitidez.`
                : 'Se ajustará automáticamente al contenido de tu lienzo en alta nitidez.'}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon-sm"
            disabled={isExporting}
            onClick={onClose}
            aria-label="Cerrar"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="form-stack">
          {/* 1. PDF Background Picker */}
          <div className="form-field">
            <span className="form-label">Fondo del PDF</span>
            <div className="pdf-bg-list">
              {bgOptions.map((opt) => {
                const isSelected = backgroundChoice === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`pdf-bg-option ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => setBackgroundChoice(opt.id)}
                    aria-pressed={isSelected}
                  >
                    <span
                      className="wb-theme-swatch-lg"
                      style={{
                        backgroundColor: opt.bg,
                        backgroundImage: includeDotGrid
                          ? `radial-gradient(circle, ${opt.dots} 1.4px, transparent 1.4px)`
                          : 'none',
                        backgroundSize: '8px 8px',
                      }}
                      aria-hidden="true"
                    />
                    <span className="pdf-bg-option-text">
                      <span className="pdf-bg-option-title">{opt.label}</span>
                      {opt.hint && (
                        <span className="pdf-bg-option-hint">{opt.hint}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Include Dot Grid Toggle */}
          <div className="pdf-toggle-row">
            <div>
              <div className="form-label">Incluir grilla de puntos</div>
              <div className="form-helper">
                Muestra los puntos suaves de guía en el fondo del PDF.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={includeDotGrid}
              className={`cozy-switch ${includeDotGrid ? 'is-on' : ''}`}
              onClick={() => setIncludeDotGrid((prev) => !prev)}
            >
              <span className="cozy-switch-thumb" />
            </button>
          </div>

          {/* 3. Auto-adjust light strokes on light background */}
          {targetIsLight && (
            <label className="pdf-checkbox-row">
              <input
                type="checkbox"
                checked={autoAdjustLightStrokes}
                onChange={(e) => setAutoAdjustLightStrokes(e.target.checked)}
              />
              <div>
                <div className="form-label">
                  Auto-ajustar trazos claros en fondo claro
                </div>
                <div className="form-helper">
                  Convierte trazos blancos o crema a un tono oscuro legible al exportar.
                </div>
              </div>
            </label>
          )}

          {error && <p className="form-error">{error}</p>}
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isExporting}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={isExporting}
            onClick={() => void handleExport()}
          >
            <FileDown size={16} strokeWidth={1.75} />
            <span>{isExporting ? 'Generando PDF...' : 'Descargar PDF'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
