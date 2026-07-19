// ============================================================
// 주제도(choropleth) 엔진 — 계급 구분, 채색, 범례
//   지원 유형: seq(분위수) · fixed(고정계급) · diverging · cat · ordinal
//              · koppen(기후구분/식생대) · religion
// ============================================================
import { THEMES, PAL, CONTINENT_KO, INCOME_KO, BASEMAPS, KOPPEN, RELIGION } from './config.js';
import { store, emit } from './store.js';
import { firstSymbolId, fmtByKey, escHtml } from './utils.js';
import { ensureDataset, reattachDatasetSources } from './datasets.js';

const LAYER_ID = 'atlas-theme';

// 분위수 기반 계급 경계 (7계급, 중복 제거)
function quantileBreaks(values, n = 7) {
  const sorted = [...values].sort((a, b) => a - b);
  const breaks = [];
  for (let i = 1; i < n; i++) {
    const v = sorted[Math.floor((sorted.length * i) / n)];
    if (breaks.length === 0 || v > breaks[breaks.length - 1]) breaks.push(v);
  }
  return breaks;
}

// 고정/분위수 계급 → step 표현식 + 범례
function stepPaint(t, colors, breaks) {
  const val = ['coalesce', ['get', t.prop], -9e15]; // 결측은 -9e15 표식
  const step = ['step', val, colors[0]];
  breaks.forEach((b, i) => step.push(b, colors[i + 1]));
  const legend = colors.map((c, i) => {
    const lo = i === 0 ? null : breaks[i - 1];
    const hi = i < breaks.length ? breaks[i] : null;
    const f = (v) => fmtByKey(t.fmt, v);
    const label = lo == null ? `${f(hi)} 미만` : hi == null ? `${f(lo)} 이상` : `${f(lo)} ~ ${f(hi)}`;
    return { color: c, label };
  }).reverse();
  const color = ['case', ['==', val, -9e15], PAL.noData, step];
  return { color, legend };
}

// 쾨펜 코드 → 그룹 판정
function koppenGroupOf(code, mode) {
  const A = code[0], B = code[1];
  if (mode === 'climate') {
    if (A === 'A') return 'A';
    if (A === 'B') return B === 'W' ? 'BW' : 'BS';
    if (A === 'C') return 'C';
    if (A === 'D') return 'D';
    return code === 'EF' ? 'EF' : 'ET';
  }
  if (A === 'A') return (B === 'f' || B === 'm') ? 'rain' : 'savanna';
  if (A === 'B') return B === 'W' ? 'desert' : 'steppe';
  if (A === 'C') return 'tempforest';
  if (A === 'D') return 'borealforest';
  return code === 'EF' ? 'ice' : 'tundra';
}

const ALL_KOPPEN = ['Af', 'Am', 'Aw', 'As', 'BWh', 'BWk', 'BSh', 'BSk',
  'Cfa', 'Cfb', 'Cfc', 'Csa', 'Csb', 'Csc', 'Cwa', 'Cwb', 'Cwc',
  'Dfa', 'Dfb', 'Dfc', 'Dfd', 'Dsa', 'Dsb', 'Dsc', 'Dsd', 'Dwa', 'Dwb', 'Dwc', 'Dwd',
  'ET', 'EF'];

