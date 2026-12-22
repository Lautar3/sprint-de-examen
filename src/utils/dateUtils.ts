import type { Subject, SubjectProgress, Topic } from '../types/exam';

/**
 * Extracts YYYY-MM-DD from an ISO date or full ISO timestamp
 * and builds a local midnight Date to avoid UTC timezone shifts.
 */
export function parseLocalDate(isoDate: string): Date {
  const datePart = isoDate.slice(0, 10);
  const [yearStr, monthStr, dayStr] = datePart.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    const fallback = new Date(isoDate);
    return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate());
  }

  return new Date(year, month - 1, day);
}

export function toDateInputValue(isoDate: string): string {
  const d = parseLocalDate(isoDate);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createOffsetIsoDate(daysFromToday: number): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysFromToday);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysUntilExam(examDate: string): number {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const exam = parseLocalDate(examDate);
  const diffMs = exam.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export interface CountdownBadgeInfo {
  label: string;
  days: number;
  urgency: 'past' | 'today' | 'soon' | 'normal';
}

export function getCountdownInfo(examDate: string): CountdownBadgeInfo {
  const days = getDaysUntilExam(examDate);

  if (days < 0) {
    return { label: 'Finalizado', days, urgency: 'past' };
  }
  if (days === 0) {
    return { label: 'Hoy', days, urgency: 'today' };
  }
  if (days === 1) {
    return { label: 'Falta 1 día', days, urgency: 'soon' };
  }
  if (days <= 5) {
    return { label: `Faltan ${days} días`, days, urgency: 'soon' };
  }
  return { label: `Faltan ${days} días`, days, urgency: 'normal' };
}

export function formatExamDateLong(examDate: string): string {
  const d = parseLocalDate(examDate);
  return new Intl.DateTimeFormat('es-AR', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
  }).format(d);
}

export function formatExamDateShort(examDate: string): string {
  const d = parseLocalDate(examDate);
  return new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'short',
  }).format(d);
}

export function formatDayAndMonthLong(isoDate: string): string {
  const d = parseLocalDate(isoDate);
  return new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'long',
  }).format(d);
}

