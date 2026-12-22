import {
  BROTEA_PALETTE,
  type BroteaColorId,
} from '../constants/palette';

export type ScheduleDayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type ScheduleBlockColor = BroteaColorId;

export interface ScheduleBlock {
  id: string;
  dayOfWeek: ScheduleDayOfWeek; // 0 = Lunes .. 6 = Domingo
  startMinutes: number; // 420 (07:00) .. 1380 (23:00)
  endMinutes: number; // 420 .. 1380, strictly > startMinutes
  title: string;
  subtitle?: string;
  color: ScheduleBlockColor;
}

export interface CreateScheduleBlockInput {
  dayOfWeek: ScheduleDayOfWeek;
  startMinutes: number;
  endMinutes: number;
  title: string;
  subtitle?: string;
  color: ScheduleBlockColor;
}

export const SCHEDULE_START_MINUTES = 7 * 60; // 420 (07:00)
export const SCHEDULE_END_MINUTES = 23 * 60; // 1380 (23:00)
export const SCHEDULE_STEP_MINUTES = 30;
export const SCHEDULE_DRAG_SNAP_MINUTES = 5;
export const SCHEDULE_MIN_DURATION_MINUTES = 15;

export const SCHEDULE_DAYS: {
  day: ScheduleDayOfWeek;
  label: string;
  short: string;
}[] = [
  { day: 0, label: 'Lunes', short: 'Lun' },
  { day: 1, label: 'Martes', short: 'Mar' },
  { day: 2, label: 'Miércoles', short: 'Mié' },
  { day: 3, label: 'Jueves', short: 'Jue' },
  { day: 4, label: 'Viernes', short: 'Vie' },
  { day: 5, label: 'Sábado', short: 'Sáb' },
  { day: 6, label: 'Domingo', short: 'Dom' },
];

export const SCHEDULE_COLOR_OPTIONS = BROTEA_PALETTE;

export function formatMinutesHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function parseHHMMToMinutes(value: string): number | null {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(mins) ||
    hours < 0 ||
    hours > 23 ||
    mins < 0 ||
    mins > 59
  ) {
    return null;
  }
  return hours * 60 + mins;
}

export function getTodayScheduleDay(): ScheduleDayOfWeek {
  // JS getDay(): 0 = Sun, 1 = Mon ... 6 = Sat -> convert to 0 = Mon .. 6 = Sun
  const jsDay = new Date().getDay();
  return ((jsDay + 6) % 7) as ScheduleDayOfWeek;
}

export function buildTimeSlotOptions(
  minMinutes: number,
  maxMinutes: number
): { value: number; label: string }[] {
  const options: { value: number; label: string }[] = [];
  for (let m = minMinutes; m <= maxMinutes; m += SCHEDULE_STEP_MINUTES) {
    options.push({ value: m, label: formatMinutesHHMM(m) });
  }
  return options;
}

export function findOverlappingBlock(
  candidate: { dayOfWeek: ScheduleDayOfWeek; startMinutes: number; endMinutes: number },
  blocks: ScheduleBlock[],
  ignoreBlockId?: string
): ScheduleBlock | null {
  return (
    blocks.find(
      (b) =>
        b.id !== ignoreBlockId &&
        b.dayOfWeek === candidate.dayOfWeek &&
        candidate.startMinutes < b.endMinutes &&
        candidate.endMinutes > b.startMinutes
    ) ?? null
  );
}
