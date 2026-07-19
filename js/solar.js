// ============================================================
// 태양계 시뮬레이션 뷰 — 케플러 타원 궤도 · 실제 거리 비율 · 3D 시점
//   위치: J2000 케플러 궤도 요소(JPL 근사 표, 1800–2050 유효)로 계산
//   거리·궤도 모양 = 실제 비율 / 행성·위성 크기와 위성 궤도 = 보기 쉽게 과장
//   태양 중심 · 지구 중심(역행 궤적) 두 가지 기준 뷰
// ============================================================
import { store, emit } from './store.js';
import { escHtml } from './utils.js';
import { setSpin } from './globe.js';

const J2000 = Date.UTC(2000, 0, 1, 12);
const RAD = Math.PI / 180;
const AU_KM = 1.496e8;
const KM2AU = 1 / AU_KM;

// ---- 행성 자료 ------------------------------------------------
// el: {a(AU), e, i, L0, varpi(근일점 황경), Om(승교점 황경), n(도/일)}
// 물리량: NASA 팩트시트 기준(2024), 위성 수: IAU 확정 위성
const PLANETS = [
  { key: 'mercury', name: '수성', eng: 'Mercury', color: '#b5aa9e', size: 3.2, radiusKm: 2440,
    el: { a: 0.38709927, e: 0.20563593, i: 7.00497902, L0: 252.25032350, varpi: 77.45779628, Om: 48.33076593, n: 4.09233880 },
    grav: 0.38, temp: '-173 ~ 427°C', atmo: '거의 없음', vorb: 47.4, rot: '58.6일',
    moons: 0, moonNames: null, period: '88일',
    desc: '태양에 가장 가까운 행성. 대기가 거의 없어 낮과 밤의 온도 차가 600°C에 이릅니다.',
    fun: '이심률이 커서 태양과의 거리가 4,600만~7,000만 km까지 변해요. 궤도가 가장 찌그러진 행성!' },
  { key: 'venus', name: '금성', eng: 'Venus', color: '#e6c98a', size: 5.0, radiusKm: 6052,
    el: { a: 0.72333566, e: 0.00677672, i: 3.39467605, L0: 181.97909950, varpi: 131.60246718, Om: 76.67984255, n: 1.60213022 },
    grav: 0.91, temp: '약 465°C', atmo: 'CO₂ 96.5%', vorb: 35.0, rot: '243일 (역자전)',
    moons: 0, moonNames: null, period: '225일',
    desc: '두꺼운 이산화탄소 대기의 온실효과로 표면이 태양계에서 가장 뜨거운 행성입니다.',
    fun: '자전이 공전보다 느려서 금성의 하루(태양일 117일)는 1년(225일)의 절반이 넘어요.' },
  { key: 'earth', name: '지구', eng: 'Earth', color: '#4f8fe0', size: 5.2, radiusKm: 6371, earth: true,
    el: { a: 1.00000261, e: 0.01671123, i: 0, L0: 100.46457166, varpi: 102.93768193, Om: 0, n: 0.98560912 },
    grav: 1.0, temp: '평균 15°C', atmo: '질소 78% · 산소 21%', vorb: 29.8, rot: '23.9시간',
    moons: 1, moonNames: '달', period: '365.25일',
    desc: '지금까지 알려진, 생명이 사는 유일한 행성. 표면의 71%가 바다로 덮여 있습니다.',
    fun: '지구도 타원 궤도라 1월 초(근일점)에는 7월보다 태양에 약 500만 km 더 가까워요.' },
  { key: 'mars', name: '화성', eng: 'Mars', color: '#d1603f', size: 4.0, radiusKm: 3390,
    el: { a: 1.52371034, e: 0.09339410, i: 1.84969142, L0: 355.44656795, varpi: 336.05637041, Om: 49.55953891, n: 0.52402078 },
    grav: 0.38, temp: '평균 -63°C', atmo: 'CO₂ 95% (희박)', vorb: 24.1, rot: '24.6시간',
    moons: 2, moonNames: '포보스 · 데이모스', period: '687일',
    desc: '산화철 사막의 붉은 행성. 태양계에서 가장 높은 화산 올림푸스산(약 22km)이 있습니다.',
    fun: '지구 중심 뷰로 보면 화성이 약 2년 2개월마다 하늘에서 거꾸로 가는 역행 고리를 그려요.' },
  { key: 'jupiter', name: '목성', eng: 'Jupiter', color: '#d9a877', size: 11, radiusKm: 69911, bands: true,
    el: { a: 5.20288700, e: 0.04838624, i: 1.30439695, L0: 34.39644051, varpi: 14.72847983, Om: 100.47390909, n: 0.08308687 },
    grav: 2.53, temp: '-108°C (구름 위)', atmo: '수소 · 헬륨', vorb: 13.1, rot: '9.9시간',
    moons: 95, moonNames: '이오 · 유로파 · 가니메데 · 칼리스토 등', period: '11.9년',
    desc: '태양계에서 가장 큰 행성. 대적점(大赤點)은 지구보다 큰 거대한 폭풍입니다.',
    fun: '가니메데는 수성보다 큰 태양계 최대 위성이고, 유로파의 얼음 밑 바다는 생명 탐사 후보지예요.' },
  { key: 'saturn', name: '토성', eng: 'Saturn', color: '#e3c98f', size: 9.5, radiusKm: 58232, ring: true,
    el: { a: 9.53667594, e: 0.05386179, i: 2.48599187, L0: 49.95424423, varpi: 92.59887831, Om: 113.66242448, n: 0.03346775 },
    grav: 1.06, temp: '-139°C', atmo: '수소 · 헬륨', vorb: 9.7, rot: '10.7시간',
    moons: 146, moonNames: '타이탄 · 엔켈라두스 등', period: '29.4년',
    desc: '얼음과 암석 조각으로 이루어진 아름다운 고리를 가진 행성입니다.',
    fun: '밀도가 물보다 낮아(0.69 g/cm³) 거대한 욕조가 있다면 물에 뜰 수 있는 유일한 행성이에요.' },
  { key: 'uranus', name: '천왕성', eng: 'Uranus', color: '#9fd4dd', size: 7.0, radiusKm: 25362,
    el: { a: 19.18916464, e: 0.04725744, i: 0.77263783, L0: 313.23810451, varpi: 170.95427630, Om: 74.01692503, n: 0.01173129 },
    grav: 0.89, temp: '-195°C', atmo: '수소 · 헬륨 · 메테인', vorb: 6.8, rot: '17.2시간 (역자전)',
    moons: 28, moonNames: '티타니아 · 오베론 등', period: '84년',
    desc: '자전축이 약 98° 기울어 거의 누워서 공전하는 청록빛 얼음 거인입니다.',
    fun: '메테인이 붉은빛을 흡수해서 청록색으로 보여요. 계절 하나가 지구의 21년씩 이어집니다.' },
  { key: 'neptune', name: '해왕성', eng: 'Neptune', color: '#4f6fd8', size: 6.8, radiusKm: 24622,
    el: { a: 30.06992276, e: 0.00859048, i: 1.77004347, L0: 304.87997031, varpi: 44.96476227, Om: 131.78422574, n: 0.00598103 },
    grav: 1.14, temp: '-201°C', atmo: '수소 · 헬륨 · 메테인', vorb: 5.4, rot: '16.1시간',
    moons: 16, moonNames: '트리톤 등', period: '165년',
    desc: '태양계 가장 바깥의 행성. 시속 2,000km가 넘는 강풍이 붑니다.',
    fun: '관측이 아니라 수학(천왕성 궤도의 흔들림 계산)으로 위치를 예측해 발견한 첫 행성이에요.' },
];

