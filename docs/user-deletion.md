# 사용자 삭제 기능 — 분석·구현·검증 (2026-12-08)

## DB 및 계정 연결 분석

실제 Neon의 information_schema를 읽기 전용 조회했다. cashbook 스키마는 control, transactions, snapshots, sessions, backups의 5개 테이블이며 외래키 제약은 0개다. 별도 users/department_users 테이블이 아니라 control.payload JSON 안의 users·assignments·invitations 및 회계 참조를 TypeScript 스키마로 검증한다. users.id는 내부 UUID이고 users.subject가 Auth0 sub다. 초대는 invitation.userId/subject를 같은 users 항목에 연결한다. 이메일만으로 Auth0 사용자를 연결하거나 삭제하지 않는다.

SQL DDL/인덱스/권한 변경은 필요 없다. control JSON에 선택적 userDeletions 배열을 추가하고 감사 action USER_DELETION_UPDATED를 추가했다. 기존 자료를 초기화하거나 일괄 변환하지 않는다. 최초 삭제 요청 때만 작업 레코드를 저장한다. 새 JSON 필드를 쓴 뒤에는 이전 strict-schema 버전으로 단순 롤백하면 읽기가 차단될 수 있으므로, 배포 전 전체 사본을 보관하고 이후 복구는 해당 필드를 읽는 버전을 사용해야 한다.

실제 Neon 사용자/회계자료와 Auth0 계정은 변경하지 않았다. 실제 서비스에서는 테이블 구조 메타데이터만 조회했다. 로컬 테스트 SQL 엔진과 임시 JSON·합성 계정·모의 HTTP를 사용했다.

## 삭제 기준

관리자만 조회·요청·재확인 API를 사용한다. 서버는 현재 관리자 본인과 마지막 관리자, 거래의 createdBy/updatedBy/deletedBy, 감사 actor, 기초잔액 작성·수정자, 월/연 마감 작성자, 공통 과목/가져오기/배정/초대/기존 삭제 요청 작성자 등 보존 참조를 검사한다. 계정에 배정된 부서만 있는 것은 삭제를 막지 않으며 그 매핑만 정리한다. 이력을 읽지 못하거나 거래가 손상됐으면 안전하게 거절한다.

현재 지원하는 외부 삭제 대상은 내부 사용자에 정확한 auth0| sub가 저장된 Auth0 DB 계정이다. 임의 소셜/보존 계정은 검토 사유를 표시하고 자동 삭제하지 않는다. local: 계정은 로컬 검수에서만 Auth0 호출 없이 정리한다. 생성이 확정 실패한 미연결 초대는 등록 취소가 가능하다. 기존 외부 계정과 충돌한 미연결 초대는 내부 초대만 취소하며 그 외부 인증 계정은 건드리지 않는다. 생성/메일 처리가 진행 중이거나 생성 결과가 불명확한 미연결 초대는 먼저 초대 복구 결과를 확인해야 한다.

## 상태 및 부분 실패

REQUESTED → PROCESSING → COMPLETED, 실패는 FAILED 또는 UNKNOWN으로 기록한다. 요청 UUID, 고정 대상 ID, 원래 요청 관리자·시각·사유, Auth0 결과, 내부 DB 결과, 작업자 lease를 기록한다.

1. 삭제 권한 토큰 사전 확인 후 저장소의 기존 업무 트랜잭션/잠금 안에서 이력을 다시 검사한다. 대상 계정을 DISABLED로 바꾸고 삭제 작업과 감사기록을 함께 저장한다.
2. 외부 호출은 DB 잠금 밖에서 수행한다. 정확한 sub에 GET→필요 시 DELETE→GET을 수행하고 계정 부재를 확인한다. Auth0의 204/404는 멱등 응답으로 처리하지만 후속 부재 확인 전에는 완료로 간주하지 않는다.
3. Auth0 부재를 저장한 후 별도의 내부 업무 트랜잭션에서 보존 이력을 재확인하고 대상 users·대상 배정·연결 초대만 제거한다. 회계 원본/이력/잔액/타인의 매핑은 삭제하지 않으며 CASCADE DELETE를 사용하지 않는다.
4. Auth0 성공 후 내부 정리에 실패하면 사용자와 작업 상태를 보존한 채 차단한다. 명시적 재확인 시 Auth0 부재부터 다시 확인한다. DB 전체 장애로 결과 상태도 저장할 수 없으면 PROCESSING 상태와 lease가 남고 503으로 안내한다. 2분 뒤 관리자 재확인으로 복구한다. 자동 외부 삭제 재시도는 하지 않는다.
5. 같은 요청 ID/내용은 기존 상태를 반환하고 내용 바꿔치기는 거부한다. 다른 동시 요청은 기존 작업 상태를 돌려주거나 처리 중으로 차단한다. 완료 후에도 tombstone을 남긴다.

