# 철권 8 전적 뷰어 리뷰 반영 작업 (workspace01, 기준 fcdeae0)

## 배경
- 작업 트리의 미커밋 변경(철권 8 전적 뷰어)을 리뷰한 결과다. 커밋·푸시·되돌리기(checkout/reset/stash) 금지(AGENTS.md).
- 현재 상태: 단위 테스트 422개 통과, `node tests/smoke-player-viewer.js` 통과.
- 실측:
  - Worker `/players/window`의 새 구간 처리: 실제 피드(4,416행, 2.5MB)로 데스크톱 중앙값 3.7ms(최대 5.2ms).
  - 조립된 한 페이지: +126KB(gzip +34KB).
- 이미 해결된 것이므로 다시 손대지 않는다:
  - 워커 부분 파싱, WAVU_REPLAY_LIMIT, 동시 요청 1개, 기기 저장 캐시
  - EWGF 탭·샘플 버튼 제거, 결정 4 기록
  - 죽은 조회 모드 제거, 캐릭터명 표 분리, 분포 null 처리

## A. 바로 수정 (작고 위험 낮음)

1. **IP당 한도가 공용 한도와 같음** (`worker/wrangler.toml:47`)
   - 문제: `PLAYER_RANK_LIMIT`(IP당 분당 60)이 `WAVU_REPLAY_LIMIT`(Cloudflare 위치별 공용 분당 60)과 같다. 한국 방문자는 대부분 같은 위치를 쓰므로, 한 사람이 1분 동안 모든 방문자의 계급 조회를 `busy`로 만들 수 있다.
   - 수정:
     - 한도를 20으로 낮추고 같은 파일 주석을 맞춘다.
     - "IP당 분당 60회"가 적힌 `worker/README.md`(2026-12-06 절)와 `.agents/handoffs/SinSeonghyeon-workspace01.md:36`도 고친다.
   - 확인: 클라이언트의 429 처리(`35-player-viewer.js:751`)는 20·40·60초씩 쉬고, 성공하면 쉰 횟수를 0으로 되돌린다(`limitPauses`). 캐릭터가 많은 프로필에서도 끝까지 채워지는지 스모크나 수동으로 확인한다.

2. **도움말 예시가 실존 플레이어 ID**
   - 위치: `src/app.html:51`, `src/i18n/{ko,en,ja}.js`의 `lookup.globalHelp`.
   - 수정: 가짜 ID(예: `AbCd-1234-EfGh`)로 바꾸고, `tests/player-labels.test.cjs:42-47`의 ID도 같이 바꾼다.
   - 확인: 그 ID가 문서를 포함해 어디에도 남지 않아야 한다.

3. **낡은 README 문장** (`worker/README.md:54`)
   - "EWGF 검색 탭에서는 외부 프로필을 연다"를 지운다. 탭은 이미 제거됐다.

4. **Wavu 요청에 User-Agent 없음** (`worker/wavu-html.js:20`의 `fetchWavu`)
   - 수정: `user-agent: mishima-dojo-board (+https://mishimaryu.com/)` 같은 헤더를 붙인다. 이메일은 넣지 않는다.
   - 확인: init 헤더를 검사하는 테스트(`tests/player-*.test.cjs`)가 있으면 맞춘다.

## B. 선택 수정 (중간 규모, 리팩터링)

5. **뷰어 829줄 단일 함수** (`src/js/35-player-viewer.js`의 `mountPlayerViewer`)
   - 수정:
     - DOM과 상관없는 계산을 새 파일로 뺀다: `applyWindow`(:523), 기기 저장·복원(:569-606), 전적·활동 집계.
     - 단위 테스트를 추가한다.
     - 새 JS 파일은 `src/app.html`에 include 줄을 넣고 `CODE_MAP.md` 파일 지도에 한 줄 추가한다(테스트가 검사한다).

6. **점수 보강 때 리포트 전체를 다시 그림** (`:702 repaintScores` → `renderReport`)
   - 문제: 열린 드롭다운이 닫히고 표 가로 스크롤이 처음으로 돌아간다. 드문 경우다.
   - 수정: 바뀐 경기 행과 통계 영역만 다시 그린다.

