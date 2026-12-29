# 03. 화면과 서버 사이의 API 명세서

**버튼을 누르면 화면이 무엇을 보내고 무엇을 받을까?** 화면은 사용자의 선택을 전달하고, 슬슬 서버가 외부 업체에 물어본 뒤 같은 양식으로 답한다. PC와 모바일 모두 이 약속을 쓴다.

18조 슬슬 · 2026-12-29 · V2 · V3 · [01 외부 API](api-contracts.md) · [02 공통 데이터](data-model.md)

주소의 v1은 화면과 서버 사이의 첫 약속을 뜻한다. V2와 V3는 카카오맵 장소 검색·주변 추천과 도보·대중교통, 카카오모빌리티 택시 예상을 지원한다. 미래 출발 시각 비교, 터미널 및 고속버스 조회는 설계안이다.

## 로컬 V2에서 확인하는 순서

1. 예시 체험을 끝내고 오늘의 일정에서 출발지와 도착지를 각각 검색해 주소가 있는 후보를 고른다. 검색어는 1~64자이며 한 번에 최대 다섯 곳을 보여준다. 직접 입력한 장소에는 좌표가 없다.
2. ‘이동 방법 비교’를 연다. 양쪽에 좌표가 있으면 `modes: ["walk","transit","taxi"]`, `departureAt: "now"`로 한 구간을 조회한다. 세 외부 요청은 동시에 시작하고 각 응답을 따로 검사한다.
3. 도보는 넓은 길 우선으로 시간과 거리, 교통비 0원을 표시한다. 대중교통은 가장 빠른 경로를 먼저 보여준다. 경로를 바꿔 시간·요금·환승을 확인한다. 택시 대기는 미정이 기본이며 바로 탑승, 5분, 10분, 15분 중 하나를 고르면 총시간과 차이를 계산한다. 통행료가 별도로 있거나 운임이 미확인이면 비용 차이를 단정하지 않는다.
4. 선택한 이동 방법을 기준으로 다른 수단에 드는 추가 시간과 비용 또는 절약할 시간과 비용을 비교한다. 적용 버튼을 누른 경우에만 반영한다. 등록된 일정은 즉시 다시 계산하고 편집 중인 일정은 작성 화면에 반영한다. 닫으면 변경하지 않는다. 새로고침 후에는 기존 조회 시간을 이용한 도착 예상을 보류한다. ‘다시 조회’를 누르면 저장한 검색어로 두 장소를 검색하고 각 장소 링크와 일치하는 후보를 확인해 새 좌표로 조회한다. 일치하지 않으면 다른 지점을 임의로 선택하지 않는다. 시연과 직접 입력 구간의 이동 방법 비교에서는 외부 조회를 하지 않는다.

직접 입력한 구간과 예시 체험은 기존 예시를 유지한다. 실제 조회 실패 시에는 예시로 바꾸지 않는다. 서버 설정은 웹앱 루트의 `.env.local`에서 관리한다. 키 값은 사용자만 직접 입력한다.

## 사용자 행동과 요청

모두 POST 방식으로 JSON 본문에 입력을 담는다. 검색어나 좌표가 주소에 남지 않게 한다. 모든 요청에는 화면에서 새로 만든 문자열 requestId를 넣고 응답에도 그대로 돌려준다. 아래 표의 출력은 성공 응답의 data 안에 들어간다. 각 항목의 상세 형식은 [공통 데이터 명세](data-model.md)를 따른다.

| 화면에서 하는 일 | 요청 주소 | 입력 | 출력 |
|---|---|---|---|
| 출발지·목적지·경유지 검색 | /api/v1/places/search | query 검색어 | places 장소(Place) 목록 |
| 두 장소 주변 카페·식당 검색 | /api/v1/places/search | query 없이 nearby 객체에 kind(카페 또는 식당), longitude, latitude | places 목록과 각 후보의 meters 거리 |
| 이동수단 비교 | /api/v1/routes/compare | origin과 destination 좌표, departureAt 출발 시각, modes 이동수단 목록, taxiWaitMinutes 대기 가정 또는 null | options 이동 후보(Route) 목록 |
| 고속버스 터미널 찾기 | /api/v1/terminals/search | query 터미널 이름 | terminals 터미널(Terminal) 목록 |
| 고속버스 시간표 찾기 | /api/v1/express/departures | fromTerminalId와 toTerminalId 터미널 ID, date 한국 날짜 YYYY-MM-DD | departures 고속버스 편(Departure) 목록 |

