import { useMemo } from 'react';
import { Flame } from 'lucide-react';
import { ActivityHeatmap } from '../components/ActivityHeatmap';
import { ProgressBar } from '../components/ProgressBar';
import type { SprintLog, Subject } from '../types/exam';
import {
  computeStudyStreaks,
  formatExamDateShort,
  formatMinutesCompact,
  getCountdownInfo,
  getLogDurationSeconds,
  getSubjectAccentTone,
  getSubjectProgress,
  parseLocalDate,
} from '../utils/dateUtils';

interface StatsPageProps {
  subjects: Subject[];
  sprintLogs: SprintLog[];
  onSelectSubject: (subjectId: string) => void;
}

function toDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

export function StatsPage({
  subjects,
  sprintLogs,
  onSelectSubject,
}: StatsPageProps) {
  // Filter out orphan logs whose subject_id is null or not linked to any existing (active or archived) subject
  const validSprintLogs = useMemo(() => {
    const existingSubjectIds = new Set(subjects.map((s) => s.id));
    return sprintLogs.filter(
      (log) => Boolean(log.subjectId) && existingSubjectIds.has(log.subjectId)
    );
  }, [subjects, sprintLogs]);

  const analytics = useMemo(() => {
    const totalSeconds = validSprintLogs.reduce(
      (sum, log) => sum + getLogDurationSeconds(log),
      0
    );

    const totalSprints = subjects.reduce(
      (sum, s) => sum + s.topics.reduce((tSum, t) => tSum + t.sprintsCount, 0),
      0
    );

    let todoCount = 0;
    let reviewCount = 0;
    let doneCount = 0;
    for (const subject of subjects) {
      for (const topic of subject.topics) {
        if (topic.status === 'todo') todoCount += 1;
        else if (topic.status === 'review') reviewCount += 1;
        else if (topic.status === 'done') doneCount += 1;
      }
    }

    const totalTopics = todoCount + reviewCount + doneCount;
    const donePercent = totalTopics > 0 ? Math.round((doneCount / totalTopics) * 100) : 0;
    const reviewPercent =
      totalTopics > 0 ? Math.round((reviewCount / totalTopics) * 100) : 0;
    const todoPercent = totalTopics > 0 ? Math.round((todoCount / totalTopics) * 100) : 0;

    // Group seconds by day & by subject
    const secondsByDay = new Map<string, number>();
    const secondsBySubject = new Map<string, number>();

    const todayKey = toDayKey(new Date());
    let todaySeconds = 0;
    let todaySprints = 0;

    for (const log of validSprintLogs) {
      const secs = getLogDurationSeconds(log);
      secondsBySubject.set(
        log.subjectId,
        (secondsBySubject.get(log.subjectId) ?? 0) + secs
      );

      const d = new Date(log.completedAt);
      if (!Number.isNaN(d.getTime())) {
        const key = toDayKey(d);
        secondsByDay.set(key, (secondsByDay.get(key) ?? 0) + secs);
        if (key === todayKey) {
          todaySeconds += secs;
          if (log.countsAsSprint !== false) todaySprints += 1;
        }
      }
    }

    // Most productive day
    let bestDayKey: string | null = null;
    let bestDaySeconds = 0;
    for (const [key, secs] of secondsByDay.entries()) {
      if (secs > bestDaySeconds) {
        bestDaySeconds = secs;
        bestDayKey = key;
      }
    }

    // Most studied subject
    let topSubject: Subject | null = null;
    let topSubjectSeconds = 0;
    for (const subject of subjects) {
      const secs = secondsBySubject.get(subject.id) ?? 0;
      if (secs > topSubjectSeconds) {
        topSubjectSeconds = secs;
        topSubject = subject;
      }
    }

    const streaks = computeStudyStreaks(validSprintLogs);
    const activeDaysTotal = Math.max(1, secondsByDay.size);
    const avgSecondsPerActiveDay =
      secondsByDay.size > 0 ? Math.round(totalSeconds / activeDaysTotal) : 0;
    const avgSecondsPerSprint =
      totalSprints > 0 ? Math.round(totalSeconds / totalSprints) : 0;

    const subjectRows = [...subjects]
      .map((subject) => {
        const seconds = secondsBySubject.get(subject.id) ?? 0;
        const sprints = subject.topics.reduce((acc, t) => acc + t.sprintsCount, 0);
        const progress = getSubjectProgress(subject);
        const countdown = getCountdownInfo(subject.examDate);
        const tone = getSubjectAccentTone(subject);
        return { subject, seconds, sprints, progress, countdown, tone };
      })
      .sort((a, b) => {
        if (b.seconds !== a.seconds) return b.seconds - a.seconds;
        return a.countdown.days - b.countdown.days;
      });

    return {
      totalSeconds,
      totalSprints,
      todoCount,
      reviewCount,
      doneCount,
      totalTopics,
      donePercent,
      reviewPercent,
      todoPercent,
      bestDayKey,
      bestDaySeconds,
      topSubject,
      topSubjectSeconds,
      streaks,
      avgSecondsPerActiveDay,
      avgSecondsPerSprint,
      todaySeconds,
      todaySprints,
      subjectRows,
    };
  }, [subjects, validSprintLogs]);

  // SVG Donut geometry (thin ring, 100x100, r=40)
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const doneLen =
    analytics.totalTopics > 0
      ? (analytics.doneCount / analytics.totalTopics) * circumference
      : 0;
  const reviewLen =
    analytics.totalTopics > 0
      ? (analytics.reviewCount / analytics.totalTopics) * circumference
      : 0;
  const todoLen =
    analytics.totalTopics > 0
      ? (analytics.todoCount / analytics.totalTopics) * circumference
      : 0;

  const bestDayText =
    analytics.bestDayKey && analytics.bestDaySeconds > 0
      ? `${formatExamDateShort(
          parseLocalDate(analytics.bestDayKey).toISOString()
        )} · ${formatMinutesCompact(analytics.bestDaySeconds)}`
      : 'Sin registros';

  return (
    <section aria-labelledby="stats-title">
      <div className="page-header mobile-hidden">
        <div className="page-header-text">
          <h1 id="stats-title" className="page-title">
            Estadísticas de estudio
          </h1>
          <p className="page-subtitle">
            Llevás{' '}
            <span className="mono-num">
              {formatMinutesCompact(analytics.totalSeconds)}
            </span>{' '}
            de foco real acumulados en{' '}
            <span className="mono-num">{analytics.totalSprints}</span>{' '}
            {analytics.totalSprints === 1 ? 'sprint' : 'sprints'}.
          </p>
        </div>
      </div>

      {/* Asymmetric 2-Column Layout (320px Left Rail + 1fr Right Panel) */}
      <div className="stats-tracker-grid">
        {/* LEFT COLUMN (320px): Compact Organic Widgets */}
        <div className="stats-rail">
          {/* 1. Streak / Consistency Card */}
          <div className="surface-card streak-card">
            <div className="card-header">
              <h2 className="card-title">Constancia</h2>
              <span className="card-meta mono-num">
                {analytics.streaks.activeDays60}d / 60d
              </span>
            </div>

            <div className="streak-body">
              <div className="streak-badge" aria-hidden="true">
                <Flame size={21} strokeWidth={1.75} />
              </div>
              <div className="streak-main-text">
                <span className="streak-count">
                  {analytics.streaks.currentStreak}{' '}
                  {analytics.streaks.currentStreak === 1
                    ? 'día seguido'
                    : 'días seguidos'}
                </span>
                <span className="streak-tier">
                  {analytics.streaks.consistencyTier}
                </span>
              </div>
            </div>

            <div className="streak-footer">
              <span>
                Mejor racha: <strong>{analytics.streaks.bestStreak}d</strong>
              </span>
              <span>
                Hoy: <strong>{formatMinutesCompact(analytics.todaySeconds)}</strong>
              </span>
            </div>
          </div>

          {/* 2. Compact 60-Day Heatmap fitted cleanly to 320px rail */}
          <ActivityHeatmap sprintLogs={validSprintLogs} />

          {/* 3. Global Traffic Light Donut SVG */}
          <div className="surface-card donut-card">
            <div className="card-header">
              <h2 className="card-title">Semáforo global</h2>
              <span className="card-meta">{analytics.totalTopics} temas</span>
            </div>

            <div className="donut-body">
              <div className="donut-svg-wrap">
                <svg
                  width="100"
                  height="100"
                  viewBox="0 0 100 100"
                  aria-label={`Semáforo global: ${analytics.donePercent}% dominado`}
                >
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke="var(--bg-surface-alt)"
                    strokeWidth="9"
                  />
                  {analytics.totalTopics > 0 && (
                    <g transform="rotate(-90 50 50)">
                      {doneLen > 0 && (
                        <circle
                          cx="50"
                          cy="50"
                          r={radius}
                          fill="none"
                          stroke="var(--status-done)"
                          strokeWidth="9"
                          strokeDasharray={`${doneLen} ${circumference}`}
                          strokeDashoffset={0}
                        />
                      )}
                      {reviewLen > 0 && (
                        <circle
                          cx="50"
                          cy="50"
                          r={radius}
                          fill="none"
                          stroke="var(--status-review)"
                          strokeWidth="9"
                          strokeDasharray={`${reviewLen} ${circumference}`}
                          strokeDashoffset={-doneLen}
                        />
                      )}
                      {todoLen > 0 && (
                        <circle
                          cx="50"
                          cy="50"
                          r={radius}
                          fill="none"
                          stroke="var(--status-todo)"
                          strokeWidth="9"
                          strokeDasharray={`${todoLen} ${circumference}`}
                          strokeDashoffset={-(doneLen + reviewLen)}
                        />
                      )}
                    </g>
                  )}
                </svg>

                <div className="donut-center">
                  <span className="donut-center-value">
                    {analytics.donePercent}%
                  </span>
                  <span className="donut-center-label">dominado</span>
                </div>
              </div>

              <div className="donut-breakdown">
                <div className="donut-row">
                  <span className="donut-row-label">
                    <span className="status-dot done" aria-hidden="true" />
                    Dominados
                  </span>
                  <span className="donut-row-nums">
                    <span>{analytics.doneCount}</span>
                    <span className="donut-row-pct">{analytics.donePercent}%</span>
                  </span>
                </div>

                <div className="donut-row">
                  <span className="donut-row-label">
                    <span className="status-dot review" aria-hidden="true" />
                    Repasando
                  </span>
                  <span className="donut-row-nums">
                    <span>{analytics.reviewCount}</span>
                    <span className="donut-row-pct">{analytics.reviewPercent}%</span>
                  </span>
                </div>

                <div className="donut-row">
                  <span className="donut-row-label">
                    <span className="status-dot todo" aria-hidden="true" />
                    No vistos
                  </span>
                  <span className="donut-row-nums">
                    <span>{analytics.todoCount}</span>
                    <span className="donut-row-pct">{analytics.todoPercent}%</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (1fr): Main Performance Panel */}
        <div className="stats-main">
          {/* 1. Overview Panel */}
          <div className="surface-card overview-card">
            <div className="card-header">
              <h2 className="card-title">Resumen de estudio</h2>
              <span className="card-meta mono-num">
                {formatMinutesCompact(analytics.totalSeconds)} ·{' '}
                {analytics.totalSprints} sprints
              </span>
            </div>

            {/* 4 Compact Flat KPI Mini-Cards */}
            <div className="kpi-grid">
              <div className="kpi-tile">
                <span className="kpi-label">Tiempo total</span>
                <span className="kpi-value">
                  {formatMinutesCompact(analytics.totalSeconds)}
                </span>
                <span className="kpi-sub">
                  {Math.round(analytics.totalSeconds / 60)} min foco
                </span>
              </div>

              <div className="kpi-tile is-honey">
                <span className="kpi-label">Sprints</span>
                <span className="kpi-value">{analytics.totalSprints}</span>
                <span className="kpi-sub">{analytics.todaySprints} hoy</span>
              </div>

              <div className="kpi-tile">
                <span className="kpi-label">Promedio / sprint</span>
                <span className="kpi-value">
                  {formatMinutesCompact(analytics.avgSecondsPerSprint)}
                </span>
                <span className="kpi-sub">por bloque</span>
              </div>

              <div className="kpi-tile is-accent">
                <span className="kpi-label">Temas dominados</span>
                <span className="kpi-value">{analytics.donePercent}%</span>
                <span className="kpi-sub">
                  {analytics.doneCount}/{analytics.totalTopics} temas
                </span>
              </div>
            </div>

            {/* Clean Secondary Metrics Grid (No Individual Boxes) */}
            <div className="secondary-metrics-grid">
              <div className="secondary-metric">
                <span className="secondary-metric-label">Día más productivo</span>
                <span className="secondary-metric-value">{bestDayText}</span>
              </div>

              <div className="secondary-metric">
                <span className="secondary-metric-label">Materia más estudiada</span>
                <span
                  className="secondary-metric-value is-text"
                  title={analytics.topSubject?.name ?? 'Sin registros'}
                >
                  {analytics.topSubject ? analytics.topSubject.name : 'Sin registros'}
                </span>
              </div>

              <div className="secondary-metric">
                <span className="secondary-metric-label">Promedio diario activo</span>
                <span className="secondary-metric-value">
                  {formatMinutesCompact(analytics.avgSecondsPerActiveDay)}/día
                </span>
              </div>

              <div className="secondary-metric">
                <span className="secondary-metric-label">Temas pendientes</span>
                <span className="secondary-metric-value">
                  {analytics.todoCount} ({analytics.todoPercent}%)
                </span>
              </div>

              <div className="secondary-metric">
                <span className="secondary-metric-label">Temas en repaso</span>
                <span className="secondary-metric-value">
                  {analytics.reviewCount} ({analytics.reviewPercent}%)
                </span>
              </div>

              <div className="secondary-metric">
                <span className="secondary-metric-label">Actividad de hoy</span>
                <span className="secondary-metric-value">
                  {formatMinutesCompact(analytics.todaySeconds)} ·{' '}
                  {analytics.todaySprints}s
                </span>
              </div>
            </div>
          </div>

          {/* 2. Compact Performance Table (Borderless, No Side Stripes) */}
          <div className="surface-card perf-card">
            <div className="card-header">
              <h2 className="card-title">Rendimiento por materia</h2>
              <span className="card-meta">
                {subjects.length} {subjects.length === 1 ? 'materia' : 'materias'}
              </span>
            </div>

            {analytics.subjectRows.length === 0 ? (
              <p className="page-subtitle">Todavía no tenés materias cargadas.</p>
            ) : (
              <>
                <div className="perf-table-wrap mobile-hidden">
                  <table className="perf-table">
                    <thead>
                      <tr>
                        <th>Materia</th>
                        <th className="is-right">Horas</th>
                        <th className="is-right">Sprints</th>
                        <th>Progreso</th>
                        <th className="is-right">Examen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.subjectRows.map(
                        ({ subject, seconds, sprints, progress, countdown, tone }) => (
                          <tr
                            key={subject.id}
                            tabIndex={0}
                            onClick={() => onSelectSubject(subject.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onSelectSubject(subject.id);
                              }
                            }}
                          >
                            <td>
                              <div className="perf-subject-cell">
                                <span
                                  className={`status-dot ${
                                    tone === 'accent' ? 'done' : tone
                                  }`}
                                  aria-hidden="true"
                                />
                                <span className="perf-subject-name">
                                  {subject.name}
                                </span>
                                {subject.archived && (
                                  <span className="perf-archived-tag">Archivada</span>
                                )}
                              </div>
                            </td>
                            <td className="is-right mono-num">
                              {formatMinutesCompact(seconds)}
                            </td>
                            <td className="is-right mono-num">{sprints}</td>
                            <td>
                              <div className="perf-progress-cell">
                                <div className="perf-progress-bar">
                                  <ProgressBar
                                    percent={progress.donePercent}
                                    ariaLabel={`Progreso de ${subject.name}`}
                                  />
                                </div>
                                <span
                                  className="mono-num"
                                  style={{ fontSize: 12, fontWeight: 700 }}
                                >
                                  {progress.donePercent}%
                                </span>
                              </div>
                            </td>
                            <td className="is-right">
                              <span
                                className={`countdown-pill urgency-${countdown.urgency}`}
                              >
                                {countdown.label}
                              </span>
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Clean List (zero horizontal overflow) */}
                <div className="perf-mobile-list">
                  {analytics.subjectRows.map(
                    ({ subject, seconds, sprints, progress, tone }) => (
                      <button
                        key={subject.id}
                        type="button"
                        className="perf-mobile-item"
                        onClick={() => onSelectSubject(subject.id)}
                      >
                        <div className="perf-mobile-top">
                          <div className="perf-mobile-title-wrap">
                            <span
                              className={`status-dot ${
                                tone === 'accent' ? 'done' : tone
                              }`}
                              aria-hidden="true"
                            />
                            <span className="perf-mobile-name">
                              {subject.name}
                            </span>
                            {subject.archived && (
                              <span className="perf-archived-tag">Archivada</span>
                            )}
                          </div>
                          <span className="perf-mobile-pct mono-num">
                            {progress.donePercent}%
                          </span>
                        </div>

                        <div className="perf-mobile-bottom">
                          <div className="perf-mobile-bar">
                            <ProgressBar
                              percent={progress.donePercent}
                              ariaLabel={`Progreso de ${subject.name}`}
                            />
                          </div>
                          <span className="perf-mobile-meta mono-num">
                            {formatMinutesCompact(seconds)} · {sprints}{' '}
                            {sprints === 1 ? 'sprint' : 'sprints'}
                          </span>
                        </div>
                      </button>
                    )
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
