// ============================================================
// 오버레이 — 국경, 지명, 도시, 경위선, 회귀선, 밤낮, 지진, 지각판, 음영기복
// ============================================================
import { URLS, BASEMAPS, PAL, OVERLAYS, FUEL, AIRPORTS } from './config.js';
import { store, emit } from './store.js';
import { firstSymbolId, relTime, toast, escHtml } from './utils.js';
import { ensureDataset, reattachDatasetSources } from './datasets.js';

let quakesData = null;   // USGS 지진 캐시
let platesData = null;
let nightTimer = null;

// ---- 공통: 핵심 소스 보장 -------------------------------------
export function ensureCoreSources(map) {
  if (store.geojson && !map.getSource('atlas-countries')) {
    map.addSource('atlas-countries', { type: 'geojson', data: store.geojson });
  }
  if (store.labelPoints && !map.getSource('atlas-labels')) {
    map.addSource('atlas-labels', { type: 'geojson', data: store.labelPoints });
  }
  if (store.places && !map.getSource('atlas-places')) {
    map.addSource('atlas-places', { type: 'geojson', data: store.places });
  }
  if (!map.getSource('atlas-dem')) {
    map.addSource('atlas-dem', {
      type: 'raster-dem', encoding: 'terrarium',
      tiles: [URLS.terrainTiles], tileSize: 256, maxzoom: 15,
      attribution: '지형 데이터: Mapzen·AWS Open Data (SRTM 등)',
    });
  }
}

const isDark = () => !!BASEMAPS[store.basemap]?.dark;

function addBelowSymbols(map, layer) {
  if (map.getLayer(layer.id)) return;
  map.addLayer(layer, firstSymbolId(map));
}
function addTop(map, layer) {
  if (map.getLayer(layer.id)) return;
  map.addLayer(layer);
}
function rm(map, ...ids) {
  for (const id of ids) if (map.getLayer(id)) map.removeLayer(id);
}

