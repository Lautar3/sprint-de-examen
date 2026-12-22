import { useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, Clock, Trash2, X } from 'lucide-react';
import { resolveBroteaColorId } from '../constants/palette';
import type { Subject } from '../types/exam';
import {
  findOverlappingBlock,
  formatMinutesHHMM,
  parseHHMMToMinutes,
  SCHEDULE_DAYS,
  SCHEDULE_END_MINUTES,
  SCHEDULE_MIN_DURATION_MINUTES,
  SCHEDULE_START_MINUTES,
  type CreateScheduleBlockInput,
  type ScheduleBlock,
  type ScheduleBlockColor,
  type ScheduleDayOfWeek,
} from '../types/schedule';
import { ColorPicker } from './ColorPicker';
import { ModalPortal } from './ModalPortal';

interface ScheduleBlockModalProps {
  mode: 'create' | 'edit';
  initialBlock?: ScheduleBlock;
  initialDay?: ScheduleDayOfWeek;
  initialStartMinutes?: number;
  existingBlocks: ScheduleBlock[];
  activeSubjects: Subject[];
  onClose: () => void;
  onSubmit: (input: CreateScheduleBlockInput) => Promise<void> | void;
  onDelete?: (blockId: string) => Promise<void> | void;
}

function clampInitialStart(raw?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 9 * 60;
  return Math.max(
    SCHEDULE_START_MINUTES,
    Math.min(SCHEDULE_END_MINUTES - SCHEDULE_MIN_DURATION_MINUTES, Math.round(raw))
  );
}

