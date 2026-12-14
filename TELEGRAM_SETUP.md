# 텔레그램 알림 설정 가이드

## 1단계: 텔레그램 봇 만들기

1. 텔레그램 앱에서 **@BotFather** 검색 후 대화 시작
2. `/newbot` 명령 전송
3. 봇 이름 입력 (예: `MiRi 매크로 알림`)
4. 봇 사용자명 입력 (예: `miri_macro_bot`) — 영문 + 숫자, 끝에 `bot` 필수
5. 완료 메시지에서 **HTTP API 토큰**을 복사
   ```
   예: 7123456789:AAFxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```
   → 이게 `TELEGRAM_BOT_TOKEN`

---

## 2단계: 채팅 ID 확인

1. 방금 만든 봇과 대화를 시작 (검색 후 `/start` 전송)
2. 아래 URL을 브라우저에서 열기 (토큰 교체 필요):
   ```
   https://api.telegram.org/bot여기에_봇_토큰/getUpdates
   ```
3. 응답 JSON에서 `"id"` 값을 찾기:
   ```json
   "chat": { "id": 123456789, ... }
   ```
   → 이게 `TELEGRAM_CHAT_ID`

---

## 3단계: 로컬 `.env` 파일에 추가

`.env.example`을 복사해서 `.env`를 만들고 값을 입력:

```bash
cp .env.example .env
```

```
BEARER_TOKEN=Proxyman에서_복사한_MiRi_JWT_토큰
TELEGRAM_BOT_TOKEN=7123456789:AAFxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TELEGRAM_CHAT_ID=123456789
```

---

## 4단계: 운영 환경변수 확인

매크로는 로컬 Mac의 crontab에서 실행됩니다. 프로젝트 `.env`에 아래 값이 모두 들어 있어야 합니다.

```dotenv
BEARER_TOKEN=Proxyman에서_복사한_MiRi_JWT_토큰
MIRI_MEMBER_UID=MiRi_memberUid
MIRI_REFRESH_TOKEN=MiRi_refreshToken
TELEGRAM_BOT_TOKEN=BotFather에서_받은_토큰
TELEGRAM_CHAT_ID=내_채팅_ID
API_TIMEOUT_MS=15000
ERROR_NOTIFY_COOLDOWN_HOURS=6
WEEKLY_DIGEST_HOUR=20
TELEGRAM_RETRIES=3
```

---

## MiRi 토큰 갱신 방법

액세스 토큰(약 25시간)은 `runtime/auth.json`에 저장해 두고 만료 10분 전까지 재사용합니다. 그 뒤나 실행 중 401이 나면 refresh 토큰으로 새로 받고, 응답에 새 refresh 토큰이 오면 함께 저장해 이어 씁니다. 다만 지금까지는 refresh해도 같은 refresh 토큰이 돌아왔으므로 refresh 토큰 자체의 수명은 늘지 않는 것으로 보입니다.

refresh 토큰까지 만료되면 텔레그램으로 `🔑 MiRi 토큰 만료 — 갱신 필요` 알림이 옵니다. 그때 아래 절차로 새 토큰을 넣습니다.

**갱신 절차 (브라우저):**
1. PC 크롬에서 https://commute.e-bus.co.kr/MIRI/login 로그인 (자동 로그인 체크)
2. `F12` → Console에 아래를 붙여넣기 (막히면 먼저 `allow pasting` 입력)
   ```js
   const g = k => localStorage.getItem(k) || sessionStorage.getItem(k);
   copy(`BEARER_TOKEN="${g("MIRI_ACCESS_TOKEN")}"\nMIRI_REFRESH_TOKEN=${g("MIRI_REFRESH_TOKEN")}`);
   ```
3. 클립보드의 두 줄로 `.env`의 `BEARER_TOKEN`, `MIRI_REFRESH_TOKEN`을 교체
   (`BEARER_TOKEN`에는 `|`가 들어 있으므로 따옴표로 감쌉니다)

`.env`의 `MIRI_REFRESH_TOKEN`이 바뀌면 `runtime/auth.json`의 저장 토큰은 버리고 새 값을 씁니다.
`MIRI_MEMBER_UID`는 바뀌지 않습니다(액세스 토큰 JWT의 `sub` 값).

