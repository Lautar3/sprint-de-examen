import { useState } from 'react';
import { Download, Share, Sprout, X } from 'lucide-react';
import type { PWAInstallState } from '../hooks/usePWAInstall';

interface InstallBannerProps {
  pwaInstall: PWAInstallState;
}

export function InstallBanner({ pwaInstall }: InstallBannerProps) {
  const [showManualHint, setShowManualHint] = useState(false);

  if (!pwaInstall.shouldShowBanner) {
    return null;
  }

  const handleDownloadClick = async () => {
    if (pwaInstall.canPromptNatively) {
      const outcome = await pwaInstall.promptInstall();
      if (outcome === 'unavailable') {
        setShowManualHint(true);
      }
      return;
    }
    setShowManualHint((prev) => !prev);
  };

  return (
    <div className="install-banner" role="region" aria-label="Instalar aplicación">
      <div className="install-banner-row">
        <div className="install-banner-left">
          <span className="install-banner-icon" aria-hidden="true">
            <Sprout size={16} strokeWidth={2} />
          </span>
          <span className="install-banner-text">
            ¿Deseás instalar Brotea en tu dispositivo móvil?
          </span>
        </div>

        <div className="install-banner-actions">
          <button
            type="button"
            className="install-banner-cta"
            onClick={() => void handleDownloadClick()}
          >
            <Download size={13} strokeWidth={2.2} />
            <span>Descargar</span>
          </button>

          <button
            type="button"
            className="install-banner-close"
            onClick={pwaInstall.dismissBanner}
            aria-label="Cerrar aviso de instalación"
            title="Cerrar"
          >
            <X size={15} strokeWidth={2} />
          </button>
        </div>
      </div>

      {showManualHint && (
        <div className="install-banner-hint" role="status">
          <Share size={14} strokeWidth={2} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            {pwaInstall.isIOS
              ? "Tocá el botón Compartir de Safari y elegí 'Agregar a inicio'."
              : "Abrí el menú del navegador (⋮) y elegí 'Instalar app' o 'Agregar a pantalla principal'."}
          </span>
        </div>
      )}
    </div>
  );
}