// ---- 개별 오버레이 정의 ---------------------------------------
const defs = {
  hillshade: {
    add(map) {
      ensureCoreSources(map);
      addBelowSymbols(map, {
        id: 'ov-hillshade', type: 'hillshade', source: 'atlas-dem',
        maxzoom: 16,
        paint: {
          'hillshade-exaggeration': 0.42,
          'hillshade-shadow-color': '#2f3f52',
          'hillshade-highlight-color': '#ffffff',
        },
      });
    },
    remove(map) { rm(map, 'ov-hillshade'); },
  },

  borders: {
    add(map) {
      ensureCoreSources(map);
      addBelowSymbols(map, {
        id: 'ov-borders', type: 'line', source: 'atlas-countries',
        paint: {
          'line-color': isDark() ? 'rgba(255,255,255,0.65)' : 'rgba(70,85,105,0.55)',
          'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.4, 4, 0.9, 8, 1.6],
        },
      });
    },
    remove(map) { rm(map, 'ov-borders'); },
  },

  labels: {
    add(map) {
      ensureCoreSources(map);
      addTop(map, {
        id: 'ov-labels', type: 'symbol', source: 'atlas-labels', minzoom: 1.1,
        layout: {
          'text-field': ['get', 'nameKo'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 1, 9.5, 3, 12, 6, 16],
          'symbol-sort-key': ['*', -1, ['get', 'pop']],
          'text-padding': 6,
        },
        paint: isDark()
          ? { 'text-color': '#f3f6fb', 'text-halo-color': 'rgba(0,0,0,0.6)', 'text-halo-width': 1.4 }
          : { 'text-color': '#273449', 'text-halo-color': 'rgba(255,255,255,0.85)', 'text-halo-width': 1.4 },
      });
    },
    remove(map) { rm(map, 'ov-labels'); },
  },

  cities: {
    add(map) {
      ensureCoreSources(map);
      const capFilter = ['==', ['get', '_cap'], 1];
      addTop(map, {
        id: 'ov-cities-dot', type: 'circle', source: 'atlas-places', minzoom: 2,
        paint: {
          'circle-radius': ['case', capFilter, 4, 2.8],
          'circle-color': ['case', capFilter, PAL.accent, '#ffffff'],
          'circle-stroke-color': 'rgba(20,28,44,0.8)', 'circle-stroke-width': 1.2,
        },
      });
      addTop(map, {
        id: 'ov-cities-label', type: 'symbol', source: 'atlas-places', minzoom: 3,
        layout: {
          'text-field': ['get', '_name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['case', capFilter, 12, 10.5],
          'text-offset': [0, 0.9], 'text-anchor': 'top',
          'symbol-sort-key': ['*', -1, ['get', '_pop']],
        },
        paint: isDark()
          ? { 'text-color': '#e8edf6', 'text-halo-color': 'rgba(0,0,0,0.6)', 'text-halo-width': 1.2 }
          : { 'text-color': '#3a4658', 'text-halo-color': 'rgba(255,255,255,0.85)', 'text-halo-width': 1.2 },
      });
    },
    remove(map) { rm(map, 'ov-cities-dot', 'ov-cities-label'); },
  },

  graticule: {
    add(map) {
      if (!map.getSource('atlas-graticule')) {
        map.addSource('atlas-graticule', { type: 'geojson', data: buildGraticule() });
      }
      addBelowSymbols(map, {
        id: 'ov-graticule', type: 'line', source: 'atlas-graticule',
        paint: {
          'line-color': ['case', ['boolean', ['get', 'major'], false],
            'rgba(255,209,102,0.55)',
            isDark() ? 'rgba(160,190,235,0.35)' : 'rgba(90,120,170,0.3)'],
          'line-width': ['case', ['boolean', ['get', 'major'], false], 1.2, 0.6],
        },
      });
    },
    remove(map) { rm(map, 'ov-graticule'); },
  },

  tropics: {
    add(map) {
      if (!map.getSource('atlas-tropics')) {
        map.addSource('atlas-tropics', { type: 'geojson', data: buildTropics() });
      }
      addBelowSymbols(map, {
        id: 'ov-tropics', type: 'line', source: 'atlas-tropics',
        paint: {
          'line-color': 'rgba(235,104,52,0.75)',
          'line-width': 1.2, 'line-dasharray': [3, 2.5],
        },
      });
      addTop(map, {
        id: 'ov-tropics-label', type: 'symbol', source: 'atlas-tropics', minzoom: 1.4,
        layout: {
          'symbol-placement': 'line', 'symbol-spacing': 520,
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'], 'text-size': 10.5, 'text-offset': [0, -0.8],
        },
        paint: { 'text-color': '#eb6834', 'text-halo-color': isDark() ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.8)', 'text-halo-width': 1.2 },
      });
    },
    remove(map) { rm(map, 'ov-tropics', 'ov-tropics-label'); },
  },

  night: {
    add(map) {
      const data = buildNight();
      if (!map.getSource('atlas-night')) {
        map.addSource('atlas-night', { type: 'geojson', data: data.night });
      } else map.getSource('atlas-night').setData(data.night);
      if (!map.getSource('atlas-sun')) {
        map.addSource('atlas-sun', { type: 'geojson', data: data.sun });
      } else map.getSource('atlas-sun').setData(data.sun);
      addBelowSymbols(map, {
        id: 'ov-night', type: 'fill', source: 'atlas-night',
        paint: { 'fill-color': 'rgba(4,8,26,0.45)', 'fill-antialias': false },
      });
      addTop(map, {
        id: 'ov-sun-glow', type: 'circle', source: 'atlas-sun',
        paint: { 'circle-radius': 18, 'circle-color': 'rgba(255,209,102,0.25)', 'circle-blur': 1 },
      });
      addTop(map, {
        id: 'ov-sun', type: 'circle', source: 'atlas-sun',
        paint: { 'circle-radius': 6, 'circle-color': '#ffd166', 'circle-stroke-color': 'rgba(255,255,255,0.8)', 'circle-stroke-width': 1.5 },
      });
      clearInterval(nightTimer);
      nightTimer = setInterval(() => {
        const m = store.map;
        if (!m || !m.getSource('atlas-night')) return;
        const d = buildNight();
        m.getSource('atlas-night').setData(d.night);
        m.getSource('atlas-sun').setData(d.sun);
      }, 60_000);
    },
    remove(map) {
      rm(map, 'ov-night', 'ov-sun', 'ov-sun-glow');
      clearInterval(nightTimer); nightTimer = null;
    },
  },

  quakes: {
    async prepare() {
      if (quakesData) return;
      const res = await fetch(URLS.quakes);
      if (!res.ok) throw new Error('USGS 응답 오류');
      quakesData = await res.json();
      // 깊이(km)는 geometry의 3번째 좌표 → 표현식에서 쓸 수 있게 속성으로 복사
      for (const f of quakesData.features) {
        f.properties.depth = f.geometry?.coordinates?.[2] ?? 10;
      }
    },
    add(map) {
      if (!quakesData) return;
      if (!map.getSource('atlas-quakes')) {
        map.addSource('atlas-quakes', { type: 'geojson', data: quakesData });
      }
      addTop(map, {
        id: 'ov-quakes', type: 'circle', source: 'atlas-quakes',
        paint: {
          'circle-radius': ['interpolate', ['exponential', 1.6], ['get', 'mag'], 2.5, 2.5, 5, 6, 7, 16, 9, 30],
          'circle-color': ['step', ['coalesce', ['get', 'depth'], 10],
            PAL.quakeDepth[0], 70, PAL.quakeDepth[1], 300, PAL.quakeDepth[2]],
          'circle-opacity': 0.72,
          'circle-stroke-color': 'rgba(255,255,255,0.5)', 'circle-stroke-width': 0.6,
        },
      });
    },
    remove(map) { rm(map, 'ov-quakes'); },
  },

  plates: {
    async prepare() {
      if (platesData) return;
      const res = await fetch(URLS.plates);
      if (!res.ok) throw new Error('지각판 데이터 오류');
      platesData = await res.json();
    },
    add(map) {
      if (!platesData) return;
      if (!map.getSource('atlas-plates')) {
        map.addSource('atlas-plates', { type: 'geojson', data: platesData });
      }
      addBelowSymbols(map, {
        id: 'ov-plates', type: 'line', source: 'atlas-plates',
        paint: { 'line-color': 'rgba(255,140,66,0.85)', 'line-width': 1.6 },
      });
    },
    remove(map) { rm(map, 'ov-plates'); },
  },

  // ---- 교통·인프라 ----
  highways: {
    prepare() { return ensureDataset('roads'); },
    add(map) {
      if (!map.getSource('atlas-roads')) return;
      addBelowSymbols(map, {
        id: 'ov-roads', type: 'line', source: 'atlas-roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['case', ['==', ['get', 'hw'], 1], '#ff8f4d', 'rgba(255,143,77,0.55)'],
          'line-width': ['interpolate', ['linear'], ['zoom'],
            2, ['case', ['==', ['get', 'hw'], 1], 0.6, 0.3],
            6, ['case', ['==', ['get', 'hw'], 1], 1.6, 0.8],
            10, ['case', ['==', ['get', 'hw'], 1], 3, 1.6]],
        },
      });
    },
    remove(map) { rm(map, 'ov-roads'); },
  },

  railways: {
    prepare() { return ensureDataset('rail'); },
    add(map) {
      if (!map.getSource('atlas-rail')) return;
      addBelowSymbols(map, {
        id: 'ov-rail', type: 'line', source: 'atlas-rail',
        paint: {
          'line-color': isDark() ? 'rgba(220,228,240,0.8)' : 'rgba(70,80,100,0.85)',
          'line-width': ['interpolate', ['linear'], ['zoom'], 2, 0.5, 8, 1.3],
          'line-dasharray': [3, 2],
        },
      });
    },
    remove(map) { rm(map, 'ov-rail'); },
  },

  airtraffic: {
    add(map) {
      if (!map.getSource('atlas-air')) {
        map.addSource('atlas-air', {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features: AIRPORTS.map((a) => ({
              type: 'Feature',
              properties: { n: a.n, i: a.i, p: a.p },
              geometry: { type: 'Point', coordinates: a.c },
            })),
          },
        });
      }
      addTop(map, {
        id: 'ov-air-glow', type: 'circle', source: 'atlas-air',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'p'], 20, 8, 50, 16, 105, 30],
          'circle-color': 'rgba(255,209,102,0.18)', 'circle-blur': 0.8,
        },
      });
      addTop(map, {
        id: 'ov-air', type: 'circle', source: 'atlas-air',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'p'], 20, 3.5, 50, 7, 105, 13],
          'circle-color': '#ffd166', 'circle-opacity': 0.85,
          'circle-stroke-color': 'rgba(40,30,10,0.7)', 'circle-stroke-width': 1,
        },
      });
      addTop(map, {
        id: 'ov-air-label', type: 'symbol', source: 'atlas-air', minzoom: 2.2,
        layout: {
          'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['get', 'p'], 20, 10, 105, 14],
          'text-offset': [0, 1.1], 'text-anchor': 'top',
          'symbol-sort-key': ['-', 200, ['get', 'p']],
        },
        paint: { 'text-color': '#ffe6a8', 'text-halo-color': 'rgba(0,0,0,0.7)', 'text-halo-width': 1.3 },
      });
    },
    remove(map) { rm(map, 'ov-air', 'ov-air-glow', 'ov-air-label'); },
  },

  // ---- 지역 세분화 ----
  admin1: {
    async prepare() { await ensureDataset('admin1lines'); await ensureDataset('admin1labels'); },
    add(map) {
      if (map.getSource('atlas-admin1-lines')) {
        addBelowSymbols(map, {
          id: 'ov-admin1', type: 'line', source: 'atlas-admin1-lines', minzoom: 2.2,
          paint: {
            'line-color': isDark() ? 'rgba(255,255,255,0.38)' : 'rgba(95,110,135,0.5)',
            'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.4, 8, 1.1],
            'line-dasharray': [2, 2],
          },
        });
      }
      if (map.getSource('atlas-admin1-labels')) {
        addTop(map, {
          id: 'ov-admin1-label', type: 'symbol', source: 'atlas-admin1-labels', minzoom: 4,
          layout: {
            'text-field': ['get', 'n'],
            'text-font': ['Noto Sans Regular'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 4, 9.5, 8, 13],
            'text-letter-spacing': 0.04,
            'symbol-sort-key': ['get', 'r'],
            'text-padding': 4,
          },
          paint: isDark()
            ? { 'text-color': 'rgba(210,220,238,0.85)', 'text-halo-color': 'rgba(0,0,0,0.55)', 'text-halo-width': 1.1 }
            : { 'text-color': 'rgba(80,95,120,0.95)', 'text-halo-color': 'rgba(255,255,255,0.8)', 'text-halo-width': 1.1 },
        });
      }
    },
    remove(map) { rm(map, 'ov-admin1', 'ov-admin1-label'); },
  },

  citypop: {
    prepare() { return ensureDataset('citypop'); },
    add(map) {
      if (!map.getSource('atlas-citypop')) return;
      addTop(map, {
        id: 'ov-citypop', type: 'circle', source: 'atlas-citypop',
        paint: {
          // 원 넓이가 인구에 비례하도록 반지름 = sqrt(인구) 스케일
          'circle-radius': ['interpolate', ['linear'], ['sqrt', ['get', 'p']],
            100, 1.2, 700, 2.8, 1400, 5, 3200, 9, 5600, 15],
          'circle-color': 'rgba(232,123,164,0.5)',
          'circle-stroke-color': '#e87ba4', 'circle-stroke-width': 0.8,
        },
      });
    },
    remove(map) { rm(map, 'ov-citypop'); },
  },

  powerplants: {
    prepare() { return ensureDataset('powerplants'); },
    add(map) {
      if (!map.getSource('atlas-powerplants')) return;
      const fuelMatch = ['match', ['get', 'f']];
      for (const k of FUEL.order) fuelMatch.push(k, FUEL.map[k].color);
      fuelMatch.push('#9aa3af');
      addTop(map, {
        id: 'ov-pp', type: 'circle', source: 'atlas-powerplants',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'c'], 200, 2.2, 1000, 4, 3000, 7, 8000, 12, 20000, 20],
          'circle-color': fuelMatch,
          'circle-opacity': 0.82,
          'circle-stroke-color': 'rgba(0,0,0,0.35)', 'circle-stroke-width': 0.5,
        },
      });
    },
    remove(map) { rm(map, 'ov-pp'); },
  },
};

