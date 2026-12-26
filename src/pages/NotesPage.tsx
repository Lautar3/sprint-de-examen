import { useState, type KeyboardEvent, type MouseEvent } from 'react';
import {
  Clock,
  FileText,
  Layers,
  MoreVertical,
  NotebookPen,
  Palette,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { ContextMenu, type ContextMenuItem } from '../components/ContextMenu';
import { NotebookModal } from '../components/NotebookModal';
import { resolveBroteaColor } from '../constants/palette';
import type { CreateNotebookInput, Notebook, NotebookColor } from '../types/notes';

interface NotesPageProps {
  notebooks: Notebook[];
  isLoading: boolean;
  userId?: string | null;
  onOpenNotebook: (notebookId: string) => void;
  onCreateNotebook: (input: CreateNotebookInput) => Promise<Notebook>;
  onRenameNotebook: (id: string, title: string) => Promise<void>;
  onChangeNotebookColor: (id: string, color: NotebookColor) => Promise<void>;
  onDeleteNotebook: (id: string) => Promise<void>;
}

type MenuState =
  | { open: false }
  | { open: true; kind: 'empty'; x: number; y: number }
  | { open: true; kind: 'notebook'; notebook: Notebook; x: number; y: number };

type ModalState =
  | { open: false }
  | { open: true; mode: 'create' }
  | { open: true; mode: 'rename'; notebook: Notebook }
  | { open: true; mode: 'color'; notebook: Notebook };

function formatUpdatedDate(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return 'Reciente';
  return new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function NotesPage({
  notebooks,
  isLoading,
  userId,
  onOpenNotebook,
  onCreateNotebook,
  onRenameNotebook,
  onChangeNotebookColor,
  onDeleteNotebook,
}: NotesPageProps) {
  const [menu, setMenu] = useState<MenuState>({ open: false });
  const [modal, setModal] = useState<ModalState>({ open: false });
  const [notebookToDelete, setNotebookToDelete] = useState<Notebook | null>(null);

  const handleEmptyContextMenu = (e: MouseEvent<HTMLElement>) => {
    e.preventDefault();
    setMenu({ open: true, kind: 'empty', x: e.clientX, y: e.clientY });
  };

  const handleCardContextMenu = (
    e: MouseEvent<HTMLElement>,
    notebook: Notebook
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({
      open: true,
      kind: 'notebook',
      notebook,
      x: e.clientX,
      y: e.clientY,
    });
  };

  const handleCardMenuBtn = (
    e: MouseEvent<HTMLButtonElement>,
    notebook: Notebook
  ) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setMenu({
      open: true,
      kind: 'notebook',
      notebook,
      x: rect.right - 180,
      y: rect.bottom + 6,
    });
  };

  const handleCardKeyDown = (
    e: KeyboardEvent<HTMLElement>,
    notebookId: string
  ) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpenNotebook(notebookId);
    }
  };

  const buildMenuItems = (): ContextMenuItem[] => {
    if (!menu.open) return [];

    if (menu.kind === 'empty') {
      return [
        {
          id: 'new-notebook',
          label: 'Nuevo cuaderno',
          icon: <Plus size={15} strokeWidth={1.75} />,
          onSelect: () => setModal({ open: true, mode: 'create' }),
        },
      ];
    }

    const target = menu.notebook;
    return [
      {
        id: 'rename',
        label: 'Renombrar',
        icon: <Pencil size={15} strokeWidth={1.75} />,
        onSelect: () => setModal({ open: true, mode: 'rename', notebook: target }),
      },
      {
        id: 'color',
        label: 'Cambiar color',
        icon: <Palette size={15} strokeWidth={1.75} />,
        onSelect: () => setModal({ open: true, mode: 'color', notebook: target }),
      },
      {
        id: 'delete',
        label: 'Eliminar',
        icon: <Trash2 size={15} strokeWidth={1.75} />,
        variant: 'danger',
        dividerBefore: true,
        onSelect: () => setNotebookToDelete(target),
      },
    ];
  };

  const handleConfirmDelete = async () => {
    if (!notebookToDelete) return;
    const id = notebookToDelete.id;
    setNotebookToDelete(null);
    await onDeleteNotebook(id);
  };

  return (
    <section
      className="principal-surface"
      aria-labelledby="notes-page-title"
      onContextMenu={handleEmptyContextMenu}
    >
      <div className="page-header page-header-mobile-action">
        <div className="page-header-text mobile-hidden">
          <h1 id="notes-page-title" className="page-title">
            Notas personales
          </h1>
          <p className="page-subtitle">
            {notebooks.length === 0
              ? 'Creá tu primer cuaderno con pizarra libre para esquemas, fórmulas y post-its.'
              : `${notebooks.length} ${
                  notebooks.length === 1
                    ? 'cuaderno disponible'
                    : 'cuadernos disponibles'
                }. Clic derecho en cualquier tarjeta para editar.`}
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          data-tour="new-notebook"
          onClick={() => setModal({ open: true, mode: 'create' })}
        >
          <Plus size={15} strokeWidth={1.75} />
          <span>Nuevo cuaderno</span>
        </button>
      </div>

      {isLoading ? (
        <div className="surface-card empty-state">
          <p className="page-subtitle">Cargando cuadernos...</p>
        </div>
      ) : notebooks.length === 0 ? (
        <div className="surface-card empty-state">
          <div className="empty-state-icon" aria-hidden="true">
            <NotebookPen size={26} strokeWidth={1.75} />
          </div>
          <h2 className="empty-state-title">Todavía no tenés cuadernos</h2>
          <p className="empty-state-desc">
            Armá un cuaderno por materia para dibujar diagramas, pegar capturas de
            clase y organizar ideas en post-its.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setModal({ open: true, mode: 'create' })}
          >
            <Plus size={15} strokeWidth={1.75} />
            <span>Crear mi primer cuaderno</span>
          </button>
        </div>
      ) : (
        <div className="notebooks-grid">
          {notebooks.map((nb) => {
            const pdfPageCount = nb.elements.filter(
              (el) => el.type === 'image' && el.locked
            ).length;
            const annotationCount = nb.elements.length - pdfPageCount;
            const colorToken = resolveBroteaColor(nb.color);
            return (
              <article
                key={nb.id}
                role="button"
                tabIndex={0}
                className="surface-card notebook-card"
                onClick={() => onOpenNotebook(nb.id)}
                onKeyDown={(e) => handleCardKeyDown(e, nb.id)}
                onContextMenu={(e) => handleCardContextMenu(e, nb)}
                aria-label={`Abrir cuaderno ${nb.title}`}
              >
                <div className="notebook-card-top">
                  <div className="notebook-title-row">
                    <span
                      className={`nb-color-dot nb-dot-${colorToken.id}`}
                      style={{ backgroundColor: colorToken.hex }}
                      aria-hidden="true"
                    />
                    <h2 className="notebook-card-title">{nb.title}</h2>
                  </div>

                  <button
                    type="button"
                    className="exam-card-menu-btn"
                    aria-label={`Opciones para ${nb.title}`}
                    title="Opciones"
                    onClick={(e) => handleCardMenuBtn(e, nb)}
                  >
                    <MoreVertical size={15} strokeWidth={1.75} />
                  </button>
                </div>

                <div className="notebook-card-meta">
                  <span className="notebook-meta-item">
                    {pdfPageCount > 0 ? (
                      <>
                        <span className="notebook-pdf-badge">
                          <FileText size={11.5} strokeWidth={2} />
                          <span>PDF · {pdfPageCount}p</span>
                        </span>
                        {annotationCount > 0 && (
                          <span>
                            <span className="mono-num">{annotationCount}</span>{' '}
                            {annotationCount === 1 ? 'nota' : 'notas'}
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <Layers size={13} strokeWidth={1.75} />
                        <span>
                          <span className="mono-num">{annotationCount}</span>{' '}
                          {annotationCount === 1 ? 'elemento' : 'elementos'}
                        </span>
                      </>
                    )}
                  </span>

                  <span className="notebook-meta-item">
                    <Clock size={12.5} strokeWidth={1.75} />
                    <span>{formatUpdatedDate(nb.updatedAt)}</span>
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {menu.open && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={buildMenuItems()}
          onClose={() => setMenu({ open: false })}
        />
      )}

      {modal.open && (
        <NotebookModal
          mode={modal.mode}
          userId={userId}
          initialNotebook={
            modal.mode === 'rename' || modal.mode === 'color'
              ? modal.notebook
              : undefined
          }
          onClose={() => setModal({ open: false })}
          onSubmit={async (payload) => {
            if (modal.mode === 'create') {
              const created = await onCreateNotebook(payload);
              onOpenNotebook(created.id);
            } else if (modal.mode === 'rename') {
              await onRenameNotebook(modal.notebook.id, payload.title);
            } else {
              await onChangeNotebookColor(modal.notebook.id, payload.color);
            }
          }}
        />
      )}

      {notebookToDelete && (
        <ConfirmModal
          title="¿Eliminar este cuaderno?"
          description={`Se borrará "${notebookToDelete.title}" con todos sus trazos, post-its e imágenes.`}
          confirmLabel="Sí, eliminar"
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setNotebookToDelete(null)}
        />
      )}
    </section>
  );
}
