import { useCallback, useLayoutEffect, useState } from 'react';

export type Theme = 'light' | 'dark';
export type ThemePref = Theme;
export const THEME_KEY = 'ww2map-theme'; // keep in sync with the inline script in index.html

const query = () => window.matchMedia('(prefers-color-scheme: dark)');

/** Saved choice, else the OS preference (first visit). A legacy stored "system" is dropped, so it resolves to the OS once. */
function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'light' || v === 'dark') return v;
    if (v !== null) localStorage.removeItem(THEME_KEY); // migrate legacy "system" (or junk)
  } catch { /* private mode */ }
  return query().matches ? 'dark' : 'light';
}

/** Light or Dark. First visit follows the OS; once the reader picks, their choice is stored and kept. */
export function useTheme() {
  const [pref, setPrefState] = useState<ThemePref>(readPref);

  // Layout effect so the attribute is set before child effects (the map) read CSS tokens.
  useLayoutEffect(() => { document.documentElement.setAttribute('data-theme', pref); }, [pref]);

  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    try { localStorage.setItem(THEME_KEY, p); } catch { /* private mode */ }
  }, []);

  return { pref, setPref, theme: pref as Theme };
}