export function ScheduleBlockModal({
  mode,
  initialBlock,
  initialDay,
  initialStartMinutes,
  existingBlocks,
  activeSubjects,
  onClose,
  onSubmit,
  onDelete,
}: ScheduleBlockModalProps) {
  const defaultStart = initialBlock
    ? initialBlock.startMinutes
    : clampInitialStart(initialStartMinutes);
  const defaultEnd = initialBlock
    ? initialBlock.endMinutes
    : Math.min(SCHEDULE_END_MINUTES, defaultStart + 60);

  const [title, setTitle] = useState(initialBlock?.title ?? '');
  const [dayOfWeek, setDayOfWeek] = useState<ScheduleDayOfWeek>(
    initialBlock?.dayOfWeek ?? initialDay ?? 0
  );
  const [startTimeStr, setStartTimeStr] = useState<string>(
    formatMinutesHHMM(defaultStart)
  );
  const [endTimeStr, setEndTimeStr] = useState<string>(
    formatMinutesHHMM(defaultEnd)
  );
  const [subtitle, setSubtitle] = useState(initialBlock?.subtitle ?? '');
  const [color, setColor] = useState<ScheduleBlockColor>(
    resolveBroteaColorId(initialBlock?.color)
  );
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const parsedStart = useMemo(
    () => parseHHMMToMinutes(startTimeStr),
    [startTimeStr]
  );
  const parsedEnd = useMemo(() => parseHHMMToMinutes(endTimeStr), [endTimeStr]);

  const timeValidationError = useMemo(() => {
    if (parsedStart === null || parsedEnd === null) {
      return 'Ingresá un horario válido en formato HH:MM.';
    }
    if (parsedStart < SCHEDULE_START_MINUTES) {
      return 'La hora de inicio debe ser desde las 07:00 en adelante.';
    }
    if (parsedEnd > SCHEDULE_END_MINUTES) {
      return 'La hora de fin no puede superar las 23:00.';
    }
    if (parsedEnd <= parsedStart) {
      return 'La hora de fin debe ser posterior a la hora de inicio.';
    }
    if (parsedEnd - parsedStart < SCHEDULE_MIN_DURATION_MINUTES) {
      return `La duración mínima de un bloque es de ${SCHEDULE_MIN_DURATION_MINUTES} minutos.`;
    }
    return null;
  }, [parsedStart, parsedEnd]);

  const overlappingBlock = useMemo(() => {
    if (timeValidationError || parsedStart === null || parsedEnd === null) {
      return null;
    }
    return findOverlappingBlock(
      { dayOfWeek, startMinutes: parsedStart, endMinutes: parsedEnd },
      existingBlocks,
      initialBlock?.id
    );
  }, [
    timeValidationError,
    parsedStart,
    parsedEnd,
    dayOfWeek,
    existingBlocks,
    initialBlock?.id,
  ]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Ingresá un título para este bloque.');
      return;
    }
    if (timeValidationError || parsedStart === null || parsedEnd === null) {
      setError(timeValidationError ?? 'Revisá los horarios ingresados.');
      return;
    }
    if (overlappingBlock) {
      setError(
        `Este horario se superpone con "${overlappingBlock.title}" (${formatMinutesHHMM(
          overlappingBlock.startMinutes
        )}–${formatMinutesHHMM(overlappingBlock.endMinutes)}).`
      );
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit({
        title: cleanTitle,
        dayOfWeek,
        startMinutes: parsedStart,
        endMinutes: parsedEnd,
        subtitle: subtitle.trim() || undefined,
        color,
      });
      onClose();
    } catch {
      setError('No se pudo guardar el bloque. Intentá nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteClick = async () => {
    if (!initialBlock || !onDelete) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setIsSubmitting(true);
    try {
      await onDelete(initialBlock.id);
      onClose();
    } catch {
      setError('No se pudo eliminar el bloque. Intentá nuevamente.');
      setIsSubmitting(false);
    }
  };

  return (
    <ModalPortal
      ariaLabelledBy="schedule-modal-title"
      onClose={isSubmitting ? undefined : onClose}
      closeOnBackdrop={!isSubmitting}
      closeOnEscape={!isSubmitting}
    >
      <div className="modal-header">
        <div>
          <h2 id="schedule-modal-title" className="modal-title">
            {mode === 'create' ? 'Nuevo bloque de horario' : 'Editar bloque'}
          </h2>
          <p className="modal-subtitle">
            {mode === 'create'
              ? 'Cargá cualquier horario exacto entre las 07:00 y las 23:00.'
              : 'Modificá el día, horario exacto, nota o color de este bloque.'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon-sm"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Cerrar modal"
        >
          <X size={18} strokeWidth={1.75} />
        </button>
      </div>

      <form className="modal-form" onSubmit={handleSubmit}>
        <div className="modal-body form-stack">
          {/* Título + Sugerencias rápidas de materias activas */}
          <div className="form-field">
            <label htmlFor="schedule-title" className="form-label">
              Título
            </label>
            <input
              id="schedule-title"
              type="text"
              className="input-field"
              placeholder="Ej. Análisis Matemático II, Laboratorio, Inglés..."
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError(null);
              }}
              autoFocus
            />

            {activeSubjects.length > 0 && (
              <div
                className="schedule-subject-chips"
                aria-label="Sugerencias de tus materias"
              >
                {activeSubjects.slice(0, 6).map((subject) => {
                  const isActive =
                    title.trim().toLowerCase() === subject.name.trim().toLowerCase();
                  return (
                    <button
                      key={subject.id}
                      type="button"
                      className={`schedule-subject-chip ${isActive ? 'is-selected' : ''}`}
                      onClick={() => {
                        setTitle(subject.name);
                        if (error) setError(null);
                      }}
                    >
                      {subject.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Día de la semana */}
          <div className="form-field">
            <span className="form-label">Día de la semana</span>
            <div
              className="schedule-day-selector"
              role="group"
              aria-label="Día de la semana"
            >
              {SCHEDULE_DAYS.map((d) => {
                const isSelected = dayOfWeek === d.day;
                return (
                  <button
                    key={d.day}
                    type="button"
                    className={`schedule-day-choice ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => {
                      setDayOfWeek(d.day);
                      setError(null);
                    }}
                    aria-pressed={isSelected}
                    title={d.label}
                  >
                    {d.short}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Horario manual exacto (07:00 a 23:00, minuto a minuto) */}
          <div className="schedule-time-row">
            <div className="form-field">
              <label htmlFor="schedule-start" className="form-label">
                Hora de inicio
              </label>
              <div className="time-input-wrap">
                <Clock
                  size={15}
                  strokeWidth={1.75}
                  className="time-input-icon"
                  aria-hidden="true"
                />
                <input
                  id="schedule-start"
                  type="time"
                  min="07:00"
                  max="22:45"
                  step={60}
                  className="input-field mono-num time-input"
                  value={startTimeStr}
                  onChange={(e) => {
                    setStartTimeStr(e.target.value);
                    if (error) setError(null);
                  }}
                  required
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="schedule-end" className="form-label">
                Hora de fin
              </label>
              <div className="time-input-wrap">
                <Clock
                  size={15}
                  strokeWidth={1.75}
                  className="time-input-icon"
                  aria-hidden="true"
                />
                <input
                  id="schedule-end"
                  type="time"
                  min="07:15"
                  max="23:00"
                  step={60}
                  className="input-field mono-num time-input"
                  value={endTimeStr}
                  onChange={(e) => {
                    setEndTimeStr(e.target.value);
                    if (error) setError(null);
                  }}
                  required
                />
              </div>
            </div>
          </div>

          <span className="form-helper" style={{ marginTop: -8 }}>
            Podés escribir minutos exactos (ej. 08:15 a 10:45 · mínimo 15 min).
          </span>

          {/* Aviso de rango horario inválido o superposición */}
          {timeValidationError && (
            <div className="schedule-overlap-warning is-error" role="alert">
              <AlertCircle size={15} strokeWidth={1.9} style={{ flexShrink: 0 }} />
              <span>{timeValidationError}</span>
            </div>
          )}

          {!timeValidationError && overlappingBlock && (
            <div className="schedule-overlap-warning is-error" role="alert">
              <AlertCircle size={15} strokeWidth={1.9} style={{ flexShrink: 0 }} />
              <span>
                Se superpone con <strong>{overlappingBlock.title}</strong> (
                <span className="mono-num">
                  {formatMinutesHHMM(overlappingBlock.startMinutes)}–
                  {formatMinutesHHMM(overlappingBlock.endMinutes)}
                </span>
                ).
              </span>
            </div>
          )}

          {/* Nota / Aula */}
          <div className="form-field">
            <label htmlFor="schedule-subtitle" className="form-label">
              Nota / Aula (opcional)
            </label>
            <input
              id="schedule-subtitle"
              type="text"
              className="input-field"
              placeholder="Ej. Aula 12, Virtual, Lab 3..."
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
            />
          </div>

          {/* Selector de color orgánico unificado */}
          <div className="form-field">
            <span className="form-label">Color de la barra</span>
            <ColorPicker
              value={color}
              onChange={setColor}
              ariaLabel="Color de la barra"
            />
          </div>

          {error && <p className="form-error">{error}</p>}
        </div>

        <div className="modal-footer schedule-modal-footer">
          {mode === 'edit' && initialBlock && onDelete ? (
            <button
              type="button"
              className={`btn btn-sm ${
                confirmDelete ? 'btn-danger' : 'btn-danger-ghost'
              }`}
              disabled={isSubmitting}
              onClick={() => void handleDeleteClick()}
            >
              <Trash2 size={14} strokeWidth={1.8} />
              <span>{confirmDelete ? 'Confirmar' : 'Eliminar'}</span>
            </button>
          ) : (
            <span />
          )}

          <div className="schedule-modal-footer-right">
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
              disabled={
                isSubmitting ||
                Boolean(timeValidationError) ||
                Boolean(overlappingBlock)
              }
            >
              {mode === 'create' ? 'Agregar bloque' : 'Guardar cambios'}
            </button>
          </div>
        </div>
      </form>
    </ModalPortal>
  );
}