삭제 요청 대상은 사용자 수정/사용재개 및 초대 재처리로 다시 활성화할 수 없다. 기존 세션 토큰이 남아도 매 요청의 활성 사용자 조회에서 거절한다. 세션 행/SSO 쿠키의 물리적 제거를 보장한다고 설명하지 않는다. 같은 삭제 sub의 수동 재연결을 차단하며 동일 이메일은 새로운 Auth0 sub와 새 초대 요청 ID로 등록할 수 있다.

회계 백업 복원은 기존 방식대로 동작한다. 백업의 미사용 사용자 명단에만 있는 삭제 계정은 추가하지 않는다. 삭제 대상이 업무 작성자로 실제 참조되는 백업은 복원을 차단하고 별도 검수를 요구한다. 현재 권한·삭제 작업 상태를 백업으로 덮어쓰지 않는다.

## UI 및 감사

기존 사용자 행과 미연결 초대 행에 휴지통 아이콘을 추가했다. 제한 대상은 버튼 비활성화 및 사유를 표시한다. 팝업에서 이름·등록 이메일(있는 경우)·부서·검증된 업무 이력·삭제 사유·동의 체크를 확인한다. 성공 시 목록을 갱신하고 실패/결과불명은 삭제 처리 내역에서 Auth0/DB 상태와 정해진 실패 사유를 확인·재처리한다. 기존 등록·수정·메일 재요청·일반 사용중지/재개는 유지한다.

삭제 감사에는 대상 내부 ID·이름·가린 이메일·요청자·시각·사유·각 시스템 결과·최종 상태를 유지한다. 처리 중의 정확한 sub는 재확인용 작업 레코드에만 보관하고 완료 시 지우며 재연결 차단용 해시를 유지한다. 브라우저 응답에 sub/해시/작업자 토큰을 노출하지 않는다. 비밀번호·M2M secret·액세스 토큰·Auth0 원문 오류를 감사/로그에 기록하지 않는다. 기존 백업·과거 스냅샷은 유지하므로 전체 보관본에서 개인정보를 소급 소거하는 기능은 아니다.

## Auth0 및 배포 전 준비

기존 서버용 M2M Application의 APIs → Auth0 Management API 권한에서 기존 create:users/read:users를 유지하고 delete:users를 추가·저장해야 한다. 새 앱/DB/요금제는 만들지 않는다. 삭제 어댑터는 read:users delete:users 범위만 요청하며 기존 초대 어댑터의 범위는 그대로다.

서버 전용 AUTH0_USER_DELETION_ENABLED=false를 환경변수 예제에 추가했다. 실제 서버 환경변수는 수정하지 않았다. 별도 배포 승인과 권한 준비 후 Functions에서만 true를 설정한다. 현재 무료 사이트의 공식 CLI 배포에서는 기존 비밀키 전달을 유지하고 `--secret-env AUTH0_USER_DELETION_ENABLED=true`를 해당 배포에 추가해야 한다. 설정이 없으면 운영 UI/API는 실제 삭제를 차단하고 기존 기능을 계속 제공한다. delete:users가 빠지면 대상 차단 전에 오류를 알린다. 실제 Auth0 삭제/이메일 재가입은 향후 승인된 폐기용 계정으로 검수해야 하며 이번 모의 HTTP 테스트를 실제 외부 서비스 검증으로 보고하지 않는다.

## 검증 결과 및 실행

전체 프로젝트 자동 테스트 24개 파일/338개 통과. 신규 삭제 테스트 32개, 실제 PostgreSQL 삭제/업무 경합·정리 실패 복구 2개를 포함한다. 추가 보완 후 삭제·SQL·복원 관련 테스트도 재검증한다. 타입 검사·Vite·Functions 빌드·실제 비밀값 산출물 미포함·독립 함수 번들 로드 검사를 수행한다.

테스트 범위: 신규/메일 실패/로컬 테스트 계정 삭제, 동일 이메일 재초대, 관련 이력 차단, 본인·마지막 관리자·일반 담당자/비인증 차단, 동의·요청 ID 검증, Auth0 거절·시간초과·불명, 내부 정리 실패·전체 DB 저장 장애, 중복·동시 삭제, 기존 세션 차단, 부정 재연결·백업 활성화 차단, 기존 거래/작성자/다른 사용자 보존.

