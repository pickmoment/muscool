# 모듈별 빌드

`npm run build`는 TypeScript 검사, Vite 프로덕션 빌드, 산출물 검증을 차례로 실행한다.
정적 사이트를 배포할 때는 `dist/` 전체를 함께 올린다. HTML과 자산의 경로는 상대 주소이며 페이지 이동은 해시를 사용한다.

| 디렉터리                          | 역할                                                      | 로드 시점                      |
| --------------------------------- | --------------------------------------------------------- | ------------------------------ |
| `assets/app/`                     | 앱 진입점, 경로 전환, 작품 상태 관리                      | 처음 접속할 때                 |
| `assets/vendor/`                  | React 런타임과 아이콘                                     | 처음 접속할 때                 |
| `assets/engine/`                  | 음악 모델과 재생 엔진을 각각 분리                         | 처음 접속할 때                 |
| `assets/features/`                | 시작, 편집, 작품 목록, 수업, 연습, 소리 설정, 녹음 재생기 | 해당 화면이나 기능을 사용할 때 |
| `assets/shared/`                  | 여러 화면이 함께 사용하는 컴포넌트와 로드 도우미          | 사용하는 모듈과 함께           |
| `assets/styles/`, `assets/fonts/` | 공통 스타일, 기능별 스타일과 글꼴                         | 연결된 모듈과 사용 글자에 따라 |
| `samples/`                        | 악기별 MP3                                                | 녹음 악기를 재생할 때          |

Vite가 생성하는 파일에는 내용에 따라 바뀌는 해시가 붙는다. `public/`에서 그대로 복사하는 샘플과 파비콘은 이름을 유지하므로 변경 시 캐시를 갱신해야 한다.

**새 곡 스케치**에는 기본 멜로디 입력 화면을 함께 싣는다. 모티프, 코드 진행, 악기 편성, 템플릿은 처음 선택할 때 따로 불러온다. 리듬과 베이스라인은 `BeatStart`, 곡 형식과 에너지 곡선은 `PlanStart`, 허밍·자유 작곡·무작위 생성은 `OtherStarts`를 공유한다. 무작위 생성기는 **무작위로 시작**을 누를 때 추가로 불러온다.

## 마디별 후보

`src/features/compose/CandidatePanel.tsx`는 자유 편집에서 선택한 파트의 후보 생성기만 동적으로 불러온다. `src/music/candidates/`의 `melody.ts`, `rhythm.ts`, `harmony.ts`, `bass.ts`는 각각 `assets/features/`에 별도 JS 파일로 빌드된다. 수업에서는 `src/music/measure.ts`의 `recommendMeasure`로 기본 후보를 만든다.

주변 마디를 읽는 `context.ts`, 후보를 정렬하고 중복을 제거하는 `rank.ts`, 임시 사본으로 미리 듣는 `audition.ts`는 네 파트가 공유한다.

## 구간 연결 설계

곡 구성 카드 사이의 버튼과 구간 편집 도구는 `SectionTransition.tsx`를 공유한다. 연결 설계를 열면 `assets/features/TransitionDesigner-[hash].js`와 전용 스타일을 불러온다. `src/music/transition/`에서 `lines.ts`는 선율과 베이스, `drums.ts`는 비트, `harmony.ts`는 연결 화음을 만든다. `design.ts`는 규칙을 조합하고 `window.ts`는 실제 재생 이벤트를 기준으로 원본과 후보의 미리 듣기 범위 및 마디별 표시를 계산한다.

## 구간 멜로디 설계

`src/features/compose/SectionDesignButtons.tsx`에서 여는 여섯 도구는 각각 독립적으로 로드된다. **구간 멜로디 설계**를 열면 `assets/features/MelodyDesigner-[hash].js`와 전용 스타일이 로드된다. 멜로디, 화성, 베이스, 텍스처, 다중 악기 편곡은 `SectionPreview.tsx`와 `src/music/sectionPreview.ts`로 재생 범위와 적용 동작을 공유한다.

`src/music/sectionMelody/`의 `phrases.ts`와 `transform.ts`가 소재를 악구로 전개한다. `pitch.ts`는 음역과 코드, 선율 윤곽에 맞춰 음높이를 정하고, `design.ts`는 마디 보호와 구간 확장을 반영한 사본을 만들어 같은 후보를 합친다.

## 구간 화성 설계

마디 편집기와 곡 구성 화면은 `src/features/compose/HarmonyButton.tsx`를 공유한다. **구간 화성 설계**를 처음 열 때 `HarmonyDesigner.tsx`를 동적으로 불러온다. 이 기능은 `assets/features/HarmonyDesigner-[hash].js`로 빌드된다. 새 곡의 코드 진행을 고르는 `HarmonyStart`, 한 마디 후보를 만드는 `harmony`와 독립적으로 로드된다.

`src/music/sectionHarmony/`의 `patterns.ts`는 조성별 진행을 제공하고 `plan.ts`는 구간 길이와 발전 방식, 화음 색채에 맞춰 코드를 배치한다. `rank.ts`는 기존 음과 화음 간 연결을 평가한다. `design.ts`는 마디 잠금을 반영하고 중복 후보를 정리한 뒤 미리 듣기와 적용에 쓸 사본을 만든다.

## 구간 베이스 설계

