// ============================================================
// 국내 상세 뷰 — 대한민국 시·도 주제도 + 시·도별 통계
//   경계: 통계청(2018) · 인구: 행안부 주민등록(2024.12 근사)
//   GRDP: 통계청(2022 잠정)
// ============================================================
import { PAL } from './config.js';
import { store, on, emit } from './store.js';
import { fmtPop, fmtInt, escHtml, firstSymbolId } from './utils.js';
import { ensureDataset } from './datasets.js';
import { setSpin, selectCountry } from './globe.js';
import { setTheme } from './themes.js';

// 시·도 주제 지표 (고정 계급)
const METRICS = {
  pop: {
    label: '인구', unit: '명', src: '행안부 주민등록 2024.12 (근사)',
    // 모든 계급에 실제 시·도가 존재하도록 조정 (320만 경계: 경남·부산·서울 구분)
    prop: 'pop', breaks: [1_000_000, 1_500_000, 2_500_000, 3_200_000, 10_000_000],
    ramp: PAL.seq.slice(1, 7), fmt: (v) => `${fmtPop(v)} 명`,
  },
  density: {
    label: '인구밀도', unit: '명/km²', src: '인구(2024.12)·면적(지적통계) 기반 계산',
    prop: 'density', breaks: [150, 300, 800, 1500, 3000],
    ramp: PAL.co2Ramp, fmt: (v) => `${fmtInt(v)}명/km²`,
  },
  grdp: {
    label: 'GRDP(지역내총생산)', unit: '조원', src: '통계청 2022 (잠정)',
    prop: 'grdp', breaks: [30, 60, 100, 200, 400],
    ramp: PAL.elecRamp, fmt: (v) => `${fmtInt(v)}조원`,
  },
  grdpPc: {
    label: '1인당 GRDP', unit: '만원', src: 'GRDP(2022)÷인구 계산',
    prop: 'grdpPc', breaks: [3000, 3500, 4200, 5000, 6000],
    ramp: PAL.forestRamp, fmt: (v) => `${fmtInt(v)}만원`,
  },
};

let card;
let metric = 'density';
let selectedName = null;
let hoveredId = null;
let labelsFC = null; // 시·도 라벨 포인트 (lp 속성에서 생성)

export function initKorea() {
  card = document.getElementById('korea-card');
  card.addEventListener('click', (e) => {
    const t = e.target.closest('[data-k]');
    if (!t) return;
    if (t.dataset.k === 'exit') exitKorea();
    else if (t.dataset.k === 'metric') { metric = t.dataset.metric; applyLayers(); renderCard(); }
  });
  // 스타일 교체 후 복원 (100ms 지연 실행 시점에 활성 여부 재확인 — 유령 레이어 방지)
  on('style:ready', () => {
    if (store.koreaActive) setTimeout(() => { if (store.koreaActive) applyLayers(); }, 100);
  });
  // 다른 기능(검색 등)이 해외로 이동할 때 국내 뷰를 조용히 종료
  on('korea:force-exit', () => exitKorea({ fly: false }));
  // 확대/축소에 따른 자동 전환 (카메라는 그대로 두고 모드만 전환)
  on('korea:auto-enter', () => enterKorea({ fly: false }));
  on('korea:auto-exit', () => exitKorea({ fly: false }));
}

let entering = false;
let failedAt = 0;   // 데이터 로드 실패 백오프 (자동 재시도·토스트 반복 방지)
let prevTheme = 'none'; // 진입 전 세계 주제도 (이탈 시 복원)

export async function enterKorea({ fly = true } = {}) {
  if (store.koreaActive || entering) return;
  if (Date.now() - failedAt < 30_000) return; // 직전 실패 후 30초간 재시도 억제
  entering = true;
  try { await ensureDataset('korea'); } catch { failedAt = Date.now(); entering = false; return; }
  entering = false;
  // 로드 대기 중 다른 모드가 시작됐으면 진입 취소 (동시 활성 방지)
  if (store.koreaActive || store.solarActive || store.quizActive || store.tourActive) return;
  // 자동 진입(fly:false)은 로드 대기 중 사용자가 이미 줌아웃했을 수 있음 → 카메라 재검증
  if (!fly) {
    const z = store.map.getZoom();
    const c = store.map.getCenter();
    const lng = ((c.lng + 540) % 360) - 180;
    if (z < 5.4 || lng < 123 || lng > 133 || c.lat < 32 || c.lat > 40.5) return;
  }
  prevTheme = store.theme;
  store.koreaActive = true;
  document.body.classList.add('korea-active');
  setSpin(false, { silent: true });
  selectCountry(null);
  setTheme('none'); // 세계 주제도와 겹침 방지
  buildLabels();
  applyLayers();
  wireMapEvents();
  renderCard();
  card.hidden = false;
  if (fly) store.map.flyTo({ center: [127.85, 36.1], zoom: 6.1, pitch: 0, bearing: 0, speed: 0.9, essential: true });
  emit('korea:changed', true);
}