---

## 테스트

로컬에서 먼저 테스트해보기:

```bash
# 의존성 설치
npm install

# .env 파일 만들기
cp .env.example .env
# .env 파일을 열어 토큰 값 입력

# 실제 예약 없이 날짜와 좌석만 확인
npm run observe

# 자동 예약 테스트 (7일 후 날짜 예약 시도)
npm run autobook

# 지정 날짜 빈자리 확인 및 실제 예약
npm run monitor
```

텔레그램 알림이 수신되면 설정 완료!

---

## 로컬 Mac crontab

`scripts/run.sh`는 허용된 작업(`monitor`, `autobook`, `observe`, `update-lines`)만 받아 실행합니다. 예약 설정은 아래 [설정 페이지](#설정-페이지)에서 바꿉니다.

```bash
chmod +x scripts/run.sh
crontab -e
```

cron에는 nvm이 없으므로 각 스크립트가 `scripts/use-node.sh`로 nvm의 기본(default) 버전을 불러옵니다. crontab에 특정 버전 경로를 박아 두면 그 버전을 지우는 순간 모든 작업이 알림도 없이 멈추기 때문입니다. 프로젝트가 `~/Documents` 아래에 있으면 macOS가 막으므로 시스템 설정 → 개인정보 보호 및 보안 → 전체 디스크 접근 권한에 `/usr/sbin/cron`을 추가합니다. 맥이 잠든 동안의 작업은 건너뛰므로 잠자기를 막아 둡니다(Amphetamine 등). 시간은 Mac의 시간대인 KST 기준입니다.

```cron
PATH=/usr/local/bin:/usr/bin:/bin
M=/Users/seongjunpark/Documents/projects/miri-macro

# 매일 09:59에 띄워 토큰을 준비하고 10:00:00 정각에 7일 후 날짜를 예약
59 9 * * * $M/scripts/run.sh autobook >> $M/runtime/auto_book.log 2>&1

# 5분마다 지정 날짜 빈자리 확인 및 예약
*/5 * * * * $M/scripts/run.sh monitor >> $M/runtime/monitor.log 2>&1

# 매주 월요일 11:00 KST 노선 업데이트
0 11 * * 1 $M/scripts/run.sh update-lines >> $M/runtime/update_lines.log 2>&1

# 설정 페이지 서버 감시. 응답이 없으면 node --watch로 새로 띄운다.
*/5 * * * * SETTINGS_HOST=100.106.227.92 $M/scripts/settings-watchdog.sh >> $M/runtime/settings.log 2>&1

# 매일 04:30 로그 정리 (1MB가 넘으면 마지막 5000줄만 남김)
30 4 * * * $M/scripts/trim-logs.sh >> $M/runtime/maintenance.log 2>&1
```

관찰 전용으로 운영하려면 두 번째 줄의 `monitor`를 `observe`로 바꿉니다. `observe`는 예약 가능한 좌석을 선택해 알려주지만 예약 API를 호출하지 않습니다.

노선 업데이트(`update-lines`)는 받은 데이터를 `runtime/line.json`에 저장하고, 설정 페이지와 다음 업데이트는 이 파일이 있으면 그것을, 없으면 저장소의 `line.json`을 읽습니다. 추적 중인 파일을 덮어써 작업 트리가 dirty해지지 않게 하기 위해서입니다.

## 설정 페이지

`server.js`가 `docs/index.html` 설정 페이지를 띄우고 `runtime/config.json`을 직접 읽고 씁니다. PAT가 필요 없고, 저장하면 다음 cron 실행부터 반영됩니다. 첫 화면에는 다음 자동예약·빈자리 확인 일정, 최근 예약 결과(`runtime/state.json`), 마지막 확인 시각(`runtime/monitor.log`의 수정 시각)이 보입니다(`/api/status`). 매크로는 `runtime/config.json`이 있으면 그것을, 없으면 저장소의 `config.json`을 읽습니다. 저장소 파일에 쓰지 않는 이유는 작업 트리가 dirty해져 `git pull`이 막히기 때문입니다.

서버는 `scripts/settings-watchdog.sh`가 `node --watch`로 띄웁니다. `server.js`나 `lib/`를 고치면 스스로 재시작하고, 페이지(`docs/`)와 설정 파일은 요청마다 새로 읽으므로 새로고침만 하면 됩니다. `--watch`는 서버가 죽으면 다음 파일 변경까지 기다리기만 하므로, 감시 스크립트가 5분마다 실제 응답을 확인해 없으면 새로 띄웁니다.

서버는 `SETTINGS_HOST`에 지정한 주소에만 열립니다(기본값 `127.0.0.1`). crontab에서 이 Mac의 Tailscale IP(`tailscale ip -4`로 확인)를 주면 tailnet에 로그인한 내 기기에서만 `http://100.106.227.92:8790`로 접속할 수 있고, 같은 Wi-Fi의 다른 기기는 접근할 수 없습니다. 주소는 `http`지만 연결은 Tailscale이 암호화합니다.

- 재부팅 직후 Tailscale보다 서버가 먼저 뜨면 주소를 잡지 못해 실패하지만, cron이 5분마다 다시 띄우므로 Tailscale이 올라온 뒤 자동으로 복구됩니다.
- Mac에서도 `localhost`가 아니라 같은 `100.x` 주소로 엽니다.
- 처음 실행할 때 macOS가 node의 수신 연결 허용을 물으면 허용합니다.

폰과 PC에서 동시에 고치다가 한쪽이 먼저 저장하면, 나중에 저장하는 쪽은 덮어쓰지 않고 다시 불러오라는 안내를 받습니다.

## 알림 정책

- 새로운 실행 장애는 즉시 알립니다. 다만 네트워크 끊김·시간 초과 같은 일시적 실패는 모니터가 두 번 연속(10분) 실패할 때만 알립니다.
- 같은 장애는 기본 6시간 동안 반복 알림을 보내지 않습니다.
- 장애가 6시간 이상 계속되면 누적 횟수와 함께 다시 알립니다.
- 정상화되면 복구 알림을 한 번 보냅니다.
- 정상일 때는 따로 알리지 않습니다. 대신 일요일 20시(`WEEKLY_DIGEST_HOUR`) 이후 첫 모니터 실행에서 다음 주 월~금 예약 현황(예약 좌석, 휴일, 빈자리 감지 중, 예약 안 된 날)을 한 번 보냅니다.
- 맥이 30분 넘게 잠들었다 깨면 잠든 시간과 그 사이 놓친 자동예약을 알립니다.
- 지난 빈자리 감지 날짜는 모니터가 설정에서 자동으로 지웁니다. 날짜가 하나도 남지 않으면 빈자리 감지를 끄고, 남은 날짜가 없는 노선은 MiRi에 조회하지 않습니다.
- 런타임 상태와 잠금, 설정 페이지 저장본은 `runtime/`에 저장되며 Git에는 커밋되지 않습니다.

## 전송 실패 대비

자동예약은 하루 한 번만 실행되므로, 그 순간 텔레그램 전송이 실패하면 예약은 성공해도
알림만 유실됩니다. 이를 막기 위해 세 가지가 걸려 있습니다.

- **IPv4 우선**: `api.telegram.org`는 AAAA 레코드를 가집니다. IPv6 주소만 있고 실제
  경로가 없는 서버에서는 MiRi API와 GitHub은 멀쩡한데 텔레그램만 `fetch failed`로
  타임아웃됩니다. `dns.setDefaultResultOrder("ipv4first")`로 고정합니다. Node 20+는
  IPv4 연결이 250ms를 넘기면 IPv6로 넘어가므로 `net.setDefaultAutoSelectFamily(false)`도 둡니다.
- **재시도**: 일시적 네트워크 오류와 5xx는 `TELEGRAM_RETRIES`(기본 3회)만큼 백오프
  재시도합니다. 4xx는 다시 보내도 같으므로 재시도하지 않습니다.
- **미전송 큐**: 그래도 실패하면 메시지를 `runtime/outbox.jsonl`에 보관하고, 5분마다
  도는 monitor가 실행 끝에 재전송합니다. 24시간이 지난 메시지와 텔레그램이 거부한
  메시지(잘못된 HTML 등)는 큐를 막지 않도록 버립니다.

큐가 쌓여 있는지는 아래로 확인합니다.

```bash
wc -l runtime/outbox.jsonl
```
