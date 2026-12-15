/* Projects page: pick a role and only its projects stay. */
(() => {
  const rows = [...document.querySelectorAll('.row')], count = document.querySelector('.filter-count');
  const buttons = [...document.querySelectorAll('.filter button')];
  const set = (r) => {
    let n = 0;
    rows.forEach((t) => { const on = r === 'all' || t.dataset.role === r; t.hidden = !on; if (on) n++; });
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.role === r)));
    count.textContent = r === 'all' ? '' : `Showing ${n} of ${rows.length}`;
  };
  buttons.forEach((b) => b.addEventListener('click', () => set(b.dataset.role)));
})();
