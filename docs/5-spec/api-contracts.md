# 01. 외부 API 명세서 · 장소, 대중교통, 택시, 고속버스

**어디에서 무슨 정보를 받을 수 있을까?** 사용자가 장소를 고르면 좌표를 구하고, 같은 구간을 대중교통과 택시로 각각 조회한다. 이미 정해진 고속버스 시각은 약속을 지키기 위한 마감 기준으로 쓴다.

18조 슬슬 · 검토 초안 0.1 · [02 공통 데이터](data-model.md) · [03 화면과 서버](internal-api.md)

2026-12-28 공식 문서 확인. V2 구현 보류. 카카오 장소 검색만 별도 도구에서 실조회에 성공했다. 티맵은 이전 요청이 403으로 거절됐고 당시 앱 키 입력란에 URL이 있었다. 올바른 앱 키와 상품 연결 여부를 확인해야 한다. 택시와 TAGO는 문서 검토 단계다. 아래 규격은 V1 웹앱에 연결되지 않았다.

## 요청할 정보와 읽을 항목

| 용도와 공식 문서 | 요청 | 응답에서 확인할 값 |
|---|---|---|
| [카카오맵 장소 검색](https://developers.kakao.com/docs/ko/kakaomap/rest-api) | GET `https://dapi.kakao.com/v2/local/search/keyword.json` · 검색어 `query`, 개수 `size`, 서버의 Authorization 헤더 | `documents[]` 안의 `id`, `place_name`, `road_address_name`, `address_name`, `x` 경도와 `y` 위도 문자열 |
| [티맵 대중교통 상세](https://transit.tmapmobility.com/docs/routes) | POST `https://apis.openapi.sk.com/transit/routes` · 서버의 appKey 헤더, JSON 본문의 `startX/startY/endX/endY` 경도·위도 문자열, `count` 정수 | `metaData.plan.itineraries[]` 안의 `totalTime`, `totalWalkTime`은 초, `transferCount`는 횟수, `fare.regular.totalFare`는 요금, `legs[]`는 세부 경로 |
| [카카오모빌리티 자동차 길찾기](https://developers.kakaomobility.com/guide/navi-api/directions)로 택시 예상 | GET `https://apis-navi.kakaomobility.com/v1/directions` · 서버의 Authorization 헤더, `origin`, `destination`은 각각 경도,위도 순서의 문자열. 요약 요청은 `summary=true` | `routes[]`에서 `result_code=0`인 경로별로 `summary.duration` 초, `summary.distance` m, `summary.fare.taxi` 예상 원, `summary.fare.toll` 통행료 원 |
| [카카오모빌리티 미래 운행 정보](https://developers.kakaomobility.com/guide/navi-api/future) | GET `https://apis-navi.kakaomobility.com/v1/future/directions` · 동일한 출발지·목적지와 미래 출발 시각 `departure_time`(YYYYMMDDHHmm) | 같은 요약 항목을 사용한다. 실제 이용 권한, 시간대 처리와 응답은 연동 전에 확인한다. |
| [국토교통부 TAGO 고속버스](https://www.data.go.kr/data/15098522/openapi.do) | GET `https://apis.data.go.kr/1613000/ExpBusInfo/GetExpBusTrminlList`에 `terminalNm`을 전달한다. 같은 기본 경로의 `GetStrtpntAlocFndExpbusInfo`에 `depTerminalId`, `arrTerminalId`, `depPlandTime`(YYYYMMDD)을 전달한다. 공통으로 서버에서 `serviceKey`와 `_type=json`을 설정한다. | `response.header.resultCode` 확인 후 `response.body.items.item`에서 터미널 ID·이름 또는 출발·도착 시각, 등급, 요금을 읽는다. 실제 응답 검증 전이다. [공개 명세 원본](tago-expbus.swagger.json) |

## 서비스별 변환 방법

| 구분 | 서버가 확인할 내용 | 사용자가 보게 될 결과 |
|---|---|---|
| 장소 | [키워드 검색](https://developers.kakao.com/docs/ko/local/dev-guide)의 경도·위도를 숫자로 변환하고 범위를 검사한다. 도로명 주소가 비면 지번 주소를 쓴다. | 이름과 주소가 있는 후보 목록. 터미널·주차장 등 유사 후보 중 사용자가 고른다. |
| 대중교통 | 요청은 JSON, 좌표는 WGS84. 필요 시 `searchDttm`을 YYYYMMDDHHmm으로 전달한다. 운행 여부와 시간대 지원을 확인한다. `totalDistance`는 m. 각 후보의 시간과 요금은 같은 후보에서 읽는다. | 총시간, 그중 도보 시간, 환승 횟수, 노선 순서와 예상 요금. 도보를 다시 더하지 않는다. |
| 택시 | 카카오 REST API 키를 서버에서만 사용한다. 주행 시간에 택시 도착까지의 대기 시간을 임의로 포함하지 않는다. 통행료는 별도로 보존하고 포함 관계가 확인되기 전에는 중복 합산하지 않는다. | 주행 예상, 예상 택시비, 별도 통행료 정보. 배차·예약·확정 운임 기능은 범위 밖이다. |
| 고속버스 | 터미널 목록의 `terminalId`, `terminalNm` 확인 후 배차 목록의 `depPlandTime`, `arrPlandTime`(YYYYMMDDHHmm), `gradeNm`, `charge`, `routeId`를 읽는다. 한 건과 여러 건을 목록으로 통일한다. | 날짜와 터미널을 확인하고 이용할 편을 선택한다. 승차권이 있으면 사용자가 입력한 시각을 우선한다. |

## 같은 구간으로 비교하는 가상 응답

변환 테스트용으로 필요한 필드만 발췌한 예시다. 아래 값은 실제 운행 정보가 아니다. 공식 문서의 전체 응답과 구별한다.

**티맵** — 1,200초 중 도보가 300초이므로 총 20분이다.

```json
{"metaData":{"plan":{"itineraries":[{"totalTime":1200,"totalWalkTime":300,"transferCount":1,"totalDistance":4200,"fare":{"regular":{"totalFare":1550}},"legs":[{"mode":"SUBWAY","route":"예시 노선"}]}]}}}
```

**카카오모빌리티** — 720초는 주행 12분이다. 대기 5분을 사용자가 별도로 입력한 경우에만 합계 17분으로 비교한다.

```json
{"routes":[{"result_code":0,"summary":{"duration":720,"distance":3900,"fare":{"taxi":9500,"toll":0}}}]}
```

## 통신과 오류 처리

- 카카오 두 서비스는 서버에서 `Authorization: KakaoAK <REST_API_KEY>`, 티맵은 `appKey`, TAGO는 쿼리의 `serviceKey`를 사용한다. 인증값은 사용자 관리 환경변수에서만 읽는다. TAGO 인증키는 이중 인코딩에 유의한다. 요청 주소 전체나 원문 오류를 기록하지 않는다.
- HTTP 상태와 본문 성공 여부를 모두 검사한다. TAGO는 공개 명세의 header와 body가 실응답에서 response로 감싸지는지 확인한 뒤 변환한다. 인증 실패와 검색 결과 0건을 구분한다. 한 공급자가 실패해도 성공한 경로를 남긴다.
- 상세 길찾기는 장소·출발 시각이 결정된 뒤에만 요청한다. 휠을 움직이는 동안에는 기존 결과로 계산한다. 출발 예정 시각이 바뀐 구간은 확정 전에 재검사하고 결과가 달라지면 다시 보여준다. 요금·한도와 서비스 간 데이터 결합·저장 조건은 실제 연결 전 다시 검토한다.

## 개발 순서

1. 공식 규격에 맞는 가상 응답을 서비스별로 준비한다. 예시 값에는 실제 키나 실제 사용자 위치를 넣지 않는다.
2. 화면에서 선택한 장소를 순서대로 저장한다. 장소가 N개라면 이동 구간은 N−1개다. 직행은 한 구간으로 계산한다. 카카오 장소 ID와 TAGO 터미널 ID는 별개이므로 사용자가 터미널을 확인하게 한다.
3. 서버에서 업체별 응답을 공통 형태로 변환한다. 경도와 위도의 순서를 검사하고, 총 이동 초를 분으로 올림한다. 포함된 도보 시간은 중복 합산하지 않는다. 요금 누락은 무료와 구분한다.
4. 같은 변환 과정으로 예시와 실제 응답을 검증한다. 예시·직선거리 예상·경로 조회 예상을 구분해 표시한다. 키는 서버에서만 읽고 인증 헤더와 전체 요청 주소를 기록하지 않는다.
5. 결과 없음, 한 건, 여러 건, 잘못된 좌표, 경로 없음, 인증 실패, 호출 한도 초과, 응답 지연에 대한 검사를 준비한다. 실패해도 기존 확정 일정은 유지한다.