export function exitKorea({ fly = true } = {}) {
  if (!store.koreaActive) return;
  store.koreaActive = false;
  document.body.classList.remove('korea-active');
  selectedName = null;
  removeLayers();
  card.hidden = true;
  selectCountry(null); // 국내 뷰 중 세계 레이어에 쌓인 선택 상태 정리
  if (prevTheme !== 'none') setTheme(prevTheme); // 진입 전에 보던 세계 주제도 복원
  if (fly) store.map.flyTo({ center: [127.5, 25], zoom: 1.7, speed: 1.0, essential: true });
  emit('korea:changed', false);
}

export function isKoreaOpen() { return !!store.koreaActive; }

// ---- 레이어 ----
function buildLabels() {
  if (labelsFC) return;
  const data = store.datasets.korea;
  labelsFC = {
    type: 'FeatureCollection',
    features: data.features
      .filter((f) => f.properties.lp)
      .map((f) => ({
        type: 'Feature',
        properties: { dn: f.properties.dn, name: f.properties.name },
        geometry: { type: 'Point', coordinates: f.properties.lp },
      })),
  };
}

function stepColor(m) {
  const step = ['step', ['coalesce', ['get', m.prop], -1], m.ramp[0]];
  m.breaks.forEach((b, i) => step.push(b, m.ramp[i + 1]));
  return step;
}

function applyLayers() {
  const map = store.map;
  if (!map || !store.datasets.korea) return;
  if (!map.getSource('atlas-korea')) {
    try { map.addSource('atlas-korea', { type: 'geojson', data: store.datasets.korea }); }
    catch { return; } // 스타일 미준비 → style:ready에서 재시도
  }
  if (!map.getSource('atlas-korea-labels')) {
    map.addSource('atlas-korea-labels', { type: 'geojson', data: labelsFC });
  }
  const m = METRICS[metric];
  const before = map.getLayer('atlas-hit') ? 'atlas-hit' : firstSymbolId(map);
  if (map.getLayer('kr-fill')) map.removeLayer('kr-fill');
  map.addLayer({
    id: 'kr-fill', type: 'fill', source: 'atlas-korea',
    paint: {
      'fill-color': stepColor(m),
      'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.95, 0.82],
    },
  }, before);
  if (!map.getLayer('kr-line')) {
    map.addLayer({
      id: 'kr-line', type: 'line', source: 'atlas-korea',
      paint: { 'line-color': 'rgba(30,40,60,0.75)', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.8, 9, 1.8] },
    });
  }
  if (map.getLayer('kr-selected')) map.removeLayer('kr-selected');
  map.addLayer({
    id: 'kr-selected', type: 'line', source: 'atlas-korea',
    filter: ['==', ['get', 'name'], selectedName || ''],
    paint: { 'line-color': PAL.accent, 'line-width': 3 },
  });
  if (!map.getLayer('kr-label')) {
    map.addLayer({
      id: 'kr-label', type: 'symbol', source: 'atlas-korea-labels', minzoom: 5,
      layout: {
        'text-field': ['get', 'dn'],
        'text-font': ['Noto Sans Bold'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 5.5, 11, 9, 15],
      },
      paint: { 'text-color': '#1f2a3d', 'text-halo-color': 'rgba(255,255,255,0.9)', 'text-halo-width': 1.6 },
    });
  }
}

function removeLayers() {
  const map = store.map;
  for (const id of ['kr-fill', 'kr-line', 'kr-selected', 'kr-label']) {
    if (map.getLayer(id)) map.removeLayer(id);
  }
}

