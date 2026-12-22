import { X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

interface ConfirmModalProps {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  title,
  description,
  confirmLabel = 'Eliminar',
  cancelLabel = 'Cancelar',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <ModalPortal
      ariaLabelledBy="confirm-modal-title"
      onClose={onCancel}
      maxWidth={440}
    >
      <div className="modal-header">
        <div>
          <h2 id="confirm-modal-title" className="modal-title">
            {title}
          </h2>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon-sm"
          onClick={onCancel}
          aria-label="Cerrar"
        >
          <X size={18} strokeWidth={1.75} />
        </button>
      </div>

      <div className="modal-body">
        <p className="modal-subtitle">{description}</p>
      </div>

      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          {cancelLabel}
        </button>
        <button type="button" className="btn btn-danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </ModalPortal>
  );
}
