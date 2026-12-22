import { CheckCircle2, Sparkles, X } from 'lucide-react';
import type { TopicStatus } from '../types/exam';
import { formatSecondsHuman } from '../utils/dateUtils';
import { ModalPortal } from './ModalPortal';

interface SprintCompleteModalProps {
  topicTitle: string;
  completedSeconds: number;
  currentStatus: TopicStatus;
  onSelectStatus: (status: TopicStatus) => void;
  onClose: () => void;
}

const FEELING_OPTIONS: {
  status: TopicStatus;
  title: string;
  description: string;
}[] = [
  {
    status: 'todo',
    title: 'Todavía verde (No visto)',
    description: 'Necesito volver a verlo con más calma en otro sprint.',
  },
  {
    status: 'review',
    title: 'En camino (Repasando)',
    description: 'Avancé bastante, pero me sirve darle un repaso más.',
  },
  {
    status: 'done',
    title: '¡Lo tengo claro! (Dominado)',
    description: 'Tema afianzado y listo para el parcial.',
  },
];

export function SprintCompleteModal({
  topicTitle,
  completedSeconds,
  currentStatus,
  onSelectStatus,
  onClose,
}: SprintCompleteModalProps) {
  return (
    <ModalPortal ariaLabelledBy="sprint-complete-title" onClose={onClose}>
      <div className="modal-header">
        <div>
          <span
            className="phase-badge is-focus"
            style={{ marginBottom: 10 }}
          >
            <Sparkles size={14} strokeWidth={1.75} />
            Bloque de {formatSecondsHuman(completedSeconds)} registrado
          </span>
          <h2 id="sprint-complete-title" className="modal-title">
            ¿Cómo te sentiste con este tema?
          </h2>
          <p className="modal-subtitle">{topicTitle}</p>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon-sm"
          onClick={onClose}
          aria-label="Cerrar"
        >
          <X size={18} strokeWidth={1.75} />
        </button>
      </div>

      <div className="modal-body">
        <div className="feeling-options">
          {FEELING_OPTIONS.map((option) => {
            const isCurrent = currentStatus === option.status;
            return (
              <button
                key={option.status}
                type="button"
                className="feeling-btn"
                onClick={() => onSelectStatus(option.status)}
              >
                <div className="feeling-btn-left">
                  <span className={`status-dot ${option.status}`} aria-hidden="true" />
                  <div>
                    <div className="feeling-btn-title">{option.title}</div>
                    <div className="feeling-btn-desc">{option.description}</div>
                  </div>
                </div>
                {isCurrent && (
                  <CheckCircle2
                    size={18}
                    strokeWidth={1.75}
                    style={{ color: 'var(--accent-primary)', flexShrink: 0 }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="modal-footer">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Mantener estado actual e ir al descanso
        </button>
      </div>
    </ModalPortal>
  );
}
