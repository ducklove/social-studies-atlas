// ============================================================
// 태양계 시뮬레이션 뷰 — 지구본에서 더 축소하면 나타나는 화면
//   행성 위치: J2000 평균 궤도 요소(평균 경도) 원궤도 근사
//   궤도 간격은 로그 배율, 행성 크기는 실제 비율 아님(교육용)
// ============================================================
import { store, emit } from './store.js';
import { escHtml } from './utils.js';
import { setSpin } from './globe.js';

const J2000 = Date.UTC(2000, 0, 1, 12); // 기준 원기(epoch)

// L0: J2000 평균 경도(도), n: 일당 평균 운동(도/일) — 천문연감 근사값
const PLANETS = [
  { name: '수성', au: 0.387, L0: 252.251, n: 4.09233445, size: 3.4, color: '#b5aa9e',
    dia: '4,879 km', dist: '5,790만 km (0.39 AU)', period: '88일', rot: '58.6일', moons: 0,
    desc: '태양에 가장 가까운 행성. 대기가 거의 없어 낮과 밤의 온도 차가 600°C에 이릅니다.' },
  { name: '금성', au: 0.723, L0: 181.980, n: 1.60213034, size: 5.4, color: '#e6c98a',
    dia: '12,104 km', dist: '1억 820만 km (0.72 AU)', period: '225일', rot: '243일 (역자전)', moons: 0,
    desc: '두꺼운 이산화탄소 대기의 온실효과로 표면이 약 465°C. 태양계에서 가장 뜨거운 행성입니다.' },
  { name: '지구', au: 1.000, L0: 100.464, n: 0.98560912, size: 5.7, color: '#4f8fe0', earth: true,
    dia: '12,742 km', dist: '1억 4,960만 km (1 AU)', period: '365.25일', rot: '23.9시간', moons: 1,
    desc: '지금까지 알려진, 생명이 사는 유일한 행성. 표면의 71%가 바다로 덮여 있습니다.' },
  { name: '화성', au: 1.524, L0: 355.447, n: 0.52402068, size: 4.4, color: '#d1603f',
    dia: '6,779 km', dist: '2억 2,790만 km (1.52 AU)', period: '687일', rot: '24.6시간', moons: 2,
    desc: '산화철 사막의 붉은 행성. 태양계에서 가장 높은 화산 올림푸스산(약 22km)이 있습니다.' },
  { name: '목성', au: 5.203, L0: 34.397, n: 0.08308529, size: 13, color: '#d9a877', bands: true,
    dia: '139,820 km', dist: '7억 7,830만 km (5.20 AU)', period: '11.9년', rot: '9.9시간', moons: 95,
    desc: '태양계에서 가장 큰 행성. 대적점(大赤點)은 지구보다 큰 거대한 폭풍입니다.' },
  { name: '토성', au: 9.537, L0: 49.954, n: 0.03344414, size: 11, color: '#e3c98f', ring: true,
    dia: '116,460 km', dist: '14억 2,700만 km (9.54 AU)', period: '29.4년', rot: '10.7시간', moons: 146,
    desc: '얼음과 암석 조각으로 이루어진 아름다운 고리를 가진 행성입니다.' },
  { name: '천왕성', au: 19.19, L0: 313.238, n: 0.01172834, size: 7.6, color: '#9fd4dd',
    dia: '50,724 km', dist: '28억 7,100만 km (19.2 AU)', period: '84년', rot: '17.2시간 (역자전)', moons: 28,
    desc: '자전축이 약 98° 기울어 거의 누워서 공전하는 청록빛 얼음 거인입니다.' },
  { name: '해왕성', au: 30.07, L0: 304.880, n: 0.00598103, size: 7.4, color: '#4f6fd8',
    dia: '49,244 km', dist: '44억 9,500만 km (30.1 AU)', period: '165년', rot: '16.1시간', moons: 16,
    desc: '태양계 가장 바깥의 행성. 시속 2,000km가 넘는 강풍이 붑니다.' },
];

