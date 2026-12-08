# 장부 저장 후 미저장 확인 오작동 수정 (2026-12-08)

## 실제 원인과 재현

수정 전 실제 React 화면을 Chromium으로 실행하여 다음을 재현했다. 합성 수입 입력 → 저장 성공 안내 → 빈 거래 입력 폼 확인 → 기존 거래 A 클릭 → `입력 중인 내용을 버릴까요?` 팝업.

장부의 baseline 비교값은 저장 후 이미 초기화되고 있었다. 그러나 공통 LeaveGuardProvider는 document의 input/change 이벤트를 받으면 그 form을 dirtyForms Set에 추가했고, 저장 성공/폼 초기화 여부와 상관없이 연결된 form을 계속 변경 상태로 취급했다. 행 클릭의 openEdit → requestLeave 경로에서 장부 source.dirty가 false여도 두 번째 일반 폼 검사에 걸렸다. 따라서 새 거래일·유형의 기본값이나 DB 저장 실패가 원인이 아니라, 두 개의 별도 변경 추적기가 충돌한 문제였다. 조회조건 폼도 같은 일반 이벤트 목록에 들어갈 수 있었다.

## 수정 위치와 처리

- src/leave-guard.tsx: data-unsaved-managed 장부 폼은 명시적 값 비교만 사용하고 일반 input/change 기록에서 제외한다. data-unsaved-ignore 조회조건 폼도 업무 미저장 판정에서 제외한다. 이미 기록된 폼도 request 단계에서 정리하며 다른 일반 업무 폼 보호는 유지한다.
- src/ledger.tsx: draftValue는 requestId를 제외한 입력값을 비교한다. replaceEntry에서 폼 값과 비교 기준을 함께 교체한다. 최초 초기값·신규 등록 초기화·저장 성공·입력 취소·거래 선택·명시적 최신 거래 불러오기를 같은 방식으로 처리한다. 사용자가 값을 원래대로 돌리면 dirty가 false가 된다. 자동 생성 날짜·유형은 새 기준에 포함된다.
- 저장 실패/유효성 오류에서는 replaceEntry를 실행하지 않아 기존 입력·수정 대상·요청 ID·dirty를 유지한다. 거래 재조회/정렬은 입력 기준을 건드리지 않는다.
- transactionSaving ref를 첫 await 전에 동기적으로 잠가 같은 이벤트 틱의 중복 제출을 막는다. 완료 후 finally에서 해제한다. React busy 상태의 렌더 지연과 분리하여 저장 후 이동이 막히거나 중복 요청이 발생하지 않도록 했다.
- 저장 Promise 진행 중 행 선택·새 입력·부서 이동·로그아웃 등의 requestLeave 동작을 막고, Router 이동도 차단·취소한다. 새로고침/탭 닫기에는 beforeunload 보호를 유지한다. 사용자가 브라우저의 강제 종료를 선택한 경우까지 자료 유지를 보장한다고 설명하지 않는다.
- 실제 미저장 값이 있으면 기존 장부 확인창을 유지한다. 계속 작성은 입력과 현재 위치 유지, 버리고 이동은 초기화 후 이동, 저장 후 이동은 저장 성공 이후에만 이동한다. 실패하면 해당 입력과 오류를 유지한다.

HTML의 추적용 속성만 추가했고 기존 테마·화면 배치·금액 계산·서버 거래 API·Neon 스키마는 변경하지 않았다. 기존 실사용자/회계자료를 테스트에 사용하거나 변경하지 않았다.

## 자동 검증

전체 Vitest 24개 파일/338개 통과. TypeScript 검사, Vite/Functions 빌드, 실제 설정 비밀값 산출물 미포함, 독립 함수 번들 로드/미설정 차단 검사 통과.

실제 앱을 사용하는 Chromium 브라우저 회귀 검증 28항목 통과. 테스트 API는 격리 OS 임시 JSON 및 합성 사용자·거래만 사용하고 실제 Neon/Auth0로 연결하지 않는다. 저장 실패·응답 지연은 테스트 서버에서만 주입한다.

