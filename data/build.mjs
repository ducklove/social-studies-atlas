// ============================================================
// 주제도 데이터 전처리 — 원본(data/raw)을 사회과부도용 경량 스냅숏으로 가공
//   실행: node --max-old-space-size=2048 data/build.mjs
// ============================================================
import fs from 'fs';

const DIR = 'D:/Work/social-studies-atlas/data';
const RAW = `${DIR}/raw`;
const sources = {};
const round = (v, d = 2) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);

// ---- 간단 CSV 파서 (따옴표 처리) ----
function parseCsvLine(line) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else {
      if (c === '"') q = true;
      else if (c === ',') { out.push(cur); cur = ''; }
      else cur += c;
    }
  }
  out.push(cur);
  return out;
}

function writeJson(name, obj) {
  fs.writeFileSync(`${DIR}/${name}`, JSON.stringify(obj));
  const kb = Math.round(fs.statSync(`${DIR}/${name}`).size / 1024);
  console.log(`  → ${name}  ${kb}KB`);
}

// 라인 지오메트리 단순화 — 좌표 반올림 + 연속 중복 제거 (파일 경량화)
function simpCoords(coords, dec) {
  const m = 10 ** dec;
  const r = (p) => [Math.round(p[0] * m) / m, Math.round(p[1] * m) / m];
  if (typeof coords[0][0] === 'number') {
    const out = []; let prev = null;
    for (const p of coords) {
      const q = r(p);
      if (!prev || q[0] !== prev[0] || q[1] !== prev[1]) { out.push(q); prev = q; }
    }
    return out;
  }
  return coords.map((ls) => simpCoords(ls, dec)).filter((ls) => ls.length >= 2);
}
function simpGeom(geom, dec = 3) {
  if (!geom) return null;
  if (geom.type === 'LineString') {
    const c = simpCoords(geom.coordinates, dec);
    return c.length >= 2 ? { type: 'LineString', coordinates: c } : null;
  }
  if (geom.type === 'MultiLineString') {
    const c = simpCoords(geom.coordinates, dec);
    return c.length ? { type: 'MultiLineString', coordinates: c } : null;
  }
  return geom;
}

// ============================================================
// 1) 교통 — 주요 도로 / 철도
// ============================================================
function buildTransport() {
  console.log('교통(도로·철도)…');
  const roads = JSON.parse(fs.readFileSync(`${RAW}/roads.geojson`, 'utf8'));
  const MAJOR = new Set(['Major Highway', 'Beltway']);
  const roadFeat = roads.features
    .filter((f) => MAJOR.has(f.properties.type) || (f.properties.scalerank != null && f.properties.scalerank <= 5))
    .map((f) => ({
      type: 'Feature',
      properties: { hw: MAJOR.has(f.properties.type) ? 1 : 0 },
      geometry: simpGeom(f.geometry, 2),
    }))
    .filter((f) => f.geometry);
  writeJson('transport-roads.geojson', { type: 'FeatureCollection', features: roadFeat });

  const rail = JSON.parse(fs.readFileSync(`${RAW}/railroads.geojson`, 'utf8'));
  const railFeat = rail.features
    .filter((f) => f.properties.featurecla === 'Railroad' && (f.properties.scalerank == null || f.properties.scalerank <= 6))
    .map((f) => ({ type: 'Feature', properties: {}, geometry: simpGeom(f.geometry, 2) }))
    .filter((f) => f.geometry);
  writeJson('transport-rail.geojson', { type: 'FeatureCollection', features: railFeat });

  console.log(`     도로 ${roadFeat.length}개 · 철도 ${railFeat.length}개`);
  sources.roads = { label: '고속도로·주요 도로', cite: 'Natural Earth 1:10m 도로망 (v5.1.1, 2022)', note: '북미·유럽·동아시아 등 주요 간선 위주(지역별 정밀도 차이 있음)' };
  sources.rail = { label: '철도', cite: 'Natural Earth 1:10m 철도망 (v5.1.1, 2022)' };
}

