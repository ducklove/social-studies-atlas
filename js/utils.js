// ============================================================
// 공용 유틸 — 속성 접근, 숫자 포맷, 지리 계산, DOM 헬퍼
// ============================================================

// GeoJSON 속성 대소문자 구분 없이 읽기 (NAME_KO / name_ko 모두 대응)
export function getP(props, name) {
  if (!props) return undefined;
  if (name in props) return props[name];
  const lower = name.toLowerCase();
  if (lower in props) return props[lower];
  const upper = name.toUpperCase();
  if (upper in props) return props[upper];
  return undefined;
}

export function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && v !== null && v !== '' ? n : null;
}

// ---- 숫자 포맷 (한국어 단위) ----------------------------------
const nfInt = new Intl.NumberFormat('ko-KR');

export function fmtInt(n) { return n == null ? '—' : nfInt.format(Math.round(n)); }

// 인구: 5,178만 명 / 14.1억 명
export function fmtPop(n) {
  if (n == null) return '—';
  if (n >= 1e8) return `${(n / 1e8).toFixed(1).replace(/\.0$/, '')}억`;
  if (n >= 1e4) return `${nfInt.format(Math.round(n / 1e4))}만`;
  return nfInt.format(Math.round(n));
}

// GDP(백만 달러 단위 입력): 1.8조 달러 / 253억 달러
export function fmtUsdMd(md) {
  if (md == null) return '—';
  if (md >= 1e6) return `${(md / 1e6).toFixed(2).replace(/\.?0+$/, '')}조 달러`;
  if (md >= 100) return `${nfInt.format(Math.round(md / 100))}억 달러`;
  return `${nfInt.format(Math.round(md))}백만 달러`;
}

// 1인당 GDP(달러): 3.5만 달러 / 8,200달러
export function fmtUsd(n) {
  if (n == null) return '—';
  if (n >= 1e4) return `${(n / 1e4).toFixed(1).replace(/\.0$/, '')}만 달러`;
  return `${nfInt.format(Math.round(n))}달러`;
}

export function fmtArea(n) { return n == null ? '—' : `${nfInt.format(Math.round(n))} km²`; }
export function fmtDensity(n) { return n == null ? '—' : `${nfInt.format(Math.round(n))}명/km²`; }

export function fmtByKey(key, v) {
  if (v == null) return '—';
  switch (key) {
    case 'pop': return `${fmtPop(v)} 명`;
    case 'density': return fmtDensity(v);
    case 'usdMd': return fmtUsdMd(v);
    case 'usd': return fmtUsd(v);
    case 'area': return fmtArea(v);
    case 'temp': return `${v > 0 ? '+' : ''}${Math.round(v * 10) / 10}°C`;
    case 'mm': return `${nfInt.format(Math.round(v))} mm`;
    case 'pct': return `${Math.round(v * 10) / 10}%`;
    case 'co2': return `${Math.round(v * 10) / 10} t`;
    case 'kwh': return v >= 1000 ? `${(v / 1000).toFixed(1).replace(/\.0$/, '')}천 kWh` : `${fmtInt(v)} kWh`;
    default: return fmtInt(v);
  }
}

// 상대 시간 (지진 목록 등)
export function relTime(ts) {
  const diff = Date.now() - ts;
  const h = diff / 3.6e6;
  if (h < 1) return `${Math.max(1, Math.round(diff / 6e4))}분 전`;
  if (h < 24) return `${Math.round(h)}시간 전`;
  return `${Math.round(h / 24)}일 전`;
}

// ---- 지리 계산 ------------------------------------------------
const R = 6371; // km
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

export function haversineKm(a, b) { // a,b = [lng,lat]
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const s = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

// 대권(great circle) 경로 좌표 n+1개 — 비교 기능의 연결선용
export function greatCircleArc(a, b, n = 64) {
  const φ1 = rad(a[1]), λ1 = rad(a[0]), φ2 = rad(b[1]), λ2 = rad(b[0]);
  const d = 2 * Math.asin(Math.sqrt(
    Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2));
  if (d === 0) return [a, b];
  const pts = [];
  let prevLng = null;
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
    const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
    const z = A * Math.sin(φ1) + B * Math.sin(φ2);
    let lng = deg(Math.atan2(y, x));
    const lat = deg(Math.atan2(z, Math.sqrt(x * x + y * y)));
    // 날짜변경선을 넘어도 선이 끊기지 않도록 경도를 연속으로 보정
    if (prevLng != null) {
      while (lng - prevLng > 180) lng -= 360;
      while (lng - prevLng < -180) lng += 360;
    }
    prevLng = lng;
    pts.push([lng, lat]);
  }
  return pts;
}

// 면적(km²) → 적절한 확대 수준
export function zoomForArea(area) {
  if (!area || area <= 0) return 5;
  const z = 12.8 - Math.log2(Math.sqrt(area));
  return Math.min(13, Math.max(1.1, z));
}

// ---- DOM 헬퍼 -------------------------------------------------
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of [].concat(children)) {
    if (c == null) continue;
    node.append(c.nodeType ? c : document.createTextNode(c));
  }
  return node;
}

export function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// 사용자가 '동작 줄이기'를 켰는지 (자동 회전·별 반짝임 등 상시 애니메이션 억제용)
export function prefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// 지도 스타일에서 첫 심벌 레이어 id (채색 레이어를 라벨 아래에 끼워 넣을 때 사용)
export function firstSymbolId(map) {
  for (const l of map.getStyle().layers || []) {
    if (l.type === 'symbol') return l.id;
  }
  return undefined;
}

// ---- 토스트 ---------------------------------------------------
export function toast(msg, ms = 3200) {
  const root = document.getElementById('toasts');
  if (!root) return;
  const t = el('div', { class: 'toast', text: msg });
  root.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 350); }, ms);
}
