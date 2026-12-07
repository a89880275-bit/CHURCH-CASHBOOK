# Netlify 프로젝트 이름 변경 준비 (2026-12-07)

- 기존 사이트 ID: `ec79b800-9a79-48df-ad6f-3c4015bcb4f7` 유지.
- 이름: `cool-scone-571b5f` → `junae-cashbook`.
- 새 주소: https://junae-cashbook.netlify.app
- GitHub 기존 `main`과 작업 전 HEAD는 `c408a56`으로 일치했다.

## 변경 범위

서버 현재 주소를 명시적 상수로 관리하고, Auth0 설정 도구와 초대 어댑터의 새 배포 대상 제한을 갱신했다. 기존 Auth0 사용자에 기록된 `cashbook_application`의 옛 주소는 기존 초대의 출처 검증에만 호환한다. 초대 ID·sub·이메일·DB connection 검증은 계속 수행하며 임의 도메인·이메일 기준 자동 계정 연결을 허용하지 않는다. 과거 검수 문서는 당시 주소를 역사 기록으로 유지한다.

로컬 `.env.local`의 APP_ORIGIN만 새 주소로 변경하고 나머지 키가 모두 동일함을 확인했다. 기존 환경파일과 Neon 제어 JSON/거래 참조는 Git 제외 `.private`에 사전 사본을 저장했다. 연결정보, Auth0 로그인/M2M 앱, 사용자/부서/거래, DB 스키마를 변경하지 않았다. 원격 APP_ORIGIN 갱신 및 배포는 Auth0 URL 설정 확인 이후 수행한다.

## 사용자가 기존 Auth0 로그인 앱에서 확인할 설정

Auth0 Dashboard → Applications → Applications → 기존 로그인 앱 → URLs (또는 Settings의 Application URIs).

| 항목 | 추가/변경할 값 |
|---|---|
| Allowed Callback URLs | `https://junae-cashbook.netlify.app/api/auth/callback` |
| Allowed Logout URLs | `https://junae-cashbook.netlify.app/api/auth/logout/callback` |
| Allowed Web Origins | `https://junae-cashbook.netlify.app` |
| Allowed Origins (CORS), 항목이 있다면 | `https://junae-cashbook.netlify.app` |
| Application Login URI, 기존 사이트 주소가 설정돼 있다면 | `https://junae-cashbook.netlify.app/api/auth/login` |

기존 허용 주소는 검증 전까지 유지한다. 새 Application을 만들거나 Domain/Client ID/Client Secret/DB connection을 변경하지 않는다. 서버 OIDC 방식으로 토큰을 교환하므로 프런트엔드에 비밀값을 추가하지 않는다. 다른 도메인의 Host 쿠키는 새 도메인으로 이전되지 않으므로 사용자는 새 주소에서 다시 로그인해야 한다. 기존 DB 세션/회계자료를 삭제할 필요는 없다.

## 검증 및 배포 조건

전체 업무/권한/저장소 자동 테스트 303개와 별도 드라이브 경계 보안 테스트 1개: 총 304개 통과. TypeScript, Vite, Functions 번들, 독립 번들 로드, 실제 비밀값 산출물 미포함 검사 통과. 새/옛 출처의 같은 sub 초대 재발송 및 무관한 출처 거부 테스트 포함.

대상 API에서 Free, 자동 충전 꺼짐, 사용량 초과 제한 없음, 조회 시 잔여 300크레딧을 확인했다. 게시 배포 예상 15크레딧이며 접근/함수 사용량은 별도다. 배포 직전에 재확인한다. DB 마이그레이션은 필요하지 않다.

사용자의 배포 승인은 이번 새 주소 변경과 최신 출력 양식을 포함한다. Auth0 URL 저장 확인 전에는 배포하지 않는다. 게시 후 로그인 요청의 정확한 새 redirect_uri, DB 세션 조회, 미인증 관리자 차단, 비밀정보 비노출, 배포 전후 자료 보존을 확인한다. 실제 사용자 로그인/로그아웃/거래 등록/장부 조회/인쇄는 실제 브라우저 검수 증거와 구분해 보고한다. 비밀번호 요청이나 인증 우회를 검수 수단으로 사용하지 않는다.

공식 참고: https://support.auth0.com/center/s/article/Callback-URL-Mismatch-Error-Is-Not-in-the-List-of-Allowed-Callback-URLs
