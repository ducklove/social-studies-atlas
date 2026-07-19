// ============================================================
// 데이터 로더 — Natural Earth + world-countries 병합
// ============================================================
import { URLS } from './config.js';
import { store } from './store.js';
import { getP, num } from './utils.js';

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return res.json();
}

// onProgress(완료 수, 전체 수, 단계 이름)
export async function loadData(onProgress = () => {}) {
  const steps = [
    ['국가 경계 지도', URLS.countries],
    ['국가 정보 사전', URLS.meta],
    ['도시·수도 데이터', URLS.places],
  ];
  let done = 0;
  const report = (label) => onProgress(++done, steps.length, label);

  const [countriesGj, metaArr, placesGj] = await Promise.all(
    steps.map(([label, url]) => fetchJson(url).then((j) => { report(label); return j; })),
  );

  // 소형 주제 데이터(기후·지표·종교·출처)는 함께 즉시 로드해 국가 속성에 병합
  const [climate, metrics, religion, srcJson] = await Promise.all(
    [URLS.climate, URLS.metrics, URLS.religion, URLS.sources]
      .map((u) => fetchJson(u).catch(() => ({}))),
  );
  store.climate = climate; store.metrics = metrics; store.religion = religion;
  store.sources = srcJson;

  // ---- world-countries 색인 ----
  const metaBy = new Map(metaArr.map((m) => [m.cca3, m]));

  // ---- 수도 색인 (Natural Earth places에서 한국어 이름 확보) ----
  // 'Admin-0 capital'(현재 수도)을 우선하고, 'capital alt'(옛 수도 등)는 보조로만 사용
  const capitals = new Map();
  for (const f of placesGj.features) {
    const p = f.properties;
    const cls = String(getP(p, 'FEATURECLA') || '');
    const a3 = getP(p, 'ADM0_A3') || getP(p, 'SOV_A3');
    const isMain = cls === 'Admin-0 capital';
    const isAlt = cls.startsWith('Admin-0 capital') && !isMain;
    if (a3 && (isMain || isAlt)) {
      const cur = capitals.get(a3);
      if (!cur || (isMain && cur.alt)) {
        capitals.set(a3, {
          nameKo: getP(p, 'NAME_KO') || getP(p, 'NAME'),
          lng: f.geometry.coordinates[0],
          lat: f.geometry.coordinates[1],
          alt: isAlt,
        });
      }
    }
    // 지도 표시용으로 속성 정규화
    p._name = getP(p, 'NAME_KO') || getP(p, 'NAME');
    p._cap = cls.startsWith('Admin-0 capital') ? 1 : 0;
    p._pop = num(getP(p, 'POP_MAX')) || 0;
  }

  // ---- 국가 레코드 구축 + 지도 속성 병합 ----
  const recs = [];
  const labelFeatures = [];
  countriesGj.features.forEach((f, i) => {
    f.id = i;
    const p = f.properties;
    const isoRaw = getP(p, 'ISO_A3');
    const iso3 = isoRaw && isoRaw !== '-99' ? isoRaw : getP(p, 'ADM0_A3');
    const m = metaBy.get(iso3);
    const iso2 = [getP(p, 'ISO_A2'), getP(p, 'ISO_A2_EH'), m?.cca2].find((v) => v && v !== '-99') || '';
    const nameKo = getP(p, 'NAME_KO') || m?.translations?.kor?.common || getP(p, 'NAME');
    const pop = num(getP(p, 'POP_EST'));
    const gdpMd = num(getP(p, 'GDP_MD') ?? getP(p, 'GDP_MD_EST'));
    const area = m?.area > 0 ? m.area : null;
    const density = pop && area ? pop / area : null;
    const gdppc = pop && gdpMd ? (gdpMd * 1e6) / pop : null;
    const income = String(getP(p, 'INCOME_GRP') || '').charAt(0); // '1'~'5'
    const rec = {
      i, iso3, iso2, nameKo,
      nameEn: getP(p, 'NAME'),
      officialKo: m?.translations?.kor?.official,
      commonKo: m?.translations?.kor?.common,
      continent: getP(p, 'CONTINENT') || '',
      subregionEn: getP(p, 'SUBREGION') || '',
      pop, area, density, gdpMd, gdppc, income,
      labelX: num(getP(p, 'LABEL_X')),
      labelY: num(getP(p, 'LABEL_Y')),
      capital: capitals.get(iso3)?.nameKo || m?.capital?.[0] || null,
      capitalLngLat: capitals.get(iso3) ? [capitals.get(iso3).lng, capitals.get(iso3).lat]
        : (m?.latlng ? [m.latlng[1], m.latlng[0]] : null),
      latlng: m?.latlng || (num(getP(p, 'LABEL_Y')) != null ? [getP(p, 'LABEL_Y'), getP(p, 'LABEL_X')] : null),
      meta: m || null,
    };
    // 주제 데이터 병합 (기후·전력·CO2·산림·종교)
    const cl = climate[iso3] || {};
    const mt = metrics[iso3] || {};
    rec.temp = cl.t ?? null; rec.precip = cl.p ?? null;
    rec.elec = mt.elec?.v ?? null; rec.elecY = mt.elec?.y ?? null;
    rec.co2 = mt.co2?.v ?? null; rec.co2Y = mt.co2?.y ?? null;
    rec.forest = mt.forest?.v ?? null; rec.forestY = mt.forest?.y ?? null;
    rec.religion = religion[iso3] || null;

    recs.push(rec);
    Object.assign(p, {
      P_ISO3: iso3 || '', P_ISO2: iso2, P_NAMEKO: nameKo,
      P_POP: pop, P_AREA: area,
      P_DENSITY: density != null ? Math.round(density * 10) / 10 : null,
      P_GDPMD: gdpMd, P_GDPPC: gdppc != null ? Math.round(gdppc) : null,
      P_CONTINENT: rec.continent, P_INCOME: income,
      P_TEMP: rec.temp, P_PRECIP: rec.precip, P_ELEC: rec.elec,
      P_CO2: rec.co2, P_FOREST: rec.forest, P_RELIGION: rec.religion,
    });
    if (rec.labelX != null && rec.labelY != null) {
      labelFeatures.push({
        type: 'Feature',
        properties: { nameKo, iso3, pop: pop || 0 },
        geometry: { type: 'Point', coordinates: [rec.labelX, rec.labelY] },
      });
    }
  });

  store.countries = recs;
  store.byIso3 = new Map(recs.map((r) => [r.iso3, r]));
  store.geojson = countriesGj;
  store.places = placesGj;
  store.capitals = capitals;
  store.labelPoints = { type: 'FeatureCollection', features: labelFeatures };
  store.ready = true;
  return store;
}
