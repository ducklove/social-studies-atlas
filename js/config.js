// ============================================================
// 전역 설정 — 데이터 소스, 색상, 배경지도, 주제도, 투어 정의
// ============================================================

export const URLS = {
  countries: 'data/countries.geojson',        // Natural Earth 50m admin_0 (NAME_KO, POP_EST, GDP_MD 포함)
  places: 'data/places.geojson',              // Natural Earth 110m populated places
  plates: 'data/plates.geojson',              // PB2002 지각판 경계
  meta: 'data/countries-meta.json',           // world-countries (한국어 국가명, 수도, 언어, 통화 …)
  quakes: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson',
  terrainTiles: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
  esriImagery: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  esriPhysical: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}',
  ofmGlyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  ofmStyle: (name) => `https://tiles.openfreemap.org/styles/${name}`,
  flag: (iso2, w = 320) => `https://flagcdn.com/w${w}/${String(iso2 || '').toLowerCase()}.png`,
  wiki: (title) => `https://ko.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
};

// ---- 색상 (dataviz 검증 팔레트) ------------------------------
export const PAL = {
  // 순차(값의 크기) — 파랑 100→700
  seq: ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf', '#184f95', '#0d366b'],
  // 서열(소득 그룹 5단계) — 저소득(밝음) → 고소득(진함)
  ordinal5: ['#86b6ef', '#5598e7', '#2a78d6', '#1c5cab', '#104281'],
  // 대륙 구분 (범주) — 지리적으로 인접한 대륙끼리 색이 겹치지 않도록 배치
  continent: {
    'Asia': '#2a78d6', 'Europe': '#008300', 'Africa': '#eda100',
    'North America': '#eb6834', 'South America': '#4a3aa7', 'Oceania': '#e87ba4',
    'Antarctica': '#c9ccd1', 'Seven seas (open ocean)': '#9aa7b6',
  },
  quakeDepth: ['#f8a19a', '#e34948', '#8f1d18'],   // 얕음 → 깊음
  noData: 'rgba(128,138,152,0.25)',
  bar: '#3987e5',      // 통계 막대 (다크 표면용 슬롯1)
  barB: '#008300',     // 비교 상대국 (슬롯2)
  accent: '#ffd166',   // 선택 강조
};

export const CONTINENT_KO = {
  'Asia': '아시아', 'Europe': '유럽', 'Africa': '아프리카',
  'North America': '북아메리카', 'South America': '남아메리카',
  'Oceania': '오세아니아', 'Antarctica': '남극',
  'Seven seas (open ocean)': '해양 영토',
};

export const INCOME_KO = {
  '1': '고소득 (OECD)', '2': '고소득 (비OECD)',
  '3': '중상위 소득', '4': '중하위 소득', '5': '저소득',
};

// ---- 하늘(대기) 설정 — 지구본 주위의 대기 효과 -----------------
export const SKY = {
  'sky-color': 'rgba(6,12,26,0)',
  'horizon-color': 'rgba(96,158,240,0.45)',
  'fog-color': 'rgba(14,22,42,0.55)',
  'fog-ground-blend': 0.75,
  'horizon-fog-blend': 0.55,
  'sky-horizon-blend': 0.8,
  'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 6, 0.6, 9, 0],
};

// ---- 배경지도 -------------------------------------------------
// needsLabels: 지도 자체에 지명이 없어 한글 지명 오버레이가 필요한 스타일
export const BASEMAPS = {
  liberty:   { label: '표준 (상세)',  emoji: '🗺️', kind: 'url', url: URLS.ofmStyle('liberty'),  dark: false, needsLabels: false },
  positron:  { label: '밝은 미니멀', emoji: '🕊️', kind: 'url', url: URLS.ofmStyle('positron'), dark: false, needsLabels: false, themeFriendly: true },
  bright:    { label: '브라이트',    emoji: '🌼', kind: 'url', url: URLS.ofmStyle('bright'),   dark: false, needsLabels: false },
  satellite: { label: '위성 영상',   emoji: '🛰️', kind: 'factory', factory: 'satellite', dark: true,  needsLabels: true },
  physical:  { label: '지형·기복',   emoji: '⛰️', kind: 'factory', factory: 'physical',  dark: false, needsLabels: true },
  paper:     { label: '백지도',      emoji: '📜', kind: 'factory', factory: 'paper',     dark: false, needsLabels: true, themeFriendly: true },
};

// 내장 스타일 팩토리 (countriesData: 로드된 국가 GeoJSON 또는 URL)
export function makeStyle(which, countriesData) {
  const base = { version: 8, glyphs: URLS.ofmGlyphs, sources: {}, layers: [] };
  if (which === 'satellite') {
    base.name = '위성 영상';
    base.sources.esri = {
      type: 'raster', tiles: [URLS.esriImagery], tileSize: 256, maxzoom: 19,
      attribution: '위성 영상 © Esri, Maxar, Earthstar Geographics',
    };
    base.layers = [
      { id: 'bg', type: 'background', paint: { 'background-color': '#04070f' } },
      { id: 'esri-imagery', type: 'raster', source: 'esri', paint: { 'raster-fade-duration': 150 } },
    ];
  } else if (which === 'physical') {
    base.name = '지형·기복';
    base.sources.physical = {
      type: 'raster', tiles: [URLS.esriPhysical], tileSize: 256, maxzoom: 8,
      attribution: '지형도 © Esri, US National Park Service · 지형 데이터 Mapzen/AWS',
    };
    base.layers = [
      { id: 'bg', type: 'background', paint: { 'background-color': '#b7cede' } },
      { id: 'esri-physical', type: 'raster', source: 'physical', paint: { 'raster-fade-duration': 150 } },
    ];
  } else { // paper: 종이 질감의 백지도
    base.name = '백지도';
    base.sources['paper-countries'] = { type: 'geojson', data: countriesData || URLS.countries };
    base.layers = [
      { id: 'bg', type: 'background', paint: { 'background-color': '#d8e8f4' } },
      {
        id: 'paper-land', type: 'fill', source: 'paper-countries',
        paint: { 'fill-color': '#fdfaf1', 'fill-outline-color': '#b6bfcc' },
      },
    ];
  }
  return base;
}

// ---- 주제도 ---------------------------------------------------
export const THEMES = {
  none:      { label: '주제도 끄기' },
  pop:       { label: '인구',        prop: 'P_POP',      type: 'seq', fmt: 'pop',   src: 'Natural Earth 추정' },
  density:   { label: '인구밀도',    prop: 'P_DENSITY',  type: 'seq', fmt: 'density', src: 'Natural Earth·world-countries' },
  gdp:       { label: 'GDP(국내총생산)', prop: 'P_GDPMD', type: 'seq', fmt: 'usdMd', src: 'Natural Earth 추정' },
  gdppc:     { label: '1인당 GDP',   prop: 'P_GDPPC',    type: 'seq', fmt: 'usd',   src: 'Natural Earth 추정' },
  continent: { label: '대륙 구분',   prop: 'P_CONTINENT', type: 'cat' },
  income:    { label: '소득 그룹',   prop: 'P_INCOME',   type: 'ordinal', src: '세계은행 분류(Natural Earth)' },
};

// ---- 오버레이 -------------------------------------------------
export const OVERLAYS = [
  { key: 'hillshade', label: '음영 기복(지형 입체감)', def: true },
  { key: 'borders',   label: '국경선 강조',            def: true },
  { key: 'labels',    label: '나라 이름(한글)',        def: 'auto' },
  { key: 'cities',    label: '수도·주요 도시',         def: 'auto' },
  { key: 'graticule', label: '경위선망(10°)',          def: false },
  { key: 'tropics',   label: '회귀선·극권',            def: false },
  { key: 'night',     label: '낮과 밤(실시간)',        def: false },
  { key: 'quakes',    label: '지진 활동(최근 30일)',   def: false },
  { key: 'plates',    label: '지각판 경계',            def: false },
];

// ---- 지리 퀴즈 ------------------------------------------------
export const QUIZ = {
  rounds: 10,
  minPop: 1_000_000,        // 최소 인구 100만 이상 국가만 출제
  base: 100,                // 정답 기본 점수
  streakBonus: 20,          // 연속 정답 보너스(×연속 횟수)
};

// ---- 세계 명소 투어 -------------------------------------------
export const TOUR = [
  { name: '서울과 한강', country: '대한민국', cam: { center: [126.99, 37.53], zoom: 11.5, pitch: 45, bearing: 20 },
    desc: '대한민국의 수도 서울은 한강을 따라 발달한 인구 약 940만의 대도시입니다. 조선의 수도 한양 이래 600년 넘게 한반도의 중심지 역할을 하고 있어요.' },
  { name: '독도', country: '대한민국', cam: { center: [131.8674, 37.241], zoom: 13.5, pitch: 30, bearing: 0 },
    desc: '동해 한가운데 솟은 화산섬 독도는 대한민국 경상북도 울릉군에 속합니다. 다양한 바닷새가 사는 천연보호구역이에요.' },
  { name: '만리장성', country: '중국', cam: { center: [116.5704, 40.4319], zoom: 14.5, pitch: 55, bearing: -30 }, terrain: true,
    desc: '북방 유목 민족의 침입을 막기 위해 쌓은 성벽으로, 전체 길이가 2만 km가 넘습니다. 산등성이를 따라 굽이치는 모습을 위성으로도 볼 수 있어요.' },
  { name: '에베레스트산', country: '네팔·중국', cam: { center: [86.925, 27.9881], zoom: 11.5, pitch: 60, bearing: 10 }, terrain: true,
    desc: '해발 8,849m, 세계에서 가장 높은 산입니다. 히말라야산맥은 인도판이 유라시아판과 충돌하면서 지금도 조금씩 높아지고 있어요. 3D 지형으로 감상해 보세요.' },
  { name: '타지마할', country: '인도', cam: { center: [78.0421, 27.1751], zoom: 15.5, pitch: 40, bearing: 0 },
    desc: '무굴 제국의 황제 샤자한이 왕비를 추모하며 지은 흰 대리석 묘당입니다. 완벽한 좌우 대칭으로 유명한 세계문화유산이에요.' },
  { name: '팜 주메이라', country: '아랍에미리트', cam: { center: [55.139, 25.1124], zoom: 12.5, pitch: 30, bearing: 0 },
    desc: '두바이 앞바다에 야자수 모양으로 만든 인공 섬입니다. 사막 국가가 석유 이후의 미래를 위해 관광·무역 도시로 변신한 상징이죠.' },
  { name: '기자의 피라미드', country: '이집트', cam: { center: [31.1325, 29.9773], zoom: 14.5, pitch: 45, bearing: 60 },
    desc: '약 4,500년 전 나일강 서쪽 사막에 세워진 고대 이집트 왕들의 무덤입니다. 가장 큰 쿠푸왕 피라미드는 높이가 146m에 달했어요.' },
  { name: '킬리만자로산', country: '탄자니아', cam: { center: [37.3556, -3.0674], zoom: 11, pitch: 55, bearing: -20 }, terrain: true,
    desc: '적도 부근에 있지만 정상에는 만년설이 남아 있는 아프리카 최고봉(5,895m)입니다. 홀로 우뚝 솟은 성층 화산이에요.' },
  { name: '에펠탑과 파리', country: '프랑스', cam: { center: [2.2945, 48.8584], zoom: 15.5, pitch: 50, bearing: -30 },
    desc: '1889년 만국박람회를 위해 세운 철탑으로 높이는 330m입니다. 센강을 따라 방사형으로 뻗은 파리의 도시 구조도 함께 살펴보세요.' },
  { name: '그랜드캐니언', country: '미국', cam: { center: [-112.1124, 36.0997], zoom: 12.5, pitch: 62, bearing: 35 }, terrain: true,
    desc: '콜로라도강이 수백만 년 동안 고원을 깎아 만든 대협곡입니다. 깊이 1.6km의 절벽에 지구의 지질 역사가 층층이 드러나 있어요.' },
  { name: '마추픽추', country: '페루', cam: { center: [-72.545, -13.1631], zoom: 14.5, pitch: 55, bearing: 20 }, terrain: true,
    desc: '안데스산맥 해발 2,430m 능선 위에 세워진 잉카 제국의 공중 도시입니다. 정교한 돌 쌓기 기술이 지금도 감탄을 자아내요.' },
  { name: '아마존강의 합류', country: '브라질', cam: { center: [-59.9825, -3.1319], zoom: 11, pitch: 20, bearing: 0 },
    desc: '마나우스 부근에서는 검은 네그루강과 흙빛 솔리몽이스강이 수 km 동안 섞이지 않고 나란히 흐릅니다. 위성 영상으로 두 물빛의 경계를 찾아보세요.' },
  { name: '코르코바두와 리우', country: '브라질', cam: { center: [-43.2105, -22.9519], zoom: 14, pitch: 55, bearing: -10 }, terrain: true,
    desc: '리우데자네이루의 화강암 봉우리 위에 거대한 그리스도상이 서 있습니다. 산과 바다, 도시가 어우러진 세계 3대 미항 중 하나예요.' },
  { name: '시드니 오페라하우스', country: '오스트레일리아', cam: { center: [151.2153, -33.8568], zoom: 15.5, pitch: 45, bearing: 15 },
    desc: '조개껍데기(혹은 돛) 모양 지붕으로 유명한 공연장입니다. 남반구 최대 도시 시드니의 항구 풍경과 함께 투어를 마무리합니다.' },
];

// 위키백과 문서 제목이 국가명과 다른 경우의 예외 목록
export const WIKI_OVERRIDE = {
  KOR: '대한민국', PRK: '조선민주주의인민공화국', COD: '콩고 민주 공화국', COG: '콩고 공화국',
};
