import { LogIn, LogOut, Moon, Play, Sun, UserRound, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { ThemeMode } from '../types/exam';
import { CactusMascot } from './CactusMascot';
import { ModalPortal } from './ModalPortal';

interface SettingsModalProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  showTutorialOnStart: boolean;
  onToggleShowTutorialOnStart: (nextShow: boolean) => void;
  onStartTutorialNow: () => void;
  onClose: () => void;
}

export function SettingsModal({
  theme,
  onToggleTheme,
  showTutorialOnStart,
  onToggleShowTutorialOnStart,
  onStartTutorialNow,
  onClose,
}: SettingsModalProps) {
  const { user, isGuest, signOut, isSupabaseConfigured } = useAuth();
  const isDark = theme === 'dark';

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
        </section>

        {/* 3. Cuenta conectada */}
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
      </div>

      <div className="modal-footer">
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Listo
        </button>
      </div>
    </ModalPortal>
  );
}
