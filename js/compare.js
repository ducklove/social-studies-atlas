// ============================================================
// 나라 비교 — 두 나라의 통계 나란히 보기 + 지도 위 연결선
// ============================================================
import { URLS, PAL } from './config.js';
import { store, on } from './store.js';
import { fmtPop, fmtArea, fmtDensity, fmtUsdMd, fmtUsd, haversineKm, greatCircleArc, escHtml, toast } from './utils.js';

const METRICS = [
  { label: '인구', get: (r) => r.pop, fmt: (v) => `${fmtPop(v)} 명` },
  { label: '면적', get: (r) => r.area, fmt: fmtArea },
  { label: '인구밀도', get: (r) => r.density, fmt: fmtDensity },
  { label: 'GDP', get: (r) => r.gdpMd, fmt: fmtUsdMd },
  { label: '1인당 GDP', get: (r) => r.gdppc, fmt: fmtUsd },
];

let modal, slots = [null, null]; // iso3 두 개

export function initCompare() {
  modal = document.getElementById('compare-modal');
  on('compare:add', (iso3) => {
    addToSlot(iso3);
    openCompare();
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal || e.target.closest('[data-close]')) { closeCompare(); return; }
    const clear = e.target.closest('[data-clear]');
    if (clear) { slots[Number(clear.dataset.clear)] = null; render(); return; }
  });
  modal.addEventListener('input', (e) => {
    const inp = e.target.closest('[data-slot-input]');
    if (!inp) return;
    const listEl = modal.querySelector(`[data-slot-list="${inp.dataset.slotInput}"]`);
    const q = inp.value.trim().toLowerCase();
    if (!q) { listEl.innerHTML = ''; return; }
    const found = store.countries
      .filter((r) => r.iso3 !== 'ATA' && [r.nameKo, r.nameEn, r.capital].filter(Boolean)
        .some((n) => String(n).toLowerCase().includes(q)))
      .slice(0, 6);
    listEl.innerHTML = found.map((r) =>
      `<button class="chip" data-pick="${r.iso3}" data-slot="${inp.dataset.slotInput}">${escHtml(r.nameKo)}</button>`).join('');
  });
  modal.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-pick]');
    if (pick) { slots[Number(pick.dataset.slot)] = pick.dataset.pick; render(); }
  });
}

function addToSlot(iso3) {
  if (slots.includes(iso3)) return;
  if (!slots[0]) slots[0] = iso3;
  else if (!slots[1]) slots[1] = iso3;
  else slots[1] = iso3; // 둘 다 차 있으면 두 번째 교체
}

export function openCompare() {
  render();
  modal.hidden = false;
}
export function closeCompare() {
  modal.hidden = true;
  removeArc();
}
export function isCompareOpen() { return modal && !modal.hidden; }

function slotHead(r, idx, color) {
  if (!r) {
    return `<div class="cmp-slot empty">
      <div class="cmp-empty-hint">나라를 검색해 담아 보세요</div>
      <input type="text" data-slot-input="${idx}" placeholder="나라 이름…">
      <div class="chips" data-slot-list="${idx}"></div>
    </div>`;
  }
  return `<div class="cmp-slot" style="--slot-color:${color}">
    ${r.iso2 ? `<img class="cmp-flag" src="${URLS.flag(r.iso2, 160)}" alt="" onerror="this.style.display='none'">` : ''}
    <div class="cmp-name">${escHtml(r.nameKo)}</div>
    <div class="cmp-cap">${escHtml(r.capital || '')}</div>
    <button class="chip" data-clear="${idx}">바꾸기 ✕</button>
  </div>`;
}

function render() {
  const [a, b] = slots.map((s) => (s ? store.byIso3.get(s) : null));
  let body = '';
  if (a && b) {
    body = METRICS.map((mt) => {
      const va = mt.get(a), vb = mt.get(b);
      const max = Math.max(va || 0, vb || 0) || 1;
      const ratio = va && vb ? (va > vb ? va / vb : vb / va) : null;
      const bigger = va === vb ? null : (va || 0) > (vb || 0) ? a : b;
      return `<div class="cmp-metric">
        <div class="cmp-metric-head"><span>${mt.label}</span>
          ${ratio && ratio >= 1.05 ? `<small>${escHtml(bigger.nameKo)}가 약 ${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)}배</small>` : ''}
        </div>
        <div class="cmp-bar-row"><span class="cmp-v">${mt.fmt(va)}</span>
          <span class="cmp-bar left"><i style="width:${va ? Math.max(2, (va / max) * 100) : 0}%; background:${PAL.bar}"></i></span>
          <span class="cmp-bar right"><i style="width:${vb ? Math.max(2, (vb / max) * 100) : 0}%; background:${PAL.barB}"></i></span>
          <span class="cmp-v">${mt.fmt(vb)}</span>
        </div>
      </div>`;
    }).join('');
    // 수도 간 거리
    if (a.capitalLngLat && b.capitalLngLat) {
      const km = haversineKm(a.capitalLngLat, b.capitalLngLat);
      body += `<div class="cmp-dist">✈️ ${escHtml(a.capital || a.nameKo)} ↔ ${escHtml(b.capital || b.nameKo)}
        직선거리 약 <b>${Math.round(km).toLocaleString('ko-KR')} km</b></div>`;
      drawArc(a, b, km);
    }
  } else {
    body = '<div class="cmp-hint">두 나라를 모두 고르면 비교 결과가 나타나요.<br>지도에서 나라를 클릭한 뒤 <b>⚖️ 비교에 담기</b>를 눌러도 됩니다.</div>';
  }
  modal.innerHTML = `
    <div class="modal-card cmp-card">
      <button class="panel-close" data-close title="닫기">✕</button>
      <h2>⚖️ 나라 비교</h2>
      <div class="cmp-slots">
        ${slotHead(a, 0, PAL.bar)}
        <div class="cmp-vs">VS</div>
        ${slotHead(b, 1, PAL.barB)}
      </div>
      ${body}
    </div>`;
}

// 지도 위 대권 연결선
function drawArc(a, b, km) {
  const map = store.map;
  if (!map) return;
  try {
    const arc = greatCircleArc(a.capitalLngLat, b.capitalLngLat, 72);
    const data = {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: { km: Math.round(km) }, geometry: { type: 'LineString', coordinates: arc } }],
    };
    if (map.getSource('atlas-cmp-arc')) map.getSource('atlas-cmp-arc').setData(data);
    else map.addSource('atlas-cmp-arc', { type: 'geojson', data });
    if (!map.getLayer('atlas-cmp-arc')) {
      map.addLayer({
        id: 'atlas-cmp-arc', type: 'line', source: 'atlas-cmp-arc',
        paint: { 'line-color': PAL.accent, 'line-width': 2.2, 'line-dasharray': [2, 1.6] },
      });
    }
  } catch (e) { console.warn('compare arc', e); }
}

export function removeArc() {
  const map = store.map;
  if (!map) return;
  if (map.getLayer('atlas-cmp-arc')) map.removeLayer('atlas-cmp-arc');
  if (map.getSource('atlas-cmp-arc')) map.removeSource('atlas-cmp-arc');
}
