import { useCallback, useEffect, useState } from 'react';
import { calendarService } from '../services/calendarService';
import type { CalendarEvent, CreateCalendarEventInput } from '../types/exam';

interface UseCalendarEventsOptions {
  userId: string | null;
  enabled: boolean;
}

export function useCalendarEvents({ userId, enabled }: UseCalendarEventsOptions) {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setEvents([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const loaded = await calendarService.getEvents(userId);
      setEvents(loaded);
    } catch (err) {
      console.error('[useCalendarEvents] Error cargando eventos:', err);
    } finally {
      setIsLoading(false);
    }
  }, [enabled, userId]);

  useEffect(() => {
    let cancelled = false;

    if (!enabled) {
      setEvents([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    calendarService
      .getEvents(userId)
      .then((loaded) => {
        if (!cancelled) setEvents(loaded);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('[useCalendarEvents] Error cargando eventos:', err);
        setEvents([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, userId]);

  const createEvent = useCallback(
    async (input: CreateCalendarEventInput) => {
      const created = await calendarService.createEvent(input, userId);
      setEvents((prev) => [...prev, created]);
      return created;
    },
    [userId]
  );

  const updateEvent = useCallback(
    async (eventId: string, input: CreateCalendarEventInput) => {
      const updated = await calendarService.updateEvent(eventId, input, userId);
      setEvents((prev) => prev.map((ev) => (ev.id === eventId ? updated : ev)));
      return updated;
    },
    [userId]
  );

  const deleteEvent = useCallback(
    async (eventId: string) => {
      await calendarService.deleteEvent(eventId, userId);
      setEvents((prev) => prev.filter((ev) => ev.id !== eventId));
    },
    [userId]
  );

  return {
    events,
    isLoading,
    refresh,
    createEvent,
    updateEvent,
    deleteEvent,
  };
}
