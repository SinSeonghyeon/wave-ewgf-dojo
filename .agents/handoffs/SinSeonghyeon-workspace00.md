# 로비·가이드 탐색, 계정 진행 저장, 직접 그리기·사운드 팩 병합 인수인계

- 브랜치 `SinSeonghyeon/workspace00`. 분기점은 `c12aadb`, 로비 구현은 `ddacc5d`, 계정 구현은 `377c1c7`, 직접 그리기·사운드 팩(결정 44·45)은 이 문서를 고친 커밋이며 그 커밋이 인수인계 기준이다.
- 로비에서 연습·글·한마디를 오가며 세션과 BGM을 이어가고, 원하는 이용자는 닉네임에 비밀번호를 연결해 다른 기기에서 출석·옷장·업적·누적 연습을 이어간다. 옷장 창에서는 캐릭터를 부위별로 직접 그리고 효과음을 자기 음원으로 바꿔 파일로 공유한다.
- 의존하는 별도 기능 브랜치는 없다. `c12aadb`의 웨이브 5회와 다시보기를 포함한 통합 브랜치에 합류한다. 다른 브랜치가 앱 셸이나 모드 탭을 변경하면 이 브랜치의 화면 구조를 먼저 반영하고 해당 UI를 합치는 편이 쉽다.

## 사용자 변경과 공지 초안

첫 화면과 한마디 위치가 바뀌므로 공지가 필요하다. 통합 담당자가 최종 문구를 승인받고 세 언어의 같은 키로 공지에 반영한다.

| 언어 | 제목 | 요약 | 항목 |
|---|---|---|---|
| ko | 도장에 로비가 생겼습니다 | 로비에서 한마디와 최근 7일 인기 페이지를 확인하세요. | 1. 도장 입장을 누르면 자유 연습이 열립니다.<br>2. 사이드바에서 가이드와 연습을 오가도 BGM과 연습 기록이 이어집니다.<br>3. 닉네임은 나중에 등록해도 됩니다. |
| en | The dojo has a new lobby | Find community posts and the most popular pages from the past seven days in the lobby. | 1. Enter the dojo to start free practice.<br>2. Use the sidebar to read a guide and return to practice with your music and session intact.<br>3. You can choose a nickname later. |
| ja | 道場にロビーができました | ロビーでみんなの投稿と直近7日間の人気ページを確認できます。 | 1. 道場に入ると自由練習が始まります。<br>2. サイドバーからガイドを読んで練習に戻っても、BGMと練習記録は引き継がれます。<br>3. ニックネームは後から登録できます。 |

계정 기능도 사용자 공지가 필요하다. 같은 릴리스의 로비 공지와 합칠 때는 아래 계정 안내를 포함한다.

| 언어 | 제목 | 요약 | 항목 |
|---|---|---|---|
| ko | 다른 기기에서도 도장 기록을 이어가세요 | 닉네임에 비밀번호를 연결하면 출석·옷장·업적과 누적 연습 기록을 복원할 수 있습니다. | 1. 기존 닉네임은 사용하던 브라우저에서 비밀번호를 설정하세요.<br>2. 출석·보상은 즉시, 누적 횟수는 연습 중 5분마다 모아 저장합니다.<br>3. 로그인 없이도 계속 연습할 수 있습니다. |
| en | Pick up your practice on another device | Link a password to your nickname to restore attendance, wardrobe items, achievements and lifetime practice totals. | 1. Set a password in the browser where you registered your nickname.<br>2. Attendance and rewards sync immediately. Practice totals sync every five minutes while you train.<br>3. You can still practice as a guest. |
| ja | 別の端末でも練習の続きを | ニックネームにパスワードを設定すると、出席日数・衣装・実績・累計練習回数を引き継げます。 | 1. 既存のニックネームには、登録時のブラウザーでパスワードを設定してください。<br>2. 出席と報酬はすぐに、累計回数は練習中に5分ごとに保存します。<br>3. ゲストでも引き続き練習できます。 |

## 직접 그리기·사운드 팩 (결정 44·45, 2026-12-06)

