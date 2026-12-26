import { useCallback, useEffect, useState } from 'react';
import {
  extractNotebookAssetIds,
  extractNotebookDriveFileIds,
  notesService,
} from '../services/notesService';
import type {
  BoardLayoutMode,
  BoardTheme,
  CreateNotebookInput,
  Notebook,
  NotebookColor,
} from '../types/notes';
import {
  isGoogleDriveConnected,
  uploadLocalAssetToDriveById,
} from '../utils/googleDriveSync';

interface UseNotebooksOptions {
  userId: string | null;
  enabled: boolean;
}

export function useNotebooks({ userId, enabled }: UseNotebooksOptions) {
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setNotebooks([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const list = await notesService.getNotebooks(userId);
      setNotebooks(list);
    } catch (err) {
      console.error('[useNotebooks] Error cargando cuadernos:', err);
    } finally {
      setIsLoading(false);
    }
  }, [enabled, userId]);

  useEffect(() => {
    let cancelled = false;

    if (!enabled) {
      setNotebooks([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    notesService
      .getNotebooks(userId)
      .then((list) => {
        if (!cancelled) setNotebooks(list);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('[useNotebooks] Error cargando cuadernos:', err);
        setNotebooks([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, userId]);

  const attachDriveFileId = useCallback(
    async (assetId: string, driveFileId: string) => {
      const updated = await notesService.attachDriveFileIdToAsset(
        assetId,
        driveFileId,
        userId,
        notebooks
      );
      if (updated.length > 0) {
        const byId = new Map(updated.map((nb) => [nb.id, nb]));
        setNotebooks((prev) =>
          prev
            .map((nb) => byId.get(nb.id) ?? nb)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        );
      }
    },
    [notebooks, userId]
  );

  const createNotebook = useCallback(
    async (input: CreateNotebookInput) => {
      const created = await notesService.createNotebook(input, userId);
      setNotebooks((prev) => [created, ...prev]);

      // Background upload to Google Drive when connected (never blocks local creation)
      const pdfAssetId = created.pdfAsset?.assetId;
      if (pdfAssetId && !created.pdfAsset?.driveFileId && isGoogleDriveConnected()) {
        void uploadLocalAssetToDriveById(pdfAssetId)
          .then(async (driveFileId) => {
            if (!driveFileId) return;
            const updated = await notesService.attachDriveFileIdToAsset(
              pdfAssetId,
              driveFileId,
              userId,
              [created]
            );
            if (updated.length > 0) {
              const byId = new Map(updated.map((nb) => [nb.id, nb]));
              setNotebooks((prev) => prev.map((nb) => byId.get(nb.id) ?? nb));
            }
          })
          .catch((err) => {
            console.warn('[GoogleDrive] Error subiendo PDF en segundo plano:', err);
          });
      }

      return created;
    },
    [userId]
  );

  const renameNotebook = useCallback(
    async (id: string, title: string) => {
      const updated = await notesService.updateNotebookMeta(id, { title }, userId);
      setNotebooks((prev) =>
        prev
          .map((nb) => (nb.id === id ? updated : nb))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      );
      return updated;
    },
    [userId]
  );

  const changeNotebookColor = useCallback(
    async (id: string, color: NotebookColor) => {
      const updated = await notesService.setNotebookColor(id, color, userId);
      setNotebooks((prev) =>
        prev
          .map((nb) => (nb.id === id ? updated : nb))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      );
      return updated;
    },
    [userId]
  );

  const saveBoard = useCallback(
    async (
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
    ) => {
      const updated = await notesService.saveNotebookBoard(id, payload, userId);
      setNotebooks((prev) =>
        prev
          .map((nb) => (nb.id === id ? updated : nb))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      );
      return updated;
    },
    [userId]
  );

  const deleteNotebook = useCallback(
    async (id: string) => {
      const target = notebooks.find((nb) => nb.id === id);
      const knownAssetIds = target
        ? extractNotebookAssetIds(target.elements, target.pdfAsset)
        : undefined;
      const knownDriveFileIds = target
        ? extractNotebookDriveFileIds(target.elements, target.pdfAsset)
        : undefined;
      await notesService.deleteNotebook(
        id,
        userId,
        knownAssetIds,
        knownDriveFileIds
      );
      setNotebooks((prev) => prev.filter((nb) => nb.id !== id));
    },
    [notebooks, userId]
  );

  return {
    notebooks,
    isLoading,
    refresh,
    createNotebook,
    renameNotebook,
    changeNotebookColor,
    saveBoard,
    attachDriveFileId,
    deleteNotebook,
  };
}