const SUN = {
  name: '태양', eng: 'Sun', radiusKm: 696340,
  desc: '태양계 질량의 99.86%를 차지하는 G2V형 항성. 표면 온도는 약 5,500°C, 중심은 1,500만°C에 이릅니다.',
  fun: '태양 빛이 지구까지 오는 데 약 8분 20초가 걸려요. 우리는 항상 8분 전의 태양을 보고 있는 셈!',
  facts: [
    ['지름', '139만 2,000 km (지구의 109배)'],
    ['질량', '지구의 약 33만 배'],
    ['표면 온도', '약 5,500°C'],
    ['자전', '약 25일 (적도 기준)'],
    ['나이', '약 46억 년 (수명의 절반)'],
    ['식구', '행성 8개 · 왜소행성 · 소행성 · 혜성'],
  ],
};

// 주요 위성 (궤도반지름 km, 공전주기 일) — 화면에는 과장된 궤도로 표시
const MOONS = [
  { parent: 'earth', name: '달', rKm: 384400, period: 27.32, size: 2.0, radKm: 1737, color: '#cfd4dc' },
  { parent: 'mars', name: '포보스', rKm: 9376, period: 0.319, size: 1.3, radKm: 11, color: '#b8a898' },
  { parent: 'mars', name: '데이모스', rKm: 23463, period: 1.263, size: 1.2, radKm: 6, color: '#c8b8a8' },
  { parent: 'jupiter', name: '이오', rKm: 421800, period: 1.769, size: 1.8, radKm: 1822, color: '#e8d47a' },
  { parent: 'jupiter', name: '유로파', rKm: 671100, period: 3.551, size: 1.7, radKm: 1561, color: '#d8ccc0' },
  { parent: 'jupiter', name: '가니메데', rKm: 1070400, period: 7.155, size: 2.2, radKm: 2634, color: '#a89888' },
  { parent: 'jupiter', name: '칼리스토', rKm: 1882700, period: 16.689, size: 2.0, radKm: 2410, color: '#887868' },
  { parent: 'saturn', name: '타이탄', rKm: 1221870, period: 15.945, size: 2.2, radKm: 2575, color: '#d8a858' },
  { parent: 'uranus', name: '티타니아', rKm: 435910, period: 8.706, size: 1.5, radKm: 789, color: '#b8c8d0' },
  { parent: 'neptune', name: '트리톤', rKm: 354759, period: -5.877, size: 1.7, radKm: 1353, color: '#c0d0e0' }, // 음수 = 역행
];

