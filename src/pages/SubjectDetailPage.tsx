import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Flame,
  Minus,
  Pencil,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { ProgressBar } from '../components/ProgressBar';
import { StatusSelector } from '../components/StatusSelector';
import type { SprintLog, Subject, TopicStatus } from '../types/exam';
import {
  formatExamDateLong,
  formatSecondsHuman,
  getCountdownInfo,
  getLogDurationSeconds,
  getSubjectProgress,
  pickNextSprintTopic,
} from '../utils/dateUtils';

interface SubjectDetailPageProps {
  subject: Subject;
  sprintLogs: SprintLog[];
  onBack: () => void;
  onEditSubject: () => void;
  onDeleteSubject: (subjectId: string) => Promise<void>;
  onAddTopic: (subjectId: string, title: string) => Promise<void>;
  onUpdateTopicStatus: (
    subjectId: string,
    topicId: string,
    status: TopicStatus
  ) => Promise<void>;
  onUpdateTopicSprintsCount: (
    subjectId: string,
    topicId: string,
    sprintsCount: number
  ) => Promise<void>;
  onDeleteTopic: (subjectId: string, topicId: string) => Promise<void>;
  onStartSprint: (subjectId: string, topicId: string) => void;
}

export function SubjectDetailPage({
  subject,
  sprintLogs,
  onBack,
  onEditSubject,
  onDeleteSubject,
  onAddTopic,
  onUpdateTopicStatus,
  onUpdateTopicSprintsCount,
  onDeleteTopic,
  onStartSprint,
}: SubjectDetailPageProps) {
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [editingSprintsTopicId, setEditingSprintsTopicId] = useState<string | null>(
    null
  );

  const editingRowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!editingSprintsTopicId) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        editingRowRef.current &&
        !editingRowRef.current.contains(event.target as Node)
      ) {
        setEditingSprintsTopicId(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setEditingSprintsTopicId(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [editingSprintsTopicId]);

  const countdown = getCountdownInfo(subject.examDate);
  const progress = getSubjectProgress(subject);
  const nextTopic = pickNextSprintTopic(subject.topics);

  // Dynamically compute real studied time from SprintLog records
  const subjectLogs = sprintLogs.filter((log) => log.subjectId === subject.id);
  const totalStudiedSeconds = subjectLogs.reduce(
    (acc, log) => acc + getLogDurationSeconds(log),
    0
  );

  const topicSecondsMap = new Map<string, number>();
  for (const log of subjectLogs) {
    topicSecondsMap.set(
      log.topicId,
      (topicSecondsMap.get(log.topicId) ?? 0) + getLogDurationSeconds(log)
    );
  }

  const handleAddTopic = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newTopicTitle.trim();
    if (!trimmed) return;
    await onAddTopic(subject.id, trimmed);
    setNewTopicTitle('');
  };

  const handleConfirmDelete = async () => {
    setShowDeleteConfirm(false);
    await onDeleteSubject(subject.id);
    onBack();
  };

  return (
    <section aria-labelledby="subject-detail-title">
      <div className="detail-topbar">
        <button type="button" className="btn btn-secondary" onClick={onBack}>
          <ArrowLeft size={16} strokeWidth={1.75} />
          <span>Volver</span>
        </button>

        <div className="detail-actions">
          <button type="button" className="btn btn-secondary" onClick={onEditSubject}>
            <Pencil size={15} strokeWidth={1.75} />
            <span>Editar</span>
          </button>
          <button
            type="button"
            className="btn btn-danger-ghost"
            onClick={() => setShowDeleteConfirm(true)}
            aria-label="Eliminar materia"
          >
            <Trash2 size={16} strokeWidth={1.75} />
            <span>Eliminar</span>
          </button>
        </div>
      </div>

      {/* Subject Hero Summary */}
      <div className="surface-card detail-hero">
        <div className="detail-hero-header">
          <div>
            <h1 id="subject-detail-title" className="page-title">
              {subject.name}
            </h1>
            <div className="detail-meta-row">
              <span className="exam-card-date" style={{ marginTop: 0 }}>
                <Calendar size={14} strokeWidth={1.75} />
                {formatExamDateLong(subject.examDate)}
              </span>
              <span className={`countdown-pill urgency-${countdown.urgency}`}>
                {countdown.label}
              </span>
              <span className="block-chip">
                <Clock size={12} strokeWidth={1.75} />
                Bloque {subject.blockConfig.focusMinutes}/
                {subject.blockConfig.breakMinutes} min
              </span>
              {totalStudiedSeconds > 0 && (
                <span className="block-chip">
                  Estudiado: {formatSecondsHuman(totalStudiedSeconds)}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="progress-section">
          <div className="progress-header">
            <span>
              Progreso general ({progress.done}/{progress.total} temas dominados)
            </span>
            <span className="progress-percent">{progress.donePercent}%</span>
          </div>
          <ProgressBar
            percent={progress.donePercent}
            ariaLabel={`Progreso de ${subject.name}`}
          />
          <div className="traffic-badges" style={{ marginTop: 4 }}>
            <span className="traffic-dot-item">
              <span className="status-dot todo" aria-hidden="true" />
              {progress.todo} sin ver
            </span>
            <span className="traffic-dot-item">
              <span className="status-dot review" aria-hidden="true" />
              {progress.review} repasando
            </span>
            <span className="traffic-dot-item">
              <span className="status-dot done" aria-hidden="true" />
              {progress.done} dominados
            </span>
          </div>
        </div>

        {/* Auto-picked Sprint CTA */}
        <div className="detail-sprint-banner">
          <div className="detail-sprint-hint">
            <span className="detail-sprint-label">
              {nextTopic
                ? nextTopic.status === 'todo'
                  ? 'Siguiente tema sugerido (No visto)'
                  : nextTopic.status === 'review'
                  ? 'Siguiente tema sugerido (Repasando)'
                  : 'Todos los temas dominados — repaso libre'
                : 'Agregá tu primer tema para empezar'}
            </span>
            <span className="detail-sprint-topic">
              {nextTopic
                ? nextTopic.title
                : 'Todavía no hay temas cargados en esta materia'}
            </span>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={!nextTopic}
            onClick={() => {
              if (nextTopic) onStartSprint(subject.id, nextTopic.id);
            }}
          >
            <Play size={17} strokeWidth={1.75} />
            <span>Iniciar Sprint</span>
          </button>
        </div>
      </div>

      {/* Topics List & Quick Add */}
      <div className="surface-card topics-card">
        <div className="card-header">
          <h2 className="card-title">Temas del programa</h2>
          <span className="card-meta mono-num">
            {progress.done}/{progress.total} dominados · {progress.donePercent}%
          </span>
        </div>

        <form className="quick-add-form" onSubmit={handleAddTopic}>
          <input
            type="text"
            className="input-field"
            placeholder="Agregar un tema rápido (ej. Unidad 4: Integrales triples)..."
            value={newTopicTitle}
            onChange={(e) => setNewTopicTitle(e.target.value)}
            aria-label="Nuevo tema"
          />
          <button
            type="submit"
            className="btn btn-soft"
            disabled={newTopicTitle.trim().length === 0}
          >
            <Plus size={16} strokeWidth={1.75} />
            <span>Agregar</span>
          </button>
        </form>

        {subject.topics.length === 0 ? (
          <div className="empty-state" style={{ padding: '28px 16px' }}>
            <p className="empty-state-desc">
              Aún no cargaste temas para {subject.name}. Sumá el primero arriba para
              poder iniciar un Sprint.
            </p>
          </div>
        ) : (
          <div className="topic-list">
            {subject.topics.map((topic) => {
              const topicSeconds = topicSecondsMap.get(topic.id) ?? 0;
              const isEditingSprints = editingSprintsTopicId === topic.id;

              return (
                <div
                  key={topic.id}
                  className={`topic-row ${isEditingSprints ? 'is-editing' : ''}`}
                  ref={isEditingSprints ? editingRowRef : null}
                >
                  <div className="topic-row-main">
                    <div className="topic-info">
                      <span className={`status-dot ${topic.status}`} aria-hidden="true" />
                      <div className="topic-title-wrap">
                        <span
                          className={`topic-title ${
                            topic.status === 'done' ? 'is-done' : ''
                          }`}
                        >
                          {topic.title}
                        </span>
                        <div className="topic-meta-row">
                          <span
                            className={`topic-sprint-badge ${
                              topic.sprintsCount === 0 ? 'is-zero' : ''
                            }`}
                          >
                            <Flame size={11} strokeWidth={1.75} />
                            {topic.sprintsCount}{' '}
                            {topic.sprintsCount === 1 ? 'sprint' : 'sprints'}
                          </span>
                          <span className="topic-minutes">
                            <Clock size={12} strokeWidth={1.75} />
                            {topicSeconds > 0
                              ? `${formatSecondsHuman(topicSeconds)} estudiados`
                              : 'Sin tiempo registrado'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="topic-controls">
                      <StatusSelector
                        value={topic.status}
                        onChange={(nextStatus) =>
                          void onUpdateTopicStatus(subject.id, topic.id, nextStatus)
                        }
                      />

                      <div className="topic-action-buttons">
                        <button
                          type="button"
                          className={`btn btn-icon-sm ${
                            isEditingSprints ? 'btn-soft' : 'btn-ghost'
                          }`}
                          title="Editar cantidad de sprints"
                          aria-label={`Editar cantidad de sprints de ${topic.title}`}
                          aria-expanded={isEditingSprints}
                          onClick={() =>
                            setEditingSprintsTopicId((prev) =>
                              prev === topic.id ? null : topic.id
                            )
                          }
                        >
                          <Pencil size={14} strokeWidth={1.75} />
                        </button>

                        <button
                          type="button"
                          className="btn btn-soft btn-icon-sm"
                          title={`Iniciar sprint en "${topic.title}"`}
                          aria-label={`Iniciar sprint en ${topic.title}`}
                          onClick={() => onStartSprint(subject.id, topic.id)}
                        >
                          <Play size={14} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-icon-sm"
                          title="Borrar tema"
                          aria-label={`Borrar tema ${topic.title}`}
                          onClick={() => void onDeleteTopic(subject.id, topic.id)}
                        >
                          <Trash2 size={14} strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {isEditingSprints && (
                    <div
                      className="sprint-editor-inline"
                      role="region"
                      aria-label={`Ajustar sprints de ${topic.title}`}
                    >
                      <span className="sprint-editor-title">
                        Ajustar sprints completados
                      </span>

                      <div className="sprint-editor-inline-controls">
                        <div className="sprint-stepper">
                          <button
                            type="button"
                            className="btn btn-secondary btn-icon-sm"
                            disabled={topic.sprintsCount <= 0}
                            aria-label="Restar un sprint"
                            onClick={() =>
                              void onUpdateTopicSprintsCount(
                                subject.id,
                                topic.id,
                                Math.max(0, topic.sprintsCount - 1)
                              )
                            }
                          >
                            <Minus size={14} strokeWidth={1.75} />
                          </button>
                          <span className="sprint-stepper-value">
                            {topic.sprintsCount}
                          </span>
                          <button
                            type="button"
                            className="btn btn-secondary btn-icon-sm"
                            aria-label="Sumar un sprint"
                            onClick={() =>
                              void onUpdateTopicSprintsCount(
                                subject.id,
                                topic.id,
                                topic.sprintsCount + 1
                              )
                            }
                          >
                            <Plus size={14} strokeWidth={1.75} />
                          </button>
                        </div>

                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          onClick={() => setEditingSprintsTopicId(null)}
                        >
                          <Check size={14} strokeWidth={2} />
                          <span>Listo</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showDeleteConfirm && (
        <ConfirmModal
          title="¿Eliminar esta materia?"
          description={`Se borrará "${subject.name}" junto con sus temas y sus sprints registrados. Si querés conservar sus estadísticas, podés archivarla en lugar de eliminarla.`}
          confirmLabel="Sí, eliminar"
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}
    </section>
  );
}