const SUN = {
  name: '태양', dia: '139만 2,000 km (지구의 109배)', dist: '—', period: '—',
  rot: '약 25일(적도)', moons: '행성 8개',
  desc: '태양계 질량의 99.86%를 차지하는 별. 표면 온도는 약 5,500°C, 중심은 1,500만°C에 이릅니다.',
};

const SPEEDS = [
  { label: '정지', dps: 0 },
  { label: '실시간', dps: 1 / 86400 },
  { label: '1일/초', dps: 1 },
  { label: '1주/초', dps: 7 },
  { label: '1달/초', dps: 30 },
  { label: '1년/초', dps: 365 },
];

let view, canvas, ctx, cardEl, dateEl;
let raf = null, lastT = 0, hideTimer = null;
let simTime = Date.now();
let speedIdx = 3; // 1주/초
let viewScale = 1;
let selected = null; // 'sun' | planet index
let belt = [];       // 소행성대 점들 (결정적 의사난수)
let stars = [];      // 배경 별 (결정적 의사난수)

export function initSolar() {
  view = document.getElementById('solar-view');
  canvas = document.getElementById('solar-canvas');
  ctx = canvas.getContext('2d');
  cardEl = document.getElementById('solar-card');
  dateEl = document.getElementById('solar-date');

  // 소행성대: 화성~목성 사이, 인덱스 기반 의사난수(재현 가능)
  for (let i = 0; i < 160; i++) {
    const h = (i * 2654435761 % 4294967296) / 4294967296;
    const h2 = ((i + 7) * 40503 % 65536) / 65536;
    belt.push({ f: 0.44 + 0.10 * h, a: h2 * Math.PI * 2, s: 0.5 + h * 1.1, w: 0.02 + 0.05 * h2 });
  }
  // 배경 별
  for (let i = 0; i < 240; i++) {
    const h = ((i + 13) * 2654435761 % 4294967296) / 4294967296;
    const h2 = ((i + 31) * 40503 % 65536) / 65536;
    stars.push({ x: h, y: h2, r: 0.3 + ((i * 7919) % 100) / 100 * 1.2, p: h * Math.PI * 2 });
  }

  document.getElementById('solar-exit').addEventListener('click', exitSolar);
  document.getElementById('solar-speeds').innerHTML = SPEEDS.map((s, i) =>
    `<button class="chip ${i === speedIdx ? 'chip-on' : ''}" data-speed="${i}">${s.label}</button>`).join('');
  document.getElementById('solar-speeds').addEventListener('click', (e) => {
    const b = e.target.closest('[data-speed]');
    if (!b) return;
    speedIdx = Number(b.dataset.speed);
    document.querySelectorAll('#solar-speeds .chip').forEach((c, i) => c.classList.toggle('chip-on', i === speedIdx));
  });
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    viewScale = Math.min(3, Math.max(0.55, viewScale * (e.deltaY > 0 ? 0.92 : 1.08)));
  }, { passive: false });
  cardEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-s="earth-back"]')) exitSolar();
    if (e.target.closest('[data-s="close"]')) { selected = null; cardEl.hidden = true; }
  });
  addEventListener('resize', resize);
}

