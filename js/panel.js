// ============================================================
// 국가 정보 패널 — 국기, 기본 정보, 통계, 이웃 나라, 위키 요약
// ============================================================
import { URLS, CONTINENT_KO, INCOME_KO, WIKI_OVERRIDE, RELIGION } from './config.js';
import { store, on, emit } from './store.js';
import { fmtPop, fmtArea, fmtDensity, fmtUsdMd, fmtUsd, fmtByKey, escHtml } from './utils.js';
import { flyToCountry, selectCountry } from './globe.js';

const wikiCache = new Map();
let panel;

export function initPanel() {
  panel = document.getElementById('country-panel');
  on('country:selected', (iso3) => {
    if (store.quizActive) return; // 퀴즈 중에는 패널 봉인
    if (!iso3) { close(); return; }
    render(iso3);
  });
  panel.addEventListener('click', (e) => {
    const t = e.target.closest('[data-action]');
    if (!t) return;
    const { action, iso3 } = t.dataset;
    if (action === 'close') { selectCountry(null); }
    else if (action === 'fly') flyToCountry(iso3);
    else if (action === 'neighbor') { flyToCountry(iso3); }
    else if (action === 'compare') emit('compare:add', iso3);
  });
}

function close() { panel.hidden = true; }

function row(dt, dd) {
  return dd == null || dd === '' || dd === '—'
    ? '' : `<div class="fact"><dt>${dt}</dt><dd>${dd}</dd></div>`;
}

function render(iso3) {
  const r = store.byIso3.get(iso3);
  if (!r) return;
  const m = r.meta;
  const langs = m?.languages ? Object.values(m.languages).join(', ') : null;
  const currencies = m?.currencies
    ? Object.entries(m.currencies).map(([code, c]) => `${c.symbol ? c.symbol + ' ' : ''}${c.name} (${code})`).join(', ')
    : null;
  const neighbors = (m?.borders || [])
    .map((b) => store.byIso3.get(b))
    .filter(Boolean)
    .map((n) => `<button class="chip" data-action="neighbor" data-iso3="${n.iso3}">${escHtml(n.nameKo)}</button>`)
    .join('');
  const unChip = m ? `<span class="chip ${m.unMember ? 'chip-good' : ''}">${m.unMember ? '✔ 유엔 회원국' : '유엔 비회원'}</span>` : '';

  panel.innerHTML = `
    <button class="panel-close" data-action="close" title="닫기">✕</button>
    <div class="panel-head">
      ${r.iso2 ? `<img class="panel-flag" src="${URLS.flag(r.iso2, 320)}" alt="${escHtml(r.nameKo)} 국기" onerror="this.style.display='none'">` : ''}
      <h2>${escHtml(r.nameKo)}</h2>
      ${r.officialKo && r.officialKo !== r.nameKo ? `<div class="panel-sub">${escHtml(r.officialKo)}</div>` : ''}
      <div class="panel-sub-en">${escHtml(r.nameEn || '')}</div>
      <div class="chips">
        <span class="chip">${escHtml(CONTINENT_KO[r.continent] || r.continent)}</span>
        ${r.iso3 ? `<span class="chip">${r.iso3}</span>` : ''}
        ${unChip}
      </div>
      <div class="panel-actions">
        <button class="btn" data-action="fly" data-iso3="${r.iso3}">🔭 여기로 이동</button>
        <button class="btn" data-action="compare" data-iso3="${r.iso3}">⚖️ 비교에 담기</button>
      </div>
    </div>
    <dl class="facts">
      ${row('수도', escHtml(r.capital || ''))}
      ${row('인구', r.pop != null ? `${fmtPop(r.pop)} 명 <small>(추정)</small>` : null)}
      ${row('면적', r.area != null ? fmtArea(r.area) : null)}
      ${row('인구밀도', r.density != null ? fmtDensity(r.density) : null)}
      ${row('GDP', r.gdpMd != null ? fmtUsdMd(r.gdpMd) : null)}
      ${row('1인당 GDP', r.gdppc != null ? fmtUsd(r.gdppc) : null)}
      ${row('소득 그룹', INCOME_KO[r.income] || null)}
      ${row('언어', langs ? escHtml(langs) : null)}
      ${row('통화', currencies ? escHtml(currencies) : null)}
    </dl>
    <div class="panel-section">
      <h3>기후·환경·사회</h3>
      <dl class="facts">
        ${row('연평균 기온', r.temp != null ? `${fmtByKey('temp', r.temp)} <small>(1995–2014)</small>` : null)}
        ${row('연 강수량', r.precip != null ? `${fmtByKey('mm', r.precip)} <small>(1995–2014)</small>` : null)}
        ${row('산림 비율', r.forest != null ? `${fmtByKey('pct', r.forest)}${r.forestY ? ` <small>(${r.forestY})</small>` : ''}` : null)}
        ${row('1인당 CO₂', r.co2 != null ? `${fmtByKey('co2', r.co2)}${r.co2Y ? ` <small>(${r.co2Y})</small>` : ''}` : null)}
        ${row('1인당 전력', r.elec != null ? `${fmtByKey('kwh', r.elec)}${r.elecY ? ` <small>(${r.elecY})</small>` : ''}` : null)}
        ${row('최다 종교', r.religion ? escHtml(RELIGION.map[r.religion]?.label || '기타') : null)}
      </dl>
    </div>
    ${neighbors ? `<div class="panel-section"><h3>이웃 나라</h3><div class="chips">${neighbors}</div></div>`
      : '<div class="panel-section"><h3>이웃 나라</h3><div class="panel-note">육지로 맞닿은 나라가 없어요 (섬나라 등)</div></div>'}
    <div class="panel-section" id="wiki-box">
      <h3>위키백과 요약</h3>
      <div class="wiki-loading">불러오는 중…</div>
    </div>`;
  panel.hidden = false;
  panel.scrollTop = 0;
  loadWiki(r);
}

async function loadWiki(r) {
  const box = panel.querySelector('#wiki-box');
  if (!box) return;
  const titles = [WIKI_OVERRIDE[r.iso3], r.commonKo, r.nameKo, r.officialKo, r.nameEn].filter(Boolean);
  const cacheKey = r.iso3;
  try {
    let data = wikiCache.get(cacheKey);
    if (!data) {
      for (const title of titles) {
        try {
          const res = await fetch(URLS.wiki(title));
          if (!res.ok) continue;
          const j = await res.json();
          if (j.extract && j.type !== 'disambiguation') { data = j; break; }
        } catch { /* 다음 후보 */ }
      }
      if (data) wikiCache.set(cacheKey, data);
    }
    if (store.selectedIso3 !== r.iso3) return; // 그 사이 다른 나라 선택됨
    if (!data) { box.querySelector('.wiki-loading').textContent = '요약을 찾지 못했어요.'; return; }
    box.innerHTML = `<h3>위키백과 요약</h3>
      <p class="wiki-extract">${escHtml(data.extract)}</p>
      <a class="wiki-link" href="${data.content_urls?.desktop?.page || '#'}" target="_blank" rel="noopener">
        위키백과에서 더 보기 ↗</a>
      <div class="legend-src">ⓒ 위키백과 기여자 · CC BY-SA 4.0</div>`;
  } catch {
    const l = box.querySelector('.wiki-loading');
    if (l) l.textContent = '요약을 불러오지 못했어요. (인터넷 연결 확인)';
  }
}
