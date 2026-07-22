// ============================================================
// 부트스트랩 — 초기화 순서, UI 배선, 별 배경
// ============================================================
import { BASEMAPS, THEMES, THEME_GROUPS, OVERLAYS, FUEL } from './config.js';
import { store, on, emit } from './store.js';
import { toast, prefersReducedMotion } from './utils.js';
import { loadData } from './data.js';
import { initMap, onDataReady, setBasemap, startIntro, selectCountry, flyToCountry } from './globe.js';
import { setTheme } from './themes.js';
import { setOverlay } from './overlays.js';
import { initPanel } from './panel.js';
import { initSearch } from './search.js';
import { initStats, openStats, closeStats, isStatsOpen } from './stats.js';
import { initCompare, openCompare, closeCompare, isCompareOpen } from './compare.js';
import { initQuiz, showStartScreen as openQuiz, stop as stopQuiz, isQuizOpen } from './quiz.js';
import { initTour, startTour, stopTour, isTourOpen } from './tour.js';
import { initKorea, enterKorea, exitKorea, isKoreaOpen } from './korea.js';
import { initSolar, enterSolar, exitSolar, isSolarOpen } from './solar.js';

// ---- 별 배경 --------------------------------------------------
function initStars() {
  const canvas = document.getElementById('stars');
  const ctx = canvas.getContext('2d');
  let stars = [];
  function resize() {
    canvas.width = innerWidth * devicePixelRatio;
    canvas.height = innerHeight * devicePixelRatio;
    stars = Array.from({ length: Math.round((innerWidth * innerHeight) / 4200) }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: (Math.random() ** 2) * 1.4 + 0.3,
      p: Math.random() * Math.PI * 2,
      s: 0.3 + Math.random() * 1.2,
    }));
  }
  // t=null이면 반짝임 없이 고정 밝기로 1회 렌더 (동작 줄이기용)
  function paint(t) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#dfe8ff';
    for (const st of stars) {
      ctx.globalAlpha = t == null ? 0.62 : 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(st.p + t * 0.0006 * st.s));
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r * devicePixelRatio, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // 동작 줄이기: 정적 별밭 1회만 그리고 애니메이션 루프는 돌리지 않음
  if (prefersReducedMotion()) {
    const staticResize = () => { resize(); paint(null); };
    staticResize();
    addEventListener('resize', staticResize);
    return;
  }

  resize();
  addEventListener('resize', resize);
  let last = 0;
  function draw(t) {
    if (!document.hidden && t - last > 50) { last = t; paint(t); } // ~20fps면 충분
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}

// ---- 로딩 화면 ------------------------------------------------
const TIPS = [
  '지구본을 드래그해서 돌려 보세요',
  'Ctrl(⌘)+드래그로 시점을 기울일 수 있어요',
  '나라를 클릭하면 상세 정보가 열려요',
  "'낮과 밤' 오버레이로 지금 해가 떠 있는 곳을 볼 수 있어요",
  '주제도와 백지도를 함께 쓰면 사회 수업에 딱!',
];
function setProgress(donePct, label) {
  const bar = document.querySelector('#loading .load-bar i');
  const lbl = document.querySelector('#loading .load-label');
  if (bar) bar.style.width = `${donePct}%`;
  if (lbl && label) lbl.textContent = label;
}
function hideLoading() {
  const l = document.getElementById('loading');
  l.classList.add('fade');
  setTimeout(() => l.remove(), 600);
}

// ---- 왼쪽 독(컨트롤) 렌더 --------------------------------------
function renderDock() {
  const bmBox = document.getElementById('dock-basemaps');
  bmBox.innerHTML = Object.entries(BASEMAPS).map(([key, b]) => `
    <button class="bm-card ${key === store.basemap ? 'active' : ''}" data-bm="${key}">
      <span class="bm-emoji">${b.emoji}</span><span>${b.label}</span>
    </button>`).join('');

  const themeRadio = (key) => `
    <label class="radio-row">
      <input type="radio" name="theme" value="${key}" ${key === store.theme ? 'checked' : ''}>
      <span>${THEMES[key].label}</span>
    </label>`;
  const thBox = document.getElementById('dock-themes');
  thBox.innerHTML = themeRadio('none') +
    THEME_GROUPS.map((g) => `
      <div class="dock-group">${g.label}</div>
      ${g.keys.map(themeRadio).join('')}`).join('');

  const ovBox = document.getElementById('dock-overlays');
  const ovGroups = [...new Set(OVERLAYS.map((o) => o.group))];
  ovBox.innerHTML = ovGroups.map((grp) => `
    <div class="dock-group">${grp}</div>
    ${OVERLAYS.filter((o) => o.group === grp).map((o) => `
      <label class="check-row">
        <input type="checkbox" data-ov="${o.key}" ${store.overlays[o.key] ? 'checked' : ''}>
        <span>${o.label}</span>
      </label>`).join('')}`).join('');
}

