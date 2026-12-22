import type {
  BoardLayoutMode,
  BoardTheme,
  CreateNotebookInput,
  Notebook,
  NotebookColor,
} from '../types/notes';

const DB_NAME = 'sprint_examen_notes_db';
const DB_VERSION = 1;
const STORE_NAME = 'notebooks';
const SEEDED_FLAG_KEY = 'sprint_examen_notes_seeded_v1';

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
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
      color: 'miel',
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

function normalizeNotebook(raw: Notebook): Notebook {
  return {
    ...raw,
    layoutMode: raw.layoutMode === 'paged' ? 'paged' : 'free',
    pageCount:
      typeof raw.pageCount === 'number' && Number.isFinite(raw.pageCount)
        ? Math.max(1, Math.floor(raw.pageCount))
        : 1,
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
 * Asynchronous IndexedDB persistence service for Notebooks and vector Whiteboards.
 * Structured with clean Promise methods ready to migrate to a REST API backend.
 */
export const notesService = {
  async getNotebooks(): Promise<Notebook[]> {
    await ensureSeeded();
    const list = await getAllRaw();
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async getNotebookById(id: string): Promise<Notebook | null> {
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

  async createNotebook(input: CreateNotebookInput): Promise<Notebook> {
    await ensureSeeded();
    const now = new Date().toISOString();
    const created: Notebook = {
      id: generateId('nb'),
      title: input.title.trim() || 'Cuaderno sin título',
      color: input.color,
      boardTheme: 'cozy-light',
      layoutMode: 'free',
      pageCount: 1,
      panX: 0,
      panY: 0,
      zoom: 1,
      elements: [],
      createdAt: now,
      updatedAt: now,
    };
    await putRaw(created);
    return created;
  },

  async updateNotebookMeta(
    id: string,
    patch: Partial<Pick<Notebook, 'title' | 'color' | 'boardTheme'>>
  ): Promise<Notebook> {
    const existing = await this.getNotebookById(id);
    if (!existing) {
      throw new Error(`Notebook not found: ${id}`);
    }
    const updated: Notebook = {
      ...existing,
      ...patch,
      title: patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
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
    }
  ): Promise<Notebook> {
    const existing = await this.getNotebookById(id);
    if (!existing) {
      throw new Error(`Notebook not found: ${id}`);
    }
    const updated: Notebook = {
      ...existing,
      title: payload.title.trim() || existing.title,
      boardTheme: payload.boardTheme,
      layoutMode: payload.layoutMode,
      pageCount: Math.max(1, Math.floor(payload.pageCount)),
      panX: payload.panX,
      panY: payload.panY,
      zoom: payload.zoom,
      elements: payload.elements,
      updatedAt: new Date().toISOString(),
    };
    await putRaw(updated);
    return updated;
  },

  async deleteNotebook(id: string): Promise<void> {
    await deleteRaw(id);
  },

  async setNotebookColor(id: string, color: NotebookColor): Promise<Notebook> {
    return this.updateNotebookMeta(id, { color });
  },
};
