import { useCallback, useEffect, useLayoutEffect, useState } from 'react';

export type ThemePref = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';
export const THEME_KEY = 'ww2map-theme'; // keep in sync with the inline script in index.html

const query = () => window.matchMedia('(prefers-color-scheme: dark)');

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch { return 'system'; }
}

/** Theme preference (System | Light | Dark) and the effective theme it resolves to. */
export function useTheme() {
  const [pref, setPrefState] = useState<ThemePref>(readPref);
  const [os, setOs] = useState<Theme>(() => (query().matches ? 'dark' : 'light'));

  useEffect(() => {
    const q = query();
    const on = () => setOs(q.matches ? 'dark' : 'light');
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);

  // Layout effect so the attribute is set before child effects (the map) read CSS tokens.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (pref === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', pref);
  }, [pref]);

  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    try { if (p === 'system') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, p); } catch { /* private mode */ }
  }, []);

  return { pref, setPref, theme: (pref === 'system' ? os : pref) as Theme };
}