const SPEEDS = [
  { label: '정지', dps: 0 },
  { label: '실시간', dps: 1 / 86400 },
  { label: '1일/초', dps: 1 },
  { label: '1주/초', dps: 7 },
  { label: '1달/초', dps: 30 },
  { label: '1년/초', dps: 365 },
];

// ---- 상태 -----------------------------------------------------
let view, canvas, ctx, cardEl, dateEl;
let raf = null, lastT = 0, hideTimer = null;
let simTime = Date.now();
let speedIdx = 3;
let centerMode = 'sun';        // 'sun' | 'earth'
let s = 13, targetS = 13;      // 픽셀/AU (선형 = 실제 거리 비율)
let yaw = 0, el = 64;          // 시점: 방위각·고도각(90=수직 내려다봄)
let selected = null;           // 'sun' | 행성 인덱스
let belt = [], stars = [];
let screenPos = new Map();     // 이번 프레임의 화면 좌표 (히트테스트용)
let trailCache = { t: 0, mode: '', data: null };
let lastCardUpd = 0;
let drag = null;

const EXIT_TO_GLOBE_S = 1500;  // 지구 중심에서 이 이상 확대하면 지구본으로
const ENTER_S = 300;           // 지구본에서 넘어올 때 시작 배율

// ---- 케플러 궤도 계산 -----------------------------------------
function keplerE(M, e) {
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 6; k++) E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return E;
}

function prepOrbit(p) {
  const w = (p.el.varpi - p.el.Om) * RAD, Om = p.el.Om * RAD, i = p.el.i * RAD;
  const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(Om), sO = Math.sin(Om), ci = Math.cos(i), si = Math.sin(i);
  p.m = [
    cw * cO - sw * sO * ci, -sw * cO - cw * sO * ci,
    cw * sO + sw * cO * ci, -sw * sO + cw * cO * ci,
    sw * si, cw * si,
  ];
  // 궤도 타원 샘플 (E 균등 180점) — 한 번만 계산
  p.orbitPts = [];
  for (let k = 0; k <= 180; k++) {
    const E = (k / 180) * Math.PI * 2;
    const xp = p.el.a * (Math.cos(E) - p.el.e);
    const yp = p.el.a * Math.sqrt(1 - p.el.e ** 2) * Math.sin(E);
    p.orbitPts.push([p.m[0] * xp + p.m[1] * yp, p.m[2] * xp + p.m[3] * yp, p.m[4] * xp + p.m[5] * yp]);
  }
}
PLANETS.forEach(prepOrbit);

