# worker/ — 백엔드 (Cloudflare Worker + D1): 누적 순위 · 방문자 수 · 한마디

앱(`src/`를 조립한 한 페이지)은 `fetch`로 이 Worker만 호출한다. 이 폴더는 별도 배포 코드다.

| 경로 | 용도 |
|---|---|
| `POST /nick` | 닉네임 등록 `{nick}` → `{ok,nick,token}`. 대소문자·전각을 무시하고 유일. 이미 있으면 409 `taken`. 토큰은 브라우저가 보관하고 아래 등록·게시에 붙인다 |
| `GET /top?board=wave10[&nick=]` | 상위 10 + 참가 수 + (nick이 있으면) 내 행과 순위 `me` + `cut10`(상위 10% 경계 점수. 10명 미만은 10명으로 계산해 1위 점수, 빈 보드는 null. 앱은 wave10의 값으로 웨이브 차트 상위 띠를 그린다). 행마다 다시보기가 있으면 `replay:true`(2026-10-16) |
| `POST /submit` | 기록 등록(`token` 필수, 틀리면 403 `auth`). 닉네임당 보드마다 1행(초기화 없음, 2026-09-14): 더 좋으면 교체, 아니면 유지(`improved:false`). 선택 필드 `replay`(입력 기록, 아래 "다시보기")는 그 행이 공개 상위 10일 때만 보관 |
| `GET /replay?id=` | 순위 행 id의 다시보기 `{ok, 그 행(/top 행 모양), replay}`(2026-10-16, 결정 39). 없거나 10위 밖으로 밀려 지워졌으면 404 `replay`, 섀도 밴 닉의 행도 404 |
| `DELETE /score` | 본인 기록 삭제 `{board,nick,token}`. 닉네임+토큰 소유권을 검증하고 현재 보드의 본인 행만 지운 뒤 갱신된 `/top` 모양을 돌려준다 |
| `GET /visits` · `POST /visits` | 오늘(KST)·누적 방문 수. POST는 오늘에 1을 더한다(앱이 브라우저당 하루 1회만 보냄) |
| `GET /pageviews` · `POST /pageviews` | 오늘을 포함한 KST 7일 평균 상위 5개와 페이지별 오늘 조회수(`today`). POST `{page}`는 허용된 페이지의 일 합계에 1을 더한다 |
| `GET /admin/pageviews?days=7&page=guide/backdash/` | 관리자 전용 페이지별 유입 합계. `page`를 생략하면 모든 페이지, `days`는 오늘 포함 1~30일 |
| `GET /posts` · `POST /posts` | 한마디 최신 50개(행마다 좋아요 `up`·싫어요 `down` 수, `edited_at`, 자리표시면 `deleted:1`(닉·본문 빈칸), 오래된 순 `replies[]`) + 그 페이지 닉네임의 왕관 `crowns`(`{닉: [[보드, 순위], …]}`, 결정 41) · 작성(`{nick,token,text}`, 200자) |
| `POST /reply` | 원글에 1단계 대댓글 작성(`{nick,token,id,text}`, 200자, 여러 개 가능) → `{ok,id,postId,rows}`. 원글과 합쳐 IP당 1분 3개(`POST_LIMIT`) |
| `POST /vote` | 글에 좋아요/싫어요(`{nick,token,id,v}`, v = 1 좋아요 · -1 싫어요 · 0 취소). 닉네임당 글 하나에 표 1개(`votes` PK), 같은 값을 다시 보내도 중복되지 않는 "설정" 방식. 응답 `{ok,id,mine,rows}`. 400 `id`/`v`, 403 `auth`, 404 `post`, 429 `rate`(IP당 1분 30개, `VOTE_LIMIT`) |
| `POST /edit` | 본인 원글·답글 수정 `{kind,id,nick,token,text}`(kind = `post` 또는 `reply`)(2026-10-16, 결정 40). 작성자 닉네임+토큰 확인, 글자 규칙은 작성과 같다, `edited_at` 기록 → `{ok,rows,crowns}`. 403 `auth`(토큰 불일치)·`owner`(남의 글), 404 `post`(없거나 삭제된 글), 429 `rate`(`VOTE_LIMIT` 묶음) |
| `DELETE /post` | 본인 원글·답글 삭제 `{kind,id,nick,token}`(결정 40). 답글·답글 없는 원글은 행째(원글의 표도), 답글이 달린 원글은(본인 답글만 있어도) `deleted=1` 자리표시(닉·본문·표 지움, 답글 유지). 마지막 답글이 지워지면 자리표시도 사라진다 → `{ok,rows,crowns}` |
| `DELETE /posts/:id` | 관리자 삭제(그 글의 표와 대댓글도 함께 지움). 헤더 `authorization: Bearer <ADMIN_TOKEN>` |
| `GET /scores?board=` | 관리자. 그 보드의 **모든** 행을 id·차단 표시(`banned`)와 함께 |
| `DELETE /scores/:id` | 관리자. 기록 한 행 영구 삭제(그 행의 다시보기도) |
| `GET /ban` · `POST /ban {nick}` · `DELETE /ban?nick=` | 관리자. 섀도 밴 목록·추가·해제(아래 "순위 조작 대응") |

## 현재 상태 (2026-09-12)

