// ============================================================
// 세계 명소 투어 — 위성 영상으로 떠나는 자동 여행
// ============================================================
import { TOUR } from './config.js';
import { store } from './store.js';
import { escHtml } from './utils.js';
import { setBasemap, setTerrain, isTerrainOn, setSpin } from './globe.js';

let card;
let state = null; // { idx, timer, playing, savedBasemap, savedTerrain }
const DWELL = 10_000; // 각 명소에서 머무는 시간

export function initTour() {
  card = document.getElementById('tour-card');
  card.addEventListener('click', (e) => {
    const t = e.target.closest('[data-t]');
    if (!t) return;
    const a = t.dataset.t;
    if (a === 'prev') go(state.idx - 1, { manual: true });
    else if (a === 'next') go(state.idx + 1, { manual: true });
    else if (a === 'toggle') togglePlay();
    else if (a === 'quit') stopTour();
    else if (a === 'jump') go(Number(t.dataset.idx), { manual: true });
  });
}

export function startTour() {
  if (state) { stopTour(); }
  setSpin(false, { silent: true });
  state = {
    idx: -1, timer: null, playing: true,
    savedBasemap: store.basemap,
    savedTerrain: isTerrainOn(),
  };
  store.tourActive = true;
  if (store.basemap !== 'satellite') setBasemap('satellite');
  go(0);
}

function go(idx, { manual = false } = {}) {
  if (!state) return;
  clearTimeout(state.timer);
  if (idx < 0) idx = TOUR.length - 1;
  if (idx >= TOUR.length) { stopTour(true); return; }
  state.idx = idx;
  const stop = TOUR[idx];

  // 지형 필요 여부에 따라 3D 전환
  const wantTerrain = !!stop.terrain;
  if (wantTerrain !== isTerrainOn()) setTerrain(wantTerrain);

  store.map.flyTo({ ...stop.cam, speed: 0.75, curve: 1.6, essential: true });
  render(stop);
  if (state.playing && !manual) armTimer();
  else if (state.playing && manual) armTimer();
}

function armTimer() {
  clearTimeout(state.timer);
  // 비행 시간 + 머무는 시간 이후 다음 장소로
  state.timer = setTimeout(() => { if (state?.playing) go(state.idx + 1); }, DWELL + 4000);
}

function togglePlay() {
  if (!state) return;
  state.playing = !state.playing;
  if (state.playing) armTimer();
  else clearTimeout(state.timer);
  render(TOUR[state.idx]);
}

function render(stop) {
  const dots = TOUR.map((s, i) =>
    `<button class="tour-dot ${i === state.idx ? 'active' : ''}" data-t="jump" data-idx="${i}" title="${escHtml(s.name)}"></button>`).join('');
  card.innerHTML = `
    <div class="tour-head">
      <span class="tour-count">${state.idx + 1} / ${TOUR.length}</span>
      <h3>${escHtml(stop.name)}</h3>
      <span class="tour-country">${escHtml(stop.country)}</span>
      <button class="panel-close" data-t="quit" title="투어 마치기">✕</button>
    </div>
    <p class="tour-desc">${escHtml(stop.desc)}</p>
    <div class="tour-controls">
      <button class="btn" data-t="prev">◀ 이전</button>
      <button class="btn btn-primary" data-t="toggle">${state.playing ? '⏸ 일시정지' : '▶ 자동 재생'}</button>
      <button class="btn" data-t="next">다음 ▶</button>
    </div>
    <div class="tour-dots">${dots}</div>`;
  card.hidden = false;
}

export function stopTour(finished = false) {
  if (!state) return;
  clearTimeout(state.timer);
  const { savedBasemap, savedTerrain } = state;
  state = null;
  store.tourActive = false;
  card.hidden = true;
  if (isTerrainOn() !== savedTerrain) setTerrain(savedTerrain);
  if (store.basemap !== savedBasemap) setBasemap(savedBasemap);
  if (finished) {
    store.map.flyTo({ center: [127.5, 25], zoom: 1.7, pitch: 0, bearing: 0, speed: 0.9, essential: true });
  }
}

export function isTourOpen() { return card && !card.hidden; }
