import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

let activeModalLocks = 0;
let previousBodyOverflow = '';

interface ModalPortalProps {
  ariaLabelledBy: string;
  onClose?: () => void;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  maxWidth?: number;
  cardClassName?: string;
  cardStyle?: CSSProperties;
  children: ReactNode;
}

export function ModalPortal({
  ariaLabelledBy,
  onClose,
  closeOnBackdrop = true,
  closeOnEscape = true,
  maxWidth,
  cardClassName = '',
  cardStyle,
  children,
}: ModalPortalProps) {
  useEffect(() => {
    if (activeModalLocks === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeModalLocks += 1;

    return () => {
      activeModalLocks = Math.max(0, activeModalLocks - 1);
      if (activeModalLocks === 0) {
        document.body.style.overflow = previousBodyOverflow;
      }
    };
  }, []);

  useEffect(() => {
    if (!onClose || !closeOnEscape) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, closeOnEscape]);

  const mergedStyle: CSSProperties = {
    ...(maxWidth ? { maxWidth } : {}),
    ...cardStyle,
  };

  return createPortal(
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
      onClick={() => {
        if (closeOnBackdrop && onClose) onClose();
      }}
    >
      <div
        className={`modal-card ${cardClassName}`.trim()}
        style={Object.keys(mergedStyle).length > 0 ? mergedStyle : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
