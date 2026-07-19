// ============================================================
// 지리 퀴즈 — 나라 찾기 / 국기 보고 찾기
// ============================================================
import { URLS, QUIZ, CONTINENT_KO } from './config.js';
import { store, on, emit } from './store.js';
import { escHtml, toast } from './utils.js';
import { flashCountry, flyToCountry, setSpin } from './globe.js';
import { setOverlay } from './overlays.js';

let card;
let state = null; // { mode, pool, order, round, score, streak, answered, savedOverlays }

export function initQuiz() {
  card = document.getElementById('quiz-card');
  on('quiz:guess', (iso3) => handleGuess(iso3));
  card.addEventListener('click', (e) => {
    const t = e.target.closest('[data-q]');
    if (!t) return;
    const a = t.dataset.q;
    if (a === 'start') start(card.querySelector('#quiz-mode').value, card.querySelector('#quiz-continent').value);
    else if (a === 'next') nextRound();
    else if (a === 'quit') stop();
    else if (a === 'retry') showStartScreen();
  });
}

export function showStartScreen() {
  const best = Number(localStorage.getItem('atlas.quiz.best') || 0);
  const continents = ['all', 'Asia', 'Europe', 'Africa', 'North America', 'South America', 'Oceania'];
  card.innerHTML = `
    <div class="quiz-head"><h3>🧭 지리 퀴즈</h3><button class="panel-close" data-q="quit">✕</button></div>
    <p class="quiz-desc">문제로 나온 나라를 지구본에서 직접 클릭하세요! (총 ${QUIZ.rounds}문제)</p>
    <div class="quiz-opts">
      <label>모드
        <select id="quiz-mode">
          <option value="name">나라 이름 보고 찾기</option>
          <option value="flag">국기 보고 찾기</option>
        </select>
      </label>
      <label>범위
        <select id="quiz-continent">
          ${continents.map((c) => `<option value="${c}">${c === 'all' ? '전 세계' : CONTINENT_KO[c]}</option>`).join('')}
        </select>
      </label>
    </div>
    <button class="btn btn-primary" data-q="start">시작하기 ▶</button>
    ${best ? `<div class="quiz-best">🏆 최고 기록: ${best}점</div>` : ''}`;
  card.hidden = false;
}

function samplePool(continent) {
  const pool = store.countries.filter((r) =>
    r.iso3 !== 'ATA' && (r.pop || 0) >= QUIZ.minPop && r.iso2 &&
    (continent === 'all' || r.continent === continent));
  // 무작위 셔플 후 앞에서 rounds개
  const arr = [...pool];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, QUIZ.rounds);
}

function start(mode, continent) {
  const order = samplePool(continent);
  if (order.length < QUIZ.rounds) { toast('이 범위에는 출제할 나라가 부족해요.'); return; }
  // 결과 화면에 머무는 동안 자동 진입한 국내 뷰가 있으면 정리 (클릭 차단 방지)
  if (store.koreaActive) emit('korea:force-exit');
  // 정답 노출 방지: 라벨·도시 오버레이 잠시 끄기
  const saved = { labels: !!store.overlays.labels, cities: !!store.overlays.cities };
  if (saved.labels) setOverlay('labels', false, { manual: false });
  if (saved.cities) setOverlay('cities', false, { manual: false });
  setSpin(false, { silent: true });
  state = { mode, order, round: 0, score: 0, streak: 0, answered: false, savedOverlays: saved };
  store.quizActive = true;
  // 전 세계가 보이도록 축소
  store.map.flyTo({ zoom: 1.6, pitch: 0, bearing: 0, speed: 1.2, essential: true });
  renderRound();
}