- 검색어는 앞뒤 공백을 제거한 뒤 한 글자 이상이어야 한다. 터미널 ID는 서로 다른 TAGO ID여야 한다. 목록은 첫 조회 결과를 담고 추가 결과가 있으면 data에 hasMore=true를 함께 표시한다. 전체 목록 탐색 방식은 실제 연동 전에 정한다.
- 한 번에 출발지에서 다음 장소까지 한 구간을 요청한다. 경유지가 없으면 한 구간, 하나면 두 구간이다. 뒤 구간의 출발 시각은 앞 구간 도착 시각에 체류 시간을 더해 구한다.
- 좌표는 경도·위도 숫자 쌍이다. modes에는 walk, transit, taxi 중 하나 이상을 중복 없이 넣는다. taxiWaitMinutes는 미입력 시 null, 사용자가 직접 입력하면 0~120 사이의 정수다. 0분은 바로 탈 수 있다고 가정한 경우다.
- 요청의 departureAt은 현재 `"now"`만 허용한다. 응답은 각 후보에 같은 요청 시작 시각을 기록하고, 조회 시각은 각 수단별로 기록한다. 한 수단만 재시도할 때는 해당 수단만 요청한다.

## 주변 추천

1. 개인 일정에서 ＋ 또는 다른 카페·식당 비교를 눌렀을 때만 실행한다. 앞 일정과 다음 장소를 기준으로 한다. 직접 입력한 이름은 정확히 일치하는 검색 결과가 하나뿐이고 더 볼 결과가 없을 때만 연결한다.
2. 두 지역에서 거리순으로 번갈아 고른다. 기존 방문지와 ID·좌표 중복을 거르고 우선 4곳, 가능한 후보가 3곳 미만이면 총 6곳까지 살펴본다. 한 번에 2곳씩 확인한다.
3. 앞뒤 두 구간은 도보가 5분 이내면 그대로 쓰고 그 외에는 대중교통과 비교한다. 두 수단 중 확인된 가장 빠른 경로를 쓴다. 두 구간을 모두 확인한 장소만 비교한다. 조회 중 같은 요청은 공유하며 창을 닫으면 취소한다.
4. 도착 예상과 마지막 고정 약속까지 계산에 필요한 기존 구간도 확인한다. 대체 전의 이동 시간만 미확인이면 비교 차이를 표시하지 않는다. 시계 변화는 추가 요청 없이 다시 계산한다.

## 한 구간 비교 예시

아래 좌표와 결과는 화면 테스트용이다. 13시 20분에 출발 가능하고 택시가 오기까지 5분 걸린다고 사용자가 가정했다.

**화면이 보내는 요청**

```json
{
  "requestId":"compare-7",
  "origin":{"longitude":126.97,"latitude":37.55},
  "destination":{"longitude":127.00,"latitude":37.56},
  "departureAt":"now",
  "modes":["walk","transit","taxi"],"taxiWaitMinutes":5
}
```

**서버가 돌려주는 예시 응답**

