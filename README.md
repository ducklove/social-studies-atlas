# 🌏 살아있는 사회과부도 (Interactive Atlas)

확대·축소가 자유로운 **상세 3D 지구본** 위에서 주제도, 국가 백과, 통계, 퀴즈, 세계 명소 투어를 즐기는 인터랙티브 사회과부도 웹사이트입니다. 빌드 도구 없이 순수 HTML/CSS/JS(ES 모듈)로 구성되어 있습니다.

## 실행 방법

정적 서버로 프로젝트 루트를 서빙하면 됩니다. (ES 모듈·fetch 사용으로 `file://` 직접 열기는 불가)

```bash
# Node
npx http-server . -p 8137
# 또는 Python
python -m http.server 8137
```

브라우저에서 <http://localhost:8137> 접속.

## 주요 기능

- **지구본 인터페이스** — MapLibre GL v5 globe projection. 벡터 타일(OpenFreeMap)로 우주에서 거리 수준까지 끊김 없이 확대. 대기(atmosphere) 효과, 별 배경, 자동 회전, 3D 지형(⛰ 버튼, AWS 지형 타일 + Ctrl+드래그 시점 회전)
- **배경지도 6종** — 표준(상세)·밝은 미니멀·브라이트(OpenFreeMap 벡터, 지명 한글 우선 표시), 위성 영상(Esri), 지형·기복, 백지도(내장·오프라인 폴백)
- **주제도 6종** — 인구, 인구밀도, GDP, 1인당 GDP, 대륙 구분, 소득 그룹 (분위수 계급 + 범례 자동 생성)
- **오버레이 9종** — 음영 기복, 국경선, 나라 이름(한글), 수도·주요 도시, 경위선망, 회귀선·극권, 낮과 밤(실시간 태양 위치, 1분 갱신), 지진 활동(USGS 최근 30일 실시간), 지각판 경계
- **국가 백과 패널** — 클릭 한 번으로 국기·수도·인구·면적·언어·통화·이웃 나라·위키백과 한국어 요약
- **검색** — 한글/영문 국가명·수도로 즉시 이동 (`/` 단축키)
- **📊 통계** — 5개 지표 상위/하위 20개국 순위 막대 차트, 클릭 시 지도 이동
- **⚖️ 비교** — 두 나라 지표 나란히 비교 + 수도 간 대권 거리·연결선
- **🧭 지리 퀴즈** — 나라 이름/국기 보고 지구본에서 찾기, 연속 정답 보너스, 최고 기록 저장
- **✈️ 세계 투어** — 위성·3D 지형으로 14개 명소 자동 비행 (서울, 독도, 에베레스트, 그랜드캐니언 …)

### 🇰🇷 국내 상세 뷰 · 🪐 태양계 · 지역 세분화

- **국내 뷰** — 상단 `국내` 버튼. 대한민국 시·도 17개 단위의 인구·인구밀도·GRDP·1인당 GRDP 주제도와 시·도별 상세 카드(청사 소재지 포함). 경계: 통계청(2018) · 인구: 행안부 주민등록(2024.12 근사) · GRDP: 통계청(2022 잠정)
- **태양계 뷰** — 지구본을 최소 배율까지 축소한 뒤 휠을 더 밀거나 상단 `태양계` 버튼. 8개 행성이 J2000 평균 궤도 요소로 계산된 **오늘 날짜의 실제 위치**에서 공전하는 시뮬레이션(시간 배속 0~1년/초, 행성 클릭 시 정보 카드). 지구를 클릭하면 지구본으로 복귀
- **지역 세분화** — 오버레이 `행정구역 경계(주·도)`(세계 4,589개 주·도, 한국어 이름)와 `도시 인구(점묘)`(6,099개 도시, 원 넓이=인구 비례). 쾨펜 기후·발전소·지진·교통망도 국가 경계와 무관한 세분화 데이터

### 실제 사회과부도 주제도 (기준 연도 명기)

주제도는 왼쪽 독의 **인구·경제 / 기후·식생 / 환경·자원 / 문화** 그룹으로 정리되며, 각 범례에 자료 출처와 **기준 연도**가 표시됩니다.

