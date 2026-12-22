import { supabase } from '../lib/supabase';
import type {
  CalendarEvent,
  CalendarEventCategory,
  CreateCalendarEventInput,
} from '../types/exam';
import { createOffsetIsoDate } from '../utils/dateUtils';

const CALENDAR_EVENTS_KEY = 'sprint_examen_calendar_events_v1';
const CALENDAR_EVENT_COLUMNS =
  'id, user_id, title, date, time, category, description, subject_id';

interface CalendarEventRow {
  id: string;
  user_id: string;
  title: string;
  date: string;
  time: string | null;
  category: CalendarEventCategory;
  description: string | null;
  subject_id: string | null;
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function generateLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `evt_${crypto.randomUUID()}`;
  }
  return `evt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function mapCalendarEventRow(row: CalendarEventRow): CalendarEvent {
  return {
    id: row.id,
    title: row.title,
    date: row.date.slice(0, 10),
    time: row.time ?? undefined,
    category: row.category,
    description: row.description ?? undefined,
    subjectId: row.subject_id ?? undefined,
  };
}

function buildSeedEvents(): CalendarEvent[] {
  return [
    {
      id: 'evt_seed_1',
      title: 'Entrega TP 3: Grafos y Dijkstra',
      date: createOffsetIsoDate(2),
      time: '18:00',
      category: 'entrega',
      description: 'Subir repositorio e informe de complejidad al campus virtual.',
      subjectId: 'sub_algoritmos',
    },
    {
      id: 'evt_seed_2',
      title: 'Repaso grupal: Derivadas direccionales',
      date: createOffsetIsoDate(3),
      time: '16:30',
      category: 'repaso',
      description: 'Resolver parciales viejos de extremos y Lagrange.',
      subjectId: 'sub_analisis_2',
    },
    {
      id: 'evt_seed_3',
      title: 'Lectura guiada: Memoria de trabajo',
      date: createOffsetIsoDate(6),
      time: '10:00',
      category: 'estudio',
      description: 'Armar fichas de repaso rápido para el parcial.',
      subjectId: 'sub_psicologia',
    },
  ];
}

function ensureInitialized(): void {
  if (localStorage.getItem(CALENDAR_EVENTS_KEY) === null) {
    localStorage.setItem(CALENDAR_EVENTS_KEY, JSON.stringify(buildSeedEvents()));
  }
}

function readEventsRaw(): CalendarEvent[] {
  ensureInitialized();
  try {
    const raw = localStorage.getItem(CALENDAR_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CalendarEvent[]) : [];
  } catch {
    return [];
  }
}

function writeEventsRaw(events: CalendarEvent[]): void {
  localStorage.setItem(CALENDAR_EVENTS_KEY, JSON.stringify(events));
}

/**
 * Persistence facade supporting Supabase cloud sync for authenticated users
 * and localStorage fallback for guest mode.
 */
export const calendarService = {
  async getEvents(userId?: string | null): Promise<CalendarEvent[]> {
    if (userId && supabase) {
      const { data, error } = await supabase
        .from('calendar_events')
        .select(CALENDAR_EVENT_COLUMNS)
        .eq('user_id', userId)
        .order('date', { ascending: true });

      if (error) throw error;
      return ((data ?? []) as CalendarEventRow[]).map(mapCalendarEventRow);
    }

    return readEventsRaw();
  },

  async createEvent(
    input: CreateCalendarEventInput,
    userId?: string | null
  ): Promise<CalendarEvent> {
    if (userId && supabase) {
      const { data, error } = await supabase
        .from('calendar_events')
        .insert({
          id: generateUuid(),
          user_id: userId,
          title: input.title.trim(),
          date: input.date.slice(0, 10),
          time: input.time?.trim() || null,
          category: input.category,
          description: input.description?.trim() || null,
          subject_id: input.subjectId || null,
        })
        .select(CALENDAR_EVENT_COLUMNS)
        .single();

      if (error) throw error;
      return mapCalendarEventRow(data as CalendarEventRow);
    }

    const events = readEventsRaw();
    const created: CalendarEvent = {
      id: generateLocalId(),
      title: input.title.trim(),
      date: input.date.slice(0, 10),
      time: input.time?.trim() || undefined,
      category: input.category,
      description: input.description?.trim() || undefined,
      subjectId: input.subjectId || undefined,
    };
    writeEventsRaw([...events, created]);
    return created;
  },

  async updateEvent(
    eventId: string,
    input: CreateCalendarEventInput,
    userId?: string | null
  ): Promise<CalendarEvent> {
    if (userId && supabase) {
      const { data, error } = await supabase
        .from('calendar_events')
        .update({
          title: input.title.trim(),
          date: input.date.slice(0, 10),
          time: input.time?.trim() || null,
          category: input.category,
          description: input.description?.trim() || null,
          subject_id: input.subjectId || null,
        })
        .eq('id', eventId)
        .eq('user_id', userId)
        .select(CALENDAR_EVENT_COLUMNS)
        .single();

      if (error) throw error;
      return mapCalendarEventRow(data as CalendarEventRow);
    }

    const events = readEventsRaw();
    let updatedEvent: CalendarEvent | null = null;

    const next = events.map((ev) => {
      if (ev.id !== eventId) return ev;
      updatedEvent = {
        ...ev,
        title: input.title.trim(),
        date: input.date.slice(0, 10),
        time: input.time?.trim() || undefined,
        category: input.category,
        description: input.description?.trim() || undefined,
        subjectId: input.subjectId || undefined,
      };
      return updatedEvent;
    });

    if (!updatedEvent) {
      throw new Error(`CalendarEvent not found: ${eventId}`);
    }

    writeEventsRaw(next);
    return updatedEvent;
  },

  async deleteEvent(eventId: string, userId?: string | null): Promise<void> {
    if (userId && supabase) {
      const { error } = await supabase
        .from('calendar_events')
        .delete()
        .eq('id', eventId)
        .eq('user_id', userId);

      if (error) throw error;
      return;
    }

    const events = readEventsRaw();
    writeEventsRaw(events.filter((ev) => ev.id !== eventId));
  },
};
