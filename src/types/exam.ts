export type TopicStatus = 'todo' | 'review' | 'done';

export interface BlockConfig {
  focusMinutes: number;
  breakMinutes: number;
}

export interface Topic {
  id: string;
  title: string;
  status: TopicStatus;
  studiedMinutes: number;
  studiedSeconds?: number;
  sprintsCount: number;
}

export interface Subject {
  id: string;
  name: string;
  examDate: string; // ISO date string (YYYY-MM-DD or full ISO)
  blockConfig: BlockConfig;
  topics: Topic[];
  archived?: boolean;
}

export interface SprintLog {
  id: string;
  subjectId: string;
  topicId: string;
  minutes: number;
  seconds?: number;
  completedAt: string; // ISO timestamp
  countsAsSprint?: boolean;
}

export type ThemeMode = 'light' | 'dark';

export type GlassLevel = 'solid' | 'subtle' | 'glass';

export type NavTab = 'dashboard' | 'calendar' | 'schedule' | 'stats' | 'notes';

export interface CreateSubjectInput {
  name: string;
  examDate: string;
  blockConfig: BlockConfig;
  topicTitles: string[];
}

export interface UpdateSubjectInput {
  name: string;
  examDate: string;
  blockConfig: BlockConfig;
  topics?: Topic[];
}

export interface RecordSprintInput {
  subjectId: string;
  topicId: string;
  seconds: number;
  incrementSprintCount?: boolean;
}

export interface SubjectProgress {
  total: number;
  todo: number;
  review: number;
  done: number;
  donePercent: number;
}

export type CalendarEventCategory = 'estudio' | 'entrega' | 'repaso' | 'personal';

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM
  category: CalendarEventCategory;
  description?: string;
  subjectId?: string;
}

export interface CreateCalendarEventInput {
  title: string;
  date: string;
  time?: string;
  category: CalendarEventCategory;
  description?: string;
  subjectId?: string;
}
