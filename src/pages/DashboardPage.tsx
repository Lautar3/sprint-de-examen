import { useMemo, useState, type MouseEvent } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  BookHeart,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { ContextMenu, type ContextMenuItem } from '../components/ContextMenu';
import { ExamCard } from '../components/ExamCard';
import type {
  CalendarEvent,
  CalendarEventCategory,
  SprintLog,
  Subject,
} from '../types/exam';
import {
  computeStudyStreaks,
  formatExamDateShort,
  formatMinutesCompact,
  getCountdownInfo,
  getDaysUntilExam,
  getLogDurationSeconds,
  pickNextSprintTopic,
  sortSubjectsByExamDate,
} from '../utils/dateUtils';

interface DashboardPageProps {
  subjects: Subject[];
  sprintLogs: SprintLog[];
  calendarEvents: CalendarEvent[];
  onOpenNewSubject: () => void;
  onSelectSubject: (subjectId: string) => void;
  onStartSprint: (subjectId: string, topicId: string) => void;
  onEditSubject: (subject: Subject) => void;
  onToggleArchiveSubject: (subjectId: string, archived: boolean) => Promise<void>;
  onDeleteSubject: (subjectId: string) => Promise<void>;
  onOpenCalendarDate: (isoDate?: string) => void;
  onLoadSampleSubjects?: () => Promise<void>;
}

type SubjectFilter = 'active' | 'archived';

type MenuState =
  | { open: false }
  | { open: true; kind: 'empty'; x: number; y: number }
  | { open: true; kind: 'subject'; subject: Subject; x: number; y: number };

const CATEGORY_LABELS: Record<CalendarEventCategory, string> = {
  estudio: 'Estudio',
  entrega: 'Entrega',
  repaso: 'Repaso',
  personal: 'Personal',
};

function toDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

