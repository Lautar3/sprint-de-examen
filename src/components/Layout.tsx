import { useEffect, useState, type ReactNode } from 'react';
import {
  BarChart3,
  CalendarDays,
  Home,
  Menu,
  Moon,
  NotebookPen,
  Sprout,
  Sun,
  Trees,
} from 'lucide-react';
import type { NavTab, ThemeMode } from '../types/exam';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  fullBleed?: boolean;
  children: ReactNode;
}

const SIDEBAR_STORAGE_KEY = 'sprint_examen_sidebar_collapsed';
const PATTERN_STORAGE_KEY = 'sprint_examen_bg_pattern';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Home }[] = [
  { id: 'dashboard', label: 'Principal', icon: Home },
  { id: 'calendar', label: 'Calendario', icon: CalendarDays },
  { id: 'stats', label: 'Estadísticas', icon: BarChart3 },
  { id: 'notes', label: 'Notas', icon: NotebookPen },
];

function readInitialCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function readInitialPatternEnabled(): boolean {
  try {
    return localStorage.getItem(PATTERN_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function Layout({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  fullBleed = false,
  children,
}: LayoutProps) {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(readInitialCollapsed);
  const [showPattern, setShowPattern] = useState<boolean>(
    readInitialPatternEnabled
  );
  const isDark = theme === 'dark';

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(isCollapsed));
    } catch {
      // Ignore storage errors
    }
  }, [isCollapsed]);

  useEffect(() => {
    try {
      localStorage.setItem(PATTERN_STORAGE_KEY, String(showPattern));
    } catch {
      // Ignore storage errors
    }
  }, [showPattern]);

  const toggleSidebar = () => setIsCollapsed((prev) => !prev);
  const togglePattern = () => setShowPattern((prev) => !prev);
  const themeLabel = isDark ? 'Tema Claro' : 'Tema Oscuro';
  const patternTooltip = showPattern
    ? 'Trama de fondo (activada)'
    : 'Trama de fondo (desactivada)';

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
                <Sprout size={17} strokeWidth={1.75} />
              </span>
              <span className="brand-title">Sprint de Examen</span>
            </button>
          )}
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                className={`sidebar-nav-btn ${isActive ? 'is-active' : ''}`}
                onClick={() => onSelectTab(id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={label}
                data-tooltip={isCollapsed ? label : undefined}
              >
                <Icon size={20} strokeWidth={1.75} />
                {!isCollapsed && <span className="sidebar-nav-label">{label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            data-tooltip={isCollapsed ? themeLabel : undefined}
          >
            {isDark ? (
              <Sun size={19} strokeWidth={1.75} />
            ) : (
              <Moon size={19} strokeWidth={1.75} />
            )}
            {!isCollapsed && <span>{themeLabel}</span>}
          </button>

          <button
            type="button"
            className={`pattern-toggle-btn ${showPattern ? 'is-active' : ''}`}
            onClick={togglePattern}
            aria-pressed={showPattern}
            aria-label={patternTooltip}
            title="Trama de fondo"
            data-tooltip={isCollapsed ? 'Trama de fondo' : undefined}
          >
            <Trees size={18} strokeWidth={1.75} />
          </button>
        </div>
      </aside>

      {/* Mobile Compact Header (< 768px) */}
      <header className="mobile-header">
        <button
          type="button"
          className="brand-mark"
          onClick={() => onSelectTab('dashboard')}
        >
          <span className="brand-icon" aria-hidden="true">
            <Sprout size={18} strokeWidth={1.75} />
          </span>
          <span className="brand-title">Sprint de Examen</span>
        </button>

        <div className="mobile-header-actions">
          <button
            type="button"
            className={`pattern-toggle-compact ${showPattern ? 'is-active' : ''}`}
            onClick={togglePattern}
            aria-pressed={showPattern}
            aria-label={patternTooltip}
            title="Trama de fondo"
          >
            <Trees size={16} strokeWidth={1.75} />
          </button>

          <button
            type="button"
            className="theme-toggle-compact"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
          >
            {isDark ? (
              <>
                <Sun size={16} strokeWidth={1.75} />
                <span>Claro</span>
              </>
            ) : (
              <>
                <Moon size={16} strokeWidth={1.75} />
                <span>Oscuro</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className={`main-content ${fullBleed ? 'is-full-bleed' : ''}`}>
        <div className={`content-container ${fullBleed ? 'is-full-bleed' : ''}`}>
          {children}
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation (< 768px) */}
      <nav className="bottom-nav" aria-label="Navegación móvil">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              className={`bottom-nav-btn ${isActive ? 'is-active' : ''}`}
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon size={20} strokeWidth={1.75} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
