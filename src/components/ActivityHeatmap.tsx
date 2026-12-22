import { useMemo, useRef, useState, type CSSProperties } from 'react';
import type { SprintLog } from '../types/exam';
import { formatMinutesCompact, getLogDurationSeconds } from '../utils/dateUtils';

interface ActivityHeatmapProps {
  sprintLogs: SprintLog[];
}

type HeatmapMode = 'hours' | 'sprints';

interface DayCell {
  key: string;
  date: Date;
  inRange: boolean;
  seconds: number;
  sprints: number;
}

interface WeekColumn {
  weekIndex: number;
  monthLabel: string | null;
  days: DayCell[];
}

interface TooltipState {
  cell: DayCell;
  left: number;
  top: number;
}

const DAY_LABELS = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'];
const MONTH_LABELS = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

const HOURS_LEGEND = [
  { level: 0, label: '0' },
  { level: 1, label: '15m' },
  { level: 2, label: '45m' },
  { level: 3, label: '1.5h' },
  { level: 4, label: '3h+' },
];

const SPRINTS_LEGEND = [
  { level: 0, label: '0' },
  { level: 1, label: '1' },
  { level: 2, label: '2' },
  { level: 3, label: '3' },
  { level: 4, label: '4+' },
];

function toLocalDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getIntensityLevel(cell: DayCell, mode: HeatmapMode): 0 | 1 | 2 | 3 | 4 {
  if (mode === 'hours') {
    const mins = cell.seconds / 60;
    if (mins <= 0) return 0;
    if (mins < 30) return 1;
    if (mins < 75) return 2;
    if (mins < 150) return 3;
    return 4;
  }

  if (cell.sprints <= 0) return 0;
  if (cell.sprints === 1) return 1;
  if (cell.sprints === 2) return 2;
  if (cell.sprints === 3) return 3;
  return 4;
}

