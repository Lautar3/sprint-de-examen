import { useEffect, useState, type FormEvent } from 'react';
import { Clock, X } from 'lucide-react';
import type { BlockConfig, Subject } from '../types/exam';
import { createOffsetIsoDate, toDateInputValue } from '../utils/dateUtils';
import { DatePicker } from './DatePicker';

interface SubjectModalProps {
  mode: 'create' | 'edit';
  initialSubject?: Subject;
  initialDate?: string;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    examDate: string;
    blockConfig: BlockConfig;
    newTopicTitles: string[];
  }) => Promise<void> | void;
}

const BLOCK_PRESETS: {
  id: string;
  label: string;
  description: string;
  config: BlockConfig;
}[] = [
  {
    id: '25-5',
    label: '25 / 5 min',
    description: 'Bloques ágiles para mantener ritmo constante',
    config: { focusMinutes: 25, breakMinutes: 5 },
  },
  {
    id: '50-10',
    label: '50 / 10 min',
    description: 'Inmersión profunda para temas largos o prácticos',
    config: { focusMinutes: 50, breakMinutes: 10 },
  },
];

export function SubjectModal({
  mode,
  initialSubject,
  initialDate,
  onClose,
  onSubmit,
}: SubjectModalProps) {
  const [name, setName] = useState(initialSubject?.name ?? '');
  const [examDate, setExamDate] = useState(
    initialSubject
      ? toDateInputValue(initialSubject.examDate)
      : initialDate ?? createOffsetIsoDate(7)
  );
  const [blockConfig, setBlockConfig] = useState<BlockConfig>(
    initialSubject?.blockConfig ?? { focusMinutes: 25, breakMinutes: 5 }
  );
  const [topicsText, setTopicsText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const parsedTopicLines = topicsText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Ingresá el nombre de la materia.');
      return;
    }
    if (!examDate) {
      setError('Seleccioná la fecha del parcial.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit({
        name: cleanName,
        examDate,
        blockConfig,
        newTopicTitles: parsedTopicLines,
      });
      onClose();
    } catch {
      setError('No se pudo guardar la materia. Intentá nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="subject-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="subject-modal-title" className="modal-title">
              {mode === 'create' ? 'Nueva materia' : 'Editar materia'}
            </h2>
            <p className="modal-subtitle">
              {mode === 'create'
                ? 'Organizá tu próximo parcial con bloques de estudio tranquilos.'
                : 'Actualizá la fecha, el ritmo de foco o sumá temas nuevos.'}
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
            <label htmlFor="subject-name" className="form-label">
              Nombre de la materia
            </label>
            <input
              id="subject-name"
              type="text"
              className="input-field"
              placeholder="Ej. Álgebra Lineal, Historia Contemporánea..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>

          <div className="form-field">
            <label htmlFor="subject-date" className="form-label">
              Fecha del examen
            </label>
            <DatePicker
              id="subject-date"
              value={examDate}
              onChange={setExamDate}
              ariaLabel="Fecha del examen"
            />
          </div>

          <div className="form-field">
            <span className="form-label">Duración del bloque (Foco / Descanso)</span>
            <div className="block-options-grid">
              {BLOCK_PRESETS.map((preset) => {
                const isSelected =
                  blockConfig.focusMinutes === preset.config.focusMinutes &&
                  blockConfig.breakMinutes === preset.config.breakMinutes;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`block-option-card ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => setBlockConfig(preset.config)}
                    aria-pressed={isSelected}
                  >
                    <span
                      className="block-option-title"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <Clock size={15} strokeWidth={1.75} />
                      {preset.label}
                    </span>
                    <span className="block-option-desc">{preset.description}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="subject-topics" className="form-label">
              {mode === 'create'
                ? 'Temas del programa (opcional)'
                : 'Agregar nuevos temas (opcional)'}
            </label>
            <textarea
              id="subject-topics"
              className="textarea-field"
              placeholder={'Escribí o pegá un tema por línea:\nUnidad 1: Conceptos fundamentales\nUnidad 2: Resolución de ejercicios\nUnidad 3: Casos prácticos'}
              value={topicsText}
              onChange={(e) => setTopicsText(e.target.value)}
            />
            <span className="form-helper">
              {parsedTopicLines.length === 0
                ? 'Podés agregar un tema por línea ahora o cargarlos después.'
                : `${parsedTopicLines.length} ${
                    parsedTopicLines.length === 1 ? 'tema listo' : 'temas listos'
                  } para sumar.`}
            </span>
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
              {mode === 'create' ? 'Crear materia' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