export function formatDatePickerDisplay(isoDate: string): string {
  const d = parseLocalDate(isoDate);
  const months = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatMonthYear(year: number, monthIndex: number): string {
  const d = new Date(year, monthIndex, 1);
  const formatted = new Intl.DateTimeFormat('es-AR', {
    month: 'long',
    year: 'numeric',
  }).format(d);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatMinutesHuman(totalMinutes: number): string {
  const rounded = Math.round(totalMinutes);
  if (rounded < 60) {
    return `${rounded} min`;
  }
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (mins === 0) {
    return `${hours} h`;
  }
  return `${hours} h ${mins} min`;
}

export function formatSecondsHuman(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  if (safe === 0) {
    return '0 min';
  }
  if (safe < 60) {
    return `${safe} s`;
  }
  const totalMinutes = Math.floor(safe / 60);
  const remSeconds = safe % 60;
  if (totalMinutes < 60) {
    if (remSeconds === 0 || totalMinutes >= 10) {
      return `${totalMinutes} min`;
    }
    return `${totalMinutes} min ${remSeconds} s`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (mins === 0) {
    return `${hours} h`;
  }
  return `${hours} h ${mins} min`;
}

export function getLogDurationSeconds(log: { minutes: number; seconds?: number }): number {
  if (typeof log.seconds === 'number' && Number.isFinite(log.seconds)) {
    return Math.max(0, Math.round(log.seconds));
  }
  return Math.max(0, Math.round(log.minutes * 60));
}

export function formatMinutesCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  if (safe === 0) return '0m';
  if (safe < 60) return `${safe}s`;
  const totalMins = Math.floor(safe / 60);
  if (totalMins < 60) return `${totalMins}m`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
}

export interface StudyStreakStats {
  currentStreak: number;
  bestStreak: number;
  activeDays60: number;
  consistencyTier: string;
}

export function computeStudyStreaks(
  logs: { completedAt: string; minutes: number; seconds?: number; countsAsSprint?: boolean }[]
): StudyStreakStats {
  const activeDayKeys = new Set<string>();

  for (const log of logs) {
    const secs = getLogDurationSeconds(log);
    if (secs <= 0 && log.countsAsSprint === false) continue;
    const d = new Date(log.completedAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    activeDayKeys.add(key);
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const toKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;

  // Active days in last 60 days
  let activeDays60 = 0;
  for (let i = 0; i < 60; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    if (activeDayKeys.has(toKey(d))) {
      activeDays60 += 1;
    }
  }

  // Current streak: count backwards from today (or yesterday if today not logged yet)
  const startCursor = new Date(today);
  if (!activeDayKeys.has(toKey(startCursor))) {
    startCursor.setDate(startCursor.getDate() - 1);
  }

  let currentStreak = 0;
  const cursor = new Date(startCursor);
  while (activeDayKeys.has(toKey(cursor))) {
    currentStreak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Best streak across all active days
  const sortedDates = Array.from(activeDayKeys)
    .map((k) => parseLocalDate(k).getTime())
    .sort((a, b) => a - b);

  let bestStreak = 0;
  let running = 0;
  const oneDayMs = 24 * 60 * 60 * 1000;

  for (let i = 0; i < sortedDates.length; i++) {
    if (i === 0) {
      running = 1;
    } else {
      const diffDays = Math.round((sortedDates[i] - sortedDates[i - 1]) / oneDayMs);
      running = diffDays === 1 ? running + 1 : 1;
    }
    if (running > bestStreak) {
      bestStreak = running;
    }
  }

  let consistencyTier = 'Sin racha activa';
  if (currentStreak >= 14 || activeDays60 >= 30) {
    consistencyTier = 'Racha Imparable';
  } else if (currentStreak >= 7 || activeDays60 >= 15) {
    consistencyTier = 'Impulso Firme';
  } else if (currentStreak >= 3 || activeDays60 >= 6) {
    consistencyTier = 'Enfoque Constante';
  } else if (currentStreak >= 1 || activeDays60 >= 1) {
    consistencyTier = 'Ritmo Inicial';
  }

  return {
    currentStreak,
    bestStreak,
    activeDays60,
    consistencyTier,
  };
}

export function getSubjectAccentTone(
  subject: Subject
): 'done' | 'review' | 'todo' | 'accent' {
  const progress = getSubjectProgress(subject);
  if (progress.total === 0) return 'accent';
  if (progress.donePercent >= 65 || (progress.done > progress.review && progress.done >= progress.todo)) {
    return 'done';
  }
  if (progress.review >= progress.todo && progress.review > 0) {
    return 'review';
  }
  if (progress.todo > 0) {
    return 'todo';
  }
  return 'accent';
}

export function formatTimerDisplay(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getSubjectProgress(subject: Subject): SubjectProgress {
  const total = subject.topics.length;
  let todo = 0;
  let review = 0;
  let done = 0;

  for (const topic of subject.topics) {
    if (topic.status === 'todo') todo += 1;
    else if (topic.status === 'review') review += 1;
    else if (topic.status === 'done') done += 1;
  }

  const donePercent = total === 0 ? 0 : Math.round((done / total) * 100);
  return { total, todo, review, done, donePercent };
}

/**
 * Picks the recommended topic for starting a Sprint:
 * 1) First topic with status 'todo'
 * 2) Otherwise first topic with status 'review'
 * 3) Otherwise first topic available (if all 'done')
 */
export function pickNextSprintTopic(topics: Topic[]): Topic | null {
  if (topics.length === 0) return null;
  const firstTodo = topics.find((t) => t.status === 'todo');
  if (firstTodo) return firstTodo;
  const firstReview = topics.find((t) => t.status === 'review');
  if (firstReview) return firstReview;
  return topics[0];
}

export function sortSubjectsByExamDate(subjects: Subject[]): Subject[] {
  return [...subjects].sort((a, b) => {
    const daysA = getDaysUntilExam(a.examDate);
    const daysB = getDaysUntilExam(b.examDate);
    const pastA = daysA < 0 ? 1 : 0;
    const pastB = daysB < 0 ? 1 : 0;
    if (pastA !== pastB) return pastA - pastB;
    if (pastA === 1) return daysB - daysA; // Most recently finished first
    return daysA - daysB; // Soonest upcoming exam first
  });
}