// ============================================================
// 2) 기후 — 쾨펜 기후구분(식생대) + CCKP 기온·강수
// ============================================================
function buildKoppen() {
  console.log('기후(쾨펜 기후구분)…');
  const kp = JSON.parse(fs.readFileSync(`${RAW}/koppen_1976-2000.geojson`, 'utf8'));
  const feats = kp.features.map((f) => ({
    type: 'Feature',
    properties: { code: f.properties.CODE, grp: String(f.properties.CODE)[0] },
    geometry: f.geometry,
  }));
  writeJson('koppen.geojson', { type: 'FeatureCollection', features: feats });
  console.log(`     기후구역 ${feats.length}개`);
  sources.koppen = { label: '쾨펜 기후구분 · 식생대', cite: '쾨펜-가이거 기후구분 1976–2000 관측 평년값 (Rubel & Kottek 2010)' };
}

async function buildClimate() {
  console.log('기후(CCKP 기온·강수)…');
  const base = 'https://cckpapi.worldbank.org/cckp/v1/cmip6-x0.25_climatology';
  const tail = 'climatology_annual_1995-2014_median_historical_ensemble_all_mean/all_countries?_format=json';
  const out = {};
  try {
    const [tasR, prR] = await Promise.all([
      fetch(`${base}_tas_${tail}`).then((r) => r.json()),
      fetch(`${base}_pr_${tail}`).then((r) => r.json()),
    ]);
    const pick = (o) => (o ? Object.values(o)[0] : null);
    for (const [iso, v] of Object.entries(tasR.data || {})) out[iso] = { t: round(pick(v), 1) };
    for (const [iso, v] of Object.entries(prR.data || {})) (out[iso] ||= {}).p = round(pick(v), 0);
    writeJson('climate.json', out);
    console.log(`     기온·강수 ${Object.keys(out).length}개국`);
    sources.temp = { label: '연평균 기온', cite: '세계은행 CCKP · CMIP6 관측기반 평년값 (1995–2014)', unit: '°C' };
    sources.precip = { label: '연 강수량', cite: '세계은행 CCKP · CMIP6 관측기반 평년값 (1995–2014)', unit: 'mm' };
  } catch (e) {
    console.warn('  ! CCKP 실패:', e.message);
  }
}

// ============================================================
// 3) 전력 — 발전소 위치(연료별) + 1인당 전력소비
// ============================================================
function buildPowerPlants() {
  console.log('전력(발전소 위치)…');
  const lines = fs.readFileSync(`${RAW}/gppd.csv`, 'utf8').split('\n');
  const H = parseCsvLine(lines[0]);
  const ci = (n) => H.indexOf(n);
  const [iCountry, iName, iCap, iLat, iLng, iFuel, iComm] =
    ['country', 'name', 'capacity_mw', 'latitude', 'longitude', 'primary_fuel', 'commissioning_year'].map(ci);
  const FUELG = {
    Coal: 'coal', Gas: 'gas', Oil: 'oil', Petcoke: 'oil', Cogeneration: 'gas',
    Nuclear: 'nuclear', Hydro: 'hydro', Wind: 'wind', Solar: 'solar',
    Biomass: 'bio', Waste: 'bio', Geothermal: 'geo', 'Wave and Tidal': 'hydro',
    Storage: 'other', Other: 'other',
  };
  const THRESH = 200; // MW
  const feats = [];
  let commMin = 9999, commMax = 0;
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    const c = parseCsvLine(lines[i]);
    const cap = parseFloat(c[iCap]);
    const lat = parseFloat(c[iLat]); const lng = parseFloat(c[iLng]);
    if (!(cap >= THRESH) || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const comm = parseInt(c[iComm], 10);
    if (Number.isFinite(comm) && comm > 1800) { commMin = Math.min(commMin, comm); commMax = Math.max(commMax, comm); }
    feats.push({
      type: 'Feature',
      properties: {
        f: FUELG[c[iFuel]] || 'other',
        c: Math.round(cap),
        n: c[iName],
        iso: c[iCountry],
      },
      geometry: { type: 'Point', coordinates: [round(lng, 4), round(lat, 4)] },
    });
  }
  feats.sort((a, b) => b.properties.c - a.properties.c); // 큰 발전소가 위에 그려지도록
  writeJson('powerplants.geojson', { type: 'FeatureCollection', features: feats });
  console.log(`     발전소 ${feats.length}개 (${THRESH}MW 이상)`);
  sources.powerplants = { label: '발전소(연료별)', cite: 'WRI Global Power Plant Database v1.3.0 (2021 공개)', note: `설비용량 ${THRESH}MW 이상만 표시` };
}

