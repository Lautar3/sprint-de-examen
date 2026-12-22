import { useCallback, useEffect, useRef, useState } from 'react';
import type { BlockConfig } from '../types/exam';

export type TimerPhase = 'focus' | 'break';

interface UseSprintTimerOptions {
  initialConfig: BlockConfig;
  onFocusComplete: (activeFocusSeconds: number) => void;
  onFocusSkip?: (activeFocusSeconds: number) => void;
}

function playGentleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.16 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.5);
    });
  } catch {
    // Audio playback may be blocked before user interaction; silently ignore
  }
}

export function useSprintTimer({
  initialConfig,
  onFocusComplete,
  onFocusSkip,
}: UseSprintTimerOptions) {
  const [config, setConfig] = useState<BlockConfig>(initialConfig);
  const [phase, setPhase] = useState<TimerPhase>('focus');
  const [secondsLeft, setSecondsLeft] = useState<number>(
    initialConfig.focusMinutes * 60
  );
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [activeFocusSeconds, setActiveFocusSeconds] = useState<number>(0);

  // Refs for accurate wall-clock tracking (only counts real active focus time)
  const endTimeRef = useRef<number | null>(null);
  const accumulatedFocusMsRef = useRef<number>(0);
  const focusRunStartedAtRef = useRef<number | null>(null);

  const onFocusCompleteRef = useRef(onFocusComplete);
  const onFocusSkipRef = useRef(onFocusSkip);

  useEffect(() => {
    onFocusCompleteRef.current = onFocusComplete;
  }, [onFocusComplete]);

  useEffect(() => {
    onFocusSkipRef.current = onFocusSkip;
  }, [onFocusSkip]);

  const flushRunningFocusSpan = useCallback(() => {
    if (focusRunStartedAtRef.current !== null) {
      const delta = Math.max(0, Date.now() - focusRunStartedAtRef.current);
      accumulatedFocusMsRef.current += delta;
      focusRunStartedAtRef.current = null;
      setActiveFocusSeconds(Math.floor(accumulatedFocusMsRef.current / 1000));
    }
  }, []);

  const consumeActiveFocusSeconds = useCallback((): number => {
    flushRunningFocusSpan();
    const totalMs = accumulatedFocusMsRef.current;
    accumulatedFocusMsRef.current = 0;
    setActiveFocusSeconds(0);
    return Math.round(totalMs / 1000);
  }, [flushRunningFocusSpan]);

  const totalPhaseSeconds =
    phase === 'focus' ? config.focusMinutes * 60 : config.breakMinutes * 60;

  const progress =
    totalPhaseSeconds > 0
      ? Math.min(
          100,
          Math.max(0, ((totalPhaseSeconds - secondsLeft) / totalPhaseSeconds) * 100)
        )
      : 0;

  const completeCurrentPhase = useCallback(
    (triggeredBySkip: boolean) => {
      // Freeze active focus span before changing phase/running state
      const realFocusSeconds =
        phase === 'focus' ? consumeActiveFocusSeconds() : 0;

      setIsRunning(false);
      endTimeRef.current = null;
      focusRunStartedAtRef.current = null;

      if (phase === 'focus') {
        setPhase('break');
        setSecondsLeft(config.breakMinutes * 60);

        if (!triggeredBySkip) {
          playGentleChime();
          onFocusCompleteRef.current(realFocusSeconds);
        } else if (realFocusSeconds > 0) {
          onFocusSkipRef.current?.(realFocusSeconds);
        }
      } else {
        if (!triggeredBySkip) {
          playGentleChime();
        }
        setPhase('focus');
        setSecondsLeft(config.focusMinutes * 60);
      }
    },
    [phase, config.breakMinutes, config.focusMinutes, consumeActiveFocusSeconds]
  );

  useEffect(() => {
    if (!isRunning) {
      endTimeRef.current = null;
      return;
    }

    if (endTimeRef.current === null) {
      endTimeRef.current = Date.now() + secondsLeft * 1000;
    }
    if (phase === 'focus' && focusRunStartedAtRef.current === null) {
      focusRunStartedAtRef.current = Date.now();
    }

    const intervalId = window.setInterval(() => {
      if (endTimeRef.current === null) return;
      const now = Date.now();

      if (phase === 'focus' && focusRunStartedAtRef.current !== null) {
        const liveMs =
          accumulatedFocusMsRef.current + (now - focusRunStartedAtRef.current);
        setActiveFocusSeconds(Math.floor(liveMs / 1000));
      }

      const remaining = Math.ceil((endTimeRef.current - now) / 1000);
      if (remaining <= 0) {
        setSecondsLeft(0);
        completeCurrentPhase(false);
      } else {
        setSecondsLeft(remaining);
      }
    }, 250);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isRunning, secondsLeft, phase, completeCurrentPhase]);

  const toggleRunning = useCallback(() => {
    setIsRunning((prev) => {
      if (!prev) {
        endTimeRef.current = Date.now() + secondsLeft * 1000;
        if (phase === 'focus') {
          focusRunStartedAtRef.current = Date.now();
        }
        return true;
      } else {
        flushRunningFocusSpan();
        endTimeRef.current = null;
        return false;
      }
    });
  }, [secondsLeft, phase, flushRunningFocusSpan]);

  const pause = useCallback(() => {
    flushRunningFocusSpan();
    setIsRunning(false);
    endTimeRef.current = null;
  }, [flushRunningFocusSpan]);

  const resetPhase = useCallback(() => {
    flushRunningFocusSpan();
    setIsRunning(false);
    endTimeRef.current = null;
    setSecondsLeft(
      phase === 'focus' ? config.focusMinutes * 60 : config.breakMinutes * 60
    );
  }, [phase, config.focusMinutes, config.breakMinutes, flushRunningFocusSpan]);

  const skipPhase = useCallback(() => {
    completeCurrentPhase(true);
  }, [completeCurrentPhase]);

  const setBlockPreset = useCallback(
    (nextConfig: BlockConfig) => {
      flushRunningFocusSpan();
      setIsRunning(false);
      endTimeRef.current = null;
      setConfig(nextConfig);
      setSecondsLeft(
        phase === 'focus'
          ? nextConfig.focusMinutes * 60
          : nextConfig.breakMinutes * 60
      );
    },
    [phase, flushRunningFocusSpan]
  );

  const startFreshFocus = useCallback(() => {
    flushRunningFocusSpan();
    setIsRunning(false);
    endTimeRef.current = null;
    setPhase('focus');
    setSecondsLeft(config.focusMinutes * 60);
  }, [config.focusMinutes, flushRunningFocusSpan]);

  return {
    config,
    phase,
    secondsLeft,
    totalPhaseSeconds,
    progress,
    isRunning,
    activeFocusSeconds,
    toggleRunning,
    pause,
    resetPhase,
    skipPhase,
    setBlockPreset,
    startFreshFocus,
    consumeActiveFocusSeconds,
  };
}
