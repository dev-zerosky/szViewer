# Microsoft Store 패키지 만들기

Windows x64에서 Node.js 22.16 이상을 사용합니다. 프로젝트 루트에서 다음 명령을 실행합니다.

```powershell
npm ci
npm run setup:store
node --test tests/*.test.cjs
npm run preview:store
```

빌드 도구는 Microsoft Windows SDK BuildTools의 고정 버전을 프로젝트의 `.runtime`에 설치합니다. `dist/store/*-preview.msix`는 임시 ID가 들어간 서명 없는 검증용 파일입니다. 일반 설치나 Store 제출에는 사용하지 마세요.

## 제출용 패키지

Partner Center에서 앱 이름을 예약한 뒤 제품 ID 화면의 값을 `.runtime/store-identity.json`에 UTF-8로 저장합니다. 아래 빈 문자열에 각각 Package/Identity/Name, Package/Identity/Publisher, Package/Properties/PublisherDisplayName 값을 그대로 입력합니다. 인증 키나 암호는 필요하지 않습니다.

```json
{
  "name": "",
  "publisher": "",
  "publisherDisplayName": ""
}
```

`npm run dist:store`로 새로 빌드합니다. `dist/store`에서 파일 이름에 `-preview`가 없는 x64 MSIX를 선택합니다. 제출 전 Partner Center의 앱 이름이 szImageViewer인지 확인합니다. 앱 버전 X.Y.Z는 Store에서 X.Y.Z.0으로 변환됩니다. 예를 들어 1.0.0은 1.0.0.0입니다.

## x64 및 ARM64 통합 제출

`npm run dist:store:bundle`을 실행하면 x64와 ARM64용 앱을 각각 빌드하고 두 MSIX의 체크섬을 확인해 하나로 묶습니다. Partner Center에는 `dist/store/*-x64-arm64.msixbundle` 한 개를 제출합니다. 번들과 개별 패키지에 같은 버전이 적용됩니다. ARM64 단독 빌드는 `npm run dist:store:arm64`로 실행합니다.

## 검증

- Microsoft MakeAppx로 패키지를 만들고 출력한 SHA-256을 같은 폴더의 체크섬과 대조합니다.
- Store 설치본의 파일 연결은 매니페스트에서 선언합니다. JPG와 PNG 등 이미지 파일을 탐색기에서 열어 확인하고 ZIP과 CBZ의 기본 연결이 유지되는지 확인합니다.
- 서명하여 설치한 테스트 패키지에서 Windows 앱 인증 키트 검사를 수행하고 Store 제출 화면의 검사 결과도 확인합니다.
- 제한된 기능 설명에는 Electron 데스크톱 앱이 사용자가 선택한 로컬 이미지와 압축 파일을 열고 탐색기와 클립보드 작업을 수행하기 위해 runFullTrust가 필요하다고 기재합니다.
- 이 스크립트는 제출, 인증서 설치, GitHub 게시를 수행하지 않습니다.
