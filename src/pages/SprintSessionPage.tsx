import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Coffee,
  Flame,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ProgressBar } from '../components/ProgressBar';
import { ModalPortal } from '../components/ModalPortal';
import { SprintCompleteModal } from '../components/SprintCompleteModal';
import { useSprintTimer } from '../hooks/useSprintTimer';
import type {
  BlockConfig,
  RecordSprintInput,
  SprintLog,
  Subject,
  TopicStatus,
} from '../types/exam';
import {
  formatSecondsHuman,
  formatTimerDisplay,
  getLogDurationSeconds,
  pickNextSprintTopic,
} from '../utils/dateUtils';
import {
  playBreakCompleteSound,
  playStudyCompleteSound,
  unlockAudio,
} from '../utils/pomodoroSound';

interface SprintSessionPageProps {
  subject: Subject;
  sprintLogs: SprintLog[];
  initialTopicId: string;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onExit: () => void;
  onRecordSprint: (input: RecordSprintInput) => Promise<void>;
  onUpdateTopicStatus: (
    subjectId: string,
    topicId: string,
    status: TopicStatus
  ) => Promise<void>;
}

const PRESETS: { label: string; config: BlockConfig }[] = [
  { label: '25 / 5', config: { focusMinutes: 25, breakMinutes: 5 } },
  { label: '50 / 10', config: { focusMinutes: 50, breakMinutes: 10 } },
];

