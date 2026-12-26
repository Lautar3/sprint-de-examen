import {
  getAsset,
  listPendingDriveAssets,
  updateAssetDriveFileId,
  type LocalAssetRecord,
} from './localAssets';

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const BROTEA_FOLDER_NAME = 'Brotea';
const DRIVE_ENABLED_FLAG_KEY = 'brotea_gdrive_enabled';
const TOKEN_EXPIRY_BUFFER_MS = 60_000;

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisErrorResponse {
  type?: string;
  message?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: '' | 'none' | 'consent' | 'select_account' }) => void;
}

interface GoogleIdentityGlobal {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (response: GisTokenResponse) => void;
        error_callback?: (error: GisErrorResponse) => void;
      }) => GisTokenClient;
      revoke?: (token: string, done?: () => void) => void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentityGlobal;
  }
}

export class GoogleDriveAuthError extends Error {
  constructor(message = 'Tu sesión de Google Drive venció. Volvé a conectarla para continuar.') {
    super(message);
    this.name = 'GoogleDriveAuthError';
  }
}

export interface GoogleDriveConnectionState {
  isConfigured: boolean;
  isConnected: boolean;
  needsReconnect: boolean;
  expiresAt: number | null;
}

let inMemoryAccessToken: string | null = null;
let tokenExpiresAt: number | null = null;
let cachedFolderId: string | null = null;
let gisLoadPromise: Promise<void> | null = null;
let cachedTokenClient: GisTokenClient | null = null;
let cachedTokenClientId: string | null = null;
let pendingTokenRequest: {
  resolve: (token: string) => void;
  reject: (err: Error) => void;
} | null = null;

const stateListeners = new Set<() => void>();

function notifyStateChange(): void {
  for (const listener of stateListeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber errors
    }
  }
}