// 데이터 오버레이(발전소·항공·교통망)용 별도 범례
function renderOverlayLegend() {
  const box = document.getElementById('overlay-legend');
  if (!box) return;
  const O = store.overlays; const S = store.sources || {};
  const parts = [];
  if (O.powerplants) {
    parts.push(`<div class="legend-title">발전소 (연료별)</div>` +
      FUEL.order.map((k) => `<div class="legend-row"><span class="dot" style="background:${FUEL.map[k].color}"></span><span>${FUEL.map[k].label}</span></div>`).join('') +
      `<div class="legend-src">● 크기 = 설비용량 · ${S.powerplants?.cite || ''}</div>`);
  }
  if (O.airtraffic) {
    parts.push(`<div class="legend-title">항공 교통량</div>
      <div class="legend-row"><span class="dot" style="background:#ffd166"></span><span>주요 공항 (● 크기 = 연 여객)</span></div>
      <div class="legend-src">${S.airtraffic?.cite || 'ACI World 2023'}</div>`);
  }
  if (O.highways || O.railways) {
    const rows = [];
    if (O.highways) rows.push(`<div class="legend-row"><span class="line-sw" style="background:#ff8f4d"></span><span>고속도로·주요 도로</span></div>`);
    if (O.railways) rows.push(`<div class="legend-row"><span class="line-sw dash"></span><span>철도</span></div>`);
    parts.push(`<div class="legend-title">교통망</div>${rows.join('')}<div class="legend-src">Natural Earth 1:10m (2022)</div>`);
  }
  if (O.citypop) {
    parts.push(`<div class="legend-title">도시 인구</div>
      <div class="legend-row"><span class="dot" style="background:rgba(232,123,164,0.6)"></span><span>도시권 인구 (● 넓이 비례)</span></div>
      <div class="legend-src">${S.citypop?.cite || 'Natural Earth 1:10m (2022)'}</div>`);
  }
  if (O.admin1) {
    parts.push(`<div class="legend-title">행정구역(주·도)</div>
      <div class="legend-row"><span class="line-sw" style="border-top-style:dashed;border-top-color:#8ea0bd"></span><span>주·도 경계 (확대 시 이름 표시)</span></div>
      <div class="legend-src">${S.admin1?.cite || 'Natural Earth 1:10m (2022)'}</div>`);
  }
  box.innerHTML = parts.join('<div class="legend-div"></div>');
  box.hidden = parts.length === 0;
}

function syncDock() {
  document.querySelectorAll('[data-bm]').forEach((b) =>
    b.classList.toggle('active', b.dataset.bm === store.basemap));
  document.querySelectorAll('[data-ov]').forEach((c) => {
    c.checked = !!store.overlays[c.dataset.ov];
  });
  document.querySelectorAll('input[name="theme"]').forEach((rd) => {
    rd.checked = rd.value === store.theme;
  });
}

