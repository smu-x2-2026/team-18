# 기술 선택 기록

## 슬슬에서 목적지까지 가는 방법과 시간 찾기

2026-12-29 선택 갱신. 후보별 참고 정보는 12월 28일 조사 기준이며, 실제 앱별 사용량은 각 서비스의 관리 화면에서 확인한다.

**카카오맵으로 장소 검색과 도보·대중교통, 카카오모빌리티로 택시 예상을 조회한다.** 티맵은 보류한다. 고속버스 시각은 직접 입력하고, 시간표 자동 조회는 TAGO로 검토한다.

| 서비스 | 웹앱에서 가져올 수 있는 정보 | 무료 범위 | 신청 절차와 승인 기간 |
|---|---|---|---|
| 네이버 지도 | [Directions 5](https://api.ncloud-docs.com/docs/application-maps-directions5)는 자동차 경로·시간·거리·통행료를 제공한다. 이 상품으로 버스와 지하철 경로를 받는 기능은 미확인이다. | [대표 계정 하나에 월 60,000건](https://m.ncloud.com/charge/price/ko). 신규 Maps 상품 기준 | [클라우드에서 앱 등록](https://guide.ncloud-docs.com/docs/application-maps-app-vpc/) 후 인증 정보 확인. 기간 미확인 |
| 카카오맵·카카오모빌리티 | [카카오맵 장소 검색과 버스·지하철·도보 경로](https://developers.kakao.com/docs/ko/kakaomap/rest-api), [자동차 경로와 택시 예상](https://developers.kakaomobility.com/guide/navi-api/directions) | [일일 쿼터](https://developers.kakao.com/docs/ko/getting-started/quota) 기준 키워드 검색 100,000건, 도보와 대중교통 각각 1,000건, 자동차 10,000건. 앱별 적용 여부와 월 한도 확인 | 기존 앱의 서버용 REST 키로 두 서비스를 사용한다. 대중교통 출발 시각 지정은 지원하지 않는다. |
| 티맵 | [대중교통 상세 경로](https://transit.tmapmobility.com/docs/routes)에서 버스·지하철·도보 구간, 총 시간, 환승 횟수, 요금, 고속·시외버스 구분을 제공한다. | [무료 체험](https://transit.tmapmobility.com/) 상세 일 10건, 요약 일 10건. 별도 한도 | [가입 후 앱 키 발급](https://transit.tmapmobility.com/guide/procedure). 기간 미확인 |
| 구글 지도 | [대중교통 경로](https://developers.google.com/maps/documentation/routes/transit-route)는 출발 또는 도착 시각을 지정할 수 있다. 중간 경유지는 지원하지 않아 구간별로 요청한다. 국내 예시 구간의 실제 응답은 미확인이다. | [Compute Routes Essentials 월 10,000건](https://developers.google.com/maps/billing-and-pricing/pricing). 요청 옵션별 요금 등급이 다르므로 모든 조회에 같은 한도를 적용하지 않는다. | 일반 사용은 [결제 계정과 인증 설정](https://developers.google.com/maps/documentation/routes/usage-and-billing)이 필요하다. 기간 미확인 |
| ODsay | [대중교통 길찾기](https://lab.odsay.com/guide/releaseReference)에서 버스·지하철·도보 구간과 총시간, 도시간 이동을 조회한다. [출발 시각에 따른 대기시간 반영 한계](https://lab.odsay.com/community/boardView?seq=706)가 있다. | [Basic 하루 30건, 기간 제한 없음](https://lab.odsay.com/community/noticeView?seq=370). 2026년 8월 20일 변경 | 앱 등록과 [서버 IP 인증](https://lab.odsay.com/community/boardView?seq=716) 필요. 승인 기간 미확인 |
| 공공데이터포털 TAGO | [고속버스](https://www.data.go.kr/data/15098522/openapi.do)는 출발·도착 터미널과 날짜로 시간·등급·요금을 조회한다. [시외버스](https://www.data.go.kr/data/15098541/openapi.do)와 [정류소 버스 도착](https://www.data.go.kr/data/15098530/openapi.do)은 별도 서비스다. | 고속버스정보 무료, 개발계정 신청 가능 트래픽 10,000건. 다른 서비스는 각각 확인 | 고속버스정보 개발·운영 자동승인. 실제 사용 가능 시점은 미확인 |

## 첫 시연과 배포에서의 선택

1. 카카오맵에서 출발지와 목적지 이름을 검색하고 사용자가 정확한 지점을 고르면 좌표를 얻는다.
2. 같은 구간의 카카오맵 도보·대중교통과 카카오모빌리티 택시 예상을 조회한다. 두 서비스 모두 현재 요청 기준으로 비교한다. 택시 대기는 사용자가 직접 정한다.
3. 고속버스 시간표 자동 입력이 필요해지면 TAGO에서 날짜와 터미널 쌍으로 조회하고 사용자가 탑승할 편을 고른다. 이미 예매한 경우 승차권 시각을 우선한다. 조회가 실패하면 직접 입력한다. 조회 결과로 좌석이나 예약 가능 여부를 확정하지 않는다.
4. 슬슬은 출발 시각에서 승차 준비 시간, 이동 시간, 식사와 카페 시간을 빼서 여유 시간을 계산한다. 시각이 바뀌어도 사용자 승인 없이 확정 일정을 바꾸지 않는다.

### 티맵과 ODsay는 보류

카카오맵 공개 대중교통 API가 기존 키로 동작해 별도 인증이 필요 없다. [카카오맵 FAQ](https://devtalk.kakao.com/t/faq-api/153591)에 따라 검색 결과를 타사 입력값으로 보내지 않는다. 독립적인 장소 데이터와 다른 출발 시각 조건이 필요해지면 후보를 다시 검토한다.

### 서울에서 청주까지 가는 예시

버스 출발 15:30 → 승차 준비 10분 → 터미널 도착 목표 15:20. 13:15 기준 125분에서 이동 45분, 식사 45분, 카페 30분을 빼면 5분이 남는다. 카페를 15분으로 줄이면 최대 20분이다. 예시 시각과 이동 시간은 실제 운행 조회값이 아니다. 같은 건물 안 카페에서 승차장까지 걷는 시간과 승차 준비 시간이 겹치지 않게 구분한다.

## 시연에서 확인할 점

헬스장 → 식당 → 카페 → 터미널은 세 구간이다. 세 구간을 한 번씩 비교하면 장소 검색 외에 도보 3회, 대중교통 3회, 자동차 3회를 요청한다. 각 구간을 열 때만 조회하며 선택한 대기 시간과 경로는 화면에서 다시 계산한다. 앞 구간이 길어져도 뒤 구간의 시간을 미래 교통 예측으로 간주하지 않는다.

| 영역 | 고른 것 | 후보(버린 것) | 고른 이유·버린 이유(써 본 근거) | 막힌 점과 해결 |
|---|---|---|---|---|
| DB·인증 |  |  |  |  |
| 배포 |  |  |  |  |
| LLM API |  |  |  |  |