| 요청 사례 | 검증 결과 |
|---|---|
| 신규 수입 저장 직후 행 선택 | 팝업 없음 |
| 신규 지출 저장 직후 행 선택 | 팝업 없음 |
| 기존 수정 저장 직후 다른 행 선택 | 팝업 없음 |
| 저장 후 연속 등록 | 각 저장 후 빈 폼이 새 기준 |
| 취소 후 행 선택 | 깨끗한 취소·확인 후 버림 모두 정상 |
| 미저장 상태에서 다른 행 선택 | 확인창 유지, 계속 작성/버리기 검증 |
| 미저장 상태에서 메뉴 이동 | 계속 작성 시 경로/입력 유지, 버릴 때만 이동 |
| 미저장 상태에서 부서 이동 | 계속 작성 시 부서/입력 유지, 버릴 때 초기화 |
| 날짜/유형 기본값, 행 단순 선택 | 입력 수정으로 판정하지 않음 |
| 변경 후 원래 값으로 되돌림 | dirty 해제 |
| 저장 실패 | 입력과 dirty 유지 |
| 재조회/정렬/검색조건 변경 | 저장한 폼의 dirty 재활성화 없음 |
| 저장 중 중복·행/메뉴/부서 이동 | API 쓰기 1건, 입력 유지 및 이동 차단 |
| 저장 후 이동 및 저장 실패 후 이동 | 성공 시만 이동, 실패 시 입력 유지 |

브라우저 재검증 과정에서 재조회 중 아직 갱신되지 않은 행을 선택하는 테스트 대기 오류를 수정했다. 테스트가 행 존재·폼 활성 상태를 기다리도록 보완한 후 28항목을 모두 다시 통과했다. 고정 대기 시간이나 외부 서비스 호출로 검증을 대체하지 않았다.

## 재실행

- `node node_modules/vitest/vitest.mjs run tests --configLoader runner --testTimeout 30000`
- `node scripts/check-ledger-unsaved.mjs` 또는 `pnpm test:ledger-ui`
- Chromium을 자동 탐지하지 못하면 CHROME_PATH 환경변수에 테스트용 Chrome/Chromium/Edge 실행 파일을 지정한다. Node 24 기준이며 새 임시 브라우저 프로필을 사용하고 기존 로그인 프로필은 읽지 않는다.
- tests/fixtures/ledger-ui.ts의 오류/지연 제어 경로는 이 테스트 서버에만 존재하며 Netlify API에 포함되지 않는다. 종료 시 임시 서버와 자기 임시 자료를 정리한다.
- 재현 전후 캡처와 28개 결과 JSON은 Git 제외 .private/deployment/ledger-unsaved-before.png, ledger-unsaved-after.png, ledger-unsaved-ui-results.json에 있다.

## 변경 파일 및 배포

src/ledger.tsx, src/leave-guard.tsx, scripts/check-ledger-unsaved.mjs, tests/fixtures/ledger-ui.ts, package.json, docs/ledger-unsaved-fix.md, docs/deployment-policy.md.

GitHub 저장 전 Netlify 저장소 연결·빌드 훅·GitHub Actions·webhook을 다시 확인한다. Netlify 배포는 별도 승인 전까지 하지 않는다. 기존 배포 대기인 사용자 삭제 기능도 이번 코드와 함께 미배포 상태로 유지한다.

## 배포 후 확인

사용자 승인으로 2026-12-08 10:17:34 한국시간에 코드 2742b28을 기존 https://junae-cashbook.netlify.app에 게시했다. 배포 ID 6b175aa77a6af75304efc16c, ready. 전체 338개+격리 브라우저 28항목을 재검증하고 배포한 정적 파일의 정확한 일치를 확인했다. 서버 연결/인증 경계 및 기존 자료 보존 검사도 통과했다. 실제 운영 계정으로 거래를 저장하고 행을 선택하는 최종 수동 확인은 별도다. 기존에 열어둔 페이지는 새로고침하여 새 JS 버전을 사용한다.
