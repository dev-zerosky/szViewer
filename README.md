# szViewer

[한국어](README.md) · [English](README.en.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

## 설치 및 자동 업데이트

[최신 Windows x64 설치본](https://github.com/dev-zerosky/szViewer/releases/latest/download/szViewerSetup.exe)을 실행하세요. Velopack 설치본은 시작 후와 4시간마다 GitHub의 최신 정식 릴리스를 확인합니다. 새 버전을 내려받으면 다음 실행에 적용됩니다. 개발 실행과 압축 해제 폴더에서는 자동 업데이트가 동작하지 않습니다.

Windows용 Electron 이미지 뷰어입니다. [szPlayer](https://github.com/dev-zerosky/szPlayer)의 목록과 단축키를 참고했습니다.

의존성이 설치된 환경에서는 `start.cmd`를 더블클릭합니다. 새로 설치할 때는 Node.js와 npm으로 `npm ci` 후 `npm start`를 실행합니다.

이미지나 폴더, ZIP 또는 CBZ를 창에 놓으세요. JPG, JPEG, PNG, GIF, WebP, BMP, AVIF, ICO를 지원합니다. 일반 폴더는 바로 아래 파일만 읽습니다. 압축 파일은 최대 512MB이며 내부 이미지 한 장당 100MB 미만이어야 합니다.

F1로 단축키를 확인합니다. Ctrl+P로 목록을 열어 같은 폴더 자동 추가를 설정할 수 있습니다. Delete는 현재 이미지를 목록에서만 제거합니다. 설정은 프로젝트의 .runtime/profile에 저장됩니다.

## 언어

창에서 **우클릭 → 언어**를 열어 한국어, 영어, 일본어, 중국어 간체 중 하나를 선택하세요. 열어 둔 이미지는 그대로 유지되며 메뉴와 화면이 즉시 바뀝니다. 선택한 언어는 다음 실행에도 적용됩니다.

처음에는 Windows의 첫 번째 기본 설정 언어를 사용합니다. 중국어는 간체로 표시하며 지원하지 않는 언어는 영어로 표시합니다.

## 이미지 조작

- **← / →** 또는 **PgUp / PgDn**으로 이전·다음 이미지로 이동합니다.
- 마우스 휠로 확대·축소하고 드래그로 이동합니다. **1 / 2 / 3**은 각각 50%, 100%, 200%입니다.
- **F**로 화면에 맞추고 **R**로 시계 방향으로 90° 회전합니다.
- **Space**로 3초 간격의 슬라이드쇼를 시작하거나 일시정지합니다. **Enter** 또는 더블클릭으로 전체 화면을 전환합니다.
- **Ctrl+O**로 이미지를 열고 **Ctrl+W**로 모두 닫습니다.

## Windows 이미지 연결

앱을 시작하면 현재 사용자의 Windows 기본 앱 목록에 szViewer와 JPG, JPEG, PNG, WebP, GIF, BMP, AVIF, ICO를 등록합니다. ZIP과 CBZ의 연결은 변경하지 않습니다.

우클릭 → 파일 → Windows 기본 앱 설정 또는 Ctrl+Shift+D로 설정을 열고 원하는 확장자에 szViewer를 선택합니다. Windows에서 전체 기본 앱 목록이 열리면 szViewer를 검색하세요. 미연결 이미지를 열 때 나오는 안내에서 ‘나중에’를 선택하면 앱을 다시 시작할 때까지 안내를 생략합니다.

연결 후 탐색기에서 이미지를 더블클릭하면 실행 중인 창에서 열립니다. 개발 버전은 프로젝트의 Electron 실행 경로를 등록하므로 폴더를 이동한 경우 새 위치에서 start.cmd를 다시 실행하세요.
