// ============================================================
// 주제도(choropleth) 엔진 — 계급 구분, 채색, 범례
// ============================================================
import { THEMES, PAL, CONTINENT_KO, INCOME_KO, BASEMAPS } from './config.js';
import { store, emit } from './store.js';
import { firstSymbolId, fmtByKey, escHtml } from './utils.js';

const LAYER_ID = 'atlas-theme';

// 분위수 기반 계급 경계 (7계급, 중복 제거)
function quantileBreaks(values, n = 7) {
  const sorted = [...values].sort((a, b) => a - b);
  const breaks = [];
  for (let i = 1; i < n; i++) {
    const v = sorted[Math.floor((sorted.length * i) / n)];
    if (breaks.length === 0 || v > breaks[breaks.length - 1]) breaks.push(v);
  }
  return breaks; // 오름차순, 최대 n-1개
}

function buildPaint(themeKey) {
  const t = THEMES[themeKey];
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
    // '5'(저소득, 밝음) → '1'(고소득, 진함)
    const colorOf = { 5: PAL.ordinal5[0], 4: PAL.ordinal5[1], 3: PAL.ordinal5[2], 2: PAL.ordinal5[3], 1: PAL.ordinal5[4] };
    return {
      color: ['match', ['get', t.prop], '1', colorOf[1], '2', colorOf[2], '3', colorOf[3], '4', colorOf[4], '5', colorOf[5], PAL.noData],
      legend: ['1', '2', '3', '4', '5'].map((k) => ({ color: colorOf[k], label: INCOME_KO[k] })),
    };
  }
  // 순차형: 분위수 계급
  const values = store.countries
    .map((r) => {
      const key = { P_POP: 'pop', P_DENSITY: 'density', P_GDPMD: 'gdpMd', P_GDPPC: 'gdppc' }[t.prop];
      return r[key];
    })
    .filter((v) => v != null && v > 0);
  const breaks = quantileBreaks(values);
  const colors = PAL.seq.slice(0, breaks.length + 1);
  const step = ['step', ['get', t.prop], colors[0]];
  breaks.forEach((b, i) => step.push(b, colors[i + 1]));
  const legend = colors.map((c, i) => {
    const lo = i === 0 ? null : breaks[i - 1];
    const hi = i < breaks.length ? breaks[i] : null;
    const f = (v) => fmtByKey(t.fmt, v);
    const label = lo == null ? `${f(hi)} 미만` : hi == null ? `${f(lo)} 이상` : `${f(lo)} ~ ${f(hi)}`;
    return { color: c, label };
  }).reverse(); // 큰 값이 위로
  return {
    color: ['case', ['==', ['typeof', ['get', t.prop]], 'number'], step, PAL.noData],
    legend,
  };
}

export function setTheme(key) {
  store.theme = key;
  applyTheme(store.map);
  renderLegend();
  emit('theme:changed', key);
}

// 스타일 교체 후에도 다시 호출됨
export function applyTheme(map) {
  if (!map || !store.ready) return;
  if (map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID);
  if (store.theme === 'none') return;
  if (!map.getSource('atlas-countries')) return; // ensureCoreSources 이후 호출됨
  const { color } = buildPaint(store.theme);
  // 호버 하이라이트(atlas-hit)·국경선보다 아래, 배경지도 위에 삽입
  const beforeId = map.getLayer('atlas-hit') ? 'atlas-hit' : firstSymbolId(map);
  map.addLayer({
    id: LAYER_ID, type: 'fill', source: 'atlas-countries',
    paint: { 'fill-color': color, 'fill-opacity': 0.8, 'fill-antialias': true },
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
  const tip = BASEMAPS[store.basemap]?.themeFriendly ? '' :
    `<div class="legend-tip">💡 배경지도를 '밝은 미니멀'이나 '백지도'로 바꾸면 더 잘 보여요.</div>`;
  box.innerHTML = `
    <div class="legend-title">${escHtml(t.label)}</div>
    ${rows}
    <div class="legend-row"><span class="swatch" style="background:${PAL.noData}"></span><span>자료 없음</span></div>
    ${t.src ? `<div class="legend-src">출처: ${escHtml(t.src)}</div>` : ''}
    ${tip}`;
  box.hidden = false;
}
