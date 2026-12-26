export interface LocalAssetRecord {
  id: string;
  userId: string;
  name: string;
  mimeType: string;
  size: number;
  blob: Blob;
  updatedAt: string;
  driveFileId?: string | null;
}

export interface SaveAssetInput {
  id?: string;
  userId?: string | null;
  name: string;
  mimeType: string;
  size?: number;
  blob: Blob;
  driveFileId?: string | null;
}

export interface StorageUsageEstimate {
  usageBytes: number;
  quotaBytes: number | null;
  persisted: boolean | null;
  assetCount: number;
  assetsBytes: number;
}

const LOCAL_ASSETS_DB = 'brotea_local_assets_db';
const LOCAL_ASSETS_DB_VERSION = 1;
const ASSETS_STORE = 'assets';
const GUEST_ASSET_USER_ID = 'guest';

let assetsDbPromise: Promise<IDBDatabase> | null = null;
let didRequestPersist = false;

export function normalizeAssetUserId(userId?: string | null): string {
  const trimmed = userId?.trim();
  return trimmed ? trimmed : GUEST_ASSET_USER_ID;
}

export function generateAssetId(prefix: 'pdf' | 'img' = 'pdf'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `asset_${prefix}_${crypto.randomUUID()}`;
  }
  return `asset_${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function openLocalAssetsDB(): Promise<IDBDatabase> {
  if (assetsDbPromise) return assetsDbPromise;

  assetsDbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no está disponible en este navegador.'));
      return;
    }

    const request = indexedDB.open(LOCAL_ASSETS_DB, LOCAL_ASSETS_DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ASSETS_STORE)) {
        const store = db.createObjectStore(ASSETS_STORE, { keyPath: 'id' });
        store.createIndex('userId', 'userId', { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        assetsDbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      assetsDbPromise = null;
      reject(request.error ?? new Error('No se pudo abrir la base local de archivos.'));
    };
  });

  return assetsDbPromise;
}

async function requestPersistentStorageOnce(): Promise<void> {
  if (didRequestPersist) return;
  didRequestPersist = true;

  if (typeof navigator === 'undefined') return;
  const storage = navigator.storage;
  if (!storage || typeof storage.persist !== 'function') return;

  try {
    const alreadyPersisted =
      typeof storage.persisted === 'function' ? await storage.persisted() : false;
    if (!alreadyPersisted) {
      await storage.persist();
    }
  } catch {
    // Best-effort persistence request; ignore unsupported environments
  }
}

export async function saveAsset(
  input: SaveAssetInput
): Promise<LocalAssetRecord> {
  const db = await openLocalAssetsDB();

  const record: LocalAssetRecord = {
    id: input.id?.trim() || generateAssetId(input.mimeType === 'application/pdf' ? 'pdf' : 'img'),
    userId: normalizeAssetUserId(input.userId),
    name: input.name.trim() || 'archivo',
    mimeType: input.mimeType || input.blob.type || 'application/octet-stream',
    size: typeof input.size === 'number' && input.size >= 0 ? input.size : input.blob.size,
    blob: input.blob,
    updatedAt: new Date().toISOString(),
    driveFileId: input.driveFileId ?? null,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(ASSETS_STORE, 'readwrite');
    const store = tx.objectStore(ASSETS_STORE);
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo guardar el archivo local.'));
    tx.onabort = () => reject(tx.error ?? new Error('Transacción cancelada al guardar archivo.'));
  });

  // Request persistent storage on first saved file to reduce eviction risk
  void requestPersistentStorageOnce();

  return record;
}

export async function getAsset(id: string): Promise<LocalAssetRecord | null> {
  if (!id) return null;
  try {
    const db = await openLocalAssetsDB();
    return await new Promise<LocalAssetRecord | null>((resolve, reject) => {
      const tx = db.transaction(ASSETS_STORE, 'readonly');
      const store = tx.objectStore(ASSETS_STORE);
      const req = store.get(id);
      req.onsuccess = () => {
        const res = req.result as LocalAssetRecord | undefined;
        resolve(res ?? null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteAsset(id: string): Promise<void> {
  if (!id) return;
  try {
    const db = await openLocalAssetsDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ASSETS_STORE, 'readwrite');
      const store = tx.objectStore(ASSETS_STORE);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore delete failures gracefully
  }
}

export async function updateAssetDriveFileId(
  id: string,
  driveFileId: string | null
): Promise<LocalAssetRecord | null> {
  if (!id) return null;
  const existing = await getAsset(id);
  if (!existing) return null;

  const updated: LocalAssetRecord = {
    ...existing,
    driveFileId,
    updatedAt: new Date().toISOString(),
  };

  const db = await openLocalAssetsDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(ASSETS_STORE, 'readwrite');
    const store = tx.objectStore(ASSETS_STORE);
    store.put(updated);
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error('No se pudo actualizar driveFileId en IndexedDB.'));
  });

  return updated;
}

export async function listPendingDriveAssets(
  userId?: string | null
): Promise<LocalAssetRecord[]> {
  const all = await listAssetsByUser(userId);
  return all.filter((asset) => !asset.driveFileId);
}

export async function deleteAssets(ids: Iterable<string>): Promise<void> {
  const uniqueIds = Array.from(new Set(ids)).filter(Boolean);
  if (uniqueIds.length === 0) return;

  try {
    const db = await openLocalAssetsDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ASSETS_STORE, 'readwrite');
      const store = tx.objectStore(ASSETS_STORE);
      for (const id of uniqueIds) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore batch delete failures gracefully
  }
}

export async function listAssetsByUser(
  userId?: string | null
): Promise<LocalAssetRecord[]> {
  try {
    const db = await openLocalAssetsDB();
    const targetUserId = normalizeAssetUserId(userId);
    return await new Promise<LocalAssetRecord[]>((resolve, reject) => {
      const tx = db.transaction(ASSETS_STORE, 'readonly');
      const store = tx.objectStore(ASSETS_STORE);
      const idx = store.index('userId');
      const req = idx.getAll(targetUserId);
      req.onsuccess = () => {
        const rows = (req.result as LocalAssetRecord[]) ?? [];
        rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function listAllAssetsInternal(): Promise<LocalAssetRecord[]> {
  try {
    const db = await openLocalAssetsDB();
    return await new Promise<LocalAssetRecord[]>((resolve, reject) => {
      const tx = db.transaction(ASSETS_STORE, 'readonly');
      const store = tx.objectStore(ASSETS_STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as LocalAssetRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getStorageUsage(
  userId?: string | null
): Promise<StorageUsageEstimate> {
  let usageBytes = 0;
  let quotaBytes: number | null = null;
  let persisted: boolean | null = null;

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        if (typeof est.usage === 'number' && Number.isFinite(est.usage)) {
          usageBytes = est.usage;
        }
        if (typeof est.quota === 'number' && Number.isFinite(est.quota) && est.quota > 0) {
          quotaBytes = est.quota;
        }
      }
    } catch {
      // Ignore estimate errors
    }

    try {
      if (typeof navigator.storage.persisted === 'function') {
        persisted = await navigator.storage.persisted();
      }
    } catch {
      // Ignore persisted check errors
    }
  }

  const assets =
    userId === undefined
      ? await listAllAssetsInternal()
      : await listAssetsByUser(userId);

  const assetsBytes = assets.reduce(
    (sum, item) => sum + (item.size || item.blob?.size || 0),
    0
  );

  // Fallback to summed local assets if browser estimate returns 0 while assets exist
  if (usageBytes === 0 && assetsBytes > 0) {
    usageBytes = assetsBytes;
  }

  return {
    usageBytes,
    quotaBytes,
    persisted,
    assetCount: assets.length,
    assetsBytes,
  };
}

export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb >= 100 ? Math.round(mb) : mb.toFixed(1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}