// ---- 상태 관리 ------------------------------------------------
export async function setOverlay(key, enabled, { manual = true } = {}) {
  const map = store.map;
  if (!map || !defs[key]) return;
  if (manual) store.overlayManual[key] = true;
  store.overlays[key] = enabled;
  try {
    if (enabled && defs[key].prepare) await defs[key].prepare();
    // prepare(다운로드) 대기 중 사용자가 다시 토글했다면 이 호출은 무효
    if (store.overlays[key] !== enabled) return;
    if (enabled) defs[key].add(map); else defs[key].remove(map);
  } catch (e) {
    console.error(`overlay ${key}`, e);
    store.overlays[key] = false;
    toast(`'${OVERLAYS.find((o) => o.key === key)?.label}' 데이터를 불러오지 못했어요.`);
  }
  emit('overlays:changed');
}

// 스타일 교체 후 현재 상태 복원
export function reapplyOverlays(map) {
  ensureCoreSources(map);
  reattachDatasetSources(); // 지연 로드된 도로·철도·발전소 소스 재등록
  for (const { key } of OVERLAYS) {
    if (store.overlays[key]) {
      try { defs[key].add(map); } catch (e) { console.error(`reapply ${key}`, e); }
    }
  }
}

// 배경지도에 따라 auto 오버레이(지명·도시)의 기본값 결정
export function applyAutoOverlayDefaults() {
  if (store.quizActive) return; // 퀴즈 중 배경 전환으로 나라 이름이 되켜지면 정답 노출
  const needs = !!BASEMAPS[store.basemap]?.needsLabels;
  for (const { key, def } of OVERLAYS) {
    if (def === 'auto' && !store.overlayManual[key]) {
      store.overlays[key] = needs;
    } else if (store.overlays[key] === undefined) {
      store.overlays[key] = def === true;
    }
  }
  emit('overlays:changed');
}

