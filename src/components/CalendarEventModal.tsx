import { useEffect, useState, type FormEvent } from 'react';
import { Clock, X } from 'lucide-react';
import type {
  CalendarEvent,
  CalendarEventCategory,
  CreateCalendarEventInput,
  Subject,
} from '../types/exam';
import { createOffsetIsoDate } from '../utils/dateUtils';
import { DatePicker } from './DatePicker';

interface CalendarEventModalProps {
  mode: 'create' | 'edit';
  initialDate?: string;
  initialEvent?: CalendarEvent;
  subjects: Subject[];
  onClose: () => void;
  onSubmit: (data: CreateCalendarEventInput) => Promise<void> | void;
}

const CATEGORIES: { value: CalendarEventCategory; label: string }[] = [
  { value: 'estudio', label: 'Estudio' },
  { value: 'entrega', label: 'Entrega' },
  { value: 'repaso', label: 'Repaso' },
  { value: 'personal', label: 'Personal' },
];

export function CalendarEventModal({
  mode,
  initialDate,
  initialEvent,
  subjects,
  onClose,
  onSubmit,
}: CalendarEventModalProps) {
  const [title, setTitle] = useState(initialEvent?.title ?? '');
  const [date, setDate] = useState(
    initialEvent?.date ?? initialDate ?? createOffsetIsoDate(0)
  );
  const [time, setTime] = useState(initialEvent?.time ?? '');
  const [category, setCategory] = useState<CalendarEventCategory>(
    initialEvent?.category ?? 'estudio'
  );
  const [subjectId, setSubjectId] = useState(initialEvent?.subjectId ?? '');
  const [description, setDescription] = useState(initialEvent?.description ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const activeSubjects = subjects.filter((s) => !s.archived || s.id === subjectId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Ingresá un título para el evento.');
      return;
    }
    if (!date) {
      setError('Seleccioná una fecha.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit({
        title: cleanTitle,
        date,
        time: time.trim() || undefined,
        category,
        description: description.trim() || undefined,
        subjectId: subjectId || undefined,
      });
      onClose();
    } catch {
      setError('No se pudo guardar el evento. Intentá nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="event-modal-title" className="modal-title">
              {mode === 'create' ? 'Nuevo evento' : 'Editar evento'}
            </h2>
            <p className="modal-subtitle">
              Registrá entregas, sesiones de repaso o recordatorios en tu agenda.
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
          <div className="form-field">
            <label htmlFor="event-title" className="form-label">
              Título
            </label>
            <input
              id="event-title"
              type="text"
              className="input-field"
              placeholder="Ej. Entrega TP 2, Clase de consulta, Repaso con grupo..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </div>

          <div className="event-form-row">
            <div className="form-field">
              <label htmlFor="event-date" className="form-label">
                Fecha
              </label>
              <DatePicker
                id="event-date"
                value={date}
                onChange={setDate}
                ariaLabel="Fecha del evento"
              />
            </div>

            <div className="form-field">
              <label htmlFor="event-time" className="form-label">
                Hora (opcional)
              </label>
              <div className="time-input-wrap">
                <Clock
                  size={15}
                  strokeWidth={1.75}
                  className="time-input-icon"
                  aria-hidden="true"
                />
                <input
                  id="event-time"
                  type="time"
                  className="input-field mono-num time-input"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="form-field">
            <span className="form-label">Categoría</span>
            <div className="category-grid" role="group" aria-label="Categoría del evento">
              {CATEGORIES.map((cat) => {
                const isSelected = category === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    className={`category-pill-btn cat-${cat.value} ${
                      isSelected ? 'is-selected' : ''
                    }`}
                    onClick={() => setCategory(cat.value)}
                    aria-pressed={isSelected}
                  >
                    <span className={`cat-dot cat-${cat.value}`} aria-hidden="true" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeSubjects.length > 0 && (
            <div className="form-field">
              <label htmlFor="event-subject" className="form-label">
                Materia vinculada (opcional)
              </label>
              <select
                id="event-subject"
                className="input-field"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
              >
                <option value="">Sin vincular</option>
                {activeSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-field">
            <label htmlFor="event-desc" className="form-label">
              Notas / descripción (opcional)
            </label>
            <textarea
              id="event-desc"
              className="textarea-field"
              style={{ minHeight: 76 }}
              placeholder="Ej. Temas a repasar, aula, consignas o recordatorios..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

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
              {mode === 'create' ? 'Guardar evento' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
