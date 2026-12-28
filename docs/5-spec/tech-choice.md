# 기술 선택 기록

## 슬슬에서 목적지까지 가는 방법과 시간 찾기

2026-12-28 공식 문서 기준. 가입·키 발급·실제 경로 호출 전의 비교다. 무료량은 기능별 기준이다. 자동승인도 인증키가 실제로 작동하기까지 걸리는 시간을 보장하지 않는다.

**추천 조합은 카카오맵으로 장소 검색, 티맵으로 시내 경로 확인, 국토교통부 TAGO로 고속버스 시간표 조회다.** 첫 시연에서는 고속버스 출발 시각을 직접 입력할 수 있게 해 둔다.

| 서비스 | 웹앱에서 가져올 수 있는 정보 | 무료 범위 | 신청 절차와 승인 기간 |
|---|---|---|---|
| 네이버 지도 | [Directions 5](https://api.ncloud-docs.com/docs/application-maps-directions5)는 자동차 경로·시간·거리·통행료를 제공한다. 이 상품으로 버스와 지하철 경로를 받는 기능은 미확인이다. | [대표 계정 하나에 월 60,000건](https://m.ncloud.com/charge/price/ko). 신규 Maps 상품 기준 | [클라우드에서 앱 등록](https://guide.ncloud-docs.com/docs/application-maps-app-vpc/) 후 인증 정보 확인. 기간 미확인 |
| 카카오맵·카카오모빌리티 | [이름으로 장소와 좌표 검색](https://developers.kakao.com/docs/ko/kakaomap/rest-api), [자동차 경로와 미래 출발 예상](https://developers.kakaomobility.com/guide/navi-api/start). 해당 문서에서 버스·지하철 통합 경로는 미확인이다. | [키워드 검색 일 100,000건](https://developers.kakao.com/docs/ko/getting-started/quota), 전체 API 월 한도도 적용. [자동차 길찾기 일 10,000건](https://developers.kakaomobility.com/price/) | 앱 등록 후 [카카오맵 사용 설정](https://developers.kakao.com/docs/ko/kakaomap/common). 지도 무료량은 계정의 첫 활성화 앱 기준. 기간 미확인 |
| 티맵 | [대중교통 상세 경로](https://transit.tmapmobility.com/docs/routes)에서 버스·지하철·도보 구간, 총 시간, 환승 횟수, 요금, 고속·시외버스 구분을 제공한다. | [무료 체험](https://transit.tmapmobility.com/) 상세 일 10건, 요약 일 10건. 별도 한도 | [가입 후 앱 키 발급](https://transit.tmapmobility.com/guide/procedure). 기간 미확인 |
| 구글 지도 | [대중교통 경로](https://developers.google.com/maps/documentation/routes/transit-route)는 출발 또는 도착 시각을 지정할 수 있다. 중간 경유지는 지원하지 않아 구간별로 요청한다. 국내 예시 구간의 실제 응답은 미확인이다. | [Compute Routes Essentials 월 10,000건](https://developers.google.com/maps/billing-and-pricing/pricing). 요청 옵션별 요금 등급이 다르므로 모든 조회에 같은 한도를 적용하지 않는다. | 일반 사용은 [결제 계정과 인증 설정](https://developers.google.com/maps/documentation/routes/usage-and-billing)이 필요하다. 기간 미확인 |
| ODsay | [대중교통 길찾기](https://lab.odsay.com/guide/releaseReference)에서 버스·지하철·도보 구간과 총시간, 도시간 이동을 조회한다. [출발 시각에 따른 대기시간 반영 한계](https://lab.odsay.com/community/boardView?seq=706)가 있다. | [Basic 하루 30건, 기간 제한 없음](https://lab.odsay.com/community/noticeView?seq=370). 2026년 8월 20일 변경 | 앱 등록과 [서버 IP 인증](https://lab.odsay.com/community/boardView?seq=716) 필요. 승인 기간 미확인 |
| 공공데이터포털 TAGO | [고속버스](https://www.data.go.kr/data/15098522/openapi.do)는 출발·도착 터미널과 날짜로 시간·등급·요금을 조회한다. [시외버스](https://www.data.go.kr/data/15098541/openapi.do)와 [정류소 버스 도착](https://www.data.go.kr/data/15098530/openapi.do)은 별도 서비스다. | 고속버스정보 무료, 개발계정 신청 가능 트래픽 10,000건. 다른 서비스는 각각 확인 | 고속버스정보 개발·운영 자동승인. 실제 사용 가능 시점은 미확인 |

## 첫 시연과 배포에서의 선택

1. 카카오맵에서 출발지와 목적지 이름을 검색하고 사용자가 정확한 지점을 고르면 좌표를 얻는다.
2. 티맵에서 두 지점 사이의 이동 방법과 소요 시간을 확인한다. 두 서비스를 함께 쓰기 전에 각 서비스의 표시·저장 조건을 확인한다.
3. 고속버스 시간표 자동 입력이 필요해지면 TAGO에서 날짜와 터미널 쌍으로 조회하고 사용자가 탑승할 편을 고른다. 이미 예매한 경우 승차권 시각을 우선한다. 조회가 실패하면 직접 입력한다. 조회 결과로 좌석이나 예약 가능 여부를 확정하지 않는다.
4. 슬슬은 출발 시각에서 승차 준비 시간, 이동 시간, 식사와 카페 시간을 빼서 여유 시간을 계산한다. 시각이 바뀌어도 사용자 승인 없이 확정 일정을 바꾸지 않는다.

### 왜 ODsay를 대안으로 두나

세 구간을 한 번씩 조회하면 ODsay는 하루 10회, 티맵 상세 경로는 3회까지 전체 동선을 비교할 수 있다. 재조회나 기타 호출은 제외한 수치다. 고정된 서버 주소가 있는 실습 환경에서는 ODsay가 유리하다. 다만 서버에서 키를 숨겨 호출할 때 ODsay는 등록한 IP를 확인한다. [Vercel 고정 IP](https://vercel.com/docs/connectivity/static-ips)는 Pro·Enterprise에서 제공하므로 무료 웹앱의 첫 선택은 티맵으로 둔다. [티맵 이용약관](https://transit.tmapmobility.com/terms)에 따라 저장 후 24시간 이상 결과를 사용하지 않는다. 공개 서비스 전에는 실제 호출량과 비용을 다시 검토한다.

### 서울에서 청주까지 가는 예시

버스 출발 15:30 → 승차 준비 10분 → 터미널 도착 목표 15:20. 13:15 기준 125분에서 이동 45분, 식사 45분, 카페 30분을 빼면 5분이 남는다. 카페를 15분으로 줄이면 최대 20분이다. 예시 시각과 이동 시간은 실제 운행 조회값이 아니다. 같은 건물 안 카페에서 승차장까지 걷는 시간과 승차 준비 시간이 겹치지 않게 구분한다.

## 시연에서 확인할 점

헬스장 → 식당 → 카페 → 터미널은 세 구간이다. 한 구간에 상세 조회 한 번이면 전체 동선 세 번에 9건을 쓴다. 먼저 직선거리와 여유 시간을 이용한 예상을 시험한다. 직선거리로는 노선이나 환승을 알 수 없다. 실제 연동 후에도 +5분·+10분·+25분 비교는 같은 이동 시간으로 먼저 계산하고, 출발 시각이 바뀐 경로는 확정 전에 다시 확인한다.

| 영역 | 고른 것 | 후보(버린 것) | 고른 이유·버린 이유(써 본 근거) | 막힌 점과 해결 |
|---|---|---|---|---|
| DB·인증 |  |  |  |  |
| 배포 |  |  |  |  |
| LLM API |  |  |  |  |