function buildElectricity() {
  console.log('전력(1인당 소비)…');
  const lines = fs.readFileSync(`${RAW}/owid-energy.csv`, 'utf8').split('\n');
  const H = parseCsvLine(lines[0]);
  const iIso = H.indexOf('iso_code'), iYear = H.indexOf('year'), iPc = H.indexOf('per_capita_electricity');
  const latest = {};
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    const c = parseCsvLine(lines[i]);
    const iso = c[iIso]; const yr = parseInt(c[iYear], 10); const v = parseFloat(c[iPc]);
    if (!/^[A-Z]{3}$/.test(iso) || !Number.isFinite(v)) continue;
    if (!latest[iso] || yr > latest[iso].y) latest[iso] = { y: yr, v: round(v, 0) };
  }
  return latest; // {iso:{y,v(kWh/인)}}
}

// ============================================================
// 4) 환경 — 1인당 CO2 + 산림 비율
// ============================================================
function buildCo2() {
  console.log('환경(1인당 CO₂)…');
  const lines = fs.readFileSync(`${RAW}/owid-co2.csv`, 'utf8').split('\n');
  const H = parseCsvLine(lines[0]);
  const iIso = H.indexOf('iso_code'), iYear = H.indexOf('year'), iPc = H.indexOf('co2_per_capita');
  const latest = {};
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    const c = parseCsvLine(lines[i]);
    const iso = c[iIso]; const yr = parseInt(c[iYear], 10); const v = parseFloat(c[iPc]);
    if (!/^[A-Z]{3}$/.test(iso) || !Number.isFinite(v)) continue;
    if (!latest[iso] || yr > latest[iso].y) latest[iso] = { y: yr, v: round(v, 2) };
  }
  return latest; // {iso:{y,v(t/인)}}
}

async function buildForest() {
  console.log('환경(산림 면적 비율)…');
  const url = 'https://api.worldbank.org/v2/country/all/indicator/AG.LND.FRST.ZS?format=json&mrnev=1&per_page=400';
  const out = {};
  try {
    const j = await fetch(url).then((r) => r.json());
    for (const row of j[1] || []) {
      const iso = row.countryiso3code; const v = row.value;
      if (/^[A-Z]{3}$/.test(iso) && v != null) out[iso] = { y: +row.date, v: round(v, 1) };
    }
    console.log(`     산림 ${Object.keys(out).length}개국`);
  } catch (e) { console.warn('  ! WB 산림 실패:', e.message); }
  return out; // {iso:{y,v(%)}}
}

