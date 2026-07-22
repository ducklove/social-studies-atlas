// ============================================================
// 지구본 핵심 — 지도 초기화, 배경지도 전환, 대기, 상호작용
// ============================================================
import { BASEMAPS, SKY, PAL, makeStyle } from './config.js';
import { store, emit } from './store.js';
import { firstSymbolId, zoomForArea, toast, escHtml, prefersReducedMotion } from './utils.js';
import { ensureCoreSources, reapplyOverlays, applyAutoOverlayDefaults, wireQuakePopups } from './overlays.js';
import { applyTheme, renderLegend } from './themes.js';

let hoveredId = null;
let spinning = false;
let terrainOn = false;
let styleFailCount = 0;
const tipEl = () => document.getElementById('hover-tip');

export function initMap() {
  const def = BASEMAPS[store.basemap];
  const map = new maplibregl.Map({
    container: 'map',
    style: def.kind === 'url' ? def.url : makeStyle(def.factory, null),
    center: [127.5, 15],
    zoom: 1.7,
    minZoom: 0.4,
    maxZoom: 18.5,
    maxPitch: 72,
    hash: false,
    attributionControl: { compact: true },
    canvasContextAttributes: { antialias: true },
    localIdeographFontFamily: "'Pretendard Variable', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif",
  });
  store.map = map;

  // ---- 컨트롤 ----
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
  try { map.addControl(new maplibregl.GlobeControl(), 'bottom-right'); } catch { /* 구버전 대응 */ }
  map.addControl(new maplibregl.FullscreenControl(), 'bottom-right');
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-left');
  map.addControl(makeButtonControl([
    { id: 'btn-terrain', icon: '⛰️', title: '3D 지형 켜기/끄기', onClick: () => setTerrain(!terrainOn) },
    { id: 'btn-spin', icon: '🔄', title: '자동 회전 켜기/끄기', onClick: () => setSpin(!spinning) },
    { id: 'btn-home', icon: '🏠', title: '처음 화면으로', onClick: goHome },
  ]), 'bottom-right');

  // ---- 스타일이 (다시) 로드될 때마다 우리 레이어 복원 ----
  map.on('style.load', () => {
    styleFailCount = 0;
    try { map.setProjection && map.setProjection({ type: 'globe' }); } catch (e) { console.warn('projection', e); }
    try { map.setSky(SKY); } catch (e) { console.warn('sky', e); }
    koreanizeBasemapLabels(map);
    if (store.ready) rebuildAtlasLayers(map);
    if (terrainOn) applyTerrain(true, { silent: true });
    emit('style:ready');
  });

  // 스타일 로드 실패(오프라인 등) → 내장 백지도로 폴백
  map.on('error', (e) => {
    const msg = String(e?.error?.message || '');
    if (/style|Failed to fetch|NetworkError/i.test(msg) && styleFailCount === 0 && BASEMAPS[store.basemap].kind === 'url') {
      styleFailCount++;
      toast('배경지도를 불러오지 못해 내장 백지도로 전환합니다.');
      setBasemap('paper');
    }
  });

  // ---- 상호작용 ----
  map.on('mousemove', (e) => updateCoordsReadout(e.lngLat));
  map.on('mousemove', 'atlas-hit', onHoverMove);
  map.on('mouseleave', 'atlas-hit', onHoverLeave);
  map.on('click', 'atlas-hit', (e) => {
    if (store.koreaActive) return; // 국내 뷰에서는 시·도 클릭(kr-fill)만 처리
    const f = e.features?.[0];
    if (!f) return;
    const iso3 = f.properties.P_ISO3;
    if (store.quizActive) { emit('quiz:guess', iso3); return; }
    selectCountry(iso3);
  });
  map.on('click', (e) => {
    // 국가 밖(바다) 클릭 → 선택 해제 (퀴즈·국내 뷰 중에는 무시)
    if (store.quizActive || store.koreaActive) return;
    const hits = map.queryRenderedFeatures(e.point, { layers: map.getLayer('atlas-hit') ? ['atlas-hit'] : [] });
    if (!hits.length) selectCountry(null);
  });
  for (const ev of ['dragstart', 'zoomstart', 'rotatestart']) {
    map.on(ev, () => { if (spinning && !store.tourActive) setSpin(false, { silent: true }); });
  }
  map.on('moveend', () => { if (spinning) spinStep(); });

  // 최소 줌에서 휠을 더 밀어 축소하면 → 태양계 뷰(지구 중심) 진입
  let zoomOutAccum = 0, zoomOutTimer = null;
  map.getCanvas().addEventListener('wheel', (e) => {
    if (store.solarActive || store.quizActive || store.tourActive) return;
    if (e.deltaY <= 0 || map.getZoom() > map.getMinZoom() + 0.05) { zoomOutAccum = 0; return; }
    zoomOutAccum += e.deltaY;
    clearTimeout(zoomOutTimer);
    zoomOutTimer = setTimeout(() => { zoomOutAccum = 0; }, 900);
    if (zoomOutAccum > 260) { zoomOutAccum = 0; emit('solar:enter'); }
  }, { passive: true });

  // 확대/축소에 따라 국내 뷰 자동 전환 (한국 ↔ 지구본 연속 탐색)
  map.on('moveend', () => {
    if (store.quizActive || store.tourActive || store.solarActive) return;
    // 퀴즈 시작·결과 화면(quizActive=false지만 카드 표시 중)에서도 자동 전환 금지
    if (!document.getElementById('quiz-card')?.hidden) return;
    const z = map.getZoom();
    const c = map.getCenter();
    const lng = ((c.lng + 540) % 360) - 180;
    // 본토·제주 상자 + 울릉도·독도 상자 (후쿠오카 등 규슈는 제외)
    const inKorea = (lng > 124.5 && lng < 130.0 && c.lat > 33.0 && c.lat < 39.7)
      || (lng > 129.5 && lng < 132.5 && c.lat > 35.5 && c.lat < 39.0);
    const nearKorea = lng > 120 && lng < 136 && c.lat > 29 && c.lat < 43;
    if (!store.koreaActive && z >= 5.8 && inKorea) emit('korea:auto-enter');
    else if (store.koreaActive && (z < 4.6 || !nearKorea)) emit('korea:auto-exit');
  });

  wireQuakePopups(map, maplibregl);
  return map;
}