**구간 베이스 설계**를 열면 `assets/features/BassDesigner-[hash].js`와 전용 스타일을 불러온다. 한 마디 추천 모듈 `bass`와 독립적으로 로드된다. `src/music/sectionBass/`의 `rhythm.ts`가 마디별 시작 위치를 정하고 `pitch.ts`가 음높이와 다음 음 접근을 처리한다. `design.ts`는 잠금과 보호를 반영하고 중복 후보를 합친다. `BassMap.tsx`는 원본과 후보를 같은 음역으로 표시한다.

## 구간 리듬 설계

마디 편집기와 곡 구성 화면은 `src/features/compose/RhythmButton.tsx`를 공유한다. **구간 리듬 설계**를 처음 열 때 `lazy`와 `import()`로 `RhythmDesigner.tsx`를 불러온다. 빌드 결과는 `assets/features/RhythmDesigner-[hash].js`다. 한 마디 드럼 후보를 제공하는 `rhythm`과 독립적으로 로드된다.

`src/music/sectionRhythm/`의 `patterns.ts`는 장르 패턴을 현재 박자에 맞추고, `plan.ts`는 마디별 전개와 밀도·스윙을 계산한다. `design.ts`는 잠금과 입력 보호를 확인해 구간 사본을 만들고, `voices.ts`는 베이스와 멜로디의 음표를 배치한다.

## 구간 텍스처 설계

**구간 텍스처 설계**를 열면 `assets/features/TextureDesigner-[hash].js`와 전용 스타일을 불러온다. `EnergyCurve.tsx`가 마디별 그리기와 키보드 입력을 처리하고 `src/music/sectionTexture/design.ts`가 곡선 보간과 편성, 잠금을 반영해 후보를 만든다. `src/music/texture.ts`는 재생과 내보내기에 공통으로 적용할 음량과 연주 여부를 결정한다.

## 다중 악기 편곡

`OrchestraButton.tsx`는 마디 편집기, 곡 구성, 믹스와 출력에서 함께 쓴다. 편곡을 열 때만 `assets/features/OrchestraDesigner-[hash].js`와 전용 스타일을 불러온다. `src/music/sectionOrchestra/design.ts`의 빠른 편성은 템플릿에서도 쓴다. `orchestra.ts`와 `orchestraNotes.ts`는 저장과 연주에 필요한 음악 엔진에 포함한다. `sounding.ts`는 실제 연주 이벤트를 읽어 마디별 연주 여부와 미리 듣기 가능 여부를 판별한다.

## 검증

빌드 시 생성되는 `dist/.vite/manifest.json`의 `imports`는 정적 의존성이고 `dynamicImports`는 별도로 불러오는 모듈이다. `node scripts/check-build.mjs`로 기존 빌드를 다시 확인할 수 있다. 검증기는 파일 유무와 정적 의존성의 순환, 출발점별 화면과 파트별 후보 생성기, `MelodyDesigner`, `HarmonyDesigner`, `RhythmDesigner`, `BassDesigner`, `TextureDesigner`, `OrchestraDesigner`, `TransitionDesigner`, 샘플 재생기의 동적 분리, 음악·오디오 엔진의 별도 생성 여부를 검사한다. 녹음 MP3는 원본과 빌드 결과의 크기를 비교한다.

실제 요청을 보려면 `npm run preview`로 띄운 주소에서 브라우저 개발자 도구의 네트워크 탭을 연다. 캐시를 끄고 시작 화면으로 접속한 다음 작곡, 배우기, 리듬·음감 연습을 차례로 연다. 각 화면의 JS가 필요한 시점에 추가되고, 합성음만 연주하는 동안에는 녹음 MP3 요청이 없어야 한다.

후보 생성기의 분리를 확인하려면 자유 편집에서 멜로디 → 드럼 → 화음 → 베이스 순으로 탭을 연다. 각 생성기의 JS가 해당 파트를 처음 열 때 요청되는지 확인한다. 새로고침한 뒤 수업만 열면 이 네 파일을 요청하지 않아야 한다.

자유 편집에서 **화음** 탭을 열고 네트워크 탭에서 `HarmonyDesigner`를 검색한다. **구간 화성 설계** 버튼을 눌렀을 때 처음 요청되어야 한다. **드럼** 탭에서 **구간 리듬 설계**를 열어 `RhythmDesigner`도 같은 방식으로 확인한다. 창을 닫고 곡 구성 화면으로 이동해 다시 열면 이미 불러온 모듈을 재사용한다.

## 새 기능 추가

새 경로는 `src/app/App.tsx`의 `lazy`와 `Suspense` 경계에 연결한다. 여러 화면에서 쓰는 함수는 화면 컴포넌트에서 가져오기보다 `src/shared/` 또는 해당 도메인 모듈로 분리한다. 공통 엔진으로 묶을 파일만 `vite.config.ts`에 명시하고 개별 도구는 기본적으로 해당 기능의 의존성 그래프에 둔다. 독립적인 로드가 필요한 주요 진입점을 추가하면 `scripts/check-build.mjs`의 검증 대상에도 넣는다.

## 곡 전체 도구와 출력

곡 전체 구조 설계, 작곡 점검, 파트별 WAV 내보내기는 각각 `StructureDesigner`, `SongReview`, `StemExport`라는 동적 모듈과 전용 CSS로 빌드된다. ZIP 생성 코드는 내보내기 화면을 열 때 로드된다. `scripts/check-build.mjs`가 세 모듈의 독립적인 동적 진입점과 산출물 참조를 검사한다.