// ============================================================
// 5) 종교 — 국가별 최다 종교 (이름→ISO3 매칭)
// ============================================================
function buildReligion() {
  console.log('종교(국가별 최다 종교)…');
  const rel = JSON.parse(fs.readFileSync(`${RAW}/religion.json`, 'utf8'));
  const meta = JSON.parse(fs.readFileSync(`${DIR}/countries-meta.json`, 'utf8'));
  const nameToIso = new Map();
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z]/g, '');
  for (const m of meta) {
    for (const nm of [m.name?.common, m.name?.official, ...(m.altSpellings || [])]) {
      if (nm) nameToIso.set(norm(nm), m.cca3);
    }
  }
  const ALIAS = {
    unitedstates: 'USA', southkorea: 'KOR', northkorea: 'PRK', russia: 'RUS',
    'côtedivoire': 'CIV', ivorycoast: 'CIV', vietnam: 'VNM', laos: 'LAO',
    syria: 'SYR', iran: 'IRN', tanzania: 'TZA', bolivia: 'BOL', venezuela: 'VEN',
    moldova: 'MDA', brunei: 'BRN', capeverde: 'CPV', czechrepublic: 'CZE',
    democraticrepublicofthecongo: 'COD', thedemocraticrepublicofcongo: 'COD',
    republicofthecongo: 'COG', congo: 'COG',
    swaziland: 'SWZ', macedonia: 'MKD', burma: 'MMR', myanmar: 'MMR',
    unitedkingdom: 'GBR', unitedarabemirates: 'ARE', southsudan: 'SSD',
    fijiislands: 'FJI', micronesiacountry: 'FSM', capverde: 'CPV',
    turkey: 'TUR', turkiye: 'TUR',
  };
  const GRP = { // 세부 → 대분류
    Islam: 'islam', Christianity: 'christian', 'Roman Catholic': 'christian', Catholic: 'christian',
    Protestant: 'christian', 'Eastern Orthodox': 'christian', Orthodox: 'christian',
    Hinduism: 'hindu', Buddhism: 'buddhist', Judaism: 'jewish',
    'Folk Religions': 'folk', 'Folk religion': 'folk', 'Chinese folk': 'folk', Shinto: 'folk',
    Unaffiliated: 'none', Atheist: 'none', Agnostic: 'none', None: 'none',
  };
  const out = {}; const miss = [];
  for (const r of rel) {
    const iso = ALIAS[norm(r.country)] || nameToIso.get(norm(r.country));
    if (!iso) { miss.push(r.country); continue; }
    // 최다 종교가 null = 무종교(무소속)가 최다인 나라 (한국·일본·중국 등)
    out[iso] = !r.religion ? 'none'
      : GRP[r.religion] || (/(christ|cathol|protest|orthodox)/i.test(r.religion) ? 'christian' : 'other');
  }
  writeJson('religion.json', out);
  console.log(`     종교 ${Object.keys(out).length}개국 (미매칭 ${miss.length}: ${miss.slice(0, 8).join(', ')}${miss.length > 8 ? '…' : ''})`);
  sources.religion = { label: '최다 종교', cite: 'samayo/country-json 취합(위키백과·Pew 기반) — 각국 최다 신자 종교, 연도 미상' };
}

// ============================================================
// 6) 대한민국 시·도 — 경계(통계청 2018) + 통계 결합
// ============================================================
// 인구: 행정안전부 주민등록인구 2024년 12월 기준(만 단위 근사)
// 면적: 지적통계(2018 경계 기준 근사) / GRDP: 통계청 2022년 잠정(조원)
const KOREA_STATS = {
  '서울특별시':     { dn: '서울특별시', pop: 9330000, area: 605, grdp: 486, capital: '서울 중구(시청)' },
  '부산광역시':     { dn: '부산광역시', pop: 3260000, area: 770, grdp: 104, capital: '연제구(시청)' },
  '대구광역시':     { dn: '대구광역시', pop: 2360000, area: 884, grdp: 63, capital: '중구(시청)' },
  '인천광역시':     { dn: '인천광역시', pop: 3020000, area: 1067, grdp: 104, capital: '남동구(시청)' },
  '광주광역시':     { dn: '광주광역시', pop: 1410000, area: 501, grdp: 45, capital: '서구(시청)' },
  '대전광역시':     { dn: '대전광역시', pop: 1440000, area: 540, grdp: 48, capital: '서구(시청)' },
  '울산광역시':     { dn: '울산광역시', pop: 1100000, area: 1062, grdp: 84, capital: '남구(시청)' },
  '세종특별자치시': { dn: '세종특별자치시', pop: 390000, area: 465, grdp: 14, capital: '보람동(시청)' },
  '경기도':         { dn: '경기도', pop: 13690000, area: 10195, grdp: 547, capital: '수원시(도청)' },
  '강원도':         { dn: '강원특별자치도', pop: 1510000, area: 16830, grdp: 51, capital: '춘천시(도청)' },
  '충청북도':       { dn: '충청북도', pop: 1590000, area: 7407, grdp: 75, capital: '청주시(도청)' },
  '충청남도':       { dn: '충청남도', pop: 2130000, area: 8246, grdp: 128, capital: '홍성군(도청)' },
  '전라북도':       { dn: '전북특별자치도', pop: 1740000, area: 8070, grdp: 57, capital: '전주시(도청)' },
  '전라남도':       { dn: '전라남도', pop: 1780000, area: 12348, grdp: 87, capital: '무안군(도청)' },
  '경상북도':       { dn: '경상북도', pop: 2540000, area: 19034, grdp: 114, capital: '안동시(도청)' },
  '경상남도':       { dn: '경상남도', pop: 3220000, area: 10541, grdp: 112, capital: '창원시(도청)' },
  '제주특별자치도': { dn: '제주특별자치도', pop: 670000, area: 1850, grdp: 21, capital: '제주시(도청)' },
};