```json
{
  "requestId":"compare-7","status":"ok","source":"mock","issues":[],
  "data":{"options":[
    {
      "id":"walk-1","mode":"walk","source":"mock","provider":"kakao-map",
      "departureAt":"2026-12-28T13:20:00+09:00","fetchedAt":null,
      "durationSeconds":1801,"durationMinutes":31,"waitMinutes":null,"totalMinutes":31,
      "walkMinutes":31,"transfers":0,"distanceMeters":2050,
      "fareWon":0,"tollWon":null,"steps":[]
    },
    {
      "id":"transit-1","mode":"transit","source":"mock","provider":"kakao-map",
      "departureAt":"2026-12-28T13:20:00+09:00","fetchedAt":null,
      "durationSeconds":1200,"durationMinutes":20,"waitMinutes":null,"totalMinutes":20,
      "walkMinutes":5,"transfers":1,"distanceMeters":4200,
      "fareWon":1550,"tollWon":null,"steps":["예시 버스","예시 전철"]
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
도보 31분 · 0원 / 대중교통 20분 · 1,550원 / 택시 17분 · 약 9,500원(대기 5분 가정 포함). 대중교통을 기준으로 걸으면 11분 더 걸리고 1,550원을 절약한다. 택시로 약 3분 단축, 약 7,950원 추가. 대기를 입력하지 않았다면 택시는 ‘주행 12분 · 대기 미확인’으로 보여주고 시간 단축과 도착 시각 계산은 보류한다.

## 응답이 비거나 실패할 때

source는 예시 mock 또는 실제 조회 live다. 오류가 나도 실제 조회를 예시로 몰래 바꾸지 않는다. issues는 문제 목록이고 각 항목에 대상 target, 사유 code, 화면용 message, 재시도 가능 여부 retryable을 넣는다.

| HTTP 번호와 status | 의미 | 화면 처리 |
|---|---|---|
| 200 ok | 정상 조회. 경로가 없으면 해당 수단의 후보가 없음 | 해당 수단에 경로 없음 안내. 다른 수단은 유지 |
| 200 partial | 요청한 수단 중 일부 조회 실패 | 성공 후보 유지, 실패한 수단만 재시도. 성공한 수단끼리만 비교 |
| 400 error | INVALID_INPUT | 잘못된 입력 수정 |
| 429 error | RATE_LIMIT | 연속 요청을 멈추고 잠시 뒤 재시도 |
| 502 / 503 / 504 error | 각각 UPSTREAM_ERROR / UNAVAILABLE / TIMEOUT | 업체 응답 이상, 연동 설정 미완료, 지연을 구분한다. 기존 일정 유지, 직접 입력 제공 |

```json
{
  "requestId":"compare-8","status":"error","source":"live","data":null,
  "issues":[{"target":"taxi","code":"TIMEOUT","message":"택시 예상 시간을 가져오지 못했어요.","retryable":true}]
}
```

위 예시는 택시만 요청한 경우다. 요청한 수단이 모두 실패하면 첫 수단의 HTTP 상태와 수단별 issues를 반환한다. 세 수단을 요청하고 택시만 실패했다면 partial로 도보와 대중교통 후보를 함께 보낸다. 외부 인증 정보는 서버의 .env.local에서만 읽는다. 키, 인증 헤더, 원본 오류, 전체 요청 내용은 화면·기록·Git에 남기지 않는다.

## 버튼과 화면 확인 기준

1. PC와 모바일에서 한 번에 한 화면만 보여준다. 뒤로 가기, 경유지 추가·삭제, 휠·숫자 입력은 화면이 처리한다. 입력할 때마다 경로를 재조회하지 않는다.
2. 장소 선택 후 비교를 누르면 해당 구간을 조회한다. 구간을 바꾸거나 화면을 닫으면 요청을 취소하고 일치하지 않는 requestId의 응답을 무시한다.
3. 대기나 경로를 고르는 동안에는 기존 후보로 미리 계산한다. 경로가 없으면 해당 수단만 조회 불가로 표시한다. 결과를 예시나 직선거리로 대신하지 않는다.
4. 장소가 바뀐 구간은 이전 조회값을 사용하지 않는다. 새 조회값도 직접 적용해야 일정에 반영된다.
5. 같은 예시로 PC와 모바일에서 표시값, 조회 중 상태, 결과 없음, 한쪽 실패, 느린 응답, 승인·취소를 확인한다. 최초 범위에는 계정 저장이나 기기 간 동기화를 가정하지 않는다.
