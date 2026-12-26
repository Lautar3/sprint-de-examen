import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent,
} from 'react';
import {
  ArrowLeft,
  Check,
  Circle,
  Cloud,
  Eraser,
  FileDown,
  FileUp,
  FileWarning,
  Hand,
  Highlighter,
  ImagePlus,
  Loader2,
  Minus,
  MousePointer2,
  Palette,
  Pen,
  Pencil,
  Plus,
  Redo2,
  RotateCw,
  Shapes,
  Slash,
  Spline,
  StickyNote,
  Trash2,
  Undo2,
} from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { ExportPdfModal } from './ExportPdfModal';
import { extractNotebookAssetIds, extractPdfAssetFromElements } from '../services/notesService';
import { LinkifiedText } from '../utils/linkify';
import { deleteAssets, getAsset, saveAsset } from '../utils/localAssets';
import {
  connectGoogleDrive,
  deleteAssetFromDrive,
  downloadAssetFromDrive,
  getGoogleDriveState,
  getGoogleDriveToken,
  GoogleDriveAuthError,
  isGoogleDriveConnected,
  preloadGoogleDriveClient,
  subscribeGoogleDriveState,
  uploadLocalAssetToDriveById,
  type GoogleDriveConnectionState,
} from '../utils/googleDriveSync';
import {
  formatFileSizeLabel,
  renderPdfBlobToPageUrls,
  validatePdfFileWithMagicBytes,
} from '../utils/pdfImport';
import type {
  BoardElement,
  BoardLayoutMode,
  BoardTheme,
  BrushKind,
  ImageElement,
  LocalAssetMetadata,
  Notebook,
  Point,
  ShapeElement,
  ShapeKind,
  StickyElement,
  StickyTone,
  StrokeElement,
} from '../types/notes';
import {
  A4_PAGE_GAP,
  A4_PAGE_HEIGHT,
  A4_PAGE_WIDTH,
  boundsIntersect,
  elementIntersectsEraser,
  fileToOptimizedImageBlob,
  getElementBounds,
  getGroupBounds,
  getPageBounds,
  getQuadraticControlPoint,
  hitTestElements,
  pointInBounds,
  pointsToSmoothSvgPath,
  resizeElementCorner,
  rotatePointAround,
  translateElement,
  type BoundingBox,
  type ResizeCorner,
} from '../utils/whiteboardMath';

interface WhiteboardViewProps {
  notebook: Notebook;
  userId?: string | null;
  isCloudSync?: boolean;
  onBack: () => void;
  onSaveBoard: (
    id: string,
    payload: {
      elements: BoardElement[];
      panX: number;
      panY: number;
      zoom: number;
      boardTheme: BoardTheme;
      layoutMode: BoardLayoutMode;
      pageCount: number;
      title: string;
    }
  ) => Promise<Notebook>;
}

type ToolKind = 'select' | 'hand' | 'pen' | 'eraser' | 'shape' | 'sticky';

type OpenPopover = 'pen' | 'eraser' | 'shape' | 'sticky' | 'theme' | null;

const BOARD_THEMES: {
  id: BoardTheme;
  label: string;
  bg: string;
  dots: string;
  isDark: boolean;
}[] = [
  {
    id: 'cozy-light',
    label: 'Cozy Claro',
    bg: '#FBF8F1',
    dots: '#D4C9B8',
    isDark: false,
  },
  {
    id: 'cozy-dark',
    label: 'Cozy Oscuro',
    bg: '#26211D',
    dots: '#4A423B',
    isDark: true,
  },
  {
    id: 'classic-light',
    label: 'Clásico Claro',
    bg: '#FFFFFF',
    dots: '#D8DCE2',
    isDark: false,
  },
  {
    id: 'graphite-dark',
    label: 'Grafito Oscuro',
    bg: '#222428',
    dots: '#434852',
    isDark: true,
  },
];

const STROKE_PALETTE = [
  { color: '#3A2E25', label: 'Roble' },
  { color: '#567D46', label: 'Salvia' },
  { color: '#D89A3C', label: 'Miel' },
  { color: '#C86D57', label: 'Terracota' },
  { color: '#4E7496', label: 'Pizarra' },
  { color: '#826496', label: 'Lavanda' },
  { color: '#FBF8F1', label: 'Crema claro' },
  { color: '#FFFFFF', label: 'Blanco' },
  { color: '#141414', label: 'Negro' },
];

const BRUSH_PRESETS: Record<
  BrushKind,
  { label: string; sizes: number[]; opacity: number }
> = {
  fine: { label: 'Lápiz fino', sizes: [2, 3, 4.5], opacity: 1 },
  marker: { label: 'Marcador / Pluma', sizes: [5, 8, 12], opacity: 1 },
  highlighter: { label: 'Resaltador', sizes: [14, 22, 30], opacity: 0.36 },
};

const ERASER_SIZES: { id: string; label: string; radius: number }[] = [
  { id: 'sm', label: 'Chica', radius: 10 },
  { id: 'md', label: 'Mediana', radius: 22 },
  { id: 'lg', label: 'Grande', radius: 38 },
];

const STICKY_TONES: {
  id: StickyTone;
  label: string;
  bg: string;
  text: string;
}[] = [
  { id: 'pergamino', label: 'Pergamino', bg: '#F6EFE0', text: '#3A2E25' },
  { id: 'salvia', label: 'Salvia suave', bg: '#DFEAD7', text: '#2C4024' },
  { id: 'miel', label: 'Miel suave', bg: '#F5E5C2', text: '#423018' },
  { id: 'terracota', label: 'Terracota suave', bg: '#F2DCD4', text: '#4A2820' },
];

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3.5;
const DRAG_THRESHOLD_PX = 4;
const ROTATE_HANDLE_OFFSET_PX = 28;

function normalizeAngleDeg(deg: number): number {
  const mod = ((deg % 360) + 360) % 360;
  return mod === 360 ? 0 : mod;
}

function snapRotationDeg(rawDeg: number): number {
  const norm = normalizeAngleDeg(rawDeg);
  const cardinals = [0, 90, 180, 270, 360];
  for (const c of cardinals) {
    if (Math.abs(norm - c) <= 5) {
      return c % 360;
    }
  }
  const nearest15 = Math.round(norm / 15) * 15;
  if (Math.abs(norm - nearest15) <= 2.5) {
    return nearest15 % 360;
  }
  return Math.round(norm) % 360;
}

