import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import {
  ArrowRight,
  BookPlus,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { CalendarEventModal } from '../components/CalendarEventModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { ContextMenu, type ContextMenuItem } from '../components/ContextMenu';
import { ProgressBar } from '../components/ProgressBar';
import type {
  CalendarEvent,
  CalendarEventCategory,
  CreateCalendarEventInput,
  Subject,
} from '../types/exam';
import {
  createOffsetIsoDate,
  formatDatePickerDisplay,
  formatDayAndMonthLong,
  formatExamDateShort,
  formatMonthYear,
  getCountdownInfo,
  getDaysUntilExam,
  getSubjectProgress,
  parseLocalDate,
} from '../utils/dateUtils';

interface CalendarPageProps {
  subjects: Subject[];
  events: CalendarEvent[];
  initialSelectedDate?: string;
  onSelectSubject: (subjectId: string) => void;
  onOpenNewSubjectForDate: (isoDate: string) => void;
  onCreateEvent: (input: CreateCalendarEventInput) => Promise<void>;
  onUpdateEvent: (
    eventId: string,
    input: CreateCalendarEventInput
  ) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
}

type AgendaFilter = 'all' | 'exams' | 'events';

type DayMenuState =
  | { open: false }
  | { open: true; isoDate: string; x: number; y: number };

type EventModalState =
  | { open: false }
  | { open: true; mode: 'create'; date: string }
  | { open: true; mode: 'edit'; event: CalendarEvent };

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const CATEGORY_LABELS: Record<CalendarEventCategory, string> = {
  estudio: 'Estudio',
  entrega: 'Entrega',
  repaso: 'Repaso',
  personal: 'Personal',
};

function dateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function CalendarPage({
  subjects,
  events,
  initialSelectedDate,
  onSelectSubject,
  onOpenNewSubjectForDate,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
}: CalendarPageProps) {
  const todayIso = useMemo(() => createOffsetIsoDate(0), []);
  const initialDateObj = useMemo(
    () => parseLocalDate(initialSelectedDate ?? todayIso),
    [initialSelectedDate, todayIso]
  );

  const [viewYear, setViewYear] = useState(initialDateObj.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDateObj.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(
    initialSelectedDate ?? todayIso
  );
  const [agendaFilter, setAgendaFilter] = useState<AgendaFilter>('all');
  const [dayMenu, setDayMenu] = useState<DayMenuState>({ open: false });
  const [eventModal, setEventModal] = useState<EventModalState>({ open: false });
  const [eventToDelete, setEventToDelete] = useState<CalendarEvent | null>(null);

  useEffect(() => {
    if (initialSelectedDate) {
      const target = parseLocalDate(initialSelectedDate);
      setSelectedDate(initialSelectedDate.slice(0, 10));
      setViewYear(target.getFullYear());
      setViewMonth(target.getMonth());
    }
  }, [initialSelectedDate]);

  const activeSubjects = useMemo(
    () => subjects.filter((s) => !s.archived),
    [subjects]
  );

  const subjectById = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const examsByDate = useMemo(() => {
    const map = new Map<string, Subject[]>();
    for (const subject of activeSubjects) {
      const d = parseLocalDate(subject.examDate);
      const key = dateKey(d.getFullYear(), d.getMonth(), d.getDate());
      const existing = map.get(key) ?? [];
      existing.push(subject);
      map.set(key, existing);
    }
    return map;
  }, [activeSubjects]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      const key = ev.date.slice(0, 10);
      const existing = map.get(key) ?? [];
      existing.push(ev);
      map.set(key, existing);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99'));
    }
    return map;
  }, [events]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startOffset = (firstOfMonth.getDay() + 6) % 7;

    const cells: { day: number | null; key: string }[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, key: `empty-${i}` });
    }
    for (let day = 1; day <= totalDays; day++) {
      cells.push({ day, key: dateKey(viewYear, viewMonth, day) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  // Month summary for top micro-header
  const monthSummary = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
    let examsCount = 0;
    let eventsCount = 0;

    for (const [key, list] of examsByDate.entries()) {
      if (key.startsWith(prefix)) examsCount += list.length;
    }
    for (const [key, list] of eventsByDate.entries()) {
      if (key.startsWith(prefix)) eventsCount += list.length;
    }

    return { examsCount, eventsCount };
  }, [viewYear, viewMonth, examsByDate, eventsByDate]);

  // Selected day details
  const selectedExams = examsByDate.get(selectedDate) ?? [];
  const selectedEvents = eventsByDate.get(selectedDate) ?? [];
  const hasSelectedDayItems =
    selectedExams.length > 0 || selectedEvents.length > 0;

  // Chronological agenda (upcoming exams + events mixed)
  const agendaItems = useMemo(() => {
    type AgendaEntry =
      | {
          id: string;
          kind: 'exam';
          date: string;
          days: number;
          timeSort: string;
          title: string;
          sub: string;
          subjectId: string;
        }
      | {
          id: string;
          kind: 'event';
          date: string;
          days: number;
          timeSort: string;
          title: string;
          sub: string;
          category: CalendarEventCategory;
        };

    const entries: AgendaEntry[] = [];

    if (agendaFilter === 'all' || agendaFilter === 'exams') {
      for (const subject of activeSubjects) {
        const days = getDaysUntilExam(subject.examDate);
        if (days < 0) continue;
        const progress = getSubjectProgress(subject);
        entries.push({
          id: `exam_${subject.id}`,
          kind: 'exam',
          date: subject.examDate.slice(0, 10),
          days,
          timeSort: '00:00',
          title: subject.name,
          sub: `Parcial · ${progress.donePercent}% dominado`,
          subjectId: subject.id,
        });
      }
    }

    if (agendaFilter === 'all' || agendaFilter === 'events') {
      for (const ev of events) {
        const days = getDaysUntilExam(ev.date);
        if (days < 0) continue;
        const cat = CATEGORY_LABELS[ev.category];
        entries.push({
          id: `evt_${ev.id}`,
          kind: 'event',
          date: ev.date.slice(0, 10),
          days,
          timeSort: ev.time ?? '23:59',
          title: ev.title,
          sub: ev.time ? `${cat} · ${ev.time}` : cat,
          category: ev.category,
        });
      }
    }

    return entries.sort((a, b) => {
      if (a.days !== b.days) return a.days - b.days;
      return a.timeSort.localeCompare(b.timeSort);
    });
  }, [activeSubjects, events, agendaFilter]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const t = new Date();
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedDate(todayIso);
  };

  const handleDayContextMenu = (
    e: MouseEvent<HTMLButtonElement>,
    isoDate: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedDate(isoDate);
    setDayMenu({ open: true, isoDate, x: e.clientX, y: e.clientY });
  };

  const buildDayMenuItems = (): ContextMenuItem[] => {
    if (!dayMenu.open) return [];
    const targetDate = dayMenu.isoDate;
    return [
      {
        id: 'add-event',
        label: 'Registrar evento en esta fecha',
        icon: <CalendarPlus size={15} strokeWidth={1.75} />,
        onSelect: () => {
          setSelectedDate(targetDate);
          setEventModal({ open: true, mode: 'create', date: targetDate });
        },
      },
      {
        id: 'add-exam',
        label: 'Nuevo parcial en esta fecha',
        icon: <BookPlus size={15} strokeWidth={1.75} />,
        onSelect: () => onOpenNewSubjectForDate(targetDate),
      },
    ];
  };

  const handleConfirmDeleteEvent = async () => {
    if (!eventToDelete) return;
    const id = eventToDelete.id;
    setEventToDelete(null);
    await onDeleteEvent(id);
  };

  return (
    <section aria-labelledby="calendar-title">
      {/* Clean Human Header */}
      <div className="page-header">
        <div className="page-header-text">
          <h1 id="calendar-title" className="page-title">
            Calendario y agenda
          </h1>
          <p className="page-subtitle">
            {monthSummary.examsCount}{' '}
            {monthSummary.examsCount === 1 ? 'examen' : 'exámenes'} y{' '}
            {monthSummary.eventsCount}{' '}
            {monthSummary.eventsCount === 1 ? 'evento' : 'eventos'} este mes. Hacé
            clic derecho en cualquier día para agendar.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          data-tour="calendar-action"
          onClick={() =>
            setEventModal({ open: true, mode: 'create', date: selectedDate })
          }
        >
          <Plus size={15} strokeWidth={1.75} />
          <span>Nuevo evento</span>
        </button>
      </div>

      {/* Asymmetric 2-Column Layout (1fr Calendar Left + 360px Rail Right) */}
      <div className="calendar-tracker-grid">
        {/* LEFT COLUMN: Monthly Interactive Calendar */}
        <div className="surface-card calendar-card">
          <div className="calendar-nav">
            <h2 className="calendar-month-title">
              {formatMonthYear(viewYear, viewMonth)}
            </h2>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={goToday}
              >
                Hoy
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-icon-sm"
                onClick={goPrevMonth}
                aria-label="Mes anterior"
              >
                <ChevronLeft size={16} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-icon-sm"
                onClick={goNextMonth}
                aria-label="Mes siguiente"
              >
                <ChevronRight size={16} strokeWidth={1.75} />
              </button>
            </div>
          </div>

          <div className="calendar-weekdays" aria-hidden="true">
            {WEEKDAYS.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>

          <div className="calendar-days-grid">
            {calendarCells.map((cell) => {
              if (cell.day === null) {
                return <div key={cell.key} className="calendar-cell is-empty" />;
              }

              const dayExams = examsByDate.get(cell.key) ?? [];
              const dayEvents = eventsByDate.get(cell.key) ?? [];
              const totalCount = dayExams.length + dayEvents.length;
              const isToday = cell.key === todayIso;
              const isSelected = cell.key === selectedDate;

              // Build up to 3 visual mini bars (exams first, then events)
              const indicators: { id: string; className: string }[] = [
                ...dayExams.map((ex) => ({
                  id: `ex_${ex.id}`,
                  className: 'is-exam',
                })),
                ...dayEvents.map((ev) => ({
                  id: `ev_${ev.id}`,
                  className: `cat-${ev.category}`,
                })),
              ];

              return (
                <button
                  key={cell.key}
                  type="button"
                  className={`cal-day-btn ${totalCount > 0 ? 'has-items' : ''} ${
                    isToday ? 'is-today' : ''
                  } ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => setSelectedDate(cell.key)}
                  onContextMenu={(e) => handleDayContextMenu(e, cell.key)}
                  aria-pressed={isSelected}
                  aria-label={`${formatDatePickerDisplay(cell.key)}: ${
                    totalCount === 0
                      ? 'sin eventos'
                      : `${dayExams.length} exámenes y ${dayEvents.length} eventos`
                  }`}
                >
                  <div className="cal-day-top">
                    <span className="cal-day-number">{cell.day}</span>
                    {totalCount > 1 && (
                      <span className="cal-day-count">+{totalCount}</span>
                    )}
                  </div>

                  {indicators.length > 0 && (
                    <div className="cal-day-bars" aria-hidden="true">
                      {indicators.slice(0, 3).map((bar) => (
                        <span
                          key={bar.id}
                          className={`cal-mini-bar ${bar.className}`}
                        />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="calendar-legend-row">
            <div className="calendar-legend-items">
              <span className="calendar-legend-item">
                <span className="cat-dot is-exam" aria-hidden="true" />
                Parcial / Entrega
              </span>
              <span className="calendar-legend-item">
                <span className="cat-dot cat-estudio" aria-hidden="true" />
                Estudio
              </span>
              <span className="calendar-legend-item">
                <span className="cat-dot cat-repaso" aria-hidden="true" />
                Repaso
              </span>
              <span className="calendar-legend-item">
                <span className="cat-dot cat-personal" aria-hidden="true" />
                Personal
              </span>
            </div>
            <span>Clic derecho en un día para agendar</span>
          </div>
        </div>

        {/* RIGHT COLUMN (360px): Day Detail + Chronological Agenda */}
        <aside className="calendar-rail" aria-label="Detalle del día y agenda">
          {/* Top Panel: Detalle del día */}
          <div className="surface-card day-detail-card">
            <div className="card-header">
              <h2 className="card-title">Detalle del día</h2>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className="card-meta">
                  {formatDatePickerDisplay(selectedDate)}
                </span>
                <button
                  type="button"
                  className="btn btn-soft btn-icon-sm"
                  style={{ width: 26, height: 26, borderRadius: 999 }}
                  title="Agregar evento en esta fecha"
                  aria-label="Agregar evento en esta fecha"
                  onClick={() =>
                    setEventModal({
                      open: true,
                      mode: 'create',
                      date: selectedDate,
                    })
                  }
                >
                  <Plus size={13} strokeWidth={2} />
                </button>
              </div>
            </div>

            {!hasSelectedDayItems ? (
              <div className="day-detail-empty">
                <p className="day-detail-empty-text">
                  No hay eventos programados para el{' '}
                  <strong>{formatDayAndMonthLong(selectedDate)}</strong>
                </p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setEventModal({
                      open: true,
                      mode: 'create',
                      date: selectedDate,
                    })
                  }
                >
                  <Plus size={14} strokeWidth={1.75} />
                  <span>Agregar evento</span>
                </button>
              </div>
            ) : (
              <div className="day-detail-list">
                {/* Exams on selected day */}
                {selectedExams.map((subject) => {
                  const countdown = getCountdownInfo(subject.examDate);
                  const progress = getSubjectProgress(subject);
                  const pendingCount = progress.todo + progress.review;

                  return (
                    <div key={subject.id} className="day-item-card is-exam">
                      <div className="day-item-head">
                        <span className="day-item-title">{subject.name}</span>
                        <span
                          className={`countdown-pill urgency-${countdown.urgency}`}
                        >
                          {countdown.label}
                        </span>
                      </div>

                      <div className="progress-section" style={{ gap: 5 }}>
                        <div className="progress-header" style={{ fontSize: 12 }}>
                          <span className="mono-num">
                            {pendingCount}{' '}
                            {pendingCount === 1
                              ? 'tema pendiente'
                              : 'temas pendientes'}
                          </span>
                          <span className="progress-percent">
                            {progress.donePercent}%
                          </span>
                        </div>
                        <ProgressBar
                          percent={progress.donePercent}
                          ariaLabel={`Avance en ${subject.name}`}
                        />
                      </div>

                      <div className="day-item-footer">
                        <span className="cat-badge cat-entrega">
                          <span className="cat-dot is-exam" aria-hidden="true" />
                          Parcial
                        </span>
                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          style={{ padding: '4px 10px', fontSize: 12 }}
                          onClick={() => onSelectSubject(subject.id)}
                        >
                          <span>Abrir materia</span>
                          <ArrowRight size={13} strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* Personal / study events on selected day */}
                {selectedEvents.map((ev) => {
                  const linkedSubject = ev.subjectId
                    ? subjectById.get(ev.subjectId)
                    : undefined;

                  return (
                    <div
                      key={ev.id}
                      className={`day-item-card cat-${ev.category}`}
                    >
                      <div className="day-item-head">
                        <span className="day-item-title">{ev.title}</span>
                        {ev.time && (
                          <span className="block-chip">
                            <Clock size={11} strokeWidth={1.75} />
                            {ev.time}
                          </span>
                        )}
                      </div>

                      <div className="day-item-meta">
                        <span className={`cat-badge cat-${ev.category}`}>
                          <span
                            className={`cat-dot cat-${ev.category}`}
                            aria-hidden="true"
                          />
                          {CATEGORY_LABELS[ev.category]}
                        </span>
                        {linkedSubject && (
                          <span className="block-chip" style={{ fontFamily: 'var(--font-sans)' }}>
                            {linkedSubject.name}
                          </span>
                        )}
                      </div>

                      {ev.description && (
                        <p className="day-item-desc">{ev.description}</p>
                      )}

                      <div className="day-item-footer">
                        <span className="card-meta">Evento</span>
                        <div style={{ display: 'inline-flex', gap: 4 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon-sm"
                            style={{ width: 28, height: 28 }}
                            title="Editar evento"
                            aria-label={`Editar evento ${ev.title}`}
                            onClick={() =>
                              setEventModal({
                                open: true,
                                mode: 'edit',
                                event: ev,
                              })
                            }
                          >
                            <Pencil size={13} strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger-ghost btn-icon-sm"
                            style={{ width: 28, height: 28 }}
                            title="Eliminar evento"
                            aria-label={`Eliminar evento ${ev.title}`}
                            onClick={() => setEventToDelete(ev)}
                          >
                            <Trash2 size={13} strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottom Panel: Agenda próxima */}
          <div className="surface-card day-detail-card">
            <div className="card-header">
              <h2 className="card-title">Agenda cronológica</h2>
              <div
                className="segmented-control"
                role="tablist"
                aria-label="Filtrar agenda"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={agendaFilter === 'all'}
                  className={`segmented-btn segmented-btn-xs ${
                    agendaFilter === 'all' ? 'is-active' : ''
                  }`}
                  onClick={() => setAgendaFilter('all')}
                >
                  Todos
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={agendaFilter === 'exams'}
                  className={`segmented-btn segmented-btn-xs ${
                    agendaFilter === 'exams' ? 'is-active' : ''
                  }`}
                  onClick={() => setAgendaFilter('exams')}
                >
                  Exámenes
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={agendaFilter === 'events'}
                  className={`segmented-btn segmented-btn-xs ${
                    agendaFilter === 'events' ? 'is-active' : ''
                  }`}
                  onClick={() => setAgendaFilter('events')}
                >
                  Eventos
                </button>
              </div>
            </div>

            {agendaItems.length === 0 ? (
              <p className="page-subtitle">
                No hay elementos próximos para el filtro seleccionado.
              </p>
            ) : (
              <div className="agenda-compact-list">
                {agendaItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="upcoming-mini-row"
                    onClick={() => {
                      if (item.kind === 'exam') {
                        onSelectSubject(item.subjectId);
                      } else {
                        const d = parseLocalDate(item.date);
                        setSelectedDate(item.date);
                        setViewYear(d.getFullYear());
                        setViewMonth(d.getMonth());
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

      {dayMenu.open && (
        <ContextMenu
          x={dayMenu.x}
          y={dayMenu.y}
          items={buildDayMenuItems()}
          onClose={() => setDayMenu({ open: false })}
        />
      )}

      {eventModal.open && (
        <CalendarEventModal
          mode={eventModal.mode}
          initialDate={eventModal.mode === 'create' ? eventModal.date : undefined}
          initialEvent={eventModal.mode === 'edit' ? eventModal.event : undefined}
          subjects={subjects}
          onClose={() => setEventModal({ open: false })}
          onSubmit={async (data) => {
            if (eventModal.mode === 'create') {
              await onCreateEvent(data);
              setSelectedDate(data.date.slice(0, 10));
            } else {
              await onUpdateEvent(eventModal.event.id, data);
              setSelectedDate(data.date.slice(0, 10));
            }
          }}
        />
      )}

      {eventToDelete && (
        <ConfirmModal
          title="¿Eliminar este evento?"
          description={`Se quitará "${eventToDelete.title}" de tu calendario.`}
          confirmLabel="Sí, eliminar"
          onConfirm={() => void handleConfirmDeleteEvent()}
          onCancel={() => setEventToDelete(null)}
        />
      )}
    </section>
  );
}