7. **계급 이미지가 두 벌**
   - 문제: `src/assets/viewer-art/rank/` 38장(480KB)은 `rank-atlas/badges.webp` 스프라이트를 잘라낸 사본이다.
   - 수정: 뷰어도 `distribution.js`의 `rankArtwork`(스프라이트)를 쓰면 38장을 지울 수 있다. 지우면 `PLAYER_VIEWER_ART.md`와 `CODE_MAP`도 맞춘다.

8. **자잘한 것**
   - `tools/assemble.js`가 네트워크 수집 도구 `update-rank-regions`를 불러온다. `readSamples`·`latestRankSample`을 네트워크 코드 없는 작은 모듈로 분리한다.
   - `src/pages/data/index.js`에 날짜 `'2026-12-06'`이 하드코딩돼 있다.
   - 계급 이름 옆에 내부 코드 "(#18)"이 사용자에게 보인다(`35-player-labels.js`의 `viewerRankLabel`). 빼는 게 낫다.

## C. 사용자 결정 필요 (먼저 물을 것)

9. **자동 조회 축소**
   - 문제: 프로필을 처음 열면 Wavu 리플레이를 (캐릭터 수 + 최대 7)회 자동 조회한다(`:639 scheduleRanks`, `:611 queuePowerDays`). 1회당 gzip 약 470KB다. 공용 한도 60/분이면 캐릭터 20명 플레이어를 3번 열면 다 찬다.
   - 제안: 자동 조회는 최근 캐릭터 2~3명과 철권력만 하고, 나머지는 기존 "계급 확인" 버튼으로 돌린다. UX가 바뀌므로 확인이 필요하다.

10. **같은 프로필 캐시 공유**
    - 문제: Worker는 인스턴스당 1구간만 90초 기억한다(`player-window.js:9`, `:107`). 같은 프로필을 여러 명이 열면 `before` 값이 같은데도 매번 Wavu를 부른다.
    - 제안: `(id, before)` 응답 캐시. Cloudflare Cache API는 workers.dev 주소에서는 동작하지 않는 것으로 알고 있다(확인 필요). 커스텀 도메인 연결은 BOARD_URL·ALLOWED_ORIGINS 변경이라 사용자 결정이다.

11. **모바일 고정 헤더**
    - 모바일(390px 폭)에서 고정 헤더가 92px를 항상 차지한다. 연습 화면이 가려지는 회귀는 없고(스테이지는 오히려 위로 올라옴) 디자인 선택의 문제다.

## 배포 전 확인 (사용자 작업, Pages 푸시보다 먼저)
- `cd worker; npx wrangler deploy`
- `curl -s -H "Origin: https://mishimaryu.com" "https://mishima-dojo-board.mishima-dojo.workers.dev/players/search?q=<닉네임>"`
  - 502가 아니라 결과가 와야 한다. 502라면 Cloudflare 서버 IP에서 Wavu HTML이 403으로 막혔을 가능성이 크다.
- Cloudflare 대시보드에서 `/players/window`의 CPU 시간을 확인한다(무료 한도 10ms).

## 작업 후 할 일
- 검증:
  - `node --test "tests/*.test.cjs"`
  - `node tests/smoke-player-viewer.js`, `node tests/smoke-rank-atlas.js`
  - 다른 세션과 CDP 포트가 겹치지 않게, 실행 중인 스모크가 있는지 먼저 본다.
- 문서:
  - `.agents/docs/log/2026-12.md`에 한 줄.
  - 핸드오프의 테스트 수와 한도 값을 맞춘다.
  - 구조가 바뀌면 `CODE_MAP.md`도 고친다.
- 마지막 보고에 AGENTS.md의 검증 안내(`git status --short`, 브라우저 확인 항목, 테스트 결과, 파일을 명시한 `git add` + commit/push 명령)를 넣는다.

## 반영 결과 (2026-12-06)

