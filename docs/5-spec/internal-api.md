# 03. 화면과 서버 사이의 API 명세서

**버튼을 누르면 화면이 무엇을 보내고 무엇을 받을까?** 화면은 사용자의 선택을 전달하고, 슬슬 서버가 외부 업체에 물어본 뒤 같은 양식으로 답한다. PC와 모바일 모두 이 약속을 쓴다.

18조 슬슬 · 2026-12-28 · 검토 초안 0.1 · [01 외부 API](api-contracts.md) · [02 공통 데이터](data-model.md)

아래 주소는 향후 Next.js 서버에 만들 제안이다. 아직 작동하지 않는다. 주소의 v1은 화면과 서버 사이의 첫 약속을 뜻한다. 웹앱 V2에서도 쓸 수 있다.

## 사용자 행동과 요청

모두 POST 방식으로 JSON 본문에 입력을 담는다. 검색어나 좌표가 주소에 남지 않게 한다. 모든 요청에는 화면에서 새로 만든 문자열 requestId를 넣고 응답에도 그대로 돌려준다. 아래 표의 출력은 성공 응답의 data 안에 들어간다. 각 항목의 상세 형식은 [공통 데이터 명세](data-model.md)를 따른다.

| 화면에서 하는 일 | 요청 주소 | 입력 | 출력 |
|---|---|---|---|
| 출발지·목적지·경유지 검색 | /api/v1/places/search | query 검색어 | places 장소(Place) 목록 |
| 이동수단 비교 | /api/v1/routes/compare | origin과 destination 좌표, departureAt 출발 시각, modes 이동수단 목록, taxiWaitMinutes 대기 가정 또는 null | options 이동 후보(Route) 목록 |
| 고속버스 터미널 찾기 | /api/v1/terminals/search | query 터미널 이름 | terminals 터미널(Terminal) 목록 |
| 고속버스 시간표 찾기 | /api/v1/express/departures | fromTerminalId와 toTerminalId 터미널 ID, date 한국 날짜 YYYY-MM-DD | departures 고속버스 편(Departure) 목록 |

- 검색어는 앞뒤 공백을 제거한 뒤 한 글자 이상이어야 한다. 터미널 ID는 서로 다른 TAGO ID여야 한다. 목록은 첫 조회 결과를 담고 추가 결과가 있으면 data에 hasMore=true를 함께 표시한다. 전체 목록 탐색 방식은 실제 연동 전에 정한다.
- 한 번에 출발지에서 다음 장소까지 한 구간을 요청한다. 경유지가 없으면 한 구간, 하나면 두 구간이다. 뒤 구간의 출발 시각은 앞 구간 도착 시각에 체류 시간을 더해 구한다.
- 좌표는 경도·위도 숫자 쌍이다. modes에는 transit, taxi 중 하나 이상을 중복 없이 넣는다. taxiWaitMinutes는 미입력 시 null, 사용자가 직접 입력하면 0 이상의 정수다. 0분은 바로 탈 수 있다고 가정한 경우다.
- departureAt은 사용자가 이동을 시작할 수 있는 시각이다. 택시의 실제 주행 시작 예상은 이 시각에 입력한 대기를 더한 시각이다. 미래 시각 조회를 지원하지 않으면 해당 시각의 예상으로 표시하지 않는다. 두 후보 모두 원래 기준 시각을 보존한다.

## 한 구간 비교 예시

아래 좌표와 결과는 화면 테스트용이다. 13시 20분에 출발 가능하고 택시가 오기까지 5분 걸린다고 사용자가 가정했다.

**화면이 보내는 요청**

```json
{
  "requestId":"compare-7",
  "origin":{"longitude":126.97,"latitude":37.55},
  "destination":{"longitude":127.00,"latitude":37.56},
  "departureAt":"2026-12-28T13:20:00+09:00",
  "modes":["transit","taxi"],"taxiWaitMinutes":5
}
```

**서버가 돌려주는 예시 응답**