function simpPolyCoords(coords, dec) { // Polygon/MultiPolygon 좌표 반올림+중복 제거
  const m = 10 ** dec;
  const r = (p) => [Math.round(p[0] * m) / m, Math.round(p[1] * m) / m];
  if (typeof coords[0][0] === 'number') return coords.map(r);
  if (typeof coords[0][0][0] === 'number') {
    return coords.map((ring) => {
      const out = []; let prev = null;
      for (const p of ring) {
        const q = r(p);
        if (!prev || q[0] !== prev[0] || q[1] !== prev[1]) { out.push(q); prev = q; }
      }
      if (out.length && (out[0][0] !== out[out.length - 1][0] || out[0][1] !== out[out.length - 1][1])) out.push(out[0]);
      return out;
    }).filter((ring) => ring.length >= 4);
  }
  return coords.map((c) => simpPolyCoords(c, dec)).filter((c) => c.length);
}

// 가장 큰 링의 꼭짓점 평균 → 라벨 좌표
function labelPointOf(geom) {
  let best = null, bestN = 0;
  const rings = geom.type === 'Polygon' ? [geom.coordinates[0]] : geom.coordinates.map((p) => p[0]);
  for (const ring of rings) if (ring.length > bestN) { bestN = ring.length; best = ring; }
  if (!best) return null;
  let sx = 0, sy = 0;
  for (const p of best) { sx += p[0]; sy += p[1]; }
  return [round(sx / best.length, 3), round(sy / best.length, 3)];
}

function buildKorea() {
  console.log('대한민국 시·도…');
  const sido = JSON.parse(fs.readFileSync(`${RAW}/korea-sido.geojson`, 'utf8'));
  const feats = sido.features.map((f, i) => {
    const st = KOREA_STATS[f.properties.name] || {};
    const geom = { type: f.geometry.type, coordinates: simpPolyCoords(f.geometry.coordinates, 3) };
    return {
      type: 'Feature', id: i,
      properties: {
        name: f.properties.name, dn: st.dn || f.properties.name, code: f.properties.code,
        pop: st.pop ?? null, area: st.area ?? null,
        density: st.pop && st.area ? Math.round(st.pop / st.area) : null,
        grdp: st.grdp ?? null,
        grdpPc: st.pop && st.grdp ? Math.round((st.grdp * 1e12) / st.pop / 1e4) : null, // 만원/인
        capital: st.capital || null,
        lp: labelPointOf(f.geometry),
      },
      geometry: geom,
    };
  });
  const missing = feats.filter((f) => f.properties.pop == null).map((f) => f.properties.name);
  if (missing.length) console.warn('  ! 통계 미결합:', missing.join(', '));
  writeJson('korea-sido.geojson', { type: 'FeatureCollection', features: feats });
  sources.korea = {
    label: '대한민국 시·도',
    cite: '경계: 통계청(2018) · 인구: 행안부 주민등록(2024.12 근사) · GRDP: 통계청(2022 잠정)',
    note: '강원(2023)·전북(2024)은 특별자치도 출범 후 명칭으로 표기',
  };
}