// 시각(ms) → 행성의 태양 중심 3차원 좌표 [AU]
function helioPos(p, timeMs) {
  const days = (timeMs - J2000) / 86400000;
  let M = ((p.el.L0 + p.el.n * days - p.el.varpi) % 360) * RAD;
  const E = keplerE(M, p.el.e);
  const xp = p.el.a * (Math.cos(E) - p.el.e);
  const yp = p.el.a * Math.sqrt(1 - p.el.e ** 2) * Math.sin(E);
  return [p.m[0] * xp + p.m[1] * yp, p.m[2] * xp + p.m[3] * yp, p.m[4] * xp + p.m[5] * yp];
}

const EARTH = PLANETS.find((p) => p.earth);
const centerVec = (timeMs) => (centerMode === 'earth' ? helioPos(EARTH, timeMs) : [0, 0, 0]);

// ---- 3D 투영 --------------------------------------------------
function project(v, c, cx, cy) {
  const x = v[0] - c[0], y = v[1] - c[1], z = v[2] - c[2];
  const cyaw = Math.cos(yaw * RAD), syaw = Math.sin(yaw * RAD);
  const x1 = x * cyaw - y * syaw, y1 = x * syaw + y * cyaw;
  const b = (90 - el) * RAD, cb = Math.cos(b), sb = Math.sin(b);
  return [cx + s * x1, cy - s * (y1 * cb + z * sb), y1 * sb - z * cb];
}

const dispR = (radiusKm, minPx) => Math.max(minPx, s * radiusKm * KM2AU);

// ---- 초기화 ---------------------------------------------------
export function initSolar() {
  view = document.getElementById('solar-view');
  canvas = document.getElementById('solar-canvas');
  ctx = canvas.getContext('2d');
  cardEl = document.getElementById('solar-card');
  dateEl = document.getElementById('solar-date');

  for (let i = 0; i < 220; i++) { // 소행성대: 2.2~3.2 AU (실제 위치)
    const h = (i * 2654435761 % 4294967296) / 4294967296;
    const h2 = ((i + 7) * 40503 % 65536) / 65536;
    belt.push({ r: 2.2 + h * 1.0, a: h2 * Math.PI * 2, z: (h - 0.5) * 0.15, sz: 0.5 + h * 1.0 });
  }
  for (let i = 0; i < 240; i++) {
    const h = ((i + 13) * 2654435761 % 4294967296) / 4294967296;
    const h2 = ((i + 31) * 40503 % 65536) / 65536;
    stars.push({ x: h, y: h2, r: 0.3 + ((i * 7919) % 100) / 100 * 1.2, p: h * Math.PI * 2 });
  }

  document.getElementById('solar-exit').addEventListener('click', () => exitSolar());
  document.getElementById('solar-speeds').innerHTML = SPEEDS.map((sp, i) =>
    `<button class="chip ${i === speedIdx ? 'chip-on' : ''}" data-speed="${i}">${sp.label}</button>`).join('');
  document.getElementById('solar-speeds').addEventListener('click', (e) => {
    const b = e.target.closest('[data-speed]');
    if (!b) return;
    speedIdx = Number(b.dataset.speed);
    document.querySelectorAll('#solar-speeds .chip').forEach((c, i) => c.classList.toggle('chip-on', i === speedIdx));
  });
  document.getElementById('solar-modes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-center]');
    if (b) setCenter(b.dataset.center);
    const z = e.target.closest('[data-zoomto]');
    if (z) targetS = z.dataset.zoomto === 'inner' ? fitScale(1.75) : fitScale(31);
    const r = e.target.closest('[data-resetview]');
    if (r) { yaw = 0; el = 64; }
  });

  canvas.addEventListener('mousedown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: false }; });
  addEventListener('mousemove', (e) => {
    if (!drag || !store.solarActive) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    yaw = (yaw + dx * 0.35) % 360;
    el = Math.min(90, Math.max(8, el + dy * 0.3));
    drag.x = e.clientX; drag.y = e.clientY;
  });
  addEventListener('mouseup', () => { setTimeout(() => { drag = null; }, 0); });
  canvas.addEventListener('click', (e) => { if (!drag?.moved) onClick(e); });
  canvas.addEventListener('mousemove', (e) => {
    if (drag) { canvas.style.cursor = 'grabbing'; return; }
    canvas.style.cursor = hitTest(e.clientX, e.clientY) != null ? 'pointer' : 'grab';
  });
  canvas.addEventListener('wheel', (e) => {
    if (!store.solarActive) return; // 이탈 페이드 중 지도의 휠을 가로채지 않도록
    e.preventDefault();
    if (e.deltaY === 0) return;     // 트랙패드 가로 스와이프는 확대가 아님
    const f = e.deltaY > 0 ? 1 / 1.16 : 1.16;
    targetS = Math.min(30000, Math.max(fitScale(34), targetS * f));
    // 지구 중심 뷰에서 계속 확대 → 지구본으로 자연 전환
    if (centerMode === 'earth' && e.deltaY < 0 && targetS >= EXIT_TO_GLOBE_S) exitSolar();
  }, { passive: false });

  cardEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-s="earth-back"]')) exitSolar();
    if (e.target.closest('[data-s="close"]')) { selected = null; cardEl.hidden = true; }
  });
  addEventListener('resize', resize);
}

