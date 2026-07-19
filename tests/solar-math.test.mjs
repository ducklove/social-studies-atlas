// 태양계 케플러 계산 검증 — 천문학적 불변량 + 알려진 기준값
//   실행: node tests/solar-math.test.mjs
import { __test } from '../js/solar.js';

const { helioPos, PLANETS, EARTH } = __test;
const AU = (v) => Math.hypot(...v);
let pass = 0, fail = 0;
const check = (name, cond, detail) => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} — ${detail}`); }
};

// 1) 지구 근일점(1월 초)·원일점(7월 초) 거리
const dJan = AU(helioPos(EARTH, Date.UTC(2026, 0, 3)));
const dJul = AU(helioPos(EARTH, Date.UTC(2026, 6, 6)));
console.log(`지구 태양거리: 1/3=${dJan.toFixed(4)} AU, 7/6=${dJul.toFixed(4)} AU`);
check('지구 근일점 ≈ 0.9833 AU', Math.abs(dJan - 0.9833) < 0.002, dJan);
check('지구 원일점 ≈ 1.0167 AU', Math.abs(dJul - 1.0167) < 0.002, dJul);

// 2) 모든 행성: 거리 범위 [a(1-e), a(1+e)] 준수 (1년 20개 샘플 × 행성 궤도의 여러 위상)
for (const p of PLANETS) {
  const { a, e } = p.el;
  let ok = true, worst = '';
  const periodDays = 365.256 * Math.pow(a, 1.5); // 케플러 제3법칙
  for (let k = 0; k < 24; k++) {
    const t = Date.UTC(2026, 6, 19) + (k / 24) * periodDays * 86400000;
    const r = AU(helioPos(p, t));
    if (r < a * (1 - e) - 0.003 || r > a * (1 + e) + 0.003) { ok = false; worst = `r=${r.toFixed(4)}`; break; }
  }
  check(`${p.name}: 거리 ∈ [${(a*(1-e)).toFixed(3)}, ${(a*(1+e)).toFixed(3)}] AU`, ok, worst);
}

// 3) 공전 주기: 1주기 후 같은 위치로 복귀 (케플러 제3법칙과 평균운동 일관성)
for (const p of PLANETS) {
  const periodDays = 360 / p.el.n;
  const t0 = Date.UTC(2026, 6, 19);
  const r0 = helioPos(p, t0);
  const r1 = helioPos(p, t0 + periodDays * 86400000);
  const dist = Math.hypot(r0[0]-r1[0], r0[1]-r1[1], r0[2]-r1[2]);
  const kepler3 = 365.256 * Math.pow(p.el.a, 1.5);
  check(`${p.name}: 주기 복귀(오차 ${(dist*AU_KM_/1e6).toFixed(2)}백만km) · n주기 ${periodDays.toFixed(0)}일 ≈ 케플러3법칙 ${kepler3.toFixed(0)}일`,
    dist < 0.01 && Math.abs(periodDays - kepler3) / kepler3 < 0.01,
    `dist=${dist.toFixed(5)} p=${periodDays.toFixed(1)} vs ${kepler3.toFixed(1)}`);
}
function AU_KM_() {} // placeholder 방지
const AU_KM = 1.496e8;

// 4) 수성 근일점 방향: 최소 거리 시점의 황경 ≈ ϖ(77.46°)
{
  const p = PLANETS[0];
  let minR = 1e9, minT = 0;
  for (let k = 0; k < 880; k++) {
    const t = Date.UTC(2026, 0, 1) + k * 0.1 * 86400000;
    const r = AU(helioPos(p, t));
    if (r < minR) { minR = r; minT = t; }
  }
  const v = helioPos(p, minT);
  const lon = ((Math.atan2(v[1], v[0]) * 180 / Math.PI) + 360) % 360;
  check(`수성 근일점 황경 ≈ 77.5° (계산 ${lon.toFixed(1)}°, r=${minR.toFixed(4)} AU)`,
    Math.abs(lon - 77.46) < 2 && Math.abs(minR - 0.3075) < 0.002, lon);
}

// 5) 궤도 경사: 수성 z 최대 ≈ a·sin(7°)
{
  const p = PLANETS[0];
  let maxZ = 0;
  for (let k = 0; k < 100; k++) {
    const v = helioPos(p, Date.UTC(2026, 0, 1) + k * 0.9 * 86400000);
    maxZ = Math.max(maxZ, Math.abs(v[2]));
  }
  const expect = p.el.a * Math.sin(p.el.i * Math.PI / 180);
  check(`수성 궤도 경사 z진폭 ≈ ${expect.toFixed(3)} AU (계산 ${maxZ.toFixed(3)})`, Math.abs(maxZ - expect) < 0.01, maxZ);
}

console.log(`\n결과: ${pass} 통과 / ${fail} 실패`);
process.exit(fail ? 1 : 0);