export function enterSolar() {
  if (store.solarActive || store.quizActive || store.tourActive || store.koreaActive) return;
  clearTimeout(hideTimer); // 직전 exit의 숨김 타이머가 재진입한 뷰를 지우지 않도록
  store.solarActive = true;
  setSpin(false, { silent: true });
  document.body.classList.add('solar-active');
  simTime = Date.now();
  selected = null; cardEl.hidden = true;
  view.hidden = false;
  void view.offsetWidth; // 강제 reflow → 트랜지션 보장 (rAF는 숨김 탭에서 멈추므로 사용하지 않음)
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

// ---- 기하 ----
function resize() {
  if (!canvas || view.hidden) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  canvas.style.width = innerWidth + 'px';
  canvas.style.height = innerHeight + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

// 로그 배율 궤도 반지름 (0~1) — 수성 0.17 ~ 해왕성 0.99
function orbitF(au) {
  return 0.12 + 0.88 * (Math.log(au) - Math.log(0.3)) / (Math.log(32) - Math.log(0.3));
}
function center() { return [innerWidth / 2, innerHeight / 2 + 14]; }
function maxR() { return (Math.min(innerWidth, innerHeight) / 2 - 40) * viewScale; }

// 행성의 화면 위치 (황도 북쪽에서 내려다본 반시계 공전)
function planetPos(p, timeMs) {
  const days = (timeMs - J2000) / 86400000;
  const theta = ((p.L0 + p.n * days) % 360) * Math.PI / 180;
  const [cx, cy] = center();
  const r = orbitF(p.au) * maxR();
  return [cx + r * Math.cos(theta), cy - r * Math.sin(theta), r, theta];
}

// ---- 렌더 ----
function tick(t) {
  if (!store.solarActive) return;
  const dt = Math.min(0.1, (t - lastT) / 1000);
  lastT = t;
  simTime += SPEEDS[speedIdx].dps * 86400000 * dt;
  draw();
  raf = requestAnimationFrame(tick);
}

function draw() {
  const w = innerWidth, h = innerHeight;
  ctx.clearRect(0, 0, w, h);
  const [cx, cy] = center();
  const R = maxR();

  // 배경 별
  const tw = performance.now() * 0.0006;
  for (const st of stars) {
    ctx.globalAlpha = 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(st.p + tw));
    ctx.fillStyle = '#dfe8ff';
    ctx.beginPath(); ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 날짜 표기
  const d = new Date(simTime);
  dateEl.textContent = `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;

  // 궤도
  ctx.lineWidth = 1;
  for (const p of PLANETS) {
    ctx.beginPath();
    ctx.arc(cx, cy, orbitF(p.au) * R, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(140,165,210,0.18)';
    ctx.stroke();
  }

  // 소행성대
  ctx.fillStyle = 'rgba(180,170,150,0.5)';
  const beltSpin = (simTime - J2000) / 86400000 * 0.25 * Math.PI / 180; // 천천히 회전
  for (const b of belt) {
    const r = (b.f + b.w * Math.sin(b.a * 5)) * R;
    const a = b.a + beltSpin;
    ctx.fillRect(cx + r * Math.cos(a), cy - r * Math.sin(a), b.s, b.s);
  }

  // 태양
  const sunR = Math.max(10, 16 * Math.min(1, viewScale));
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, sunR * 3);
  g.addColorStop(0, 'rgba(255,236,170,1)');
  g.addColorStop(0.25, 'rgba(255,200,80,0.9)');
  g.addColorStop(0.6, 'rgba(255,160,40,0.25)');
  g.addColorStop(1, 'rgba(255,140,20,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, sunR * 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(cx, cy, sunR, 0, Math.PI * 2); ctx.fill();
  if (selected === 'sun') ring(cx, cy, sunR + 6);
  label('태양', cx, cy + sunR + 14, true);

  // 행성
  PLANETS.forEach((p, i) => {
    const [x, y] = planetPos(p, simTime);
    const s = p.size * (0.8 + 0.4 * Math.min(1, viewScale));

    if (p.ring) { // 토성 고리
      ctx.strokeStyle = 'rgba(215,195,150,0.8)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(x, y, s * 1.9, s * 0.7, -0.35, 0, Math.PI * 2); ctx.stroke();
    }
    const pg = ctx.createRadialGradient(x - s * 0.35, y - s * 0.35, s * 0.15, x, y, s);
    pg.addColorStop(0, lighten(p.color, 0.45));
    pg.addColorStop(1, p.color);
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill();
    if (p.bands) { // 목성 줄무늬
      ctx.strokeStyle = 'rgba(150,100,60,0.5)';
      ctx.lineWidth = 1.2;
      for (const off of [-0.35, 0.05, 0.45]) {
        ctx.beginPath(); ctx.ellipse(x, y, s * 0.92, s * 0.92, 0, Math.PI * (0.15 + off), Math.PI * (0.85 + off)); ctx.stroke();
      }
    }
    if (p.earth) { // 달
      const mAng = ((simTime - J2000) / 86400000 / 27.32) * Math.PI * 2;
      const mx = x + (s + 7) * Math.cos(mAng), my = y - (s + 7) * Math.sin(mAng);
      ctx.fillStyle = '#cfd4dc';
      ctx.beginPath(); ctx.arc(mx, my, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    if (selected === i) ring(x, y, s * (p.ring ? 2.1 : 1.4) + 5);
    label(p.name, x, y + s + 13, false);
  });
}

function ring(x, y, r) {
  ctx.strokeStyle = 'rgba(255,209,102,0.9)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
}
function label(text, x, y, sun) {
  ctx.font = `${sun ? '600 ' : ''}11.5px Pretendard, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = sun ? 'rgba(255,225,150,0.95)' : 'rgba(205,218,240,0.92)';
  ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 4;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
}
function lighten(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + 255 * f), g2 = Math.min(255, ((n >> 8) & 255) + 255 * f), b = Math.min(255, (n & 255) + 255 * f);
  return `rgb(${r | 0},${g2 | 0},${b | 0})`;
}

// ---- 상호작용 ----
function hitTest(mx, my) {
  // 행성이 태양보다 위에 그려지므로, 판정도 행성을 먼저(그리기 z-순서와 일치)
  for (let i = PLANETS.length - 1; i >= 0; i--) {
    const p = PLANETS[i];
    const [x, y] = planetPos(p, simTime);
    const s = p.size * (0.8 + 0.4 * Math.min(1, viewScale));
    if (Math.hypot(mx - x, my - y) < Math.max(9, s + 6)) return i;
  }
  const [cx, cy] = center();
  const sunR = Math.max(10, 16 * Math.min(1, viewScale));
  if (Math.hypot(mx - cx, my - cy) < sunR + 8) return 'sun';
  return null;
}
function onMove(e) {
  canvas.style.cursor = hitTest(e.clientX, e.clientY) != null ? 'pointer' : 'default';
}
function onClick(e) {
  const hit = hitTest(e.clientX, e.clientY);
  selected = hit;
  if (hit == null) { cardEl.hidden = true; return; }
  renderCard(hit === 'sun' ? SUN : PLANETS[hit], hit !== 'sun' && PLANETS[hit].earth);
}

function renderCard(p, isEarth) {
  cardEl.innerHTML = `
    <button class="panel-close" data-s="close">✕</button>
    <h2>${escHtml(p.name)}</h2>
    <dl class="facts">
      <div class="fact"><dt>지름</dt><dd>${escHtml(p.dia)}</dd></div>
      <div class="fact"><dt>태양까지</dt><dd>${escHtml(p.dist)}</dd></div>
      <div class="fact"><dt>공전 주기</dt><dd>${escHtml(String(p.period))}</dd></div>
      <div class="fact"><dt>자전 주기</dt><dd>${escHtml(String(p.rot))}</dd></div>
      <div class="fact"><dt>위성</dt><dd>${escHtml(String(p.moons))}${typeof p.moons === 'number' ? '개' : ''}</dd></div>
    </dl>
    <p class="wiki-extract">${escHtml(p.desc)}</p>
    ${isEarth ? '<button class="btn btn-primary" data-s="earth-back">🌏 지구본으로 돌아가기</button>' : ''}
    <div class="legend-src">위성 수: IAU/NASA 확정 위성 기준(2024) · 위치는 평균 궤도 근사</div>`;
  cardEl.hidden = false;
}