// 전체 궤도(auMax)를 화면에 맞추는 배율
function fitScale(auMax) { return (Math.min(innerWidth, innerHeight) / 2 - 50) / auMax; }

function setCenter(mode) {
  if (centerMode === mode) return;
  centerMode = mode;
  trailCache.data = null;
  document.querySelectorAll('#solar-modes [data-center]').forEach((c) =>
    c.classList.toggle('chip-on', c.dataset.center === mode));
  document.getElementById('solar-hint').textContent = mode === 'earth'
    ? '지구 중심 뷰: 행성들의 역행 궤적이 보여요 · 계속 확대하면 지구본으로 돌아갑니다'
    : '드래그: 시점 회전 · 휠: 확대/축소 · 행성 클릭: 정보';
}

// ---- 진입/이탈 ------------------------------------------------
export function enterSolar({ center = 'sun' } = {}) {
  if (store.solarActive || store.quizActive || store.tourActive || store.koreaActive) return;
  clearTimeout(hideTimer);
  store.solarActive = true;
  setSpin(false, { silent: true });
  document.body.classList.add('solar-active');
  simTime = Date.now();
  selected = null; cardEl.hidden = true;
  centerMode = ''; setCenter(center);
  s = targetS = center === 'earth' ? ENTER_S : fitScale(31);
  yaw = 0; el = 64;
  view.hidden = false;
  void view.offsetWidth;
  view.classList.add('on');
  resize();
  lastT = performance.now();
  raf = requestAnimationFrame(tick);
  emit('solar:changed', true);
}

export function exitSolar() {
  if (!store.solarActive) return;
  store.solarActive = false;
  document.body.classList.remove('solar-active');
  view.classList.remove('on');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { view.hidden = true; }, 350);
  cancelAnimationFrame(raf); raf = null;
  emit('solar:changed', false);
}

export function isSolarOpen() { return !!store.solarActive; }

