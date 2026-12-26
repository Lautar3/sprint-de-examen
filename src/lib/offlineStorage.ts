import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { CalendarEvent, SprintLog, Subject } from '../types/exam';
import type { Notebook } from '../types/notes';
import type { ScheduleBlock } from '../types/schedule';

export const CACHED_USER_KEY = 'brotea_cached_user';
export const OFFLINE_QUEUE_KEY = 'brotea_offline_queue';

const SUBJECTS_CACHE_PREFIX = 'brotea_cache_subjects_';
const LOGS_CACHE_PREFIX = 'brotea_cache_sprint_logs_';
const CALENDAR_CACHE_PREFIX = 'brotea_cache_calendar_events_';
const SCHEDULE_CACHE_PREFIX = 'brotea_cache_schedule_blocks_';
const NOTEBOOKS_META_CACHE_PREFIX = 'brotea_cache_notebooks_meta_';

const OFFLINE_NOTES_DB = 'brotea_offline_notebooks_db';
const OFFLINE_NOTES_DB_VERSION = 1;
const OFFLINE_NOTES_STORE = 'user_notebooks';

export interface CachedUserSnapshot {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}

export type OfflineQueueOp =
  | {
      id: string;
      userId: string;
      table: 'subjects';
      action: 'upsert';
      recordId: string;
      row: Record<string, unknown>;
      createdAt: number;
    }
  | {
      id: string;
      userId: string;
      table: 'subjects';
      action: 'delete';
      recordId: string;
      createdAt: number;
    }
  | {
      id: string;
      userId: string;
      table: 'sprint_logs';
      action: 'insert';
      recordId: string;
      row: Record<string, unknown>;
      createdAt: number;
    }
  | {
      id: string;
      userId: string;
      table: 'sprint_logs';
      action: 'delete_by_subject';
      subjectId: string;
      createdAt: number;
    }
  | {
      id: string;
      userId: string;
      table: 'calendar_events';
      action: 'upsert';
      recordId: string;
      row: Record<string, unknown>;
      createdAt: number;
    }
  | {
      id: string;
      userId: string;
      table: 'calendar_events';
      action: 'delete';
      recordId: string;
      createdAt: number;
    }
  | {
      id: string;
      userId: string;
      table: 'schedule_blocks';
      action: 'upsert';
      recordId: string;
      row: Record<string, unknown>;
      createdAt: number;
    }
  | {
      id: string;
      userId: string;
      table: 'schedule_blocks';
      action: 'delete';
      recordId: string;
      createdAt: number;
    }
  | {
      id: string;
      userId: string;
      table: 'notebooks';
      action: 'upsert';
      recordId: string;
      createdAt: number;
    }
  | {
      id: string;
      userId: string;
      table: 'notebooks';
      action: 'delete';
      recordId: string;
      createdAt: number;
    };

export function isNavigatorOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function isNetworkError(err: unknown): boolean {
  if (!isNavigatorOnline()) return true;
  if (!err) return false;
  const msg =
    typeof err === 'string'
      ? err
      : typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message ?? '')
      : String(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('load failed') ||
    lower.includes('err_internet_disconnected') ||
    lower.includes('fetch') ||
    lower.includes('offline') ||
    lower.includes('timeout')
  );
}

/* ============================================================================
   Cached User Session (brotea_cached_user)
   ============================================================================ */

