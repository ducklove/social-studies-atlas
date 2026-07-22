// ============================================================
// 공유 상태 저장소 + 간단한 이벤트 버스
// ============================================================

export const store = {
  map: null,
  ready: false,            // 데이터 로드 완료 여부
  countries: [],           // 국가 레코드 배열
  byIso3: new Map(),
  geojson: null,           // 국가 경계 FeatureCollection (병합된 속성 포함)
  climate: {}, metrics: {}, religion: {}, sources: {}, // 주제 데이터
  datasets: {},            // 지연 로드된 대형 데이터셋 캐시 (koppen/roads/rail/powerplants)
  labelPoints: null,       // 나라 이름 라벨 포인트 FC
  places: null,            // 도시 FC
  capitals: new Map(),     // iso3 → { nameKo, lng, lat }
  basemap: 'liberty',
  theme: 'none',
  overlays: {},            // key → true/false ('auto' 해석 결과 포함)
  overlayManual: {},       // 사용자가 직접 조작한 오버레이 key
  selectedIso3: null,
  quizActive: false,
  tourActive: false,
  koreaActive: false,
  solarActive: false,
};

const listeners = {};

export function on(ev, fn) { (listeners[ev] ||= []).push(fn); }

export function emit(ev, data) {
  for (const fn of listeners[ev] || []) {
    try { fn(data); } catch (e) { console.error(`[event:${ev}]`, e); }
  }
}
