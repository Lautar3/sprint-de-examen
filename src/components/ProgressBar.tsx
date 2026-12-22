interface ProgressBarProps {
  percent: number;
  variant?: 'focus' | 'break';
  ariaLabel?: string;
}

export function ProgressBar({
  percent,
  variant = 'focus',
  ariaLabel = 'Progreso',
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(percent)));

  return (
    <div
      className="progress-track"
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`progress-fill ${variant === 'break' ? 'is-break' : ''}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
