import { useEffect, useState, type ReactNode } from 'react';
import {
  BarChart3,
  CalendarDays,
  Check,
  Clock,
  Home,
  LogIn,
  LogOut,
  Menu,
  Moon,
  NotebookPen,
  RefreshCw,
  Settings,
  Sun,
  UserRound,
  WifiOff,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { useAuth } from '../context/AuthContext';
import type { NetworkSyncStatus } from '../hooks/useOnlineSync';
import type { PWAInstallState } from '../hooks/usePWAInstall';
import type { NavTab, ThemeMode } from '../types/exam';
import { CactusMascot } from './CactusMascot';
import { Footer } from './Footer';
import { InstallBanner } from './InstallBanner';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  showPattern: boolean;
  onOpenSettings: () => void;
  pwaInstall: PWAInstallState;
  syncStatus: NetworkSyncStatus;
  fullBleed?: boolean;
  hideMobileBottomNav?: boolean;
  children: ReactNode;
}

const SIDEBAR_STORAGE_KEY = 'sprint_examen_sidebar_collapsed';

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  tourId: string;
  icon: typeof Home;
}[] = [
  { id: 'dashboard', label: 'Principal', tourId: 'principal', icon: Home },
  { id: 'calendar', label: 'Calendario', tourId: 'calendario', icon: CalendarDays },
  { id: 'schedule', label: 'Horario', tourId: 'horario', icon: Clock },
  { id: 'stats', label: 'Estadísticas', tourId: 'estadisticas', icon: BarChart3 },
  { id: 'notes', label: 'Notas', tourId: 'notas', icon: NotebookPen },
];

function getUserDisplayInfo(user: User | null): {
  firstName: string;
  initial: string;
  avatarUrl: string | null;
} {
  if (!user) {
    return {
      firstName: 'Modo local',
      initial: 'L',
      avatarUrl: null,
    };
  }

  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const rawName =
    (typeof meta?.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta?.name === 'string' && meta.name.trim()) ||
    (typeof meta?.user_name === 'string' && meta.user_name.trim()) ||
    (typeof meta?.preferred_username === 'string' &&
      meta.preferred_username.trim()) ||
    (typeof user.email === 'string' && user.email.split('@')[0]) ||
    'Estudiante';

  const firstName = rawName.split(/\s+/)[0] || rawName;
  const initial = firstName.charAt(0).toUpperCase() || 'E';

  const avatarUrl =
    (typeof meta?.avatar_url === 'string' && meta.avatar_url.trim()) ||
    (typeof meta?.picture === 'string' && meta.picture.trim()) ||
    null;

  return { firstName, initial, avatarUrl };
}

function readInitialCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function Layout({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  showPattern,
  onOpenSettings,
  pwaInstall,
  syncStatus,
  fullBleed = false,
  hideMobileBottomNav = false,
  children,
}: LayoutProps) {
  const { user, isGuest, signOut, isSupabaseConfigured } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState<boolean>(readInitialCollapsed);
  const [avatarFailed, setAvatarFailed] = useState<boolean>(false);
  const isDark = theme === 'dark';

  const { firstName, initial, avatarUrl } = getUserDisplayInfo(user);

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(isCollapsed));
    } catch {
      // Ignore storage errors
    }
  }, [isCollapsed]);

  const toggleSidebar = () => setIsCollapsed((prev) => !prev);
  const themeLabel = isDark ? 'Tema Claro' : 'Tema Oscuro';

  const showAvatarImage = Boolean(user && avatarUrl && !avatarFailed);

  const renderAvatar = (compactMobile = false) => {
    if (showAvatarImage && avatarUrl) {
      return (
        <img
          src={avatarUrl}
          alt={firstName}
          className={
            compactMobile ? 'mobile-profile-avatar' : 'sidebar-profile-avatar'
          }
          referrerPolicy="no-referrer"
          onError={() => setAvatarFailed(true)}
        />
      );
    }

    if (user) {
      return (
        <span
          className={
            compactMobile
              ? 'mobile-profile-avatar-fallback'
              : 'sidebar-profile-avatar-fallback'
          }
          aria-hidden="true"
        >
          {initial}
        </span>
      );
    }

    return (
      <span
        className={
          compactMobile
            ? 'mobile-profile-avatar-fallback'
            : 'sidebar-profile-avatar-fallback is-guest'
        }
        aria-hidden="true"
      >
        <UserRound size={compactMobile ? 14 : 16} strokeWidth={1.85} />
      </span>
    );
  };

  return (
    <div className={`app-shell ${isCollapsed ? 'is-sidebar-collapsed' : ''}`}>
      {/* Subtle Organic Botanical Wallpaper (hidden automatically inside Whiteboard) */}
      {showPattern && !fullBleed && (
        <div className="bg-nature-pattern" aria-hidden="true" />
      )}

      {/* Desktop Collapsible Sidebar (240px expanded / 72px collapsed) */}
      <aside
        className={`sidebar ${isCollapsed ? 'is-collapsed' : ''}`}
        aria-label="Navegación principal"
      >
        <div className="sidebar-top">
          <button
            type="button"
            className="sidebar-hamburger-btn"
            onClick={toggleSidebar}
            aria-label={isCollapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral'}
            aria-expanded={!isCollapsed}
            title={isCollapsed ? 'Expandir menú' : 'Colapsar menú'}
          >
            <Menu size={20} strokeWidth={1.75} />
          </button>

          {!isCollapsed && (
            <button
              type="button"
              className="brand-mark"
              onClick={() => onSelectTab('dashboard')}
            >
              <span className="brand-icon" aria-hidden="true">
                <CactusMascot size={32} animated />
              </span>
              <span className="brand-title">Brotea</span>
            </button>
          )}
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map(({ id, label, tourId, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                className={`sidebar-nav-btn ${isActive ? 'is-active' : ''}`}
                onClick={() => onSelectTab(id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={label}
                data-tour={tourId}
                data-tooltip={isCollapsed ? label : undefined}
              >
                <Icon size={20} strokeWidth={1.75} />
                {!isCollapsed && <span className="sidebar-nav-label">{label}</span>}
              </button>
            );
          })}
        </nav>

        {/* User Profile / Session Block (above theme selector) */}
        {isCollapsed ? (
          <div className="sidebar-profile-collapsed">
            <div
              className="sidebar-profile-avatar-wrap"
              data-tooltip={user ? `${firstName} (en la nube)` : 'Modo local'}
            >
              {renderAvatar(false)}
            </div>

            {user ? (
              <button
                type="button"
                className="sidebar-profile-collapsed-btn"
                onClick={() => void signOut()}
                aria-label="Cerrar sesión"
                data-tooltip="Cerrar sesión"
              >
                <LogOut size={17} strokeWidth={1.75} />
              </button>
            ) : (
              isGuest &&
              isSupabaseConfigured && (
                <button
                  type="button"
                  className="sidebar-profile-collapsed-btn is-google"
                  onClick={() => void signOut()}
                  aria-label="Iniciar sesión"
                  data-tooltip="Iniciar sesión"
                >
                  <LogIn size={17} strokeWidth={1.85} />
                </button>
              )
            )}
          </div>
        ) : (
          <div className="sidebar-profile">
            <div className="sidebar-profile-row">
              {renderAvatar(false)}
              <div className="sidebar-profile-info">
                <span className="sidebar-profile-name">{firstName}</span>
                <span className="sidebar-profile-sub">
                  {user ? 'Sincronizado en la nube' : 'Solo este dispositivo'}
                </span>
              </div>
            </div>

            {user ? (
              <button
                type="button"
                className="sidebar-profile-action"
                onClick={() => void signOut()}
              >
                <LogOut size={14} strokeWidth={1.85} />
                <span>Cerrar sesión</span>
              </button>
            ) : (
              isGuest &&
              isSupabaseConfigured && (
                <button
                  type="button"
                  className="sidebar-profile-action is-google"
                  onClick={() => void signOut()}
                >
                  <LogIn size={14} strokeWidth={1.85} />
                  <span>Iniciar sesión</span>
                </button>
              )
            )}
          </div>
        )}

        <div className="sidebar-footer">
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            data-tooltip={isCollapsed ? themeLabel : undefined}
          >
            {isDark ? (
              <Sun size={18} strokeWidth={1.75} />
            ) : (
              <Moon size={18} strokeWidth={1.75} />
            )}
            {!isCollapsed && <span>{isDark ? 'Claro' : 'Oscuro'}</span>}
          </button>

          <button
            type="button"
            className="settings-toggle-btn"
            onClick={onOpenSettings}
            aria-label="Ajustes"
            title="Ajustes"
            data-tour="ajustes"
            data-tooltip={isCollapsed ? 'Ajustes' : undefined}
          >
            <Settings size={17} strokeWidth={1.75} />
          </button>
        </div>
      </aside>

      {/* Mobile PWA Install Banner (top strip, mobile-only when not installed) */}
      <InstallBanner pwaInstall={pwaInstall} />

      {/* Mobile Compact Header (< 768px) */}
      <header className="mobile-header">
        <button
          type="button"
          className="brand-mark"
          onClick={() => onSelectTab('dashboard')}
        >
          <span className="brand-icon" aria-hidden="true">
            <CactusMascot size={30} animated />
          </span>
          <span className="brand-title">Brotea</span>
        </button>

        <div className="mobile-header-actions">
          {user ? (
            <button
              type="button"
              className="mobile-profile-btn"
              onClick={() => void signOut()}
              aria-label={`Cerrar sesión (${firstName})`}
              title="Cerrar sesión"
            >
              {renderAvatar(true)}
              <LogOut size={14} strokeWidth={1.85} />
            </button>
          ) : (
            isGuest &&
            isSupabaseConfigured && (
              <button
                type="button"
                className="mobile-profile-btn"
                onClick={() => void signOut()}
                aria-label="Iniciar sesión"
                title="Iniciar sesión"
              >
                <LogIn size={14} strokeWidth={1.85} />
                <span>Entrar</span>
              </button>
            )
          )}

          <button
            type="button"
            className="theme-toggle-compact"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            title={themeLabel}
          >
            {isDark ? (
              <Sun size={16} strokeWidth={1.75} />
            ) : (
              <Moon size={16} strokeWidth={1.75} />
            )}
          </button>

          <button
            type="button"
            className="settings-toggle-compact"
            onClick={onOpenSettings}
            aria-label="Ajustes"
            title="Ajustes"
            data-tour="ajustes"
          >
            <Settings size={16} strokeWidth={1.75} />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className={`main-content ${fullBleed ? 'is-full-bleed' : ''}`}>
        {fullBleed ? (
          <>
            {syncStatus !== 'online' && (
              <div
                className="network-status-wrap is-floating"
                role="status"
                aria-live="polite"
              >
                <span className={`network-status-pill is-${syncStatus}`}>
                  {syncStatus === 'offline' ? (
                    <>
                      <WifiOff size={13} strokeWidth={2} />
                      <span>Sin conexión · Guardado local</span>
                    </>
                  ) : syncStatus === 'syncing' ? (
                    <>
                      <RefreshCw size={13} strokeWidth={2} className="spin-icon" />
                      <span>Sincronizando...</span>
                    </>
                  ) : (
                    <>
                      <Check size={13} strokeWidth={2.2} />
                      <span>Sincronizado</span>
                    </>
                  )}
                </span>
              </div>
            )}
            <div className="content-container is-full-bleed">{children}</div>
          </>
        ) : (
          <>
            <div className="main-content-body">
              {syncStatus !== 'online' && (
                <div
                  className="network-status-wrap"
                  role="status"
                  aria-live="polite"
                >
                  <span className={`network-status-pill is-${syncStatus}`}>
                    {syncStatus === 'offline' ? (
                      <>
                        <WifiOff size={13} strokeWidth={2} />
                        <span>Sin conexión · Guardado local</span>
                      </>
                    ) : syncStatus === 'syncing' ? (
                      <>
                        <RefreshCw
                          size={13}
                          strokeWidth={2}
                          className="spin-icon"
                        />
                        <span>Sincronizando...</span>
                      </>
                    ) : (
                      <>
                        <Check size={13} strokeWidth={2.2} />
                        <span>Sincronizado</span>
                      </>
                    )}
                  </span>
                </div>
              )}
              <div className="content-container">{children}</div>
            </div>
            <Footer />
          </>
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation (< 768px, hidden while a notebook is open fullscreen) */}
      {!hideMobileBottomNav && (
        <nav className="bottom-nav" aria-label="Navegación móvil">
          {NAV_ITEMS.map(({ id, label, tourId, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                className={`bottom-nav-btn ${isActive ? 'is-active' : ''}`}
                onClick={() => onSelectTab(id)}
                aria-current={isActive ? 'page' : undefined}
                data-tour={tourId}
              >
                <Icon size={20} strokeWidth={1.75} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
