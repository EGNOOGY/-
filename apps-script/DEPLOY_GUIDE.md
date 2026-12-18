# 경산잇다 — Google Apps Script 배포 안내 (2파일)

## 1. Apps Script에 파일 2개 넣기

[script.google.com](https://script.google.com)에서 **새 프로젝트**를 만들고 아래 2개만 넣습니다.

1. `Code.gs` — 기본 파일 내용을 전부 지우고 `Code.gs` 붙여넣기
2. `Index` — 파일 추가(+) → **HTML** → 이름 `Index`(확장자 `.html` 없이) → `Index.html` 붙여넣기 (용량이 커서 붙여넣기 후 2~3초 기다려 주세요)

## 2. 웹 앱 배포

1. 오른쪽 상단 **배포 → 새 배포** 클릭
2. 유형: **웹 앱** / 실행: **나** / 액세스 권한: **모든 사용자**
3. **배포** 후 생성된 `https://script.google.com/macros/s/.../exec` 주소로 접속

## 3. Firebase 승인 도메인 등록 (필수)

1. 배포된 `/exec` 주소에서 **로그인 → Google 계정으로 계속하기**를 클릭합니다.
2. 화면에 표시되는 도메인(`n-xxxx...-0lu-script.googleusercontent.com`)을 복사합니다.
3. **Firebase 콘솔** (`ai-studio-applet-webapp-b0dba`) → **Authentication → Settings → 승인된 도메인 → 도메인 추가**에 붙여넣고 저장한 뒤 새로고침합니다.

## 4. 참고 사항

- 관리자 콘솔(`egnoogy57@gmail.com`): 홈 하단 **경산잇다** 5번 클릭, `Ctrl+Shift+A`, 또는 `/exec?page=admin-console-gs`
- Apps Script iframe 제한으로 GPS(현재 위치) 버튼은 차단될 수 있어 경산 읍·면·동 버튼 또는 지도 직접 클릭을 이용해 주세요.
- 모바일에서는 카카오톡 인앱 브라우저 대신 **크롬·사파리**로 열어 주세요.
- 추후 코드 수정 후 `npm run build:gas`를 실행하면 2파일이 다시 생성됩니다.
