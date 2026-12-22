export type BroteaColorId =
  | 'salvia'
  | 'oliva'
  | 'eucalipto'
  | 'pizarra'
  | 'lavanda'
  | 'terracota'
  | 'ambar'
  | 'roble';

export interface BroteaColorToken {
  id: BroteaColorId;
  label: string;
  hex: string;
}

export const BROTEA_PALETTE: readonly BroteaColorToken[] = [
  { id: 'salvia', label: 'Salvia', hex: '#6B905C' },
  { id: 'oliva', label: 'Oliva', hex: '#8E9B4B' },
  { id: 'eucalipto', label: 'Eucalipto', hex: '#4E948C' },
  { id: 'pizarra', label: 'Pizarra', hex: '#5C82A6' },
  { id: 'lavanda', label: 'Lavanda', hex: '#8F77A8' },
  { id: 'terracota', label: 'Terracota', hex: '#D6735B' },
  { id: 'ambar', label: 'Ámbar', hex: '#DDA03C' },
  { id: 'roble', label: 'Roble', hex: '#A67C5B' },
] as const;

export const DEFAULT_BROTEA_COLOR: BroteaColorToken = BROTEA_PALETTE[0];

const PALETTE_BY_ID: Record<BroteaColorId, BroteaColorToken> = {
  salvia: BROTEA_PALETTE[0],
  oliva: BROTEA_PALETTE[1],
  eucalipto: BROTEA_PALETTE[2],
  pizarra: BROTEA_PALETTE[3],
  lavanda: BROTEA_PALETTE[4],
  terracota: BROTEA_PALETTE[5],
  ambar: BROTEA_PALETTE[6],
  roble: BROTEA_PALETTE[7],
};

const LEGACY_ALIASES: Record<string, BroteaColorId> = {
  miel: 'ambar',
  ámbar: 'ambar',
  amber: 'ambar',
  honey: 'ambar',
  sage: 'salvia',
  verde: 'salvia',
  olive: 'oliva',
  eucalyptus: 'eucalipto',
  teal: 'eucalipto',
  slate: 'pizarra',
  azul: 'pizarra',
  lavender: 'lavanda',
  violeta: 'lavanda',
  morado: 'lavanda',
  terracotta: 'terracota',
  coral: 'terracota',
  oak: 'roble',
  madera: 'roble',
  marron: 'roble',
};

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace(/^#/, '').trim();
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r, g, b];
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [r, g, b];
  }
  return null;
}

const PALETTE_RGB = BROTEA_PALETTE.map((token) => ({
  token,
  rgb: hexToRgb(token.hex) ?? ([107, 144, 92] as [number, number, number]),
}));

/**
 * Resolves any Brotea color id, legacy alias (e.g. "miel" -> ambar),
 * or HEX code (exact or nearest RGB match) to an official BroteaColorToken.
 * Always falls back safely to Salvia (#6B905C).
 */
export function resolveBroteaColor(value?: string | null): BroteaColorToken {
  if (!value || typeof value !== 'string') {
    return DEFAULT_BROTEA_COLOR;
  }

  const normalized = value.trim().toLowerCase();
  if (!normalized) {
    return DEFAULT_BROTEA_COLOR;
  }

  // 1. Direct official ID match
  if (normalized in PALETTE_BY_ID) {
    return PALETTE_BY_ID[normalized as BroteaColorId];
  }

  // 2. Legacy alias match (e.g. "miel" -> "ambar")
  if (normalized in LEGACY_ALIASES) {
    return PALETTE_BY_ID[LEGACY_ALIASES[normalized]];
  }

  // 3. Exact HEX match
  const normalizedHex = normalized.startsWith('#') ? normalized : `#${normalized}`;
  const exactHex = BROTEA_PALETTE.find(
    (token) => token.hex.toLowerCase() === normalizedHex
  );
  if (exactHex) {
    return exactHex;
  }

  // 4. Nearest RGB match for legacy hex codes
  const parsedRgb = hexToRgb(normalized);
  if (parsedRgb) {
    let best = DEFAULT_BROTEA_COLOR;
    let bestDist = Infinity;
    for (const entry of PALETTE_RGB) {
      const dr = parsedRgb[0] - entry.rgb[0];
      const dg = parsedRgb[1] - entry.rgb[1];
      const db = parsedRgb[2] - entry.rgb[2];
      const dist = dr * dr + dg * dg + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        best = entry.token;
      }
    }
    return best;
  }

  return DEFAULT_BROTEA_COLOR;
}

export function resolveBroteaColorId(value?: string | null): BroteaColorId {
  return resolveBroteaColor(value).id;
}

export function getBroteaColorById(id: BroteaColorId): BroteaColorToken {
  return PALETTE_BY_ID[id] ?? DEFAULT_BROTEA_COLOR;
}