옷장 창(`#fitDlg`)에 탭 둘이 늘었다. 로비·계정 커밋 위에 얹었으므로 합류 순서는 로비 → 계정 → 이 기능이다. 워커·D1·마이그레이션·비밀값 작업은 없다(브라우저 IndexedDB `mishima-dojo-custom`만 쓰고 서버·계정으로 보내지 않는다). 사용자 공지가 필요하다. 초안은 아래 표이며 `NOTICES`에는 아직 넣지 않았다(문구 승인 대기).

| 언어 | 제목 | 요약 | 항목 |
|---|---|---|---|
| ko | 캐릭터를 직접 그리고, 소리를 바꿔 보세요 | 옷장에 「직접 그리기」와 「사운드 팩」이 생겼습니다. 만든 것은 파일로 내보내 서로 나눌 수 있습니다. | 1. 옷장 → 직접 그리기: 머리·몸통·팔·손·다리·발을 그리거나 이미지를 불러옵니다. 「지금 복장에서 시작」으로 밑그림을 깔 수 있습니다.<br>2. 옷장 → 사운드 팩: 캐릭터마다 초풍·명중 같은 소리에 내 음원 파일을 지정합니다(파일당 1MB·10초).<br>3. 시트(PNG)와 팩 파일을 내보내 친구에게 보내면, 받은 사람이 같은 탭에서 가져와 그대로 씁니다.<br>4. 그림과 소리는 이 브라우저에만 저장되며 판정·기록·순위와 무관합니다. |
| en | Draw your own character and change the sounds | The wardrobe has two new tabs, Draw and Sounds. Export what you make as a file and share it. | 1. Wardrobe → Draw: paint the head, body, arm, hand, leg and foot, or load an image. "Start from current outfit" gives you a base to edit.<br>2. Wardrobe → Sounds: per character, assign your own audio file to sounds such as EWGF or the hit (1 MB and 10 seconds each).<br>3. Export the sheet (PNG) or the pack file and send it to a friend, who imports it in the same tab.<br>4. Drawings and sounds stay in this browser and never affect judging, records or rankings. |
| ja | キャラクターを自分で描いて、音も変えられます | クローゼットに「お絵かき」と「サウンド」が追加されました。作ったものはファイルで書き出して共有できます。 | 1. クローゼット → お絵かき: 頭・胴体・腕・手・脚・足を描くか、画像を読み込みます。「今の服装から始める」で下絵を敷けます。<br>2. クローゼット → サウンド: キャラクターごとに、最風やヒットなどの音へ自分の音声ファイルを設定します(1ファイル1MB・10秒まで)。<br>3. シート(PNG)やパックファイルを書き出して送ると、受け取った人が同じタブで読み込んでそのまま使えます。<br>4. 絵と音はこのブラウザにだけ保存され、判定・記録・ランキングには影響しません。 |

