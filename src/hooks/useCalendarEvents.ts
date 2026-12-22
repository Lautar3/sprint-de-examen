import { useCallback, useEffect, useState } from 'react';
import { calendarService } from '../services/calendarService';
import type { CalendarEvent, CreateCalendarEventInput } from '../types/exam';

export function useCalendarEvents() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const loaded = await calendarService.getEvents();
      setEvents(loaded);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createEvent = useCallback(async (input: CreateCalendarEventInput) => {
    const created = await calendarService.createEvent(input);
    setEvents((prev) => [...prev, created]);
    return created;
  }, []);

  const updateEvent = useCallback(
    async (eventId: string, input: CreateCalendarEventInput) => {
      const updated = await calendarService.updateEvent(eventId, input);
      setEvents((prev) => prev.map((ev) => (ev.id === eventId ? updated : ev)));
      return updated;
    },
    []
  );

  const deleteEvent = useCallback(async (eventId: string) => {
    await calendarService.deleteEvent(eventId);
    setEvents((prev) => prev.filter((ev) => ev.id !== eventId));
  }, []);

  return {
    events,
    isLoading,
    refresh,
    createEvent,
    updateEvent,
    deleteEvent,
  };
}