격리 브라우저 검수: 합성 사용자, 모의 Auth0, OS 임시 JSON만 사용한 127.0.0.1:5182에서 제한 버튼 2개, 확인 팝업의 이메일/부서/이력/동의, 삭제 후 목록 제거 및 완료 표시를 검증했다. 캡처는 Git 제외 .private/deployment/user-deletion-confirm.png와 user-deletion-completed.png에 보관했다. 실사용자 브라우저 프로필이나 운영 인증을 사용하지 않았다.

로컬 실행은 기존 화면 서버 및 server/local.ts를 사용한다. 프로젝트 테스트는 `pnpm test --configLoader runner` 또는 `node node_modules/vitest/vitest.mjs run tests --configLoader runner`로 수행한다. 테스트를 tests 폴더로 제한하여 비공개 검수 브라우저 확장 프로그램의 외부 spec을 수집하지 않도록 했다. Vite는 .private 등을 감시 제외하여 잠긴 브라우저 쿠키 파일로 개발 서버가 종료되지 않도록 했다. 파일 접근 차단은 계속 유지한다.

## 변경 파일

신규: server/user-deletions.ts, server/user-deletion-provider.ts, src/user-deletions.tsx, tests/user-deletions.test.ts 및 이 문서.
수정: server/schema.ts, server/api.ts, server/master-data.ts, server/invitations.ts, server/backups.ts, src/master-data.tsx, src/invitations.tsx, src/operations.tsx, src/styles.css, tests/postgres.test.ts, tests/private-files.test.ts, .env.example, package.json, vite.config.ts, docs/deployment-policy.md.

Netlify 배포는 하지 않는다. GitHub 푸시 직전 자동 배포 연결·빌드 훅·Actions·webhook을 재확인한다.

공식 근거: https://support.auth0.com/center/s/article/auth0-management-api-delete-endpoint-returns-204-instead-of-404-for-non-existent-users

Auth0 삭제 권한 공식 명세: https://auth0.com/docs/api/management/v2/users/delete-users-by-id (delete:users).

## 2026-12-08 배포 상태

코드는 앱 버전 2742b28/Netlify 배포 6b175aa77a6af75304efc16c에 포함됐다. 다만 기존 서버의 AUTH0_USER_DELETION_ENABLED는 true로 변경하지 않았으므로 실제 사용자 삭제는 비활성화 상태다. M2M delete:users 준비·폐기용 실제 계정 검증·명시적 기능 활성화 전까지 기존 계정을 삭제하지 않는다. 로컬 격리 검증 결과와 실제 Auth0 삭제 검증을 구분한다.

## 삭제 기능 활성화 배포 (2026-12-08)

사용자가 Auth0 Client Access의 read:users/create:users/delete:users 3개 권한 저장을 확인했다. 서버 연결정보로 read:users·delete:users 토큰 발급을 실제 검증했으며 토큰/비밀값은 출력하지 않았다. 사용자는 김연희/sss0275@naver.com 계정 삭제를 승인했고, 읽기 전용 조회에서 내부 m0002와 초대의 sub 연결 일치 및 보존 업무 이력 없음/삭제 가능을 확인했다. 이후 별도로 사용자 삭제 기능 활성화 배포 승인을 받았다.

기존 사이트에 AUTH0_USER_DELETION_ENABLED=true를 공식 CLI --secret-env의 해당 배포 Functions 범위로 추가했다. 기존 Auth0/Neon/쿠키/초대 설정과 비밀키를 유지했다. 앱 소스 47a78b29396c3c5d9aacd9a7f3ff469ae72bdba4(직전 앱 코드와 동일), 배포 6b176165b3e706eee320ec3d, 2026-12-08 10:46:14 한국시간, ready. 실제 계정 삭제 요청은 아직 실행하지 않았다.

배포 전후 제어 JSON revision 110, 사용자 3명·부서 8개·거래 참조 10개가 동일했다. 삭제/SQL 동시성/기존 사용자/초대 관련 100개 테스트, 타입/Vite/Functions/ZIP/비밀정보 검사 통과. 게시 산출물 일치, Auth0 로그인 요청/PKCE/쿠키 키, DB 세션 조회와 접근 차단, 공개 파일·함수 로그 비밀정보 비노출 확인.