- 충돌 시 보존: `33-fighter.js` `drawFighter`의 `CU`·`limb`·`sheet` 분기(그린 부위가 없으면 기존 그림과 픽셀 단위로 같다 — 319개 조합 대조), `01-wardrobe-items.js` `liveLook`, `05-sound.js` `playSfx`·`sfxPool`의 `이름|blob 주소` 키와 `sfxDrop`, `20-trials.js` `setChar`의 `customWarm()`, `28-rewards.js` `fitView`의 탭 넷·`openFit` 끝의 `renderStudio()`·닫기 처리의 `studioClose()`, `app.html` `#fitDlg`의 `#fitDraw`·`#fitSound`·`#fitNew`, `28-studio.js` include 줄, `smoke.yml`의 `smoke-studio`.
- 새 캐릭터를 더하는 브랜치와 합칠 때: 그리기는 캐릭터 id만 있으면 따로 저장된다. 사운드 팩은 `28-studio.js`의 `SP_SLOTS`에 그 캐릭터가 내는 소리 목록을 한 줄 더해야 탭에 행이 나온다(`CODE_MAP.md` "스튜디오" 절). 옷장 문자열에는 캐릭터 이름을 쓰지 않는다(결정 3·15) — 스튜디오의 캐릭터 표시는 `char.<id>.name` 키를 읽는다.
- 다른 브랜치가 결정 44·45 번호를 썼으면 합류 순서대로 다시 매기고 코드 주석의 `결정 44(custom-look)`·`결정 45(sound-pack)`와 `AGENTS.md` 요약을 함께 고친다(`tests/docs.test.cjs`가 대조).
- 입구는 연습 화면의 옷장 버튼뿐이다. `#fitDlg`는 `#practiceView` 안에 있어 로비에서 열면 보이지 않는 모달이 화면을 막는다(사이드바 버튼을 넣었다가 뺀 이유). 옷장 버튼의 NEW와 탭의 점은 탭을 한 번 열면 사라진다(IndexedDB `seen:draw`·`seen:sound`).
- 배포 전 사용자 확인: `CU_PARTS`(시트 칸 크기·배치)는 배포 뒤 바꾸면 공유된 시트가 깨지므로 **배포 전에** 확정한다. 그린 캐릭터가 공유 카드·다시보기 창에도 보이는 것, 다른 캐릭터용 팩을 같은 이름의 소리끼리 쓰는 것은 에이전트 기본안이다(`PLAN.md`).
- 검증(2026-12-06): 단위 384/384(`tests/studio.test.cjs` 7개 포함). 스모크 `studio`(그리기·시트 왕복·팩 왕복·경합 순서·새로고침 복원)·`chrome`·`locales`·`account` 통과. `design`은 다섯 번 중 한 번 실패했다(다른 스모크 직후 실행, 출력을 남기지 않아 원인 미확인. 이어서 돌린 네 번은 통과). `smoke-sound`는 "통발 impact ring appears"에서 실패하는데 이 기능을 뺀 `ab7079b`에서도 똑같이 실패한다(이 브랜치가 만든 실패가 아님, 미해결). `giwon`·`mist`·`wsc`·`backdash`·`jfsr`·`tju`·`replay` 스모크는 이 기능 뒤로 돌리지 않았다. iOS Safari 실기기는 확인하지 못했다.
- 합류 후 확인: 연습 화면 옷장 → 직접 그리기에서 머리를 그리면 무대 캐릭터가 바뀌고 새로고침 뒤에도 남는지, 시트 내보내기 → 다른 캐릭터에서 가져오기, 사운드 팩에 파일 지정 → 기술을 쓰면 그 소리가 나는지, 팩 내보내기 → 가져오기, 휴대폰 폭에서 그리기 화면. 전체 목록은 `PLAN.md` "직접 그리기·사운드 팩 배포 뒤 확인".

## 배포와 운영

