import { useCallback, useEffect, useState } from 'react';
import { scheduleService } from '../services/scheduleService';
import type { CreateScheduleBlockInput, ScheduleBlock } from '../types/schedule';

interface UseScheduleOptions {
  userId: string | null;
  enabled: boolean;
}

function sortBlocks(blocks: ScheduleBlock[]): ScheduleBlock[] {
  return [...blocks].sort((a, b) => {
    if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
    return a.startMinutes - b.startMinutes;
  });
}

export function useSchedule({ userId, enabled }: UseScheduleOptions) {
  const [blocks, setBlocks] = useState<ScheduleBlock[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setBlocks([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const loaded = await scheduleService.getBlocks(userId);
      setBlocks(loaded);
    } catch (err) {
      console.error('[useSchedule] Error cargando horario:', err);
    } finally {
      setIsLoading(false);
    }
  }, [enabled, userId]);

  useEffect(() => {
    let cancelled = false;

    if (!enabled) {
      setBlocks([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    scheduleService
      .getBlocks(userId)
      .then((loaded) => {
        if (!cancelled) setBlocks(loaded);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('[useSchedule] Error cargando horario:', err);
        setBlocks([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, userId]);

  const createBlock = useCallback(
    async (input: CreateScheduleBlockInput) => {
      const created = await scheduleService.createBlock(input, userId);
      setBlocks((prev) => sortBlocks([...prev, created]));
      return created;
    },
    [userId]
  );

  const updateBlock = useCallback(
    async (blockId: string, input: CreateScheduleBlockInput) => {
      const updated = await scheduleService.updateBlock(blockId, input, userId);
      setBlocks((prev) =>
        sortBlocks(prev.map((b) => (b.id === blockId ? updated : b)))
      );
      return updated;
    },
    [userId]
  );

  const deleteBlock = useCallback(
    async (blockId: string) => {
      await scheduleService.deleteBlock(blockId, userId);
      setBlocks((prev) => prev.filter((b) => b.id !== blockId));
    },
    [userId]
  );

  return {
    blocks,
    isLoading,
    refresh,
    createBlock,
    updateBlock,
    deleteBlock,
  };
}
