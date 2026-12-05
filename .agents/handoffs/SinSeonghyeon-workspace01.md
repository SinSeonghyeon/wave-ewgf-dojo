# 횡신 성능 데이터 병합 인수인계

병합 대상 기능 브랜치는 `SinSeonghyeon/workspace01`이다. 횡신 구현 커밋은 `e7851d0`이며, 그 부모는 `SinSeonghyeon/workspace00`의 `ddacc5d`다. 로비·연습·가이드 옆에 데이터 카테고리를 추가하고, 첫 글로 철권 3.03.02에서 측정한 43명의 횡신 성능을 공개한다.

## 합류 순서와 배포

1. 통합 브랜치에 workspace00의 로비·가이드 리더와 페이지 집계를 먼저 반영한 뒤 횡신 변경을 합친다. 횡신 구현은 `ddacc5d`를 포함하므로 이후 workspace00 변경은 최신 workspace00 브랜치에서 확인한다. [workspace00 인수인계](SinSeonghyeon-workspace00.md)도 함께 확인한다.
2. 운영자는 workspace00의 D1 페이지 집계 스키마 적용 여부를 확인하고, 데이터 경로까지 포함한 통합 Worker를 Pages보다 먼저 배포한다. 이 브랜치의 Worker 변경은 `VIEW_PAGES`에 `data/`와 `data/sidestep/`를 추가하는 것이다. 추가 스키마·비밀값은 없다. 명령과 순서는 [Worker 배포 절차](../../worker/README.md#배포-순서-모든-워커-변경에-공통)를 따른다.
3. 공지 문구를 확정하고 아래 검증을 마친 뒤 통합 절차에 따라 임시 인수인계서를 정리한다. Pages 배포 후 세 언어의 직접 주소·앱 내 탐색·페이지 집계를 확인한다. 영상 링크는 업로드 후 실제 주소가 정해지면 추가한다.

## 이용자 공지 초안

신규 카테고리와 자료를 알리는 공지가 필요하다. 통합 담당자가 최종 문구를 사용자에게 확인한다.

| 언어 | 제목 | 요약 | 항목 |
|---|---|---|---|
| ko | 43명의 횡신 성능을 비교해 보세요 | 데이터 메뉴에서 시험용 공격으로 측정한 회피 거리를 확인할 수 있습니다. | 1. 티어표나 순위에서 캐릭터를 골라 두 명을 비교하세요.<br>2. 같은 높이에서 시계(SSL)와 반시계(SSR)의 회피 거리를 살펴보세요. |
| en | Compare sidesteps for 43 fighters | Open Data to explore evasion distances measured with a test attack. | 1. Pick two fighters from the tiers or rankings to compare them.<br>2. Compare SSL and SSR at the same attack height. |
| ja | 43人の横移動性能を比較できます | データメニューで、試験用の攻撃を使って測定した回避距離を確認できます。 | 1. ティア表や順位表から2人を選んで比較できます。<br>2. 同じ高さでSSLとSSRの回避距離を見比べてください。 |

## 충돌 시 보존할 동작

- `src/app.html`, 세 언어 사전, `src/js/35-site-nav.js`에서 데이터 아이콘·목록·상세 글을 가이드와 같은 리더에 연결한다. 언어 전환, 뒤로가기, 연습 복귀가 같은 문서에서 이뤄져야 BGM과 세션이 유지된다.
- `tools/build-site.js`, `tools/serve.js`, `src/pages/data/`에서 정적 HTML과 앱 리더가 같은 ES 모듈을 사용한다. 모듈이 준비되기 전에는 표를 읽을 수 있고, 준비된 뒤 탭을 배치한다. 공유 해시는 최종 배치에서 스크롤한다. 다른 브랜치가 가로 폭을 변경하면 `src/style.css`와 `src/pages/page.css`의 모바일 고정 메뉴 여백과 와이드 가이드 레이아웃을 함께 확인한다.
- `src/pages/{ko,en,ja}.js`의 경로, Worker 허용 목록, 배포 빌드와 언어 스모크의 경로를 맞춘다. CI에 등록한 `smoke-sidestep.js`를 보존한다.
- 순위·동순위는 공개 JSON의 `rank`와 `height_rank`를 사용한다. 낮은 두 높이는 18F, 위 세 높이는 12F 측정이다. 첫 피격 부위는 전체 집계이며, 높음과 가장 높음에서 각각 한 칸은 부위 미분류다. 원자료·티어표·직접 캡처 초상화·프레임 자료의 출처와 복사 날짜는 [12월 작업 기록](../docs/log/2026-12.md)에 있다.
- 결정 3·4·43의 횡신 자료, 공통 리더, 탐색 메뉴 규칙을 반영했다. `AGENTS.md`, `DECISIONS.md`, `CODE_MAP.md`, `PLAN.md`와 12월 기록을 합친다. 백대시 실측 공개는 PLAN의 후속 작업이다.

## 검증과 합류 후 확인

- 로컬 단위 테스트 367개 통과. 횡신 전용·언어 스모크 모두 통과했다. 횡신 전용 스모크는 한국어·영어·일본어의 43명 원자료, 검색·비교·집계, 360px 배치를 검사한다. 언어 스모크는 앱 내 상태 복원, 공유 해시, 모듈 지연·차단, 연습 세션과 BGM을 검사한다. 통합 후 `node --test "tests/*.test.cjs"`, `node tests/smoke-sidestep.js`, `node tests/smoke-locales.js` 순으로 다시 실행한다.
- 연습에서 데이터 아이콘 → 횡신 글 → 티어표로 들어간다. 캐릭터를 골라도 티어표에 머무는지, 언어를 바꿔도 같은 두 캐릭터와 조회 조건이 보이는지, 연습 복귀 후 BGM과 기록이 이어지는지 확인한다.
- 360×805에서 `/ko/?page=data%2Fsidestep%2F#by-height`를 열어 제목이 고정 메뉴 아래에 보이는지 확인한다. 모듈을 차단한 같은 앱의 `#conditions` 주소와 직접 주소 `/ko/data/sidestep/`에서도 정적 표와 조건을 읽을 수 있어야 한다.
- 전체 1위 리리 123 cm, 중간 높이 공동 1위 아머킹·펭·킹과 알리사 41위를 확인한다. 높음에서 카즈야의 SSL 22 cm·SSR 34 cm와 해당 시험선 표시를 대조한다.