export function SprintSessionPage({
  subject,
  sprintLogs,
  initialTopicId,
  soundEnabled,
  onToggleSound,
  onExit,
  onRecordSprint,
  onUpdateTopicStatus,
}: SprintSessionPageProps) {
  const [activeTopicId, setActiveTopicId] = useState<string>(initialTopicId);
  const [completedSecondsModal, setCompletedSecondsModal] = useState<number | null>(
    null
  );
  const [showEndOfTopicsModal, setShowEndOfTopicsModal] = useState<boolean>(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Prevents double-counting a sprint if the user finishes a full focus block
  // and immediately clicks "Finalizar tema" during the subsequent break without new focus.
  const blockLoggedForCurrentTopicRef = useRef<boolean>(false);

  const currentTopic =
    subject.topics.find((t) => t.id === activeTopicId) ??
    pickNextSprintTopic(subject.topics);

  const handleFocusComplete = useCallback(
    (activeFocusSeconds: number) => {
      if (soundEnabled) {
        playStudyCompleteSound();
      }
      if (!currentTopic) return;
      blockLoggedForCurrentTopicRef.current = true;
      void onRecordSprint({
        subjectId: subject.id,
        topicId: currentTopic.id,
        seconds: activeFocusSeconds,
        incrementSprintCount: true,
      });
      setCompletedSecondsModal(activeFocusSeconds);
    },
    [currentTopic, onRecordSprint, soundEnabled, subject.id]
  );

  const handleBreakComplete = useCallback(() => {
    if (soundEnabled) {
      playBreakCompleteSound();
    }
    setFeedbackBanner('¡Terminó el descanso! Cuando quieras, retomamos el próximo bloque.');
  }, [soundEnabled]);

  const handleFocusSkip = useCallback(
    (activeFocusSeconds: number) => {
      if (!currentTopic || activeFocusSeconds <= 0) return;
      void onRecordSprint({
        subjectId: subject.id,
        topicId: currentTopic.id,
        seconds: activeFocusSeconds,
        incrementSprintCount: false,
      });
      setFeedbackBanner(
        `Guardamos ${formatSecondsHuman(
          activeFocusSeconds
        )} de foco real antes de pasar al descanso.`
      );
    },
    [currentTopic, onRecordSprint, subject.id]
  );

  const timer = useSprintTimer({
    initialConfig: subject.blockConfig,
    onFocusComplete: handleFocusComplete,
    onBreakComplete: handleBreakComplete,
    onFocusSkip: handleFocusSkip,
  });

  useEffect(() => {
    if (timer.isRunning) {
      const phaseText = timer.phase === 'focus' ? 'Foco' : 'Descanso';
      document.title = `${formatTimerDisplay(
        timer.secondsLeft
      )} · ${phaseText} — Brotea`;
    } else {
      document.title = 'Brotea';
    }
    return () => {
      document.title = 'Brotea';
    };
  }, [timer.isRunning, timer.secondsLeft, timer.phase]);

  const flushPartialFocusBeforeLeaving = async () => {
    if (!currentTopic) return;
    timer.pause();
    const elapsedSeconds = timer.consumeActiveFocusSeconds();
    if (elapsedSeconds > 0) {
      await onRecordSprint({
        subjectId: subject.id,
        topicId: currentTopic.id,
        seconds: elapsedSeconds,
        incrementSprintCount: false,
      });
    }
  };

  const handleExit = async () => {
    await flushPartialFocusBeforeLeaving();
    onExit();
  };

  const handleSelectTopic = async (topicId: string) => {
    if (topicId === activeTopicId) return;
    await flushPartialFocusBeforeLeaving();
    blockLoggedForCurrentTopicRef.current = false;
    setActiveTopicId(topicId);
    setFeedbackBanner(null);
    timer.startFreshFocus();
  };

  const findNextTopic = (finishedTopicId: string) => {
    const currentIndex = subject.topics.findIndex((t) => t.id === finishedTopicId);
    const remainingUnfinished = subject.topics.filter(
      (t) => t.id !== finishedTopicId && t.status !== 'done'
    );
    if (remainingUnfinished.length === 0) return null;

    // Prefer the next unfinished topic after the current one; otherwise use standard priority
    const afterCurrent = subject.topics
      .slice(currentIndex + 1)
      .filter((t) => t.status !== 'done');
    if (afterCurrent.length > 0) {
      return pickNextSprintTopic(afterCurrent);
    }
    return pickNextSprintTopic(remainingUnfinished);
  };

  const handleFinishTopic = async () => {
    if (!currentTopic) return;
    timer.pause();
    const elapsedSeconds = timer.consumeActiveFocusSeconds();
    const shouldIncrementSprint =
      !blockLoggedForCurrentTopicRef.current || elapsedSeconds > 0;

    if (shouldIncrementSprint || elapsedSeconds > 0) {
      await onRecordSprint({
        subjectId: subject.id,
        topicId: currentTopic.id,
        seconds: elapsedSeconds,
        incrementSprintCount: shouldIncrementSprint,
      });
    }

    await onUpdateTopicStatus(subject.id, currentTopic.id, 'done');

    const nextSuggested = findNextTopic(currentTopic.id);

    if (!nextSuggested) {
      blockLoggedForCurrentTopicRef.current = false;
      setShowEndOfTopicsModal(true);
    } else {
      blockLoggedForCurrentTopicRef.current = false;
      setFeedbackBanner(
        `¡Tema "${currentTopic.title}" marcado como Dominado! Pasamos al siguiente tema.`
      );
      setActiveTopicId(nextSuggested.id);
      timer.startFreshFocus();
    }
  };

  const handleModalStatusSelect = async (status: TopicStatus) => {
    if (!currentTopic) return;
    await onUpdateTopicStatus(subject.id, currentTopic.id, status);
    setCompletedSecondsModal(null);

    if (status === 'done') {
      const nextSuggested = findNextTopic(currentTopic.id);
      if (nextSuggested) {
        blockLoggedForCurrentTopicRef.current = false;
        setFeedbackBanner(
          `¡Sprint guardado y tema dominado! Disfrutá tu descanso; después sigue "${nextSuggested.title}".`
        );
        setActiveTopicId(nextSuggested.id);
      } else {
        blockLoggedForCurrentTopicRef.current = false;
        setShowEndOfTopicsModal(true);
      }
    } else {
      setFeedbackBanner(
        'Sprint guardado. Tómate unos minutos de descanso antes de seguir.'
      );
    }
  };

  if (!currentTopic) {
    return (
      <div className="sprint-page-wrap">
        <div className="detail-topbar">
          <button type="button" className="btn btn-secondary" onClick={onExit}>
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>Volver a la materia</span>
          </button>
        </div>
        <div className="surface-card empty-state">
          <h2 className="empty-state-title">No hay temas disponibles</h2>
          <p className="empty-state-desc">
            Agregá al menos un tema en {subject.name} para iniciar un sprint.
          </p>
        </div>
      </div>
    );
  }

  const savedTopicSeconds = sprintLogs
    .filter((l) => l.topicId === currentTopic.id)
    .reduce((sum, l) => sum + getLogDurationSeconds(l), 0);
  const displayedTopicSeconds = savedTopicSeconds + timer.activeFocusSeconds;

  return (
    <section className="sprint-page-wrap" aria-label="Sesión activa de estudio">
      <div className="detail-topbar" style={{ marginBottom: 0 }}>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void handleExit()}
        >
          <ArrowLeft size={16} strokeWidth={1.75} />
          <span>Volver a {subject.name}</span>
        </button>

        <div className="sprint-topbar-right">
          <button
            type="button"
            className={`sprint-sound-btn ${soundEnabled ? 'is-on' : 'is-muted'}`}
            onClick={() => {
              if (!soundEnabled) {
                unlockAudio();
              }
              onToggleSound();
            }}
            aria-pressed={soundEnabled}
            aria-label={
              soundEnabled
                ? 'Silenciar sonido del Pomodoro'
                : 'Activar sonido del Pomodoro'
            }
            title={soundEnabled ? 'Sonido activado' : 'Sonido silenciado'}
          >
            {soundEnabled ? (
              <Volume2 size={16} strokeWidth={1.85} />
            ) : (
              <VolumeX size={16} strokeWidth={1.85} />
            )}
          </button>

          <div
            className="preset-toggle"
            role="group"
            aria-label="Configuración de bloque"
          >
            {PRESETS.map((preset) => {
              const isSelected =
                timer.config.focusMinutes === preset.config.focusMinutes &&
                timer.config.breakMinutes === preset.config.breakMinutes;
              return (
                <button
                  key={preset.label}
                  type="button"
                  className={`preset-btn ${isSelected ? 'is-active' : ''}`}
                  onClick={() => timer.setBlockPreset(preset.config)}
                  aria-pressed={isSelected}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {feedbackBanner && (
        <div
          className="surface-card"
          style={{
            padding: '12px 16px',
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent-primary)',
            color: 'var(--text-primary)',
            fontSize: 13.5,
            fontWeight: 600,
          }}
          role="status"
        >
          {feedbackBanner}
        </div>
      )}

      {/* Main Timer Card (24px radius) */}
      <div className="timer-card">
        <span
          className={`phase-badge ${
            timer.phase === 'focus' ? 'is-focus' : 'is-break'
          }`}
        >
          {timer.phase === 'focus' ? (
            <>
              <Flame size={15} strokeWidth={1.75} />
              <span>Fase de Foco</span>
            </>
          ) : (
            <>
              <Coffee size={15} strokeWidth={1.75} />
              <span>Descanso</span>
            </>
          )}
        </span>

        <div>
          <p className="timer-subject-name">{subject.name}</p>
          <h1 className="timer-topic-title">{currentTopic.title}</h1>
        </div>

        <div className="timer-clock" aria-live="off">
          {formatTimerDisplay(timer.secondsLeft)}
        </div>

        <div className="timer-progress-wrap">
          <ProgressBar
            percent={timer.progress}
            variant={timer.phase}
            ariaLabel={`Progreso de la fase de ${
              timer.phase === 'focus' ? 'foco' : 'descanso'
            }`}
          />
          <div className="progress-header">
            <span>
              {timer.phase === 'focus'
                ? `Bloque de ${timer.config.focusMinutes} min`
                : `Pausa de ${timer.config.breakMinutes} min`}
            </span>
            <span>{Math.round(timer.progress)}%</span>
          </div>
        </div>

        <div className="timer-controls">
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={() => {
              if (!timer.isRunning) {
                unlockAudio();
              }
              timer.toggleRunning();
            }}
            style={{ minWidth: 152 }}
          >
            {timer.isRunning ? (
              <>
                <Pause size={18} strokeWidth={1.75} />
                <span>Pausar</span>
              </>
            ) : (
              <>
                <Play size={18} strokeWidth={1.75} />
                <span>Iniciar</span>
              </>
            )}
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={timer.resetPhase}
          >
            <RotateCcw size={16} strokeWidth={1.75} />
            <span>Reiniciar</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={timer.skipPhase}
          >
            <SkipForward size={16} strokeWidth={1.75} />
            <span>Saltar fase</span>
          </button>
        </div>

        <div className="timer-secondary-bar">
          <span className="traffic-dot-item">
            <span className={`status-dot ${currentTopic.status}`} aria-hidden="true" />
            <span>
              {currentTopic.sprintsCount}{' '}
              {currentTopic.sprintsCount === 1 ? 'sprint' : 'sprints'}
              {displayedTopicSeconds > 0
                ? ` · ${formatSecondsHuman(displayedTopicSeconds)} de foco`
                : ''}
            </span>
          </span>

          <button
            type="button"
            className="btn btn-soft"
            onClick={() => void handleFinishTopic()}
          >
            <CheckCircle2 size={16} strokeWidth={1.75} />
            <span>Finalizar tema</span>
          </button>
        </div>
      </div>

      {/* Quick Topic Switcher */}
      {subject.topics.length > 1 && (
        <div className="surface-card topic-switcher-card">
          <span className="detail-sprint-label">Temas de {subject.name}</span>
          <div className="topic-switcher-list">
            {subject.topics.map((topic) => (
              <button
                key={topic.id}
                type="button"
                className={`topic-chip-btn ${
                  topic.id === currentTopic.id ? 'is-current' : ''
                }`}
                onClick={() => void handleSelectTopic(topic.id)}
              >
                <span className={`status-dot ${topic.status}`} aria-hidden="true" />
                <span>{topic.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {completedSecondsModal !== null && (
        <SprintCompleteModal
          topicTitle={currentTopic.title}
          completedSeconds={completedSecondsModal}
          currentStatus={currentTopic.status}
          onSelectStatus={(status) => void handleModalStatusSelect(status)}
          onClose={() => setCompletedSecondsModal(null)}
        />
      )}

      {showEndOfTopicsModal && (
        <ModalPortal
          ariaLabelledBy="end-topics-modal-title"
          maxWidth={440}
          closeOnBackdrop={false}
          closeOnEscape={false}
        >
          <div className="modal-body" style={{ textAlign: 'center', paddingTop: 24 }}>
            <div
              className="end-topics-icon"
              aria-hidden="true"
              style={{ margin: '0 auto 14px' }}
            >
              <Sparkles size={26} strokeWidth={1.75} />
            </div>
            <h2 id="end-topics-modal-title" className="modal-title">
              Llegaste al final de los temas
            </h2>
            <p className="modal-subtitle" style={{ marginTop: 6 }}>
              Completaste el recorrido por todos los temas de {subject.name}.
            </p>
          </div>
          <div className="modal-footer" style={{ justifyContent: 'center' }}>
            <button
              type="button"
              className="btn btn-primary btn-lg"
              style={{ minWidth: 132 }}
              onClick={() => {
                setShowEndOfTopicsModal(false);
                onExit();
              }}
            >
              Ok
            </button>
          </div>
        </ModalPortal>
      )}
    </section>
  );
}