// ---- 상호작용 ----
let wired = false;
function wireMapEvents() {
  if (wired) return;
  wired = true;
  const map = store.map;
  map.on('mousemove', 'kr-fill', (e) => {
    const f = e.features?.[0]; if (!f) return;
    map.getCanvas().style.cursor = 'pointer';
    if (hoveredId !== null && hoveredId !== f.id) {
      map.setFeatureState({ source: 'atlas-korea', id: hoveredId }, { hover: false });
    }
    hoveredId = f.id;
    map.setFeatureState({ source: 'atlas-korea', id: f.id }, { hover: true });
  });
  map.on('mouseleave', 'kr-fill', () => {
    map.getCanvas().style.cursor = '';
    if (hoveredId !== null) {
      map.setFeatureState({ source: 'atlas-korea', id: hoveredId }, { hover: false });
      hoveredId = null;
    }
  });
  map.on('click', 'kr-fill', (e) => {
    const f = e.features?.[0]; if (!f || !store.koreaActive) return;
    selectedName = f.properties.name;
    if (map.getLayer('kr-selected')) map.setFilter('kr-selected', ['==', ['get', 'name'], selectedName]);
    renderCard();
  });
}

// ---- 카드 UI ----
function renderCard() {
  const m = METRICS[metric];
  const data = store.datasets.korea;
  const chips = Object.entries(METRICS).map(([k, mm]) =>
    `<button class="chip ${k === metric ? 'chip-on' : ''}" data-k="metric" data-metric="${k}">${mm.label}</button>`).join('');
  // 범례
  const legend = m.ramp.map((c, i) => {
    const lo = i === 0 ? null : m.breaks[i - 1];
    const hi = i < m.breaks.length ? m.breaks[i] : null;
    const label = lo == null ? `${m.fmt(hi)} 미만` : hi == null ? `${m.fmt(lo)} 이상` : `${m.fmt(lo)} ~ ${m.fmt(hi)}`;
    return `<div class="legend-row"><span class="swatch" style="background:${c}"></span><span>${label}</span></div>`;
  }).reverse().join('');
  // 선택 시·도 상세
  let detail = '<div class="panel-note">지도를 클릭하면 시·도 상세 정보가 나와요.</div>';
  const sel = selectedName && data.features.find((f) => f.properties.name === selectedName)?.properties;
  if (sel) {
    detail = `
      <h3>${escHtml(sel.dn)}</h3>
      <dl class="facts">
        <div class="fact"><dt>인구</dt><dd>${fmtPop(sel.pop)} 명 <small>(2024.12 근사)</small></dd></div>
        <div class="fact"><dt>면적</dt><dd>${fmtInt(sel.area)} km²</dd></div>
        <div class="fact"><dt>인구밀도</dt><dd>${fmtInt(sel.density)}명/km²</dd></div>
        <div class="fact"><dt>GRDP</dt><dd>${fmtInt(sel.grdp)}조원 <small>(2022 잠정)</small></dd></div>
        <div class="fact"><dt>1인당 GRDP</dt><dd>${fmtInt(sel.grdpPc)}만원</dd></div>
        ${sel.capital ? `<div class="fact"><dt>청사</dt><dd>${escHtml(sel.capital)}</dd></div>` : ''}
      </dl>`;
  }
  // 순위 미니 차트 (현재 지표 기준 상위 5)
  const ranked = [...data.features]
    .filter((f) => f.properties[m.prop] != null)
    .sort((a, b) => b.properties[m.prop] - a.properties[m.prop]);
  const max = ranked.length ? ranked[0].properties[m.prop] : 1;
  const top5 = ranked.slice(0, 5).map((f, i) => `
    <div class="kr-rank" data-k="metric-noop">
      <span class="rank-n">${i + 1}</span>
      <span class="rank-name">${escHtml(f.properties.dn)}</span>
      <span class="rank-bar"><i style="width:${Math.max(3, (f.properties[m.prop] / max) * 100)}%; background:${m.ramp[m.ramp.length - 1]}"></i></span>
      <span class="rank-v">${m.fmt(f.properties[m.prop])}</span>
    </div>`).join('');

  card.innerHTML = `
    <button class="panel-close" data-k="exit" title="세계 지도로">✕</button>
    <h2>🇰🇷 대한민국 시·도</h2>
    <div class="chips kr-metrics">${chips}</div>
    <div class="kr-legend">
      <div class="legend-title">${m.label} <small>(${escHtml(m.src)})</small></div>
      ${legend}
    </div>
    ${detail}
    <div class="panel-section">
      <h3>${m.label} 상위 5</h3>
      ${top5}
    </div>
    <div class="legend-src">경계: 통계청 행정구역(2018) · 수치는 교육용 근사값</div>
    <button class="btn" data-k="exit" style="margin-top:10px">🌍 세계 지도로 돌아가기</button>`;
}