// ============================================================
// 7) 세계 행정구역(admin-1) 경계·라벨 + 도시 인구 점묘
// ============================================================
function buildAdmin1() {
  console.log('세계 행정구역(주·도) 경계·라벨…');
  const lines = JSON.parse(fs.readFileSync(`${RAW}/admin1-lines.geojson`, 'utf8'));
  const lineFeats = lines.features
    .map((f) => ({ type: 'Feature', properties: {}, geometry: simpGeom(f.geometry, 2) }))
    .filter((f) => f.geometry);
  writeJson('admin1-lines.geojson', { type: 'FeatureCollection', features: lineFeats });

  const polys = JSON.parse(fs.readFileSync(`${RAW}/admin1.geojson`, 'utf8'));
  const labelFeats = polys.features
    .filter((f) => f.properties.longitude != null && f.properties.latitude != null)
    .map((f) => ({
      type: 'Feature',
      properties: {
        n: f.properties.name_ko || f.properties.name || '',
        a3: f.properties.adm0_a3, r: f.properties.scalerank ?? 9,
      },
      geometry: { type: 'Point', coordinates: [round(f.properties.longitude, 3), round(f.properties.latitude, 3)] },
    }))
    .filter((f) => f.properties.n);
  writeJson('admin1-labels.geojson', { type: 'FeatureCollection', features: labelFeats });
  console.log(`     경계선 ${lineFeats.length}개 · 라벨 ${labelFeats.length}개`);
  sources.admin1 = { label: '행정구역(주·도) 경계', cite: 'Natural Earth 1:10m admin-1 (v5.1.1, 2022)' };
}

function buildCityPop() {
  console.log('도시 인구 점묘…');
  const pl = JSON.parse(fs.readFileSync(`${RAW}/places10m.geojson`, 'utf8'));
  const feats = pl.features
    .filter((f) => (f.properties.POP_MAX || 0) >= 10000)
    .map((f) => ({
      type: 'Feature',
      properties: {
        n: f.properties.NAME_KO || f.properties.NAME || '',
        p: f.properties.POP_MAX,
        cap: String(f.properties.FEATURECLA || '').startsWith('Admin-0 capital') ? 1 : 0,
      },
      geometry: { type: 'Point', coordinates: [round(f.geometry.coordinates[0], 3), round(f.geometry.coordinates[1], 3)] },
    }));
  writeJson('citypop.geojson', { type: 'FeatureCollection', features: feats });
  console.log(`     도시 ${feats.length}개 (인구 1만 이상)`);
  sources.citypop = { label: '도시 인구(점묘)', cite: 'Natural Earth 1:10m populated places (2022) · 도시권 최대 추정 인구(POP_MAX)' };
}

// ============================================================
// 실행
// ============================================================
buildKorea();
buildAdmin1();
buildCityPop();
buildTransport();
buildKoppen();
buildPowerPlants();
buildReligion();
const elec = buildElectricity();
const co2 = buildCo2();
await buildClimate();
const forest = await buildForest();

// 국가 지표(전력·CO2·산림) 통합 — 연도 포함
const metrics = {};
const addMetric = (obj, key) => { for (const [iso, d] of Object.entries(obj)) (metrics[iso] ||= {})[key] = d; };
addMetric(elec, 'elec'); addMetric(co2, 'co2'); addMetric(forest, 'forest');
writeJson('metrics.json', metrics);
console.log(`  전력/CO2/산림 통합 ${Object.keys(metrics).length}개국`);

// 대표 연도(가장 흔한 최신연도) 계산 → 범례 표기용
function modeYear(obj) {
  const cnt = {};
  for (const d of Object.values(obj)) if (d?.y) cnt[d.y] = (cnt[d.y] || 0) + 1;
  const e = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  return e ? +e[0] : null;
}
sources.elec = { label: '1인당 전력 소비', cite: `Our World in Data · Energy Institute 통계리뷰 (${modeYear(elec) || '최근'})`, unit: 'kWh' };
sources.co2 = { label: '1인당 CO₂ 배출량', cite: `Global Carbon Project / Our World in Data (${modeYear(co2) || '최근'})`, unit: 't' };
{
  const ys = Object.values(forest).map((d) => d.y).filter(Boolean).sort();
  sources.forest = { label: '산림 면적 비율', cite: `세계은행 (AG.LND.FRST.ZS, ${ys.length ? `${ys[0]}–${ys[ys.length - 1]}` : '최근'})`, unit: '%' };
}
sources.airtraffic = { label: '항공 여객(주요 공항)', cite: 'ACI World 세계 공항 여객 순위 (2023, 잠정)', unit: '만 명' };

fs.writeFileSync(`${DIR}/sources.json`, JSON.stringify(sources, null, 1));
console.log('  → sources.json');
console.log('완료.');
