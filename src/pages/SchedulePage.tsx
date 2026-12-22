import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Clock, MapPin, Plus } from 'lucide-react';
import { ScheduleBlockModal } from '../components/ScheduleBlockModal';
import { resolveBroteaColorId } from '../constants/palette';
import type { Subject } from '../types/exam';
import {
  findOverlappingBlock,
  formatMinutesHHMM,
  getTodayScheduleDay,
  SCHEDULE_DAYS,
  SCHEDULE_DRAG_SNAP_MINUTES,
  SCHEDULE_END_MINUTES,
  SCHEDULE_START_MINUTES,
  SCHEDULE_STEP_MINUTES,
  type CreateScheduleBlockInput,
  type ScheduleBlock,
  type ScheduleDayOfWeek,
} from '../types/schedule';
import { formatMinutesHuman } from '../utils/dateUtils';

interface SchedulePageProps {
  blocks: ScheduleBlock[];
  subjects: Subject[];
  isLoading: boolean;
  onCreateBlock: (input: CreateScheduleBlockInput) => Promise<void>;
  onUpdateBlock: (blockId: string, input: CreateScheduleBlockInput) => Promise<void>;
  onDeleteBlock: (blockId: string) => Promise<void>;
}

type ModalState =
  | { open: false }
  | {
      open: true;
      mode: 'create';
      initialDay: ScheduleDayOfWeek;
      initialStartMinutes: number;
    }
  | { open: true; mode: 'edit'; block: ScheduleBlock };

interface ActivePointerSession {
  block: ScheduleBlock;
  pointerId: number;
  pointerType: string;
  viewMode: 'desktop' | 'mobile';
  canDrag: boolean;
  startClientX: number;
  startClientY: number;
  origDay: ScheduleDayOfWeek;
  origStartMinutes: number;
  durationMinutes: number;
  currentDay: ScheduleDayOfWeek;
  currentStartMinutes: number;
  hasMoved: boolean;
  isColliding: boolean;
  longPressFired: boolean;
}

const START_HOUR = 7;
const END_HOUR = 23;
const TOTAL_HOURS = END_HOUR - START_HOUR; // 16 hours (07:00 to 23:00)
const HOUR_HEIGHT_PX = 56;
const GRID_TOTAL_HEIGHT_PX = TOTAL_HOURS * HOUR_HEIGHT_PX;
const LONG_PRESS_MS = 450;
const DRAG_THRESHOLD_PX = 6;
const LONG_PRESS_CANCEL_PX = 8;

const HOUR_MARKS = Array.from({ length: TOTAL_HOURS + 1 }, (_, idx) => START_HOUR + idx);

