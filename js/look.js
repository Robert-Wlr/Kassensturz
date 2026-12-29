'use strict';

/* Hell oder dunkel. Läuft vor dem ersten Bild, damit nichts aufblitzt. Ohne Auswahl gilt die Einstellung des Geräts. */
const Look = (() => {
  const KEY = 'kassensturz-darstellung', root = document.documentElement, system = matchMedia('(prefers-color-scheme: dark)');
  const get = () => { try { const v = localStorage.getItem(KEY); return v === 'hell' || v === 'dunkel' ? v : ''; } catch { return ''; } };
  const apply = (v = get()) => {
    const dark = v ? v === 'dunkel' : system.matches;
    root.dataset.look = dark ? 'dunkel' : 'hell';
    document.querySelector('meta[name="theme-color"]').content = dark ? '#0B0D1C' : '#2438E8';
  };
  const set = (v) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* gilt dann nur bis zum Schließen */ } apply(v); };
  system.addEventListener('change', () => apply());
  apply();
  return { get, set };
})();