활성화 플래그를 Functions 배포에 전달해 수락된 것을 확인했다. 실제 관리자 세션으로 삭제 화면의 configured 상태와 폐기 대상의 최종 삭제 완료는 사용자 화면에서 확인해야 한다. 임시 인증 세션 생성이나 DB 직접 삭제로 이 검수를 우회하지 않았다. 로컬 비공개 운영 설정에도 같은 플래그를 보관하고 향후 승인 배포 도구가 이를 Functions 변수로 계속 전달하도록 유지했다. 실제 M2M 계정 삭제의 204/404와 내부 정리 완료를 아직 검수했다고 주장하지 않는다.

## 2026-12-08 활성화 미반영 확인 및 보완 대기

사용자 관리자 화면에서 configured=false와 삭제 비활성화를 확인했다. 앞선 ready 배포는 배포 성공 증거이며 실제 기능 활성화 성공 증거가 아니었다. 배포 전용 변수 전달은 수락됐지만 원격 함수에서 설정이 유효하지 않은 정확한 이유는 기존 응답이 예외를 숨겨 확정할 수 없다. 사이트 영구 환경변수에는 활성화 플래그가 없음을 API로 확인했다.

같은 사이트 ID에 비밀값이 아닌 AUTH0_USER_DELETION_ENABLED=true를 production/All scopes로 영구 등록하고 읽기 검증했다. 다른 기존 환경변수는 동일함을 비교했다. 실제 DB·인증·쿠키 비밀값은 계속 배포별 Functions 전용으로 전달하며 공개 환경변수로 옮기지 않는다. 현재 공개 배포는 변경하지 않았다. Netlify 문서상 환경변수 변경은 새 배포 후 적용된다.

관리자 전용 삭제 조회 API에 비활성 플래그(DELETION_DISABLED)와 연결 구성 오류(DELETION_CONFIGURATION_INVALID)를 구분하는 안전한 코드만 추가했다. 예외 원문·비밀값은 반환하지 않는다. 관리자 UI도 두 상황을 구분한다. 관련 테스트 35개 및 타입/Vite/Functions 빌드·정적 출력 실제 비밀정보 검사 통과. 사용자 삭제와 DB 변경은 수행하지 않았다. 이번 보완의 추가 배포는 명시적 승인 대기이며 자동 재배포하지 않는다.

보완 최종 검증: 전체 24개 파일/341개 자동 테스트 통과. 배포 전 비용 API는 included 300/used 0 반환이나 실제 차감 반영 여부는 확인되지 않았으며 새 게시의 공식 기준은 15크레딧이다. 추가 배포 승인 대기.

## 2026-12-08 활성화 보완 버전 게시

사용자의 추가 배포 승인에 따라 앱 소스 ac6c2ca6d91ff61e1e2970b91df6e6be8f61ff45를 기존 junae-cashbook 사이트 ec79b800-9a79-48df-ad6f-3c4015bcb4f7에 한 번 게시했다. 배포 ID 6b1768ac13b9a5fe97c4b3be, 게시 시각 2026-12-08 11:17:22 한국시간, ready. production/All scopes의 비밀값 아닌 삭제 활성화 플래그를 읽기 확인했고, 실제 비밀값은 계속 배포별 Functions 전용으로 전달했다. 함수 캐시를 건너뛰고 새 번들을 배포했다.

배포 전 전체 341개 테스트, 타입/Vite/Functions/ZIP 및 실제 비밀정보 검사 통과. 배포 후 실제 HTML 및 JS/CSS 일치, Auth0 요청/PKCE/동일 쿠키 키 읽기, 실제 DB 미발급 세션 조회·차단, 미인증 조회 경로 6개·거래생성·관리자 경로 차단, 공급자의 새 로그인/로그아웃 콜백 수락, 공개 출력 및 조회 함수 로그 비밀정보 비노출 확인. 실제 관리자 브라우저 자동화는 Windows CreateProcessWithLogonW 1920 오류로 실행되지 않았다. 따라서 관리자 삭제 API의 configured 및 UI 활성화는 사용자 새로고침 확인 대기이며 실제 사용자 삭제 성공으로 보고하지 않는다.

배포 전후 제어 JSON revision 110·사용자 3명·부서 8개·거래 참조 10개 및 원본 전체가 동일했다. DB 마이그레이션과 사용자 삭제 없음. Free/자동 충전 꺼짐 유지. API 포함 300/사용 0 반환, 실제 청구 차감 반영 미확인; 공식 게시 기준 예상 소모 15크레딧. 재시도/추가 배포 없음. 이 기록 커밋은 게시된 앱 소스 이후의 문서 변경이며 자동 배포 연결·빌드훅·GitHub workflows/hooks 없음을 다시 확인하고 저장한다.