// 데이터 준비 완료 후 호출 — 소스·상호작용 레이어 구성
export function onDataReady() {
  applyAutoOverlayDefaults();
  schedulePollBuild();
}

// 스타일 로드 시점과 무관하게 레이어 구축을 보장하는 폴링
// (style.load 이벤트가 지연·유실되는 환경 대비. isStyleLoaded()는 타일까지
//  요구해 지나치게 엄격하므로, 실제 시도 후 성공 여부로 판단)
let buildTimer = null;
function schedulePollBuild() {
  const map = store.map;
  if (!store.ready || !map) return;
  const tryBuild = () => {
    try { rebuildAtlasLayers(map); return !!map.getLayer('atlas-hit'); }
    catch { return false; }
  };
  clearInterval(buildTimer);
  if (tryBuild()) return;
  buildTimer = setInterval(() => { if (tryBuild()) clearInterval(buildTimer); }, 400);
  setTimeout(() => clearInterval(buildTimer), 60_000);
}

function rebuildAtlasLayers(map) {
  ensureCoreSources(map);
  ensureInteractionLayers(map);
  applyTheme(map);
  reapplyOverlays(map);
}

function ensureInteractionLayers(map) {
  if (!map.getSource('atlas-countries')) return;
  const dark = !!BASEMAPS[store.basemap]?.dark;
  if (!map.getLayer('atlas-hit')) {
    map.addLayer({
      id: 'atlas-hit', type: 'fill', source: 'atlas-countries',
      paint: {
        'fill-color': dark ? '#ffffff' : '#0b1526',
        'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], dark ? 0.14 : 0.08, 0],
      },
    }, firstSymbolId(map));
  }
  if (!map.getLayer('atlas-selected')) {
    map.addLayer({
      id: 'atlas-selected', type: 'line', source: 'atlas-countries',
      filter: ['==', ['get', 'P_ISO3'], store.selectedIso3 || ''],
      paint: {
        'line-color': PAL.accent, 'line-width': 2.4,
        'line-blur': 0.4,
      },
    });
  }
  if (!map.getLayer('atlas-flash')) {
    map.addLayer({
      id: 'atlas-flash', type: 'fill', source: 'atlas-countries',
      filter: ['==', ['get', 'P_ISO3'], ''],
      paint: { 'fill-color': PAL.accent, 'fill-opacity': 0.3 },
    });
  }
}

