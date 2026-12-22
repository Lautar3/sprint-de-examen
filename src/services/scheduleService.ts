import { resolveBroteaColorId } from '../constants/palette';
import {
  enqueueOfflineOp,
  isNavigatorOnline,
  isNetworkError,
  readCachedScheduleBlocks,
  writeCachedScheduleBlocks,
} from '../lib/offlineStorage';
import { supabase } from '../lib/supabase';
import {
  SCHEDULE_END_MINUTES,
  SCHEDULE_START_MINUTES,
  type CreateScheduleBlockInput,
  type ScheduleBlock,
  type ScheduleDayOfWeek,
} from '../types/schedule';

const SCHEDULE_BLOCKS_KEY = 'sprint_examen_schedule_blocks_v1';
const SCHEDULE_COLUMNS =
  'id, user_id, day_of_week, start_minutes, end_minutes, title, subtitle, color';

interface ScheduleBlockRow {
  id: string;
  user_id: string;
  day_of_week: number;
  start_minutes: number;
  end_minutes: number;
  title: string;
  subtitle: string | null;
  color: string | null;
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
    return `sch_${crypto.randomUUID()}`;
  }
  return `sch_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeDay(raw: number): ScheduleDayOfWeek {
  const safe = Math.max(0, Math.min(6, Math.floor(Number(raw) || 0)));
  return safe as ScheduleDayOfWeek;
}

function clampMinutes(raw: number): number {
  const num = Math.round(Number(raw) || SCHEDULE_START_MINUTES);
  return Math.max(SCHEDULE_START_MINUTES, Math.min(SCHEDULE_END_MINUTES, num));
}

function mapScheduleRow(row: ScheduleBlockRow): ScheduleBlock {
  const start = clampMinutes(row.start_minutes);
  const rawEnd = clampMinutes(row.end_minutes);
  const end = rawEnd > start ? rawEnd : Math.min(SCHEDULE_END_MINUTES, start + 15);
  return {
    id: row.id,
    dayOfWeek: normalizeDay(row.day_of_week),
    startMinutes: start,
    endMinutes: end,
    title: row.title,
    subtitle: row.subtitle ?? undefined,
    color: resolveBroteaColorId(row.color),
  };
}

function blockToDbRow(
  block: ScheduleBlock,
  userId: string
): Record<string, unknown> {
  return {
    id: block.id,
    user_id: userId,
    day_of_week: block.dayOfWeek,
    start_minutes: block.startMinutes,
    end_minutes: block.endMinutes,
    title: block.title,
    subtitle: block.subtitle ?? null,
    color: block.color,
  };
}

function sortBlocks(blocks: ScheduleBlock[]): ScheduleBlock[] {
  return [...blocks].sort((a, b) => {
    if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
    return a.startMinutes - b.startMinutes;
  });
}

function buildSeedBlocks(): ScheduleBlock[] {
  return [
    {
      id: 'sch_seed_1',
      dayOfWeek: 0, // Lunes
      startMinutes: 9 * 60,
      endMinutes: 11 * 60,
      title: 'Análisis Matemático II',
      subtitle: 'Aula 14 · Teórica',
      color: 'salvia',
    },
    {
      id: 'sch_seed_2',
      dayOfWeek: 1, // Martes
      startMinutes: 14 * 60,
      endMinutes: 16 * 60 + 30,
      title: 'Algoritmos y Estructuras',
      subtitle: 'Lab 3 · Práctica',
      color: 'ambar',
    },
    {
      id: 'sch_seed_3',
      dayOfWeek: 2, // Miércoles
      startMinutes: 9 * 60,
      endMinutes: 11 * 60,
      title: 'Análisis Matemático II',
      subtitle: 'Aula 14 · Práctica',
      color: 'salvia',
    },
    {
      id: 'sch_seed_4',
      dayOfWeek: 3, // Jueves
      startMinutes: 18 * 60,
      endMinutes: 20 * 60,
      title: 'Psicología Cognitiva',
      subtitle: 'Virtual',
      color: 'lavanda',
    },
  ];
}

function ensureInitialized(): void {
  if (localStorage.getItem(SCHEDULE_BLOCKS_KEY) === null) {
    localStorage.setItem(SCHEDULE_BLOCKS_KEY, JSON.stringify(buildSeedBlocks()));
  }
}

function readBlocksRaw(): ScheduleBlock[] {
  ensureInitialized();
  try {
    const raw = localStorage.getItem(SCHEDULE_BLOCKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const normalized = (parsed as ScheduleBlock[]).map((b) => ({
      ...b,
      color: resolveBroteaColorId(b.color),
    }));
    return sortBlocks(normalized);
  } catch {
    return [];
  }
}

function writeBlocksRaw(blocks: ScheduleBlock[]): void {
  localStorage.setItem(SCHEDULE_BLOCKS_KEY, JSON.stringify(sortBlocks(blocks)));
}

/**
 * Persistence facade for weekly schedule blocks.
 * Uses Supabase `schedule_blocks` with offline mirror cache when authenticated
 * and localStorage in guest mode.
 */
export const scheduleService = {
  async getBlocks(userId?: string | null): Promise<ScheduleBlock[]> {
    if (userId && supabase) {
      if (!isNavigatorOnline()) {
        return sortBlocks(readCachedScheduleBlocks(userId));
      }
      try {
        const { data, error } = await supabase
          .from('schedule_blocks')
          .select(SCHEDULE_COLUMNS)
          .eq('user_id', userId)
          .order('day_of_week', { ascending: true })
          .order('start_minutes', { ascending: true });

        if (error) throw error;
        const mapped = sortBlocks(
          ((data ?? []) as ScheduleBlockRow[]).map(mapScheduleRow)
        );
        writeCachedScheduleBlocks(userId, mapped);
        return mapped;
      } catch (err) {
        if (isNetworkError(err)) {
          return sortBlocks(readCachedScheduleBlocks(userId));
        }
        throw err;
      }
    }

    return readBlocksRaw();
  },

  async createBlock(
    input: CreateScheduleBlockInput,
    userId?: string | null
  ): Promise<ScheduleBlock> {
    const cleanTitle = input.title.trim();
    const cleanSubtitle = input.subtitle?.trim() || undefined;
    const start = clampMinutes(input.startMinutes);
    const end = clampMinutes(input.endMinutes);

    if (userId && supabase) {
      const created: ScheduleBlock = {
        id: generateUuid(),
        dayOfWeek: input.dayOfWeek,
        startMinutes: start,
        endMinutes: end,
        title: cleanTitle,
        subtitle: cleanSubtitle,
        color: resolveBroteaColorId(input.color),
      };
      const row = blockToDbRow(created, userId);

      writeCachedScheduleBlocks(
        userId,
        sortBlocks([...readCachedScheduleBlocks(userId), created])
      );

      if (!isNavigatorOnline()) {
        enqueueOfflineOp({
          userId,
          table: 'schedule_blocks',
          action: 'upsert',
          recordId: created.id,
          row,
        });
        return created;
      }

      try {
        const { data, error } = await supabase
          .from('schedule_blocks')
          .insert(row)
          .select(SCHEDULE_COLUMNS)
          .single();

        if (error) throw error;
        return mapScheduleRow(data as ScheduleBlockRow);
      } catch (err) {
        if (isNetworkError(err)) {
          enqueueOfflineOp({
            userId,
            table: 'schedule_blocks',
            action: 'upsert',
            recordId: created.id,
            row,
          });
          return created;
        }
        throw err;
      }
    }

    const blocks = readBlocksRaw();
    const created: ScheduleBlock = {
      id: generateLocalId(),
      dayOfWeek: input.dayOfWeek,
      startMinutes: start,
      endMinutes: end,
      title: cleanTitle,
      subtitle: cleanSubtitle,
      color: resolveBroteaColorId(input.color),
    };
    writeBlocksRaw([...blocks, created]);
    return created;
  },

  async updateBlock(
    blockId: string,
    input: CreateScheduleBlockInput,
    userId?: string | null
  ): Promise<ScheduleBlock> {
    const cleanTitle = input.title.trim();
    const cleanSubtitle = input.subtitle?.trim() || undefined;
    const start = clampMinutes(input.startMinutes);
    const end = clampMinutes(input.endMinutes);

    if (userId && supabase) {
      const updated: ScheduleBlock = {
        id: blockId,
        dayOfWeek: input.dayOfWeek,
        startMinutes: start,
        endMinutes: end,
        title: cleanTitle,
        subtitle: cleanSubtitle,
        color: resolveBroteaColorId(input.color),
      };
      const row = blockToDbRow(updated, userId);

      writeCachedScheduleBlocks(
        userId,
        sortBlocks(
          readCachedScheduleBlocks(userId).map((b) =>
            b.id === blockId ? updated : b
          )
        )
      );

      if (!isNavigatorOnline()) {
        enqueueOfflineOp({
          userId,
          table: 'schedule_blocks',
          action: 'upsert',
          recordId: blockId,
          row,
        });
        return updated;
      }

      try {
        const { data, error } = await supabase
          .from('schedule_blocks')
          .update({
            day_of_week: updated.dayOfWeek,
            start_minutes: updated.startMinutes,
            end_minutes: updated.endMinutes,
            title: updated.title,
            subtitle: updated.subtitle ?? null,
            color: updated.color,
          })
          .eq('id', blockId)
          .eq('user_id', userId)
          .select(SCHEDULE_COLUMNS)
          .single();

        if (error) throw error;
        return mapScheduleRow(data as ScheduleBlockRow);
      } catch (err) {
        if (isNetworkError(err)) {
          enqueueOfflineOp({
            userId,
            table: 'schedule_blocks',
            action: 'upsert',
            recordId: blockId,
            row,
          });
          return updated;
        }
        throw err;
      }
    }

    const blocks = readBlocksRaw();
    let updated: ScheduleBlock | null = null;
    const next = blocks.map((block) => {
      if (block.id !== blockId) return block;
      updated = {
        ...block,
        dayOfWeek: input.dayOfWeek,
        startMinutes: start,
        endMinutes: end,
        title: cleanTitle,
        subtitle: cleanSubtitle,
        color: resolveBroteaColorId(input.color),
      };
      return updated;
    });

    if (!updated) {
      throw new Error(`ScheduleBlock not found: ${blockId}`);
    }

    writeBlocksRaw(next);
    return updated;
  },

  async deleteBlock(blockId: string, userId?: string | null): Promise<void> {
    if (userId && supabase) {
      writeCachedScheduleBlocks(
        userId,
        readCachedScheduleBlocks(userId).filter((b) => b.id !== blockId)
      );

      if (!isNavigatorOnline()) {
        enqueueOfflineOp({
          userId,
          table: 'schedule_blocks',
          action: 'delete',
          recordId: blockId,
        });
        return;
      }

      try {
        const { error } = await supabase
          .from('schedule_blocks')
          .delete()
          .eq('id', blockId)
          .eq('user_id', userId);

        if (error) throw error;
      } catch (err) {
        if (isNetworkError(err)) {
          enqueueOfflineOp({
            userId,
            table: 'schedule_blocks',
            action: 'delete',
            recordId: blockId,
          });
          return;
        }
        throw err;
      }
      return;
    }

    const blocks = readBlocksRaw();
    writeBlocksRaw(blocks.filter((b) => b.id !== blockId));
  },
};
