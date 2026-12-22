import type { TopicStatus } from '../types/exam';

interface StatusSelectorProps {
  value: TopicStatus;
  onChange: (status: TopicStatus) => void;
}

const OPTIONS: { value: TopicStatus; label: string }[] = [
  { value: 'todo', label: 'No visto' },
  { value: 'review', label: 'Repasando' },
  { value: 'done', label: 'Dominado' },
];

export function StatusSelector({ value, onChange }: StatusSelectorProps) {
  return (
    <div className="status-selector" role="group" aria-label="Estado del tema">
      {OPTIONS.map((option) => {
        const isActive = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            className={`status-option status-${option.value} ${isActive ? 'is-active' : ''}`}
            onClick={() => onChange(option.value)}
            aria-pressed={isActive}
          >
            <span className={`status-dot ${option.value}`} aria-hidden="true" />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
