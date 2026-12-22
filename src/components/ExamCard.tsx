import type { KeyboardEvent, MouseEvent } from 'react';
import { Calendar, Clock, MoreVertical, Play } from 'lucide-react';
import type { Subject } from '../types/exam';
import {
  formatExamDateLong,
  getCountdownInfo,
  getSubjectProgress,
  pickNextSprintTopic,
} from '../utils/dateUtils';
import { ProgressBar } from './ProgressBar';

interface ExamCardProps {
  subject: Subject;
  onSelect: (subjectId: string) => void;
  onQuickSprint: (subjectId: string, topicId: string) => void;
  onOpenMenu: (subject: Subject, x: number, y: number) => void;
}

export function ExamCard({
  subject,
  onSelect,
  onQuickSprint,
  onOpenMenu,
}: ExamCardProps) {
  const countdown = getCountdownInfo(subject.examDate);
  const progress = getSubjectProgress(subject);
  const nextTopic = pickNextSprintTopic(subject.topics);

  const handleContextMenu = (e: MouseEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onOpenMenu(subject, e.clientX, e.clientY);
  };

  const handleMenuButtonClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    onOpenMenu(subject, rect.right - 180, rect.bottom + 6);
  };

  const handleQuickSprintClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!nextTopic) return;
    onQuickSprint(subject.id, nextTopic.id);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(subject.id);
    }
  };

  return (
    <article
      role="button"
      tabIndex={0}
      className={`surface-card exam-card ${subject.archived ? 'is-archived' : ''}`}
      onClick={() => onSelect(subject.id)}
      onKeyDown={handleKeyDown}
      onContextMenu={handleContextMenu}
      aria-label={`Abrir materia ${subject.name}`}
    >
      <div className="exam-card-top">
        <div style={{ minWidth: 0 }}>
          <h2 className="exam-card-title">{subject.name}</h2>
          <div className="exam-card-date">
            <Calendar size={13} strokeWidth={1.75} />
            <span>{formatExamDateLong(subject.examDate)}</span>
          </div>
        </div>

        <div className="exam-card-right">
          <span className={`countdown-pill urgency-${countdown.urgency}`}>
            {countdown.label}
          </span>
          <button
            type="button"
            className="exam-card-menu-btn"
            aria-label={`Opciones para ${subject.name}`}
            title="Opciones"
            onClick={handleMenuButtonClick}
          >
            <MoreVertical size={15} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      <div className="progress-section">
        <div className="progress-header">
          <span>
            <span className="mono-num">
              {progress.done}/{progress.total}
            </span>{' '}
            {progress.total === 1 ? 'tema dominado' : 'temas dominados'}
          </span>
          <span className="progress-percent">{progress.donePercent}%</span>
        </div>
        <ProgressBar
          percent={progress.donePercent}
          ariaLabel={`Avance en ${subject.name}`}
        />
      </div>

      <div className="traffic-row">
        <div className="traffic-badges" aria-label="Semáforo de temas">
          <span className="traffic-dot-item" title="No vistos">
            <span className="status-dot todo" aria-hidden="true" />
            {progress.todo}
          </span>
          <span className="traffic-dot-item" title="Repasando">
            <span className="status-dot review" aria-hidden="true" />
            {progress.review}
          </span>
          <span className="traffic-dot-item" title="Dominados">
            <span className="status-dot done" aria-hidden="true" />
            {progress.done}
          </span>
        </div>

        <div className="exam-card-footer-actions">
          <span className="block-chip" title="Bloque configurado">
            <Clock size={11} strokeWidth={1.75} />
            {subject.blockConfig.focusMinutes}/{subject.blockConfig.breakMinutes}
          </span>
          {!subject.archived && (
            <button
              type="button"
              className="btn-quick-sprint"
              disabled={!nextTopic}
              onClick={handleQuickSprintClick}
              title={
                nextTopic
                  ? `Iniciar sprint: ${nextTopic.title}`
                  : 'Agregá un tema para iniciar un sprint'
              }
            >
              <Play size={11} strokeWidth={2} />
              <span>Sprint</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
