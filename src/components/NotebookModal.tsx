import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { Notebook, NotebookColor } from '../types/notes';

interface NotebookModalProps {
  mode: 'create' | 'rename' | 'color';
  initialNotebook?: Notebook;
  onClose: () => void;
  onSubmit: (data: { title: string; color: NotebookColor }) => Promise<void> | void;
}

export const NOTEBOOK_COLORS: {
  id: NotebookColor;
  label: string;
  swatchClass: string;
}[] = [
  { id: 'salvia', label: 'Salvia', swatchClass: 'nb-dot-salvia' },
  { id: 'miel', label: 'Miel', swatchClass: 'nb-dot-miel' },
  { id: 'terracota', label: 'Terracota', swatchClass: 'nb-dot-terracota' },
  { id: 'roble', label: 'Roble', swatchClass: 'nb-dot-roble' },
];

export function NotebookModal({
  mode,
  initialNotebook,
  onClose,
  onSubmit,
}: NotebookModalProps) {
  const [title, setTitle] = useState(initialNotebook?.title ?? '');
  const [color, setColor] = useState<NotebookColor>(
    initialNotebook?.color ?? 'salvia'
  );
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (mode !== 'color' && !cleanTitle) {
      setError('Ingresá un título para el cuaderno.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit({
        title: cleanTitle || initialNotebook?.title || 'Cuaderno',
        color,
      });
      onClose();
    } catch {
      setError('No se pudo guardar el cuaderno.');
    } finally {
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
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notebook-modal-title"
      onClick={onClose}
    >
      <div
        className="modal-card"
        style={{ maxWidth: 440 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="notebook-modal-title" className="modal-title">
              {modalHeading}
            </h2>
            <p className="modal-subtitle">
              {mode === 'create'
                ? 'Un espacio libre para esquemas, fórmulas, post-its y apuntes.'
                : mode === 'rename'
                ? 'Elegí un nombre claro para encontrarlo rápido.'
                : 'Elegí un tono orgánico para identificar este cuaderno.'}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon-sm"
            onClick={onClose}
            aria-label="Cerrar modal"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <form className="form-stack" onSubmit={handleSubmit}>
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
                autoFocus
              />
            </div>
          )}

          {mode !== 'rename' && (
            <div className="form-field">
              <span className="form-label">Color identificador</span>
              <div
                className="category-grid"
                role="group"
                aria-label="Color del cuaderno"
              >
                {NOTEBOOK_COLORS.map((opt) => {
                  const isSelected = color === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className={`category-pill-btn ${
                        isSelected ? 'is-selected' : ''
                      }`}
                      onClick={() => setColor(opt.id)}
                      aria-pressed={isSelected}
                    >
                      <span
                        className={`nb-color-dot ${opt.swatchClass}`}
                        aria-hidden="true"
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {error && <p className="form-error">{error}</p>}

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
            >
              {mode === 'create' ? 'Crear cuaderno' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
