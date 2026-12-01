(() => {
  'use strict';

  const designs = Object.freeze([
    Object.freeze({
      id: 'classic-2026-08',
      label: 'Classic',
      css: '/designs/classic-2026-08.css?v=20260818-design-theme',
      defaultTheme: 'light'
    }),
    Object.freeze({
      id: 'poster-2026-08',
      label: 'Kinetic Poster',
      css: '/designs/poster-2026-08.css?v=20260818-design-theme',
      defaultTheme: 'dark'
    }),
    Object.freeze({
      id: 'portrait-2026-09',
      label: 'Portrait Archive',
      css: '/designs/portrait-2026-09.css?v=20260901-portrait-archive',
      defaultTheme: 'light'
    }),
    Object.freeze({
      id: 'signal-2026-10',
      label: 'Night Signal',
      css: '/designs/signal-2026-10.css?v=20261001-night-signal',
      defaultTheme: 'dark'
    }),
    Object.freeze({
      id: 'airmail-2026-10',
      label: 'Airmail',
      css: '/designs/airmail-2026-10.css?v=20261009-airmail',
      defaultTheme: 'light'
    }),
    Object.freeze({
      id: 'index-2026-10',
      label: 'Index',
      css: '/designs/index-2026-10.css?v=20261009-trio',
      defaultTheme: 'light'
    }),
    Object.freeze({
      id: 'terminal-2026-10',
      label: 'Terminal',
      css: '/designs/terminal-2026-10.css?v=20261009-trio',
      defaultTheme: 'dark'
    }),
    Object.freeze({
      id: 'riso-2026-10',
      label: 'Riso',
      css: '/designs/riso-2026-10.css?v=20261009-trio',
      defaultTheme: 'light'
    }),
    Object.freeze({
      id: 'survey-2026-11',
      label: 'Field Survey',
      css: '/designs/survey-2026-11.css?v=20261101-field-survey',
      defaultTheme: 'light'
    }),
    Object.freeze({
      id: 'whiteboard-2026-12',
      label: 'Whiteboard',
      css: '/designs/whiteboard-2026-12.css?v=20261201-whiteboard',
      script: '/designs/whiteboard-2026-12.js?v=20261201-whiteboard',
      defaultTheme: 'light'
    })
  ]);
  const latest = designs[designs.length - 1];
  const root = document.documentElement;
  const validTheme = (theme) => theme === 'light' || theme === 'dark';
  const themeKey = (design) => `wimTheme:${design.id}`;
  let requested = null;

  try {
    const query = new URLSearchParams(location.search).get('design');
    requested = query || sessionStorage.getItem('wimDesign');
  } catch (_) {}

  const selected = designs.find((design) => design.id === requested) || latest;
  const stylesheet = document.querySelector('link[data-site-design]');
  if (stylesheet) stylesheet.href = selected.css;
  root.dataset.design = selected.id;

  const themeFor = (design) => {
    let stored = null;
    try { stored = localStorage.getItem(themeKey(design)); } catch (_) {}
    return validTheme(stored) ? stored : design.defaultTheme;
  };

  const applyTheme = (design) => {
    const theme = themeFor(design);
    root.classList.toggle('dark-mode', theme === 'dark');
    root.dataset.theme = theme;
    return theme;
  };

  const setTheme = (design, theme) => {
    if (!validTheme(theme)) return applyTheme(design);
    try { localStorage.setItem(themeKey(design), theme); } catch (_) {}
    root.classList.toggle('dark-mode', theme === 'dark');
    root.dataset.theme = theme;
    return theme;
  };

  // Optional design-gated enhancement: a design may ship one small local
  // script. It is only fetched once that design is shown, and it must undo
  // itself when root.dataset.design changes to another design.
  const loadedScripts = new Set();
  const loadScript = (design) => {
    if (!design || typeof design.script !== 'string' || !design.script.startsWith('/designs/')) return;
    if (loadedScripts.has(design.script)) return;
    loadedScripts.add(design.script);
    const script = document.createElement('script');
    script.src = design.script;
    script.async = true;
    document.head.append(script);
  };

  applyTheme(selected);
  loadScript(selected);

  window.WIM_DESIGN_HISTORY = Object.freeze({
    designs,
    latest: latest.id,
    selected: selected.id,
    applyTheme,
    setTheme,
    themeFor,
    loadScript
  });
})();
