export const POMODORO_SOUND_STORAGE_KEY = 'brotea_pomodoro_sound';

let sharedAudioCtx: AudioContext | null = null;

export function readPomodoroSoundEnabled(): boolean {
  try {
    return localStorage.getItem(POMODORO_SOUND_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function writePomodoroSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(POMODORO_SOUND_STORAGE_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * Creates or resumes the shared AudioContext inside a user gesture (tap/click)
 * so Chrome mobile and Safari/iOS PWA allow alarm chimes when the timer reaches 0.
 */
export function unlockAudio(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    // Silent 1-sample buffer unlocks iOS WebKit audio session cleanly
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Silently ignore if audio context is unavailable
  }
}

function triggerGentleVibration(): void {
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {
      navigator.vibrate([120, 80, 120]);
    }
  } catch {
    // Ignore on unsupported platforms (iOS / desktop)
  }
}

function scheduleWarmChimeNote(
  ctx: AudioContext,
  freqHz: number,
  startAt: number,
  decaySeconds: number,
  peakGain: number
): void {
  const attackSeconds = 0.02;

  // Fundamental warm sine wave
  const oscMain = ctx.createOscillator();
  const gainMain = ctx.createGain();
  oscMain.type = 'sine';
  oscMain.frequency.setValueAtTime(freqHz, startAt);

  gainMain.gain.setValueAtTime(0.0001, startAt);
  gainMain.gain.linearRampToValueAtTime(peakGain, startAt + attackSeconds);
  gainMain.gain.exponentialRampToValueAtTime(
    0.0001,
    startAt + attackSeconds + decaySeconds
  );

  oscMain.connect(gainMain);
  gainMain.connect(ctx.destination);
  oscMain.start(startAt);
  oscMain.stop(startAt + attackSeconds + decaySeconds + 0.04);

  // Subtle octave overtone for soft zen bell / marimba warmth
  const oscOvertone = ctx.createOscillator();
  const gainOvertone = ctx.createGain();
  oscOvertone.type = 'sine';
  oscOvertone.frequency.setValueAtTime(freqHz * 2, startAt);

  gainOvertone.gain.setValueAtTime(0.0001, startAt);
  gainOvertone.gain.linearRampToValueAtTime(
    peakGain * 0.14,
    startAt + attackSeconds
  );
  gainOvertone.gain.exponentialRampToValueAtTime(
    0.0001,
    startAt + attackSeconds + decaySeconds * 0.45
  );

  oscOvertone.connect(gainOvertone);
  gainOvertone.connect(ctx.destination);
  oscOvertone.start(startAt);
  oscOvertone.stop(startAt + attackSeconds + decaySeconds * 0.5 + 0.04);
}

async function runWithResumedAudio(
  playFn: (ctx: AudioContext) => void
): Promise<void> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    playFn(ctx);
  } catch {
    // Ignore autoplay or audio hardware errors
  }
}

/**
 * Warm, calm 3-note ascending zen chime (C5 -> E5 -> G5) when a study sprint finishes.
 */
export function playStudyCompleteSound(): void {
  triggerGentleVibration();
  void runWithResumedAudio((ctx) => {
    const now = ctx.currentTime + 0.01;
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
    notes.forEach((freq, idx) => {
      scheduleWarmChimeNote(ctx, freq, now + idx * 0.16, 0.9, 0.18);
    });
  });
}

/**
 * Brief, gentle 2-note chime (A4 -> E5) to signal break completion and return to focus.
 */
export function playBreakCompleteSound(): void {
  triggerGentleVibration();
  void runWithResumedAudio((ctx) => {
    const now = ctx.currentTime + 0.01;
    const notes = [440.0, 659.25]; // A4, E5
    notes.forEach((freq, idx) => {
      scheduleWarmChimeNote(ctx, freq, now + idx * 0.15, 0.72, 0.16);
    });
  });
}
