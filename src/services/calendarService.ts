import {
  enqueueOfflineOp,
  isNavigatorOnline,
  isNetworkError,
  readCachedCalendarEvents,
  writeCachedCalendarEvents,
} from '../lib/offlineStorage';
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

function eventToDbRow(
  event: CalendarEvent,
  userId: string
): Record<string, unknown> {
  return {
    id: event.id,
    user_id: userId,
    title: event.title,
    date: event.date.slice(0, 10),
    time: event.time ?? null,
    category: event.category,
    description: event.description ?? null,
    subject_id: event.subjectId ?? null,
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
 * Persistence facade supporting Supabase cloud sync with offline mirror cache
 * and localStorage fallback for guest mode.
 */
export const calendarService = {
  async getEvents(userId?: string | null): Promise<CalendarEvent[]> {
    if (userId && supabase) {
      if (!isNavigatorOnline()) {
        return readCachedCalendarEvents(userId);
      }
      try {
        const { data, error } = await supabase
          .from('calendar_events')
          .select(CALENDAR_EVENT_COLUMNS)
          .eq('user_id', userId)
          .order('date', { ascending: true });

        if (error) throw error;
        const mapped = ((data ?? []) as CalendarEventRow[]).map(
          mapCalendarEventRow
        );
        writeCachedCalendarEvents(userId, mapped);
        return mapped;
      } catch (err) {
        if (isNetworkError(err)) {
          return readCachedCalendarEvents(userId);
        }
        throw err;
      }
    }

    return readEventsRaw();
  },

  async createEvent(
    input: CreateCalendarEventInput,
    userId?: string | null
  ): Promise<CalendarEvent> {
    if (userId && supabase) {
      const created: CalendarEvent = {
        id: generateUuid(),
        title: input.title.trim(),
        date: input.date.slice(0, 10),
        time: input.time?.trim() || undefined,
        category: input.category,
        description: input.description?.trim() || undefined,
        subjectId: input.subjectId || undefined,
      };
      const row = eventToDbRow(created, userId);

      writeCachedCalendarEvents(userId, [
        ...readCachedCalendarEvents(userId),
        created,
      ]);

      if (!isNavigatorOnline()) {
        enqueueOfflineOp({
          userId,
          table: 'calendar_events',
          action: 'upsert',
          recordId: created.id,
          row,
        });
        return created;
      }

      try {
        const { data, error } = await supabase
          .from('calendar_events')
          .insert(row)
          .select(CALENDAR_EVENT_COLUMNS)
          .single();

        if (error) throw error;
        return mapCalendarEventRow(data as CalendarEventRow);
      } catch (err) {
        if (isNetworkError(err)) {
          enqueueOfflineOp({
            userId,
            table: 'calendar_events',
            action: 'upsert',
            recordId: created.id,
            row,
          });
          return created;
        }
        throw err;
      }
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
      const updated: CalendarEvent = {
        id: eventId,
        title: input.title.trim(),
        date: input.date.slice(0, 10),
        time: input.time?.trim() || undefined,
        category: input.category,
        description: input.description?.trim() || undefined,
        subjectId: input.subjectId || undefined,
      };
      const row = eventToDbRow(updated, userId);

      writeCachedCalendarEvents(
        userId,
        readCachedCalendarEvents(userId).map((ev) =>
          ev.id === eventId ? updated : ev
        )
      );

      if (!isNavigatorOnline()) {
        enqueueOfflineOp({
          userId,
          table: 'calendar_events',
          action: 'upsert',
          recordId: eventId,
          row,
        });
        return updated;
      }

      try {
        const { data, error } = await supabase
          .from('calendar_events')
          .update({
            title: updated.title,
            date: updated.date,
            time: updated.time ?? null,
            category: updated.category,
            description: updated.description ?? null,
            subject_id: updated.subjectId ?? null,
          })
          .eq('id', eventId)
          .eq('user_id', userId)
          .select(CALENDAR_EVENT_COLUMNS)
          .single();

        if (error) throw error;
        return mapCalendarEventRow(data as CalendarEventRow);
      } catch (err) {
        if (isNetworkError(err)) {
          enqueueOfflineOp({
            userId,
            table: 'calendar_events',
            action: 'upsert',
            recordId: eventId,
            row,
          });
          return updated;
        }
        throw err;
      }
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
      writeCachedCalendarEvents(
        userId,
        readCachedCalendarEvents(userId).filter((ev) => ev.id !== eventId)
      );

      if (!isNavigatorOnline()) {
        enqueueOfflineOp({
          userId,
          table: 'calendar_events',
          action: 'delete',
          recordId: eventId,
        });
        return;
      }

      try {
        const { error } = await supabase
          .from('calendar_events')
          .delete()
          .eq('id', eventId)
          .eq('user_id', userId);

        if (error) throw error;
      } catch (err) {
        if (isNetworkError(err)) {
          enqueueOfflineOp({
            userId,
            table: 'calendar_events',
            action: 'delete',
            recordId: eventId,
          });
          return;
        }
        throw err;
      }
      return;
    }

    const events = readEventsRaw();
    writeEventsRaw(events.filter((ev) => ev.id !== eventId));
  },
};
