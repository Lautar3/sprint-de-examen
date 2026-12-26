import {
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { FileText, FileUp, Loader2, X } from 'lucide-react';
import { resolveBroteaColorId } from '../constants/palette';
import type {
  CreateNotebookInput,
  Notebook,
  NotebookColor,
} from '../types/notes';
import { deleteAsset } from '../utils/localAssets';
import {
  extractSuggestedTitleFromPdf,
  formatFileSizeLabel,
  MAX_PDF_IMPORT_PAGES,
  preparePdfAssetForNotebook,
  validatePdfFile,
} from '../utils/pdfImport';
import { ColorPicker } from './ColorPicker';
import { ModalPortal } from './ModalPortal';

interface NotebookModalProps {
  mode: 'create' | 'rename' | 'color';
  userId?: string | null;
  initialNotebook?: Notebook;
  onClose: () => void;
  onSubmit: (data: CreateNotebookInput) => Promise<void> | void;
}

export function NotebookModal({
  mode,
  userId,
  initialNotebook,
  onClose,
  onSubmit,
}: NotebookModalProps) {
  const [title, setTitle] = useState(initialNotebook?.title ?? '');
  const [color, setColor] = useState<NotebookColor>(
    resolveBroteaColorId(initialNotebook?.color)
  );
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [isDraggingPdf, setIsDraggingPdf] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const handleSelectPdfFile = (file: File | undefined) => {
    if (!file) return;
    const validationErr = validatePdfFile(file);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError(null);
    setPdfFile(file);
    if (!title.trim()) {
      const suggested = extractSuggestedTitleFromPdf(file.name);
      if (suggested) setTitle(suggested);
    }
  };

  const handlePdfInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleSelectPdfFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handlePdfDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingPdf(false);
    const file = e.dataTransfer.files?.[0];
    handleSelectPdfFile(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (mode !== 'color' && !cleanTitle) {
      setError('Ingresá un título para el cuaderno.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    let savedPdfAssetId: string | null = null;
    try {
      let payload: CreateNotebookInput = {
        title: cleanTitle || initialNotebook?.title || 'Cuaderno',
        color,
      };

      if (mode === 'create' && pdfFile) {
        const imported = await preparePdfAssetForNotebook(pdfFile, userId, {
          onProgress: (current, total) => setPdfProgress({ current, total }),
        });
        savedPdfAssetId = imported.pdfAsset.assetId;
        payload = {
          ...payload,
          initialLayoutMode: 'paged',
          initialPageCount: imported.pageCount,
          initialElements: imported.elements,
          initialBoardTheme: 'classic-light',
          initialPdfAsset: imported.pdfAsset,
        };
      }

      await onSubmit(payload);
      savedPdfAssetId = null;
      onClose();
    } catch (err) {
      if (savedPdfAssetId) {
        void deleteAsset(savedPdfAssetId);
      }
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo guardar el cuaderno.';
      setError(msg);
    } finally {
      setPdfProgress(null);
      setIsSubmitting(false);
    }
  };

  const modalHeading =
    mode === 'create'
      ? 'Nuevo cuaderno'
      : mode === 'rename'
      ? 'Renombrar cuaderno'
      : 'Cambiar color';

  return (
    <ModalPortal
      ariaLabelledBy="notebook-modal-title"
      onClose={isSubmitting ? undefined : onClose}
      closeOnBackdrop={!isSubmitting}
      closeOnEscape={!isSubmitting}
      maxWidth={480}
    >
      <div className="modal-header">
        <div>
          <h2 id="notebook-modal-title" className="modal-title">
            {modalHeading}
          </h2>
          <p className="modal-subtitle">
            {mode === 'create'
              ? 'Creá un espacio libre o adjuntá un PDF para anotar, dibujar y sumar post-its encima.'
              : mode === 'rename'
              ? 'Elegí un nombre claro para encontrarlo rápido.'
              : 'Elegí un tono orgánico para identificar este cuaderno.'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon-sm"
          disabled={isSubmitting}
          onClick={onClose}
          aria-label="Cerrar modal"
        >
          <X size={18} strokeWidth={1.75} />
        </button>
      </div>

      <form className="modal-form" onSubmit={handleSubmit}>
        <div className="modal-body form-stack">
          {mode !== 'color' && (
            <div className="form-field">
              <label htmlFor="notebook-title" className="form-label">
                Título del cuaderno
              </label>
              <input
                id="notebook-title"
                type="text"
                className="input-field"
                placeholder="Ej. Fórmulas de Física, Resumen Unidad 3..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={isSubmitting}
                autoFocus
              />
            </div>
          )}

          {mode !== 'rename' && (
            <div className="form-field">
              <span className="form-label">Color identificador</span>
              <ColorPicker
                value={color}
                onChange={setColor}
                ariaLabel="Color del cuaderno"
              />
            </div>
          )}

          {mode === 'create' && (
            <div className="form-field">
              <span className="form-label">
                Adjuntar PDF <span className="auth-field-optional">(opcional)</span>
              </span>

              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf,.pdf"
                style={{ display: 'none' }}
                onChange={handlePdfInputChange}
                disabled={isSubmitting}
              />

              {pdfFile ? (
                <div className="pdf-upload-selected">
                  <div className="pdf-upload-selected-left">
                    <span className="pdf-upload-icon-badge" aria-hidden="true">
                      <FileText size={17} strokeWidth={1.85} />
                    </span>
                    <div className="pdf-upload-file-meta">
                      <span className="pdf-upload-file-name">{pdfFile.name}</span>
                      <span className="pdf-upload-file-size">
                        {formatFileSizeLabel(pdfFile.size)} · Se abrirá en modo Páginas (hasta{' '}
                        {MAX_PDF_IMPORT_PAGES} págs.)
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon-sm"
                    disabled={isSubmitting}
                    aria-label="Quitar PDF adjunto"
                    title="Quitar PDF"
                    onClick={() => setPdfFile(null)}
                  >
                    <X size={15} strokeWidth={1.85} />
                  </button>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  className={`pdf-upload-dropzone ${
                    isDraggingPdf ? 'is-drag-over' : ''
                  }`}
                  onClick={() => pdfInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      pdfInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingPdf(true);
                  }}
                  onDragLeave={() => setIsDraggingPdf(false)}
                  onDrop={handlePdfDrop}
                >
                  <FileUp size={20} strokeWidth={1.75} aria-hidden="true" />
                  <span className="pdf-upload-dropzone-title">
                    Tocá o arrastrá un archivo PDF acá
                  </span>
                  <span className="pdf-upload-dropzone-hint">
                    Máx. 50 MB · Se guarda localmente en tu dispositivo para anotar, resaltar y pegar post-its encima
                  </span>
                </div>
              )}
            </div>
          )}

          {pdfProgress && (
            <div className="pdf-upload-progress" role="status" aria-live="polite">
              <Loader2 size={15} strokeWidth={2} className="spin-icon" />
              <span>
                Procesando página {pdfProgress.current} de {pdfProgress.total}...
              </span>
            </div>
          )}

          {error && <p className="form-error">{error}</p>}
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting}
          >
            {isSubmitting
              ? pdfProgress
                ? `Importando (${pdfProgress.current}/${pdfProgress.total})...`
                : 'Guardando...'
              : mode === 'create'
              ? pdfFile
                ? 'Crear con PDF'
                : 'Crear cuaderno'
              : 'Guardar'}
          </button>
        </div>
      </form>
    </ModalPortal>
  );
}