| 항목 | 결과 |
| --- | --- |
| 1 IP당 한도 | 반영. `PLAYER_RANK_LIMIT` 60→20, `wrangler.toml` 주석·`worker/README.md`·인수인계 수정. 429는 기존처럼 20·40·60초 쉬고 이어 감(누적 120초 > 한도 주기 60초). |
| 2 실존 ID | 반영. 도움말 예시 `AbCd-1234-EfGh`. 테스트의 철권 ID·user_id·닉네임 픽스처도 가상 값으로 바꿨다. 인수인계의 운영 실측 명령은 검색 결과에서 ID를 받는다. |
| 3 README 문장 | 반영. |
| 4 User-Agent | 반영. `fetchWavu`가 모든 Wavu 요청에 `mishima-dojo-board (+https://mishimaryu.com/)`를 붙인다. 세 Worker 테스트가 확인한다. |
| 5 단일 함수 | 반영. DOM 없는 계산을 `src/js/35-player-records.js`로 옮기고 `tests/player-records.test.cjs`(8개)를 추가했다. 뷰어 832→737줄. |
| 6 점수 보강 재그리기 | 반영(부분 재그리기 대신 상태 보존). 선택 상자에 포커스가 있으면 계급만 즉시 칠하고 점수는 포커스가 빠진 뒤 다시 그린다. 누르는 중이면 뗀 뒤 다시 그린다. 표 스크롤 위치는 보존한다. |
| 7 계급 이미지 두 벌 | 반영. 분포 막대가 프로필마다 이미 스프라이트를 불러오고 칸 크기도 같은 160 × 80이라, `viewer-art/rank/` 38장을 지우고 스프라이트 칸을 쓴다. 스모크가 칸 번호와 2:1 크기를 확인한다. |
| 8 자잘한 것 | 반영. `tools/rank-samples.js` 분리, 데이터 목록 날짜에 이름(`lookupCardAdded`)과 이유 주석, 계급 이름 옆 내부 코드 제거(알 수 없는 코드만 `#N`). |
| 9 자동 조회 축소 | 반영(2026-12-06 사용자 요청으로 '전체 자동 조회 유지' 결정을 바꿈). 기본 정렬을 판수순으로 바꾸고, 처음에는 판수 상위 5명과 레이팅이 가장 높은 1명만 자동 확인한다(`viewerRankTargets`). '높은 계급순'이나 '전체 캐릭터'를 고르면 남은 캐릭터를 프로필마다 한 번 큐에 넣는다. 최고 계급·분포 문구는 '확인한 캐릭터 중'으로 바꿨다. 처음 열 때 구간 요청은 최대 6 + 7회. |
| 10 같은 프로필 캐시 공유 | 보류. D1 공유 캐시는 사용자가 고르지 않았고, Cache API는 workers.dev에서 쓸 수 없다. 커스텀 도메인 연결은 사용자 결정이다. |
| 11 모바일 고정 헤더 | 보류. 디자인 선택이라 사용자 확인 대상이다. |

## 3차 리뷰 반영 결과 (2026-12-08)

| 항목 | 결과 |
| --- | --- |
| 1 작업 로그 27건 삭제 | 반영. HEAD의 `log/2026-12.md`를 그대로 되살리고 전적 뷰어 기록만 제목 아래에 더했다. HEAD 대비 삭제 0줄. |
| 2 최고 레이팅 1명 헛조회 | 반영. `viewerRankTargets`가 `rating - 2*deviation`이 가장 큰 캐릭터를 고른다. 둘 중 하나라도 숫자가 아니면 후보에서 뺀다. 실제 사례 2건(5판 1541 편차 254, 4판 1392 편차 197)을 단위 테스트에 넣었다. 위 9번의 '레이팅이 가장 높은 1명'은 이 기준으로 바뀌었다. |
| 3 한도 초과 포기 뒤 재시도 | 반영. 대기열을 포기할 때 `limitPauses`를 0으로 되돌린다. 스모크가 포기 → '높은 계급순' → 503 한 번 → 쉬었다가 남은 캐릭터 조회를 확인한다(수정 전 코드에서는 실패). |
| 4 문서의 실제 닉네임 | 반영. 사용자 본인 닉네임이지만 공개 문서에는 남기지 않기로 했다(2026-12-08 사용자 결정). 운영 실측 명령은 실행할 때 닉네임을 넣는다. |