// ---- 호버 ----
function onHoverMove(e) {
  if (store.koreaActive) { hideTip(); return; } // 국내 뷰: 세계용 툴팁·하이라이트 억제
  const map = store.map;
  const f = e.features?.[0];
  if (!f) return;
  map.getCanvas().style.cursor = 'pointer';
  if (hoveredId !== null && hoveredId !== f.id) {
    map.setFeatureState({ source: 'atlas-countries', id: hoveredId }, { hover: false });
  }
  hoveredId = f.id;
  map.setFeatureState({ source: 'atlas-countries', id: f.id }, { hover: true });

  if (store.quizActive) { hideTip(); return; } // 퀴즈 중에는 정답 노출 방지
  const tip = tipEl();
  const rec = store.byIso3.get(f.properties.P_ISO3);
  if (tip && rec) {
    tip.hidden = false;
    tip.innerHTML = `
      ${rec.iso2 ? `<img src="https://flagcdn.com/w40/${rec.iso2.toLowerCase()}.png" alt="" onerror="this.remove()">` : ''}
      <b>${escHtml(rec.nameKo)}</b>${rec.capital ? `<span> · ${escHtml(rec.capital)}</span>` : ''}`;
    positionTip(tip, e.point);
  }
}
function positionTip(tip, point) {
  const pad = 14;
  const mapBox = store.map.getContainer().getBoundingClientRect();
  let x = point.x + pad, y = point.y + pad;
  if (x + tip.offsetWidth > mapBox.width - 8) x = point.x - tip.offsetWidth - pad;
  if (y + tip.offsetHeight > mapBox.height - 8) y = point.y - tip.offsetHeight - pad;
  tip.style.transform = `translate(${x}px, ${y}px)`;
}
function onHoverLeave() {
  const map = store.map;
  map.getCanvas().style.cursor = '';
  if (hoveredId !== null) {
    map.setFeatureState({ source: 'atlas-countries', id: hoveredId }, { hover: false });
    hoveredId = null;
  }
  hideTip();
}
function hideTip() { const t = tipEl(); if (t) t.hidden = true; }

// ---- 선택 ----
export function selectCountry(iso3) {
  store.selectedIso3 = iso3;
  const map = store.map;
  if (map.getLayer('atlas-selected')) {
    map.setFilter('atlas-selected', ['==', ['get', 'P_ISO3'], iso3 || '']);
  }
  emit('country:selected', iso3);
}

export function flyToCountry(iso3, { select = true } = {}) {
  const rec = store.byIso3.get(iso3);
  if (!rec) return;
  if (store.koreaActive) emit('korea:force-exit'); // 국내 뷰 중 검색·통계 이동은 세계 뷰로 복귀
  const center = rec.labelX != null ? [rec.labelX, rec.labelY]
    : rec.latlng ? [rec.latlng[1], rec.latlng[0]] : null;
  if (!center) return;
  setSpin(false, { silent: true });
  store.map.flyTo({ center, zoom: zoomForArea(rec.area), speed: 0.95, curve: 1.5, essential: true });
  if (select) selectCountry(iso3);
}

// 퀴즈 정답/오답 강조 깜빡임
export function flashCountry(iso3, color = PAL.accent, ms = 1500) {
  const map = store.map;
  if (!map.getLayer('atlas-flash')) return;
  map.setPaintProperty('atlas-flash', 'fill-color', color);
  map.setFilter('atlas-flash', ['==', ['get', 'P_ISO3'], iso3]);
  setTimeout(() => {
    if (map.getLayer('atlas-flash')) map.setFilter('atlas-flash', ['==', ['get', 'P_ISO3'], '']);
  }, ms);
}

// ---- 배경지도 전환 ----
export function setBasemap(key) {
  if (!BASEMAPS[key]) return;
  store.basemap = key;
  const def = BASEMAPS[key];
  const style = def.kind === 'url' ? def.url : makeStyle(def.factory, store.geojson);
  // 스타일 전면 교체 → style.load 핸들러 + 폴링이 레이어를 복원
  store.map.setStyle(style, { diff: false });
  applyAutoOverlayDefaults();
  schedulePollBuild();
  renderLegend();
  emit('basemap:changed', key);
}

