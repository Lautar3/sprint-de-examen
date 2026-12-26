import { resolveBroteaColorId } from '../constants/palette';
import {
  deleteCachedNotebookIDB,
  enqueueOfflineOp,
  isNavigatorOnline,
  isNetworkError,
  putCachedNotebookIDB,
  readCachedNotebookByIdIDB,
  readCachedNotebooksIDB,
  replaceCachedNotebooksIDB,
} from '../lib/offlineStorage';
import { supabase } from '../lib/supabase';
import type {
  BoardElement,
  BoardLayoutMode,
  BoardTheme,
  CreateNotebookInput,
  LocalAssetMetadata,
  Notebook,
  NotebookColor,
} from '../types/notes';
import { deleteAssets } from '../utils/localAssets';
import { deleteAssetFromDrive } from '../utils/googleDriveSync';

const DB_NAME = 'sprint_examen_notes_db';
const DB_VERSION = 1;
const STORE_NAME = 'notebooks';
const SEEDED_FLAG_KEY = 'sprint_examen_notes_seeded_v1';

const NOTEBOOK_COLUMNS =
  'id, user_id, title, color, board_theme, layout_mode, page_count, elements, updated_at';

interface NotebookRow {
  id: string;
  user_id: string;
  title: string;
  color: string | null;
  board_theme: BoardTheme | null;
  layout_mode: BoardLayoutMode | null;
  page_count: number | null;
  elements: BoardElement[] | null;
  updated_at: string;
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

function generateLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function mapNotebookRow(
  row: NotebookRow,
  viewport?: { panX: number; panY: number; zoom: number }
): Notebook {
  const updatedAt = row.updated_at || new Date().toISOString();
  return normalizeNotebook({
    id: row.id,
    title: row.title || 'Cuaderno sin título',
    color: resolveBroteaColorId(row.color),
    boardTheme: row.board_theme || 'cozy-light',
    layoutMode: row.layout_mode === 'paged' ? 'paged' : 'free',
    pageCount:
      typeof row.page_count === 'number' && Number.isFinite(row.page_count)
        ? Math.max(1, Math.floor(row.page_count))
        : 1,
    panX: viewport?.panX ?? 0,
    panY: viewport?.panY ?? 0,
    zoom: viewport?.zoom ?? 1,
    elements: Array.isArray(row.elements) ? row.elements : [],
    createdAt: updatedAt,
    updatedAt,
  });
}

function buildSeedNotebooks(): Notebook[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'nb_seed_analisis',
      title: 'Esquemas · Análisis Matemático II',
      color: 'salvia',
      boardTheme: 'cozy-light',
      layoutMode: 'free',
      pageCount: 1,
      panX: 80,
      panY: 60,
      zoom: 1,
      createdAt: now,
      updatedAt: now,
      elements: [
        {
          id: 'el_seed_sticky_1',
          type: 'sticky',
          x: 60,
          y: 70,
          width: 210,
          height: 190,
          tone: 'pergamino',
          text: 'Multiplicadores de Lagrange:\n∇f(x,y) = λ · ∇g(x,y)\ng(x,y) = k\n\nRecordar verificar puntos frontera.',
        },
        {
          id: 'el_seed_sticky_2',
          type: 'sticky',
          x: 340,
          y: 90,
          width: 200,
          height: 180,
          tone: 'salvia',
          text: 'Doble clic en cualquier Post-it para editar.\n\nProbá pegar capturas con Ctrl + V o curvar líneas.',
        },
        {
          id: 'el_seed_curve_1',
          type: 'shape',
          shapeKind: 'curve',
          color: '#567D46',
          strokeWidth: 3,
          x1: 278,
          y1: 155,
          x2: 332,
          y2: 155,
          mx: 305,
          my: 128,
          x: 0,
          y: 0,
          width: 0,
          height: 0,
        },
      ],
    },
    {
      id: 'nb_seed_algoritmos',
      title: 'Grafos y Árboles AVL',
      color: 'ambar',
      boardTheme: 'cozy-dark',
      layoutMode: 'free',
      pageCount: 1,
      panX: 60,
      panY: 50,
      zoom: 1,
      createdAt: now,
      updatedAt: now,
      elements: [
        {
          id: 'el_seed_sticky_3',
          type: 'sticky',
          x: 80,
          y: 80,
          width: 210,
          height: 185,
          tone: 'miel',
          text: 'Dijkstra:\nComplejidad O((V + E) log V) con cola de prioridad.\nSolo pesos no negativos.',
        },
      ],
    },
  ];
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openNotesDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB'));
    };
  });

  return dbPromise;
}

