import { useCallback, useEffect, useState } from 'react';
import type { GlassLevel } from '../types/exam';

export const GLASS_STORAGE_KEY = 'brotea_glass_level';

function readInitialGlassLevel(): GlassLevel {
  try {
    const saved = localStorage.getItem(GLASS_STORAGE_KEY);
    if (saved === 'solid' || saved === 'subtle' || saved === 'glass') {
      return saved;
    }
  } catch {
    // Ignore storage access issues
  }
  return 'solid';
}

export function useGlassLevel() {
  const [glassLevel, setGlassLevelState] = useState<GlassLevel>(
    readInitialGlassLevel
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-glass', glassLevel);

    try {
      localStorage.setItem(GLASS_STORAGE_KEY, glassLevel);
    } catch {
      // Ignore storage access issues
    }
  }, [glassLevel]);

  const setGlassLevel = useCallback((next: GlassLevel) => {
    setGlassLevelState(next);
  }, []);

  return { glassLevel, setGlassLevel };
}
