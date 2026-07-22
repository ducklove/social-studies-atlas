// ============================================================
// countries-meta.json 슬림화 — 앱이 실제로 쓰는 필드만 남겨 용량·파싱 부담 감소
//   원본: world-countries 전체(레코드당 24필드 · translations 23개 언어)
//   유지: cca2 cca3 area unMember capital latlng borders languages currencies
//         translations.kor (common·official)만
//   실행: node data/slim-meta.mjs   (npm run build:meta) — 멱등(반복 실행 안전)
// ============================================================
import fs from 'fs';

const PATH = new URL('./countries-meta.json', import.meta.url);
const arr = JSON.parse(fs.readFileSync(PATH, 'utf8'));

const slim = arr.map((m) => {
  const out = {
    cca2: m.cca2,
    cca3: m.cca3,
    area: m.area,
    unMember: m.unMember,
    capital: m.capital,
    latlng: m.latlng,
    borders: m.borders,
    languages: m.languages,
    currencies: m.currencies,
  };
  if (m.translations?.kor) out.translations = { kor: m.translations.kor };
  // 값이 없는 키는 제거해 더 줄임
  for (const k of Object.keys(out)) if (out[k] == null) delete out[k];
  return out;
});

const before = fs.statSync(PATH).size;
fs.writeFileSync(PATH, JSON.stringify(slim));
const after = fs.statSync(PATH).size;
console.log(`countries-meta.json: ${(before / 1024).toFixed(0)}KB → ${(after / 1024).toFixed(0)}KB (레코드 ${slim.length}개)`);