function resize() {
  if (!canvas || view.hidden) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  canvas.style.width = innerWidth + 'px';
  canvas.style.height = innerHeight + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

// ---- 메인 루프 ------------------------------------------------
function tick(t) {
  if (!store.solarActive) return;
  const dt = Math.min(0.1, (t - lastT) / 1000);
  lastT = t;
  simTime += SPEEDS[speedIdx].dps * 86400000 * dt;
  s += (targetS - s) * 0.16; // 부드러운 줌
  draw(t);
  if (selected != null && t - lastCardUpd > 600) { lastCardUpd = t; updateCardDistances(); }
  raf = requestAnimationFrame(tick);
}

function draw(tNow) {
  const w = innerWidth, h = innerHeight;
  const cx = w / 2, cy = h / 2 + 10;
  ctx.clearRect(0, 0, w, h);

  // 배경 별
  const tw = tNow * 0.0006;
  for (const st of stars) {
    ctx.globalAlpha = 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(st.p + tw));
    ctx.fillStyle = '#dfe8ff';
    ctx.beginPath(); ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  const d = new Date(simTime);
  dateEl.textContent = `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;

  const c = centerVec(simTime);
  screenPos.clear();

  // 궤도 타원 (태양 중심 뷰) / 역행 궤적 (지구 중심 뷰)
  if (centerMode === 'sun') {
    ctx.lineWidth = 1;
    for (const p of PLANETS) {
      ctx.beginPath();
      for (let k = 0; k < p.orbitPts.length; k++) {
        const [px, py] = project(p.orbitPts[k], c, cx, cy);
        k === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.strokeStyle = 'rgba(140,165,210,0.20)';
      ctx.stroke();
    }
  } else {
    drawTrails(c, cx, cy);
  }

  // 소행성대 (2.2~3.2 AU 실제 위치)
  ctx.fillStyle = 'rgba(180,170,150,0.45)';
  const beltSpin = (simTime - J2000) / 86400000 * 0.08 * RAD;
  for (const b of belt) {
    const a = b.a + beltSpin;
    const [px, py] = project([b.r * Math.cos(a), b.r * Math.sin(a), b.z], c, cx, cy);
    if (px > -10 && px < w + 10 && py > -10 && py < h + 10) ctx.fillRect(px, py, b.sz, b.sz);
  }

  // 천체를 깊이순으로 수집 → 먼 것부터 그리기
  const bodies = [];
  {
    const [px, py, depth] = project([0, 0, 0], c, cx, cy);
    bodies.push({ id: 'sun', x: px, y: py, depth });
  }
  for (let i = 0; i < PLANETS.length; i++) {
    const pos = helioPos(PLANETS[i], simTime);
    const [px, py, depth] = project(pos, c, cx, cy);
    bodies.push({ id: i, x: px, y: py, depth, pos });
  }
  // depth는 작을수록 카메라에 가까움 → 먼 것(큰 값)부터 그린다(페인터 알고리즘)
  bodies.sort((a, b) => b.depth - a.depth);
  for (const b of bodies) {
    if (b.id === 'sun') drawSun(b.x, b.y);
    else drawPlanet(PLANETS[b.id], b.id, b.x, b.y);
    screenPos.set(b.id, b);
  }
}

function drawSun(x, y) {
  const r = dispR(SUN.radiusKm, 7);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
  g.addColorStop(0, 'rgba(255,236,170,1)');
  g.addColorStop(0.3, 'rgba(255,200,80,0.85)');
  g.addColorStop(0.65, 'rgba(255,160,40,0.2)');
  g.addColorStop(1, 'rgba(255,140,20,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  if (selected === 'sun') ring(x, y, r + 6);
  label('태양', x, y + r + 13, true);
}

function drawPlanet(p, idx, x, y) {
  const r = dispR(p.radiusKm, p.size * zoomSizeFactor());
  if (p.ring) {
    ctx.strokeStyle = 'rgba(215,195,150,0.8)';
    ctx.lineWidth = Math.max(1.5, r * 0.22);
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.9, r * 0.7, -0.35, 0, Math.PI * 2); ctx.stroke();
  }
  const pg = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.15, x, y, r);
  pg.addColorStop(0, lighten(p.color, 0.45));
  pg.addColorStop(1, p.color);
  ctx.fillStyle = pg;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  if (p.bands) {
    ctx.strokeStyle = 'rgba(150,100,60,0.5)';
    ctx.lineWidth = Math.max(1, r * 0.09);
    for (const off of [-0.35, 0.05, 0.45]) {
      ctx.beginPath(); ctx.ellipse(x, y, r * 0.92, r * 0.92, 0, Math.PI * (0.15 + off), Math.PI * (0.85 + off)); ctx.stroke();
    }
  }
  drawMoons(p, idx, x, y, r);
  if (selected === idx) ring(x, y, r * (p.ring ? 2.1 : 1.4) + 5);
  // 궤도가 화면에서 너무 작으면(내행성 밀집) 라벨 생략
  if (s * p.el.a > 26 || centerMode === 'earth') label(p.name, x, y + r + 12, false);
}

// 위성: 실제 반지름·주기 사용, 궤도 크기만 보기 좋게 하한 적용
function drawMoons(p, idx, x, y, parentR) {
  const moons = MOONS.filter((m) => m.parent === p.key);
  if (!moons.length) return;
  const days = (simTime - J2000) / 86400000;
  moons.forEach((m, mi) => {
    const orbR = Math.max(parentR + 5 + mi * 4.5, s * m.rKm * KM2AU);
    if (orbR > Math.min(innerWidth, innerHeight)) return;
    const ang = (days / m.period) * Math.PI * 2;
    const mx = x + orbR * Math.cos(ang), my = y - orbR * Math.sin(ang) * Math.sin(el * RAD);
    // 위성 궤도 (선택된 행성 또는 지구만)
    if (selected === idx || p.earth) {
      ctx.strokeStyle = 'rgba(180,195,220,0.22)';
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.ellipse(x, y, orbR, orbR * Math.sin(el * RAD), 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = m.color;
    ctx.beginPath(); ctx.arc(mx, my, Math.max(m.size, s * m.radKm * KM2AU), 0, Math.PI * 2); ctx.fill();
    if (selected === idx && orbR > 16) label(m.name, mx, my + 10, false, 10);
  });
}

// 지구 중심 뷰의 역행 궤적 — 과거 위치를 지구 기준 상대좌표로 샘플
function drawTrails(c, cx, cy) {
  const TRAIL = { mercury: 320, venus: 640, mars: 850, jupiter: 500, saturn: 500, uranus: 420, neptune: 420 };
  // 고배속에서도 재계산은 실제 시간 250ms에 1번으로 제한 (프레임 예산 보호)
  const stale = !trailCache.data || trailCache.mode !== centerMode ||
    (Math.abs(simTime - trailCache.t) > 86400000 * 2 && performance.now() - (trailCache.rt || 0) > 250);
  if (stale) {
    const data = new Map();
    for (const p of PLANETS) {
      if (p.earth) continue;
      const days = TRAIL[p.key] || 400;
      const pts = [];
      for (let k = 0; k <= 110; k++) {
        const t = simTime - (1 - k / 110) * days * 86400000;
        const e = helioPos(EARTH, t);
        const pp = helioPos(p, t);
        pts.push([pp[0] - e[0], pp[1] - e[1], pp[2] - e[2]]);
      }
      data.set(p.key, pts);
    }
    { // 태양 궤적
      const pts = [];
      for (let k = 0; k <= 110; k++) {
        const t = simTime - (1 - k / 110) * 365 * 86400000;
        const e = helioPos(EARTH, t);
        pts.push([-e[0], -e[1], -e[2]]);
      }
      data.set('sun', pts);
    }
    trailCache = { t: simTime, mode: centerMode, data, rt: performance.now() };
  }
  const zero = [0, 0, 0]; // 궤적은 이미 지구 기준 상대좌표
  for (const p of PLANETS) {
    if (p.earth) continue;
    drawTrail(trailCache.data.get(p.key), p.color, zero, cx, cy);
  }
  drawTrail(trailCache.data.get('sun'), '#ffd166', zero, cx, cy);
}
function drawTrail(pts, color, c, cx, cy) {
  if (!pts) return;
  // 알파를 3단계로 묶어 stroke 호출을 줄임 (트레일당 880회 → 3회)
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = color;
  const buckets = [[0, 0.12], [1 / 3, 0.26], [2 / 3, 0.45]];
  for (let bi = 0; bi < 3; bi++) {
    const from = Math.max(1, Math.floor(buckets[bi][0] * pts.length));
    const to = bi === 2 ? pts.length : Math.floor(buckets[bi + 1][0] * pts.length) + 1;
    ctx.globalAlpha = buckets[bi][1];
    ctx.beginPath();
    let [x0, y0] = project(pts[from - 1], c, cx, cy);
    ctx.moveTo(x0, y0);
    for (let k = from; k < to; k++) {
      const [x1, y1] = project(pts[k], c, cx, cy);
      ctx.lineTo(x1, y1);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function zoomSizeFactor() { return Math.min(1, Math.max(0.42, s / 160)); }

function ring(x, y, r) {
  ctx.strokeStyle = 'rgba(255,209,102,0.9)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
}
function label(text, x, y, sun, size = 11.5) {
  ctx.font = `${sun ? '600 ' : ''}${size}px Pretendard, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = sun ? 'rgba(255,225,150,0.95)' : 'rgba(205,218,240,0.92)';
  ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 4;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
}
function lighten(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${Math.min(255, (n >> 16) + 255 * f) | 0},${Math.min(255, ((n >> 8) & 255) + 255 * f) | 0},${Math.min(255, (n & 255) + 255 * f) | 0})`;
}

// ---- 상호작용 -------------------------------------------------
// 그려진 화면 좌표(screenPos) 기준, 가까이 그려진(위에 있는) 천체 우선
function hitTest(mx, my) {
  let best = null, bestDepth = Infinity; // depth 작을수록 카메라에 가까움 = 위에 그려짐
  for (const [id, b] of screenPos) {
    const r = id === 'sun' ? dispR(SUN.radiusKm, 7) + 8
      : Math.max(9, dispR(PLANETS[id].radiusKm, PLANETS[id].size * zoomSizeFactor()) + 6);
    if (Math.hypot(mx - b.x, my - b.y) < r && b.depth < bestDepth) { best = id; bestDepth = b.depth; }
  }
  return best;
}
function onClick(e) {
  const hit = hitTest(e.clientX, e.clientY);
  selected = hit;
  if (hit == null) { cardEl.hidden = true; return; }
  renderCard(hit);
}

// ---- 정보 카드 ------------------------------------------------
const fmtAu = (au) => `${au.toFixed(2)} AU (${(au * AU_KM / 1e8).toFixed(1)}억 km)`;

function renderCard(hit) {
  if (hit === 'sun') {
    cardEl.innerHTML = `
      <button class="panel-close" data-s="close">✕</button>
      <h2>☀️ ${SUN.name} <small>${SUN.eng}</small></h2>
      <dl class="facts">
        ${SUN.facts.map(([k, v]) => `<div class="fact"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}
      </dl>
      <p class="wiki-extract">${escHtml(SUN.desc)}</p>
      <p class="solar-fun">💡 ${escHtml(SUN.fun)}</p>`;
    cardEl.hidden = false;
    return;
  }
  const p = PLANETS[hit];
  cardEl.innerHTML = `
    <button class="panel-close" data-s="close">✕</button>
    <h2><span class="planet-dot" style="background:${p.color}"></span>${escHtml(p.name)} <small>${p.eng}</small></h2>
    <dl class="facts">
      <div class="fact"><dt>지름</dt><dd>${(p.radiusKm * 2).toLocaleString('ko-KR')} km</dd></div>
      <div class="fact"><dt>중력</dt><dd>지구의 ${p.grav}배</dd></div>
      <div class="fact"><dt>표면 온도</dt><dd>${p.temp}</dd></div>
      <div class="fact"><dt>대기</dt><dd>${p.atmo}</dd></div>
      <div class="fact"><dt>태양 평균거리</dt><dd>${fmtAu(p.el.a)}</dd></div>
      <div class="fact"><dt>현재 태양거리</dt><dd id="sc-dsun">—</dd></div>
      ${p.earth ? '' : '<div class="fact"><dt>현재 지구거리</dt><dd id="sc-dearth">—</dd></div>'}
      <div class="fact"><dt>공전</dt><dd>${p.period} · 초속 ${p.vorb} km</dd></div>
      <div class="fact"><dt>궤도 모양</dt><dd>이심률 ${p.el.e.toFixed(3)} · 기울기 ${Math.abs(p.el.i).toFixed(1)}°</dd></div>
      <div class="fact"><dt>자전</dt><dd>${p.rot}</dd></div>
      <div class="fact"><dt>위성</dt><dd>${p.moons}개${p.moonNames ? ` — ${p.moonNames}` : ''}</dd></div>
    </dl>
    <p class="wiki-extract">${escHtml(p.desc)}</p>
    <p class="solar-fun">💡 ${escHtml(p.fun)}</p>
    ${p.earth ? '<button class="btn btn-primary" data-s="earth-back">🌏 지구본으로 돌아가기</button>' : ''}
    <div class="legend-src">물리량: NASA 팩트시트 · 위성 수: IAU 확정(2024) · 거리는 실시간 계산</div>`;
  cardEl.hidden = false;
  updateCardDistances();
}

// 검증·디버깅용 내부 훅 (수학 함수와 카드 렌더를 외부에서 점검)
export const __test = {
  helioPos, keplerE, PLANETS, MOONS, EARTH, renderCard,
  setSimTime: (t) => { simTime = t; },
  state: () => ({ s, targetS, centerMode, yaw, el, selected }),
  select: (id) => { selected = id; renderCard(id); updateCardDistances(); },
};

// 카드의 실시간 거리(태양·지구까지)만 갱신
function updateCardDistances() {
  if (selected == null || selected === 'sun') return;
  const p = PLANETS[selected];
  const pos = helioPos(p, simTime);
  const dSun = Math.hypot(...pos);
  const dsEl = document.getElementById('sc-dsun');
  if (dsEl) dsEl.textContent = fmtAu(dSun);
  if (!p.earth) {
    const e = helioPos(EARTH, simTime);
    const dE = Math.hypot(pos[0] - e[0], pos[1] - e[1], pos[2] - e[2]);
    const deEl = document.getElementById('sc-dearth');
    if (deEl) deEl.textContent = `${fmtAu(dE)} · 빛으로 ${(dE * 8.317).toFixed(0)}분`;
  }
}
