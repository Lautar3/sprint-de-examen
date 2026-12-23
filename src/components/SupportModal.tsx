import { useEffect, useRef, useState } from 'react';
import { Check, Coffee, Copy, ExternalLink, Globe, Heart, Landmark, X } from 'lucide-react';
import { CactusMascot } from './CactusMascot';
import { ModalPortal } from './ModalPortal';

const MP_ALIAS = 'lautarolea';
const MP_HOLDER = 'Lautaro Olea Juárez';
const CAFECITO_URL = 'https://cafecito.app/lautar3';
const KOFI_URL = '';

interface SupportModalProps {
  onClose: () => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function SupportModal({ onClose }: SupportModalProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyAlias = async () => {
    const ok = await copyTextToClipboard(MP_ALIAS);
    if (ok) {
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2200);
    }
  };

  const hasCafecito = CAFECITO_URL.trim().length > 0;
  const hasKofi = KOFI_URL.trim().length > 0;

  return (
    <ModalPortal
      ariaLabelledBy="support-modal-title"
      onClose={onClose}
      maxWidth={460}
    >
      <div className="modal-header">
        <div className="support-modal-head-left">
          <span className="support-modal-mascot" aria-hidden="true">
            <CactusMascot size={42} animated />
          </span>
          <div>
            <h2 id="support-modal-title" className="modal-title">
              Apoyar a Brotea
            </h2>
            <p className="modal-subtitle">
              Brotea es gratis y sin publicidad. Si te ayuda a estudiar, podés dar una mano para mantenerla creciendo.
            </p>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon-sm"
          onClick={onClose}
          aria-label="Cerrar ventana de apoyo"
        >
          <X size={18} strokeWidth={1.75} />
        </button>
      </div>

      <div className="modal-body form-stack">
        {/* Transferencia / Mercado Pago (Argentina) */}
        <div className="support-option-card">
          <div className="support-option-head">
            <span className="support-option-icon is-sage" aria-hidden="true">
              <Landmark size={17} strokeWidth={1.85} />
            </span>
            <div className="support-option-meta">
              <span className="support-option-title">
                Transferencia / Mercado Pago
              </span>
              <span className="support-option-sub">Titular: {MP_HOLDER}</span>
            </div>
          </div>

          <div className="support-alias-row">
            <div className="support-alias-box">
              <span className="support-alias-label">Alias</span>
              <span className="support-alias-value mono-num">{MP_ALIAS}</span>
            </div>

            <button
              type="button"
              className={`btn btn-sm ${copied ? 'btn-primary' : 'btn-soft'}`}
              onClick={() => void handleCopyAlias()}
              aria-label={`Copiar alias ${MP_ALIAS}`}
            >
              {copied ? (
                <>
                  <Check size={14} strokeWidth={2.2} />
                  <span>¡Copiado!</span>
                </>
              ) : (
                <>
                  <Copy size={14} strokeWidth={1.9} />
                  <span>Copiar alias</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Cafecito */}
        {hasCafecito && (
          <a
            href={CAFECITO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="support-link-card"
          >
            <div className="support-option-head">
              <span className="support-option-icon is-honey" aria-hidden="true">
                <Coffee size={17} strokeWidth={1.85} />
              </span>
              <div className="support-option-meta">
                <span className="support-option-title">Invitar un Cafecito</span>
                <span className="support-option-sub">
                  Aporte rápido desde Argentina en cafecito.app
                </span>
              </div>
            </div>
            <ExternalLink
              size={15}
              strokeWidth={1.85}
              className="support-link-arrow"
              aria-hidden="true"
            />
          </a>
        )}

        {/* Internacional / Ko-fi (solo se renderiza si KOFI_URL está configurado) */}
        {hasKofi && (
          <a
            href={KOFI_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="support-link-card"
          >
            <div className="support-option-head">
              <span className="support-option-icon is-sage" aria-hidden="true">
                <Globe size={17} strokeWidth={1.85} />
              </span>
              <div className="support-option-meta">
                <span className="support-option-title">Aporte internacional (Ko-fi)</span>
                <span className="support-option-sub">
                  Desde fuera de Argentina con tarjeta o PayPal
                </span>
              </div>
            </div>
            <ExternalLink
              size={15}
              strokeWidth={1.85}
              className="support-link-arrow"
              aria-hidden="true"
            />
          </a>
        )}

        <p className="support-thanks-note">
          <Heart size={13} strokeWidth={2} aria-hidden="true" />
          <span>¡Muchas gracias por estudiar con Brotea y compartirla!</span>
        </p>
      </div>

      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Cerrar
        </button>
      </div>
    </ModalPortal>
  );
}