export function DashboardPage({
  subjects,
  sprintLogs,
  calendarEvents,
  onOpenNewSubject,
  onSelectSubject,
  onStartSprint,
  onEditSubject,
  onToggleArchiveSubject,
  onDeleteSubject,
  onOpenCalendarDate,
  onLoadSampleSubjects,
}: DashboardPageProps) {
  const [filter, setFilter] = useState<SubjectFilter>('active');
  const [menu, setMenu] = useState<MenuState>({ open: false });
  const [subjectToDelete, setSubjectToDelete] = useState<Subject | null>(null);
  const [isLoadingSamples, setIsLoadingSamples] = useState(false);

  const activeSubjects = useMemo(
    () => subjects.filter((s) => !s.archived),
    [subjects]
  );
  const archivedSubjects = useMemo(
    () => subjects.filter((s) => Boolean(s.archived)),
    [subjects]
  );

  const visibleSubjects = useMemo(
    () =>
      sortSubjectsByExamDate(
        filter === 'active' ? activeSubjects : archivedSubjects
      ),
    [filter, activeSubjects, archivedSubjects]
  );

  const upcomingCount = activeSubjects.filter(
    (s) => getDaysUntilExam(s.examDate) >= 0
  ).length;
  const totalActiveTopics = activeSubjects.reduce(
    (acc, s) => acc + s.topics.length,
    0
  );
  const totalActiveDone = activeSubjects.reduce(
    (acc, s) => acc + s.topics.filter((t) => t.status === 'done').length,
    0
  );

  // Ignore orphan logs whose subject_id is null/missing or no longer exists (keep active + archived)
  const validSprintLogs = useMemo(() => {
    const existingSubjectIds = new Set(subjects.map((s) => s.id));
    return sprintLogs.filter(
      (log) => Boolean(log.subjectId) && existingSubjectIds.has(log.subjectId)
    );
  }, [subjects, sprintLogs]);

  // Widget 1: Today's focus KPIs + streak
  const todayStats = useMemo(() => {
    const todayKey = toDayKey(new Date());
    let todaySeconds = 0;
    let todaySprints = 0;

    for (const log of validSprintLogs) {
      const d = new Date(log.completedAt);
      if (Number.isNaN(d.getTime())) continue;
      if (toDayKey(d) === todayKey) {
        todaySeconds += getLogDurationSeconds(log);
        if (log.countsAsSprint !== false) todaySprints += 1;
      }
    }

    const streaks = computeStudyStreaks(validSprintLogs);
    return { todaySeconds, todaySprints, currentStreak: streaks.currentStreak };
  }, [validSprintLogs]);

  // Widget 2: Next suggested sprint (soonest active exam with pending topics)
  const suggestedSprint = useMemo(() => {
    const sorted = sortSubjectsByExamDate(activeSubjects);
    const candidate =
      sorted.find(
        (s) =>
          getDaysUntilExam(s.examDate) >= 0 &&
          s.topics.some((t) => t.status !== 'done')
      ) ?? sorted.find((s) => s.topics.some((t) => t.status !== 'done'));

    if (!candidate) return null;

    const pendingTopics = candidate.topics.filter((t) => t.status !== 'done');
    const nextTopic = pickNextSprintTopic(pendingTopics);
    if (!nextTopic) return null;

    return {
      subject: candidate,
      topic: nextTopic,
      pendingCount: pendingTopics.length,
      countdown: getCountdownInfo(candidate.examDate),
    };
  }, [activeSubjects]);

  // Widget 3: Next 3 upcoming exams or calendar events sorted chronologically
  const upcomingItems = useMemo(() => {
    type UpcomingItem =
      | {
          id: string;
          kind: 'exam';
          date: string;
          days: number;
          title: string;
          sub: string;
          subjectId: string;
        }
      | {
          id: string;
          kind: 'event';
          date: string;
          days: number;
          title: string;
          sub: string;
          category: CalendarEventCategory;
        };

    const items: UpcomingItem[] = [];

    for (const subject of activeSubjects) {
      const days = getDaysUntilExam(subject.examDate);
      if (days < 0) continue;
      items.push({
        id: `exam_${subject.id}`,
        kind: 'exam',
        date: subject.examDate.slice(0, 10),
        days,
        title: subject.name,
        sub: `Parcial · ${getCountdownInfo(subject.examDate).label}`,
        subjectId: subject.id,
      });
    }

    for (const ev of calendarEvents) {
      const days = getDaysUntilExam(ev.date);
      if (days < 0) continue;
      const catLabel = CATEGORY_LABELS[ev.category];
      items.push({
        id: `evt_${ev.id}`,
        kind: 'event',
        date: ev.date.slice(0, 10),
        days,
        title: ev.title,
        sub: ev.time ? `${catLabel} · ${ev.time}` : catLabel,
        category: ev.category,
      });
    }

    return items
      .sort((a, b) => {
        if (a.days !== b.days) return a.days - b.days;
        return a.kind === 'exam' && b.kind !== 'exam' ? -1 : 1;
      })
      .slice(0, 3);
  }, [activeSubjects, calendarEvents]);

  const handleEmptyAreaContextMenu = (e: MouseEvent<HTMLElement>) => {
    e.preventDefault();
    setMenu({ open: true, kind: 'empty', x: e.clientX, y: e.clientY });
  };

  const handleOpenCardMenu = (subject: Subject, x: number, y: number) => {
    setMenu({ open: true, kind: 'subject', subject, x, y });
  };

  const buildMenuItems = (): ContextMenuItem[] => {
    if (!menu.open) return [];

    if (menu.kind === 'empty') {
      return [
        {
          id: 'new-subject',
          label: 'Nueva materia',
          icon: <Plus size={15} strokeWidth={1.75} />,
          onSelect: onOpenNewSubject,
        },
      ];
    }

    const target = menu.subject;
    const isArchived = Boolean(target.archived);

    return [
      {
        id: 'edit',
        label: 'Editar',
        icon: <Pencil size={15} strokeWidth={1.75} />,
        onSelect: () => onEditSubject(target),
      },
      {
        id: 'archive',
        label: isArchived ? 'Desarchivar' : 'Archivar',
        icon: isArchived ? (
          <ArchiveRestore size={15} strokeWidth={1.75} />
        ) : (
          <Archive size={15} strokeWidth={1.75} />
        ),
        onSelect: () => void onToggleArchiveSubject(target.id, !isArchived),
      },
      {
        id: 'delete',
        label: 'Eliminar',
        icon: <Trash2 size={15} strokeWidth={1.75} />,
        variant: 'danger',
        dividerBefore: true,
        onSelect: () => setSubjectToDelete(target),
      },
    ];
  };

  const handleConfirmDelete = async () => {
    if (!subjectToDelete) return;
    const id = subjectToDelete.id;
    setSubjectToDelete(null);
    await onDeleteSubject(id);
  };

  const todayShortLabel = formatExamDateShort(new Date().toISOString());

  return (
    <section
      className="principal-surface"
      aria-labelledby="dashboard-title"
      onContextMenu={handleEmptyAreaContextMenu}
    >
      {/* Clean Human Header (desktop only; bottom nav indicates active section on mobile) */}
      <div className="page-header mobile-hidden">
        <div className="page-header-text">
          <h1 id="dashboard-title" className="page-title">
            Próximos parciales
          </h1>
          <p className="page-subtitle">
            {activeSubjects.length === 0
              ? 'Tu espacio de estudio está listo para empezar con calma.'
              : `Tenés ${upcomingCount} ${
                  upcomingCount === 1 ? 'parcial próximo' : 'parciales próximos'
                } y ${totalActiveDone} de ${totalActiveTopics} temas dominados.`}
          </p>
        </div>
      </div>

      {/* Asymmetric 2-Column Layout (1fr Left + 310px Right Rail) */}
      <div className="principal-tracker-grid">
        {/* LEFT COLUMN: Controls + 2-Column ExamCard Grid */}
        <div className="principal-main">
          <div className="principal-toolbar">
            <div
              className="segmented-control"
              role="tablist"
              aria-label="Filtrar materias"
              data-tour="principal-filter"
            >
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'active'}
                className={`segmented-btn ${filter === 'active' ? 'is-active' : ''}`}
                onClick={() => setFilter('active')}
              >
                Activas
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'archived'}
                className={`segmented-btn ${
                  filter === 'archived' ? 'is-active' : ''
                }`}
                onClick={() => setFilter('archived')}
              >
                Archivadas{' '}
                <span className="mono-num">({archivedSubjects.length})</span>
              </button>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              data-tour="new-subject"
              onClick={onOpenNewSubject}
            >
              <Plus size={15} strokeWidth={1.75} />
              <span>Nueva materia</span>
            </button>
          </div>

          {visibleSubjects.length === 0 ? (
            filter === 'archived' ? (
              <div className="surface-card empty-state">
                <div className="empty-state-icon" aria-hidden="true">
                  <Archive size={24} strokeWidth={1.75} />
                </div>
                <h2 className="empty-state-title">No tenés materias archivadas</h2>
                <p className="empty-state-desc">
                  Usá <span className="mobile-hidden">clic derecho o </span>el botón
                  de tres puntos sobre cualquier materia para archivarla sin perder
                  sus temas ni tus estadísticas.
                </p>
              </div>
            ) : (
              <div className="surface-card empty-state">
                <div className="empty-state-icon" aria-hidden="true">
                  <BookHeart size={26} strokeWidth={1.75} />
                </div>
                <h2 className="empty-state-title">
                  {archivedSubjects.length > 0
                    ? 'No hay materias activas por ahora'
                    : 'Todavía no cargaste materias'}
                </h2>
                <p className="empty-state-desc">
                  {archivedSubjects.length > 0
                    ? 'Podés sumar una nueva materia o restaurar alguna desde la pestaña Archivadas.'
                    : 'Agregá tu primer parcial con los temas del programa y empezá a estudiar en bloques tranquilos de 25 o 50 minutos.'}
                </p>
                <div className="empty-state-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={onOpenNewSubject}
                  >
                    <Plus size={15} strokeWidth={1.75} />
                    <span>
                      {archivedSubjects.length > 0
                        ? 'Nueva materia'
                        : 'Crear mi primera materia'}
                    </span>
                  </button>

                  {archivedSubjects.length === 0 && onLoadSampleSubjects && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={isLoadingSamples}
                      onClick={async () => {
                        setIsLoadingSamples(true);
                        try {
                          await onLoadSampleSubjects();
                        } finally {
                          setIsLoadingSamples(false);
                        }
                      }}
                    >
                      <Sparkles size={15} strokeWidth={1.75} />
                      <span>
                        {isLoadingSamples
                          ? 'Cargando ejemplo...'
                          : 'Cargar materias de ejemplo'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )
          ) : (
            <div className="principal-exam-grid">
              {visibleSubjects.map((subject) => (
                <ExamCard
                  key={subject.id}
                  subject={subject}
                  onSelect={onSelectSubject}
                  onQuickSprint={onStartSprint}
                  onOpenMenu={handleOpenCardMenu}
                />
              ))}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN (310px): Calm Organic Widgets */}
        <aside className="principal-rail" aria-label="Resumen rápido">
          {/* Widget 1: Foco de hoy */}
          <div className="surface-card rail-widget">
            <div className="card-header">
              <h2 className="card-title">Foco de hoy</h2>
              <span className="card-meta">{todayShortLabel}</span>
            </div>

            <div className="today-kpi-strip">
              <div className="today-kpi-stat">
                <span className="today-kpi-value mono-num">
                  {formatMinutesCompact(todayStats.todaySeconds)}
                </span>
                <span className="today-kpi-label">Tiempo</span>
              </div>
              <span className="today-kpi-sep" aria-hidden="true">
                ·
              </span>
              <div className="today-kpi-stat">
                <span className="today-kpi-value mono-num">
                  {todayStats.todaySprints}
                </span>
                <span className="today-kpi-label">Sprints</span>
              </div>
              <span className="today-kpi-sep" aria-hidden="true">
                ·
              </span>
              <div className="today-kpi-stat is-honey">
                <span className="today-kpi-value mono-num">
                  {todayStats.currentStreak}d
                </span>
                <span className="today-kpi-label">Racha</span>
              </div>
            </div>
          </div>

          {/* Widget 2: Próximo sprint sugerido (only shown if there is an actual pending topic) */}
          {suggestedSprint && (
            <div className="surface-card rail-widget">
              <div className="card-header">
                <h2 className="card-title">Próximo sprint</h2>
                <span
                  className={`countdown-pill urgency-${suggestedSprint.countdown.urgency}`}
                >
                  {suggestedSprint.countdown.label}
                </span>
              </div>

              <div className="suggested-sprint-box">
                <span className="suggested-subject-name">
                  {suggestedSprint.subject.name}
                </span>
                <span className="suggested-topic-line">
                  {suggestedSprint.topic.title}
                </span>
                <span className="suggested-pending-meta">
                  <span
                    className={`status-dot ${suggestedSprint.topic.status}`}
                    aria-hidden="true"
                  />
                  <span className="mono-num">{suggestedSprint.pendingCount}</span>{' '}
                  {suggestedSprint.pendingCount === 1
                    ? 'tema pendiente'
                    : 'temas pendientes'}
                </span>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ width: '100%' }}
                onClick={() =>
                  onStartSprint(
                    suggestedSprint.subject.id,
                    suggestedSprint.topic.id
                  )
                }
              >
                <Play size={14} strokeWidth={1.75} />
                <span>Iniciar sprint ahora</span>
              </button>
            </div>
          )}

          {/* Widget 3: Próximos eventos */}
          <div className="surface-card rail-widget">
            <div className="card-header">
              <h2 className="card-title">Próximos eventos</h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '3px 8px', fontSize: 12 }}
                onClick={() => onOpenCalendarDate()}
              >
                <span>Ver agenda</span>
                <ArrowRight size={12} strokeWidth={1.75} />
              </button>
            </div>

            {upcomingItems.length === 0 ? (
              <p className="page-subtitle">
                Sin exámenes ni eventos próximos en el calendario.
              </p>
            ) : (
              <div className="upcoming-mini-list">
                {upcomingItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="upcoming-mini-row"
                    onClick={() => {
                      if (item.kind === 'exam') {
                        onSelectSubject(item.subjectId);
                      } else {
                        onOpenCalendarDate(item.date);
                      }
                    }}
                  >
                    <div className="upcoming-mini-left">
                      <span
                        className={`upcoming-date-chip ${
                          item.kind === 'exam' ? 'is-exam' : ''
                        }`}
                      >
                        {formatExamDateShort(item.date)}
                      </span>
                      <div className="upcoming-mini-text">
                        <span className="upcoming-mini-title">{item.title}</span>
                        <span className="upcoming-mini-sub">{item.sub}</span>
                      </div>
                    </div>
                    <span
                      className={`cat-dot ${
                        item.kind === 'exam' ? 'is-exam' : `cat-${item.category}`
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {menu.open && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={buildMenuItems()}
          onClose={() => setMenu({ open: false })}
        />
      )}

      {subjectToDelete && (
        <ConfirmModal
          title="¿Eliminar esta materia?"
          description={`Se borrará "${subjectToDelete.name}" junto con sus temas y sus sprints registrados. Si querés conservar sus estadísticas, podés archivarla en lugar de eliminarla.`}
          confirmLabel="Sí, eliminar"
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setSubjectToDelete(null)}
        />
      )}
    </section>
  );
}