function getCurrentMinutesOfDay(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export function SchedulePage({
  blocks,
  subjects,
  isLoading,
  onCreateBlock,
  onUpdateBlock,
  onDeleteBlock,
}: SchedulePageProps) {
  const todayDay = getTodayScheduleDay();
  const [selectedMobileDay, setSelectedMobileDay] =
    useState<ScheduleDayOfWeek>(todayDay);
  const [nowMinutes, setNowMinutes] = useState<number>(getCurrentMinutesOfDay);
  const [modal, setModal] = useState<ModalState>({ open: false });
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [dragPreview, setDragPreview] = useState<{
    blockId: string;
    dayOfWeek: ScheduleDayOfWeek;
    startMinutes: number;
    endMinutes: number;
    isColliding: boolean;
  } | null>(null);

  const desktopColumnsRef = useRef<HTMLDivElement | null>(null);
  const blocksRef = useRef<ScheduleBlock[]>(blocks);
  blocksRef.current = blocks;

  const sessionRef = useRef<ActivePointerSession | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const suppressTrackClickRef = useRef<boolean>(false);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  // Update live clock indicator every minute
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMinutes(getCurrentMinutesOfDay());
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  // Clear selection on outside click/tap or Escape
  useEffect(() => {
    if (!selectedBlockId) return;

    const handleDocPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const barEl = target.closest<HTMLElement>('[data-schedule-bar-id]');
      if (barEl && barEl.dataset.scheduleBarId === selectedBlockId) {
        return;
      }
      // If user clicked outside the selected bar, clear selection and suppress immediate empty-track create
      suppressTrackClickRef.current = true;
      window.setTimeout(() => {
        suppressTrackClickRef.current = false;
      }, 120);
      setSelectedBlockId(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearLongPressTimer();
        sessionRef.current = null;
        setDragPreview(null);
        setSelectedBlockId(null);
      }
    };

    document.addEventListener('pointerdown', handleDocPointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleDocPointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedBlockId, clearLongPressTimer]);

  // Clear selection if selected block was deleted
  useEffect(() => {
    if (selectedBlockId && !blocks.some((b) => b.id === selectedBlockId)) {
      setSelectedBlockId(null);
    }
  }, [blocks, selectedBlockId]);

  const openEditModal = useCallback(
    (block: ScheduleBlock) => {
      clearLongPressTimer();
      sessionRef.current = null;
      setDragPreview(null);
      setSelectedBlockId(null);
      setModal({ open: true, mode: 'edit', block });
    },
    [clearLongPressTimer]
  );

  // Global window pointer listeners for smooth cross-column desktop drag & touch drag
  useEffect(() => {
    const handleWindowPointerMove = (e: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || e.pointerId !== session.pointerId || session.longPressFired) {
        return;
      }

      const dx = e.clientX - session.startClientX;
      const dy = e.clientY - session.startClientY;
      const dist = Math.hypot(dx, dy);

      if (dist > LONG_PRESS_CANCEL_PX) {
        clearLongPressTimer();
      }

      if (!session.canDrag) {
        return;
      }

      if (!session.hasMoved && dist < DRAG_THRESHOLD_PX) {
        return;
      }

      session.hasMoved = true;

      // Vertical time snap (every 5 minutes within 07:00..23:00)
      const deltaMinutes = (dy / HOUR_HEIGHT_PX) * 60;
      const rawStart = session.origStartMinutes + deltaMinutes;
      const snappedStart =
        Math.round(rawStart / SCHEDULE_DRAG_SNAP_MINUTES) *
        SCHEDULE_DRAG_SNAP_MINUTES;
      const maxStart = SCHEDULE_END_MINUTES - session.durationMinutes;
      const clampedStart = Math.max(
        SCHEDULE_START_MINUTES,
        Math.min(maxStart, snappedStart)
      );

      // Horizontal day change on desktop
      let nextDay = session.origDay;
      if (session.viewMode === 'desktop' && desktopColumnsRef.current) {
        const rect = desktopColumnsRef.current.getBoundingClientRect();
        if (rect.width > 0) {
          const ratio = (e.clientX - rect.left) / rect.width;
          const colIdx = Math.max(0, Math.min(6, Math.floor(ratio * 7)));
          nextDay = colIdx as ScheduleDayOfWeek;
        }
      }

      const nextEnd = clampedStart + session.durationMinutes;
      const colliding = Boolean(
        findOverlappingBlock(
          { dayOfWeek: nextDay, startMinutes: clampedStart, endMinutes: nextEnd },
          blocksRef.current,
          session.block.id
        )
      );

      session.currentDay = nextDay;
      session.currentStartMinutes = clampedStart;
      session.isColliding = colliding;

      setDragPreview({
        blockId: session.block.id,
        dayOfWeek: nextDay,
        startMinutes: clampedStart,
        endMinutes: nextEnd,
        isColliding: colliding,
      });
    };

    const finishPointerSession = (e: PointerEvent, cancelled: boolean) => {
      const session = sessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      clearLongPressTimer();
      sessionRef.current = null;
      setDragPreview(null);

      if (session.longPressFired) {
        return;
      }

      if (cancelled) {
        return;
      }

      if (session.hasMoved) {
        suppressTrackClickRef.current = true;
        window.setTimeout(() => {
          suppressTrackClickRef.current = false;
        }, 120);

        const changed =
          session.currentDay !== session.origDay ||
          session.currentStartMinutes !== session.origStartMinutes;

        if (!session.isColliding && changed) {
          void onUpdateBlock(session.block.id, {
            title: session.block.title,
            subtitle: session.block.subtitle,
            color: session.block.color,
            dayOfWeek: session.currentDay,
            startMinutes: session.currentStartMinutes,
            endMinutes: session.currentStartMinutes + session.durationMinutes,
          });
        }
      } else {
        // Quick tap/click without moving -> ensure block stays selected & backlit
        const dx = e.clientX - session.startClientX;
        const dy = e.clientY - session.startClientY;
        if (Math.hypot(dx, dy) <= LONG_PRESS_CANCEL_PX) {
          setSelectedBlockId(session.block.id);
        }
      }
    };

    const handleUp = (e: PointerEvent) => finishPointerSession(e, false);
    const handleCancel = (e: PointerEvent) => finishPointerSession(e, true);

    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleCancel);
    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleCancel);
    };
  }, [clearLongPressTimer, onUpdateBlock]);

  useEffect(() => {
    return () => {
      clearLongPressTimer();
    };
  }, [clearLongPressTimer]);

  const activeSubjects = useMemo(
    () => subjects.filter((s) => !s.archived),
    [subjects]
  );

  // Build blocks by day, placing the actively dragged block into its live preview day
  const blocksByDay = useMemo(() => {
    const map = new Map<ScheduleDayOfWeek, ScheduleBlock[]>();
    for (const d of SCHEDULE_DAYS) {
      map.set(d.day, []);
    }
    for (const block of blocks) {
      const targetDay =
        dragPreview && dragPreview.blockId === block.id
          ? dragPreview.dayOfWeek
          : block.dayOfWeek;
      const list = map.get(targetDay);
      if (list) list.push(block);
    }
    return map;
  }, [blocks, dragPreview]);

  const totalWeeklyMinutes = useMemo(
    () =>
      blocks.reduce((acc, b) => acc + Math.max(0, b.endMinutes - b.startMinutes), 0),
    [blocks]
  );

  const showNowLine =
    nowMinutes >= SCHEDULE_START_MINUTES && nowMinutes <= SCHEDULE_END_MINUTES;
  const nowLineTopPx =
    ((nowMinutes - SCHEDULE_START_MINUTES) / 60) * HOUR_HEIGHT_PX;

  const handleEmptyTrackClick = (
    e: MouseEvent<HTMLDivElement>,
    day: ScheduleDayOfWeek
  ) => {
    if (suppressTrackClickRef.current) return;
    if (selectedBlockId !== null) {
      setSelectedBlockId(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const relY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    const rawMinutes = SCHEDULE_START_MINUTES + (relY / HOUR_HEIGHT_PX) * 60;
    const snapped =
      Math.floor((rawMinutes - SCHEDULE_START_MINUTES) / SCHEDULE_STEP_MINUTES) *
        SCHEDULE_STEP_MINUTES +
      SCHEDULE_START_MINUTES;
    const clampedStart = Math.max(
      SCHEDULE_START_MINUTES,
      Math.min(SCHEDULE_END_MINUTES - SCHEDULE_STEP_MINUTES, snapped)
    );

    setModal({
      open: true,
      mode: 'create',
      initialDay: day,
      initialStartMinutes: clampedStart,
    });
  };

  const handleBarPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    block: ScheduleBlock,
    viewMode: 'desktop' | 'mobile'
  ) => {
    // Ignore right-click (handled by onContextMenu)
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.stopPropagation();

    const isTouch = e.pointerType === 'touch';
    const isAlreadySelected = selectedBlockId === block.id;

    // On desktop mouse: select immediately & allow direct drag; on touch: drag only when already selected (so scrolling still works on unselected bars)
    const canDrag = !isTouch || isAlreadySelected;

    if (!isTouch) {
      setSelectedBlockId(block.id);
    }

    const duration = Math.max(15, block.endMinutes - block.startMinutes);
    sessionRef.current = {
      block,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      viewMode,
      canDrag,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origDay: block.dayOfWeek,
      origStartMinutes: block.startMinutes,
      durationMinutes: duration,
      currentDay: block.dayOfWeek,
      currentStartMinutes: block.startMinutes,
      hasMoved: false,
      isColliding: false,
      longPressFired: false,
    };

    // Long-press (~450ms) on touch opens the edit/delete modal
    clearLongPressTimer();
    if (isTouch) {
      longPressTimerRef.current = window.setTimeout(() => {
        const active = sessionRef.current;
        if (!active || active.block.id !== block.id || active.hasMoved) return;
        active.longPressFired = true;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(14);
        }
        openEditModal(block);
      }, LONG_PRESS_MS);
    }
  };

  const renderGhostPlaceholder = (day: ScheduleDayOfWeek) => {
    if (!dragPreview) return null;
    const orig = blocks.find((b) => b.id === dragPreview.blockId);
    if (!orig || orig.dayOfWeek !== day) return null;

    const topPx =
      ((orig.startMinutes - SCHEDULE_START_MINUTES) / 60) * HOUR_HEIGHT_PX;
    const heightPx = Math.max(
      20,
      ((orig.endMinutes - orig.startMinutes) / 60) * HOUR_HEIGHT_PX - 2
    );

    return (
      <div
        className="schedule-bar-ghost"
        style={{ top: `${topPx + 1}px`, height: `${heightPx}px` }}
        aria-hidden="true"
      />
    );
  };

  const renderBlockBar = (
    block: ScheduleBlock,
    viewMode: 'desktop' | 'mobile'
  ) => {
    const isBeingDragged = dragPreview?.blockId === block.id;
    const isSelected = selectedBlockId === block.id || isBeingDragged;
    const isColliding = Boolean(isBeingDragged && dragPreview?.isColliding);

    const effectiveStart = isBeingDragged
      ? dragPreview!.startMinutes
      : block.startMinutes;
    const effectiveEnd = isBeingDragged
      ? dragPreview!.endMinutes
      : block.endMinutes;
    const duration = effectiveEnd - effectiveStart;

    const topPx =
      ((effectiveStart - SCHEDULE_START_MINUTES) / 60) * HOUR_HEIGHT_PX;
    const rawHeightPx = (duration / 60) * HOUR_HEIGHT_PX;
    const heightPx = Math.max(20, rawHeightPx - 2);

    const isShort = duration <= 35;
    const isCompact = duration <= 60;
    const timeLabel = `${formatMinutesHHMM(effectiveStart)}–${formatMinutesHHMM(
      effectiveEnd
    )}`;

    const colorId = resolveBroteaColorId(block.color);

    return (
      <button
        key={block.id}
        type="button"
        data-schedule-bar-id={block.id}
        className={[
          'schedule-bar',
          `sch-${colorId}`,
          isShort ? 'is-short' : isCompact ? 'is-compact' : '',
          isSelected ? 'is-selected' : '',
          isBeingDragged ? 'is-dragging' : '',
          isColliding ? 'is-colliding' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={{ top: `${topPx + 1}px`, height: `${heightPx}px` }}
        onPointerDown={(e) => handleBarPointerDown(e, block, viewMode)}
        onClick={(e) => {
          e.stopPropagation();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          openEditModal(block);
        }}
        aria-pressed={isSelected}
        title={`${block.title} · ${timeLabel}${
          block.subtitle ? ` · ${block.subtitle}` : ''
        } (Click derecho para editar)`}
      >
        <div className="schedule-bar-head">
          <span className="schedule-bar-title">{block.title}</span>
          <span className="schedule-bar-time mono-num">{timeLabel}</span>
        </div>
        {block.subtitle && !isShort && (
          <span className="schedule-bar-sub">
            <MapPin size={11} strokeWidth={1.85} aria-hidden="true" />
            <span>{block.subtitle}</span>
          </span>
        )}
      </button>
    );
  };

  const mobileDayBlocks = blocksByDay.get(selectedMobileDay) ?? [];
  const selectedDayInfo =
    SCHEDULE_DAYS.find((d) => d.day === selectedMobileDay) ?? SCHEDULE_DAYS[0];

  return (
    <section className="principal-surface" aria-labelledby="schedule-page-title">
      <div className="page-header page-header-mobile-action">
        <div className="page-header-text mobile-hidden">
          <h1 id="schedule-page-title" className="page-title">
            Horario
          </h1>
          <p className="page-subtitle">
            {blocks.length === 0
              ? 'Organizá tu cursada y tus bloques fijos de lunes a domingo (07:00 a 23:00).'
              : `${formatMinutesHuman(totalWeeklyMinutes)} semanales en ${
                  blocks.length
                } ${blocks.length === 1 ? 'bloque' : 'bloques'}.`}
          </p>
          <p className="schedule-hint">
            Tocá un bloque para moverlo · Click derecho o mantené apretado para editar
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          data-tour="new-schedule-block"
          onClick={() =>
            setModal({
              open: true,
              mode: 'create',
              initialDay: selectedMobileDay,
              initialStartMinutes: 9 * 60,
            })
          }
        >
          <Plus size={15} strokeWidth={1.75} />
          <span>Agregar bloque</span>
        </button>
      </div>

      {isLoading ? (
        <div className="surface-card empty-state">
          <p className="page-subtitle">Cargando tu horario semanal...</p>
        </div>
      ) : (
        <>
          {/* DESKTOP: 7-Column Weekly Grid (07:00 - 23:00) */}
          <div className="surface-card schedule-desktop-card">
            <div className="schedule-week-header">
              <div className="schedule-axis-corner" aria-hidden="true">
                <Clock size={14} strokeWidth={1.8} />
              </div>
              {SCHEDULE_DAYS.map((d) => {
                const isToday = d.day === todayDay;
                const count = (blocksByDay.get(d.day) ?? []).length;
                return (
                  <div
                    key={d.day}
                    className={`schedule-day-col-head ${isToday ? 'is-today' : ''}`}
                  >
                    <span className="schedule-day-name">{d.label}</span>
                    {isToday ? (
                      <span className="schedule-today-chip">Hoy</span>
                    ) : count > 0 ? (
                      <span className="schedule-day-count mono-num">{count}</span>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="schedule-week-scroll">
              <div
                className="schedule-week-body"
                style={{ height: `${GRID_TOTAL_HEIGHT_PX + 16}px` }}
              >
                {/* Left Time Axis */}
                <div
                  className="schedule-time-axis"
                  style={{ height: `${GRID_TOTAL_HEIGHT_PX}px` }}
                  aria-hidden="true"
                >
                  {HOUR_MARKS.map((hour, idx) => (
                    <span
                      key={hour}
                      className="schedule-hour-label mono-num"
                      style={{ top: `${idx * HOUR_HEIGHT_PX}px` }}
                    >
                      {`${String(hour).padStart(2, '0')}:00`}
                    </span>
                  ))}
                </div>

                {/* 7 Day Columns */}
                <div
                  ref={desktopColumnsRef}
                  className="schedule-columns-grid"
                  style={{ height: `${GRID_TOTAL_HEIGHT_PX}px` }}
                >
                  {SCHEDULE_DAYS.map((d) => {
                    const isToday = d.day === todayDay;
                    const dayBlocks = blocksByDay.get(d.day) ?? [];
                    return (
                      <div
                        key={d.day}
                        className={`schedule-day-track ${isToday ? 'is-today' : ''}`}
                        onClick={(e) => handleEmptyTrackClick(e, d.day)}
                        role="region"
                        aria-label={`Horario del ${d.label}`}
                      >
                        {Array.from({ length: TOTAL_HOURS }, (_, idx) => (
                          <div
                            key={idx}
                            className="schedule-hour-slot"
                            style={{ height: `${HOUR_HEIGHT_PX}px` }}
                          />
                        ))}

                        {isToday && showNowLine && (
                          <div
                            className="schedule-now-line"
                            style={{ top: `${nowLineTopPx}px` }}
                            aria-label={`Hora actual: ${formatMinutesHHMM(nowMinutes)}`}
                          >
                            <span className="schedule-now-dot" aria-hidden="true" />
                          </div>
                        )}

                        {renderGhostPlaceholder(d.day)}
                        {dayBlocks.map((block) => renderBlockBar(block, 'desktop'))}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* MOBILE: Day Pills + Single-Day Vertical Timeline */}
          <div className="schedule-mobile-view">
            <div
              className="schedule-mobile-days"
              role="tablist"
              aria-label="Seleccionar día de la semana"
            >
              {SCHEDULE_DAYS.map((d) => {
                const isSelected = d.day === selectedMobileDay;
                const isToday = d.day === todayDay;
                const hasBlocks = (blocksByDay.get(d.day) ?? []).length > 0;
                return (
                  <button
                    key={d.day}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`schedule-mobile-day-pill ${
                      isSelected ? 'is-active' : ''
                    } ${isToday ? 'is-today' : ''}`}
                    onClick={() => {
                      setSelectedBlockId(null);
                      setSelectedMobileDay(d.day);
                    }}
                  >
                    <span>{d.short}</span>
                    {hasBlocks && (
                      <span
                        className="schedule-mobile-day-dot"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="surface-card schedule-mobile-card">
              <div className="schedule-mobile-card-head">
                <span className="card-title">
                  {selectedDayInfo.label}
                  {selectedMobileDay === todayDay && (
                    <span className="schedule-today-chip" style={{ marginLeft: 8 }}>
                      Hoy
                    </span>
                  )}
                </span>
                <span className="card-meta">
                  {mobileDayBlocks.length === 0
                    ? 'Día libre'
                    : `${mobileDayBlocks.length} ${
                        mobileDayBlocks.length === 1 ? 'bloque' : 'bloques'
                      }`}
                </span>
              </div>

              <div
                className="schedule-mobile-body"
                style={{ height: `${GRID_TOTAL_HEIGHT_PX + 16}px` }}
              >
                <div
                  className="schedule-time-axis"
                  style={{ height: `${GRID_TOTAL_HEIGHT_PX}px` }}
                  aria-hidden="true"
                >
                  {HOUR_MARKS.map((hour, idx) => (
                    <span
                      key={hour}
                      className="schedule-hour-label mono-num"
                      style={{ top: `${idx * HOUR_HEIGHT_PX}px` }}
                    >
                      {`${String(hour).padStart(2, '0')}:00`}
                    </span>
                  ))}
                </div>

                <div
                  className={`schedule-day-track is-mobile ${
                    selectedMobileDay === todayDay ? 'is-today' : ''
                  }`}
                  style={{ height: `${GRID_TOTAL_HEIGHT_PX}px` }}
                  onClick={(e) => handleEmptyTrackClick(e, selectedMobileDay)}
                  role="region"
                  aria-label={`Horario del ${selectedDayInfo.label}`}
                >
                  {Array.from({ length: TOTAL_HOURS }, (_, idx) => (
                    <div
                      key={idx}
                      className="schedule-hour-slot"
                      style={{ height: `${HOUR_HEIGHT_PX}px` }}
                    />
                  ))}

                  {selectedMobileDay === todayDay && showNowLine && (
                    <div
                      className="schedule-now-line"
                      style={{ top: `${nowLineTopPx}px` }}
                      aria-label={`Hora actual: ${formatMinutesHHMM(nowMinutes)}`}
                    >
                      <span className="schedule-now-dot" aria-hidden="true" />
                    </div>
                  )}

                  {renderGhostPlaceholder(selectedMobileDay)}
                  {mobileDayBlocks.map((block) => renderBlockBar(block, 'mobile'))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {modal.open && (
        <ScheduleBlockModal
          mode={modal.mode}
          initialBlock={modal.mode === 'edit' ? modal.block : undefined}
          initialDay={modal.mode === 'create' ? modal.initialDay : undefined}
          initialStartMinutes={
            modal.mode === 'create' ? modal.initialStartMinutes : undefined
          }
          existingBlocks={blocks}
          activeSubjects={activeSubjects}
          onClose={() => setModal({ open: false })}
          onSubmit={async (input) => {
            if (modal.mode === 'create') {
              await onCreateBlock(input);
            } else {
              await onUpdateBlock(modal.block.id, input);
            }
          }}
          onDelete={
            modal.mode === 'edit'
              ? async (blockId) => {
                  await onDeleteBlock(blockId);
                }
              : undefined
          }
        />
      )}
    </section>
  );
}