// 지진 팝업 배선 (초기 1회)
export function wireQuakePopups(map, maplibregl) {
  map.on('click', 'ov-quakes', (e) => {
    const f = e.features?.[0];
    if (!f) return;
    const p = f.properties;
    const depth = f.geometry.coordinates[2];
    new maplibregl.Popup({ closeButton: true, maxWidth: '260px' })
      .setLngLat(e.lngLat)
      .setHTML(`<div class="quake-pop"><b>M ${Number(p.mag).toFixed(1)}</b> · 깊이 ${Math.round(depth)} km<br>
        <span>${p.place || ''}</span><br><small>${relTime(Number(p.time))}</small></div>`)
      .addTo(map);
  });
  map.on('mouseenter', 'ov-quakes', () => { map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', 'ov-quakes', () => { map.getCanvas().style.cursor = ''; });

  // 발전소 팝업
  map.on('click', 'ov-pp', (e) => {
    const f = e.features?.[0]; if (!f) return;
    const p = f.properties;
    const fuel = FUEL.map[p.f]?.label || '기타';
    new maplibregl.Popup({ closeButton: true, maxWidth: '240px' })
      .setLngLat(e.lngLat)
      .setHTML(`<div class="quake-pop"><b>${escHtml(p.n || '발전소')}</b><br>
        <span>연료: ${fuel} · 설비 ${Number(p.c).toLocaleString('ko-KR')} MW</span></div>`)
      .addTo(map);
  });
  // 공항 팝업
  map.on('click', 'ov-air', (e) => {
    const f = e.features?.[0]; if (!f) return;
    const p = f.properties;
    new maplibregl.Popup({ closeButton: true, maxWidth: '240px' })
      .setLngLat(e.lngLat)
      .setHTML(`<div class="quake-pop"><b>${escHtml(p.n)} 공항</b> (${escHtml(p.i)})<br>
        <span>연 여객 약 ${p.p}백만 명</span><br><small>ACI World, 2023 잠정</small></div>`)
      .addTo(map);
  });
  // 도시 인구 팝업
  map.on('click', 'ov-citypop', (e) => {
    const f = e.features?.[0]; if (!f) return;
    const p = f.properties;
    new maplibregl.Popup({ closeButton: true, maxWidth: '220px' })
      .setLngLat(e.lngLat)
      .setHTML(`<div class="quake-pop"><b>${escHtml(p.n)}</b>${p.cap ? ' ★수도' : ''}<br>
        <span>도시권 인구 약 ${Number(p.p).toLocaleString('ko-KR')}명</span><br><small>Natural Earth 추정(POP_MAX)</small></div>`)
      .addTo(map);
  });
  for (const lyr of ['ov-pp', 'ov-air', 'ov-citypop']) {
    map.on('mouseenter', lyr, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', lyr, () => { map.getCanvas().style.cursor = ''; });
  }
}

// ---- 데이터 생성기 --------------------------------------------
function buildGraticule() {
  const features = [];
  for (let lon = -180; lon <= 180; lon += 10) {
    const coords = [];
    for (let lat = -85; lat <= 85; lat += 2.5) coords.push([lon, lat]);
    features.push({ type: 'Feature', properties: { major: lon === 0 }, geometry: { type: 'LineString', coordinates: coords } });
  }
  for (let lat = -80; lat <= 80; lat += 10) {
    const coords = [];
    for (let lon = -180; lon <= 180; lon += 2.5) coords.push([lon, lat]);
    features.push({ type: 'Feature', properties: { major: lat === 0 }, geometry: { type: 'LineString', coordinates: coords } });
  }
  return { type: 'FeatureCollection', features };
}

function buildTropics() {
  const lines = [
    [23.4368, '북회귀선 23.4°N'], [-23.4368, '남회귀선 23.4°S'],
    [66.5633, '북극권 66.6°N'], [-66.5633, '남극권 66.6°S'],
  ];
  return {
    type: 'FeatureCollection',
    features: lines.map(([lat, name]) => {
      const coords = [];
      for (let lon = -180; lon <= 180; lon += 2) coords.push([lon, lat]);
      return { type: 'Feature', properties: { name }, geometry: { type: 'LineString', coordinates: coords } };
    }),
  };
}

// 태양 직하점 계산 → 밤 영역 폴리곤 + 태양 위치
export function buildNight(date = new Date()) {
  const rad = Math.PI / 180;
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const dayOfYear = (date.getTime() - start) / 86400000;
  const decl = -23.44 * Math.cos(rad * (360 / 365) * (dayOfYear + 10)); // 태양 적위(근사)
  const B = rad * (360 / 365) * (dayOfYear - 81);
  const eotMin = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B); // 균시차(분)
  const hours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  const subLon = ((-15 * (hours - 12 + eotMin / 60)) + 540) % 360 - 180; // 태양 직하 경도
  const d = Math.max(0.2, Math.abs(decl)) * Math.sign(decl || 1); // 적위 0 근처 발산 방지

  const ring = [];
  for (let i = 0; i <= 180; i++) {
    const lon = subLon - 180 + i * 2;
    const ha = rad * (lon - subLon); // 시간각
    const lat = Math.atan(-Math.cos(ha) / Math.tan(rad * d)) / rad;
    ring.push([lon, lat]);
  }
  const poleLat = d > 0 ? -90 : 90; // 태양 반대쪽 극을 포함해 밤 영역을 닫음
  ring.push([subLon + 180, poleLat], [subLon - 180, poleLat], ring[0]);

  return {
    night: {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }],
    },
    sun: {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [subLon, decl] } }],
    },
  };
}