```json
{
  "requestId":"compare-7","status":"ok","source":"mock","issues":[],
  "data":{"options":[
    {
      "id":"transit-1","mode":"transit","source":"mock","provider":"tmap",
      "departureAt":"2026-12-28T13:20:00+09:00","fetchedAt":null,
      "durationSeconds":1200,"durationMinutes":20,"waitMinutes":null,"totalMinutes":20,
      "walkMinutes":5,"transfers":1,"distanceMeters":4200,
      "fareWon":1550,"tollWon":null,"steps":["예시 노선"]
    },
    {
      "id":"taxi-1","mode":"taxi","source":"mock","provider":"kakao-mobility",
      "departureAt":"2026-12-28T13:20:00+09:00","fetchedAt":null,
      "durationSeconds":720,"durationMinutes":12,"waitMinutes":5,"totalMinutes":17,
      "walkMinutes":null,"transfers":null,"distanceMeters":3900,
      "fareWon":9500,"tollWon":0,"steps":[]
    }
  ]}
}
```

**화면 표시 예시**  
대중교통 20분 · 1,550원 / 택시 17분 · 약 9,500원(대기 5분 가정 포함). 이 조건에서 택시로 약 3분 단축, 약 7,950원 추가. 대기를 입력하지 않았다면 택시는 ‘주행 12분 · 대기 미확인’으로 보여주고 시간 단축과 도착 시각 계산은 보류한다.

## 응답이 비거나 실패할 때

source는 예시 mock 또는 실제 조회 live다. 오류가 나도 실제 조회를 예시로 몰래 바꾸지 않는다. issues는 문제 목록이고 각 항목에 대상 target, 사유 code, 화면용 message, 재시도 가능 여부 retryable을 넣는다.

| HTTP 번호와 status | 의미 | 화면 처리 |
|---|---|---|
| 200 ok | 정상 조회. 결과가 없으면 해당 목록은 빈 배열 | 검색어·시간 변경 안내 |
| 200 partial | 요청한 수단 중 일부 조회 실패 | 성공 후보 유지, 실패한 수단만 재시도. 두 수단 간 절약 비교 보류 |
| 400 error | INVALID_INPUT | 잘못된 입력 수정 |
| 429 error | RATE_LIMIT | 연속 요청을 멈추고 잠시 뒤 재시도 |
| 502 / 503 / 504 error | 각각 UPSTREAM_ERROR / UNAVAILABLE / TIMEOUT | 업체 응답 이상, 연동 설정 미완료, 지연을 구분한다. 기존 일정 유지, 직접 입력 제공 |

```json
{
  "requestId":"compare-8","status":"error","source":"live","data":null,
  "issues":[{"target":"taxi","code":"TIMEOUT","message":"택시 예상 시간을 가져오지 못했어요.","retryable":true}]
}
```

위 예시는 택시만 요청한 경우다. 두 수단 모두 요청하고 택시만 실패했다면 partial로 대중교통 후보를 함께 보낸다. 외부 인증 정보는 서버의 .env.local에서만 읽는다. 키, 인증 헤더, 원본 오류, 전체 요청 내용은 화면·기록·Git에 남기지 않는다.

## 버튼과 화면 확인 기준

1. PC와 모바일에서 한 번에 한 화면만 보여준다. 뒤로 가기, 경유지 추가·삭제, 휠·숫자 입력은 화면이 처리한다. 입력할 때마다 경로를 재조회하지 않는다.
2. 장소 선택 후 비교를 누르면 해당 구간을 조회한다. 요청 당시의 일정 버전(revision), 구간, 입력값, 최신 requestId가 현재와 다르면 늦게 온 응답을 무시한다.
3. 시간 조정 중에는 기존 후보로 화면에서 미리 계산한다. 경로가 없으면 직접 입력 또는 출처를 표시한 직선거리 예상 사용을 제안한다. 자동 확정하지 않는다.
4. 출발 조건이 달라진 구간을 확정 전에 다시 조회한다. 결과가 달라지면 새 미리보기를 보여주고 다시 동의를 받는다. 승인하면 이전 일정을 보관하고 버전을 올린다. 취소하면 기존 일정이 유지되고 되돌리면 이전 내용을 새 버전으로 복원한다.
5. 같은 예시로 PC와 모바일에서 표시값, 조회 중 상태, 결과 없음, 한쪽 실패, 느린 응답, 승인·취소를 확인한다. 최초 범위에는 계정 저장이나 기기 간 동기화를 가정하지 않는다.
