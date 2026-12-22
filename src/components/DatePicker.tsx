import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  formatDatePickerDisplay,
  formatMonthYear,
  parseLocalDate,
} from '../utils/dateUtils';

interface DatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
  ariaLabel?: string;
}

const WEEKDAYS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function DatePicker({
  id,
  value,
  onChange,
  ariaLabel = 'Seleccionar fecha',
}: DatePickerProps) {
  const initialDate = useMemo(() => {
    return value ? parseLocalDate(value) : new Date();
  }, [value]);

  const [isOpen, setIsOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  // Sync calendar view to selected date whenever popover opens
  useEffect(() => {
    if (isOpen) {
      const target = value ? parseLocalDate(value) : new Date();
      setViewYear(target.getFullYear());
      setViewMonth(target.getMonth());
    }
  }, [isOpen, value]);

  // Ensure popover is visible inside scrollable modals on smaller screens
  useEffect(() => {
    if (isOpen && popoverRef.current) {
      popoverRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [isOpen]);

  // Close when clicking outside or pressing Escape
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen]);

  const todayIso = useMemo(() => {
    const now = new Date();
    return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const selectedIso = value ? value.slice(0, 10) : '';

  const cells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startOffset = (firstOfMonth.getDay() + 6) % 7;

    const list: { day: number | null; iso: string }[] = [];
    for (let i = 0; i < startOffset; i++) {
      list.push({ day: null, iso: `empty-${i}` });
    }
    for (let day = 1; day <= totalDays; day++) {
      list.push({ day, iso: toIsoDate(viewYear, viewMonth, day) });
    }
    return list;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (iso: string) => {
    onChange(iso);
    setIsOpen(false);
  };

  const handleSelectToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    onChange(todayIso);
    setIsOpen(false);
  };

  return (
    <div className="datepicker" ref={containerRef}>
      <button
        id={id}
        type="button"
        className={`input-field datepicker-trigger ${isOpen ? 'is-open' : ''}`}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
      >
        <span className="datepicker-trigger-text">
          {value ? formatDatePickerDisplay(value) : 'Seleccionar fecha'}
        </span>
        <Calendar
          size={17}
          strokeWidth={1.75}
          className="datepicker-trigger-icon"
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          ref={popoverRef}
          className="datepicker-popover"
          role="dialog"
          aria-label="Calendario selector de fecha"
        >
          <div className="datepicker-header">
            <button
              type="button"
              className="btn btn-ghost btn-icon-sm"
              onClick={handlePrevMonth}
              aria-label="Mes anterior"
            >
              <ChevronLeft size={17} strokeWidth={1.75} />
            </button>

            <span className="datepicker-month-label">
              {formatMonthYear(viewYear, viewMonth)}
            </span>

            <button
              type="button"
              className="btn btn-ghost btn-icon-sm"
              onClick={handleNextMonth}
              aria-label="Mes siguiente"
            >
              <ChevronRight size={17} strokeWidth={1.75} />
            </button>
          </div>

          <div className="datepicker-weekdays" aria-hidden="true">
            {WEEKDAYS.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>

          <div className="datepicker-grid">
            {cells.map((cell) => {
              if (cell.day === null) {
                return <span key={cell.iso} className="datepicker-empty" />;
              }

              const isSelected = cell.iso === selectedIso;
              const isToday = cell.iso === todayIso;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  className={`datepicker-day ${isSelected ? 'is-selected' : ''} ${
                    isToday ? 'is-today' : ''
                  }`}
                  onClick={() => handleSelectDay(cell.iso)}
                  aria-pressed={isSelected}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="datepicker-footer">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleSelectToday}
            >
              Hoy
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
