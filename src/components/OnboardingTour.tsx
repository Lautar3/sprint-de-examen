import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, FastForward, Sparkles, X } from 'lucide-react';
import type { GlassLevel, NavTab } from '../types/exam';
import { CactusMascot } from './CactusMascot';

export const HIDE_TUTORIAL_STORAGE_KEY = 'brotea_hide_tutorial';

export function readHideTutorialPreference(): boolean {
  try {
    return localStorage.getItem(HIDE_TUTORIAL_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeHideTutorialPreference(hide: boolean): void {
  try {
    localStorage.setItem(HIDE_TUTORIAL_STORAGE_KEY, hide ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

interface TourStep {
  id: string;
  stage: string;
  tab?: NavTab;
  target?: string;
  inPage?: boolean;
  interactive?: 'glass';
  title: string;
  description: string;
}

const GLASS_LEVEL_OPTIONS: readonly { id: GlassLevel; label: string }[] = [
  { id: 'solid', label: 'Sólido' },
  { id: 'subtle', label: 'Sutil' },
  { id: 'glass', label: 'Cristal' },
];

const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'welcome',
    stage: 'Bienvenida',
    tab: 'dashboard',
    title: '¡Hola! Te doy la bienvenida a Brotea',
    description:
      'Soy tu compañero de estudio. En pocos pasos te muestro cómo organizar tus parciales, agenda, horario de cursada, estadísticas y apuntes.',
  },
  {
    id: 'principal-overview',
    stage: 'Principal',
    tab: 'dashboard',
    target: 'principal',
    title: 'Principal — Tu centro de control',
    description:
      'Acá ves tus próximos parciales con cuenta regresiva, el porcentaje de temas dominados, tu foco de hoy y el próximo sprint sugerido.',
  },
  {
    id: 'principal-new-subject',
    stage: 'Principal',
    tab: 'dashboard',
    target: 'new-subject',
    inPage: true,
    title: 'Crear una nueva materia',
    description:
      'Al tocar "+ Nueva materia" cargás nombre, fecha del examen, ritmo de bloques (25/5 o 50/10 min) y los temas del programa. Después entrás a la materia para iniciar sprints y marcar temas como repasando o dominados.',
  },
  {
    id: 'principal-filter',
    stage: 'Principal',
    tab: 'dashboard',
    target: 'principal-filter',
    inPage: true,
    title: 'Activas, Archivadas y Foco de hoy',
    description:
      'Separás tus materias en curso de las ya rendidas archivándolas sin perder sus horas ni estadísticas. A la derecha (o abajo en el celu) ves tu tiempo, sprints y racha del día.',
  },
  {
    id: 'calendario-overview',
    stage: 'Calendario',
    tab: 'calendar',
    target: 'calendario',
    title: 'Calendario — Vista general',
    description:
      'Vista mensual para ver todas tus fechas de exámenes, entregas y eventos de un vistazo, junto al detalle de cada día y la agenda cronológica.',
  },
  {
    id: 'calendario-new-event',
    stage: 'Calendario',
    tab: 'calendar',
    target: 'calendar-action',
    inPage: true,
    title: 'Agregar eventos y recordatorios',
    description:
      'Tocá "+ Nuevo evento" (o hacé click derecho en cualquier día) para agendar entregas, repasos o recordatorios con horario, materia vinculada y color identificador.',
  },
  {
    id: 'horario-overview',
    stage: 'Horario',
    tab: 'schedule',
    target: 'horario',
    title: 'Horario — Grilla semanal',
    description:
      'Tu cursada de Lunes a Domingo de 07:00 a 23:00 en barras visuales con colores propios. En celular tenés un selector rápido de días arriba para ver cada jornada limpia.',
  },
  {
    id: 'horario-blocks',
    stage: 'Horario',
    tab: 'schedule',
    target: 'new-schedule-block',
    inPage: true,
    title: 'Cargar, mover y editar bloques',
    description:
      'Cargá horarios exactos al minuto (ej. 08:15 a 10:45). Tocá cualquier barra para retroiluminarla y arrastrarla sin superponer materias, y usá click derecho (o mantené apretado en el celu) para editarla o borrarla.',
  },
  {
    id: 'estadisticas-overview',
    stage: 'Estadísticas',
    tab: 'stats',
    target: 'estadisticas',
    title: 'Estadísticas — Progreso y métricas',
    description:
      'Seguí tu tiempo total de foco, tu racha de constancia, el mapa de calor de 60 días, tu promedio diario, el día más productivo y tu rendimiento por materia.',
  },
  {
    id: 'notas-overview',
    stage: 'Notas',
    tab: 'notes',
    target: 'notas',
    title: 'Notas — Cuadernos libres',
    description:
      'Tu espacio de pizarra libre para guardar fórmulas, resúmenes, post-its, dibujos y capturas de clase organizados por materia o tema, con exportación a PDF.',
  },
  {
    id: 'notas-new-notebook',
    stage: 'Notas',
    tab: 'notes',
    target: 'new-notebook',
    inPage: true,
    title: 'Crear un nuevo cuaderno',
    description:
      'Tocá "+ Nuevo cuaderno" para elegir un título y un tono de la paleta de Brotea, y entrar directo a escribir, dibujar y organizar tus apuntes.',
  },
  {
    id: 'ajustes-overview',
    stage: 'Ajustes',
    target: 'ajustes',
    title: 'Ajustes y preferencias',
    description:
      'Desde el ícono de engranaje podés cambiar entre tema claro y oscuro, ver tu cuenta conectada o volver a iniciar este tutorial cuando quieras.',
  },
  {
    id: 'ajustes-glass',
    stage: 'Ajustes',
    tab: 'dashboard',
    target: 'ajustes',
    interactive: 'glass',
    title: 'Elegí tu estilo visual',
    description:
      'Podés elegir entre Sólido, Sutil y Cristal para darle efecto vidrio a la app. Probalo ahora mismo acá abajo; siempre podés cambiarlo junto al tema claro/oscuro y el fondo desde Configuración.',
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findVisibleTargetElement(targetName?: string): HTMLElement | null {
  if (!targetName) return null;
  const candidates = document.querySelectorAll<HTMLElement>(
    `[data-tour="${targetName}"]`
  );
  for (const el of Array.from(candidates)) {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return null;
}

function measureElementRect(el: HTMLElement | null): SpotlightRect | null {
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
  };
}

interface OnboardingTourProps {
  onSelectTab: (tab: NavTab) => void;
  glassLevel: GlassLevel;
  onChangeGlassLevel: (level: GlassLevel) => void;
  onClose: () => void;
  onPreferenceChange?: (hide: boolean) => void;
}

export function OnboardingTour({
  onSelectTab,
  glassLevel,
  onChangeGlassLevel,
  onClose,
  onPreferenceChange,
}: OnboardingTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(
    readHideTutorialPreference
  );
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 1024,
    height: typeof window !== 'undefined' ? window.innerHeight : 768,
  });

  const currentStep = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;
  const isGlassPreviewStep = currentStep.interactive === 'glass';
  const progressPercent = Math.round(((stepIndex + 1) / TOUR_STEPS.length) * 100);

  // First step index of the next distinct stage (for "Saltar etapa")
  const nextStageIndex = useMemo(() => {
    for (let i = stepIndex + 1; i < TOUR_STEPS.length; i++) {
      if (TOUR_STEPS[i].stage !== currentStep.stage) {
        return i;
      }
    }
    return -1;
  }, [stepIndex, currentStep.stage]);

  const persistAndClose = useCallback(() => {
    writeHideTutorialPreference(dontShowAgain);
    onPreferenceChange?.(dontShowAgain);
    onSelectTab('dashboard');
    onClose();
  }, [dontShowAgain, onClose, onPreferenceChange, onSelectTab]);

  // Lock body scroll while tour is mounted
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Keyboard shortcuts (Escape closes, ArrowRight/ArrowLeft navigate)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        persistAndClose();
      } else if (e.key === 'ArrowRight') {
        setStepIndex((prev) =>
          prev < TOUR_STEPS.length - 1 ? prev + 1 : prev
        );
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((prev) => (prev > 0 ? prev - 1 : prev));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [persistAndClose]);

  // Sync active tab, scroll in-page targets into view, and measure spotlight rect
  useEffect(() => {
    let cancelled = false;
    let settleTimer: number | null = null;
    let remeasureTimer: number | null = null;
    let rafId: number | null = null;

    if (currentStep.tab) {
      onSelectTab(currentStep.tab);
    }

    if (!currentStep.target) {
      setSpotlightRect(null);
      return;
    }

    const measureNow = () => {
      if (cancelled) return;
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      const el = findVisibleTargetElement(currentStep.target);
      setSpotlightRect(measureElementRect(el));
    };

    // Wait ~150ms + rAF after tab switch so the target view renders cleanly
    settleTimer = window.setTimeout(() => {
      if (cancelled) return;
      rafId = window.requestAnimationFrame(() => {
        if (cancelled) return;
        const el = findVisibleTargetElement(currentStep.target);
        if (el && currentStep.inPage) {
          const initialRect = el.getBoundingClientRect();
          const outOfSafeZone =
            initialRect.top < 76 || initialRect.bottom > window.innerHeight - 104;
          if (outOfSafeZone) {
            const prevOverflow = document.body.style.overflow;
            document.body.style.overflow = '';
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            remeasureTimer = window.setTimeout(() => {
              document.body.style.overflow = prevOverflow || 'hidden';
              measureNow();
            }, 260);
            measureNow();
            return;
          }
        }
        measureNow();
      });
    }, 150);

    window.addEventListener('resize', measureNow);
    window.addEventListener('scroll', measureNow, true);

    return () => {
      cancelled = true;
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      if (remeasureTimer !== null) window.clearTimeout(remeasureTimer);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', measureNow);
      window.removeEventListener('scroll', measureNow, true);
    };
  }, [currentStep.tab, currentStep.target, currentStep.inPage, onSelectTab]);

  const handleToggleDontShow = (checked: boolean) => {
    setDontShowAgain(checked);
    writeHideTutorialPreference(checked);
    onPreferenceChange?.(checked);
  };

  const handleNext = () => {
    if (isLast) {
      persistAndClose();
    } else {
      setStepIndex((prev) => prev + 1);
    }
  };

  const handleSkipStage = () => {
    if (nextStageIndex !== -1) {
      setStepIndex(nextStageIndex);
    } else {
      persistAndClose();
    }
  };

  const handleBack = () => {
    if (!isFirst) {
      setStepIndex((prev) => prev - 1);
    }
  };

  // Compute safe card alignment so the dialog never obscures the spotlighted element
  const isMobile = viewport.width < 768;
  let placementClass = 'is-centered';
  let wrapInlineStyle: CSSProperties | undefined;

  if (spotlightRect) {
    const targetCenterY = spotlightRect.top + spotlightRect.height / 2;
    const isNearBottom = targetCenterY > viewport.height * 0.62;
    const isNearTop = targetCenterY < viewport.height * 0.42;

    if (isMobile) {
      if (isNearBottom) {
        placementClass = 'is-mobile-above-bottom';
      } else if (isNearTop) {
        placementClass = 'is-mobile-below-top';
        const safeTop = Math.min(
          Math.round(viewport.height * 0.42),
          Math.round(spotlightRect.top + spotlightRect.height + 20)
        );
        wrapInlineStyle = {
          alignItems: 'flex-start',
          paddingTop: `${Math.max(76, safeTop)}px`,
        };
      }
    } else {
      if (!currentStep.inPage && spotlightRect.left < 260) {
        placementClass = 'is-desktop-offset';
      } else if (isNearTop) {
        placementClass = 'is-desktop-lower';
        const safeTop = Math.min(
          Math.round(viewport.height * 0.48),
          Math.round(spotlightRect.top + spotlightRect.height + 24)
        );
        wrapInlineStyle = {
          alignItems: 'flex-start',
          paddingTop: `${Math.max(96, safeTop)}px`,
        };
      } else if (isNearBottom) {
        placementClass = 'is-desktop-upper';
      }
    }
  }

  const pad = 6;

  return createPortal(
    <div
      className={`tour-overlay-root ${isGlassPreviewStep ? 'is-glass-preview' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-step-title"
    >
      {/* Backdrop: either full dim (step 1) or cutout spotlight ring */}
      {spotlightRect ? (
        <>
          <div className="tour-click-shield" aria-hidden="true" />
          <div
            className="tour-spotlight"
            style={{
              top: `${Math.max(4, spotlightRect.top - pad)}px`,
              left: `${Math.max(4, spotlightRect.left - pad)}px`,
              width: `${spotlightRect.width + pad * 2}px`,
              height: `${spotlightRect.height + pad * 2}px`,
            }}
            aria-hidden="true"
          />
        </>
      ) : (
        <div className="tour-backdrop-dim" aria-hidden="true" />
      )}

      {/* Dialog Card */}
      <div
        className={`tour-card-wrap ${placementClass}`}
        style={wrapInlineStyle}
      >
        <div className="tour-card">
          <div className="tour-card-top">
            <span className="tour-step-badge">
              <span>{currentStep.stage}</span>
              <span className="tour-step-sep" aria-hidden="true">
                ·
              </span>
              <span className="mono-num">
                {stepIndex + 1} / {TOUR_STEPS.length}
              </span>
            </span>

            <button
              type="button"
              className="tour-skip-all-btn"
              onClick={persistAndClose}
            >
              <span>Saltar tutorial</span>
              <X size={14} strokeWidth={2} />
            </button>
          </div>

          {/* Clean Horizontal Progress Bar */}
          <div
            className="tour-progress-track"
            role="progressbar"
            aria-valuenow={stepIndex + 1}
            aria-valuemin={1}
            aria-valuemax={TOUR_STEPS.length}
            aria-label={`Paso ${stepIndex + 1} de ${TOUR_STEPS.length}`}
          >
            <div
              className="tour-progress-fill"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="tour-card-body">
            <div className="tour-mascot-wrap">
              <CactusMascot size={isMobile ? 70 : 84} />
            </div>

            <div className="tour-copy">
              <h2 id="tour-step-title" className="tour-title">
                {currentStep.title}
              </h2>
              <p className="tour-desc">{currentStep.description}</p>
            </div>
          </div>

          {isGlassPreviewStep && (
            <div className="tour-glass-picker">
              <span className="tour-glass-picker-label">
                Probá la transparencia en vivo
              </span>
              <div
                className="segmented-control settings-glass-control"
                role="radiogroup"
                aria-label="Nivel de transparencia"
              >
                {GLASS_LEVEL_OPTIONS.map((option) => (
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
          )}

          {/* Navigation Controls */}
          <div className="tour-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isFirst}
              onClick={handleBack}
            >
              <ArrowLeft size={14} strokeWidth={1.85} />
              <span>Atrás</span>
            </button>

            <div className="tour-actions-right">
              {nextStageIndex !== -1 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleSkipStage}
                  title={`Ir directo a ${TOUR_STEPS[nextStageIndex].stage}`}
                >
                  <FastForward size={13} strokeWidth={1.9} />
                  <span>Saltar etapa</span>
                </button>
              )}

              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleNext}
              >
                {isLast ? (
                  <>
                    <Sparkles size={14} strokeWidth={1.85} />
                    <span>¡Empezar!</span>
                  </>
                ) : (
                  <>
                    <span>Siguiente</span>
                    <ArrowRight size={14} strokeWidth={1.85} />
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Don't show again checkbox */}
          <label className="tour-dont-show-row">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => handleToggleDontShow(e.target.checked)}
            />
            <span>No mostrar más al abrir la app</span>
          </label>
        </div>
      </div>
    </div>,
    document.body
  );
}