function wireUi() {
  renderDock();
  const dock = document.getElementById('dock');
  dock.addEventListener('click', (e) => {
    const bm = e.target.closest('[data-bm]');
    if (bm) { setBasemap(bm.dataset.bm); syncDock(); }
  });
  dock.addEventListener('change', (e) => {
    if (e.target.name === 'theme') {
      if (isKoreaOpen()) { // 국내 뷰 중 세계 주제도는 시·도 채색을 덮으므로 차단
        toast('국내 뷰에서는 세계 주제도를 쓸 수 없어요. 먼저 세계 지도로 돌아가 주세요.');
        syncDock();
      } else setTheme(e.target.value);
    }
    const ov = e.target.closest('[data-ov]');
    if (ov) setOverlay(ov.dataset.ov, ov.checked);
  });
  on('overlays:changed', syncDock);
  on('overlays:changed', renderOverlayLegend);
  on('basemap:changed', syncDock);
  on('theme:changed', syncDock);
  on('korea:changed', syncDock);

  // 상단 내비게이션
  document.getElementById('topnav').addEventListener('click', (e) => {
    const b = e.target.closest('[data-nav]');
    if (!b) return;
    const nav = b.dataset.nav;
    const wasSolar = isSolarOpen(); // closeAllPanels가 태양계를 닫기 전에 기억(토글용)
    closeAllPanels();
    // 지도 전체를 쓰는 모드(퀴즈·투어·태양계)는 국내 뷰를 먼저 종료
    if (['quiz', 'tour', 'solar'].includes(nav) && isKoreaOpen()) exitKorea();
    if (nav === 'stats') openStats();
    else if (nav === 'compare') openCompare();
    else if (nav === 'quiz') openQuiz();
    else if (nav === 'tour') startTour();
    else if (nav === 'korea') { if (isKoreaOpen()) exitKorea(); else enterKorea(); }
    else if (nav === 'solar') { if (!wasSolar) enterSolar({ center: 'sun' }); }
    else if (nav === 'help') document.getElementById('help-modal').hidden = false;
  });
  on('solar:enter', () => {
    closeAllPanels(); // 휠 축소 진입 경로에서도 퀴즈 카드 등 정리
    if (isKoreaOpen()) exitKorea({ fly: false });
    enterSolar({ center: 'earth' }); // 지구본에서 축소해 나왔으므로 지구 중심으로 이어짐
  });

  // 도움말/출처 모달 닫기
  for (const id of ['help-modal', 'credits-modal']) {
    const m = document.getElementById(id);
    m.addEventListener('click', (e) => {
      if (e.target === m || e.target.closest('[data-close]')) m.hidden = true;
    });
  }
  document.getElementById('credits-link').addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('credits-modal').hidden = false;
  });

  // 모바일: 독 접기/펼치기
  document.getElementById('dock-toggle').addEventListener('click', () => {
    dock.classList.toggle('open');
  });

  // 키보드
  addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
      e.preventDefault();
      document.getElementById('search-input').focus();
    } else if (e.key === 'Escape') {
      // 위에 떠 있는 모달부터 닫고, 그다음 전체 화면 모드를 닫는다
      if (isStatsOpen()) closeStats();
      else if (isCompareOpen()) closeCompare();
      else if (!document.getElementById('help-modal').hidden) document.getElementById('help-modal').hidden = true;
      else if (!document.getElementById('credits-modal').hidden) document.getElementById('credits-modal').hidden = true;
      else if (isTourOpen()) stopTour();
      else if (isQuizOpen()) stopQuiz();
      else if (isSolarOpen()) exitSolar();
      else if (isKoreaOpen()) exitKorea();
    }
  });
}

function closeAllPanels() {
  if (isStatsOpen()) closeStats();
  if (isCompareOpen()) closeCompare();
  if (isTourOpen()) stopTour();
  if (isQuizOpen()) stopQuiz();
  if (isSolarOpen()) exitSolar();
}

// ---- 시작 -----------------------------------------------------
async function boot() {
  initStars();
  if (!window.maplibregl) {
    setProgress(0, '지도 라이브러리를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.');
    return;
  }
  setProgress(8, '지구본 엔진 시동…');
  initMap();
  initPanel(); initSearch(); initStats(); initCompare(); initQuiz(); initTour();
  initKorea(); initSolar();

  let tipIdx = 0;
  const tipEl = document.querySelector('#loading .load-tip');
  const tipTimer = setInterval(() => {
    if (tipEl) tipEl.textContent = `💡 ${TIPS[tipIdx++ % TIPS.length]}`;
  }, 2600);

  try {
    await loadData((done, total, label) =>
      setProgress(10 + (done / total) * 80, `${label} 불러오는 중…`));
  } catch (e) {
    console.error(e);
    clearInterval(tipTimer);
    setProgress(100, '데이터를 불러오지 못했어요. 새로고침(F5) 해 주세요.');
    toast('데이터 로드에 실패했어요.');
    return;
  }
  setProgress(95, '지구본 꾸미는 중…');
  onDataReady();
  wireUi();
  clearInterval(tipTimer);
  setProgress(100, '완료!');
  setTimeout(() => { hideLoading(); startIntro(); }, 350);
}

// 디버깅·확장용 전역 핸들
window.atlas = { store, setBasemap, setTheme, setOverlay, selectCountry, flyToCountry, emit };

boot();