// OpenFreeMap 벡터 스타일의 라벨을 한국어 우선으로 전환
function koreanizeBasemapLabels(map) {
  if (BASEMAPS[store.basemap]?.kind !== 'url') return;
  const koField = ['coalesce', ['get', 'name:ko'], ['get', 'name:latin'], ['get', 'name']];
  for (const layer of map.getStyle().layers || []) {
    if (layer.type !== 'symbol') continue;
    const tf = layer.layout?.['text-field'];
    if (!tf) continue;
    const s = JSON.stringify(tf);
    if (s.includes('name')) {
      try { map.setLayoutProperty(layer.id, 'text-field', koField); } catch { /* 무시 */ }
    }
  }
}

// ---- 3D 지형 ----
export function setTerrain(on) { applyTerrain(on); }
function applyTerrain(on, { silent = false } = {}) {
  const map = store.map;
  try {
    ensureCoreSources(map);
    if (on) {
      map.setTerrain({ source: 'atlas-dem', exaggeration: 1.35 });
      if (map.getPitch() < 30 && !store.tourActive) map.easeTo({ pitch: 55, duration: 800 });
    } else {
      map.setTerrain(null);
    }
    terrainOn = on;
    document.getElementById('btn-terrain')?.classList.toggle('active', on);
    if (!silent) toast(on ? '3D 지형을 켰어요. 산악 지역을 확대해 보세요! (Ctrl+드래그로 시점 회전)' : '3D 지형을 껐어요.');
  } catch (e) {
    console.error('terrain', e);
    if (!silent) toast('이 환경에서는 3D 지형을 사용할 수 없어요.');
  }
}
export function isTerrainOn() { return terrainOn; }

// ---- 자동 회전 ----
export function setSpin(on, { silent = false } = {}) {
  spinning = on;
  document.getElementById('btn-spin')?.classList.toggle('active', on);
  if (on) spinStep();
  else store.map.stop();
  if (!silent) toast(on ? '지구본이 천천히 회전합니다. 지도를 잡으면 멈춰요.' : '자동 회전을 멈췄어요.');
}
function spinStep() {
  const map = store.map;
  if (!spinning || document.hidden || store.tourActive) return;
  if (map.getZoom() > 4.2) { setSpin(false, { silent: true }); return; }
  const c = map.getCenter();
  map.easeTo({ center: [c.lng + 10, c.lat], duration: 2800, easing: (t) => t, essential: false });
}

function goHome() {
  setSpin(false, { silent: true });
  store.map.flyTo({ center: [127.5, 25], zoom: 1.7, pitch: 0, bearing: 0, speed: 1.1, essential: true });
  selectCountry(null);
}

// ---- 좌표 표시 ----
function updateCoordsReadout(lngLat) {
  const elCoords = document.getElementById('coords');
  if (!elCoords) return;
  const lat = lngLat.lat, lng = ((lngLat.lng + 540) % 360) - 180;
  const latS = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}`;
  const lngS = `${Math.abs(lng).toFixed(2)}°${lng >= 0 ? 'E' : 'W'}`;
  elCoords.textContent = `${latS} ${lngS} · 확대 ${store.map.getZoom().toFixed(1)}`;
}

// ---- 커스텀 버튼 컨트롤 ----
function makeButtonControl(buttons) {
  return {
    onAdd() {
      const div = document.createElement('div');
      div.className = 'maplibregl-ctrl maplibregl-ctrl-group atlas-btns';
      for (const b of buttons) {
        const btn = document.createElement('button');
        btn.id = b.id; btn.type = 'button'; btn.title = b.title;
        btn.textContent = b.icon;
        btn.addEventListener('click', b.onClick);
        div.append(btn);
      }
      return div;
    },
    onRemove() { },
  };
}

// 초기 인트로: 데이터 로드 후 서서히 회전 시작
// (동작 줄이기를 켠 사용자에게는 자동 회전을 시작하지 않음)
export function startIntro() {
  if (prefersReducedMotion()) return;
  setSpin(true, { silent: true });
}
