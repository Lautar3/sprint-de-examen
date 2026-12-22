import { useCallback, useEffect, useState } from 'react';
import { notesService } from '../services/notesService';
import type {
  BoardLayoutMode,
  BoardTheme,
  CreateNotebookInput,
  Notebook,
  NotebookColor,
} from '../types/notes';

export function useNotebooks() {
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await notesService.getNotebooks();
      setNotebooks(list);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createNotebook = useCallback(async (input: CreateNotebookInput) => {
    const created = await notesService.createNotebook(input);
    setNotebooks((prev) => [created, ...prev]);
    return created;
  }, []);

  const renameNotebook = useCallback(async (id: string, title: string) => {
    const updated = await notesService.updateNotebookMeta(id, { title });
    setNotebooks((prev) =>
      prev
        .map((nb) => (nb.id === id ? updated : nb))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    );
    return updated;
  }, []);

  const changeNotebookColor = useCallback(
    async (id: string, color: NotebookColor) => {
      const updated = await notesService.setNotebookColor(id, color);
      setNotebooks((prev) =>
        prev
          .map((nb) => (nb.id === id ? updated : nb))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      );
      return updated;
    },
    []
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
      const updated = await notesService.saveNotebookBoard(id, payload);
      setNotebooks((prev) =>
        prev
          .map((nb) => (nb.id === id ? updated : nb))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      );
      return updated;
    },
    []
  );

  const deleteNotebook = useCallback(async (id: string) => {
    await notesService.deleteNotebook(id);
    setNotebooks((prev) => prev.filter((nb) => nb.id !== id));
  }, []);

  return {
    notebooks,
    isLoading,
    refresh,
    createNotebook,
    renameNotebook,
    changeNotebookColor,
    saveBoard,
    deleteNotebook,
  };
}