| 분류 | 주제도 | 자료 · 기준 연도 |
|---|---|---|
| 기후·식생 | 기후 구분(쾨펜), 식생대 | 쾨펜-가이거 1976–2000 (Rubel & Kottek) |
| 기후·식생 | 연평균 기온, 연 강수량 | 세계은행 CCKP · CMIP6 평년값 1995–2014 |
| 환경·자원 | 산림 면적 비율 | 세계은행 2021–2023 |
| 환경·자원 | 1인당 CO₂ 배출량 | Global Carbon Project / OWID |
| 환경·자원 | 1인당 전력 소비 | OWID · Energy Institute |
| 문화 | 최다 종교 | samayo/country-json (위키백과·Pew 기반) |

교통·전력은 **오버레이(교통·인프라 그룹)** 로 제공합니다.

- **고속도로·주요 도로**, **철도** — Natural Earth 1:10m (2022)
- **항공 교통량** — 세계 주요 공항 여객 규모 (ACI World 2023, 원 크기 = 연 여객)
- **발전소(연료별)** — WRI Global Power Plant Database v1.3.0 (2021), 200MW 이상, 연료별 색·설비용량별 크기

국가 정보 패널에도 해당 국가의 연평균 기온·강수량·산림·CO₂·전력·최다 종교가 기준 연도와 함께 표시됩니다.

### 데이터 갱신 (전처리)

교통·기후·전력·환경·종교 데이터는 원본을 내려받아 `data/build.mjs`로 경량 스냅숏을 만듭니다. 원본(`data/raw/`, 100MB+)은 git에 포함하지 않습니다.

```bash
# data/raw/에 원본(Natural Earth roads/rail, GPPD, OWID, Köppen, samayo religion) 배치 후
node --max-old-space-size=3072 data/build.mjs
# → data/{transport-roads,transport-rail,koppen,powerplants}.geojson,
#    data/{climate,metrics,religion,sources}.json 생성 (CCKP·세계은행 지표는 빌드 중 API 호출)
```

## 프로젝트 구조

```
index.html          # 단일 페이지 (모든 UI 골격)
css/styles.css      # 다크 스페이스 테마
js/
  config.js         # 데이터 소스·팔레트·배경지도·주제도·투어 정의
  store.js          # 공유 상태 + 이벤트 버스
  data.js           # Natural Earth + world-countries 로드·병합
  globe.js          # 지도 초기화, 배경 전환, 대기, 상호작용, 3D 지형
  overlays.js       # 오버레이 9종 (밤낮 계산 포함)
  themes.js         # 주제도 채색·범례
  panel.js / search.js / stats.js / compare.js / quiz.js / tour.js
data/               # 로컬 스냅숏 (오프라인에서도 핵심 기능 동작)
```

## 데이터·지도 출처

| 자료 | 출처 | 라이선스 |
|---|---|---|
| 기본 지도 타일 | [OpenFreeMap](https://openfreemap.org) / OpenMapTiles / OpenStreetMap 기여자 | ODbL |
| 위성 영상·지형도 | Esri, Maxar, Earthstar Geographics 외 | 출처 표기 |
| 국가 경계·인구·GDP | [Natural Earth](https://www.naturalearthdata.com) 50m (한국어 지명 포함) | 퍼블릭 도메인 |
| 국가 정보(수도·언어·통화 등) | [world-countries](https://github.com/mledoze/countries) | ODbL |
| 국기 이미지 | [Flagpedia (flagcdn)](https://flagcdn.com) | 무료 사용 |
| 지형 고도 | Mapzen / AWS Open Data Terrain Tiles | 공개 데이터 |
| 지진 | USGS Earthquake Hazards Program | 퍼블릭 도메인 |
| 지각판 경계 | Peter Bird (2003) PB2002 | 공개 |
| 백과 요약 | 한국어 위키백과 | CC BY-SA 4.0 |

> 국경·지명 표기는 데이터 제공처 기준이며, 인구·GDP 등은 교육용 추정치입니다.
> REST Countries API는 v5부터 API 키가 필요해져 사용하지 않고, 공개 데이터셋 스냅숏(`data/`)으로 대체했습니다.

## 로드맵 아이디어

- 쾨펜 기후 구분, 시간대, 해류 오버레이
- 역사 지도(시대별 국경) 모드
- 학급용 퀴즈 공유(문제 세트 URL)
- PWA 오프라인 캐싱