function formatTooltipDate(date: Date): string {
  const formatted = new Intl.DateTimeFormat('es-AR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function ActivityHeatmap({ sprintLogs }: ActivityHeatmapProps) {
  const [mode, setMode] = useState<HeatmapMode>('hours');
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const weeks = useMemo(() => {
    const dailyTotals = new Map<string, { seconds: number; sprints: number }>();

    for (const log of sprintLogs) {
      const logDate = new Date(log.completedAt);
      if (Number.isNaN(logDate.getTime())) continue;
      const key = toLocalDayKey(logDate);
      const existing = dailyTotals.get(key) ?? { seconds: 0, sprints: 0 };
      existing.seconds += getLogDurationSeconds(log);
      if (log.countsAsSprint !== false) {
        existing.sprints += 1;
      }
      dailyTotals.set(key, existing);
    }

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const rangeStart = new Date(today);
    rangeStart.setDate(today.getDate() - 59); // Last 60 days inclusive

    // Align grid start to Sunday (0) and end to Saturday (6)
    const gridStart = new Date(rangeStart);
    gridStart.setDate(rangeStart.getDate() - rangeStart.getDay());

    const gridEnd = new Date(today);
    gridEnd.setDate(today.getDate() + (6 - today.getDay()));

    const columns: WeekColumn[] = [];
    const cursor = new Date(gridStart);
    let weekIdx = 0;
    let lastLabeledMonth = -1;
    let lastLabelCol = -3;

    while (cursor <= gridEnd) {
      const days: DayCell[] = [];
      let monthForColumn: string | null = null;

      for (let dow = 0; dow < 7; dow++) {
        const current = new Date(cursor);
        const key = toLocalDayKey(current);
        const inRange = current >= rangeStart && current <= today;
        const stats = dailyTotals.get(key) ?? { seconds: 0, sprints: 0 };

        if (inRange) {
          const m = current.getMonth();
          if (current.getDate() === 1 && m !== lastLabeledMonth && weekIdx - lastLabelCol >= 2) {
            monthForColumn = MONTH_LABELS[m];
            lastLabeledMonth = m;
            lastLabelCol = weekIdx;
          } else if (weekIdx === 0 && lastLabeledMonth === -1) {
            monthForColumn = MONTH_LABELS[m];
            lastLabeledMonth = m;
            lastLabelCol = weekIdx;
          }
        }

        days.push({
          key,
          date: current,
          inRange,
          seconds: inRange ? stats.seconds : 0,
          sprints: inRange ? stats.sprints : 0,
        });

        cursor.setDate(cursor.getDate() + 1);
      }

      columns.push({
        weekIndex: weekIdx,
        monthLabel: monthForColumn,
        days,
      });
      weekIdx += 1;
    }

    return columns;
  }, [sprintLogs]);

  const handleCellEnter = (cell: DayCell, target: HTMLButtonElement) => {
    if (!cardRef.current) return;
    const cardRect = cardRef.current.getBoundingClientRect();
    const cellRect = target.getBoundingClientRect();

    const rawLeft = cellRect.left - cardRect.left + cellRect.width / 2;
    const clampedLeft = Math.min(
      Math.max(rawLeft, 78),
      Math.max(78, cardRect.width - 78)
    );
    const top = cellRect.top - cardRect.top - 8;

    setTooltip({ cell, left: clampedLeft, top });
  };

  const legend = mode === 'hours' ? HOURS_LEGEND : SPRINTS_LEGEND;
  const gridStyle = { '--week-cols': weeks.length } as CSSProperties;

  return (
    <div
      ref={cardRef}
      className="surface-card heatmap-card"
      onMouseLeave={() => setTooltip(null)}
    >
      <div className="heatmap-header">
        <div>
          <h2 className="card-title">Actividad de estudio</h2>
          <span className="card-meta">Últimos 60 días</span>
        </div>

        <div
          className="segmented-control"
          role="tablist"
          aria-label="Métrica del mapa de calor"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'hours'}
            className={`segmented-btn segmented-btn-xs ${
              mode === 'hours' ? 'is-active' : ''
            }`}
            onClick={() => setMode('hours')}
          >
            Horas
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'sprints'}
            className={`segmented-btn segmented-btn-xs ${
              mode === 'sprints' ? 'is-active' : ''
            }`}
            onClick={() => setMode('sprints')}
          >
            Sprints
          </button>
        </div>
      </div>

      {/* Responsive full-width 60-day grid (zero wasted gap on right) */}
      <div className="heatmap-board-grid" style={gridStyle}>
        <div className="heatmap-day-col" aria-hidden="true">
          <span className="heatmap-month-spacer" />
          <div className="heatmap-day-rows">
            {DAY_LABELS.map((label) => (
              <span key={label} className="heatmap-day-label">
                {label}
              </span>
            ))}
          </div>
        </div>

        <div className="heatmap-weeks-area">
          <div className="heatmap-months-row" aria-hidden="true">
            {weeks.map((week) => (
              <span key={week.weekIndex} className="heatmap-month-label">
                {week.monthLabel ?? ''}
              </span>
            ))}
          </div>

          <div
            className="heatmap-cells-grid"
            role="grid"
            aria-label="Mapa de calor de los últimos 60 días"
          >
            {weeks.map((week) => (
              <div key={week.weekIndex} className="heatmap-week-cells">
                {week.days.map((cell) => {
                  if (!cell.inRange) {
                    return (
                      <span
                        key={cell.key}
                        className="heatmap-cell is-outside"
                        aria-hidden="true"
                      />
                    );
                  }

                  const level = getIntensityLevel(cell, mode);
                  const valueText =
                    mode === 'hours'
                      ? cell.seconds > 0
                        ? formatMinutesCompact(cell.seconds)
                        : 'Sin actividad'
                      : cell.sprints === 1
                      ? '1 sprint'
                      : `${cell.sprints} sprints`;

                  return (
                    <button
                      key={cell.key}
                      type="button"
                      className={`heatmap-cell level-${level}`}
                      aria-label={`${formatTooltipDate(cell.date)}: ${valueText}`}
                      onMouseEnter={(e) => handleCellEnter(cell, e.currentTarget)}
                      onFocus={(e) => handleCellEnter(cell, e.currentTarget)}
                      onBlur={() => setTooltip(null)}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Compact Legend */}
      <div className="heatmap-footer">
        <div className="heatmap-legend" aria-label="Leyenda de intensidad">
          {legend.map((item) => (
            <span key={item.level} className="heatmap-legend-item">
              <span
                className={`heatmap-legend-swatch level-${item.level}`}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Floating Cozy Tooltip */}
      {tooltip && (
        <div
          className="heatmap-tooltip"
          style={{ left: tooltip.left, top: tooltip.top }}
          role="tooltip"
        >
          <span className="heatmap-tooltip-date">
            {formatTooltipDate(tooltip.cell.date)}
          </span>
          <span className="heatmap-tooltip-value">
            {mode === 'hours'
              ? tooltip.cell.seconds > 0
                ? formatMinutesCompact(tooltip.cell.seconds)
                : 'Sin actividad'
              : `${tooltip.cell.sprints} ${
                  tooltip.cell.sprints === 1 ? 'sprint' : 'sprints'
                }`}
          </span>
          {mode === 'hours' && tooltip.cell.sprints > 0 && (
            <span className="heatmap-tooltip-sub">
              {tooltip.cell.sprints}{' '}
              {tooltip.cell.sprints === 1 ? 'sprint' : 'sprints'}
            </span>
          )}
          {mode === 'sprints' && tooltip.cell.seconds > 0 && (
            <span className="heatmap-tooltip-sub">
              {formatMinutesCompact(tooltip.cell.seconds)} de foco
            </span>
          )}
        </div>
      )}
    </div>
  );
}