- 배포 주소: `https://mishima-dojo-board.mishima-dojo.workers.dev` (앱의 `BOARD_URL`, `src/js/26-backend-config.js`)
- 계정: 사용자 소유 Cloudflare 계정. D1 `mishima-dojo-board`(APAC, id는 `wrangler.toml`에 기입됨), workers.dev 서브도메인 `mishima-dojo`.
- 아래 "처음 한 번"은 이미 끝났다. 다른 PC에서 배포하려면 `npx wrangler login`만 다시 하면 된다.
- 비밀 `ADMIN_TOKEN`(관리자 경로 전용: 게시글·기록 삭제, 섀도 밴, 보드 전체 기록 조회)은 `npx wrangler secret put ADMIN_TOKEN`으로 넣는다. 값은 저장소에 두지 않는다(로컬 `.sandbox/admin-token.txt`, gitignore).
- 출처 잠금(2026-09-12): `wrangler.toml`의 `[vars] ALLOWED_ORIGINS`(쉼표 구분)에 있는 브라우저 출처만 API를 쓸 수 있다. 다른 출처는 응답에 CORS 헤더가 없고(브라우저가 읽지 못함) POST는 403 `origin`. 사이트를 복사해 다른 곳에 올려도 순위·한마디·방문 집계가 붙지 않는다. 도메인을 연결하면 여기에 추가하고 다시 배포. 관리자 경로(`DELETE /posts/:id`·`/scores/:id`, `/ban`, `GET /scores`)는 `ADMIN_TOKEN`만 검사하므로 curl로 그대로 쓸 수 있다. 테스트는 `ALLOWED_ORIGINS='*'` 또는 `'null'`(file:// 페이지)로 연다.

## 배포 순서 (모든 워커 변경에 공통)

워커 재배포와 D1 스키마 적용은 **사용자 작업**이다. 앱이 새 보드·새 경로·새 테이블을 쓰는 변경이면 순서는 항상

1. 새 테이블·인덱스(`schema.sql`, `IF NOT EXISTS`라 안전)를 먼저 적용 — 새 워커가 없는 테이블을 읽지 않게. 기존 테이블에 **열을 더하는** `ALTER`(파일 머리에 "워커보다 먼저"라고 적힌 `migrate-*.sql`)도 이 단계에서 `schema.sql`보다 먼저 한 번만 실행한다
2. 워커 배포(`npx wrangler@latest deploy`)
3. 기존 행을 바꾸는 **데이터 마이그레이션**(`migrate-*.sql`)은 워커 배포 **뒤에** 실행 — 옛 워커가 그사이 쓴 행까지 옮기도록. 각 파일 머리의 안내를 따른다
4. 사이트 푸시(main → Pages)

반대로 하면 재배포 전까지 새 사이트의 요청이 400/404로 거부되고 순위 바·한마디에 실패 문구가 뜬다(데이터는 잃지 않는다). 설계 결정 본문(`.agents/docs/DECISIONS.md`)은 이 절을 가리키기만 하고 순서를 따로 적지 않는다. 아래 날짜별 절은 그때 실행한 명령 기록이다.

### 2026-12-06 철권 8 플레이어 검색

도장 전적 뷰어의 `GET /players/profile?id=...`는 철권 ID로 Wavu의 공개 프로필을 읽어 캐릭터별 누적 레이팅 대전 수, 레이팅, 마지막 활동과 최근 경기 목록을 반환한다. 이전 경기는 응답의 `nextBefore`를 다음 요청의 `before`로 전달해 이어 읽는다. 프로필에 표시된 누적 판수는 Wavu가 기록한 레이팅 경기 기준이다.

프로필을 열면 많이 플레이한 캐릭터 5명과 '레이팅(μ) − 2 × 편차'가 가장 큰 캐릭터 1명의 계급(몇 판만 해 레이팅이 불확실한 캐릭터는 빠진다), 최근 플레이한 7일의 철권력을 확인하기 위해 해당 경기 시각으로 `GET /players/window?id=...&before=...&feed=replays`를 조회한다. 나머지 캐릭터는 사용자가 '높은 계급순' 정렬이나 전체 캐릭터 보기를 고를 때(프로필마다 한 번) 또는 그 행의 '계급 확인'을 누를 때 조회한다(2026-12-06 사용자 결정). 그래서 프로필을 처음 열 때의 구간 요청은 최대 6 + 7회다. `id`(철권 ID 12자)와 `before`(유닉스 초)는 필수이고 `feed`는 생략하거나 `replays`만 받는다. 다른 파라미터나 같은 파라미터를 두 번 보내면 400이다. 응답은 `{before, after, source:{replays:'ok'}, replays}`이며 `replays`에는 Wavu [공개 API](https://wank.wavu.wiki/api)의 `(before−700, before]` 구간 리플레이 중 그 선수가 어느 쪽에든 나온 경기만 담는다. 같은 700초 구간에 들어가는 기록은 한 요청으로 확인하고, 요청마다 `PLAYER_RANK_LIMIT`(IP당 분당 20회)을 적용한다. 한 사람이 위치별 공용 한도를 혼자 다 쓰지 않도록 아래 공용 한도의 3분의 1로 둔다. 넘으면 429이고, 앱은 20·40·60초씩 쉬었다가 이어 가므로 캐릭터가 많은 프로필도 끝까지 채워진다. Wavu 부하를 줄이려고 앱은 구간 요청을 한 번에 하나씩만 보내고, 확인한 계급·철권력을 기기에 저장해 같은 선수를 다시 열면 새 경기만 조회한다. Worker는 메모리에 없는 구간을 Wavu에서 받을 때마다 모든 방문자가 함께 쓰는 `WAVU_REPLAY_LIMIT`(고정 키, Cloudflare 위치당 분당 60회 = Wavu가 예시로 든 초당 1회 수준)를 적용하고, 넘으면 503 `busy`로 답해 앱이 잠시 쉬었다가 이어 가게 한다. 구간 1회의 실제 전송량은 gzip으로 약 470KB다.

경기량이 많은 구간의 피드는 약 2.3MB·4,000행이라 전체를 파싱하면 무료 Worker CPU 한도(10ms)를 넘는다. 그래서 본문이 JSON 배열인지 확인한 뒤 `"철권 ID"` 문자열 위치만 찾아 그 행만 파싱한다(첫 행·마지막 행도 구간 검증). 행을 분리하지 못하거나 검증에 실패하면 전체 파싱으로 돌아가 같은 결과를 낸다. 같은 구간의 원문은 인스턴스 메모리에서 최대 90초간 한 구간만 보관해, 같은 구간의 다른 선수는 다시 받지 않고 찾는다. 실측 피드(2.27MB·4,005행)로 로컬 Node에서 잰 새 구간 요청 처리 시간은 약 11ms에서 약 3ms(본문 읽기·디코딩 약 2ms 포함)로 줄었다.

Wavu로 보내는 요청에는 `User-Agent: mishima-dojo-board (+https://mishimaryu.com/)`를 붙여 Wavu 운영자가 출처를 알 수 있게 한다(사이트 주소만, 이메일 없음). 세 `/players/*` 경로는 Wavu가 429나 503으로 답하면 `Retry-After` 초(숫자가 아니면 60초, 최대 600초) 동안 Wavu를 다시 부르지 않고 503 `{error:'busy'}`를 돌려준다. 이미 메모리에 있는 결과는 그동안에도 응답한다. Wavu의 차단 페이지(403)는 지금처럼 502 `upstream`, 시간 초과는 504 `timeout`이다.

`GET /players/search?q=...`는 사용자가 제출한 닉네임으로 Wavu의 공개 검색 페이지를 조회한다. 검색어 길이 3~64자는 제로폭 등 서식 문자(`\p{Cf}`)를 뺀 글자 수로 세고, Wavu에는 입력한 그대로 보낸다. 결과 페이지가 512KB를 넘으면 그때까지 읽은 완전한 결과 행(최대 50개)만 쓰고, 결과 행을 하나도 읽지 못했으면 502다. 같은 검색어의 성공 응답을 잠시 캐시한다. 상단 검색창에서는 도장 전적 뷰어로 이동한다. 이 기능은 D1과 EWGF API 키를 사용하지 않는다. 위 배포 순서의 Worker 배포를 Pages 반영보다 먼저 진행한다. `preview.cmd`에서는 같은 검색 핸들러를 로컬 서버에서 실행한다.

### 2026-12-05 닉네임 계정과 진행 저장

로비·인기 페이지와 계정을 함께 처음 배포할 때는 아래 관측 명령을 실행한 뒤, 로비 집계 절의 `schema.sql` 적용과 아래 계정 마이그레이션을 모두 마치고 통합된 Worker를 한 번 배포한다. 두 기능의 동작을 확인한 뒤 사이트를 배포한다.

기존 D1에서는 `worker/`에서 아래 순서로 실행한다. 새 설치에는 전체 `schema.sql`을 사용한다. 마이그레이션은 계정 관련 테이블·인덱스·트리거만 추가하며 재실행할 수 있다. 기존 닉네임·토큰·순위·게시글을 그대로 유지한다. 초기화 응답 유실 시 사용할 `account_resets` 테이블과 비밀번호 변경 시 다른 세션을 찾는 `account_sessions_key` 인덱스도 이 파일에 들어 있으므로, 이전 초안을 적용한 DB에도 최종 파일을 다시 실행한다.

```powershell
npx wrangler d1 insights mishima-dojo-board --timePeriod=1d --sort-type=sum --sort-by=reads --sort-direction=DESC --limit=20
npx wrangler d1 execute mishima-dojo-board --remote --file=migrate-2026-12-05-accounts.sql
npx wrangler@latest deploy
```

Worker 배포 뒤 사이트를 main에 반영한다. 로그인과 최초 연결은 기존 `NICK_LIMIT`을 IP 및 정규화 닉네임별로 적용한다. `POST /account/link`는 유효한 기존 토큰으로 한 번만 연결한다. `/account/register`는 새 닉네임·비밀번호·초기 진행을 한 트랜잭션으로 등록한다. `/account/login`은 별도 세션을 발급한다. `/account/password`는 본인 세션과 현재 비밀번호를 확인해 비밀번호를 바꾸고 다른 세션을 폐기한다. `/account/profile`, `/account/sync`, `/account/reset`, `/account/logout`은 본인 세션을 요구한다. 요청 버전은 `v:1`이다. 비밀번호 복구용 이메일은 수집하지 않는다.

연속 연습 1시간에 정기 전송은 약 12회이고 출석·보상·이탈 저장은 별도다. 변경 묶음 하나는 프로필 1행과 기기 확인 1행을 쓰며, 새 날짜의 출석·선물은 날짜 행도 쓴다. 재전송 확인은 조회로 끝난다. 배포 후 같은 기간의 D1 insights에서 실제 읽기·쓰기를 비교하고 Workers 지표에서 로그인 CPU 시간과 오류율을 확인한다. 로컬 workerd에서 비밀번호 파생·로그인·D1 갱신을 검사했으며 운영 CPU 사용량은 배포 뒤 측정한다.

## 이후 코드 수정 시

로비 인기 페이지와 유입 집계(결정 43)는 `pageviews(day,page,n)`와 `pageview_sources(day,page,source,n)` 테이블이 필요하다. 아래 명령을 `worker/`에서 실행한 뒤 사이트 변경을 푸시한다. 기존 페이지 조회 합계는 인기 순위에 포함되며, 그중 새 집계 전에 기록한 방문은 유입 조회에서 `legacy`로 보인다.

```powershell
npx wrangler d1 execute mishima-dojo-board --remote --file=schema.sql
npx wrangler@latest deploy
```

배포 후 `GET /pageviews` 응답의 `day`와 `pages`를 확인한다. 일 합계만 보관하며, 읽기는 한 주의 행으로 한정하고 Worker 인스턴스에서 2분 동안 재사용한다. 반영 전후 D1 읽기·쓰기 변화는 관측 절의 `wrangler d1 insights`에서 확인한다.

저장소 루트에서 백대시 가이드의 최근 7일 유입을 표로 볼 수 있다. `&page=guide%2Fbackdash%2F`를 빼면 전체 페이지가 나온다.

```powershell
$dojoAdminToken = (Get-Content -LiteralPath .sandbox/admin-token.txt -Raw).Trim()
$dojoReport = Invoke-RestMethod -Uri 'https://mishima-dojo-board.mishima-dojo.workers.dev/admin/pageviews?days=7&page=guide%2Fbackdash%2F' -Headers @{ Authorization = "Bearer $dojoAdminToken" }
$dojoReport | Select-Object from, through
$dojoReport.rows | Format-Table page, source, views
```

`internal:lobby`처럼 앞서 본 내부 페이지가 있으면 알려진 페이지의 키를 쓰고, 그 외 내부 이동은 `internal`로 집계한다. 외부는 `google`, `naver`, `youtube`, `discord`, `dcinside`, `social`, `external`로 집계한다. 브라우저가 출처를 전달하지 않으면 `direct`다. 이 값에는 주소 직접 입력·북마크뿐 아니라 유입을 숨기는 앱·브라우저에서 열린 경우도 들어간다. 외부 주소 전체나 검색어는 보내지 않는다.

```powershell
cd D:\dojo\worker
npx wrangler@latest deploy
```

스키마가 바뀌면 `npx wrangler d1 execute mishima-dojo-board --remote --file=schema.sql`을 다시 실행한다(`IF NOT EXISTS`라 안전). 배포 직후 몇 초는 루트 `/`가 Cloudflare 오류 1042를 돌려줄 수 있는데 곧 사라진다.

2026-09-14 순위 초기화 폐지(누적 순위, AGENTS.md 결정 19) 적용 순서 — 워커를 먼저 배포하고 바로 마이그레이션을 돌린다(둘 사이에는 순위표가 비어 보인다. 사이트 푸시는 그 뒤·앞 어느 쪽이든 동작: 새 사이트 + 구 워커면 순위표는 주간 그대로에 기간 문구만 사라지고, 구 사이트 + 새 워커면 웨이브 상위 띠가 기본값 5로만 보이고, 순위 카드 기간 줄에 "NaN/NaN ~ NaN/NaN (KST)"가 찍히며, wave10을 매분 다시 요청하지만 응답을 버린다. 새로고침하면 사라진다):

```powershell
cd D:\dojo\worker
npx wrangler@latest deploy
npx wrangler d1 execute mishima-dojo-board --remote --file=migrate-2026-09-14-alltime.sql
# --file이 401(code 10000)로 거부되면 문장 둘을 순서대로 직접(첫 문장은 migrate 파일의 DELETE 전체를 한 줄로 붙여 넣는다):
# npx wrangler d1 execute mishima-dojo-board --remote --command "DELETE FROM scores WHERE EXISTS (SELECT 1 FROM scores b WHERE b.board = scores.board AND b.nick = scores.nick AND b.id <> scores.id AND (b.score > scores.score OR (b.score = scores.score AND (b.tie > scores.tie OR (b.tie = scores.tie AND b.id < scores.id)))))"
# npx wrangler d1 execute mishima-dojo-board --remote --command "UPDATE scores SET week = 'all' WHERE week <> 'all'"
```

확인: `/` 응답에 `"season":"all"`, `/top?board=wave10`에 지난주 기록까지 합쳐진 순위표가 보이면 끝. 마이그레이션은 멱등이라 순서가 꼬였으면 한 번 더 돌리면 된다.

2026-09-13 좋아요/싫어요(`votes` 테이블 + `POST /vote` + `VOTE_LIMIT` 바인딩) 적용 순서 — **사이트 푸시보다 먼저**(구 워커 + 새 사이트면 버튼이 0으로 보이고 누르면 실패 문구만 뜬다, 다른 기능 무영향):

```powershell
cd D:\dojo\worker
npx wrangler d1 execute mishima-dojo-board --remote --file=schema.sql
# --file이 401(code 10000)로 거부되면 문장 하나만 직접:
# npx wrangler d1 execute mishima-dojo-board --remote --command "CREATE TABLE IF NOT EXISTS votes (post_id INTEGER NOT NULL, key TEXT NOT NULL, v INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (post_id, key))"
npx wrangler@latest deploy
```

확인: `/posts` 응답의 행에 `"up":0,"down":0`이 보이면 새 워커다.

2026-09-14 대댓글(`replies` 테이블 + `POST /reply`) 적용 순서 — **스키마 → 워커 배포 → 사이트 푸시**. 새 워커를 테이블보다 먼저 배포하면 `/posts`가 테이블 없음 오류로 잠시 실패하므로 순서를 지킨다.

```powershell
cd D:\dojo\worker
npx wrangler d1 execute mishima-dojo-board --remote --file=schema.sql
# --file이 401(code 10000)로 거부되면 문장 둘을 worker/schema.sql에서 순서대로 직접 실행:
# npx wrangler d1 execute mishima-dojo-board --remote --command "CREATE TABLE IF NOT EXISTS replies (id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL, nick TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL)"
# npx wrangler d1 execute mishima-dojo-board --remote --command "CREATE INDEX IF NOT EXISTS replies_post_id ON replies (post_id, id)"
npx wrangler@latest deploy
```

확인: 원글이 있는 `/posts` 응답에 `"replies":[]`가 보이고, 사이트에서 `답글 0`을 눌러 등록한 뒤 배열에 행이 추가되면 끝.

확인: `https://mishima-dojo-board.mishima-dojo.workers.dev/` → `{"ok":true,...}`, `/top?board=wave10` → 순위표 JSON, `/visits`, `/posts`.

## 순위 조작 대응: 섀도 밴·기록 삭제 (관리자, 2026-09-13)

자동 치팅 판정은 없다(아래 설계 참조). 대신 운영자가 닉네임을 **섀도 밴**한다. 차단된 닉의 기록은 계속 저장·접수되고 본인 브라우저에는 차단 전과 똑같은 순위표(자기 행·등수·참가 수 포함)가 보이지만, 다른 사람의 순위표·참가 수·`cut10`에서는 사라진다. 해제하면 저장돼 있던 행이 그대로 다시 보인다. 닉 지정 조회(`/top?nick=`)는 누구나 쓸 수 있으므로 차단된 닉을 직접 지목하면 그 행이 보인다(순위표에서 숨기는 것이지 조회를 막는 것은 아니다). 한마디는 차단과 무관하다(글은 `delpost`로 지운다).

**`tools\admin.cmd`를 더블클릭**하면 번호로 고르는 메뉴가 뜬다(보드 1~4 → 행 번호 → 차단/해제/삭제, 5 한마디 삭제, 6 차단 목록, 0 종료. 삭제는 y를 한 번 더 묻는다). 같은 것을 터미널에서는 `node tools/board-admin.js`(인자 없음)로 연다. 토큰은 `.sandbox/admin-token.txt`(gitignore)나 환경변수 `ADMIN_TOKEN`에서 읽는다. 명령을 직접 치려면:

```powershell
node tools/board-admin.js top wave10          # wave10 전체 행(누적): 순위(차단 행은 BAN)·id·닉·점수·detail·시각
node tools/board-admin.js ban 닉네임          # 섀도 밴. 등록된 닉은 대소문자 달라도 됨(등록 표기로 저장). 등록 전 옛 기록은 표기가 정확히 같아야 걸러짐 — 메뉴에서 행을 고르면 그대로 넘어감
node tools/board-admin.js unban 닉네임
node tools/board-admin.js bans                # 차단 목록
node tools/board-admin.js del 123             # 기록 한 행 삭제 (id는 top 출력)
node tools/board-admin.js delpost 45          # 한마디 삭제
```

2026-09-13에 배포 완료. `schema.sql` 파일 실행(`--file`)이 401(code 10000)로 거부되면 `--command "CREATE TABLE IF NOT EXISTS …"`로 해당 문장만 직접 넣으면 된다(이번에 그렇게 했다). 배포 직후 몇 초는 옛 버전이 섞여 `/scores`가 404를 낼 수 있다.

## 게시글 삭제 (관리자)

```powershell
curl -X DELETE https://mishima-dojo-board.mishima-dojo.workers.dev/posts/123 -H "authorization: Bearer <ADMIN_TOKEN>"
```

`{"ok":true,"deleted":1}`이면 지워진 것. id는 `GET /posts` 응답에 있다.

## 처음 한 번 (이미 완료. 새 계정에 다시 세울 때만)

Cloudflare 무료 계정을 만들고 **이메일 인증**을 마친 뒤(인증 전에는 deploy가 code 10034로 거부된다) 이 폴더에서 순서대로 실행한다. wrangler는 `npx`로 받아 쓰며 저장소에 설치하지 않는다.

```powershell
cd D:\dojo\worker
npx wrangler@latest login                                   # 브라우저가 열리면 허용
npx wrangler d1 create mishima-dojo-board                   # 출력된 database_id로 wrangler.toml의 값을 바꾼다
npx wrangler d1 execute mishima-dojo-board --remote --file=schema.sql
npx wrangler deploy                                         # 마지막 줄의 주소로 src/js/26-backend-config.js의 BOARD_URL을 바꾼다 (끝에 / 없이)
npx wrangler secret put ADMIN_TOKEN                         # 관리자 비밀(삭제·섀도 밴·전체 조회). 아무 긴 문자열
```

workers.dev 서브도메인이 없으면 deploy가 멈춘다. 대시보드 Workers & Pages를 처음 열면 자동 생성되고, 또는 API `PUT /accounts/{account_id}/workers/subdomain` `{"subdomain":"이름"}`으로 등록할 수 있다(wrangler의 OAuth 토큰은 `%APPDATA%\xdg.config\.wrangler\config\default.toml`).

## 설계

- 시즌 키 `scores.week` = `SEASON` 상수. 2026-09-14부터 `'all'`(사용자 결정: 정기 초기화 없음), 2026-10-16 다시보기 배포부터 `'s2'`(사용자 결정: 기존 상위 행에 다시보기가 없어 한 번 새로 시작. `'all'` 행은 D1에 그대로 남고 조회에서만 빠진다 — `'all'`로 되돌리면 다시 보인다). `seasonKey(now)` 한 곳이 저장·조회 키를 정하므로 주간 초기화를 되살리려면 거기서 `weekKey(now)`(해당 주 월요일 날짜 KST)를 돌려주면 된다 — 다른 키의 행은 지우지 않고 조회에서만 빠진다. 2026-09-14 이전의 주간 행은 `migrate-2026-09-14-alltime.sql`로 닉·보드당 최고 1건만 남겨 `'all'`로 합쳤다.
- 앱이 보여 주는 보드는 2026-10-16부터 `wave10`·`rush30`·`bd10` 3개(결정 38). 아래 다른 보드는 워커에 남아 있고 앱이 다시 켜면 이어진다.
- 보드 5개: `wave10`(score=대시/초, tie=최고 연속), `ewgf20`(score=성공률, tie=−|평균 오프셋|), `combo10`(score=성공률, tie=측정 중 평균 대시/초), `rush30`(score=점수, tie=격파 수, detail {kills,whiffs,dashPts}. 2026-09-13 추가), `bd10`(score=백대시로 물러난 거리 m 0~60, tie=매우 빠름 세트 수, detail {dashes,top,chain}. 2026-09-13 추가 — 배포 전에는 앱의 bd10 등록이 400 `board`로 거부되므로 사이트보다 먼저 배포한다).
- 닉네임: `nicks(key,nick,token)`. key = NFKC 소문자. 닉네임만 등록한 브라우저는 기존 토큰(48 hex)으로 소유를 증명한다. 비밀번호를 연결한 이용자는 다른 브라우저에서도 로그인해 같은 닉네임을 쓸 수 있다. 비밀번호 연결 전에 토큰을 잃은 닉네임은 사용자가 직접 복구할 수 없다.
- 닉네임당 보드마다 1행: `INSERT … ON CONFLICT(week,board,nick) DO UPDATE … WHERE 더 좋을 때만`. 순위 = 자기보다 (score, tie)가 높은 기록 수 + 1. 동점은 같은 순위. 응답은 상위 10 + 전체 참가자 수 + 내 행(`me`, 10위 밖이어도 순위 계산).
- 방문 집계: `visits(day,n)`. 날짜는 KST. 앱이 브라우저당 하루 1회 POST하므로 "사람 수"에 가깝지만 정확한 고유 방문자는 아니다.
- 한마디: `posts(id,nick,text,created_at)`, 대댓글: `replies(id,post_id,nick,text,created_at)`(원글당 여러 개, 1단계만, 오래된 순 표시). 본문은 공백 정리 후 1~200자, 제어·서식(제로폭·양방향·소프트 하이픈 등)·사용자 영역·미할당 문자와 한글 채움 문자·이체자 선택자 금지(`BAD_CHARS`, 앱의 `NICK_BAD`와 같아야 함. 빈칸으로 보이는 닉네임·글을 막기 위함). 원글과 대댓글은 `wrangler.toml`의 `POST_LIMIT` 바인딩(IP당 합계 60초 3회, 저장하는 것 없음), 닉네임 등록은 `NICK_LIMIT`(10회), 좋아요/싫어요는 `VOTE_LIMIT`(30회). 바인딩이 없으면(테스트) 검사 생략. 원글 삭제는 그 대댓글과 표도 지우며 `ADMIN_TOKEN`이 설정된 경우에만 가능.
- 좋아요/싫어요(2026-09-13): `votes(post_id,key,v,created_at)`, PK (post_id,key)라 닉네임당 글 하나에 표 1개. `POST /vote`는 "내 표를 v로 설정"(1/-1/0)이라 재전송·낡은 화면에서 눌러도 두 번 세지지 않는다. `/posts`가 `LEFT JOIN`으로 `up`/`down`을 집계하고, 누가 어디에 표했는지는 어떤 응답에도 나가지 않는다(앱이 자기 표를 localStorage `store.votes`에 기억). 닉을 새로 정하면 다른 key라 다시 표할 수 있다(허용된 한계).
- 자동 치팅 판정 없음(2026-09-12 사용자 결정). 형식·범위 검사만 한다. 인증·쿠키 없음. 본문 2000자 초과는 413. 매크로 등 순위 조작은 운영자가 섀도 밴(`bans(key,nick,created_at)`, 2026-09-13)으로 대응한다: `top()`의 상위 목록·참가 수·`cut10`·순위 계산은 `VISIBLE`(bans의 표기 + 같은 key로 등록된 표기를 `nicks`와 조인해 제외)로 거르되, 요청한 닉 자신의 행은 `OR nick=?`로 통과시켜 본인은 차단 전과 같은 화면을 본다. `/submit`도 그대로 받는다. 관리자 경로(`/ban`, `/scores`, `DELETE /posts/:id`·`/scores/:id`)는 `admin()` 한 곳에서 출처 검사 전에 처리하며 `ADMIN_TOKEN`만 본다.
- 무료 한도(계정 전체 합산): D1 읽기 500만 행/일, 쓰기 10만 행/일. 00:00 UTC(09:00 KST)에 초기화된다([공식 요금 문서](https://developers.cloudflare.com/d1/platform/pricing/), [무료 한도 적용 공지](https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/)). Worker 요청 한도와 별개이며, 쿼리가 반환한 행 수가 아니라 스캔한 행 수로 과금된다. 한도 초과를 감지하면 워커는 503 `{error:"quota"}`를 반환하고 앱 한마디 영역은 무료 서버 한도·후원 안내를 보여준다.
- 관측: 변경 전후 `npx wrangler d1 insights mishima-dojo-board --timePeriod=1d --sort-type=sum --sort-by=reads --sort-direction=DESC --limit=20`로 쿼리별 읽기 행·실행 횟수를 확인한다. 2026-09-15 실제 1일치에서 기존 `/top` 분리 쿼리 4종이 약 560만 행(2,027,017 + 1,626,322 + 1,560,904 + 388,551), `/posts` 약 327,543행, 방문 집계 약 10,492행을 읽어 순위 조회가 한도를 소진했다.
- 조회 절약 원칙(2026-09-15): `/top`은 window CTE 한 쿼리로 상위 10·참가 수·내 순위·cut10을 함께 계산한다. `/posts`는 최신 50개를 먼저 제한하고 그 글에만 투표를 조인한다. 앱은 한마디·순위 자동 폴링을 하지 않는다(한마디는 최초 로드/새로고침 버튼/변경, 순위는 최초 로드/탭/새로고침/점수 변경). 새 쿼리는 인덱스를 타는 범위 조건과 작은 CTE를 우선하고 Insights로 실제 스캔량을 확인한다.
- 테스트: `node --test tests/board.test.cjs` (`tests/fake-d1.js` = node:sqlite 인메모리에 schema.sql을 그대로 적용한 가짜 D1, Node 22.13+). 스모크 테스트는 같은 핸들러를 로컬 http로 감싸 실제 브라우저에서 등록·조회·게시·대댓글·방문 집계를 돈다.

## 2026-12-05 레이나 추가

`CHARS`에 `reina`를 더했다(결정 34). 새 보드·스키마 변경·마이그레이션 없음. 워커가 먼저 나가지 않으면 레이나 기록의 `detail.char`가 버려져 카즈야로 표시되고, 다시보기는 `char`가 목록 밖이라 통째로 버려지므로(`cleanReplay`), 순서는 위 "배포 순서"의 2(워커 배포) → 4(사이트 푸시)다.

## 2026-10-17 웨이브 5회 보드 추가

`wave5` = 도전 모드 웨이브 5회(결정 42). `score`는 −(1/100초 정수)(1.23초 → −123), `tie`는 최고 연속, `detail={chain}`. 점수를 음수로 둬서 기존 `ORDER BY score DESC`·upsert·순위·cut10·다시보기 상위 10·왕관이 그대로 "빠를수록 위"가 된다 — 쿼리 변경 없음. `validate`는 범위(−2000~−1 = 0.01~20초) 외에 정수·`tie===detail.chain`을 검사한다. `CROWN_BOARDS`에 `wave5`를 더했다. 스키마 변경·마이그레이션 없음. 순서는 위 "배포 순서"의 2(워커 배포) → 4(사이트 푸시)다. 재배포 전 워커는 `wave5` 등록을 400 `board`로 거부한다(앱은 등록 실패 문구, 기록은 이 브라우저에 남음).

## 2026-10-16 다시보기 · 한마디 수정/삭제 · 왕관 · 도전 모드 정리

- 다시보기(결정 39): `replays(score_id,board,data,created_at)` 테이블. `/submit`이 보낸 `replay`를 `cleanReplay`로 형식·크기만 검사(이벤트 쌍 ≤ 8000, JSON ≤ 60000자, 코드 0~8 방향 · 17~31 버튼 · 32 TICK · 33 시작 · 34 GO, `init` 0~80 = 쥔 방향×9 + 직전 방향, `char`·`win`·`moves`·`seed`·`hits` 허용 값만, 모르는 필드는 버림)하고, 틀리면 다시보기만 버리고 기록은 받는다. 보관은 그 보드의 **공개 상위 10행**뿐: 등록 기록이 바뀌면 새 것으로 바꾸거나 지우고, 10위 밖으로 밀린 행의 것은 같은 요청에서 지운다(`publicTop`, 섀도 밴 제외). `DELETE /score`·관리자 기록 삭제가 함께 지운다. `/top` 행의 `replay` 표시는 `EXISTS` 한 번(상위 10행 PK 조회).
- 한마디 본인 수정·삭제(결정 40): `posts.edited_at`·`posts.deleted`·`replies.edited_at` 열. 삭제된 원글(자리표시)에는 답글·투표를 받지 않는다(404 `post`).
- 왕관(결정 41): `/posts` 응답의 `crowns`. 도전 모드 보드 `CROWN_BOARDS`(`wave10`·`rush30`·`bd10`)의 공개 상위 10을 보드마다 한 번 읽고(10행씩) 워커 인스턴스 메모리에 5분 캐시한다. 같은 인스턴스의 등록·삭제·밴은 캐시를 바로 버린다(다른 인스턴스는 최대 5분 늦음).
- 새 시즌(결정 19 보완): `SEASON`이 `'all'` → `'s2'`. 워커가 배포되는 순간 모든 순위표·참가 수·`cut10`·왕관이 빈 상태로 시작한다. 기존 행은 지우지 않는다(되돌리기 = `'all'`로 재배포). 닉네임·한마디·방문 수는 그대로.
- 도전 모드 정리(결정 38): `ewgf20`·`combo10`·`wsc`·`giwon`·`jfsr`·`tju` 보드는 **앱에서만** 숨겼다. 워커의 보드·검증·기록은 그대로라 다시 켜면 이어진다.

순서 — **열 추가 → 스키마 → 워커 → 사이트**. 열 없이 새 워커를 먼저 올리면 `/posts`가 `no such column`으로 실패해 한마디가 안 보인다. 새 워커 + 옛 사이트는 문제없다(옛 앱은 `replay`·`crowns`·`edited_at`을 무시).

```powershell
cd D:\dojo\worker
npx wrangler d1 execute mishima-dojo-board --remote --file=migrate-2026-10-16-post-edit.sql   # 한 번만. 두 번째는 duplicate column 오류로 아무것도 안 바뀜
npx wrangler d1 execute mishima-dojo-board --remote --file=schema.sql                         # replays 테이블·인덱스
npx wrangler@latest deploy
# --file이 401(code 10000)로 거부되면 문장을 하나씩 직접:
# npx wrangler d1 execute mishima-dojo-board --remote --command "ALTER TABLE posts ADD COLUMN edited_at INTEGER"
# npx wrangler d1 execute mishima-dojo-board --remote --command "ALTER TABLE posts ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0"
# npx wrangler d1 execute mishima-dojo-board --remote --command "ALTER TABLE replies ADD COLUMN edited_at INTEGER"
# npx wrangler d1 execute mishima-dojo-board --remote --command "CREATE TABLE IF NOT EXISTS replays (score_id INTEGER PRIMARY KEY, board TEXT NOT NULL, data TEXT NOT NULL, created_at INTEGER NOT NULL)"
# npx wrangler d1 execute mishima-dojo-board --remote --command "CREATE INDEX IF NOT EXISTS replays_board ON replays(board)"
```

확인: `/` 응답에 `"season":"s2"`, `/posts` 응답에 `"crowns":{` 와 행마다 `"edited_at":null`이 보이면 새 워커다. 워커 배포부터 사이트 푸시까지는 옛 사이트에 빈 순위표가 보이므로(새 시즌 공지는 새 사이트에 있다) 두 작업을 이어서 한다. 사이트 푸시 뒤 도전 모드를 한 판 해서 순위표 내 행에 ▶가 생기면 다시보기 보관까지 끝. 배포 뒤 하루쯤 `wrangler d1 insights`(위 "관측")로 `/posts`·`/top`의 읽기 행이 크게 늘지 않았는지 본다(결정 24).

## 2026-10-15 도발 제트어퍼 보드·브라이언 추가

`tju` = 브라이언 도발 제트어퍼 연습의 10회 도전 완주(결정 37). 형식·검증은 `wsc`·`giwon`·`jfsr`과 같은 `CHALLENGE_10` 명세다. `CHARS`에 `bryan`을 더해 브라이언의 기록(`bd10`·`tju`)에 캐릭터 표시가 남는다 — 재배포 전 워커는 `tju` 등록을 400 `board`로 거부하고 `char:'bryan'`은 버린다(행은 카즈야로 보인다). 스키마 변경·마이그레이션 없음. 순서는 위 "배포 순서"의 2(워커 배포) → 4(사이트 푸시)다.

## 2026-10-11 초스카이 보드·캐릭터 표시 추가

`jfsr` = 화랑 초스카이 연습의 10회 도전 완주(결정 33). 형식·검증은 `wsc`·`giwon`과 같은 `CHALLENGE_10` 명세다. 모든 보드의 `detail`에 선택 필드 `char`(허용 목록 `CHARS`: `kazuya`·`hwoarang`)를 받아 저장·반환한다(결정 34). 목록 밖 값은 거부하지 않고 버리며, 옛 사이트가 보내지 않은 행은 앱이 카즈야로 표시한다. 스키마 변경·마이그레이션 없음. 순서는 위 "배포 순서"의 2(워커 배포) → 4(사이트 푸시)다.

## 2026-09-30 기원초 보드 추가

`giwon` = 기원초 연습의 10회 도전 완주. 형식·검증은 `wsc`와 같다(두 보드가 같은 `CHALLENGE_10` 명세를 쓴다). **사이트 푸시 전에 워커만 재배포**한다. 별도 마이그레이션 없음.

## 2026-09-19 웨캔기어 보드 추가

`wsc` = 웨캔기어 10회 도전 완주(2026-10-11부터 웨이브 횟수 과제 없음, 워커 변경 없음). `score`는 성공 횟수, `tie`는 최고 연속 성공. `detail={hits,target:10,best}`이며 정수·일치·범위를 검증한다. 기존 `/top`, `/submit`, `DELETE /score`, 섀도 밴을 사용하고 scores 스키마는 그대로다. **사이트 푸시 전에 워커만 재배포**한다. 별도 마이그레이션 없음.

```powershell
Push-Location worker
npx wrangler deploy
Pop-Location
```
