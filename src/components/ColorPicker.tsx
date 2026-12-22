import type { CSSProperties } from 'react';
import {
  BROTEA_PALETTE,
  resolveBroteaColorId,
  type BroteaColorId,
} from '../constants/palette';

interface ColorPickerProps {
  value?: string | null;
  onChange: (colorId: BroteaColorId) => void;
  ariaLabel?: string;
}

export function ColorPicker({
  value,
  onChange,
  ariaLabel = 'Selector de color',
}: ColorPickerProps) {
  const selectedId = resolveBroteaColorId(value);

  return (
    <div className="color-picker-grid" role="group" aria-label={ariaLabel}>
      {BROTEA_PALETTE.map((token) => {
        const isSelected = selectedId === token.id;
        return (
          <button
            key={token.id}
            type="button"
            className={`color-picker-pill bp-${token.id} ${
              isSelected ? 'is-selected' : ''
            }`}
            style={{ '--cp-hex': token.hex } as CSSProperties}
            onClick={() => onChange(token.id)}
            aria-pressed={isSelected}
          >
            <span
              className="color-picker-dot"
              style={{ backgroundColor: token.hex }}
              aria-hidden="true"
            />
            <span className="color-picker-label">{token.label}</span>
          </button>
        );
      })}
    </div>
  );
}
