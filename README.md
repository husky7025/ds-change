# 결보강 시간표 자동 탐색 (GitHub Pages 정적 버전)

대전동산고 결보강(수업 교체·보강) 탐색 웹앱의 GitHub Pages용 정적 버전입니다.  
서버 없이 `index.html` 하나만으로 동작하며, **구글 스프레드시트 실시간 연동**을 지원합니다.

## 파일 구성

| 파일 | 설명 |
|---|---|
| `index.html` | 앱 본체 (UI + 구글 시트 실시간 동기화 + 탐색 결과 + HWPX 생성 + 계획서 인쇄) |
| `engine.js` | 탐색 엔진 (시간표 파싱·교체/보강 탐색·공동공강·시뮬레이션) |
| `timetable.csv` | 시간표 백업 데이터 (CSV, 오프라인 및 구글 시트 연결 실패 시 Fallback용) |
| `timetable-sample.csv` | 시간표 양식 샘플 파일 |
| `결보강_탐색기_사용설명서.md` | 교사용 상세 사용 설명서 |
| `tests/engine-check.js` | 엔진 점검 스크립트 (`node tests/engine-check.js`) |

## 구글 스프레드시트 실시간 연동 운영 (⭐ 핵심)

- **깃허브에 시간표 파일을 매번 다시 올릴 필요가 없습니다!**
- 웹앱 접속 시 [기준 구글 스프레드시트](https://docs.google.com/spreadsheets/d/13hLG1pmVcUquG8gk_Q98uN87XfIqFVSJyd8H92acqZE/edit?gid=0#gid=0)에서 **최신 시간표를 실시간으로 자동 로드**합니다.
- 시간표가 바뀌면(학기 교체, 교사 시간표 수정 등) **구글 시트의 내용만 수정**하면 웹앱에 즉시 반영됩니다.
- 웹앱 상단의 **[🔄 시트 동기화]** 버튼을 누르면 언제든지 실시간으로 최신 시간표를 다시 읽어옵니다.
- 만약 인터넷이 불안정하거나 구글 시트 로드에 실패하면, 저장소에 포함된 백업 `timetable.csv`로 안전하게 자동 전환됩니다.

## 엔진 점검

`engine.js`를 고친 뒤에는 Node.js로 점검합니다. 같은 날 맞교환 제외, 연속 수업 제한, 교사명 안내 등 12가지를 확인합니다.

```
node tests/engine-check.js
```

다른 시간표로 점검하려면 `node tests/engine-check.js 시간표.csv`처럼 파일을 붙입니다.

## GitHub Pages 배포

1. 이 폴더의 파일들을 GitHub 저장소에 push
2. 저장소 Settings → Pages → Deploy from a branch → `main` / `/(root)` 선택
3. `https://<사용자명>.github.io/<저장소명>/` 으로 접속

## Apps Script 버전과의 차이

- ❌ **결보강대장 기능 제외**: 대장 저장/조회, 대장 반영 탐색이 없습니다. 원본 시간표 기준 정적 탐색만 수행합니다.
- ✅ 교체/보강 탐색, 공동 공강 탐색, 교체 전후 시뮬레이션, 계획서 인쇄(PDF), **HWPX 파일 다운로드**는 동일하게 동작합니다.
- 탐색 로직은 Apps Script 버전과 동등성 테스트를 통과했습니다.
