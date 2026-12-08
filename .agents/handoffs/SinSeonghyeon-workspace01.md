# 철권 8 전적 뷰어 병합 인수인계

이 문서의 앞부분은 이번에 추가한 전적 뷰어, 뒷부분([횡신 성능 데이터 병합 인수인계](#횡신-성능-데이터-병합-인수인계))은 이미 Workspace03에 합친 횡신 데이터다.

## 전적 뷰어: 기준과 목적

- 브랜치 `SinSeonghyeon/workspace01`, 기준 커밋은 이 문서를 담은 커밋("철권 8 전적 검색과 Wavu 공개 데이터 기반 도장 뷰어 추가")이고 부모는 Workspace03의 `fcdeae0`다.
- 목적: 모든 페이지 상단에서 철권 8 플레이어를 검색해 Wavu 공개 기록 기반의 전적·계급·철권력·시즌 분포 위치를 도장 안에서 보여 준다.

## 전적 뷰어: 합류 순서와 의존 브랜치

1. 통합 브랜치 `SinSeonghyeon/workspace03`에 합친다. 이 브랜치는 workspace03의 `fcdeae0`(로비·공통 리더·데이터 메뉴·계급 분포)에서 바로 이어지고, 다른 기능 브랜치를 기다릴 필요가 없다.
2. 2026-12-08에 workspace03 `cc6876a`(옷장 그리기·사운드 팩, 결정 44·45)와 시험 병합했다. 텍스트 충돌 0건, 결정 번호·i18n 키·JS 파일 번호 겹침 없음. 병합본의 검증 결과는 아래 "테스트 결과"에 있다.

workspace03 작업 폴더에서 실행한다(미커밋 변경이 없는지 먼저 확인).

```powershell
git fetch origin
git pull --ff-only
git merge --no-ff origin/SinSeonghyeon/workspace01
```

## 전적 뷰어: 병합 시 보존할 동작 (사용자 결정)

- 모든 페이지 상단 검색: 닉네임(보이는 글자 3~64자), 철권 ID, EWGF·Wavu 프로필 주소. 한 명이면 바로 열고, 동명이인은 목록에서 고른다. 고른 플레이어는 기록 상태(`viewerId`)에 남아 뒤로·앞으로·새로고침에도 그 사람을 다시 연다.
- 데이터는 Worker가 Wavu 공개 검색·프로필·리플레이를 읽어 전달한다(결정 4). EWGF는 비교 링크뿐이다. 별도 EWGF 검색 탭과 샘플 플레이어 버튼은 2026-12-06 사용자 결정으로 없앴고, 옛 `#playerLookup` 주소는 뷰어로 연결된다.
- 캐릭터 표의 기본 정렬은 많이 플레이한 순이다(고른 정렬은 기기에 저장하지 않고, 새 프로필은 다시 판수순으로 연다). 프로필을 열면 판수 상위 5명과 '레이팅(μ) − 2 × 편차'가 가장 큰 캐릭터 1명의 계급, 철권력 7일만 자동 확인한다. 이 1명은 관측 최고 계급과 분포 위치가 낮게 나오지 않도록 넣었고, 편차를 빼는 것은 몇 판만 해 레이팅이 불확실한 캐릭터를 고르지 않기 위해서다. '높은 계급순'을 고르거나 '전체 캐릭터'를 펼치면 남은 캐릭터를 프로필마다 한 번 큐에 넣는다(기기 저장분·확인한 캐릭터는 건너뜀). 자동 확인하지 않은 행에는 '계급 확인' 버튼이 남는다. 최고 계급·분포 문구는 '확인한 캐릭터 중'으로 표기한다(2026-12-06 사용자 결정, 리뷰 9번. 처음 열 때의 구간 요청은 최대 6 + 7회). 같은 700초 구간에 드는 캐릭터·날짜는 한 요청으로 묶는다. Worker나 Wavu가 한도를 알리면(429·503) 대기열을 실패시키지 않고 20·40·60초씩 쉬었다가 이어 간다. 세 번 쉬고도 한도에 걸리면 그때 '계급 다시 조회' 버튼을 보이고, 쉰 횟수를 0으로 되돌려 다음 조회도 같은 방식으로 쉬었다가 이어 간다.
- Wavu 부하 절감(2026-12-06 사용자 선택): 구간 요청은 한 번에 하나씩 보낸다(Wavu가 API 사용자에게 권하는 방식). 구간 1회는 원본 약 2.3MB, 실제 전송(gzip) 약 470KB다. 확인한 캐릭터별 계급·날짜별 철권력·확인한 구간 기준 시각은 최근 연 플레이어 30명까지 `localStorage`(`mishima-dojo.viewer-ranks.v1`)에 두어, 같은 플레이어를 다시 열면 그보다 새 경기만 조회한다. 저장은 대기열이 비거나 다른 플레이어·화면으로 바꾸거나 탭을 닫을 때(`pagehide`·숨김) 한다. 개인정보처리방침 세 언어에 반영했다. 계급·철권력은 Wavu 리플레이 API에만 있고, 프로필 페이지는 JSON(`?_format=json`)을 지원하지 않는다(2026-12-06 확인).
- 프로필 아래 현재 시즌 계급 분포는 데이터 메뉴의 계급 분포와 같은 막대·색·배지(`distribution.js`·`band.css`)를 쓴다. 표시선은 표본과 같은 시즌의 리플레이 계급만 쓰고, 문구도 "이번 시즌" 대신 표본의 시즌 번호를 쓴다(표본 갱신 전 새 시즌이 시작돼도 사실과 맞게). 계급 분포 페이지는 시즌별 최신 표본일의 6권역만 합친다(뷰어와 같은 기준).
- '계급 분포 자세히 →'로 같은 탭에서 분포 페이지를 열고, 뒤로 가기나 '플레이어 전적으로 돌아가기'로 불러온 프로필과 스크롤 위치를 유지한 채 돌아온다. 분포 페이지에서 언어를 바꾸면 돌아가는 주소도 그 언어 앱이 된다.
- 철권력은 UTC 날짜별 마지막 관측값의 선그래프(7·30·90일·전체). 종합 통계·90일 활동은 불러온 랭크전 기준, 승률은 점수 미확인 경기를 뺀다. 경기 상세는 API 원본 없이 스테이지를 게임 이름으로 보인다.
- 캐릭터 이름 대조는 번역과 분리된 `VIEWER_WAVU_FIGHTERS`(Wavu 영문명)를 쓴다. 계급 배지는 따로 자른 사본 없이 분포 막대가 이미 불러오는 `badges.webp` 스프라이트를 쓴다. 화면 계산(리플레이 반영·기기 저장·집계)은 `35-player-records.js`에 따로 두고 단위 테스트한다. 캐릭터 이름·초상·계급 이미지는 결정 3의 2026-12-06 승인, 출처는 [이미지 자료](../docs/PLAYER_VIEWER_ART.md).

## 전적 뷰어: 충돌 가능성이 큰 파일

지금 workspace03과는 자동으로 합쳐지지만, 그 뒤 다른 변경이 더 들어오면 아래를 본다.

| 파일 | 보존할 것 |
|---|---|
| `src/app.html` | 상단 `#globalPlayerSearch` 폼, `#playerLookup` 화면, `35-player-labels.js` → `35-player-records.js` → `35-player-viewer.js` include 순서(순서가 실행 순서다) |
| `src/i18n/ko.js`·`src/i18n/en.js`·`src/i18n/ja.js` | `viewer.*`·`lookup.*` 키. 세 언어에 같은 키가 있어야 한다 |
| `src/js/35-site-nav.js`·`src/js/30-language.js`·`src/js/29-backend.js` | 뷰어 화면 전환, `viewerId` 기록 상태, 분포 페이지 왕복과 언어 전환 뒤 복귀 |
| `src/style.css`·`src/pages/page.css` | 상단 검색과 `.viewer-*`. 모바일 고정 헤더 높이가 검색만큼 늘었으므로 고정 메뉴 여백을 함께 본다 |
| `src/pages/rank-atlas/` | 막대·배지를 `distribution.js`·`band.css`로 분리해 분포 페이지와 뷰어가 같이 쓴다. `app.js`나 `style.css`에 옛 코드를 되살리지 않는다 |
| `tools/assemble.js`·`tools/update-rank-regions.js` | 표본 읽기는 네트워크 코드가 없는 `tools/rank-samples.js` 한 곳에 있다 |
| `worker/index.js`·`worker/wrangler.toml` | `/players/*` 경로와 바인딩 `PLAYER_RANK_LIMIT`(1005)·`WAVU_REPLAY_LIMIT`(1006). 다른 브랜치가 같은 namespace 번호를 쓰면 안 된다 |
| `.agents/docs/log/2026-12.md` | 양쪽 줄을 모두 남긴다. 요약하면서 다른 작업의 기록을 지운 적이 있어 복구했다 |

## 전적 뷰어: 배포 전후 작업 (사람이 할 일)

D1 스키마·마이그레이션·비밀값·도메인 변경은 없다. 순서는 **Worker 배포 → 운영 실측 → 사이트 푸시**다.

- 새 경로 `/players/search`·`/players/profile`·`/players/window`와 바인딩 두 개를 추가한다. `PLAYER_RANK_LIMIT`(namespace 1005, IP당 분당 20회 — 한 사람이 위치별 공용 한도를 다 쓰지 않게 3분의 1)과 `WAVU_REPLAY_LIMIT`(namespace 1006, 모든 방문자가 함께 쓰는 고정 키, Cloudflare 위치당 분당 60회 = Wavu 예시의 초당 1회 수준)이다. 후자는 메모리에 없는 구간을 Wavu에서 받을 때만 쓰고, 넘으면 503 `busy`를 돌려준다. 그러면 앱이 잠시 쉬었다가 이어서 조회한다. D1 스키마·비밀값은 없다. 순서와 명령은 [Worker 배포 절차](../../worker/README.md#배포-순서-모든-워커-변경에-공통)를 따른다: **Worker 배포 → 운영 실측 → 사이트 푸시**.
- `/players/window`는 `id`·`before`(+선택 `feed=replays`)만 받고, 700초 리플레이 구간(약 2.3MB)에서 해당 철권 ID가 있는 행만 골라 파싱한다. 로컬 실측 11ms → 3ms(대부분 본문 읽기). 행을 분리하지 못하면 전체 파싱으로 돌아가 결과는 같다. 쓰지 않던 닉네임·최근·레이팅 피드 모드는 지웠다.
- Wavu로 가는 모든 요청에 `User-Agent: mishima-dojo-board (+https://mishimaryu.com/)`를 붙인다(사이트 주소만, 이메일 없음). Wavu가 429·503을 주면 `Retry-After`(없으면 60초, 최대 10분) 동안 세 경로가 Wavu를 부르지 않고 503 `busy`를 돌려준다. 403(차단 확인 페이지)은 502 `upstream`.
- 검색은 Wavu 결과 페이지가 512KB를 넘으면 읽은 부분의 완전한 행(최대 50명)만 쓴다.
- **운영 실측 필요**: 로컬 확인은 집 IP에서 한 것이다. Cloudflare IP에서 Wavu가 HTML을 막는지, 바쁜 구간의 CPU가 무료 한도(10ms) 안인지 배포 직후 확인한다.

```powershell
$h = @{ Origin = 'https://mishimaryu.com' }; $w = 'https://mishima-dojo-board.mishima-dojo.workers.dev'
$name = '<닉네임>'  # 실제 닉네임으로 바꿔 실행
$s = Invoke-RestMethod -Headers $h "$w/players/search?q=$([uri]::EscapeDataString($name))"; $s.players; $id = $s.players[0].id
$p = Invoke-RestMethod -Headers $h "$w/players/profile?id=$id"; $p.ratings.Count; $p.matches.Count
Invoke-RestMethod -Headers $h "$w/players/window?id=$id&before=$($p.matches[0].at)&feed=replays" | Select-Object before, source, @{n='rows';e={$_.replays.Count}}
```

그 뒤 Cloudflare 대시보드 Workers → mishima-dojo-board → Metrics에서 CPU 시간·오류율을 본다(`npx wrangler tail`로 실시간 확인 가능). 세 요청 중 하나라도 502면 Wavu가 Worker를 막는 것이므로 사이트 푸시를 멈추고 알린다.

## 전적 뷰어: 공지 초안

공지 필요: 예. 최종 문구와 다른 기능 공지와의 묶음은 통합 담당자가 사용자에게 확인한다. `NOTICES`에는 아직 넣지 않았다.

| 언어 | 제목 | 요약 | 항목 |
|---|---|---|---|
| ko | 철권 8 전적을 검색해 보세요 | 모든 페이지 상단에서 닉네임이나 철권 ID로 플레이어를 찾을 수 있습니다. | 1. 캐릭터별 판수·계급과 최근 랭크 경기, 철권력 추이를 확인하세요.<br>2. 시즌 계급 분포에서 어디쯤인지 볼 수 있습니다.<br>3. Wavu 공개 리플레이 기준이라 게임 내 현재 계급과 다를 수 있습니다. |
| en | Look up Tekken 8 player records | Search any player by name or Tekken ID from the top of every page. | 1. See games and ranks per character, recent ranked matches and Tekken Prowess over time.<br>2. Find where a player sits in the season rank distribution.<br>3. Data comes from public Wavu replays, so it can differ from the current in-game rank. |
| ja | 鉄拳8の戦績を検索できます | すべてのページの上部から、名前または鉄拳IDでプレイヤーを検索できます。 | 1. キャラクター別の対戦数と段位、最近のランクマッチ、鉄拳力の推移を確認できます。<br>2. シーズンの段位分布での位置も分かります。<br>3. Wavuの公開リプレイに基づくため、ゲーム内の現在の段位と異なることがあります。 |

## 전적 뷰어: 테스트 결과

- 이 브랜치: 단위 테스트 432개 통과(`tests/player-records.test.cjs` 10개 포함). 브라우저 스모크는 최종 상태에서 전적 뷰어·계급 분포 통과, 3차 리뷰 반영 전에 다국어·기본 앱 통과.
- workspace03 `cc6876a`와의 시험 병합본: 단위 테스트 439개 통과. 스모크 `smoke-player-viewer.js`·`smoke-rank-atlas.js`·`smoke-locales.js`·`smoke-chrome.js`·`smoke-sidestep.js`·`smoke-sound.js` 통과. 나머지 스모크는 병합본에서 실행하지 않았다.
- 이 브랜치만 따로 실행하면 `smoke-sound.js`가 "통발 impact ring appears"로 실패한다. 기준 커밋 `fcdeae0`부터 있던 문제(첫 화면이 로비라 연습 화면의 프레임 루프가 돌지 않음)이고, workspace03의 `cc6876a`가 고쳐 병합본에서는 통과한다.
- CI `.github/workflows/smoke.yml`에 전적 뷰어 스모크를 추가했다. 브라우저 스모크는 기본 음소거다(`tools/cdp.js`의 `--mute-audio`, 재생 상태 검사는 그대로). 소리를 들으려면 `$env:SMOKE_AUDIO=1`.
- 전적 뷰어 스모크가 새로 확인하는 것: 기본 정렬이 판수순이고 다른 프로필로 가면 다시 판수순, 캐릭터 12명(각자 다른 구간)인 프로필을 열면 구간 요청이 판수 상위 5명 + 편차를 감안한 최고 레이팅 1명뿐이고(레이팅만 높고 편차가 큰 캐릭터는 제외) 나머지 행은 '계급 확인' 버튼, '전체 캐릭터'나 '높은 계급순'을 고르면 남은 6명을 한 번만 요청, 계급 배지가 분포 스프라이트 칸(계급 번호)으로 2:1 크기를 유지하고 이름에 내부 코드가 없음, 샘플 버튼·EWGF 탭 없음, 동명이인 선택 후 새로고침 시 같은 플레이어 재조회(검색 반복 없음), 옛 `#playerLookup` → 뷰어, 분포 페이지에서 언어 전환 후 '돌아가기'가 그 언어 앱으로 프로필·스크롤 유지, 503에서 계급 대기열 일시 정지, 세 번 쉬고 포기한 뒤 '높은 계급순'을 고르면 다시 쉬었다가 남은 캐릭터를 조회, 새로고침 뒤 기기에 저장한 계급은 다시 요청하지 않음, 구간 요청은 한 번에 하나.
- 아직 확인하지 못한 것: Cloudflare에서 Wavu를 부르는 운영 경로(위 "운영 실측 필요").
- 보류(사용자 결정 대기): 같은 프로필 응답의 공유 캐시, 모바일 고정 헤더 높이(390px 폭에서 92px). [리뷰 문서](../docs/reviews/2026-12-06-player-viewer-review.md) 10·11번.

## 전적 뷰어: 바뀐 설계 결정과 문서

- 결정 3: 뷰어에서 철권 8 전체 캐릭터 이름, 공식 캐릭터 페이지의 얼굴·전신 초상, 계급 이미지 사용(2026-12-06 사용자 승인).
- 결정 4: 뷰어 데이터는 Worker가 Wavu 공개 프로필·리플레이를 읽어 전달하고, 브라우저는 Worker만 호출한다.
- 새 결정 번호는 없다. `AGENTS.md` 요약, `DECISIONS.md`, `CODE_MAP.md`, `worker/README.md`, 12월 로그를 고쳤고 [이미지 자료](../docs/PLAYER_VIEWER_ART.md)와 [리뷰 문서](../docs/reviews/2026-12-06-player-viewer-review.md)를 추가했다.

## 전적 뷰어: 합류 후 브라우저에서 확인할 것

1. 로비·연습·가이드·데이터 어디서든 상단 검색에 본인 닉네임을 넣는다. 프로필이 열리고 캐릭터 표가 판수순이며, 상위 5명과 편차를 감안한 레이팅이 가장 높은 1명의 계급이 저절로 채워져야 한다.
2. 6번째 이후 행에는 '계급 확인' 버튼이 있고, '전체 캐릭터'나 '높은 계급순'을 고르면 남은 계급이 하나씩 채워져야 한다.
3. 계급 분포 카드의 '계급 분포 자세히 →' → 언어 변경 → '플레이어 전적으로 돌아가기'. 바꾼 언어로 같은 프로필과 스크롤 위치가 보여야 한다.
4. 동명이인이 여럿인 닉네임으로 한 명을 고른 뒤 F5. 같은 플레이어가 다시 열려야 한다.
5. BGM을 켠 채 연습 → 검색 → 연습으로 돌아온다. BGM과 연습 세션이 이어져야 한다.
6. 휴대폰 폭(390px)에서 상단 검색이 연습 화면이나 글 제목을 가리지 않아야 한다.

# 횡신 성능 데이터 병합 인수인계

병합 대상 기능 브랜치는 `SinSeonghyeon/workspace01`이다. 인수인계 기준은 차트 개편과 회귀 검사를 포함한 `db2b31a`다. 최초 횡신 구현은 `e7851d0`이며, 그 부모는 `SinSeonghyeon/workspace00`의 `ddacc5d`다. 로비·연습·가이드 옆에 데이터 카테고리를 추가하고, 첫 글로 철권 3.03.02에서 측정한 43명의 횡신 성능을 공개한다.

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

## 차트 개편 병합 시 유의점

- 기존 도장의 배경색을 사용하고, 두 비교 슬롯은 금색과 청록색으로 구분한다. 넓은 화면은 전체 순위를 세로 막대로, 휴대폰은 이름과 점수를 읽을 수 있는 가로 막대로 표시한다. 기기에서 모션 줄이기를 켜면 차트 전환 결과를 즉시 표시한다.
- `browser/tables.mjs`가 거리 막대에 부여하는 방향·슬롯 키를 `browser/reader.mjs`에서도 사용한다. 비교 상대를 추가하거나 지울 때 같은 방향의 첫 캐릭터 막대가 현재 너비에서 이어져야 한다.
- `src/pages/page.css`의 차트 전환 버튼은 패널 안에서 줄바꿈한다. 좁은 영어 앱 리더에서도 세 버튼의 라벨과 터치 영역을 보존한다. 이번 차트 개편에 추가 배포 절차는 없다.

## 검증과 합류 후 확인

- 로컬 단위 테스트 367개 통과. 횡신 전용·언어 및 세션·기본 Chrome 스모크가 모두 통과했다. 횡신 전용 스모크는 한국어·영어·일본어의 43명 원자료, 검색·비교·집계, 360px 배치, 비교 상대 삭제·재선택 직후 첫 캐릭터의 두 막대 너비, 320px 앱 리더의 차트 버튼 위치를 검사한다. 언어 스모크는 앱 내 상태 복원, 공유 해시, 모듈 지연·차단, 연습 세션과 BGM을 검사한다. 통합 후 `node --test "tests/*.test.cjs"`, `node tests/smoke-sidestep.js`, `node tests/smoke-locales.js`, `node tests/smoke-chrome.js` 순으로 다시 실행한다.
- 연습에서 데이터 아이콘 → 횡신 글 → 티어표로 들어간다. 캐릭터를 골라도 티어표에 머무는지, 언어를 바꿔도 같은 두 캐릭터와 조회 조건이 보이는지, 연습 복귀 후 BGM과 기록이 이어지는지 확인한다.
- 360×805에서 `/ko/?page=data%2Fsidestep%2F#by-height`를 열어 제목이 고정 메뉴 아래에 보이는지 확인한다. 모듈을 차단한 같은 앱의 `#conditions` 주소와 직접 주소 `/ko/data/sidestep/`에서도 정적 표와 조건을 읽을 수 있어야 한다.
- 전체 1위 리리 123 cm, 중간 높이 공동 1위 아머킹·펭·킹과 알리사 41위를 확인한다. 높음에서 카즈야의 SSL 22 cm·SSR 34 cm와 해당 시험선 표시를 대조한다.
- 320px 영어 앱 리더에서 캐릭터 비교의 세 차트 버튼을 각각 누르고 패널 안에서 전환되는지 본다. 리리·알리사 비교에서 알리사를 삭제한 뒤 다시 골라 리리의 SSL·SSR 막대 길이가 유지되는지 확인한다.
