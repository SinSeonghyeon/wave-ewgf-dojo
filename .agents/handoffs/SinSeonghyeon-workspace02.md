# 레이나와 최속무신각

## 1. 브랜치·기준·목적

- 브랜치: `SinSeonghyeon/workspace02`
- 인수인계 기준 커밋: workspace00의 `ab7079b`(로비·계정) 위에 쌓은 커밋 하나
- 목적: 캐릭터 선택에 레이나를 추가하고 최속무신각(6N23 / 6N3의 ↘ + LK 같은 60Hz 칸)을 판정한다. 초풍·무족초·통발·나락은 카즈야와 같은 판정을 공유한다.

## 2. 합류 순서와 의존

- `SinSeonghyeon/workspace00`(로비·계정, `ab7079b`)을 먼저 합류한다. 이 브랜치는 그 위에서 시작했다.
- 다른 기능 브랜치와의 순서 제약은 없다. 다만 6번의 이름 변경(`legacy` → `mishima`)은 나중에 합류하는 쪽에서 맞춘다.

## 3. 사용자에게 보이는 변경 — 공지 필요: 예

- 캐릭터 선택에 레이나 타일(공식 초상). 모드: 자유·웨이브·더미 격파·백대시 연습, 도전 모드 웨이브 10초·웨이브 5회·더미 격파 30초·백대시 10초. 웨캔기어·기원초는 없다. 주소 `?c=reina`.
- 설정의 기술 온오프에 레이나 5종(초풍·무족초·통발·나락·최속무신각). 최속무신각은 초풍과 독립이다.
- 더미 격파: 무신각은 중단 더미를 깬다(최속 10점, 저스트를 놓친 일반 무신각 5점). 레이나일 때만 설명·힌트 문구가 바뀐다.
- ewgf20·combo10·rush30 순위표에 캐릭터 태그가 붙는다(카즈야·레이나가 함께 쓰는 보드가 됐다. 옛 행은 카즈야).
- 기존 캐릭터의 판정 변경 3가지(공지에 넣을 정도는 아니지만 통합 담당자가 알아야 한다):
  1. 카즈야 기원권 끔 + 굴린 623(2와 3이 같은 칸)에 같은 칸 RP → 꺼 둔 기원권이 나가던 버그 대신 순서 실패 + 초풍 "커맨드 없음"(결정 32와 일치).
  2. 화랑 굴린 623 → 보류 없이 즉시 순서 실패(결과는 같고 시점만 다르다).
  3. 더미 격파에서 이미 소비한 대각과 같은 칸의 두 번째 버튼은 판정하지 않는다(전 캐릭터. 한 대시로 두 번 득점하던 구멍).

## 4. 공지 초안

| 언어 | 제목 | 요약 | 항목 |
|---|---|---|---|
| ko | 레이나가 도장에 합류했습니다 | 초풍·통발·나락과 최속무신각을 연습할 수 있습니다. | 1. 레이나 선택 → 6N23 또는 6N3의 마지막 ↘와 LK를 같은 프레임에 입력하면 최속무신각<br>2. 더미 격파에서 최속무신각은 중단 더미를 깹니다(일반 무신각은 5점)<br>3. 설정에서 최속무신각을 초풍과 따로 켜고 끌 수 있습니다 |
| en | Reina joins the dojo | Practice Electric War God Kick alongside EWGF, f,f+2 and hell sweep. | 1. Select Reina and press LK on the d/f frame of f,N,d,d/f or f,N,d/f for Electric War God Kick<br>2. In Dummy Rush, Electric War God Kick breaks the mid dummy (a non-just War God Kick scores 5)<br>3. Electric War God Kick has its own switch in Settings |
| ja | レイナが道場に登場 | 最風・66+2・奈落に加え、最速武神脚を練習できます。 | 1. レイナを選び、6N23または6N3の最後の↘と同じフレームにLKで最速武神脚<br>2. ダミー撃破では最速武神脚で中段ダミーを倒せます(通常の武神脚は5点)<br>3. 設定で最速武神脚を最風とは別に切り替えられます |

`NOTICES`와 공지용 I18N 키는 이 브랜치에 넣지 않았다. 통합 담당자가 묶음 공지로 합칠지 사용자에게 확인한다.

## 5. 배포 전후에 사람이 할 일

1. **사이트 푸시 전에 워커 재배포**(`npx wrangler deploy`). `worker/index.js`의 `CHARS`에 `reina`가 추가됐다. 순서를 어기면 레이나 기록의 `detail.char`가 버려져 카즈야로 표시되고, 레이나 다시보기는 통째로 버려진다.
2. D1 스키마 변경·마이그레이션·비밀값·도메인 작업은 없다.
3. 전체 순서와 명령은 `worker/README.md` "배포 순서"와 "2026-12-05 레이나 추가" 절.

## 6. 충돌 후보와 반드시 보존할 동작

충돌 후보 파일·심볼:

- `src/js/02-chars.js` `CHARS`(레이나 줄, `mishima` 플래그, `alt`, `altMove`) · `worker/index.js` `CHARS`
- `src/js/11-crouch-dash.js` `mistEnabled`·`mistTick`·`mistFinish`·`mistButton`, `commandDir`의 상태 3 굴림 분기
- `src/js/13-button.js` `commandButton`(`activeDash`, `alt` 버튼 분기)·`resolvePending`
- `src/js/16-strikes.js` `warGodKick` · `src/js/31-stage.js` `fx.risingKick`(옛 `fx.sky`)·`HIT_TYPE`·`isElectricHit` · `src/js/32-rush.js` 점수
- `src/i18n/{ko,en,ja}.js`(레이나 키 묶음) · `tests/helpers/app.cjs`(`BANNED`·`CHAR_NAMES`)