export function saveCachedUser(user: User): void {
  try {
    const snapshot: CachedUserSnapshot = {
      id: user.id,
      email: user.email,
      user_metadata:
        user.user_metadata && typeof user.user_metadata === 'object'
          ? { ...user.user_metadata }
          : undefined,
    };
    localStorage.setItem(CACHED_USER_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage errors
  }
}

export function readCachedUser(): User | null {
  try {
    const raw = localStorage.getItem(CACHED_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedUserSnapshot>;
    if (!parsed || typeof parsed.id !== 'string' || !parsed.id) return null;
    return {
      id: parsed.id,
      email: parsed.email,
      user_metadata: parsed.user_metadata ?? {},
      app_metadata: {},
      aud: 'authenticated',
      created_at: '',
    } as User;
  } catch {
    return null;
  }
}

export function clearCachedUser(): void {
  try {
    localStorage.removeItem(CACHED_USER_KEY);
  } catch {
    // Ignore storage errors
  }
}

/* ============================================================================
   Mirror Caches in localStorage (per userId)
   ============================================================================ */

function readJsonCache<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonCache<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues safely
  }
}

export function readCachedSubjects(userId: string): Subject[] {
  const data = readJsonCache<Subject[]>(`${SUBJECTS_CACHE_PREFIX}${userId}`, []);
  return Array.isArray(data) ? data : [];
}

export function writeCachedSubjects(userId: string, subjects: Subject[]): void {
  writeJsonCache(`${SUBJECTS_CACHE_PREFIX}${userId}`, subjects);
}

export function readCachedSprintLogs(userId: string): SprintLog[] {
  const data = readJsonCache<SprintLog[]>(`${LOGS_CACHE_PREFIX}${userId}`, []);
  return Array.isArray(data) ? data : [];
}

export function writeCachedSprintLogs(userId: string, logs: SprintLog[]): void {
  writeJsonCache(`${LOGS_CACHE_PREFIX}${userId}`, logs);
}

export function readCachedCalendarEvents(userId: string): CalendarEvent[] {
  const data = readJsonCache<CalendarEvent[]>(
    `${CALENDAR_CACHE_PREFIX}${userId}`,
    []
  );
  return Array.isArray(data) ? data : [];
}

export function writeCachedCalendarEvents(
  userId: string,
  events: CalendarEvent[]
): void {
  writeJsonCache(`${CALENDAR_CACHE_PREFIX}${userId}`, events);
}

export function readCachedScheduleBlocks(userId: string): ScheduleBlock[] {
  const data = readJsonCache<ScheduleBlock[]>(
    `${SCHEDULE_CACHE_PREFIX}${userId}`,
    []
  );
  return Array.isArray(data) ? data : [];
}

export function writeCachedScheduleBlocks(
  userId: string,
  blocks: ScheduleBlock[]
): void {
  writeJsonCache(`${SCHEDULE_CACHE_PREFIX}${userId}`, blocks);
}

/* ============================================================================
   IndexedDB Mirror Cache for Notebooks & Attached PDFs (per userId)
   ============================================================================ */

interface StoredUserNotebook {
  cacheKey: string; // `${userId}::${notebook.id}`
  userId: string;
  notebook: Notebook;
}

let offlineNotesDbPromise: Promise<IDBDatabase> | null = null;

function openOfflineNotesDB(): Promise<IDBDatabase> {
  if (offlineNotesDbPromise) return offlineNotesDbPromise;

  offlineNotesDbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not available'));
      return;
    }

    const request = indexedDB.open(OFFLINE_NOTES_DB, OFFLINE_NOTES_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(OFFLINE_NOTES_STORE)) {
        const store = db.createObjectStore(OFFLINE_NOTES_STORE, {
          keyPath: 'cacheKey',
        });
        store.createIndex('userId', 'userId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      offlineNotesDbPromise = null;
      reject(request.error ?? new Error('Failed to open offline notes DB'));
    };
  });

  return offlineNotesDbPromise;
}

function writeNotebooksMetaSnapshot(userId: string, notebooks: Notebook[]): void {
  // Lightweight metadata mirror in localStorage (omitting heavy PDF/image binaries)
  const meta = notebooks.map((nb) => ({
    id: nb.id,
    title: nb.title,
    color: nb.color,
    boardTheme: nb.boardTheme,
    layoutMode: nb.layoutMode,
    pageCount: nb.pageCount,
    pdfAsset: nb.pdfAsset ?? null,
    updatedAt: nb.updatedAt,
  }));
  writeJsonCache(`${NOTEBOOKS_META_CACHE_PREFIX}${userId}`, meta);
}

