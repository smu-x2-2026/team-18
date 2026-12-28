# 18조 · 조 이름

> 상명대 청년취업사관학교 X2 「프롬프트엔지니어링」 조별 프로젝트 저장소
> 첫 수업 날 이 README의 빈칸부터 채우세요.

## 한 줄 소개
여러 장소를 거쳐 약속 시간에 맞춰야 하는 사람들의 '지금 얼마나 더 머물러도 될까?'라는 고민을 실시간 여유 시간 계산과 일정 조정 제안으로 푼다.

## 슬슬 자료 보기

[중간결과보고서 PDF](docs/6-present/슬슬_중간결과보고서_리디자인.pdf) · [9개 화면 PDF](docs/4-ui/mockups/슬슬_9개화면.pdf) · [시연 순서](prototype/DEMO.md)

| 단계 | 자료 |
|---|---|
| 기획 | [문제 정의](docs/1-plan/problem.md) · [시장조사](docs/1-plan/market-research.md) |
| 요구사항 | [전체 PRD](docs/2-prd/PRD.md) · [핵심 UX](docs/2-prd/슬슬_핵심UX_1장_PRD.md) · [제품 컨텍스트](docs/2-prd/context.md) |
| UX·UI | [사용자 흐름](docs/3-ux/user-flow.md) · [화면 목록](docs/3-ux/screens.md) · [시안](docs/4-ui/mockups/) · [레퍼런스 초안](docs/4-ui/references.md) |
| 개발 | [개발 기준과 순서](docs/5-spec/seulseul.md) · [검증 기록](logs/run-log.md) |

[시제품 폴더](prototype/)에서 HTML을 내려받아 브라우저로 연다. 슬슬_9개화면.html은 화면 시안과 이동수단 비교용이고, seulseul.html은 시간 경과와 승인·취소를 체험하는 버전이다. 경로와 요금은 예시다. Next.js 웹앱과 실제 교통 조회는 구현 전이다.

## 조원과 역할
| GitHub 아이디 | 역할 | 맡은 기능 |
|---|---|---|
|Jinwoobyun1| 팀장·기획 |프로젝트 총괄, 서비스 방향 설정 및 개발 일정 관리|
|Jinwoobyun1| 기획 |사용자 시나리오 설계, 기능 정의 및 사용자 테스트|
|Jinwoobyun1| UI |일정 등록, 여유 시간 안내 및 일정 조정 화면 구현|
|Jinwoobyun1| 로직 |이동·체류 시간 기반 여유 시간 및 예상 도착 시각 계산|
|Jinwoobyun1| 로직 |일정 변경 시 위험 판단, 대안 제시 및 변경 승인·취소 처리|

> 실명·연락처는 적지 않습니다(GitHub 아이디만).

## 링크
- 첫 화면(Day1, AI 앱 빌더):
- 배포 URL:
- 공유 시트 조 탭:

## 문서 (날마다 여기에 올립니다)
| 단계 | 폴더 | 올릴 것 | 올리는 날 |
|---|---|---|---|
| 기획 | `docs/1-plan/` | 프로젝트 카드, 시장조사 비교표, 문제 정의서 | Day1 |
| 요구사항 | `docs/2-prd/` | PRD, 제품 컨텍스트 문서 | Day2 |
| UX (UI 담당) | `docs/3-ux/` | 사용자 흐름, 화면 목록, 와이어프레임 | Day2 |
| UI (UI 담당) | `docs/4-ui/` | 레퍼런스 보드, 디자인 원칙, 시안 이미지 | Day2 |
| 설계 | `docs/5-spec/` | 기술 선택 기록, spec, plan, tasks(기능별 담당) | Day3 |
| 발표 | `docs/6-present/` | 중간점검·최종점검 슬라이드 PDF | Day2 · Day5 |
| 실행 기록 | `logs/` | 에이전트 실행 기록, 실패→수정 사례 | Day4~ |

### 올리는 방법
- **웹에서(코딩 몰라도 됨):** 폴더 열기 → `Add file` → `Upload files` 또는 `Create new file` → 아래 `Commit changes`
- **터미널에서:** `git add docs/ && git commit -m "docs: 문제 정의서" && git push`
- Google Docs·Slides로 만든 문서는 PDF나 Markdown으로 내려받아 올립니다.

## 규칙
- API 키, 비밀번호는 절대 올리지 않습니다. `.env`에만 쓰고, `.env`는 `.gitignore`에 들어 있습니다.
- 기능 하나 = 브랜치 하나 = PR 하나. `main`에 바로 올리지 않고 PR로 합칩니다(Day4부터).
