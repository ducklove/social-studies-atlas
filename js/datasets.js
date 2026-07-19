// ============================================================
// 대형 주제 데이터 지연 로드 — 필요할 때 한 번만 내려받아 캐시
// ============================================================
import { URLS } from './config.js';
import { store } from './store.js';
import { toast } from './utils.js';

const DEFS = {
  koppen:      { url: URLS.koppen,      src: 'atlas-koppen',  loading: '쾨펜 기후구분 자료를 불러오는 중…' },
  roads:       { url: URLS.roads,       src: 'atlas-roads',   loading: '도로망 자료를 불러오는 중… (수 MB)' },
  rail:        { url: URLS.rail,        src: 'atlas-rail',    loading: '철도망 자료를 불러오는 중… (수 MB)' },
  powerplants: { url: URLS.powerplants, src: 'atlas-powerplants', loading: '발전소 자료를 불러오는 중…' },
  korea:        { url: URLS.korea,        src: 'atlas-korea',         loading: '대한민국 시·도 자료를 불러오는 중…' },
  admin1lines:  { url: URLS.admin1Lines,  src: 'atlas-admin1-lines',  loading: '세계 행정구역 경계를 불러오는 중… (수 MB)' },
  admin1labels: { url: URLS.admin1Labels, src: 'atlas-admin1-labels', loading: '행정구역 이름을 불러오는 중…' },
  citypop:      { url: URLS.citypop,      src: 'atlas-citypop',       loading: '도시 인구 자료를 불러오는 중…' },
};

const pending = {};

// 데이터 로드 + 지도 소스 등록을 보장. 완료 시 resolve.
export function ensureDataset(key) {
  const def = DEFS[key];
  if (!def) return Promise.resolve(null);
  if (store.datasets[key]) { addSource(key); return Promise.resolve(store.datasets[key]); }
  if (pending[key]) return pending[key];

  let toastShown = false;
  const timer = setTimeout(() => { toastShown = true; toast(def.loading, 8000); }, 350);

  pending[key] = fetch(def.url)
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((data) => {
      clearTimeout(timer);
      store.datasets[key] = data;
      addSource(key);
      return data;
    })
    .catch((e) => {
      clearTimeout(timer);
      console.error(`dataset ${key}`, e);
      toast(`'${key}' 자료를 불러오지 못했어요.`);
      pending[key] = null;
      throw e;
    });
  return pending[key];
}

function addSource(key) {
  const map = store.map;
  const def = DEFS[key];
  if (!map || !store.datasets[key]) return;
  try {
    if (!map.getSource(def.src)) {
      map.addSource(def.src, { type: 'geojson', data: store.datasets[key] });
    }
  } catch {
    // setStyle 직후 'Style is not done loading' — 데이터는 캐시됐으므로
    // style:ready 이후 reattachDatasetSources()가 다시 등록한다
  }
}

// 스타일 교체 후 이미 로드된 데이터셋의 소스를 다시 등록
export function reattachDatasetSources() {
  for (const key of Object.keys(store.datasets)) addSource(key);
}

export const DATASET_SRC = Object.fromEntries(Object.entries(DEFS).map(([k, v]) => [k, v.src]));