function buildPaint(themeKey) {
  const t = THEMES[themeKey];

  if (t.type === 'koppen') {
    const mode = t.koppen; // 'climate' | 'veg'
    const table = mode === 'climate' ? KOPPEN.climate : KOPPEN.veg;
    const order = mode === 'climate' ? KOPPEN.order : KOPPEN.vegOrder;
    const match = ['match', ['get', 'code']];
    for (const code of ALL_KOPPEN) match.push(code, table[koppenGroupOf(code, mode)].color);
    match.push(PAL.noData);
    return {
      color: match, source: 'atlas-koppen', opacity: 0.82,
      legend: order.map((k) => ({ color: table[k].color, label: table[k].label })),
    };
  }

  if (t.type === 'religion') {
    const m = ['match', ['get', t.prop]];
    for (const k of RELIGION.order) m.push(k, RELIGION.map[k].color);
    m.push(PAL.noData);
    return {
      color: m,
      legend: RELIGION.order.filter((k) => k !== 'other').map((k) => ({ color: RELIGION.map[k].color, label: RELIGION.map[k].label })),
    };
  }

  if (t.type === 'cat') {
    const entries = Object.entries(PAL.continent).flat();
    return {
      color: ['match', ['get', t.prop], ...entries, PAL.noData],
      legend: Object.keys(PAL.continent)
        .filter((k) => !['Antarctica', 'Seven seas (open ocean)'].includes(k))
        .map((k) => ({ color: PAL.continent[k], label: CONTINENT_KO[k] || k })),
    };
  }

  if (t.type === 'ordinal') {
    const colorOf = { 5: PAL.ordinal5[0], 4: PAL.ordinal5[1], 3: PAL.ordinal5[2], 2: PAL.ordinal5[3], 1: PAL.ordinal5[4] };
    return {
      color: ['match', ['get', t.prop], '1', colorOf[1], '2', colorOf[2], '3', colorOf[3], '4', colorOf[4], '5', colorOf[5], PAL.noData],
      legend: ['1', '2', '3', '4', '5'].map((k) => ({ color: colorOf[k], label: INCOME_KO[k] })),
    };
  }

  if (t.type === 'fixed' || t.type === 'diverging') {
    const colors = PAL[t.ramp];
    return stepPaint(t, colors, t.breaks);
  }

  // seq: 분위수 계급 (pop/density/gdp/gdppc)
  const keyMap = { P_POP: 'pop', P_DENSITY: 'density', P_GDPMD: 'gdpMd', P_GDPPC: 'gdppc' };
  const values = store.countries.map((r) => r[keyMap[t.prop]]).filter((v) => v != null && v > 0);
  const breaks = quantileBreaks(values);
  const colors = PAL.seq.slice(0, breaks.length + 1);
  return stepPaint(t, colors, breaks);
}

export async function setTheme(key) {
  store.theme = key;
  const map = store.map;
  if (map && map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID);
  renderLegend();
  emit('theme:changed', key);
  const t = THEMES[key];
  if (t?.dataset) {
    try { await ensureDataset(t.dataset); } catch { return; }
    if (store.theme !== key) return; // 로딩 중 다른 주제로 변경됨
  }
  applyTheme(map);
}

// 스타일 교체 후에도 다시 호출됨 (동기 — 데이터는 이미 준비됨)
export function applyTheme(map) {
  if (!map || !store.ready) return;
  if (map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID);
  if (store.theme === 'none') return;
  const paint = buildPaint(store.theme);
  const source = paint.source || 'atlas-countries';
  if (source !== 'atlas-countries') reattachDatasetSources(); // 캐시된 koppen 소스 재등록
  if (!map.getSource(source)) return; // 소스 미준비 (지연로드 전)
  const beforeId = map.getLayer('atlas-hit') ? 'atlas-hit' : firstSymbolId(map);
  map.addLayer({
    id: LAYER_ID, type: 'fill', source,
    paint: { 'fill-color': paint.color, 'fill-opacity': paint.opacity ?? 0.8, 'fill-antialias': true },
  }, beforeId);
}

export function renderLegend() {
  const box = document.getElementById('legend');
  if (!box) return;
  if (store.theme === 'none') { box.hidden = true; box.innerHTML = ''; return; }
  const t = THEMES[store.theme];
  const { legend } = buildPaint(store.theme);
  const rows = legend.map((l) =>
    `<div class="legend-row"><span class="swatch" style="background:${l.color}"></span><span>${escHtml(l.label)}</span></div>`).join('');
  const cite = t.srcKey ? store.sources?.[t.srcKey]?.cite : t.src;
  const note = t.srcKey ? store.sources?.[t.srcKey]?.note : null;
  const showNoData = t.type !== 'koppen';
  const tip = BASEMAPS[store.basemap]?.themeFriendly || t.type === 'koppen' ? '' :
    `<div class="legend-tip">💡 배경지도를 '밝은 미니멀'이나 '백지도'로 바꾸면 더 잘 보여요.</div>`;
  box.innerHTML = `
    <div class="legend-title">${escHtml(t.label)}</div>
    ${rows}
    ${showNoData ? `<div class="legend-row"><span class="swatch" style="background:${PAL.noData}"></span><span>자료 없음</span></div>` : ''}
    ${cite ? `<div class="legend-src">출처: ${escHtml(cite)}</div>` : ''}
    ${note ? `<div class="legend-src">${escHtml(note)}</div>` : ''}
    ${tip}`;
  box.hidden = false;
}