보존할 동작:

- **이름 변경**: 캐릭터 플래그 `legacy`는 `mishima`로 바뀌었다. 다른 브랜치가 `charOf().legacy`를 쓰면 합류 때 `mishima`로 고친다(안 고치면 카즈야가 미시마 파서를 못 탄다). `fx.sky(electric, n)`도 `fx.risingKick(move, label, n)`으로 바뀌었다.
- RP(초풍)와 LK(무신각) 스위치는 독립이다. 같은 60Hz 칸이면 버튼이 방향 이벤트보다 먼저 와도 성공한다.
- 무신각은 초풍 성공률·연속·`session.tries`에 들어가지 않는다. 누적 통계(`store.life`)에도 저장하지 않는다(사용자 확인 — 넣으려면 워커 `progress.js` 허용 키도 고쳐야 한다).
- 레이나의 LK는 `CHARS.reina.alt = {move:'ewgk', btn:3}` 데이터로 읽는다. 버튼 번호를 코드에 다시 박지 않는다. 단 판정·연출(`warGodKick`, `HIT_TYPE`, `isElectricHit`, 더미 격파 점수)은 아직 무신각 이름으로 쓰여 있어, 두 번째 `alt` 기술이 오면 그 네 곳도 일반화해야 한다.
- 무신각은 `rushStrike`를 거쳐 명중 비트를 녹화한다(다시보기 순서 유지).
- ↘ 없이 끝난 LK는 "최속무신각 실패"가 아니라 "커맨드 없음"이다. 무족초를 끄고 무신각만 켜도 6N3의 ↘는 보류한다.
- 일본어 표기는 `レイナ`(가타카나)다. `麗奈`가 아니다.

## 7. 테스트

- 단위 테스트 `node --test "tests/*.test.cjs"`: 387개 전부 통과.
- 사이트 빌드 `node tools/build-site.js`: 통과.
- Chrome 스모크: `smoke-jfsr`(레이나 탭·무신각·언어 전환 포함)·`smoke-chrome` 최종 상태에서 통과. `smoke-replay`는 "커맨드 없음" 문구 변경 직전 상태에서, `smoke-mist`·`smoke-giwon`·`smoke-tju`·`smoke-wsc`는 `mishima` 이름 변경 직후 상태에서 통과(그 뒤 변경은 더미 격파 점수·문구·무신각 결과 카드뿐).
- 돌리지 않은 것: `smoke-account`·`smoke-backdash`·`smoke-bindings`·`smoke-design`·`smoke-locales`·`smoke-sound`.
- 알려진 미완료: rush30 도전에서 무신각 +10/+5가 실제로 찍히는 것은 다시보기 테스트(점수 일치)로만 간접 확인했다. 브라우저 수동 확인 대상(9번).
- `smoke-jfsr.js`에는 이 기능과 별개인 변경 두 가지가 있다: 외부 요청 차단(`https://*`), 주소 검사를 `c` 파라미터만 보도록 완화.

## 8. 바뀐 설계 결정과 문서

- **결정 3**(2026-12-05 사용자 결정): 캐릭터 선택 초상은 캐릭터별 예외·확인 없이 tekken.com 공식 이미지가 기본 규칙. 음원·로고 금지와 옷장·공유 카드·og.png 규칙은 그대로. 초상 파일 `src/assets/portrait-reina.webp`(공식 캐릭터 목록의 `reina-select.png`를 240×300으로 자름).
- **결정 13**(2026-12-06 사용자 결정): 무신각 = 중단. 최속 10점, 일반 5점(5점은 풍신권 규칙을 그대로 적용한 에이전트 안).
- **결정 32·34**: 레이나와 기술 목록 추가. 결정 34 본문에 LK 경계 세 가지(무족초 끔 6N3 보류, ↘ 없는 LK = "커맨드 없음", rush30 혼합 보드의 레이나 차이 수용 — 2026-12-06 사용자 확인).
- 갱신한 문서: `AGENTS.md` 요약(결정 3·13·32·34), `DECISIONS.md`, `CODE_MAP.md`(파일 지도·기능 색인·버튼 처리 순서의 LK 행), `log/2026-12.md`, `README.md`, `worker/README.md`.

## 9. 합류 후 브라우저에서 확인할 것

1. 캐릭터 선택에 레이나 타일과 초상이 보이고, 일본어에서 이름이 `レイナ`다.
2. 레이나 자유 연습: ↘와 J(LK) 같은 프레임 = "최속무신각", 한 프레임 늦게 = "무신각", J를 먼저 = "최속무신각 실패", 앞 톡 치고 바로 J = "커맨드 없음".
3. 결과가 떠 있는 동안 언어를 바꾸면 기술명이 따라 바뀐다.
4. 레이나 더미 격파 연습: 중단 더미에 6N23+LK → 격파, 상단·하단 더미에는 "헛침".
5. 레이나 도전 모드 더미 격파 30초: 중단에 최속무신각 +10, 일반 무신각 +5. 끝난 뒤 순위표 행에 레이나 태그, ▶ 다시보기가 같은 점수로 끝난다(워커 재배포 후).
6. 카즈야: 초풍·무족초·기원권·통발·나락·더미 격파가 전과 같다. 더미 격파 설명 문구도 예전 그대로다.
7. 화랑 초스카이·일반 스카이 연출(공용 킥 포즈)이 전과 같다.
