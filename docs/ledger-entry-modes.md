# 장부 신규/수정 모드 개선 (2026-12-14)

## 변경 파일

- src/ledger.tsx: 기존 상단 +를 '＋ 신규 등록' 텍스트 버튼으로 교체. 양쪽 모드에서 표시하며 기존 openCreate/requestLeave/resetEntry/baseline 경로를 재사용한다. 신규 전환은 오늘 날짜·수입 유형·빈 계정/적요/금액/비고/사유로 시작한다. editing ID/버전 및 선택 행·오류·충돌 상태를 초기화한다. 부서/조회 회계연도는 유지하며 기존 오늘 날짜 입력 정책을 바꾸지 않는다.
- src/ledger-workspace.css: 3개 테마/좁은 화면에서 버튼이 잘리지 않는 크기·줄바꿈 제한.
- scripts/check-ledger-unsaved.mjs: 기존 미저장 회귀에 신규/수정 모드·실패/중복/총계 및 3테마 PC/모바일 검수와 캡처 추가.
- tests/fixtures/ledger-ui.ts: 격리 JSON 저장소 요청의 메서드/ID/버전 확인 및 삭제 지연/실패 검수 지원. 실제 계정/Neon 자료는 사용하지 않는다.

## 동작

기존 거래 선택만으로는 dirty가 되지 않는다. 실제 변경은 계속 작성/버리고 이동/저장 후 이동의 기존 확인을 유지한다. 신규·수정 저장 성공은 기존 resetEntry를 사용하고, 삭제 성공도 신규 모드로 초기화한다. 취소 시 보호 확인 후 신규 모드와 목록을 갱신한다. 저장/삭제 중 동기 ref 잠금으로 중복 요청 및 새 등록/행/메뉴 이동을 막는다. 실패 시 입력·모드·비교 기준은 유지된다. 서버 계산/권한/마감 검증/인증/DB 구조 변경 없음.

## 검증 결과

전체 기존 자동 테스트 24개 파일/341개 통과. 권한/부서 격리/월마감 관련 기존 서버 테스트 포함. 타입 검사·Vite/Functions 빌드·실제 비밀값 정적 출력 검사 통과.

실제 앱과 임시 JSON 저장소를 쓰는 격리 Chromium 회귀 47항목 통과. 신규/수정/삭제/취소 복귀, 실제 변경만 확인창, 계속 작성·버리고 이동, 실패 후 유지, 동기 중복 저장 차단, 신규 POST에 기존 ID·expectedVersion 미포함, 기존 거래 불변, 합계/잔액 갱신 검수. Modern Dark/Classic ERP Light/Pastel Diary의 1500px·390px 신규/수정 모드 캡처 및 버튼 가시성 확인. 관련 캡처와 JSON 결과는 .private/deployment/ledger-{new,edit}-{theme}-{width}.png 및 ledger-unsaved-ui-results.json에 보관한다. 재실행: node scripts/check-ledger-unsaved.mjs.

운영 사이트/Neon/실제 회계자료 변경 및 배포 없음. GitHub 자동 연결/훅/Actions를 확인한 후 저장하며 Netlify는 별도 승인 대기다.