운영자가 D1 사용량을 기록한 뒤 로비 집계 테이블과 최종 계정 마이그레이션(`migrate-2026-12-05-accounts.sql`)을 적용한다. 두 스키마를 확인하고 통합 Worker를 한 번 배포한 뒤 사이트를 배포한다. 기존 계정 SQL 초안을 적용한 DB에도 최종 마이그레이션을 재실행한다. 명령은 [Worker 배포 순서와 12월 5일 계정 절](../../worker/README.md#배포-순서-모든-워커-변경에-공통)에 있다. 기존 바인딩과 허용 출처를 유지하며 새 비밀값을 등록할 작업은 없다. 운영 적용과 비용 측정은 대기 중이다.

## 충돌 시 보존할 동작

- `src/app.html`과 `36-boot.js`에서 계정 초기화, 로비 진입, 다시보기 분기를 함께 보존한다. `03-store.js`, `23-settings-ui.js`, `28-rewards.js`, `29-account.js`, `29-backend.js`는 기존 닉네임 소유권과 게스트 저장을 공유한다. 다시보기 창은 저장·전송하지 않는다.
- `11-crouch-dash.js`, `16-strikes.js`, `20-trials.js`의 누적 횟수·연속 최고치·도전 기록 연결을 보존한다. 프로필 조회 503과 실제 단절은 다르게 처리한다. 명시적 계정 초기화가 다른 탭에도 적용되고, 새 세대로 옮긴 출석 선물 요청은 서버 확인 후 요청한 탭에 한 번만 알린다.
- `worker/wrangler.toml` 진입점은 `entry.js`다. `index.js`의 기존 순위·게시판·페이지 집계와 계정 경로, `schema.sql`·마이그레이션·테스트 D1의 테이블과 트리거를 함께 유지한다. 결정 15의 계정 저장 개정과 결정 43의 로비 동작을 모두 반영한다. 계정 규칙은 [ACCOUNT_SYNC.md](../docs/ACCOUNT_SYNC.md), 진행 이력은 12월 로그에 있다.

- `src/app.html`, `src/style.css`, `src/js/35-site-nav.js`, `36-boot.js`, `35-dojo3d.js`에서는 로비·연습·글 화면과 공용 대화상자의 위치, include 순서를 보존한다. 연습 이탈은 진행 중 도전을 취소하고 입력과 무대 루프를 정리한다. 복귀는 WebGL을 재사용하며 다시보기 iframe과 로컬 파일 진입도 무대를 시작한다.
- 입력·도전·공유·후원·보상·백엔드 파일에서는 숨은 연습 화면의 판정·연습 시간 적립을 막고, 떠난 뒤 완료된 공유 카드가 뜨지 않게 한다. 한마디 첫 조회는 로비, 순위 첫 조회는 연습에서 이뤄진다. 닉네임을 미뤄도 로비를 읽고 연습할 수 있다.
- 세 언어 사전·정적 글, `tools/build-site.js`, `src/pages/pageviews*.js`, Worker 페이지 허용 목록은 함께 대조한다. 사이드바의 글 키와 빌드 slug가 일치해야 한다. 앱 안에서 읽은 글과 단독 글은 같은 페이지로 KST 하루 한 번 집계하며 로비는 인기 순위에서 제외한다.
- 결정 43을 `AGENTS.md`와 `.agents/docs/DECISIONS.md`에 추가했다. `CODE_MAP.md`, `PLAN.md`, 11월 로그, Worker README도 반영했다. 분석 자료에 표시된 캐릭터별 백대시 글은 준비 중이며 공개 자료 선정은 PLAN에 남아 있다.

## 검증과 합류 후 확인

- 계정 추가 후 최종 검증(2026-12-05)은 단위 377/377, 사이트 빌드, 브라우저 스모크 `account`·`chrome`·`locales` 모두 통과했다. 아래 367/367은 이전 로비 커밋에서 실행한 결과다.
- 통합본에서 기존 닉네임을 원래 브라우저에서 연결하고 다른 브라우저로 로그인한다. 출석·미수령 상자·착용 복장이 같은지, 키 배치와 최근 도전 기록은 기기별로 유지되는지 확인한다. 계정 초기화는 테스트 계정에서 확인한다.
- 계정 스모크는 프로필 503과 실제 오프라인, 타 기기·타 탭 초기화, 두 탭의 동시 입력, 응답 유실 뒤 재전송, 200점 재달성, 출석 선물 알림을 검사한다. 배포 뒤에는 로그인 오류율·Worker CPU·D1 읽기와 쓰기, 공개 `GET /pageviews`와 관리자 유입 집계를 확인한다.

- 단위 테스트 367/367 통과. `smoke-chrome`, `smoke-locales`, `smoke-design`, `smoke-replay` 통과. 디자인 스모크는 로비의 실제 게시글 배치와 30개 반응형 조합을 확인했다. 다시보기는 웨이브 10초·5회·더미 격파 30초의 등록 결과와 일치했다.
- 새 브라우저로 로비를 열어 닉네임을 미룬 뒤 한마디와 인기 목록을 확인한다. 연습에서 웨이브를 입력하고 가이드 → 언어 변경 → 뒤로가기 후 세션과 BGM이 이어지는지 확인한다. 기존 캐릭터 주소와 가이드 직접 주소를 새로고침해 같은 화면이 열리는지도 본다.
- 글 직접 진입 시 Network에서 한마디 요청이 없다가 첫 로비 진입 시 한 번 발생하는지 확인한다. 운영 Worker 주소를 쓰는 로컬 미리보기의 방문·인기 통계는 예시 데이터이므로 실집계는 배포 후 확인한다.
- 공지·코드·문서 반영이 끝나면 통합 담당자가 main 합류 직전에 이 인수인계서를 제거한다.