function renderRound() {
  const r = state.order[state.round];
  const qHtml = state.mode === 'flag'
    ? `<img class="quiz-flag" src="${URLS.flag(r.iso2, 160)}" alt="어느 나라 국기일까요?">`
    : `<div class="quiz-target">${escHtml(r.nameKo)}</div>`;
  card.innerHTML = `
    <div class="quiz-head">
      <span class="quiz-progress">${state.round + 1} / ${QUIZ.rounds}</span>
      <span class="quiz-score">⭐ ${state.score}점${state.streak >= 2 ? ` · 🔥${state.streak}연속` : ''}</span>
      <button class="panel-close" data-q="quit" title="그만하기">✕</button>
    </div>
    <div class="quiz-q">${state.mode === 'flag' ? '이 국기의 나라를 클릭!' : '이 나라를 지구본에서 클릭!'}</div>
    ${qHtml}
    <div class="quiz-feedback" id="quiz-feedback"></div>`;
  card.hidden = false;
}

function handleGuess(iso3) {
  if (!state || state.answered) return;
  const target = state.order[state.round];
  const fb = card.querySelector('#quiz-feedback');
  state.answered = true;
  if (iso3 === target.iso3) {
    const pts = QUIZ.base + state.streak * QUIZ.streakBonus;
    state.score += pts;
    state.streak += 1;
    flashCountry(target.iso3, '#0ca30c');
    fb.innerHTML = `<div class="quiz-ok">✅ 정답! +${pts}점</div>
      <button class="btn btn-primary" data-q="next">다음 문제 ▶</button>`;
  } else {
    state.streak = 0;
    const clicked = store.byIso3.get(iso3);
    flashCountry(target.iso3, '#ffd166', 2500);
    flyToCountry(target.iso3, { select: false });
    fb.innerHTML = `<div class="quiz-no">❌ 아쉬워요! ${clicked ? `클릭한 곳은 <b>${escHtml(clicked.nameKo)}</b>,` : ''}
      정답은 노란색으로 표시된 <b>${escHtml(target.nameKo)}</b>입니다.</div>
      <button class="btn btn-primary" data-q="next">다음 문제 ▶</button>`;
  }
}

function nextRound() {
  if (!state) return;
  state.round += 1;
  state.answered = false;
  if (state.round >= QUIZ.rounds) { finish(); return; }
  store.map.flyTo({ zoom: 1.6, pitch: 0, bearing: 0, speed: 1.2, essential: true });
  renderRound();
}

function grade(score) {
  if (score >= 1200) return '🌏 지리 박사';
  if (score >= 900) return '✈️ 세계 여행가';
  if (score >= 600) return '🧭 탐험가';
  if (score >= 300) return '📖 견습 지리학자';
  return '🌱 지리 새싹';
}

function finish() {
  const best = Number(localStorage.getItem('atlas.quiz.best') || 0);
  const isBest = state.score > best;
  if (isBest) localStorage.setItem('atlas.quiz.best', String(state.score));
  card.innerHTML = `
    <div class="quiz-head"><h3>결과</h3><button class="panel-close" data-q="quit">✕</button></div>
    <div class="quiz-result">
      <div class="quiz-final">${state.score}점</div>
      <div class="quiz-grade">${grade(state.score)}</div>
      ${isBest ? '<div class="quiz-best">🎉 최고 기록 갱신!</div>' : best ? `<div class="quiz-best">최고 기록 ${Math.max(best, state.score)}점</div>` : ''}
    </div>
    <div class="quiz-actions">
      <button class="btn btn-primary" data-q="retry">다시 도전</button>
      <button class="btn" data-q="quit">그만하기</button>
    </div>`;
  restoreOverlays();
  store.quizActive = false;
}

function restoreOverlays() {
  if (!state?.savedOverlays) return;
  if (state.savedOverlays.labels) setOverlay('labels', true, { manual: false });
  if (state.savedOverlays.cities) setOverlay('cities', true, { manual: false });
}

export function stop() {
  restoreOverlays();
  store.quizActive = false;
  state = null;
  card.hidden = true;
}

export function isQuizOpen() { return card && !card.hidden; }
