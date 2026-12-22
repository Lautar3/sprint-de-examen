import type {
  CalendarEvent,
  CreateCalendarEventInput,
} from '../types/exam';
import { createOffsetIsoDate } from '../utils/dateUtils';

const CALENDAR_EVENTS_KEY = 'sprint_examen_calendar_events_v1';

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `evt_${crypto.randomUUID()}`;
  }
  return `evt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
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
 * Asynchronous persistence facade over localStorage for CalendarEvent entities.
 * Designed with Promise signatures so it can be replaced with a REST API client
 * without modifying UI components.
 */
export const calendarService = {
  async getEvents(): Promise<CalendarEvent[]> {
    return readEventsRaw();
  },

  async createEvent(input: CreateCalendarEventInput): Promise<CalendarEvent> {
    const events = readEventsRaw();
    const created: CalendarEvent = {
      id: generateId(),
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
    input: CreateCalendarEventInput
  ): Promise<CalendarEvent> {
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

  async deleteEvent(eventId: string): Promise<void> {
    const events = readEventsRaw();
    writeEventsRaw(events.filter((ev) => ev.id !== eventId));
  },
};