export async function readCachedNotebooksIDB(userId: string): Promise<Notebook[]> {
  try {
    const db = await openOfflineNotesDB();
    return await new Promise<Notebook[]>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_NOTES_STORE, 'readonly');
      const store = tx.objectStore(OFFLINE_NOTES_STORE);
      const idx = store.index('userId');
      const req = idx.getAll(userId);
      req.onsuccess = () => {
        const rows = (req.result as StoredUserNotebook[]) ?? [];
        const list = rows
          .map((r) => r.notebook)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function readCachedNotebookByIdIDB(
  userId: string,
  notebookId: string
): Promise<Notebook | null> {
  try {
    const db = await openOfflineNotesDB();
    return await new Promise<Notebook | null>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_NOTES_STORE, 'readonly');
      const store = tx.objectStore(OFFLINE_NOTES_STORE);
      const req = store.get(`${userId}::${notebookId}`);
      req.onsuccess = () => {
        const row = req.result as StoredUserNotebook | undefined;
        resolve(row?.notebook ?? null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function putCachedNotebookIDB(
  userId: string,
  notebook: Notebook
): Promise<void> {
  try {
    const db = await openOfflineNotesDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_NOTES_STORE, 'readwrite');
      const store = tx.objectStore(OFFLINE_NOTES_STORE);
      const record: StoredUserNotebook = {
        cacheKey: `${userId}::${notebook.id}`,
        userId,
        notebook,
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IDB write issues gracefully
  }
}

export async function replaceCachedNotebooksIDB(
  userId: string,
  notebooks: Notebook[]
): Promise<void> {
  writeNotebooksMetaSnapshot(userId, notebooks);
  try {
    const db = await openOfflineNotesDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_NOTES_STORE, 'readwrite');
      const store = tx.objectStore(OFFLINE_NOTES_STORE);
      const idx = store.index('userId');
      const keyReq = idx.getAllKeys(userId);
      keyReq.onsuccess = () => {
        const existingKeys = (keyReq.result as IDBValidKey[]) ?? [];
        const keepKeys = new Set(notebooks.map((nb) => `${userId}::${nb.id}`));
        for (const key of existingKeys) {
          if (!keepKeys.has(String(key))) {
            store.delete(key);
          }
        }
        for (const notebook of notebooks) {
          const record: StoredUserNotebook = {
            cacheKey: `${userId}::${notebook.id}`,
            userId,
            notebook,
          };
          store.put(record);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IDB write issues gracefully
  }
}

export async function deleteCachedNotebookIDB(
  userId: string,
  notebookId: string
): Promise<void> {
  try {
    const db = await openOfflineNotesDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_NOTES_STORE, 'readwrite');
      const store = tx.objectStore(OFFLINE_NOTES_STORE);
      store.delete(`${userId}::${notebookId}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IDB delete issues gracefully
  }
}

export async function clearUserOfflineData(userId?: string | null): Promise<void> {
  clearCachedUser();
  if (!userId) return;

  try {
    localStorage.removeItem(`${SUBJECTS_CACHE_PREFIX}${userId}`);
    localStorage.removeItem(`${LOGS_CACHE_PREFIX}${userId}`);
    localStorage.removeItem(`${CALENDAR_CACHE_PREFIX}${userId}`);
    localStorage.removeItem(`${SCHEDULE_CACHE_PREFIX}${userId}`);
    localStorage.removeItem(`${NOTEBOOKS_META_CACHE_PREFIX}${userId}`);

    const remainingQueue = readOfflineQueue().filter((op) => op.userId !== userId);
    writeOfflineQueue(remainingQueue);
  } catch {
    // Ignore storage errors
  }

  try {
    const db = await openOfflineNotesDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_NOTES_STORE, 'readwrite');
      const store = tx.objectStore(OFFLINE_NOTES_STORE);
      const idx = store.index('userId');
      const req = idx.getAllKeys(userId);
      req.onsuccess = () => {
        for (const key of (req.result as IDBValidKey[]) ?? []) {
          store.delete(key);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IDB clear issues
  }
}

/* ============================================================================
   Offline Mutation Queue (brotea_offline_queue) & Auto-Sync Flusher
   ============================================================================ */

function generateOpId(): string {
  return `op_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function readOfflineQueue(): OfflineQueueOp[] {
  const data = readJsonCache<OfflineQueueOp[]>(OFFLINE_QUEUE_KEY, []);
  return Array.isArray(data) ? data : [];
}

function writeOfflineQueue(ops: OfflineQueueOp[]): void {
  writeJsonCache(OFFLINE_QUEUE_KEY, ops);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('brotea-offline-queue-changed'));
  }
}

export function getPendingQueueCount(userId?: string | null): number {
  if (!userId) return 0;
  return readOfflineQueue().filter((op) => op.userId === userId).length;
}

export function enqueueOfflineOp(
  opInput:
    | Omit<Extract<OfflineQueueOp, { table: 'subjects'; action: 'upsert' }>, 'id' | 'createdAt'>
    | Omit<Extract<OfflineQueueOp, { table: 'subjects'; action: 'delete' }>, 'id' | 'createdAt'>
    | Omit<Extract<OfflineQueueOp, { table: 'sprint_logs'; action: 'insert' }>, 'id' | 'createdAt'>
    | Omit<Extract<OfflineQueueOp, { table: 'sprint_logs'; action: 'delete_by_subject' }>, 'id' | 'createdAt'>
    | Omit<Extract<OfflineQueueOp, { table: 'calendar_events'; action: 'upsert' }>, 'id' | 'createdAt'>
    | Omit<Extract<OfflineQueueOp, { table: 'calendar_events'; action: 'delete' }>, 'id' | 'createdAt'>
    | Omit<Extract<OfflineQueueOp, { table: 'schedule_blocks'; action: 'upsert' }>, 'id' | 'createdAt'>
    | Omit<Extract<OfflineQueueOp, { table: 'schedule_blocks'; action: 'delete' }>, 'id' | 'createdAt'>
    | Omit<Extract<OfflineQueueOp, { table: 'notebooks'; action: 'upsert' }>, 'id' | 'createdAt'>
    | Omit<Extract<OfflineQueueOp, { table: 'notebooks'; action: 'delete' }>, 'id' | 'createdAt'>
): void {
  const queue = readOfflineQueue();
  const nextOp = {
    ...opInput,
    id: generateOpId(),
    createdAt: Date.now(),
  } as OfflineQueueOp;

  // Compact duplicate upserts/deletes for the same recordId so the queue stays lean
  const filtered = queue.filter((existing) => {
    if (existing.userId !== nextOp.userId || existing.table !== nextOp.table) {
      return true;
    }
    if ('recordId' in existing && 'recordId' in nextOp) {
      if (existing.recordId === nextOp.recordId) {
        if (nextOp.action === 'delete') return false;
        if (existing.action === 'upsert' && nextOp.action === 'upsert') {
          return false;
        }
      }
    }
    return true;
  });

  writeOfflineQueue([...filtered, nextOp]);
}

async function executeQueuedOp(op: OfflineQueueOp): Promise<void> {
  if (!supabase) return;

  if (op.table === 'subjects') {
    if (op.action === 'upsert') {
      const { error } = await supabase
        .from('subjects')
        .upsert(op.row, { onConflict: 'id' });
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('subjects')
        .delete()
        .eq('id', op.recordId)
        .eq('user_id', op.userId);
      if (error) throw error;
    }
    return;
  }

  if (op.table === 'sprint_logs') {
    if (op.action === 'insert') {
      let result = await supabase
        .from('sprint_logs')
        .upsert(op.row, { onConflict: 'id' });
      if (result.error && result.error.code === '22P02') {
        const mins = Number(op.row.minutes) || 0;
        const intRow = {
          ...op.row,
          minutes: mins > 0 ? Math.max(1, Math.round(mins)) : 0,
        };
        result = await supabase
          .from('sprint_logs')
          .upsert(intRow, { onConflict: 'id' });
      }
      if (result.error) throw result.error;
    } else {
      const { error } = await supabase
        .from('sprint_logs')
        .delete()
        .eq('subject_id', op.subjectId)
        .eq('user_id', op.userId);
      if (error) throw error;
    }
    return;
  }

  if (op.table === 'calendar_events') {
    if (op.action === 'upsert') {
      const { error } = await supabase
        .from('calendar_events')
        .upsert(op.row, { onConflict: 'id' });
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('calendar_events')
        .delete()
        .eq('id', op.recordId)
        .eq('user_id', op.userId);
      if (error) throw error;
    }
    return;
  }

  if (op.table === 'schedule_blocks') {
    if (op.action === 'upsert') {
      const { error } = await supabase
        .from('schedule_blocks')
        .upsert(op.row, { onConflict: 'id' });
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('schedule_blocks')
        .delete()
        .eq('id', op.recordId)
        .eq('user_id', op.userId);
      if (error) throw error;
    }
    return;
  }

  if (op.table === 'notebooks') {
    if (op.action === 'upsert') {
      const cached = await readCachedNotebookByIdIDB(op.userId, op.recordId);
      if (!cached) return;
      const lightweightElements = cached.elements.map((el) => {
        if (el.type === 'image' && el.assetId) {
          const { dataUrl: _omitted, ...rest } = el;
          void _omitted;
          return rest;
        }
        return el;
      });
      const { error } = await supabase.from('notebooks').upsert(
        {
          id: cached.id,
          user_id: op.userId,
          title: cached.title,
          color: cached.color,
          board_theme: cached.boardTheme,
          layout_mode: cached.layoutMode,
          page_count: Math.max(1, Math.floor(cached.pageCount)),
          elements: lightweightElements,
          updated_at: cached.updatedAt,
        },
        { onConflict: 'id' }
      );
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('notebooks')
        .delete()
        .eq('id', op.recordId)
        .eq('user_id', op.userId);
      if (error) throw error;
    }
  }
}

let flushInFlight = false;

export async function flushOfflineQueue(
  userId: string
): Promise<{ syncedCount: number; remainingCount: number }> {
  if (!supabase || !isNavigatorOnline() || flushInFlight) {
    return { syncedCount: 0, remainingCount: getPendingQueueCount(userId) };
  }

  flushInFlight = true;
  let syncedCount = 0;

  try {
    const allOps = readOfflineQueue();
    const userOps = allOps.filter((op) => op.userId === userId);
    if (userOps.length === 0) {
      return { syncedCount: 0, remainingCount: 0 };
    }

    const completedIds = new Set<string>();

    for (const op of userOps) {
      if (!isNavigatorOnline()) break;
      try {
        await executeQueuedOp(op);
        completedIds.add(op.id);
        syncedCount += 1;
      } catch (err) {
        if (isNetworkError(err)) {
          // Stop flushing and keep remaining ops until connection returns
          break;
        }
        // Drop invalid/stale non-network op so queue doesn't jam permanently
        console.error('[OfflineSync] Error sincronizando operación:', op, err);
        completedIds.add(op.id);
      }
    }

    if (completedIds.size > 0) {
      const latestQueue = readOfflineQueue().filter(
        (op) => !completedIds.has(op.id)
      );
      writeOfflineQueue(latestQueue);
    }

    return {
      syncedCount,
      remainingCount: getPendingQueueCount(userId),
    };
  } finally {
    flushInFlight = false;
  }
}