function readDriveEnabledFlag(): boolean {
  try {
    return localStorage.getItem(DRIVE_ENABLED_FLAG_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeDriveEnabledFlag(enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.setItem(DRIVE_ENABLED_FLAG_KEY, 'true');
    } else {
      localStorage.removeItem(DRIVE_ENABLED_FLAG_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getGoogleClientId(): string {
  return import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '';
}

export function isGoogleDriveConfigured(): boolean {
  return getGoogleClientId().length > 0;
}

function clearInMemoryTokenOnly(): void {
  const hadToken = inMemoryAccessToken !== null;
  inMemoryAccessToken = null;
  tokenExpiresAt = null;
  cachedFolderId = null;
  if (hadToken) {
    notifyStateChange();
  }
}

export function getGoogleDriveToken(): string | null {
  if (!inMemoryAccessToken || !tokenExpiresAt) {
    return null;
  }
  if (Date.now() >= tokenExpiresAt - TOKEN_EXPIRY_BUFFER_MS) {
    clearInMemoryTokenOnly();
    return null;
  }
  return inMemoryAccessToken;
}

export function isGoogleDriveConnected(): boolean {
  return getGoogleDriveToken() !== null;
}

export function getGoogleDriveState(): GoogleDriveConnectionState {
  const validToken = getGoogleDriveToken();
  const isConnected = validToken !== null;
  const wasEnabled = readDriveEnabledFlag();
  return {
    isConfigured: isGoogleDriveConfigured(),
    isConnected,
    needsReconnect: !isConnected && wasEnabled,
    expiresAt: isConnected ? tokenExpiresAt : null,
  };
}

export function subscribeGoogleDriveState(listener: () => void): () => void {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(
      new Error('Google Identity Services solo está disponible en el navegador.')
    );
  }

  if (window.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve();
  }

  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`
    );

    const handleReady = () => {
      if (window.google?.accounts?.oauth2?.initTokenClient) {
        resolve();
      } else {
        gisLoadPromise = null;
        reject(new Error('Google Identity Services no terminó de inicializarse.'));
      }
    };

    const handleError = () => {
      gisLoadPromise = null;
      reject(
        new Error(
          'No se pudo cargar Google Identity Services. Revisá tu conexión o bloqueador de anuncios.'
        )
      );
    };

    if (existing) {
      if (window.google?.accounts?.oauth2?.initTokenClient) {
        resolve();
        return;
      }
      if (existing.dataset.gisState === 'error') {
        // Script previously failed (e.g., started offline); remove and re-inject cleanly
        existing.remove();
      } else {
        existing.addEventListener('load', handleReady, { once: true });
        existing.addEventListener('error', handleError, { once: true });
        return;
      }
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.gisState = 'loaded';
      handleReady();
    };
    script.onerror = () => {
      script.dataset.gisState = 'error';
      handleError();
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

function ensureTokenClientSync(clientId: string): GisTokenClient | null {
  if (!clientId || typeof window === 'undefined') return null;

  if (cachedTokenClient && cachedTokenClientId === clientId) {
    return cachedTokenClient;
  }

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2?.initTokenClient) {
    return null;
  }

  cachedTokenClientId = clientId;
  cachedTokenClient = oauth2.initTokenClient({
    client_id: clientId,
    scope: DRIVE_SCOPE,
    callback: (response) => {
      const pending = pendingTokenRequest;
      pendingTokenRequest = null;

      if (response.error || !response.access_token) {
        const reason =
          response.error_description ||
          response.error ||
          'No se obtuvo autorización de Google Drive.';
        pending?.reject(new GoogleDriveAuthError(reason));
        return;
      }

      const expiresInSec =
        typeof response.expires_in === 'number' && response.expires_in > 0
          ? response.expires_in
          : 3600;

      inMemoryAccessToken = response.access_token;
      tokenExpiresAt = Date.now() + expiresInSec * 1000;
      cachedFolderId = null;
      writeDriveEnabledFlag(true);
      notifyStateChange();
      pending?.resolve(response.access_token);
    },
    error_callback: (err) => {
      const pending = pendingTokenRequest;
      pendingTokenRequest = null;

      if (err.type === 'popup_closed') {
        pending?.reject(
          new Error('Cerraste la ventana antes de autorizar Google Drive.')
        );
        return;
      }
      if (err.type === 'popup_failed_to_open') {
        pending?.reject(
          new Error(
            'El navegador bloqueó la ventana emergente de Google. Permití popups para Brotea e intentá de nuevo.'
          )
        );
        return;
      }
      pending?.reject(
        new Error(
          err.message || 'No se pudo completar la conexión con Google Drive.'
        )
      );
    },
  });

  return cachedTokenClient;
}

/**
 * Preloads Google Identity Services and pre-initializes the OAuth2 token client
 * ahead of user clicks so requestAccessToken() runs synchronously on user gesture.
 */
export async function preloadGoogleDriveClient(): Promise<boolean> {
  const clientId = getGoogleClientId();
  if (!clientId) return false;

  if (ensureTokenClientSync(clientId)) {
    return true;
  }

  try {
    await loadGoogleIdentityScript();
    return ensureTokenClientSync(clientId) !== null;
  } catch {
    return false;
  }
}

/**
 * Prompts the user via Google Identity Services OAuth2 Token Client (scope: drive.file)
 * and stores the resulting access_token in memory along with its expiration timestamp.
 * Calls tokenClient.requestAccessToken() synchronously when GIS is ready so browsers
 * and PWAs (Edge/Chrome) preserve the user-gesture activation for the popup.
 */
export function connectGoogleDrive(options?: {
  prompt?: '' | 'consent' | 'select_account';
}): Promise<string> {
  const clientId = getGoogleClientId();
  if (!clientId) {
    return Promise.reject(
      new Error(
        'Falta configurar VITE_GOOGLE_CLIENT_ID en las variables de entorno.'
      )
    );
  }

  const readyClient = ensureTokenClientSync(clientId);
  if (!readyClient) {
    // Trigger preload for the next click and avoid calling window.open outside a user gesture
    void preloadGoogleDriveClient();
    return Promise.reject(
      new Error(
        'Google Drive todavía se está inicializando. Tocá "Conectar Google Drive" de nuevo en un segundo.'
      )
    );
  }

  if (pendingTokenRequest) {
    pendingTokenRequest.reject(
      new Error('Se inició una nueva solicitud de conexión con Google Drive.')
    );
    pendingTokenRequest = null;
  }

  return new Promise<string>((resolve, reject) => {
    pendingTokenRequest = { resolve, reject };
    try {
      readyClient.requestAccessToken({ prompt: options?.prompt ?? '' });
    } catch (err) {
      pendingTokenRequest = null;
      reject(
        err instanceof Error
          ? err
          : new Error('No se pudo abrir la ventana de autorización de Google.')
      );
    }
  });
}

export async function disconnectGoogleDrive(): Promise<void> {
  const tokenToRevoke = inMemoryAccessToken;
  inMemoryAccessToken = null;
  tokenExpiresAt = null;
  cachedFolderId = null;
  writeDriveEnabledFlag(false);
  notifyStateChange();

  if (tokenToRevoke && window.google?.accounts?.oauth2?.revoke) {
    try {
      await new Promise<void>((resolve) => {
        window.google?.accounts?.oauth2?.revoke?.(tokenToRevoke, () => resolve());
        window.setTimeout(resolve, 1500);
      });
    } catch {
      // Ignore revoke network errors cleanly
    }
  }
}

async function driveFetch(
  url: string,
  token: string,
  init?: RequestInit
): Promise<Response> {
  if (!token) {
    clearInMemoryTokenOnly();
    throw new GoogleDriveAuthError();
  }

  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(url, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    clearInMemoryTokenOnly();
    throw new GoogleDriveAuthError(
      'Tu sesión de Google Drive venció. Volvé a conectarla para sincronizar.'
    );
  }

  return response;
}

/**
 * Finds the app-created "Brotea" folder in the user's Google Drive or creates it if missing.
 */
export async function getOrCreateBroteaFolder(token: string): Promise<string> {
  if (cachedFolderId) {
    return cachedFolderId;
  }

  const query = [
    `name='${BROTEA_FOLDER_NAME}'`,
    `mimeType='application/vnd.google-apps.folder'`,
    'trashed=false',
  ].join(' and ');

  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    query
  )}&fields=files(id,name)&spaces=drive&pageSize=1`;

  const searchRes = await driveFetch(searchUrl, token, { method: 'GET' });
  if (!searchRes.ok) {
    throw new Error('No se pudo buscar la carpeta Brotea en Google Drive.');
  }

  const searchData = (await searchRes.json()) as {
    files?: { id?: string; name?: string }[];
  };
  const existingId = searchData.files?.[0]?.id;
  if (existingId) {
    cachedFolderId = existingId;
    return existingId;
  }

  const createRes = await driveFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id',
    token,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: BROTEA_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );

  if (!createRes.ok) {
    throw new Error('No se pudo crear la carpeta Brotea en Google Drive.');
  }

  const created = (await createRes.json()) as { id?: string };
  if (!created.id) {
    throw new Error('Google Drive no devolvió el identificador de la carpeta.');
  }

  cachedFolderId = created.id;
  return created.id;
}

/**
 * Uploads an IndexedDB LocalAssetRecord Blob to the user's Brotea folder in Google Drive
 * via multipart/related upload (zero base64 encoding) and returns its driveFileId.
 */
export async function uploadAssetToDrive(
  asset: LocalAssetRecord,
  token: string
): Promise<string> {
  const folderId = await getOrCreateBroteaFolder(token);
  const boundary = `brotea_drive_boundary_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;

  const safeMimeType =
    asset.mimeType || asset.blob.type || 'application/octet-stream';
  const metadata = {
    name: asset.name || 'archivo',
    mimeType: safeMimeType,
    parents: [folderId],
    appProperties: {
      broteaAssetId: asset.id,
    },
  };

  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${safeMimeType}\r\n\r\n`;

  const closingPart = `\r\n--${boundary}--`;
  const multipartBody = new Blob([metadataPart, asset.blob, closingPart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const res = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
    token,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!res.ok) {
    if (res.status === 404) {
      // Folder may have been deleted externally; invalidate cache once
      cachedFolderId = null;
    }
    throw new Error(`No se pudo subir "${asset.name}" a Google Drive.`);
  }

  const data = (await res.json()) as { id?: string };
  if (!data.id) {
    throw new Error('Google Drive no devolvió el ID del archivo subido.');
  }
  return data.id;
}

/**
 * Downloads a file from Google Drive as a binary Blob (alt=media) to cache in IndexedDB.
 */
export async function downloadAssetFromDrive(
  driveFileId: string,
  token: string
): Promise<Blob> {
  if (!driveFileId) {
    throw new Error('Falta el identificador del archivo en Google Drive.');
  }

  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
    driveFileId
  )}?alt=media`;

  const res = await driveFetch(url, token, { method: 'GET' });
  if (res.status === 404) {
    throw new Error(
      'Este archivo ya no existe en tu Google Drive (puede haberse borrado o movido a la papelera).'
    );
  }
  if (!res.ok) {
    throw new Error('No se pudo descargar el archivo desde Google Drive.');
  }

  return res.blob();
}

/**
 * Best-effort deletion of a file in Google Drive when the user deletes a notebook or asset.
 * Never throws or blocks local deletion if Drive is disconnected or the request fails.
 */
export async function deleteAssetFromDrive(
  driveFileId: string,
  token?: string | null
): Promise<boolean> {
  if (!driveFileId) return false;
  const activeToken = token ?? getGoogleDriveToken();
  if (!activeToken) return false;

  try {
    const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      driveFileId
    )}`;
    const res = await driveFetch(url, activeToken, { method: 'DELETE' });
    if (res.ok || res.status === 404) {
      return true;
    }
    console.warn(
      `[GoogleDrive] No se pudo eliminar ${driveFileId} en Drive (HTTP ${res.status}).`
    );
    return false;
  } catch (err) {
    console.warn('[GoogleDrive] Error eliminando archivo en Drive:', err);
    return false;
  }
}

/**
 * Uploads an IndexedDB asset to Google Drive (if connected) and persists its driveFileId in IndexedDB.
 */
export async function uploadLocalAssetToDriveById(
  assetId: string,
  token?: string | null
): Promise<string | null> {
  const activeToken = token ?? getGoogleDriveToken();
  if (!activeToken || !assetId) return null;

  const record = await getAsset(assetId);
  if (!record) return null;
  if (record.driveFileId) return record.driveFileId;

  const driveFileId = await uploadAssetToDrive(record, activeToken);
  await updateAssetDriveFileId(assetId, driveFileId);
  return driveFileId;
}

export interface DriveSyncSummary {
  total: number;
  uploaded: number;
  failed: number;
  authExpired: boolean;
}

/**
 * Uploads all pending local IndexedDB assets (without driveFileId) for the given user.
 */
export async function syncPendingAssetsToDrive(options: {
  userId?: string | null;
  token?: string | null;
  onAssetSynced?: (assetId: string, driveFileId: string) => Promise<void> | void;
  onProgress?: (current: number, total: number, assetName: string) => void;
}): Promise<DriveSyncSummary> {
  const activeToken = options.token ?? getGoogleDriveToken();
  if (!activeToken) {
    throw new GoogleDriveAuthError(
      'Conectá Google Drive antes de sincronizar tus archivos.'
    );
  }

  const pending = await listPendingDriveAssets(options.userId);
  if (pending.length === 0) {
    return { total: 0, uploaded: 0, failed: 0, authExpired: false };
  }

  let uploaded = 0;
  let failed = 0;
  let authExpired = false;

  for (let i = 0; i < pending.length; i++) {
    const asset = pending[i];
    options.onProgress?.(i + 1, pending.length, asset.name);

    try {
      const driveFileId = await uploadAssetToDrive(asset, activeToken);
      await updateAssetDriveFileId(asset.id, driveFileId);
      await options.onAssetSynced?.(asset.id, driveFileId);
      uploaded += 1;
    } catch (err) {
      if (err instanceof GoogleDriveAuthError) {
        authExpired = true;
        failed += pending.length - i;
        break;
      }
      console.error(`[GoogleDrive] Error subiendo "${asset.name}":`, err);
      failed += 1;
    }
  }

  return {
    total: pending.length,
    uploaded,
    failed,
    authExpired,
  };
}