export function stripHeavyElementDataForSync(
  elements: BoardElement[]
): BoardElement[] {
  return elements.map((el) => {
    if (el.type === 'image' && el.assetId) {
      const { dataUrl: _omitted, ...lightweight } = el;
      void _omitted;
      return lightweight;
    }
    return el;
  });
}

export function extractPdfAssetFromElements(
  elements: BoardElement[]
): LocalAssetMetadata | null {
  const lockedPdfEls = elements.filter(
    (el) => el.type === 'image' && el.locked && el.assetId
  );
  if (lockedPdfEls.length === 0) return null;
  const first = lockedPdfEls[0];
  if (first.type !== 'image' || !first.assetId) return null;
  return {
    assetId: first.assetId,
    fileName: first.fileName || 'Documento.pdf',
    mimeType: first.mimeType || 'application/pdf',
    size: typeof first.size === 'number' ? first.size : 0,
    pageCount: first.pageCount ?? lockedPdfEls.length,
    driveFileId: first.driveFileId ?? null,
  };
}

export function extractNotebookAssetIds(
  elements: BoardElement[],
  pdfAsset?: LocalAssetMetadata | null
): string[] {
  const ids = new Set<string>();
  if (pdfAsset?.assetId) {
    ids.add(pdfAsset.assetId);
  }
  for (const el of elements) {
    if (el.type === 'image' && el.assetId) {
      ids.add(el.assetId);
    }
  }
  return Array.from(ids);
}

export function extractNotebookDriveFileIds(
  elements: BoardElement[],
  pdfAsset?: LocalAssetMetadata | null
): string[] {
  const ids = new Set<string>();
  if (pdfAsset?.driveFileId) {
    ids.add(pdfAsset.driveFileId);
  }
  for (const el of elements) {
    if (el.type === 'image' && el.driveFileId) {
      ids.add(el.driveFileId);
    }
  }
  return Array.from(ids);
}

function normalizeNotebook(raw: Notebook): Notebook {
  const rawElements = Array.isArray(raw.elements) ? raw.elements : [];
  const elements = stripHeavyElementDataForSync(rawElements);
  const derivedPdfAsset = extractPdfAssetFromElements(elements);
  return {
    ...raw,
    color: resolveBroteaColorId(raw.color),
    layoutMode: raw.layoutMode === 'paged' ? 'paged' : 'free',
    pageCount:
      typeof raw.pageCount === 'number' && Number.isFinite(raw.pageCount)
        ? Math.max(1, Math.floor(raw.pageCount))
        : 1,
    elements,
    pdfAsset: raw.pdfAsset ?? derivedPdfAsset,
  };
}

async function getAllRaw(): Promise<Notebook[]> {
  const db = await openNotesDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () =>
      resolve(((req.result as Notebook[]) ?? []).map(normalizeNotebook));
    req.onerror = () => reject(req.error);
  });
}

