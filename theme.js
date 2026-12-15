/* Dark mode: follows the visitor's device until they press the switch */
(() => {
  const root = document.documentElement, button = document.querySelector('.theme'), bar = document.querySelector('meta[name=theme-color]'), light = bar.content, device = matchMedia('(prefers-color-scheme: dark)');
  const saved = () => { try { return localStorage.theme; } catch { return null; } };
  const show = (dark) => { if (dark) root.dataset.theme = 'dark'; else delete root.dataset.theme; button.setAttribute('aria-pressed', dark); bar.content = dark ? '#150819' : light; };
  show(root.dataset.theme === 'dark');
  button.addEventListener('click', () => { const dark = root.dataset.theme !== 'dark'; try { localStorage.theme = dark ? 'dark' : 'light'; } catch {} show(dark); });
  device.addEventListener('change', () => { if (!saved()) show(device.matches); });
  addEventListener('storage', (e) => { if (e.key === 'theme') show(e.newValue ? e.newValue === 'dark' : device.matches); });
  addEventListener('pageshow', (e) => { if (e.persisted) show(saved() ? saved() === 'dark' : device.matches); });
})();