function buildDualContrastCrosshairCursor(isDarkBoard: boolean): string {
  const outer = isDarkBoard ? '#121316' : '#FBF8F1';
  const inner = isDarkBoard ? '#FBF8F1' : '#1C1815';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M12 2V9M12 15V22M2 12H9M15 12H22" stroke="${outer}" stroke-width="3.4" stroke-linecap="round"/><path d="M12 2V9M12 15V22M2 12H9M15 12H22" stroke="${inner}" stroke-width="1.5" stroke-linecap="round"/><circle cx="12" cy="12" r="2.2" fill="${outer}"/><circle cx="12" cy="12" r="1.2" fill="${inner}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 12 12, crosshair`;
}

function genElementId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

type ActiveInteraction =
  | {
      kind: 'pan';
      startClientX: number;
      startClientY: number;
      origPanX: number;
      origPanY: number;
    }
  | { kind: 'draw-stroke'; strokeId: string; snapshotBefore: BoardElement[] }
  | { kind: 'erase'; snapshotBefore: BoardElement[]; didErase: boolean }
  | {
      kind: 'draw-shape';
      shapeId: string;
      startX: number;
      startY: number;
      shapeKind: ShapeKind;
      snapshotBefore: BoardElement[];
      prevSelectedIds: string[];
    }
  | {
      kind: 'move-group';
      pointerId: number;
      clickedId: string | null;
      wasAlreadyMulti: boolean;
      initialMap: Map<string, BoardElement>;
      snapshotBefore: BoardElement[];
      startClientX: number;
      startClientY: number;
      startWX: number;
      startWY: number;
      moved: boolean;
    }
  | {
      kind: 'marquee';
      startWX: number;
      startWY: number;
      additive: boolean;
      baseSelection: string[];
    }
  | {
      kind: 'resize-corner';
      elementId: string;
      initialEl: BoardElement;
      corner: ResizeCorner;
      snapshotBefore: BoardElement[];
    }
  | {
      kind: 'rotate-image';
      elementId: string;
      cx: number;
      cy: number;
      startAngleDeg: number;
      initialRotation: number;
      snapshotBefore: BoardElement[];
      moved: boolean;
    }
  | {
      kind: 'drag-line-handle';
      elementId: string;
      initialEl: ShapeElement;
      handle: 'p1' | 'mid' | 'p2';
      snapshotBefore: BoardElement[];
    }
  | { kind: 'pinch' }
  | { kind: 'pinch-cooldown' };

export function WhiteboardView({
  notebook,
  userId = null,
  isCloudSync = false,
  onBack,
  onSaveBoard,
}: WhiteboardViewProps) {
  const [title, setTitle] = useState(notebook.title);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [boardTheme, setBoardTheme] = useState<BoardTheme>(notebook.boardTheme);
  const [layoutMode, setLayoutMode] = useState<BoardLayoutMode>(
    notebook.layoutMode ?? 'free'
  );
  const [pageCount, setPageCount] = useState<number>(
    Math.max(1, notebook.pageCount ?? 1)
  );
  const [panX, setPanX] = useState<number>(notebook.panX || 0);
  const [panY, setPanY] = useState<number>(notebook.panY || 0);
  const [zoom, setZoom] = useState<number>(() =>
    Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, notebook.zoom || 1))
  );
  const [elements, setElements] = useState<BoardElement[]>(notebook.elements);

  // History stacks for Undo / Redo
  const [past, setPast] = useState<BoardElement[][]>([]);
  const [future, setFuture] = useState<BoardElement[][]>([]);

  // Tool states
  const [tool, setTool] = useState<ToolKind>('pen');
  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);
  const [brushKind, setBrushKind] = useState<BrushKind>('fine');
  const [brushSizeIdx, setBrushSizeIdx] = useState<number>(1);
  const [strokeColor, setStrokeColor] = useState<string>(
    notebook.boardTheme === 'cozy-dark' || notebook.boardTheme === 'graphite-dark'
      ? '#FBF8F1'
      : '#3A2E25'
  );
  const [eraserRadius, setEraserRadius] = useState<number>(22);
  const [shapeKind, setShapeKind] = useState<ShapeKind>('line');
  const [shapeStrokeWidth, setShapeStrokeWidth] = useState<number>(3);
  const [stickyTone, setStickyTone] = useState<StickyTone>('pergamino');

  // Multi-selection, Marquee, Modals & inline sticky editing
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [marqueeBox, setMarqueeBox] = useState<BoundingBox | null>(null);
  const [editingStickyId, setEditingStickyId] = useState<string | null>(null);
  const [spacePressed, setSpacePressed] = useState<boolean>(false);
  const [eraserCursor, setEraserCursor] = useState<Point | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [rotatingAngle, setRotatingAngle] = useState<number | null>(null);

  // Auto-save indicator
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');

  // Local IndexedDB asset hydration (PDF pages & imported images)
  const [resolvedPdfPageUrls, setResolvedPdfPageUrls] = useState<
    Record<number, string>
  >({});
  const [resolvedImageUrls, setResolvedImageUrls] = useState<
    Record<string, string>
  >({});
  const [missingImageAssetIds, setMissingImageAssetIds] = useState<
    Record<string, boolean>
  >({});
  const [missingPdfAsset, setMissingPdfAsset] =
    useState<LocalAssetMetadata | null>(null);
  const [isLoadingPdfAsset, setIsLoadingPdfAsset] = useState<boolean>(false);
  const [isDownloadingFromDrive, setIsDownloadingFromDrive] =
    useState<boolean>(false);
  const [isConnectingDrive, setIsConnectingDrive] = useState<boolean>(false);
  const [isRelinkingPdf, setIsRelinkingPdf] = useState<boolean>(false);
  const [relinkError, setRelinkError] = useState<string | null>(null);
  const [pdfReloadNonce, setPdfReloadNonce] = useState<number>(0);
  const [driveState, setDriveState] = useState<GoogleDriveConnectionState>(() =>
    getGoogleDriveState()
  );

  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const relinkPdfInputRef = useRef<HTMLInputElement | null>(null);
  const trackedAssetIdsRef = useRef<Set<string>>(
    new Set(extractNotebookAssetIds(notebook.elements, notebook.pdfAsset))
  );
  const trackedDriveIdsByAssetRef = useRef<Map<string, string>>(
    (() => {
      const map = new Map<string, string>();
      if (notebook.pdfAsset?.assetId && notebook.pdfAsset.driveFileId) {
        map.set(notebook.pdfAsset.assetId, notebook.pdfAsset.driveFileId);
      }
      for (const el of notebook.elements) {
        if (el.type === 'image' && el.assetId && el.driveFileId) {
          map.set(el.assetId, el.driveFileId);
        }
      }
      return map;
    })()
  );
  const imageObjectUrlsRef = useRef<Map<string, string>>(new Map());
  const interactionRef = useRef<ActiveInteraction | null>(null);
  const activePointersRef = useRef<Map<number, Point>>(new Map());
  const pinchRef = useRef<{
    startDist: number;
    startZoom: number;
    worldMidX: number;
    worldMidY: number;
  } | null>(null);
  const elementsRef = useRef<BoardElement[]>(elements);
  elementsRef.current = elements;

  const hasLockedPdfPages = useMemo(
    () => elements.some((el) => el.type === 'image' && el.locked),
    [elements]
  );
  const hasUserAnnotations = useMemo(
    () => elements.some((el) => !(el.type === 'image' && el.locked)),
    [elements]
  );

  const activePdfAsset = useMemo(
    () => extractPdfAssetFromElements(elements) ?? notebook.pdfAsset ?? null,
    [elements, notebook.pdfAsset]
  );

  const pdfPageIndicesKey = useMemo(() => {
    const indices = elements
      .filter(
        (el): el is ImageElement =>
          el.type === 'image' &&
          Boolean(el.locked) &&
          Boolean(el.assetId) &&
          typeof el.pdfPageIndex === 'number'
      )
      .map((el) => el.pdfPageIndex as number)
      .sort((a, b) => a - b);
    return indices.join(',');
  }, [elements]);

  const userImageAssetSpecsKey = useMemo(() => {
    const entries = new Map<string, string>();
    for (const el of elements) {
      if (el.type === 'image' && !el.locked && el.assetId && !el.dataUrl) {
        entries.set(el.assetId, el.driveFileId ?? '');
      }
    }
    return Array.from(entries.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([assetId, driveId]) => `${assetId}::${driveId}`)
      .join('|');
  }, [elements]);

  const missingDriveImagesCount = useMemo(() => {
    return elements.filter(
      (el) =>
        el.type === 'image' &&
        !el.locked &&
        !el.dataUrl &&
        Boolean(el.assetId) &&
        Boolean(el.driveFileId) &&
        Boolean(missingImageAssetIds[el.assetId!])
    ).length;
  }, [elements, missingImageAssetIds]);

  useEffect(() => {
    void preloadGoogleDriveClient();
    return subscribeGoogleDriveState(() => {
      setDriveState(getGoogleDriveState());
    });
  }, []);

  // Hydrate PDF pages from local IndexedDB Blob (or auto-download from Google Drive if connected)
  useEffect(() => {
    const pdfAssetId = activePdfAsset?.assetId;
    if (!pdfAssetId || !pdfPageIndicesKey) {
      setMissingPdfAsset(null);
      setIsLoadingPdfAsset(false);
      setIsDownloadingFromDrive(false);
      setResolvedPdfPageUrls({});
      return;
    }

    let cancelled = false;
    let revokeRendered: (() => void) | null = null;
    const indices = pdfPageIndicesKey
      .split(',')
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n));

    setIsLoadingPdfAsset(true);
    setRelinkError(null);

    const hydratePdf = async () => {
      try {
        let record = await getAsset(pdfAssetId);
        if (cancelled) return;

        if (!record && activePdfAsset.driveFileId) {
          const token = getGoogleDriveToken();
          if (token) {
            setIsDownloadingFromDrive(true);
            try {
              const downloadedBlob = await downloadAssetFromDrive(
                activePdfAsset.driveFileId,
                token
              );
              if (cancelled) return;
              record = await saveAsset({
                id: pdfAssetId,
                userId,
                name: activePdfAsset.fileName || 'Documento.pdf',
                mimeType: activePdfAsset.mimeType || 'application/pdf',
                size: downloadedBlob.size,
                blob: downloadedBlob,
                driveFileId: activePdfAsset.driveFileId,
              });
              trackedAssetIdsRef.current.add(record.id);
              trackedDriveIdsByAssetRef.current.set(
                record.id,
                activePdfAsset.driveFileId
              );
            } catch (downloadErr) {
              if (cancelled) return;
              const msg =
                downloadErr instanceof Error && downloadErr.message
                  ? downloadErr.message
                  : 'No se pudo descargar el PDF desde Google Drive.';
              setRelinkError(msg);
              setMissingPdfAsset(activePdfAsset);
              setResolvedPdfPageUrls({});
              setIsLoadingPdfAsset(false);
              setIsDownloadingFromDrive(false);
              return;
            } finally {
              if (!cancelled) {
                setIsDownloadingFromDrive(false);
              }
            }
          }
        }

        if (cancelled) return;

        if (!record) {
          setMissingPdfAsset(activePdfAsset);
          setResolvedPdfPageUrls({});
          setIsLoadingPdfAsset(false);
          return;
        }

        setMissingPdfAsset(null);
        const rendered = await renderPdfBlobToPageUrls(record.blob, indices);
        if (cancelled) {
          rendered.revoke();
          return;
        }
        revokeRendered = rendered.revoke;
        setResolvedPdfPageUrls(rendered.urls);
        setIsLoadingPdfAsset(false);
      } catch (err) {
        if (cancelled) return;
        console.error('[Whiteboard] Error cargando PDF local desde IndexedDB:', err);
        setMissingPdfAsset(activePdfAsset);
        setResolvedPdfPageUrls({});
        setIsLoadingPdfAsset(false);
        setIsDownloadingFromDrive(false);
      }
    };

    void hydratePdf();

    return () => {
      cancelled = true;
      revokeRendered?.();
    };
  }, [activePdfAsset, pdfPageIndicesKey, pdfReloadNonce, driveState.isConnected, userId]);

  // Hydrate user-imported images from IndexedDB Blobs (or auto-download from Google Drive if connected)
  useEffect(() => {
    if (!userImageAssetSpecsKey) return;
    let cancelled = false;
    const specs = userImageAssetSpecsKey
      .split('|')
      .filter(Boolean)
      .map((entry) => {
        const [assetId, driveFileId] = entry.split('::');
        return { assetId, driveFileId: driveFileId || null };
      });

    void Promise.all(
      specs.map(async ({ assetId, driveFileId }) => {
        if (imageObjectUrlsRef.current.has(assetId)) return;
        let record = await getAsset(assetId);
        if (cancelled) return;

        if (!record && driveFileId) {
          const token = getGoogleDriveToken();
          if (token) {
            try {
              const downloadedBlob = await downloadAssetFromDrive(
                driveFileId,
                token
              );
              if (cancelled) return;
              const matchEl = elementsRef.current.find(
                (el): el is ImageElement =>
                  el.type === 'image' && el.assetId === assetId
              );
              record = await saveAsset({
                id: assetId,
                userId,
                name: matchEl?.fileName || 'imagen.png',
                mimeType:
                  matchEl?.mimeType || downloadedBlob.type || 'image/png',
                size: downloadedBlob.size,
                blob: downloadedBlob,
                driveFileId,
              });
              trackedAssetIdsRef.current.add(record.id);
              trackedDriveIdsByAssetRef.current.set(record.id, driveFileId);
            } catch (err) {
              if (err instanceof GoogleDriveAuthError) {
                console.warn('[Whiteboard] Token de Drive vencido al bajar imagen.');
              }
            }
          }
        }

        if (cancelled) return;
        if (!record) {
          setMissingImageAssetIds((prev) =>
            prev[assetId] ? prev : { ...prev, [assetId]: true }
          );
          return;
        }
        const url = URL.createObjectURL(record.blob);
        imageObjectUrlsRef.current.set(assetId, url);
        setResolvedImageUrls((prev) => ({ ...prev, [assetId]: url }));
        setMissingImageAssetIds((prev) => {
          if (!prev[assetId]) return prev;
          const next = { ...prev };
          delete next[assetId];
          return next;
        });
      })
    );

    return () => {
      cancelled = true;
    };
  }, [userImageAssetSpecsKey, driveState.isConnected, userId]);

  // Revoke all user image Object URLs on unmount
  useEffect(() => {
    const urlMap = imageObjectUrlsRef.current;
    return () => {
      for (const url of urlMap.values()) {
        URL.revokeObjectURL(url);
      }
      urlMap.clear();
    };
  }, []);

  const handleConnectDriveAndDownload = () => {
    // Invoke synchronously as the very first action in the click handler
    // so Edge/Chrome (normal & PWA) preserve transient user-gesture activation
    const authPromise = connectGoogleDrive();
    setRelinkError(null);
    setIsConnectingDrive(true);
    void authPromise
      .then(() => {
        setPdfReloadNonce((n) => n + 1);
      })
      .catch((err) => {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'No se pudo conectar con Google Drive.';
        setRelinkError(msg);
      })
      .finally(() => {
        setIsConnectingDrive(false);
      });
  };

  const handleRelinkPdfChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !missingPdfAsset) return;

    setRelinkError(null);
    setIsRelinkingPdf(true);
    try {
      await validatePdfFileWithMagicBytes(file);
      const saved = await saveAsset({
        id: missingPdfAsset.assetId,
        userId,
        name: file.name,
        mimeType: 'application/pdf',
        size: file.size,
        blob: file,
        driveFileId: missingPdfAsset.driveFileId ?? null,
      });

      trackedAssetIdsRef.current.add(saved.id);
      setElements((prev) =>
        prev.map((el) =>
          el.type === 'image' && el.locked && el.assetId === saved.id
            ? {
                ...el,
                fileName: saved.name,
                size: saved.size,
                mimeType: 'application/pdf',
              }
            : el
        )
      );
      setMissingPdfAsset(null);
      setPdfReloadNonce((n) => n + 1);

      if (!saved.driveFileId && isGoogleDriveConnected()) {
        void uploadLocalAssetToDriveById(saved.id)
          .then((driveFileId) => {
            if (!driveFileId) return;
            trackedDriveIdsByAssetRef.current.set(saved.id, driveFileId);
            setElements((prev) =>
              prev.map((el) =>
                el.type === 'image' && el.locked && el.assetId === saved.id
                  ? { ...el, driveFileId }
                  : el
              )
            );
          })
          .catch((err) => {
            console.warn('[GoogleDrive] Error subiendo PDF revinculado:', err);
          });
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo vincular el archivo PDF.';
      setRelinkError(msg);
    } finally {
      setIsRelinkingPdf(false);
    }
  };

  // Auto-center & fit page 1 on initial open of a paged/PDF notebook with default viewport
  const didInitPagedViewportRef = useRef(false);
  useEffect(() => {
    if (didInitPagedViewportRef.current) return;
    didInitPagedViewportRef.current = true;
    if (
      notebook.layoutMode === 'paged' &&
      notebook.panX === 0 &&
      notebook.panY === 0 &&
      stageRef.current
    ) {
      const rect = stageRef.current.getBoundingClientRect();
      if (rect.width > 0) {
        const fitZoom = Math.min(
          1,
          Math.max(MIN_ZOOM, (rect.width - 32) / A4_PAGE_WIDTH)
        );
        const centeredX = Math.round((rect.width - A4_PAGE_WIDTH * fitZoom) / 2);
        setZoom(Number(fitZoom.toFixed(2)));
        setPanX(centeredX);
        setPanY(92);
      }
    }
  }, [notebook.layoutMode, notebook.panX, notebook.panY]);

  const selectedIdsRef = useRef<string[]>(selectedIds);
  selectedIdsRef.current = selectedIds;

  const latestPayloadRef = useRef({
    elements,
    panX,
    panY,
    zoom,
    boardTheme,
    layoutMode,
    pageCount,
    title,
  });
  latestPayloadRef.current = {
    elements,
    panX,
    panY,
    zoom,
    boardTheme,
    layoutMode,
    pageCount,
    title,
  };

  const isDirtyRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const debounceMs = isCloudSync ? 650 : 500;

  const scheduleAutoSave = useCallback(() => {
    isDirtyRef.current = true;
    setSaveState('saving');
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(async () => {
      saveTimerRef.current = null;
      if (interactionRef.current !== null) {
        scheduleAutoSave();
        return;
      }
      isDirtyRef.current = false;
      try {
        await onSaveBoard(notebook.id, latestPayloadRef.current);
      } catch (err) {
        console.error('[Whiteboard] Error al sincronizar cuaderno:', err);
      } finally {
        if (!isDirtyRef.current && saveTimerRef.current === null) {
          setSaveState('saved');
        }
      }
    }, debounceMs);
  }, [debounceMs, notebook.id, onSaveBoard]);

  const didMountContentRef = useRef(false);
  useEffect(() => {
    if (!didMountContentRef.current) {
      didMountContentRef.current = true;
      return;
    }
    scheduleAutoSave();
  }, [elements, boardTheme, layoutMode, pageCount, title, scheduleAutoSave]);

  const didMountViewportRef = useRef(false);
  useEffect(() => {
    if (!didMountViewportRef.current) {
      didMountViewportRef.current = true;
      return;
    }
    if (!isCloudSync) {
      scheduleAutoSave();
    }
  }, [panX, panY, zoom, isCloudSync, scheduleAutoSave]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      const finalPayload = latestPayloadRef.current;
      if (isDirtyRef.current) {
        void onSaveBoard(notebook.id, finalPayload);
      }
      // Clean up IndexedDB Blobs (and best-effort Google Drive files) for removed assets
      const remainingAssetIds = new Set(
        extractNotebookAssetIds(finalPayload.elements)
      );
      const orphanedAssetIds = Array.from(trackedAssetIdsRef.current).filter(
        (assetId) => !remainingAssetIds.has(assetId)
      );
      if (orphanedAssetIds.length > 0) {
        void deleteAssets(orphanedAssetIds);
        for (const orphanId of orphanedAssetIds) {
          const driveId = trackedDriveIdsByAssetRef.current.get(orphanId);
          if (driveId) {
            void deleteAssetFromDrive(driveId);
          }
        }
      }
    };
  }, [notebook.id, onSaveBoard]);

  const handleBackToNotes = async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (isDirtyRef.current) {
      isDirtyRef.current = false;
      await onSaveBoard(notebook.id, latestPayloadRef.current);
    }
    onBack();
  };

  const pushHistory = useCallback((snapshotBefore: BoardElement[]) => {
    setPast((prev) => [...prev.slice(-49), snapshotBefore]);
    setFuture([]);
  }, []);

  const handleUndo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setFuture((prevFuture) => [elementsRef.current, ...prevFuture.slice(0, 49)]);
      setElements(previous);
      setSelectedIds([]);
      setEditingStickyId(null);
      return prevPast.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const [next, ...rest] = prevFuture;
      setPast((prevPast) => [...prevPast.slice(-49), elementsRef.current]);
      setElements(next);
      setSelectedIds([]);
      setEditingStickyId(null);
      return rest;
    });
  }, []);

  const deleteSelectedElements = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    pushHistory(elementsRef.current);
    setElements((prev) => prev.filter((el) => !idSet.has(el.id)));
    if (editingStickyId && idSet.has(editingStickyId)) {
      setEditingStickyId(null);
    }
    setSelectedIds([]);
  }, [editingStickyId, pushHistory]);

  const rotateSelectedImageBy = useCallback(
    (deltaDeg: number) => {
      const ids = selectedIdsRef.current;
      if (ids.length !== 1) return;
      const targetId = ids[0];
      const target = elementsRef.current.find((el) => el.id === targetId);
      if (!target || target.type !== 'image' || target.locked) return;
      const nextRot = normalizeAngleDeg(Math.round(target.rotation ?? 0) + deltaDeg);
      pushHistory(elementsRef.current);
      setElements((prev) =>
        prev.map((el) =>
          el.id === targetId && el.type === 'image' && !el.locked
            ? { ...el, rotation: nextRot }
            : el
        )
      );
    },
    [pushHistory]
  );

  const resetSelectedImageRotation = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (ids.length !== 1) return;
    const targetId = ids[0];
    const target = elementsRef.current.find((el) => el.id === targetId);
    if (!target || target.type !== 'image' || target.locked) return;
    if ((target.rotation ?? 0) === 0) return;
    pushHistory(elementsRef.current);
    setElements((prev) =>
      prev.map((el) =>
        el.id === targetId && el.type === 'image' && !el.locked
          ? { ...el, rotation: 0 }
          : el
      )
    );
  }, [pushHistory]);

  // Prevent browser Safari/iOS page-level pinch gestures inside the stage & clear stale pointers on blur
  useEffect(() => {
    const stage = stageRef.current;
    const preventGesture = (ev: Event) => {
      ev.preventDefault();
    };
    const clearPointers = () => {
      activePointersRef.current.clear();
      pinchRef.current = null;
      if (
        interactionRef.current?.kind === 'pinch' ||
        interactionRef.current?.kind === 'pinch-cooldown'
      ) {
        interactionRef.current = null;
      }
    };
    stage?.addEventListener('gesturestart', preventGesture, { passive: false });
    stage?.addEventListener('gesturechange', preventGesture, { passive: false });
    window.addEventListener('blur', clearPointers);
    return () => {
      stage?.removeEventListener('gesturestart', preventGesture);
      stage?.removeEventListener('gesturechange', preventGesture);
      window.removeEventListener('blur', clearPointers);
    };
  }, []);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - panX) / zoom,
        y: (clientY - rect.top - panY) / zoom,
      };
    },
    [panX, panY, zoom]
  );

  // Smooth pan helper (used when adding a new page in Paged mode)
  const smoothPanTo = useCallback((targetPanX: number, targetPanY: number) => {
    const startX = latestPayloadRef.current.panX;
    const startY = latestPayloadRef.current.panY;
    const duration = 280;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      setPanX(startX + (targetPanX - startX) * ease);
      setPanY(startY + (targetPanY - startY) * ease);
      if (t < 1) {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  }, []);

  const handleSwitchLayoutMode = (nextMode: BoardLayoutMode) => {
    if (nextMode === layoutMode) return;
    setLayoutMode(nextMode);
    if (nextMode === 'paged' && stageRef.current) {
      const rect = stageRef.current.getBoundingClientRect();
      const centeredX = Math.round((rect.width - A4_PAGE_WIDTH * zoom) / 2);
      setPanX(centeredX);
      setPanY(92);
    }
  };

  const handleAddPage = () => {
    const nextIndex = pageCount;
    setPageCount((prev) => prev + 1);
    const rect = stageRef.current?.getBoundingClientRect();
    const targetPanX = rect
      ? Math.round((rect.width - A4_PAGE_WIDTH * zoom) / 2)
      : panX;
    const newPageTopWorld = nextIndex * (A4_PAGE_HEIGHT + A4_PAGE_GAP);
    const targetPanY = Math.round(92 - newPageTopWorld * zoom);
    smoothPanTo(targetPanX, targetPanY);
  };

  const isPageEmpty = useCallback(
    (pageIndex: number): boolean => {
      const pBounds = getPageBounds(pageIndex);
      return !elements.some((el) => boundsIntersect(getElementBounds(el), pBounds));
    },
    [elements]
  );

  const handleRemovePage = (pageIndex: number) => {
    if (pageCount <= 1) return;
    const isLast = pageIndex === pageCount - 1;
    const empty = isPageEmpty(pageIndex);
    if (!isLast && !empty) return;

    if (!isLast && empty) {
      // Shift elements on pages below the deleted empty page upward cleanly
      const shiftY = -(A4_PAGE_HEIGHT + A4_PAGE_GAP);
      const thresholdY = getPageBounds(pageIndex).y + A4_PAGE_HEIGHT;
      pushHistory(elementsRef.current);
      setElements((prev) =>
        prev.map((el) => {
          const b = getElementBounds(el);
          return b.y + b.height / 2 > thresholdY
            ? translateElement(el, 0, shiftY)
            : el;
        })
      );
    }
    setPageCount((prev) => Math.max(1, prev - 1));
  };

  const insertImageFileAt = useCallback(
    async (file: File, worldCenter?: Point) => {
      if (!file.type.startsWith('image/')) return;
      const { blob, mimeType, width, height } = await fileToOptimizedImageBlob(
        file
      );
      const saved = await saveAsset({
        userId,
        name: file.name || 'imagen.png',
        mimeType,
        size: blob.size,
        blob,
        driveFileId: null,
      });

      const objectUrl = URL.createObjectURL(blob);
      imageObjectUrlsRef.current.set(saved.id, objectUrl);
      trackedAssetIdsRef.current.add(saved.id);
      setResolvedImageUrls((prev) => ({ ...prev, [saved.id]: objectUrl }));

      const aspectRatio = width / Math.max(1, height);
      const displayW = Math.min(360, width);
      const displayH = Math.round(displayW / aspectRatio);

      let center = worldCenter;
      if (!center && stageRef.current) {
        const rect = stageRef.current.getBoundingClientRect();
        center = screenToWorld(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2
        );
      }
      const cx = center?.x ?? 200;
      const cy = center?.y ?? 180;

      const newImg: ImageElement = {
        id: genElementId('img'),
        type: 'image',
        x: Math.round(cx - displayW / 2),
        y: Math.round(cy - displayH / 2),
        width: displayW,
        height: displayH,
        aspectRatio,
        assetId: saved.id,
        fileName: saved.name,
        mimeType: saved.mimeType,
        size: saved.size,
        driveFileId: null,
      };

      pushHistory(elementsRef.current);
      setElements((prev) => [...prev, newImg]);
      setSelectedIds([newImg.id]);
      setTool('select');

      // Background upload to Google Drive when connected (never blocks local insertion)
      if (isGoogleDriveConnected()) {
        void uploadLocalAssetToDriveById(saved.id)
          .then((driveFileId) => {
            if (!driveFileId) return;
            trackedDriveIdsByAssetRef.current.set(saved.id, driveFileId);
            setElements((prev) =>
              prev.map((el) =>
                el.id === newImg.id && el.type === 'image'
                  ? { ...el, driveFileId }
                  : el
              )
            );
          })
          .catch((err) => {
            console.warn('[GoogleDrive] Error subiendo imagen en segundo plano:', err);
          });
      }
    },
    [pushHistory, screenToWorld, userId]
  );

  // Strict keyboard shortcut guard while editing text or when a modal is open
  const isTextEditingActive = useCallback(
    (target: EventTarget | null): boolean => {
      if (editingStickyId !== null || isEditingTitle || showExportModal || showClearConfirm) {
        return true;
      }
      const el =
        (target as HTMLElement | null) ??
        (document.activeElement as HTMLElement | null);
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
    },
    [editingStickyId, isEditingTitle, showExportModal, showClearConfirm]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTextEditingActive(e.target)) {
        return;
      }

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }

      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedIdsRef.current.length > 0
      ) {
        e.preventDefault();
        deleteSelectedElements();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.key === 'Escape') {
        setOpenPopover(null);
        setSelectedIds([]);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };

    const handlePaste = (e: ClipboardEvent) => {
      if (isTextEditingActive(e.target)) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void insertImageFileAt(file);
            break;
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('paste', handlePaste);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('paste', handlePaste);
    };
  }, [
    isTextEditingActive,
    deleteSelectedElements,
    handleUndo,
    handleRedo,
    insertImageFileAt,
  ]);

  const applyZoomAtPoint = useCallback(
    (nextZoomRaw: number, clientX?: number, clientY?: number) => {
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoomRaw));
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) {
        setZoom(nextZoom);
        return;
      }
      const localX =
        clientX !== undefined ? clientX - rect.left : rect.width / 2;
      const localY =
        clientY !== undefined ? clientY - rect.top : rect.height / 2;

      const worldX = (localX - panX) / zoom;
      const worldY = (localY - panY) / zoom;

      setZoom(nextZoom);
      setPanX(localX - worldX * nextZoom);
      setPanY(localY - worldY * nextZoom);
    },
    [panX, panY, zoom]
  );

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      applyZoomAtPoint(zoom * factor, e.clientX, e.clientY);
    } else if (layoutMode === 'paged') {
      // In paged mode, standard scroll pans vertically through pages smoothly!
      setPanX((p) => p - e.deltaX);
      setPanY((p) => p - e.deltaY);
    } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      setPanX((p) => p - e.deltaX);
      setPanY((p) => p - e.deltaY);
    } else if (Math.abs(e.deltaY) > 0) {
      const factor = e.deltaY < 0 ? 1.09 : 0.92;
      applyZoomAtPoint(zoom * factor, e.clientX, e.clientY);
    }
  };

  // Pointer capture helpers (safe on touch/multi-pointer)
  const capturePointerSafely = (stage: HTMLDivElement | null, pointerId: number) => {
    if (!stage) return;
    try {
      if (!stage.hasPointerCapture(pointerId)) {
        stage.setPointerCapture(pointerId);
      }
    } catch {
      // Ignore synthetic or already-ended pointers
    }
  };

  const releasePointerSafely = (stage: HTMLDivElement | null, pointerId: number) => {
    if (!stage) return;
    try {
      if (stage.hasPointerCapture(pointerId)) {
        stage.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore already-released pointers
    }
  };

  const cancelActiveSingleFingerInteraction = () => {
    const active = interactionRef.current;
    if (!active || active.kind === 'pinch' || active.kind === 'pinch-cooldown') {
      return;
    }

    if (
      active.kind === 'draw-stroke' ||
      active.kind === 'draw-shape' ||
      active.kind === 'resize-corner' ||
      active.kind === 'drag-line-handle'
    ) {
      setElements(active.snapshotBefore);
      setPast((prev) => (prev.length > 0 ? prev.slice(0, -1) : prev));
      if (active.kind === 'draw-shape') {
        setSelectedIds(active.prevSelectedIds);
      }
    } else if (
      active.kind === 'erase' ||
      active.kind === 'move-group' ||
      active.kind === 'rotate-image'
    ) {
      setElements(active.snapshotBefore);
    } else if (active.kind === 'marquee') {
      setMarqueeBox(null);
      setSelectedIds(active.baseSelection);
    }

    setRotatingAngle(null);
    setEraserCursor(null);
    interactionRef.current = null;
  };

  const startPinchFromActivePointers = (stage: HTMLDivElement) => {
    const pts = Array.from(activePointersRef.current.values());
    if (pts.length < 2) return;
    const [p1, p2] = pts;
    const rect = stage.getBoundingClientRect();
    const midX = (p1.x + p2.x) / 2 - rect.left;
    const midY = (p1.y + p2.y) / 2 - rect.top;
    const startDist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
    const { panX: curPanX, panY: curPanY, zoom: curZoom } = latestPayloadRef.current;
    pinchRef.current = {
      startDist,
      startZoom: curZoom,
      worldMidX: (midX - curPanX) / curZoom,
      worldMidY: (midY - curPanY) / curZoom,
    };
    interactionRef.current = { kind: 'pinch' };
  };

  // Pointer Events on Stage
  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (openPopover) {
      setOpenPopover(null);
    }

    if (e.target instanceof HTMLTextAreaElement) {
      return;
    }

    if (editingStickyId) {
      setEditingStickyId(null);
    }

    const stage = stageRef.current;
    if (!stage) return;

    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) {
      return;
    }

    // Track active pointers for 2-finger pinch-to-zoom & pan
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size >= 2) {
      e.preventDefault();
      cancelActiveSingleFingerInteraction();
      for (const pid of activePointersRef.current.keys()) {
        capturePointerSafely(stage, pid);
      }
      startPinchFromActivePointers(stage);
      return;
    }

    if (interactionRef.current?.kind === 'pinch-cooldown') {
      return;
    }

    // Pan with middle click, Space + drag, or Hand tool
    if (e.button === 1 || spacePressed || tool === 'hand') {
      e.preventDefault();
      capturePointerSafely(stage, e.pointerId);
      interactionRef.current = {
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: panX,
        origPanY: panY,
      };
      return;
    }

    if (e.button !== 0) return;

    const worldPt = screenToWorld(e.clientX, e.clientY);

    // Tool: Post-it click-to-place -> immediately enter edit mode
    if (tool === 'sticky') {
      e.preventDefault();
      const newSticky: StickyElement = {
        id: genElementId('stk'),
        type: 'sticky',
        x: Math.round(worldPt.x - 95),
        y: Math.round(worldPt.y - 95),
        width: 190,
        height: 190,
        tone: stickyTone,
        text: '',
      };
      pushHistory(elementsRef.current);
      setElements((prev) => [...prev, newSticky]);
      setSelectedIds([newSticky.id]);
      setEditingStickyId(newSticky.id);
      setTool('select');
      return;
    }

    // Tool: Pen / Marker / Highlighter
    if (tool === 'pen') {
      e.preventDefault();
      capturePointerSafely(stage, e.pointerId);
      const preset = BRUSH_PRESETS[brushKind];
      const strokeSize = preset.sizes[brushSizeIdx] ?? preset.sizes[1];
      const newStroke: StrokeElement = {
        id: genElementId('str'),
        type: 'stroke',
        brush: brushKind,
        color: strokeColor,
        size: strokeSize,
        opacity: preset.opacity,
        points: [worldPt],
      };
      const snapshotBefore = elementsRef.current;
      pushHistory(snapshotBefore);
      setElements((prev) => [...prev, newStroke]);
      setSelectedIds([]);
      interactionRef.current = {
        kind: 'draw-stroke',
        strokeId: newStroke.id,
        snapshotBefore,
      };
      return;
    }

    // Tool: Vector Eraser (strokes + lines + curves + circles + ovals)
    if (tool === 'eraser') {
      e.preventDefault();
      capturePointerSafely(stage, e.pointerId);
      setEraserCursor(worldPt);
      const snapshot = elementsRef.current;
      let hitAny = false;
      const filtered = snapshot.filter((el) => {
        if (elementIntersectsEraser(el, worldPt.x, worldPt.y, eraserRadius)) {
          hitAny = true;
          return false;
        }
        return true;
      });
      if (hitAny) {
        setElements(filtered);
        setSelectedIds((prev) =>
          prev.filter((id) => filtered.some((el) => el.id === id))
        );
      }
      interactionRef.current = {
        kind: 'erase',
        snapshotBefore: snapshot,
        didErase: hitAny,
      };
      return;
    }

    // Tool: Basic Shapes
    if (tool === 'shape') {
      e.preventDefault();
      capturePointerSafely(stage, e.pointerId);
      const newShape: ShapeElement = {
        id: genElementId('shp'),
        type: 'shape',
        shapeKind,
        color: strokeColor,
        strokeWidth: shapeStrokeWidth,
        x1: worldPt.x,
        y1: worldPt.y,
        x2: worldPt.x,
        y2: worldPt.y,
        mx: worldPt.x,
        my: worldPt.y,
        x: worldPt.x,
        y: worldPt.y,
        width: 2,
        height: 2,
      };
      const snapshotBefore = elementsRef.current;
      const prevSelectedIds = selectedIdsRef.current;
      pushHistory(snapshotBefore);
      setElements((prev) => [...prev, newShape]);
      setSelectedIds([newShape.id]);
      interactionRef.current = {
        kind: 'draw-shape',
        shapeId: newShape.id,
        startX: worldPt.x,
        startY: worldPt.y,
        shapeKind,
        snapshotBefore,
        prevSelectedIds,
      };
      return;
    }

    // Tool: Select / Multi-Select / Group Move / Resize / Rotate / Marquee
    if (tool === 'select') {
      const currentIds = selectedIdsRef.current;

      // 1. Single-element rotate, resize & curve handles when exactly 1 item is selected
      if (currentIds.length === 1) {
        const single = elementsRef.current.find((el) => el.id === currentIds[0]);
        if (single) {
          const handleRadius = (e.pointerType === 'touch' ? 18 : 11) / zoom;

          if (
            single.type === 'shape' &&
            (single.shapeKind === 'line' || single.shapeKind === 'curve')
          ) {
            const mx = single.mx ?? (single.x1 + single.x2) / 2;
            const my = single.my ?? (single.y1 + single.y2) / 2;

            if (
              single.shapeKind === 'curve' &&
              Math.hypot(worldPt.x - mx, worldPt.y - my) <= handleRadius
            ) {
              e.preventDefault();
              capturePointerSafely(stage, e.pointerId);
              const snapshotBefore = elementsRef.current;
              pushHistory(snapshotBefore);
              interactionRef.current = {
                kind: 'drag-line-handle',
                elementId: single.id,
                initialEl: single,
                handle: 'mid',
                snapshotBefore,
              };
              return;
            }
            if (
              Math.hypot(worldPt.x - single.x1, worldPt.y - single.y1) <=
              handleRadius
            ) {
              e.preventDefault();
              capturePointerSafely(stage, e.pointerId);
              const snapshotBefore = elementsRef.current;
              pushHistory(snapshotBefore);
              interactionRef.current = {
                kind: 'drag-line-handle',
                elementId: single.id,
                initialEl: single,
                handle: 'p1',
                snapshotBefore,
              };
              return;
            }
            if (
              Math.hypot(worldPt.x - single.x2, worldPt.y - single.y2) <=
              handleRadius
            ) {
              e.preventDefault();
              capturePointerSafely(stage, e.pointerId);
              const snapshotBefore = elementsRef.current;
              pushHistory(snapshotBefore);
              interactionRef.current = {
                kind: 'drag-line-handle',
                elementId: single.id,
                initialEl: single,
                handle: 'p2',
                snapshotBefore,
              };
              return;
            }
          } else {
            const b = getElementBounds(single);
            const rot =
              single.type === 'image' && !single.locked
                ? single.rotation ?? 0
                : 0;
            const cx = b.x + b.width / 2;
            const cy = b.y + b.height / 2;

            // Free rotation handle above top edge for selected user image
            if (single.type === 'image' && !single.locked) {
              const rotHandleWorld = rotatePointAround(
                cx,
                b.y - ROTATE_HANDLE_OFFSET_PX / zoom,
                cx,
                cy,
                rot
              );
              const rotHitRadius = (e.pointerType === 'touch' ? 22 : 14) / zoom;
              if (
                Math.hypot(
                  worldPt.x - rotHandleWorld.x,
                  worldPt.y - rotHandleWorld.y
                ) <= rotHitRadius
              ) {
                e.preventDefault();
                capturePointerSafely(stage, e.pointerId);
                const startAngleDeg =
                  (Math.atan2(worldPt.y - cy, worldPt.x - cx) * 180) / Math.PI;
                setRotatingAngle(Math.round(normalizeAngleDeg(rot)));
                interactionRef.current = {
                  kind: 'rotate-image',
                  elementId: single.id,
                  cx,
                  cy,
                  startAngleDeg,
                  initialRotation: rot,
                  snapshotBefore: elementsRef.current,
                  moved: false,
                };
                return;
              }
            }

            const rawCorners: { id: ResizeCorner; x: number; y: number }[] = [
              { id: 'nw', x: b.x, y: b.y },
              { id: 'ne', x: b.x + b.width, y: b.y },
              { id: 'sw', x: b.x, y: b.y + b.height },
              { id: 'se', x: b.x + b.width, y: b.y + b.height },
            ];
            for (const c of rawCorners) {
              const handlePt = rot
                ? rotatePointAround(c.x, c.y, cx, cy, rot)
                : { x: c.x, y: c.y };
              if (
                Math.hypot(worldPt.x - handlePt.x, worldPt.y - handlePt.y) <=
                handleRadius
              ) {
                e.preventDefault();
                capturePointerSafely(stage, e.pointerId);
                const snapshotBefore = elementsRef.current;
                pushHistory(snapshotBefore);
                interactionRef.current = {
                  kind: 'resize-corner',
                  elementId: single.id,
                  initialEl: single,
                  corner: c.id,
                  snapshotBefore,
                };
                return;
              }
            }
          }
        }
      }

      // 2. Hit-test element under pointer
      const hit = hitTestElements(
        elementsRef.current,
        worldPt.x,
        worldPt.y,
        zoom
      );

      // 3. Check if clicking inside an active multi-selection group bounding box (without Shift)
      if (currentIds.length > 1 && !e.shiftKey) {
        const groupEls = elementsRef.current.filter((el) =>
          currentIds.includes(el.id)
        );
        const groupBox = getGroupBounds(groupEls);
        const hitIsInGroup = hit !== null && currentIds.includes(hit.id);
        const insideGroupBox =
          groupBox !== null &&
          pointInBounds(worldPt.x, worldPt.y, groupBox, 6 / zoom);

        if (hitIsInGroup || insideGroupBox) {
          const initialMap = new Map<string, BoardElement>();
          for (const el of groupEls) {
            initialMap.set(el.id, el);
          }

          interactionRef.current = {
            kind: 'move-group',
            pointerId: e.pointerId,
            clickedId: hitIsInGroup && hit ? hit.id : null,
            wasAlreadyMulti: true,
            initialMap,
            snapshotBefore: elementsRef.current,
            startClientX: e.clientX,
            startClientY: e.clientY,
            startWX: worldPt.x,
            startWY: worldPt.y,
            moved: false,
          };
          return;
        }
      }

      if (hit) {
        const alreadySelected = currentIds.includes(hit.id);

        if (e.shiftKey) {
          if (alreadySelected) {
            setSelectedIds(currentIds.filter((id) => id !== hit.id));
            return;
          }
          const nextIds = [...currentIds, hit.id];
          setSelectedIds(nextIds);
          const initialMap = new Map<string, BoardElement>();
          for (const el of elementsRef.current) {
            if (nextIds.includes(el.id)) initialMap.set(el.id, el);
          }
          interactionRef.current = {
            kind: 'move-group',
            pointerId: e.pointerId,
            clickedId: hit.id,
            wasAlreadyMulti: false,
            initialMap,
            snapshotBefore: elementsRef.current,
            startClientX: e.clientX,
            startClientY: e.clientY,
            startWX: worldPt.x,
            startWY: worldPt.y,
            moved: false,
          };
          return;
        }

        const nextGroupIds = alreadySelected ? currentIds : [hit.id];
        if (!alreadySelected) {
          setSelectedIds(nextGroupIds);
        }

        const initialMap = new Map<string, BoardElement>();
        for (const el of elementsRef.current) {
          if (nextGroupIds.includes(el.id)) initialMap.set(el.id, el);
        }

        interactionRef.current = {
          kind: 'move-group',
          pointerId: e.pointerId,
          clickedId: hit.id,
          wasAlreadyMulti: alreadySelected && currentIds.length > 1,
          initialMap,
          snapshotBefore: elementsRef.current,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startWX: worldPt.x,
          startWY: worldPt.y,
          moved: false,
        };
      } else {
        // Clicked outside elements & group box -> start Marquee box
        e.preventDefault();
        capturePointerSafely(stage, e.pointerId);
        const baseSelection = e.shiftKey ? currentIds : [];
        if (!e.shiftKey) {
          setSelectedIds([]);
        }
        setMarqueeBox({ x: worldPt.x, y: worldPt.y, width: 0, height: 0 });
        interactionRef.current = {
          kind: 'marquee',
          startWX: worldPt.x,
          startWY: worldPt.y,
          additive: e.shiftKey,
          baseSelection,
        };
      }
    }
  };

  const handleStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
      });
    }

    const active = interactionRef.current;

    if (active?.kind === 'pinch') {
      if (activePointersRef.current.size < 2 || !pinchRef.current) return;
      const stage = stageRef.current;
      if (!stage) return;
      const pts = Array.from(activePointersRef.current.values());
      const [p1, p2] = pts;
      const rect = stage.getBoundingClientRect();
      const currMidX = (p1.x + p2.x) / 2 - rect.left;
      const currMidY = (p1.y + p2.y) / 2 - rect.top;
      const currDist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const nextZoom = Math.min(
        MAX_ZOOM,
        Math.max(
          MIN_ZOOM,
          pinchRef.current.startZoom * (currDist / pinchRef.current.startDist)
        )
      );
      const nextPanX = currMidX - pinchRef.current.worldMidX * nextZoom;
      const nextPanY = currMidY - pinchRef.current.worldMidY * nextZoom;
      setZoom(nextZoom);
      setPanX(nextPanX);
      setPanY(nextPanY);
      return;
    }

    if (active?.kind === 'pinch-cooldown') {
      return;
    }

    const worldPt = screenToWorld(e.clientX, e.clientY);

    if (tool === 'eraser') {
      setEraserCursor(worldPt);
    } else if (eraserCursor) {
      setEraserCursor(null);
    }

    if (!active) return;

    if (active.kind === 'pan') {
      const dx = e.clientX - active.startClientX;
      const dy = e.clientY - active.startClientY;
      setPanX(active.origPanX + dx);
      setPanY(active.origPanY + dy);
      return;
    }

    if (active.kind === 'draw-stroke') {
      setElements((prev) =>
        prev.map((el) => {
          if (el.id !== active.strokeId || el.type !== 'stroke') return el;
          const last = el.points[el.points.length - 1];
          if (
            last &&
            Math.hypot(worldPt.x - last.x, worldPt.y - last.y) < 1.5 / zoom
          ) {
            return el;
          }
          return { ...el, points: [...el.points, worldPt] };
        })
      );
      return;
    }

    if (active.kind === 'erase') {
      let hitNow = false;
      const erasedIds = new Set<string>();
      setElements((prev) => {
        const next = prev.filter((el) => {
          if (elementIntersectsEraser(el, worldPt.x, worldPt.y, eraserRadius)) {
            hitNow = true;
            erasedIds.add(el.id);
            return false;
          }
          return true;
        });
        return hitNow ? next : prev;
      });
      if (hitNow) {
        active.didErase = true;
        if (erasedIds.size > 0) {
          setSelectedIds((prev) => prev.filter((id) => !erasedIds.has(id)));
        }
      }
      return;
    }

    if (active.kind === 'draw-shape') {
      setElements((prev) =>
        prev.map((el) => {
          if (el.id !== active.shapeId || el.type !== 'shape') return el;
          if (active.shapeKind === 'line' || active.shapeKind === 'curve') {
            return {
              ...el,
              x2: worldPt.x,
              y2: worldPt.y,
              mx: (active.startX + worldPt.x) / 2,
              my: (active.startY + worldPt.y) / 2,
            };
          }
          let w = Math.abs(worldPt.x - active.startX);
          let h = Math.abs(worldPt.y - active.startY);
          if (active.shapeKind === 'circle') {
            const side = Math.max(w, h);
            w = side;
            h = side;
          }
          const x =
            worldPt.x < active.startX ? active.startX - w : active.startX;
          const y =
            worldPt.y < active.startY ? active.startY - h : active.startY;
          return {
            ...el,
            x,
            y,
            width: Math.max(4, w),
            height: Math.max(4, h),
          };
        })
      );
      return;
    }

    if (active.kind === 'marquee') {
      const box: BoundingBox = {
        x: Math.min(active.startWX, worldPt.x),
        y: Math.min(active.startWY, worldPt.y),
        width: Math.abs(worldPt.x - active.startWX),
        height: Math.abs(worldPt.y - active.startWY),
      };
      setMarqueeBox(box);

      const hitIds = new Set<string>(active.additive ? active.baseSelection : []);
      for (const el of elementsRef.current) {
        if (el.type === 'image' && el.locked) continue;
        if (boundsIntersect(getElementBounds(el), box)) {
          hitIds.add(el.id);
        }
      }
      setSelectedIds(Array.from(hitIds));
      return;
    }

    if (active.kind === 'move-group') {
      const screenDist = Math.hypot(
        e.clientX - active.startClientX,
        e.clientY - active.startClientY
      );
      if (!active.moved) {
        if (screenDist < DRAG_THRESHOLD_PX) {
          return;
        }
        active.moved = true;
        capturePointerSafely(stageRef.current, active.pointerId);
      }

      const dx = worldPt.x - active.startWX;
      const dy = worldPt.y - active.startWY;
      setElements((prev) =>
        prev.map((el) => {
          const initial = active.initialMap.get(el.id);
          return initial ? translateElement(initial, dx, dy) : el;
        })
      );
      return;
    }

    if (active.kind === 'rotate-image') {
      const currAngleDeg =
        (Math.atan2(worldPt.y - active.cy, worldPt.x - active.cx) * 180) /
        Math.PI;
      const snapped = snapRotationDeg(
        active.initialRotation + (currAngleDeg - active.startAngleDeg)
      );
      active.moved = true;
      setRotatingAngle(snapped);
      setElements((prev) =>
        prev.map((el) =>
          el.id === active.elementId && el.type === 'image' && !el.locked
            ? { ...el, rotation: snapped }
            : el
        )
      );
      return;
    }

    if (active.kind === 'resize-corner') {
      setElements((prev) =>
        prev.map((el) => {
          if (el.id !== active.elementId) return el;
          if (
            active.initialEl.type === 'image' &&
            !active.initialEl.locked &&
            active.initialEl.rotation
          ) {
            const init = active.initialEl;
            const rot = init.rotation ?? 0;
            const c0x = init.x + init.width / 2;
            const c0y = init.y + init.height / 2;
            const localPt = rotatePointAround(
              worldPt.x,
              worldPt.y,
              c0x,
              c0y,
              -rot
            );
            const resized = resizeElementCorner(
              init,
              active.corner,
              localPt.x,
              localPt.y
            ) as ImageElement;
            const dlx = resized.x + resized.width / 2 - c0x;
            const dly = resized.y + resized.height / 2 - c0y;
            const rad = (rot * Math.PI) / 180;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            const nextWorldCx = c0x + dlx * cos - dly * sin;
            const nextWorldCy = c0y + dlx * sin + dly * cos;
            return {
              ...resized,
              x: nextWorldCx - resized.width / 2,
              y: nextWorldCy - resized.height / 2,
            };
          }
          return resizeElementCorner(
            active.initialEl,
            active.corner,
            worldPt.x,
            worldPt.y
          );
        })
      );
      return;
    }

    if (active.kind === 'drag-line-handle') {
      setElements((prev) =>
        prev.map((el) => {
          if (el.id !== active.elementId || el.type !== 'shape') return el;
          if (active.handle === 'mid') {
            return { ...el, mx: worldPt.x, my: worldPt.y };
          }
          if (active.handle === 'p1') {
            const dx = worldPt.x - active.initialEl.x1;
            const dy = worldPt.y - active.initialEl.y1;
            const origMx =
              active.initialEl.mx ??
              (active.initialEl.x1 + active.initialEl.x2) / 2;
            const origMy =
              active.initialEl.my ??
              (active.initialEl.y1 + active.initialEl.y2) / 2;
            return {
              ...el,
              x1: worldPt.x,
              y1: worldPt.y,
              mx: origMx + dx * 0.5,
              my: origMy + dy * 0.5,
            };
          }
          const dx = worldPt.x - active.initialEl.x2;
          const dy = worldPt.y - active.initialEl.y2;
          const origMx =
            active.initialEl.mx ??
            (active.initialEl.x1 + active.initialEl.x2) / 2;
          const origMy =
            active.initialEl.my ??
            (active.initialEl.y1 + active.initialEl.y2) / 2;
          return {
            ...el,
            x2: worldPt.x,
            y2: worldPt.y,
            mx: origMx + dx * 0.5,
            my: origMy + dy * 0.5,
          };
        })
      );
    }
  };

  const handleStagePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    releasePointerSafely(stageRef.current, e.pointerId);

    const active = interactionRef.current;
    if (!active) return;

    if (active.kind === 'pinch') {
      if (activePointersRef.current.size >= 2 && stageRef.current) {
        startPinchFromActivePointers(stageRef.current);
      } else if (activePointersRef.current.size === 1) {
        pinchRef.current = null;
        interactionRef.current = { kind: 'pinch-cooldown' };
      } else {
        pinchRef.current = null;
        interactionRef.current = null;
      }
      return;
    }

    if (active.kind === 'pinch-cooldown') {
      if (activePointersRef.current.size === 0) {
        interactionRef.current = null;
      }
      return;
    }

    if (active.kind === 'erase' && active.didErase) {
      pushHistory(active.snapshotBefore);
    }

    if (active.kind === 'rotate-image') {
      setRotatingAngle(null);
      if (active.moved) {
        pushHistory(active.snapshotBefore);
      }
    }

    if (active.kind === 'marquee') {
      setMarqueeBox(null);
    }

    if (active.kind === 'move-group') {
      if (active.moved) {
        // Single Undo step pushed cleanly when releasing the group drag
        pushHistory(active.snapshotBefore);
      } else if (active.wasAlreadyMulti && active.clickedId && !e.shiftKey) {
        // Released without dragging (< 4px) on a specific item inside the group -> focus that item
        setSelectedIds([active.clickedId]);
      } else if (active.clickedId && !e.shiftKey) {
        // Released without dragging (< 4px) on a sticky note -> enter text edit mode directly
        const clickedEl = elementsRef.current.find(
          (el) => el.id === active.clickedId
        );
        if (clickedEl?.type === 'sticky') {
          setEditingStickyId(clickedEl.id);
        }
      }
    }

    if (active.kind === 'draw-shape') {
      setTool('select');
    }

    interactionRef.current = null;
    if (
      active.kind !== 'marquee' &&
      !(isCloudSync && active.kind === 'pan') &&
      !(active.kind === 'move-group' && !active.moved) &&
      !(active.kind === 'rotate-image' && !active.moved)
    ) {
      scheduleAutoSave();
    }
  };

  // Drag & Drop image files onto canvas
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    const imageFile = files.find((f) => f.type.startsWith('image/'));
    if (imageFile) {
      const dropPt = screenToWorld(e.clientX, e.clientY);
      void insertImageFileAt(imageFile, dropPt);
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void insertImageFileAt(file);
    }
    e.target.value = '';
  };

  const handleStickyDoubleClick = (stickyId: string) => {
    interactionRef.current = null;
    setSelectedIds([stickyId]);
    setEditingStickyId(stickyId);
    setTool('select');
  };

  const handleStickyTextChange = (stickyId: string, nextText: string) => {
    setElements((prev) =>
      prev.map((el) =>
        el.id === stickyId && el.type === 'sticky'
          ? { ...el, text: nextText }
          : el
      )
    );
  };

  const handleConfirmClearBoard = () => {
    setShowClearConfirm(false);
    const hasClearable = elementsRef.current.some(
      (el) => !(el.type === 'image' && el.locked)
    );
    if (!hasClearable) return;
    pushHistory(elementsRef.current);
    setElements((prev) => prev.filter((el) => el.type === 'image' && el.locked));
    setSelectedIds([]);
    setEditingStickyId(null);
  };

  const themeConfig =
    BOARD_THEMES.find((t) => t.id === boardTheme) ?? BOARD_THEMES[0];
  const gridStep = 24 * zoom;
  const dotRadius = Math.max(0.95, 1.25 * Math.min(1.35, zoom));

  const dualCrosshairCursor = useMemo(
    () => buildDualContrastCrosshairCursor(themeConfig.isDark),
    [themeConfig.isDark]
  );

  const selectedElements = useMemo(() => {
    if (selectedIds.length === 0) return [];
    const idSet = new Set(selectedIds);
    return elements.filter((el) => idSet.has(el.id));
  }, [elements, selectedIds]);

  const singleSelected =
    selectedElements.length === 1 ? selectedElements[0] : null;
  const multiGroupBounds =
    selectedElements.length > 1 ? getGroupBounds(selectedElements) : null;

  const cursorStyle =
    spacePressed || tool === 'hand'
      ? interactionRef.current?.kind === 'pan'
        ? 'grabbing'
        : 'grab'
      : tool === 'pen' || tool === 'shape'
      ? dualCrosshairCursor
      : tool === 'sticky'
      ? 'copy'
      : tool === 'eraser'
      ? 'none'
      : 'default';

  const stageStyle =
    layoutMode === 'paged'
      ? {
          cursor: cursorStyle,
          backgroundColor: 'var(--bg-primary)',
        }
      : {
          cursor: cursorStyle,
          backgroundColor: themeConfig.bg,
          backgroundImage: `radial-gradient(circle, ${themeConfig.dots} ${dotRadius}px, transparent ${dotRadius}px)`,
          backgroundSize: `${gridStep}px ${gridStep}px`,
          backgroundPosition: `${panX}px ${panY}px`,
        };

  return (
    <div
      className={`whiteboard-shell ${isDragOver ? 'is-drag-over' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Floating Top Bar (dedicated compact row on mobile, floating capsule on desktop) */}
      <header className="wb-topbar">
        <div className="wb-topbar-left">
          <button
            type="button"
            className="btn btn-secondary btn-sm wb-back-btn"
            aria-label="Volver a Notas"
            title="Volver a Notas"
            onClick={() => void handleBackToNotes()}
          >
            <ArrowLeft size={15} strokeWidth={1.75} />
            <span className="wb-back-label">Volver a Notas</span>
          </button>

          {isEditingTitle ? (
            <input
              type="text"
              className="wb-title-input"
              value={title}
              autoFocus
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => {
                setIsEditingTitle(false);
                if (!title.trim()) setTitle('Cuaderno sin título');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  setIsEditingTitle(false);
                  if (!title.trim()) setTitle('Cuaderno sin título');
                }
              }}
            />
          ) : (
            <button
              type="button"
              className="wb-title-btn"
              onClick={() => setIsEditingTitle(true)}
              title="Clic para renombrar cuaderno"
            >
              <span>{title}</span>
              <Pencil size={13} strokeWidth={1.75} className="wb-title-edit-icon" />
            </button>
          )}
        </div>

        {/* Center / Right Controls: Layout Mode + Save + Theme + Export PDF */}
        <div className="wb-topbar-right">
          <div
            className="segmented-control wb-mode-toggle"
            role="tablist"
            aria-label="Modo de diseño de pizarra"
          >
            <button
              type="button"
              role="tab"
              aria-selected={layoutMode === 'free'}
              className={`segmented-btn segmented-btn-xs ${
                layoutMode === 'free' ? 'is-active' : ''
              }`}
              onClick={() => handleSwitchLayoutMode('free')}
            >
              Lienzo<span className="mobile-hidden"> libre</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={layoutMode === 'paged'}
              className={`segmented-btn segmented-btn-xs ${
                layoutMode === 'paged' ? 'is-active' : ''
              }`}
              onClick={() => handleSwitchLayoutMode('paged')}
            >
              Páginas
            </button>
          </div>

          <span className="wb-save-status mobile-hidden" aria-live="polite">
            {saveState === 'saving' ? (
              'Guardando...'
            ) : (
              <>
                <Check size={13} strokeWidth={2} />
                <span>Guardado</span>
              </>
            )}
          </span>

          {/* Independent Board Theme Selector */}
          <div className="wb-popover-anchor">
            <button
              type="button"
              className="wb-theme-trigger"
              aria-label="Tema de la pizarra"
              title="Tema de la pizarra"
              onClick={() =>
                setOpenPopover((prev) => (prev === 'theme' ? null : 'theme'))
              }
              aria-expanded={openPopover === 'theme'}
            >
              <span
                className="wb-theme-swatch"
                style={{ backgroundColor: themeConfig.bg }}
                aria-hidden="true"
              />
              <span className="wb-theme-label">{themeConfig.label}</span>
              <Palette size={14} strokeWidth={1.75} className="wb-theme-palette-icon" />
            </button>

            {openPopover === 'theme' && (
              <div className="wb-theme-popover" role="menu">
                <span className="wb-popover-heading">Tema de la pizarra</span>
                {BOARD_THEMES.map((t) => {
                  const isActive = boardTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="menuitem"
                      className={`wb-theme-option ${isActive ? 'is-active' : ''}`}
                      onClick={() => {
                        setBoardTheme(t.id);
                        setOpenPopover(null);
                      }}
                    >
                      <span
                        className="wb-theme-swatch-lg"
                        style={{
                          backgroundColor: t.bg,
                          backgroundImage: `radial-gradient(circle, ${t.dots} 1.5px, transparent 1.5px)`,
                          backgroundSize: '8px 8px',
                        }}
                        aria-hidden="true"
                      />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            className="btn btn-soft btn-sm wb-export-btn"
            aria-label="Exportar PDF"
            title="Exportar PDF"
            onClick={() => {
              setOpenPopover(null);
              setShowExportModal(true);
            }}
          >
            <FileDown size={15} strokeWidth={1.75} />
            <span className="wb-export-label">Exportar PDF</span>
          </button>
        </div>
      </header>

      {/* Canvas Area (sits cleanly below header on mobile, full-bleed on desktop) */}
      <div className="wb-canvas-area">
      <input
        ref={relinkPdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        style={{ display: 'none' }}
        onChange={(e) => void handleRelinkPdfChange(e)}
      />

      {isDownloadingFromDrive && (
        <div
          className="wb-missing-asset-banner"
          role="status"
          aria-live="polite"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="wb-missing-asset-info">
            <span className="wb-missing-asset-icon is-drive" aria-hidden="true">
              <Loader2 size={17} strokeWidth={2} className="spin-icon" />
            </span>
            <div className="wb-missing-asset-text">
              <strong className="wb-missing-asset-title">
                Descargando PDF desde Google Drive...
              </strong>
              <span className="wb-missing-asset-desc">
                Se guardará automáticamente en el almacenamiento local de este dispositivo.
              </span>
            </div>
          </div>
        </div>
      )}

      {!isDownloadingFromDrive && missingPdfAsset && (
        <div
          className="wb-missing-asset-banner"
          role="status"
          aria-live="polite"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="wb-missing-asset-info">
            <span
              className={`wb-missing-asset-icon ${
                missingPdfAsset.driveFileId ? 'is-drive' : ''
              }`}
              aria-hidden="true"
            >
              {missingPdfAsset.driveFileId ? (
                <Cloud size={17} strokeWidth={1.9} />
              ) : (
                <FileWarning size={17} strokeWidth={1.9} />
              )}
            </span>
            <div className="wb-missing-asset-text">
              <strong className="wb-missing-asset-title">
                {missingPdfAsset.driveFileId
                  ? 'PDF disponible en tu Google Drive'
                  : 'PDF guardado en otro dispositivo'}
              </strong>
              <span className="wb-missing-asset-desc">
                «{missingPdfAsset.fileName}»
                {missingPdfAsset.size > 0
                  ? ` (${formatFileSizeLabel(missingPdfAsset.size)})`
                  : ''}{' '}
                {missingPdfAsset.driveFileId
                  ? 'todavía no se descargó en este equipo. Conectá Google Drive para bajarlo automáticamente o vinculalo desde este dispositivo.'
                  : 'no está en el almacenamiento local de este equipo. Tus apuntes y trazos siguen intactos.'}
              </span>
              {relinkError && (
                <span className="wb-missing-asset-error">{relinkError}</span>
              )}
            </div>
          </div>

          <div className="wb-missing-asset-actions">
            {missingPdfAsset.driveFileId && driveState.isConfigured && (
              <button
                type="button"
                className="btn btn-primary btn-sm wb-missing-asset-btn"
                disabled={isConnectingDrive || isRelinkingPdf}
                onClick={handleConnectDriveAndDownload}
              >
                {isConnectingDrive ? (
                  <>
                    <Loader2 size={14} strokeWidth={2} className="spin-icon" />
                    <span>Conectando...</span>
                  </>
                ) : (
                  <>
                    <Cloud size={14} strokeWidth={2} />
                    <span>
                      {driveState.isConnected
                        ? 'Reintentar descarga'
                        : 'Conectar Google Drive y descargar'}
                    </span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              className={`btn btn-sm wb-missing-asset-btn ${
                missingPdfAsset.driveFileId && driveState.isConfigured
                  ? 'btn-secondary'
                  : 'btn-primary'
              }`}
              disabled={isRelinkingPdf || isConnectingDrive}
              onClick={() => relinkPdfInputRef.current?.click()}
            >
              {isRelinkingPdf ? (
                <>
                  <Loader2 size={14} strokeWidth={2} className="spin-icon" />
                  <span>Vinculando...</span>
                </>
              ) : (
                <>
                  <FileUp size={14} strokeWidth={2} />
                  <span>
                    {missingPdfAsset.driveFileId && driveState.isConfigured
                      ? 'Vincular PDF local'
                      : 'Vincular archivo PDF desde este dispositivo'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {!isDownloadingFromDrive &&
        !missingPdfAsset &&
        missingDriveImagesCount > 0 &&
        driveState.isConfigured &&
        !driveState.isConnected && (
          <div
            className="wb-missing-asset-banner"
            role="status"
            aria-live="polite"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="wb-missing-asset-info">
              <span className="wb-missing-asset-icon is-drive" aria-hidden="true">
                <Cloud size={17} strokeWidth={1.9} />
              </span>
              <div className="wb-missing-asset-text">
                <strong className="wb-missing-asset-title">
                  Imágenes disponibles en Google Drive
                </strong>
                <span className="wb-missing-asset-desc">
                  Este cuaderno tiene {missingDriveImagesCount}{' '}
                  {missingDriveImagesCount === 1
                    ? 'imagen guardada'
                    : 'imágenes guardadas'}{' '}
                  en tu Google Drive. Conectalo para descargarlas automáticamente.
                </span>
                {relinkError && (
                  <span className="wb-missing-asset-error">{relinkError}</span>
                )}
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm wb-missing-asset-btn"
              disabled={isConnectingDrive}
              onClick={() => void handleConnectDriveAndDownload()}
            >
              {isConnectingDrive ? (
                <>
                  <Loader2 size={14} strokeWidth={2} className="spin-icon" />
                  <span>Conectando...</span>
                </>
              ) : (
                <>
                  <Cloud size={14} strokeWidth={2} />
                  <span>Conectar Google Drive y descargar</span>
                </>
              )}
            </button>
          </div>
        )}

      {/* Floating Left Vertical Toolbar */}
      <aside className="wb-toolbar" aria-label="Herramientas de pizarra">
        <button
          type="button"
          className={`wb-tool-btn ${tool === 'select' ? 'is-active' : ''}`}
          data-wb-tooltip="Seleccionar / Mover (arrastrá para selección múltiple)"
          aria-label="Seleccionar y mover"
          onClick={() => {
            setTool('select');
            setOpenPopover(null);
          }}
        >
          <MousePointer2 size={18} strokeWidth={1.75} />
        </button>

        <button
          type="button"
          className={`wb-tool-btn ${tool === 'hand' ? 'is-active' : ''}`}
          data-wb-tooltip="Mano (Espacio + arrastrar)"
          aria-label="Herramienta Mano"
          onClick={() => {
            setTool('hand');
            setOpenPopover(null);
          }}
        >
          <Hand size={18} strokeWidth={1.75} />
        </button>

        <div className="wb-popover-anchor">
          <button
            type="button"
            className={`wb-tool-btn ${tool === 'pen' ? 'is-active' : ''}`}
            data-wb-tooltip="Lápices y resaltador"
            aria-label="Lápices y resaltador"
            onClick={() => {
              setTool('pen');
              setOpenPopover((prev) => (prev === 'pen' ? null : 'pen'));
            }}
          >
            {brushKind === 'highlighter' ? (
              <Highlighter size={18} strokeWidth={1.75} />
            ) : brushKind === 'marker' ? (
              <Pen size={18} strokeWidth={1.75} />
            ) : (
              <Pencil size={18} strokeWidth={1.75} />
            )}
            <span
              className="wb-tool-color-pip"
              style={{ backgroundColor: strokeColor }}
              aria-hidden="true"
            />
          </button>

          {openPopover === 'pen' && (
            <div className="wb-tool-popover">
              <span className="wb-popover-heading">Tipo de trazo</span>
              <div className="wb-brush-list">
                {(
                  [
                    { id: 'fine', label: 'Lápiz fino', icon: Pencil },
                    { id: 'marker', label: 'Marcador / Pluma', icon: Pen },
                    { id: 'highlighter', label: 'Resaltador', icon: Highlighter },
                  ] as const
                ).map((b) => {
                  const Icon = b.icon;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      className={`wb-popover-row-btn ${
                        brushKind === b.id ? 'is-active' : ''
                      }`}
                      onClick={() => setBrushKind(b.id)}
                    >
                      <Icon size={15} strokeWidth={1.75} />
                      <span>{b.label}</span>
                    </button>
                  );
                })}
              </div>

              <span className="wb-popover-heading">Grosor</span>
              <div className="wb-size-row">
                {['Fino', 'Medio', 'Grueso'].map((lbl, idx) => (
                  <button
                    key={lbl}
                    type="button"
                    className={`wb-size-pill ${
                      brushSizeIdx === idx ? 'is-active' : ''
                    }`}
                    onClick={() => setBrushSizeIdx(idx)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <span className="wb-popover-heading">Color</span>
              <div className="wb-color-grid">
                {STROKE_PALETTE.map((swatch) => (
                  <button
                    key={swatch.color}
                    type="button"
                    className={`wb-color-swatch ${
                      strokeColor === swatch.color ? 'is-selected' : ''
                    }`}
                    style={{ backgroundColor: swatch.color }}
                    title={swatch.label}
                    aria-label={swatch.label}
                    onClick={() => setStrokeColor(swatch.color)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="wb-popover-anchor">
          <button
            type="button"
            className={`wb-tool-btn ${tool === 'eraser' ? 'is-active' : ''}`}
            data-wb-tooltip="Goma vectorial (trazos y formas)"
            aria-label="Goma de borrar vectorial"
            onClick={() => {
              setTool('eraser');
              setOpenPopover((prev) => (prev === 'eraser' ? null : 'eraser'));
            }}
          >
            <Eraser size={18} strokeWidth={1.75} />
          </button>

          {openPopover === 'eraser' && (
            <div className="wb-tool-popover" style={{ minWidth: 176 }}>
              <span className="wb-popover-heading">Tamaño de goma</span>
              <div className="wb-size-row">
                {ERASER_SIZES.map((er) => (
                  <button
                    key={er.id}
                    type="button"
                    className={`wb-size-pill ${
                      eraserRadius === er.radius ? 'is-active' : ''
                    }`}
                    onClick={() => {
                      setEraserRadius(er.radius);
                      setOpenPopover(null);
                    }}
                  >
                    {er.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="wb-popover-anchor">
          <button
            type="button"
            className={`wb-tool-btn ${tool === 'shape' ? 'is-active' : ''}`}
            data-wb-tooltip="Formas y curvas"
            aria-label="Formas básicas"
            onClick={() => {
              setTool('shape');
              setOpenPopover((prev) => (prev === 'shape' ? null : 'shape'));
            }}
          >
            <Shapes size={18} strokeWidth={1.75} />
          </button>

          {openPopover === 'shape' && (
            <div className="wb-tool-popover">
              <span className="wb-popover-heading">Forma</span>
              <div className="wb-brush-list">
                {(
                  [
                    { id: 'line', label: 'Recta', icon: Slash },
                    { id: 'curve', label: 'Curva editable', icon: Spline },
                    { id: 'circle', label: 'Círculo', icon: Circle },
                    { id: 'oval', label: 'Óvalo', icon: Circle },
                  ] as const
                ).map((sh) => {
                  const Icon = sh.icon;
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      className={`wb-popover-row-btn ${
                        shapeKind === sh.id ? 'is-active' : ''
                      }`}
                      onClick={() => {
                        setShapeKind(sh.id);
                        setOpenPopover(null);
                      }}
                    >
                      <Icon
                        size={15}
                        strokeWidth={1.75}
                        style={
                          sh.id === 'oval'
                            ? { transform: 'scaleX(1.25) scaleY(0.8)' }
                            : undefined
                        }
                      />
                      <span>{sh.label}</span>
                    </button>
                  );
                })}
              </div>

              <span className="wb-popover-heading">Grosor y color</span>
              <div className="wb-size-row">
                {[2, 3.5, 6].map((w, idx) => (
                  <button
                    key={w}
                    type="button"
                    className={`wb-size-pill ${
                      shapeStrokeWidth === w ? 'is-active' : ''
                    }`}
                    onClick={() => setShapeStrokeWidth(w)}
                  >
                    {idx === 0 ? 'Fino' : idx === 1 ? 'Medio' : 'Grueso'}
                  </button>
                ))}
              </div>
              <div className="wb-color-grid">
                {STROKE_PALETTE.map((swatch) => (
                  <button
                    key={swatch.color}
                    type="button"
                    className={`wb-color-swatch ${
                      strokeColor === swatch.color ? 'is-selected' : ''
                    }`}
                    style={{ backgroundColor: swatch.color }}
                    title={swatch.label}
                    aria-label={swatch.label}
                    onClick={() => setStrokeColor(swatch.color)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="wb-popover-anchor">
          <button
            type="button"
            className={`wb-tool-btn ${tool === 'sticky' ? 'is-active' : ''}`}
            data-wb-tooltip="Nota adhesiva (Post-it)"
            aria-label="Agregar Post-it"
            onClick={() => {
              setTool('sticky');
              setOpenPopover((prev) => (prev === 'sticky' ? null : 'sticky'));
            }}
          >
            <StickyNote size={18} strokeWidth={1.75} />
          </button>

          {openPopover === 'sticky' && (
            <div className="wb-tool-popover" style={{ minWidth: 184 }}>
              <span className="wb-popover-heading">
                Color de Post-it (clic en el lienzo)
              </span>
              <div className="wb-brush-list">
                {STICKY_TONES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`wb-popover-row-btn ${
                      stickyTone === t.id ? 'is-active' : ''
                    }`}
                    onClick={() => {
                      setStickyTone(t.id);
                      setOpenPopover(null);
                    }}
                  >
                    <span
                      className="wb-sticky-swatch"
                      style={{ backgroundColor: t.bg }}
                      aria-hidden="true"
                    />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          className="wb-tool-btn"
          data-wb-tooltip="Subir imagen (o Ctrl+V)"
          aria-label="Subir imagen"
          onClick={() => {
            setOpenPopover(null);
            fileInputRef.current?.click();
          }}
        >
          <ImagePlus size={18} strokeWidth={1.75} />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handleFileInputChange}
        />

        <div className="wb-toolbar-sep" role="separator" />

        <button
          type="button"
          className="wb-tool-btn"
          disabled={past.length === 0}
          data-wb-tooltip="Deshacer (Ctrl+Z)"
          aria-label="Deshacer"
          onClick={handleUndo}
        >
          <Undo2 size={17} strokeWidth={1.75} />
        </button>

        <button
          type="button"
          className="wb-tool-btn"
          disabled={future.length === 0}
          data-wb-tooltip="Rehacer (Ctrl+Y)"
          aria-label="Rehacer"
          onClick={handleRedo}
        >
          <Redo2 size={17} strokeWidth={1.75} />
        </button>

        {selectedIds.length > 0 && (
          <button
            type="button"
            className="wb-tool-btn is-danger"
            data-wb-tooltip={
              selectedIds.length > 1
                ? `Eliminar ${selectedIds.length} seleccionados (Supr)`
                : 'Eliminar selección (Supr)'
            }
            aria-label="Eliminar elementos seleccionados"
            onClick={deleteSelectedElements}
          >
            <Trash2 size={17} strokeWidth={1.75} />
          </button>
        )}

        <button
          type="button"
          className="wb-tool-btn is-danger"
          disabled={!hasUserAnnotations}
          data-wb-tooltip={
            hasLockedPdfPages ? 'Limpiar anotaciones' : 'Limpiar pizarra'
          }
          aria-label={
            hasLockedPdfPages ? 'Limpiar anotaciones' : 'Limpiar pizarra'
          }
          onClick={() => setShowClearConfirm(true)}
        >
          <Trash2 size={17} strokeWidth={1.75} style={{ opacity: 0.72 }} />
        </button>
      </aside>

      {/* Interactive Vector Stage */}
      <div
        ref={stageRef}
        className="whiteboard-stage"
        style={stageStyle}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        onPointerLeave={() => setEraserCursor(null)}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* World Coordinate Layer */}
        <div
          className="whiteboard-world"
          style={{
            transform: `translate(${panX}px, ${panY}px) scale(${zoom})`,
          }}
        >
          {/* Paged Mode: A4 Vertical Sheets (794 x 1123, gap 40px) */}
          {layoutMode === 'paged' && (
            <>
              {Array.from({ length: pageCount }, (_, i) => {
                const topY = i * (A4_PAGE_HEIGHT + A4_PAGE_GAP);
                const canDelete =
                  pageCount > 1 && (i === pageCount - 1 || isPageEmpty(i));
                return (
                  <div
                    key={`page_${i}`}
                    className="wb-page-wrapper"
                    style={{
                      left: 0,
                      top: topY,
                      width: A4_PAGE_WIDTH,
                      height: A4_PAGE_HEIGHT,
                    }}
                  >
                    <div
                      className="wb-page-header"
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <span className="wb-page-label">Página {i + 1}</span>
                      {canDelete && (
                        <button
                          type="button"
                          className="wb-page-delete-btn"
                          title={`Eliminar Página ${i + 1}`}
                          onClick={() => handleRemovePage(i)}
                        >
                          <Trash2 size={13} strokeWidth={1.75} />
                          <span>Quitar página</span>
                        </button>
                      )}
                    </div>
                    <div
                      className="wb-page-sheet"
                      style={{
                        backgroundColor: themeConfig.bg,
                        backgroundImage: `radial-gradient(circle, ${themeConfig.dots} 1.25px, transparent 1.25px)`,
                        backgroundSize: '24px 24px',
                      }}
                    />
                  </div>
                );
              })}

              {/* Add Page Button Centered Below Last Sheet */}
              <div
                className="wb-add-page-wrap"
                style={{
                  left: 0,
                  top: pageCount * (A4_PAGE_HEIGHT + A4_PAGE_GAP),
                  width: A4_PAGE_WIDTH,
                }}
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="btn btn-secondary wb-add-page-btn"
                  onClick={handleAddPage}
                >
                  <Plus size={16} strokeWidth={1.75} />
                  <span>Agregar página</span>
                </button>
              </div>
            </>
          )}

          {/* Locked PDF Background Pages Layer (always beneath annotations & post-its) */}
          {elements.map((el) => {
            if (el.type === 'image' && el.locked) {
              const pageIdx = el.pdfPageIndex ?? 0;
              const pageSrc =
                el.dataUrl ||
                (el.assetId ? resolvedPdfPageUrls[pageIdx] : undefined);
              return (
                <div
                  key={el.id}
                  className="wb-pdf-page-image"
                  style={{
                    left: el.x,
                    top: el.y,
                    width: el.width,
                    height: el.height,
                  }}
                >
                  {pageSrc ? (
                    <img
                      src={pageSrc}
                      alt={`Página ${pageIdx + 1} del PDF`}
                      draggable={false}
                    />
                  ) : (
                    <div className="wb-pdf-page-placeholder">
                      {isLoadingPdfAsset ? (
                        <span>Cargando página {pageIdx + 1}...</span>
                      ) : (
                        <span>
                          Página {pageIdx + 1} · Vinculá el PDF local para ver el fondo
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            }
            return null;
          })}

          {/* HTML Layer: User Images & Post-its (above PDF pages) */}
          {elements.map((el) => {
            if (el.type === 'image' && !el.locked) {
              const rot = el.rotation ?? 0;
              const imgSrc =
                el.dataUrl ||
                (el.assetId ? resolvedImageUrls[el.assetId] : undefined);
              const isMissing = Boolean(
                !imgSrc && el.assetId && missingImageAssetIds[el.assetId]
              );
              return (
                <div
                  key={el.id}
                  className="wb-image-item"
                  style={{
                    left: el.x,
                    top: el.y,
                    width: el.width,
                    height: el.height,
                    transform: rot ? `rotate(${rot}deg)` : undefined,
                  }}
                >
                  {imgSrc ? (
                    <img src={imgSrc} alt={el.fileName || 'Imagen en pizarra'} draggable={false} />
                  ) : (
                    <div className="wb-image-missing-placeholder">
                      <FileWarning size={18} strokeWidth={1.8} aria-hidden="true" />
                      <span>
                        {isMissing
                          ? `${el.fileName || 'Imagen'} (en otro dispositivo)`
                          : 'Cargando imagen...'}
                      </span>
                    </div>
                  )}
                </div>
              );
            }

            if (el.type === 'sticky') {
              const toneCfg =
                STICKY_TONES.find((t) => t.id === el.tone) ?? STICKY_TONES[0];
              const isEditing = editingStickyId === el.id;

              return (
                <div
                  key={el.id}
                  className={`wb-sticky-item ${isEditing ? 'is-editing' : ''}`}
                  style={{
                    left: el.x,
                    top: el.y,
                    width: el.width,
                    height: el.height,
                    backgroundColor: toneCfg.bg,
                    color: toneCfg.text,
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    handleStickyDoubleClick(el.id);
                  }}
                >
                  {isEditing ? (
                    <textarea
                      className="wb-sticky-textarea"
                      style={{ color: toneCfg.text }}
                      value={el.text}
                      placeholder="Escribí o pegá texto y links..."
                      autoFocus
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => e.stopPropagation()}
                      onBlur={() => setEditingStickyId(null)}
                      onChange={(e) =>
                        handleStickyTextChange(el.id, e.target.value)
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setEditingStickyId(null);
                        }
                      }}
                    />
                  ) : (
                    <div className="wb-sticky-content">
                      {el.text ? (
                        <LinkifiedText
                          text={el.text}
                          disableLinks={tool === 'eraser' || spacePressed}
                        />
                      ) : (
                        <span className="wb-sticky-placeholder">
                          Tocá o hacé doble clic para escribir...
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            return null;
          })}

          {/* Vector SVG Layer: Strokes, Shapes, Selection, Marquee & Dual-Contrast Eraser */}
          <svg
            className="whiteboard-svg"
            width="1"
            height="1"
            style={{ overflow: 'visible' }}
          >
            {elements.map((el) => {
              if (el.type === 'stroke') {
                return (
                  <path
                    key={el.id}
                    d={pointsToSmoothSvgPath(el.points)}
                    fill="none"
                    stroke={el.color}
                    strokeWidth={el.size}
                    strokeOpacity={el.opacity}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              }

              if (el.type === 'shape') {
                if (el.shapeKind === 'line') {
                  return (
                    <line
                      key={el.id}
                      x1={el.x1}
                      y1={el.y1}
                      x2={el.x2}
                      y2={el.y2}
                      stroke={el.color}
                      strokeWidth={el.strokeWidth}
                      strokeLinecap="round"
                    />
                  );
                }

                if (el.shapeKind === 'curve') {
                  const ctrl = getQuadraticControlPoint(el);
                  return (
                    <path
                      key={el.id}
                      d={`M ${el.x1} ${el.y1} Q ${ctrl.x} ${ctrl.y} ${el.x2} ${el.y2}`}
                      fill="none"
                      stroke={el.color}
                      strokeWidth={el.strokeWidth}
                      strokeLinecap="round"
                    />
                  );
                }

                return (
                  <ellipse
                    key={el.id}
                    cx={el.x + el.width / 2}
                    cy={el.y + el.height / 2}
                    rx={Math.max(1, el.width / 2)}
                    ry={Math.max(1, el.height / 2)}
                    fill="none"
                    stroke={el.color}
                    strokeWidth={el.strokeWidth}
                  />
                );
              }

              return null;
            })}

            {/* Single-Element Selection Overlay & Handles */}
            {singleSelected && tool === 'select' && (() => {
              const inv = 1 / zoom;

              if (
                singleSelected.type === 'shape' &&
                (singleSelected.shapeKind === 'line' ||
                  singleSelected.shapeKind === 'curve')
              ) {
                const mx =
                  singleSelected.mx ??
                  (singleSelected.x1 + singleSelected.x2) / 2;
                const my =
                  singleSelected.my ??
                  (singleSelected.y1 + singleSelected.y2) / 2;

                return (
                  <g className="wb-selection-group">
                    {singleSelected.shapeKind === 'curve' && (
                      <line
                        x1={(singleSelected.x1 + singleSelected.x2) / 2}
                        y1={(singleSelected.y1 + singleSelected.y2) / 2}
                        x2={mx}
                        y2={my}
                        stroke="var(--accent-primary)"
                        strokeWidth={1.2 * inv}
                        strokeDasharray={`${4 * inv} ${4 * inv}`}
                      />
                    )}
                    <circle
                      cx={singleSelected.x1}
                      cy={singleSelected.y1}
                      r={5.5 * inv}
                      fill="#FBF8F1"
                      stroke="var(--accent-primary)"
                      strokeWidth={2 * inv}
                    />
                    <circle
                      cx={singleSelected.x2}
                      cy={singleSelected.y2}
                      r={5.5 * inv}
                      fill="#FBF8F1"
                      stroke="var(--accent-primary)"
                      strokeWidth={2 * inv}
                    />
                    {singleSelected.shapeKind === 'curve' && (
                      <circle
                        cx={mx}
                        cy={my}
                        r={6.5 * inv}
                        fill="#D89A3C"
                        stroke="#FBF8F1"
                        strokeWidth={2 * inv}
                      />
                    )}
                  </g>
                );
              }

              const b = getElementBounds(singleSelected);
              const corners = [
                { x: b.x, y: b.y },
                { x: b.x + b.width, y: b.y },
                { x: b.x, y: b.y + b.height },
                { x: b.x + b.width, y: b.y + b.height },
              ];
              const isRotatableImage =
                singleSelected.type === 'image' && !singleSelected.locked;
              const rot = isRotatableImage ? singleSelected.rotation ?? 0 : 0;
              const cx = b.x + b.width / 2;
              const cy = b.y + b.height / 2;
              const rotHandleY = b.y - ROTATE_HANDLE_OFFSET_PX * inv;

              return (
                <g
                  className="wb-selection-group"
                  transform={rot ? `rotate(${rot} ${cx} ${cy})` : undefined}
                >
                  <rect
                    x={b.x}
                    y={b.y}
                    width={b.width}
                    height={b.height}
                    rx={6 * inv}
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth={1.6 * inv}
                    strokeDasharray={`${5 * inv} ${4 * inv}`}
                  />
                  {isRotatableImage && (
                    <>
                      <line
                        x1={cx}
                        y1={b.y}
                        x2={cx}
                        y2={rotHandleY + 6.5 * inv}
                        stroke="var(--accent-primary)"
                        strokeWidth={1.5 * inv}
                      />
                      <circle
                        cx={cx}
                        cy={rotHandleY}
                        r={7 * inv}
                        fill="#FBF8F1"
                        stroke="var(--accent-primary)"
                        strokeWidth={2 * inv}
                      />
                      <circle
                        cx={cx}
                        cy={rotHandleY}
                        r={2.2 * inv}
                        fill="var(--accent-primary)"
                      />
                    </>
                  )}
                  {corners.map((c, idx) => (
                    <circle
                      key={idx}
                      cx={c.x}
                      cy={c.y}
                      r={5.5 * inv}
                      fill="#FBF8F1"
                      stroke="var(--accent-primary)"
                      strokeWidth={2 * inv}
                    />
                  ))}
                </g>
              );
            })()}

            {/* Multi-Selection Group Bounding Box */}
            {selectedElements.length > 1 && tool === 'select' && (() => {
              const inv = 1 / zoom;
              return (
                <g className="wb-selection-group">
                  {selectedElements.map((el) => {
                    const b = getElementBounds(el);
                    return (
                      <rect
                        key={el.id}
                        x={b.x}
                        y={b.y}
                        width={b.width}
                        height={b.height}
                        rx={5 * inv}
                        fill="var(--accent-primary)"
                        fillOpacity={0.06}
                        stroke="var(--accent-primary)"
                        strokeWidth={1.1 * inv}
                        strokeOpacity={0.45}
                      />
                    );
                  })}
                  {multiGroupBounds && (
                    <rect
                      x={multiGroupBounds.x - 5 * inv}
                      y={multiGroupBounds.y - 5 * inv}
                      width={multiGroupBounds.width + 10 * inv}
                      height={multiGroupBounds.height + 10 * inv}
                      rx={8 * inv}
                      fill="var(--accent-primary)"
                      fillOpacity={0.05}
                      stroke="var(--accent-primary)"
                      strokeWidth={1.7 * inv}
                      strokeDasharray={`${6 * inv} ${4 * inv}`}
                    />
                  )}
                </g>
              );
            })()}

            {/* Marquee Selection Rectangle */}
            {marqueeBox && (
              <rect
                x={marqueeBox.x}
                y={marqueeBox.y}
                width={marqueeBox.width}
                height={marqueeBox.height}
                rx={4 / zoom}
                fill="var(--accent-primary)"
                fillOpacity={0.15}
                stroke="var(--accent-primary)"
                strokeWidth={1.4 / zoom}
                strokeDasharray={`${5 / zoom} ${4 / zoom}`}
              />
            )}

            {/* Dual-Contrast Vector Eraser Ring */}
            {tool === 'eraser' && eraserCursor && (
              <g pointerEvents="none">
                <circle
                  cx={eraserCursor.x}
                  cy={eraserCursor.y}
                  r={eraserRadius}
                  fill="rgba(200, 109, 87, 0.1)"
                  stroke="#1C1815"
                  strokeOpacity={0.85}
                  strokeWidth={3 / zoom}
                />
                <circle
                  cx={eraserCursor.x}
                  cy={eraserCursor.y}
                  r={eraserRadius}
                  fill="none"
                  stroke="#FBF8F1"
                  strokeOpacity={0.95}
                  strokeWidth={1.4 / zoom}
                />
                <circle
                  cx={eraserCursor.x}
                  cy={eraserCursor.y}
                  r={2.2 / zoom}
                  fill="#1C1815"
                />
                <circle
                  cx={eraserCursor.x}
                  cy={eraserCursor.y}
                  r={1.1 / zoom}
                  fill="#FBF8F1"
                />
              </g>
            )}
          </svg>
        </div>
      </div>

      {/* Floating Action Bar for Selected User Image */}
      {singleSelected &&
        singleSelected.type === 'image' &&
        !singleSelected.locked &&
        tool === 'select' && (() => {
          const rot = singleSelected.rotation ?? 0;
          const displayAngle =
            rotatingAngle !== null ? rotatingAngle : Math.round(normalizeAngleDeg(rot));
          const cx = singleSelected.x + singleSelected.width / 2;
          const cy = singleSelected.y + singleSelected.height / 2;
          const rotatedCorners = [
            rotatePointAround(singleSelected.x, singleSelected.y, cx, cy, rot),
            rotatePointAround(
              singleSelected.x + singleSelected.width,
              singleSelected.y,
              cx,
              cy,
              rot
            ),
            rotatePointAround(
              singleSelected.x,
              singleSelected.y + singleSelected.height,
              cx,
              cy,
              rot
            ),
            rotatePointAround(
              singleSelected.x + singleSelected.width,
              singleSelected.y + singleSelected.height,
              cx,
              cy,
              rot
            ),
          ];
          const minWorldY = Math.min(...rotatedCorners.map((p) => p.y));
          const maxWorldY = Math.max(...rotatedCorners.map((p) => p.y));

          const stageW = stageRef.current?.clientWidth ?? 0;
          const stageH = stageRef.current?.clientHeight ?? 0;
          const rawLeft = panX + cx * zoom;
          const screenTop = panY + minWorldY * zoom;
          const screenBottom = panY + maxWorldY * zoom;

          const clampedLeft =
            stageW > 220
              ? Math.min(stageW - 110, Math.max(110, rawLeft))
              : rawLeft;
          const isMobileViewport =
            typeof window !== 'undefined' && window.innerWidth < 768;
          const topSafeMin = isMobileViewport ? 12 : 76;
          const preferredTop =
            screenTop >= topSafeMin + 64 ? screenTop - 74 : screenBottom + 18;
          const clampedTop =
            stageH > 160
              ? Math.min(stageH - 64, Math.max(topSafeMin, preferredTop))
              : preferredTop;

          return (
            <div
              className="wb-image-action-bar"
              style={{ left: clampedLeft, top: clampedTop }}
              role="toolbar"
              aria-label="Acciones de imagen"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="wb-image-action-btn"
                title="Rotar 90° en sentido horario"
                aria-label="Rotar imagen 90 grados"
                onClick={() => rotateSelectedImageBy(90)}
              >
                <RotateCw size={15} strokeWidth={1.85} />
                <span>Rotar 90°</span>
              </button>

              {(displayAngle !== 0 || rotatingAngle !== null) && (
                <button
                  type="button"
                  className="wb-image-angle-badge mono-num"
                  title="Restablecer rotación a 0°"
                  aria-label={`Ángulo ${displayAngle} grados. Tocá para restablecer a 0 grados`}
                  onClick={resetSelectedImageRotation}
                >
                  {displayAngle}°
                </button>
              )}

              <button
                type="button"
                className="wb-image-action-btn is-danger"
                title="Eliminar imagen"
                aria-label="Eliminar imagen"
                onClick={deleteSelectedElements}
              >
                <Trash2 size={15} strokeWidth={1.85} />
              </button>
            </div>
          );
        })()}

      {/* Floating Bottom-Right Zoom Controls */}
      <div className="wb-zoom-bar" aria-label="Controles de zoom">
        <button
          type="button"
          className="wb-zoom-btn"
          aria-label="Alejar"
          onClick={() => applyZoomAtPoint(zoom / 1.18)}
        >
          <Minus size={15} strokeWidth={1.75} />
        </button>
        <button
          type="button"
          className="wb-zoom-readout mono-num"
          title="Restablecer zoom al 100%"
          onClick={() => applyZoomAtPoint(1)}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          className="wb-zoom-btn"
          aria-label="Acercar"
          onClick={() => applyZoomAtPoint(zoom * 1.18)}
        >
          <Plus size={15} strokeWidth={1.75} />
        </button>
      </div>
      </div>

      {showClearConfirm && (
        <ConfirmModal
          title={
            hasLockedPdfPages
              ? '¿Limpiar tus anotaciones?'
              : '¿Limpiar toda la pizarra?'
          }
          description={
            hasLockedPdfPages
              ? 'Se quitarán tus trazos, formas, post-its e imágenes agregadas manteniendo las páginas del PDF intactas (podés deshacerlo con Ctrl + Z).'
              : 'Se quitarán los trazos, formas, post-its e imágenes actuales (podés deshacerlo con Ctrl + Z).'
          }
          confirmLabel="Sí, limpiar"
          onConfirm={handleConfirmClearBoard}
          onCancel={() => setShowClearConfirm(false)}
        />
      )}

      {showExportModal && (
        <ExportPdfModal
          title={title}
          elements={elements}
          currentBoardTheme={boardTheme}
          layoutMode={layoutMode}
          pageCount={pageCount}
          onClose={() => setShowExportModal(false)}
        />
      )}
    </div>
  );
}