async function putRaw(notebook: Notebook): Promise<void> {
  const db = await openNotesDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(notebook);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteRaw(id: string): Promise<void> {
  const db = await openNotesDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function ensureSeeded(): Promise<void> {
  try {
    if (localStorage.getItem(SEEDED_FLAG_KEY) === 'true') {
      return;
    }
    const existing = await getAllRaw();
    if (existing.length === 0) {
      const seeds = buildSeedNotebooks();
      for (const nb of seeds) {
        await putRaw(nb);
      }
    }
    localStorage.setItem(SEEDED_FLAG_KEY, 'true');
  } catch {
    // Ignore storage seeding edge cases
  }
}

/**
 * Persistence service for Notebooks and vector Whiteboards.
 * Uses Supabase cloud sync with IndexedDB offline mirror (including attached PDFs)
 * for authenticated users, and IndexedDB for guest mode.
 */
export const notesService = {
  async getNotebooks(userId?: string | null): Promise<Notebook[]> {
    if (userId && supabase) {
      if (!isNavigatorOnline()) {
        return (await readCachedNotebooksIDB(userId)).map(normalizeNotebook);
      }
      try {
        const { data, error } = await supabase
          .from('notebooks')
          .select(NOTEBOOK_COLUMNS)
          .eq('user_id', userId)
          .order('updated_at', { ascending: false });

        if (error) throw error;
        const mapped = ((data ?? []) as NotebookRow[]).map((row) =>
          mapNotebookRow(row)
        );
        await replaceCachedNotebooksIDB(userId, mapped);
        return mapped;
      } catch (err) {
        if (isNetworkError(err)) {
          return (await readCachedNotebooksIDB(userId)).map(normalizeNotebook);
        }
        throw err;
      }
    }

    await ensureSeeded();
    const list = await getAllRaw();
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async getNotebookById(
    id: string,
    userId?: string | null
  ): Promise<Notebook | null> {
    if (userId && supabase) {
      if (!isNavigatorOnline()) {
        const cached = await readCachedNotebookByIdIDB(userId, id);
        return cached ? normalizeNotebook(cached) : null;
      }
      try {
        const { data, error } = await supabase
          .from('notebooks')
          .select(NOTEBOOK_COLUMNS)
          .eq('id', id)
          .eq('user_id', userId)
          .maybeSingle();

        if (error) throw error;
        if (!data) return null;
        const mapped = mapNotebookRow(data as NotebookRow);
        await putCachedNotebookIDB(userId, mapped);
        return mapped;
      } catch (err) {
        if (isNetworkError(err)) {
          const cached = await readCachedNotebookByIdIDB(userId, id);
          return cached ? normalizeNotebook(cached) : null;
        }
        throw err;
      }
    }

    await ensureSeeded();
    const db = await openNotesDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const res = req.result as Notebook | undefined;
        resolve(res ? normalizeNotebook(res) : null);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async createNotebook(
    input: CreateNotebookInput,
    userId?: string | null
  ): Promise<Notebook> {
    const now = new Date().toISOString();
    const title = input.title.trim() || 'Cuaderno sin título';
    const layoutMode: BoardLayoutMode = input.initialLayoutMode ?? 'free';
    const pageCount = Math.max(1, Math.floor(input.initialPageCount ?? 1));
    const boardTheme: BoardTheme = input.initialBoardTheme ?? 'cozy-light';
    const elements = Array.isArray(input.initialElements)
      ? stripHeavyElementDataForSync(input.initialElements)
      : [];
    const pdfAsset =
      input.initialPdfAsset ?? extractPdfAssetFromElements(elements);

    if (userId && supabase) {
      const created: Notebook = normalizeNotebook({
        id: generateUuid(),
        title,
        color: resolveBroteaColorId(input.color),
        boardTheme,
        layoutMode,
        pageCount,
        panX: 0,
        panY: 0,
        zoom: 1,
        elements,
        pdfAsset,
        createdAt: now,
        updatedAt: now,
      });

      await putCachedNotebookIDB(userId, created);

      if (!isNavigatorOnline()) {
        enqueueOfflineOp({
          userId,
          table: 'notebooks',
          action: 'upsert',
          recordId: created.id,
        });
        return created;
      }

      try {
        const { data, error } = await supabase
          .from('notebooks')
          .insert({
            id: created.id,
            user_id: userId,
            title: created.title,
            color: created.color,
            board_theme: created.boardTheme,
            layout_mode: created.layoutMode,
            page_count: created.pageCount,
            elements: created.elements,
            updated_at: created.updatedAt,
          })
          .select(NOTEBOOK_COLUMNS)
          .single();

        if (error) throw error;
        const mapped = mapNotebookRow(data as NotebookRow);
        await putCachedNotebookIDB(userId, mapped);
        return mapped;
      } catch (err) {
        if (isNetworkError(err)) {
          enqueueOfflineOp({
            userId,
            table: 'notebooks',
            action: 'upsert',
            recordId: created.id,
          });
          return created;
        }
        throw err;
      }
    }

    await ensureSeeded();
    const created: Notebook = normalizeNotebook({
      id: generateLocalId('nb'),
      title,
      color: resolveBroteaColorId(input.color),
      boardTheme,
      layoutMode,
      pageCount,
      panX: 0,
      panY: 0,
      zoom: 1,
      elements,
      pdfAsset,
      createdAt: now,
      updatedAt: now,
    });
    await putRaw(created);
    return created;
  },

  async updateNotebookMeta(
    id: string,
    patch: Partial<Pick<Notebook, 'title' | 'color' | 'boardTheme'>>,
    userId?: string | null
  ): Promise<Notebook> {
    if (userId && supabase) {
      const now = new Date().toISOString();
      const cached = await readCachedNotebookByIdIDB(userId, id);
      const optimistic: Notebook | null = cached
        ? normalizeNotebook({
            ...cached,
            ...patch,
            title:
              patch.title !== undefined
                ? patch.title.trim() || cached.title
                : cached.title,
            color:
              patch.color !== undefined
                ? resolveBroteaColorId(patch.color)
                : cached.color,
            updatedAt: now,
          })
        : null;

      if (optimistic) {
        await putCachedNotebookIDB(userId, optimistic);
      }

      if (!isNavigatorOnline() && optimistic) {
        enqueueOfflineOp({
          userId,
          table: 'notebooks',
          action: 'upsert',
          recordId: id,
        });
        return optimistic;
      }

      const updatePayload: Record<string, unknown> = {
        updated_at: now,
      };
      if (patch.title !== undefined && patch.title.trim()) {
        updatePayload.title = patch.title.trim();
      }
      if (patch.color !== undefined) {
        updatePayload.color = resolveBroteaColorId(patch.color);
      }
      if (patch.boardTheme !== undefined) {
        updatePayload.board_theme = patch.boardTheme;
      }

      try {
        const { data, error } = await supabase
          .from('notebooks')
          .update(updatePayload)
          .eq('id', id)
          .eq('user_id', userId)
          .select(NOTEBOOK_COLUMNS)
          .single();

        if (error) throw error;
        const mapped = mapNotebookRow(data as NotebookRow);
        await putCachedNotebookIDB(userId, mapped);
        return mapped;
      } catch (err) {
        if (isNetworkError(err) && optimistic) {
          enqueueOfflineOp({
            userId,
            table: 'notebooks',
            action: 'upsert',
            recordId: id,
          });
          return optimistic;
        }
        throw err;
      }
    }

    const existing = await this.getNotebookById(id);
    if (!existing) {
      throw new Error(`Notebook not found: ${id}`);
    }
    const updated: Notebook = {
      ...existing,
      ...patch,
      title:
        patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
      updatedAt: new Date().toISOString(),
    };
    await putRaw(updated);
    return updated;
  },

  async saveNotebookBoard(
    id: string,
    payload: {
      elements: Notebook['elements'];
      panX: number;
      panY: number;
      zoom: number;
      boardTheme: BoardTheme;
      layoutMode: BoardLayoutMode;
      pageCount: number;
      title: string;
    },
    userId?: string | null
  ): Promise<Notebook> {
    const now = new Date().toISOString();
    const safePageCount = Math.max(1, Math.floor(payload.pageCount));
    const safeElements = stripHeavyElementDataForSync(payload.elements);
    const derivedPdfAsset = extractPdfAssetFromElements(safeElements);

    if (userId && supabase) {
      const cached = await readCachedNotebookByIdIDB(userId, id);
      const optimistic: Notebook = normalizeNotebook({
        id,
        title: payload.title.trim() || cached?.title || 'Cuaderno sin título',
        color: cached?.color ?? 'salvia',
        boardTheme: payload.boardTheme,
        layoutMode: payload.layoutMode,
        pageCount: safePageCount,
        panX: payload.panX,
        panY: payload.panY,
        zoom: payload.zoom,
        elements: safeElements,
        pdfAsset: derivedPdfAsset,
        createdAt: cached?.createdAt ?? now,
        updatedAt: now,
      });

      await putCachedNotebookIDB(userId, optimistic);

      if (!isNavigatorOnline()) {
        enqueueOfflineOp({
          userId,
          table: 'notebooks',
          action: 'upsert',
          recordId: id,
        });
        return optimistic;
      }

      try {
        const { data, error } = await supabase
          .from('notebooks')
          .update({
            title: optimistic.title,
            board_theme: payload.boardTheme,
            layout_mode: payload.layoutMode,
            page_count: safePageCount,
            elements: safeElements,
            updated_at: now,
          })
          .eq('id', id)
          .eq('user_id', userId)
          .select(NOTEBOOK_COLUMNS)
          .single();

        if (error) throw error;
        const mapped = mapNotebookRow(data as NotebookRow, {
          panX: payload.panX,
          panY: payload.panY,
          zoom: payload.zoom,
        });
        await putCachedNotebookIDB(userId, mapped);
        return mapped;
      } catch (err) {
        if (isNetworkError(err)) {
          enqueueOfflineOp({
            userId,
            table: 'notebooks',
            action: 'upsert',
            recordId: id,
          });
          return optimistic;
        }
        throw err;
      }
    }

    const existing = await this.getNotebookById(id);
    if (!existing) {
      throw new Error(`Notebook not found: ${id}`);
    }
    const updated: Notebook = normalizeNotebook({
      ...existing,
      title: payload.title.trim() || existing.title,
      boardTheme: payload.boardTheme,
      layoutMode: payload.layoutMode,
      pageCount: safePageCount,
      panX: payload.panX,
      panY: payload.panY,
      zoom: payload.zoom,
      elements: safeElements,
      pdfAsset: derivedPdfAsset,
      updatedAt: now,
    });
    await putRaw(updated);
    return updated;
  },

  async attachDriveFileIdToAsset(
    assetId: string,
    driveFileId: string,
    userId?: string | null,
    notebooksHint?: Notebook[]
  ): Promise<Notebook[]> {
    if (!assetId || !driveFileId) return [];

    const sourceList =
      notebooksHint && notebooksHint.length > 0
        ? notebooksHint
        : await this.getNotebooks(userId);

    const updatedList: Notebook[] = [];

    for (const nb of sourceList) {
      const hasMatch =
        nb.pdfAsset?.assetId === assetId ||
        nb.elements.some((el) => el.type === 'image' && el.assetId === assetId);

      if (!hasMatch) continue;

      const nextElements = nb.elements.map((el) =>
        el.type === 'image' && el.assetId === assetId
          ? { ...el, driveFileId }
          : el
      );

      const saved = await this.saveNotebookBoard(
        nb.id,
        {
          elements: nextElements,
          panX: nb.panX,
          panY: nb.panY,
          zoom: nb.zoom,
          boardTheme: nb.boardTheme,
          layoutMode: nb.layoutMode,
          pageCount: nb.pageCount,
          title: nb.title,
        },
        userId
      );
      updatedList.push(saved);
    }

    return updatedList;
  },

  async deleteNotebook(
    id: string,
    userId?: string | null,
    knownAssetIds?: string[],
    knownDriveFileIds?: string[]
  ): Promise<void> {
    const assetIdsToDelete = new Set<string>(knownAssetIds ?? []);
    const driveIdsToDelete = new Set<string>(knownDriveFileIds ?? []);

    const scheduleDriveDeletes = () => {
      if (driveIdsToDelete.size === 0) return;
      for (const driveFileId of driveIdsToDelete) {
        void deleteAssetFromDrive(driveFileId);
      }
    };

    if (userId && supabase) {
      const cached = await readCachedNotebookByIdIDB(userId, id);
      if (cached) {
        for (const assetId of extractNotebookAssetIds(cached.elements, cached.pdfAsset)) {
          assetIdsToDelete.add(assetId);
        }
        for (const driveId of extractNotebookDriveFileIds(cached.elements, cached.pdfAsset)) {
          driveIdsToDelete.add(driveId);
        }
      }

      await deleteCachedNotebookIDB(userId, id);
      await deleteAssets(assetIdsToDelete);
      scheduleDriveDeletes();

      if (!isNavigatorOnline()) {
        enqueueOfflineOp({
          userId,
          table: 'notebooks',
          action: 'delete',
          recordId: id,
        });
        return;
      }

      try {
        const { error } = await supabase
          .from('notebooks')
          .delete()
          .eq('id', id)
          .eq('user_id', userId);

        if (error) throw error;
      } catch (err) {
        if (isNetworkError(err)) {
          enqueueOfflineOp({
            userId,
            table: 'notebooks',
            action: 'delete',
            recordId: id,
          });
          return;
        }
        throw err;
      }
      return;
    }

    const existing = await this.getNotebookById(id);
    if (existing) {
      for (const assetId of extractNotebookAssetIds(existing.elements, existing.pdfAsset)) {
        assetIdsToDelete.add(assetId);
      }
      for (const driveId of extractNotebookDriveFileIds(existing.elements, existing.pdfAsset)) {
        driveIdsToDelete.add(driveId);
      }
    }
    await deleteRaw(id);
    await deleteAssets(assetIdsToDelete);
    scheduleDriveDeletes();
  },

  async setNotebookColor(
    id: string,
    color: NotebookColor,
    userId?: string | null
  ): Promise<Notebook> {
    return this.updateNotebookMeta(id, { color }, userId);
  },
};
