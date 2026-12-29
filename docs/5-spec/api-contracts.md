# 01. 외부 API 명세서 · 장소, 도보, 대중교통, 택시, 고속버스

**어디에서 무슨 정보를 받을 수 있을까?** 사용자가 장소를 고르면 좌표를 구하고, 같은 구간을 도보·대중교통·택시로 각각 조회한다. 이미 정해진 고속버스 시각은 약속을 지키기 위한 마감 기준으로 쓴다.

18조 슬슬 · V2 · V3 · [02 공통 데이터](data-model.md) · [03 화면과 서버](internal-api.md)

2026-12-29 기준. V2와 V3에서 카카오맵으로 장소와 주변 카페·식당을 검색하고 도보와 대중교통 경로를 찾는다. 카카오모빌리티 자동차 길찾기로 택시 주행 시간과 요금을 예상한다. 두 서비스 모두 서버의 `KAKAO_REST_API_KEY`를 사용한다. 이번 버전에서 티맵·고속버스 시간표·미래 운행 정보는 제외한다. 아래 관련 항목은 참고 설계다. V1은 변경하지 않는다.

## 한 구간을 비교하는 기준

1. 출발지와 도착지를 모두 검색해 고른 뒤 비교 화면을 열면, 두 서비스에 같은 WGS84 좌표를 보낸다. 화면에서 택시 대기나 대중교통 후보만 바꿀 때는 재호출하지 않는다.
2. 두 서비스가 반환한 시간은 조회 시점 기준이다. 카카오맵 공개 대중교통 API에는 미래 출발 시각 지정 항목이 없다. 버스 실시간 도착, 배차 대기나 승차권 예약을 보장하지 않는다.
3. 도보는 넓은 길 우선으로 탐색한다. 전체 도보 경로를 하나의 이동 방법으로 사용하고, 대중교통에 포함된 도보와 구분한다. 별도 교통비는 0원으로 계산한다.
4. 대중교통은 총 소요 초가 짧은 순으로 정렬한다. 같은 시간이면 응답 순서를 유지한다. 사용자가 다른 경로를 고르면 그 경로의 시간·요금·환승 정보를 함께 바꾼다. 택시는 주행 시간과 사용자가 선택한 대기를 합한다.
5. [카카오맵 이용 안내](https://devtalk.kakao.com/t/faq-api/153591)와 [카카오모빌리티 좌표 이용 안내](https://devtalk.kakao.com/t/fairmeet/152280)에 따라 현재 화면에 필요한 정보만 사용한다. 기기에 조회 좌표, 주소, 이동 시간, 운임이나 비교 결과를 저장해 재사용하지 않는다. 사용자가 입력한 일정과 검색어는 별도로 관리한다. 카카오맵 검색 결과를 티맵으로 전송하지 않는다.

## 요청할 정보와 읽을 항목

| 용도와 공식 문서 | 요청 | 응답에서 확인할 값 |
|---|---|---|
| [카카오맵 장소 검색](https://developers.kakao.com/docs/ko/kakaomap/rest-api) | GET `https://dapi.kakao.com/v2/local/search/keyword.json` · 검색어 `query`, 개수 `size`, 서버의 Authorization 헤더 | `documents[]` 안의 `id`, `place_name`, `road_address_name`, `address_name`, `x` 경도와 `y` 위도 문자열 |
| [카카오맵 주변 카페·식당](https://developers.kakao.com/docs/ko/kakaomap/rest-api) | GET `https://dapi.kakao.com/v2/local/search/category.json` · `category_group_code` CE7(카페) 또는 FD6(음식점), x 경도, y 위도, 반경 500m, 거리순, 최대 15개 | 장소 필드와 distance, category_group_code, category_name을 검사한다. 식당에서 카페·간식·제과·술집 등을 거른다. 상세 링크는 `https://place.map.kakao.com/{id}`로 열고 평점과 리뷰는 가져오지 않는다. |
| [카카오맵 도보 경로 조회](https://developers.kakao.com/docs/ko/kakaomap/rest-api) | GET `https://dapi.kakao.com/v2/routing/walk` · `start_x`, `start_y`, `end_x`, `end_y` 경도·위도, `input_coord=WGS84`, `route_mode=BROAD_FIRST` | `status=OK`이면 `route.properties.totalTime` 초, `totalDistance` m. 단일 경로이므로 `routes[]`를 읽지 않는다. |
| [카카오맵 대중교통 경로 조회](https://developers.kakao.com/docs/ko/kakaomap/rest-api) | GET `https://dapi.kakao.com/v2/routing/publictraffic` · `start_x`, `start_y`, `end_x`, `end_y` 순으로 경도·위도, `input_coord=WGS84` | `status=OK`이면 `routes[].properties`의 `totalTime` 초, `totalDistance` m, `transfers` 횟수, `fare.value` 원. `steps[].properties`에서 `type`, `time`, `vehicles[].name` 확인 |
| [카카오모빌리티 자동차 길찾기](https://developers.kakaomobility.com/guide/navi-api/directions)로 택시 예상 | GET `https://apis-navi.kakaomobility.com/v1/directions` · 서버의 Authorization 헤더, `origin`, `destination`은 각각 경도,위도 순서의 문자열. 요약 요청은 `summary=true` | `routes[]`에서 `result_code=0`인 경로별로 `summary.duration` 초, `summary.distance` m, `summary.fare.taxi` 예상 원, `summary.fare.toll` 통행료 원 |
| [카카오모빌리티 미래 운행 정보](https://developers.kakaomobility.com/guide/navi-api/future) | GET `https://apis-navi.kakaomobility.com/v1/future/directions` · 동일한 출발지·목적지와 미래 출발 시각 `departure_time`(YYYYMMDDHHmm) | 같은 요약 항목을 사용한다. 실제 이용 권한, 시간대 처리와 응답은 연동 전에 확인한다. |
| [국토교통부 TAGO 고속버스](https://www.data.go.kr/data/15098522/openapi.do) | GET `https://apis.data.go.kr/1613000/ExpBusInfo/GetExpBusTrminlList`에 `terminalNm`을 전달한다. 같은 기본 경로의 `GetStrtpntAlocFndExpbusInfo`에 `depTerminalId`, `arrTerminalId`, `depPlandTime`(YYYYMMDD)을 전달한다. 공통으로 서버에서 `serviceKey`와 `_type=json`을 설정한다. | `response.header.resultCode` 확인 후 `response.body.items.item`에서 터미널 ID·이름 또는 출발·도착 시각, 등급, 요금을 읽는다. 실제 응답 검증 전이다. [공개 명세 원본](tago-expbus.swagger.json) |

## 서비스별 변환 방법

| 구분 | 서버가 확인할 내용 | 사용자가 보게 될 결과 |
|---|---|---|
| 장소 | [키워드 검색](https://developers.kakao.com/docs/ko/local/dev-guide)의 경도·위도를 숫자로 변환하고 범위를 검사한다. 도로명 주소가 비면 지번 주소를 쓴다. | 이름과 주소가 있는 후보 목록. 터미널·주차장 등 유사 후보 중 사용자가 고른다. |
| 도보 | 전체 초를 한 번만 분으로 올린다. 구간별 시간을 중복 합산하지 않는다. `SAME_POINT`, `START_LINK_NOT_FOUND`, `END_LINK_NOT_FOUND`, `TOO_FAR_AWAY`, `TOO_MANY_SEARCH_LINK`, `ROUTE_RESULT_NOT_FOUND`는 도보 경로 없음으로 처리한다. | 총 도보 시간, 도착 예상, 거리, 교통비 0원. 경로가 없으면 다른 수단만 비교한다. |
| 대중교통 | `WALKING` 구간의 시간을 초 단위로 더한 뒤 한 번만 분으로 올린다. 도보 정보가 없으면 미확인이다. `fare.value`가 비어 있으면 임의로 최저 운임을 쓰지 않는다. `NO_RESULTS`, `STARTNODES_NULL`, `ENDNODES_NULL`은 경로 없음으로 처리한다. | 총시간, 그중 도보 시간, 환승 횟수, 노선 순서와 예상 요금. 도보를 다시 더하지 않는다. |
| 택시 | 카카오 REST API 키를 서버에서만 사용한다. 주행 시간에 택시 도착까지의 대기 시간을 임의로 포함하지 않는다. 통행료는 별도로 보존하고 포함 관계가 확인되기 전에는 중복 합산하지 않는다. | 주행 예상, 예상 택시비, 별도 통행료 정보. 배차·예약·확정 운임 기능은 범위 밖이다. |
| 고속버스 | 터미널 목록의 `terminalId`, `terminalNm` 확인 후 배차 목록의 `depPlandTime`, `arrPlandTime`(YYYYMMDDHHmm), `gradeNm`, `charge`, `routeId`를 읽는다. 한 건과 여러 건을 목록으로 통일한다. | 날짜와 터미널을 확인하고 이용할 편을 선택한다. 승차권이 있으면 사용자가 입력한 시각을 우선한다. |

## 같은 구간으로 비교하는 가상 응답

변환 테스트용으로 필요한 필드만 발췌한 예시다. 아래 값은 실제 운행 정보가 아니다. 공식 문서의 전체 응답과 구별한다.

**카카오맵 도보** — 1,801초는 올림해 31분이다.

```json
{"status":"OK","route":{"properties":{"totalTime":1801,"totalDistance":2050}}}
```

**카카오맵 대중교통** — 1,200초 중 도보가 300초이므로 총 20분이다.

```json
{"status":"OK","routes":[{"properties":{"type":"BUS_AND_SUBWAY","totalTime":1200,"transfers":1,"totalDistance":4200,"fare":{"value":1550}},"steps":[{"properties":{"type":"WALKING","time":300}},{"properties":{"type":"BUS","time":420,"vehicles":[{"name":"예시 버스"}]}},{"properties":{"type":"SUBWAY","time":480,"vehicles":[{"name":"예시 전철"}]}}]}]}
```

**카카오모빌리티** — 720초는 주행 12분이다. 대기 5분을 사용자가 별도로 입력한 경우에만 합계 17분으로 비교한다.

```json
{"routes":[{"result_code":0,"summary":{"duration":720,"distance":3900,"fare":{"taxi":9500,"toll":0}}}]}
```

## 통신과 오류 처리

- 카카오 두 서비스는 서버에서 `Authorization: KakaoAK <REST_API_KEY>`, 향후 TAGO는 쿼리의 `serviceKey`를 사용한다. 인증값은 사용자 관리 환경변수에서만 읽는다. TAGO 인증키는 이중 인코딩에 유의한다. 요청 주소 전체나 원문 오류를 기록하지 않는다.
- HTTP 상태와 본문 성공 여부를 모두 검사한다. TAGO는 공개 명세의 header와 body가 실응답에서 response로 감싸지는지 확인한 뒤 변환한다. 인증 실패와 검색 결과 0건을 구분한다. 한 수단의 조회가 실패해도 성공한 경로를 남긴다.
- 조회는 사용자 요청에 한정한다. 현재 비교 화면에서 선택을 적용하기 전에는 원래 일정을 유지한다. 구간 변경·닫기 시 이전 응답을 버린다. [쿼터](https://developers.kakao.com/docs/ko/getting-started/quota) 초과 시 자동 재시도하지 않는다.

## 개발 순서

1. 공식 규격에 맞는 가상 응답을 서비스별로 준비한다. 예시 값에는 실제 키나 실제 사용자 위치를 넣지 않는다.
2. 화면에서 선택한 장소를 순서대로 저장한다. 장소가 N개라면 이동 구간은 N−1개다. 직행은 한 구간으로 계산한다. 카카오 장소 ID와 TAGO 터미널 ID는 별개이므로 사용자가 터미널을 확인하게 한다.
3. 서버에서 업체별 응답을 공통 형태로 변환한다. 경도와 위도의 순서를 검사하고, 총 이동 초를 분으로 올림한다. 포함된 도보 시간은 중복 합산하지 않는다. 요금 누락은 무료와 구분한다.
4. 같은 변환 과정으로 예시와 실제 응답을 검증한다. 예시·직선거리 예상·경로 조회 예상을 구분해 표시한다. 키는 서버에서만 읽고 인증 헤더와 전체 요청 주소를 기록하지 않는다.
5. 결과 없음, 한 건, 여러 건, 잘못된 좌표, 경로 없음, 인증 실패, 호출 한도 초과, 응답 지연에 대한 검사를 준비한다. 실패해도 기존 확정 일정은 유지한다.
