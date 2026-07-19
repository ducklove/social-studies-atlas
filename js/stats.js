// ============================================================
// 세계 통계 — 순위 막대 차트 (상위/하위 20개국)
// ============================================================
import { URLS, PAL } from './config.js';
import { store } from './store.js';
import { fmtPop, fmtArea, fmtDensity, fmtUsdMd, fmtUsd, escHtml } from './utils.js';
import { flyToCountry } from './globe.js';

const TABS = [
  { key: 'pop', label: '인구', get: (r) => r.pop, fmt: (v) => `${fmtPop(v)} 명` },
  { key: 'area', label: '면적', get: (r) => r.area, fmt: fmtArea },
  { key: 'density', label: '인구밀도', get: (r) => r.density, fmt: fmtDensity, minPop: 100_000 },
  { key: 'gdp', label: 'GDP', get: (r) => r.gdpMd, fmt: fmtUsdMd },
  { key: 'gdppc', label: '1인당 GDP', get: (r) => r.gdppc, fmt: fmtUsd, minPop: 100_000 },
];

let modal, curTab = 'pop', desc = true;

export function initStats() {
  modal = document.getElementById('stats-modal');
  modal.addEventListener('click', (e) => {
    if (e.target === modal || e.target.closest('[data-close]')) { closeStats(); return; }
    const tab = e.target.closest('[data-tab]');
    if (tab) { curTab = tab.dataset.tab; renderBody(); return; }
    const dir = e.target.closest('[data-dir]');
    if (dir) { desc = dir.dataset.dir === 'desc'; renderBody(); return; }
    const row = e.target.closest('[data-iso3]');
    if (row) { closeStats(); flyToCountry(row.dataset.iso3); }
  });
}

export function openStats() {
  renderShell();
  renderBody();
  modal.hidden = false;
}
export function closeStats() { modal.hidden = true; }
export function isStatsOpen() { return modal && !modal.hidden; }

function renderShell() {
  const recs = store.countries.filter((r) => r.iso3 !== 'ATA');
  const totalPop = recs.reduce((s, r) => s + (r.pop || 0), 0);
  const totalArea = recs.reduce((s, r) => s + (r.area || 0), 0);
  const un = recs.filter((r) => r.meta?.unMember).length;
  modal.innerHTML = `
    <div class="modal-card stats-card">
      <button class="panel-close" data-close title="닫기">✕</button>
      <h2>📊 세계 통계</h2>
      <div class="stat-tiles">
        <div class="tile"><div class="tile-v">${recs.length}</div><div class="tile-k">지도 위 나라·지역</div></div>
        <div class="tile"><div class="tile-v">${un}</div><div class="tile-k">유엔 회원국</div></div>
        <div class="tile"><div class="tile-v">${fmtPop(totalPop)}</div><div class="tile-k">세계 인구(추정)</div></div>
        <div class="tile"><div class="tile-v">${fmtArea(totalArea)}</div><div class="tile-k">육지 면적 합</div></div>
      </div>
      <div class="stats-controls">
        <div class="tabs" id="stats-tabs"></div>
        <div class="dir-toggle">
          <button data-dir="desc">상위 20</button><button data-dir="asc">하위 20</button>
        </div>
      </div>
      <div class="rank-list" id="stats-body"></div>
      <div class="legend-src">자료: Natural Earth(인구·GDP 추정), world-countries(면적) — 교육용 근사값</div>
    </div>`;
}

function renderBody() {
  const tabsEl = modal.querySelector('#stats-tabs');
  tabsEl.innerHTML = TABS.map((t) =>
    `<button data-tab="${t.key}" class="${t.key === curTab ? 'active' : ''}">${t.label}</button>`).join('');
  modal.querySelectorAll('[data-dir]').forEach((b) =>
    b.classList.toggle('active', (b.dataset.dir === 'desc') === desc));

  const tab = TABS.find((t) => t.key === curTab);
  const rows = store.countries
    .filter((r) => r.iso3 !== 'ATA' && tab.get(r) != null && tab.get(r) > 0)
    .filter((r) => !tab.minPop || (r.pop || 0) >= tab.minPop)
    .sort((a, b) => desc ? tab.get(b) - tab.get(a) : tab.get(a) - tab.get(b))
    .slice(0, 20);
  const max = Math.max(...rows.map((r) => tab.get(r)));
  const body = modal.querySelector('#stats-body');
  body.innerHTML = rows.map((r, i) => `
    <div class="rank-row" data-iso3="${r.iso3}" title="지도에서 보기">
      <span class="rank-n">${i + 1}</span>
      ${r.iso2 ? `<img src="${URLS.flag(r.iso2, 40)}" alt="" loading="lazy" onerror="this.remove()">` : '<span class="flag-ph"></span>'}
      <span class="rank-name">${escHtml(r.nameKo)}</span>
      <span class="rank-bar"><i style="width:0%; background:${PAL.bar}"></i></span>
      <span class="rank-v">${tab.fmt(tab.get(r))}</span>
    </div>`).join('');
  // 막대 애니메이션
  requestAnimationFrame(() => {
    body.querySelectorAll('.rank-row').forEach((row, i) => {
      const v = tab.get(rows[i]);
      row.querySelector('.rank-bar i').style.width = `${Math.max(1.5, (v / max) * 100)}%`;
    });
  });
  if (tab.minPop) {
    body.insertAdjacentHTML('beforeend',
      `<div class="legend-src">※ 인구 ${fmtPop(tab.minPop)} 명 미만의 나라는 제외</div>`);
  }
}
