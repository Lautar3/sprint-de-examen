import { useEffect, useState } from 'react';
import {
  Download,
  HardDrive,
  Heart,
  LogIn,
  LogOut,
  Moon,
  Play,
  Share,
  Smartphone,
  Sun,
  UserRound,
  Volume2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { PWAInstallState } from '../hooks/usePWAInstall';
import type { GlassLevel, ThemeMode } from '../types/exam';
import {
  formatStorageBytes,
  getStorageUsage,
  type StorageUsageEstimate,
} from '../utils/localAssets';
import { playStudyCompleteSound, unlockAudio } from '../utils/pomodoroSound';
import { CactusMascot } from './CactusMascot';
import { ModalPortal } from './ModalPortal';
import { SupportModal } from './SupportModal';

interface SettingsModalProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  glassLevel: GlassLevel;
  onChangeGlassLevel: (level: GlassLevel) => void;
  showPattern: boolean;
  onTogglePattern: () => void;
  pomodoroSoundEnabled: boolean;
  onTogglePomodoroSound: () => void;
  showTutorialOnStart: boolean;
  onToggleShowTutorialOnStart: (nextShow: boolean) => void;
  onStartTutorialNow: () => void;
  pwaInstall: PWAInstallState;
  onClose: () => void;
}

export function SettingsModal({
  theme,
  onToggleTheme,
  glassLevel,
  onChangeGlassLevel,
  showPattern,
  onTogglePattern,
  pomodoroSoundEnabled,
  onTogglePomodoroSound,
  showTutorialOnStart,
  onToggleShowTutorialOnStart,
  onStartTutorialNow,
  pwaInstall,
  onClose,
}: SettingsModalProps) {
  const { user, isGuest, signOut, isSupabaseConfigured } = useAuth();
  const [showInstallHint, setShowInstallHint] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [storageUsage, setStorageUsage] = useState<StorageUsageEstimate | null>(
    null
  );
  const isDark = theme === 'dark';

  useEffect(() => {
    let cancelled = false;
    void getStorageUsage(user?.id ?? null).then((estimate) => {
      if (!cancelled) {
        setStorageUsage(estimate);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const meta = user?.user_metadata as Record<string, unknown> | undefined;
  const displayName = user
    ? (typeof meta?.full_name === 'string' && meta.full_name.trim()) ||
      (typeof meta?.name === 'string' && meta.name.trim()) ||
      (typeof meta?.user_name === 'string' && meta.user_name.trim()) ||
      user.email?.split('@')[0] ||
      'Estudiante'
    : 'Modo local';
  const avatarUrl =
    user &&
    ((typeof meta?.avatar_url === 'string' && meta.avatar_url.trim()) ||
      (typeof meta?.picture === 'string' && meta.picture.trim()) ||
      null);
  const initial = displayName.charAt(0).toUpperCase() || 'E';

  const handleSetTheme = (target: ThemeMode) => {
    if (theme !== target) {
      onToggleTheme();
    }
  };

  return (
    <ModalPortal
      ariaLabelledBy="settings-modal-title"
      onClose={onClose}
      maxWidth={480}
    >
      <div className="modal-header">
        <div>
          <h2 id="settings-modal-title" className="modal-title">
            Ajustes
          </h2>
          <p className="modal-subtitle">
            Personalizá tu experiencia en Brotea y volvé a ver el recorrido cuando quieras.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon-sm"
          onClick={onClose}
          aria-label="Cerrar ajustes"
        >
          <X size={18} strokeWidth={1.75} />
        </button>
      </div>

      <div className="modal-body form-stack">
        {/* 1. Tutorial de bienvenida */}
        <section className="settings-section" aria-labelledby="settings-tour-heading">
          <div className="settings-section-head">
            <h3 id="settings-tour-heading" className="settings-section-title">
              Tutorial de bienvenida
            </h3>
          </div>

          <div className="settings-tour-banner">
            <CactusMascot size={54} />
            <div className="settings-tour-copy">
              <span className="settings-item-title">Recorrido interactivo</span>
              <span className="settings-item-desc">
                Repasá en 1 minuto cómo usar Horario, bloques de foco, calendario y notas.
              </span>
            </div>
          </div>

          <div className="pdf-toggle-row">
            <div>
              <div className="form-label">Mostrar tutorial al iniciar la app</div>
              <div className="form-helper">
                Si está activo, el cactus te recibe al abrir Brotea.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showTutorialOnStart}
              aria-label="Mostrar tutorial al iniciar la app"
              className={`cozy-switch ${showTutorialOnStart ? 'is-on' : ''}`}
              onClick={() => onToggleShowTutorialOnStart(!showTutorialOnStart)}
            >
              <span className="cozy-switch-thumb" />
            </button>
          </div>

          <button
            type="button"
            className="btn btn-soft"
            style={{ width: '100%' }}
            onClick={() => {
              onClose();
              onStartTutorialNow();
            }}
          >
            <Play size={15} strokeWidth={1.9} />
            <span>Iniciar tutorial ahora</span>
          </button>
        </section>

        {/* 2. Apariencia */}
        <section
          className="settings-section"
          aria-labelledby="settings-appearance-heading"
        >
          <div className="settings-section-head">
            <h3 id="settings-appearance-heading" className="settings-section-title">
              Apariencia
            </h3>
          </div>

          <div className="settings-theme-grid" role="group" aria-label="Elegir tema">
            <button
              type="button"
              className={`settings-theme-card ${!isDark ? 'is-selected' : ''}`}
              onClick={() => handleSetTheme('light')}
              aria-pressed={!isDark}
            >
              <Sun size={17} strokeWidth={1.85} />
              <span>Tema Claro</span>
            </button>

            <button
              type="button"
              className={`settings-theme-card ${isDark ? 'is-selected' : ''}`}
              onClick={() => handleSetTheme('dark')}
              aria-pressed={isDark}
            >
              <Moon size={17} strokeWidth={1.85} />
              <span>Tema Oscuro</span>
            </button>
          </div>

          <div className="settings-glass-row">
            <div>
              <div className="form-label">Transparencia</div>
              <div className="form-helper">
                Elegí entre superficies sólidas o efecto cristal translúcido.
              </div>
            </div>
            <div
              className="segmented-control settings-glass-control"
              role="radiogroup"
              aria-label="Nivel de transparencia"
            >
              {(
                [
                  { id: 'solid', label: 'Sólido' },
                  { id: 'subtle', label: 'Sutil' },
                  { id: 'glass', label: 'Cristal' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={glassLevel === option.id}
                  className={`segmented-btn settings-glass-btn ${
                    glassLevel === option.id ? 'is-active' : ''
                  }`}
                  onClick={() => onChangeGlassLevel(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pdf-toggle-row">
            <div>
              <div className="form-label">Trama botánica de fondo</div>
              <div className="form-helper">
                Mostrar u ocultar las ilustraciones suaves del fondo.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showPattern}
              aria-label="Trama botánica de fondo"
              className={`cozy-switch ${showPattern ? 'is-on' : ''}`}
              onClick={onTogglePattern}
            >
              <span className="cozy-switch-thumb" />
            </button>
          </div>

          <div className="pdf-toggle-row">
            <div>
              <div className="form-label">Sonido del Pomodoro</div>
              <div className="form-helper">
                Campanita suave al finalizar cada bloque de estudio y descanso.
              </div>
            </div>
            <div className="settings-sound-actions">
              <button
                type="button"
                className="settings-sound-test-btn"
                onClick={() => {
                  unlockAudio();
                  playStudyCompleteSound();
                }}
                aria-label="Probar sonido del Pomodoro"
              >
                <Volume2 size={13} strokeWidth={2} />
                <span>Probar</span>
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={pomodoroSoundEnabled}
                aria-label="Sonido del Pomodoro"
                className={`cozy-switch ${pomodoroSoundEnabled ? 'is-on' : ''}`}
                onClick={() => {
                  if (!pomodoroSoundEnabled) {
                    unlockAudio();
                  }
                  onTogglePomodoroSound();
                }}
              >
                <span className="cozy-switch-thumb" />
              </button>
            </div>
          </div>
        </section>

        {/* 3. Instalar aplicación (si todavía no está instalada como PWA) */}
        {!pwaInstall.isInstalled && (
          <section
            className="settings-section"
            aria-labelledby="settings-install-heading"
          >
            <div className="settings-section-head">
              <h3 id="settings-install-heading" className="settings-section-title">
                Aplicación
              </h3>
            </div>

            <div className="settings-account-card">
              <div className="settings-account-left">
                <span
                  className="sidebar-profile-avatar-fallback"
                  aria-hidden="true"
                >
                  <Smartphone size={16} strokeWidth={1.85} />
                </span>
                <div className="settings-account-info">
                  <span className="settings-item-title">Instalar aplicación</span>
                  <span className="settings-item-desc">
                    Usá Brotea desde tu pantalla de inicio incluso sin conexión.
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={async () => {
                  if (pwaInstall.canPromptNatively) {
                    const outcome = await pwaInstall.promptInstall();
                    if (outcome === 'unavailable') {
                      setShowInstallHint(true);
                    }
                  } else {
                    setShowInstallHint((prev) => !prev);
                  }
                }}
              >
                <Download size={14} strokeWidth={2} />
                <span>Instalar</span>
              </button>
            </div>

            {showInstallHint && (
              <div className="settings-install-hint" role="status">
                <Share size={14} strokeWidth={2} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  {pwaInstall.isIOS
                    ? "En Safari, tocá el botón Compartir y elegí 'Agregar a inicio'."
                    : "Desde el menú de tu navegador (⋮), elegí 'Instalar aplicación' o 'Agregar a pantalla principal'."}
                </span>
              </div>
            )}
          </section>
        )}

        {/* 4. Almacenamiento local */}
        <section
          className="settings-section"
          aria-labelledby="settings-storage-heading"
        >
          <div className="settings-section-head">
            <h3 id="settings-storage-heading" className="settings-section-title">
              Almacenamiento local
            </h3>
            {storageUsage?.persisted && (
              <span className="settings-storage-badge">Persistente</span>
            )}
          </div>

          <div className="settings-storage-card">
            <div className="settings-storage-top">
              <div className="settings-account-left">
                <span
                  className="sidebar-profile-avatar-fallback"
                  aria-hidden="true"
                >
                  <HardDrive size={15} strokeWidth={1.85} />
                </span>
                <div className="settings-account-info">
                  <span className="settings-item-title">
                    {storageUsage
                      ? `${formatStorageBytes(storageUsage.usageBytes)} en uso en este dispositivo`
                      : 'Calculando espacio...'}
                  </span>
                  <span className="settings-item-desc">
                    {storageUsage
                      ? storageUsage.assetCount > 0
                        ? `${storageUsage.assetCount} ${
                            storageUsage.assetCount === 1
                              ? 'archivo local'
                              : 'archivos locales'
                          } (${formatStorageBytes(storageUsage.assetsBytes)})${
                            storageUsage.quotaBytes
                              ? ` · de ${formatStorageBytes(storageUsage.quotaBytes)} disponibles`
                              : ''
                          }`
                        : storageUsage.quotaBytes
                        ? `Sin PDFs ni imágenes locales · ${formatStorageBytes(
                            storageUsage.quotaBytes
                          )} disponibles`
                        : 'Los PDFs e imágenes de tus cuadernos se guardan en IndexedDB local.'
                      : 'PDFs e imágenes de cuadernos guardados localmente.'}
                  </span>
                </div>
              </div>
            </div>

            {storageUsage &&
              storageUsage.quotaBytes &&
              storageUsage.quotaBytes > 0 && (
                <div
                  className="progress-track"
                  role="progressbar"
                  aria-label="Uso de almacenamiento local"
                  aria-valuenow={Math.min(
                    100,
                    Math.round(
                      (storageUsage.usageBytes / storageUsage.quotaBytes) * 100
                    )
                  )}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="progress-fill"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(
                          storageUsage.usageBytes > 0 ? 2 : 0,
                          (storageUsage.usageBytes / storageUsage.quotaBytes) * 100
                        )
                      )}%`,
                    }}
                  />
                </div>
              )}
          </div>
        </section>

        {/* 5. Cuenta conectada */}
        <section className="settings-section" aria-labelledby="settings-account-heading">
          <div className="settings-section-head">
            <h3 id="settings-account-heading" className="settings-section-title">
              Cuenta
            </h3>
          </div>

          <div className="settings-account-card">
            <div className="settings-account-left">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="sidebar-profile-avatar"
                  referrerPolicy="no-referrer"
                />
              ) : user ? (
                <span className="sidebar-profile-avatar-fallback" aria-hidden="true">
                  {initial}
                </span>
              ) : (
                <span
                  className="sidebar-profile-avatar-fallback is-guest"
                  aria-hidden="true"
                >
                  <UserRound size={16} strokeWidth={1.85} />
                </span>
              )}

              <div className="settings-account-info">
                <span className="settings-item-title">{displayName}</span>
                <span className="settings-item-desc">
                  {user
                    ? user.email ?? 'Sincronizado en la nube'
                    : 'Solo en este dispositivo (sin cuenta)'}
                </span>
              </div>
            </div>

            {user ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  onClose();
                  void signOut();
                }}
              >
                <LogOut size={14} strokeWidth={1.85} />
                <span>Salir</span>
              </button>
            ) : (
              isGuest &&
              isSupabaseConfigured && (
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => {
                    onClose();
                    void signOut();
                  }}
                >
                  <LogIn size={14} strokeWidth={1.85} />
                  <span>Iniciar sesión</span>
                </button>
              )
            )}
          </div>
        </section>

        {/* 5. Apoyar el proyecto */}
        <section className="settings-section" aria-labelledby="settings-support-heading">
          <div className="settings-section-head">
            <h3 id="settings-support-heading" className="settings-section-title">
              Proyecto
            </h3>
          </div>

          <div className="settings-account-card">
            <div className="settings-account-left">
              <span className="support-option-icon is-honey" aria-hidden="true">
                <Heart size={15} strokeWidth={2} />
              </span>
              <div className="settings-account-info">
                <span className="settings-item-title">Apoyar a Brotea</span>
                <span className="settings-item-desc">
                  Gratis y sin publicidad · Cafecito o Mercado Pago
                </span>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => setShowSupportModal(true)}
            >
              <span>Ver opciones</span>
            </button>
          </div>
        </section>
      </div>

      <div className="modal-footer">
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Listo
        </button>
      </div>

      {showSupportModal && (
        <SupportModal onClose={() => setShowSupportModal(false)} />
      )}
    </ModalPortal>
  );
}
