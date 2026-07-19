// ============================================================
// 국가 검색 — 한글/영문/수도 이름으로 찾기
// ============================================================
import { URLS } from './config.js';
import { store } from './store.js';
import { debounce, escHtml } from './utils.js';
import { flyToCountry } from './globe.js';

let input, listBox, items = [], cursor = -1;

export function initSearch() {
  input = document.getElementById('search-input');
  listBox = document.getElementById('search-list');

  input.addEventListener('input', debounce(() => update(input.value), 120));
  input.addEventListener('focus', () => update(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(cursor >= 0 ? cursor : 0); }
    else if (e.key === 'Escape') closeList();
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-wrap')) closeList();
  });
  listBox.addEventListener('click', (e) => {
    const li = e.target.closest('[data-idx]');
    if (li) pick(Number(li.dataset.idx));
  });
}

function score(r, q) {
  const names = [r.nameKo, r.commonKo, r.officialKo, r.nameEn, r.capital, r.iso3, r.iso2]
    .filter(Boolean).map((s) => String(s).toLowerCase());
  let best = -1;
  for (const n of names) {
    if (n === q) best = Math.max(best, 100);
    else if (n.startsWith(q)) best = Math.max(best, 80 - n.length * 0.1);
    else if (n.includes(q)) best = Math.max(best, 50 - n.length * 0.1);
  }
  return best;
}

function update(qRaw) {
  const q = qRaw.trim().toLowerCase();
  if (!q || !store.ready) { closeList(); return; }
  items = store.countries
    .filter((r) => r.iso3 !== 'ATA')
    .map((r) => ({ r, s: score(r, q) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || (b.r.pop || 0) - (a.r.pop || 0))
    .slice(0, 8)
    .map((x) => x.r);
  cursor = -1;
  if (!items.length) { closeList(); return; }
  listBox.innerHTML = items.map((r, i) => `
    <li data-idx="${i}">
      ${r.iso2 ? `<img src="${URLS.flag(r.iso2, 40)}" alt="" onerror="this.remove()">` : '<span class="flag-ph"></span>'}
      <b>${escHtml(r.nameKo)}</b>
      <span class="search-cap">${escHtml(r.capital || r.nameEn || '')}</span>
    </li>`).join('');
  listBox.hidden = false;
}

function move(d) {
  if (listBox.hidden) return;
  cursor = (cursor + d + items.length) % items.length;
  [...listBox.children].forEach((li, i) => li.classList.toggle('active', i === cursor));
}

function pick(i) {
  const r = items[i];
  if (!r) return;
  closeList();
  input.value = '';
  input.blur();
  flyToCountry(r.iso3);
}

function closeList() { listBox.hidden = true; cursor = -1; }
