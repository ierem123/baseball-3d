# 3D 프로야구 — ARCHITECTURE.md (16차 모듈 분리 기준)

> 기준 커밋: `3d35e17`(v0.15) → 16차 모듈 분리 커밋. **기능 0% 변경 · 순수 구조 분리·정리.**
> 원본 모놀리식 백업: `/workspace/backups/baseball-3d_before_16th_refactor.html` · git 태그 **`v0.15-monolith-backup`** (`git checkout v0.15-monolith-backup -- index.html` 로 즉시 원복 가능).

## 1. 한눈에 보는 구조

빌드 도구 없이 **정적 호스팅(Vercel / GitHub Pages)에서 그대로 동작**한다.
모든 JS는 **일반 `<script src>` + 전역 스코프 공유** 방식(ES module 아님 → `file://`·구형 웹뷰에서도 안전, 로드 순서 = 의존성 순서).
각 파일은 자기 독립적으로 `"use strict";`를 선언한다.

```
baseball-3d/
├── index.html                      27.2 KB  HTML 뼈대 + 오류 가드 + <script> 로드 순서 + boot() 1줄
├── ARCHITECTURE.md                 이 문서
├── assets/
│   └── styles.css                 149.4 KB  전체 CSS (원본 <style> 8블록 → ①~⑧ 섹션 주석으로 구분)
├── vendor/
│   └── three.min.js               589.3 KB  Three.js r128 (window.THREE)
├── data/                           순수 데이터 (의존성 없음 · 가장 먼저 로드)
│   ├── patch-notes.js               6.3 KB  PATCH_NOTES(v0.1~v0.15) + #pn-list 렌더
│   ├── teams-world.js              13.0 KB  TEAMS · 고교 104개교 · KBO 10 · MLB 30 · 팔레트 · 투수 이름 풀
│   └── kbo-rosters.js              21.1 KB  KBO_KITS + KBO_ROSTERS (10구단 140명 실제 2026 로스터)
├── engine/                         게임 엔진 (로드 순서 = 아래 표 순서)
│   ├── app-shell.js                12.5 KB  DOM 참조(canvas/$/ui) · WebAudio · 뷰포트/카메라 공유 상태 · 기본 상수/수식
│   ├── gameplay-sim.js             83.1 KB  시뮬 핵심: 상태 S · 투구 · 타격 · 물리 · 판정 · 볼넷
│   ├── fielding-play.js           109.2 KB  볼 인 플레이: 수비 AI · 송구/컷오프 · 포구/태그 · 주루 · 플레이 판정
│   ├── game-loop.js                12.1 KB  이닝/경기 종료 + 메인 tick(dt)
│   ├── core-scene.js               82.0 KB  Three.js 씬 · 절차 텍스처 · 챔피언스 필드 구장 · 파티클
│   ├── rigs.js                     31.7 KB  선수 모델(휴먼 리그) · 유니폼/등번호 · 머티리얼 공유 캐시/인스턴싱 풀
│   ├── poses-anim.js              134.6 KB  타자(마크 3) · 투수 · 포수 · 야수 · 주자 포즈/IK/애니메이션
│   ├── objects-camera.js           28.9 KB  엔진 오브젝트(공/궤적/존/조준선/링) · 방송 카메라 · RIGS 풀
│   ├── scene-sync.js               84.3 KB  매 프레임 씬 동기화 + 2D FX 오버레이(타이밍 링·ABS 판정)
│   ├── quality-boot.js             24.1 KB  그래픽 품질·FPS·자동 하향 · 엔진 부팅(setupScene/initEngine) · 입력 배선 · boot()
│   ├── rtts-defense.js             85.8 KB  RTTS 고정 포지션 직접 수비(이동·다이빙·포구·송구·수비 카메라 드래그)
│   ├── rtts-chance-highlight.js    63.4 KB  RTTS 찬스 전용 흐름(시뮬 스킵·도루 저지·기상) + 커리어 하이라이트 경기
│   ├── career-sim.js               32.0 KB  커리어 팀 오브젝트 · 투수 이름 순환 · 시즌/순위 시뮬 · 연봉/계약 · 커뮤니티
│   └── test-hooks.js               11.4 KB  검증용 window.__BB 훅 (전 모듈 로드 후 실행)
└── ui/                             화면/UI (DOM 조작 · 문자열 템플릿)
    ├── hud-comm.js                 18.6 KB  인게임 HUD · 배너/콜아웃 · KBO 문자 중계 · 추측 패드 · 구종 버튼
    ├── career-core.js              60.6 KB  커리어 상태/저장 · 스탯/성장/시즌 평가 · 오퍼/계약 · 결과 카드
    ├── career-hub.js               42.9 KB  커리어 허브 5탭(홈·훈련·순위/일정·병역·커뮤니티) 렌더 + 병역/훈련 규칙
    ├── title-ui.js                 24.5 KB  타이틀 화면 · 메뉴 · 설정/패치노트 모달 · 선수 설정 · 커리어 현황
    └── rot-button.js                5.0 KB  핸드폰 전용 화면 회전 버튼 · 자동 회전 토스트
```

전체 합계: **약 1,753 KB** (16차 이전 모놀리식 `index.html` 1,782 KB → 분리 후 `index.html` **27.2 KB** + 24개 파일).

## 2. 로드 순서 & 의존성 (index.html 하단 `<script>` 순서 고정)

| # | 파일 | 역할 | 의존(런타임) |
|---|------|------|------|
| 1 | `vendor/three.min.js` | Three.js r128 → `window.THREE` | — |
| 2 | `data/patch-notes.js` | 패치노트 데이터 + `#pn-list` 렌더 | `#pn-list` DOM |
| 3 | `data/teams-world.js` | 팀·클럽·팔레트·투수 풀 | — |
| 4 | `data/kbo-rosters.js` | KBO 키트·140명 로스터 (+ 로드 직후 `lineupObj` 후처리) | — |
| 5 | `engine/app-shell.js` | `canvas`·`$`·`ui`·사운드·`cam`·`W/H/DPR`·`GRAV`·`clamp/lerp/gauss` | — |
| 6 | `ui/hud-comm.js` | HUD·중계·구종 버튼 | app-shell (`ui`,`$`) |
| 7 | `engine/gameplay-sim.js` | `S`, 투구·타격·물리·판정 | teams-world, app-shell |
| 8 | `engine/fielding-play.js` | 수비 AI·송구·플레이 판정 | gameplay-sim |
| 9 | `engine/game-loop.js` | `finishHalf/finishGame/tick` | gameplay-sim, fielding-play, core-scene(`updateScoreboard3D`), hud-comm |
| 10 | `engine/core-scene.js` | 씬·텍스처·구장·파티클 (`T3`, `renderer/scene/camera3`, `mulberry32`) | three, app-shell |
| 11 | `engine/rigs.js` | `makeRig`, `bakeRigs`, 머티리얼 풀 | core-scene (`T3`, `toTexture`), app-shell |
| 12 | `engine/poses-anim.js` | IK·포즈·애니메이션 | rigs, core-scene (`T3`), app-shell |
| 13 | `engine/objects-camera.js` | `ENG`, 카메라, `RIGS`, `createRigs` | core-scene, rigs, poses-anim |
| 14 | `engine/scene-sync.js` | `syncEngine`, `drawFxOverlay` | objects-camera, poses-anim, gameplay-sim |
| 15 | `engine/quality-boot.js` | `QUALITY_CFG`, `perf`, `initEngine`, `initInput`, `boot`, `render` | 전 엔진 모듈 |
| 16 | `engine/rtts-defense.js` | RTTS 수비 본체 | gameplay-sim, fielding-play, objects-camera, scene-sync |
| 17 | `engine/rtts-chance-highlight.js` | RTTS 찬스 시뮬 + 하이라이트 경기(`hl*`) | rtts-defense, gameplay-sim, fielding-play |
| 18 | `ui/career-core.js` | 커리어 상태·성장·오퍼·결과 카드 | teams-world, gameplay-sim(`S`) |
| 19 | `ui/career-hub.js` | 허브 5탭 + 병역/훈련 규칙 | career-core, career-sim |
| 20 | `engine/career-sim.js` | 팀 오브젝트·시즌/순위·연봉·커뮤니티 | teams-world, kbo-rosters, career-core |
| 21 | `ui/title-ui.js` | 타이틀 메뉴·모달·현황 | career-core, career-hub, career-sim, game-loop, patch-notes |
| 22 | `engine/test-hooks.js` | `window.__BB` (+`.rtts`/`.hl`/`.career`) | 전 모듈 |
| 23 | `ui/rot-button.js` | 회전 버튼·토스트 (+`__BB.rot`) | test-hooks(`window.__BB`) |
| — | `index.html` 마지막 인라인 `<script>` | `try { boot(); } catch …` 1회 호출 | 전 모듈 |

**순서를 지켜야 하는 이유**
- 데이터 파일은 다른 파일의 최상위 초기화식(`let setupClub = CAREER_DEFAULT_CLUB.hs`, `TEAMS_BASE`, `KBO_ROSTERS` 후처리 등)이 로드 시점에 참조하므로 항상 맨 앞.
- `test-hooks.js`는 로드 즉시 모든 함수 참조를 잡으므로 **전 모듈 뒤**, `rot-button.js`는 `window.__BB`가 있어야 하므로 그 다음.
- `boot()`는 모든 `<script>`가 끝난 뒤 index.html 인라인 스크립트에서 호출된다.
- `quality-boot.js`(엔진 부팅/입력) 이후의 RTTS·커리어·타이틀 모듈은 `boot()` 시점에만 호출되므로 뒤에 와도 안전.

## 3. "이 기능은 어느 파일?" — 수정 위치 표

| 하고 싶은 것 | 고칠 파일 | 주요 함수 / 데이터 / 위치 |
|---|---|---|
| 타이틀 화면 문구·메뉴·설정 패널 | `ui/title-ui.js` (+ `index.html`의 `#panel-*` 마크업) | `initTitleUI`, `refreshTitleUI`, `openTitlePanel`, `renderCareerStatus` |
| 패치노트 항목 추가/수정 | `data/patch-notes.js` (맨 앞에 새 항목 + 이전 `latest:false`) (+ `index.html`의 버튼 `v0.15` 텍스트) | `PATCH_NOTES` |
| KBO 선수·등번호·스텟·구종 수정 | `data/kbo-rosters.js` | `KBO_ROSTERS[clubId].lineup / pitchers`, `KBO_KITS` |
| 고교 104개교 / KBO·MLB 구단 / 팀 컬러·팔레트 | `data/teams-world.js` | `CAREER_HS_TEAMS`, `CAREER_KBO_CLUBS`, `CAREER_MLB_CLUBS`, `CAREER_HS_PALETTE`, `TEAMS/TEAMS_BASE`, `PITCHER_POOL_*` |
| 투구 속도·구종 구속·arc(구종 책) | `engine/gameplay-sim.js` | `PITCH_BOOK`, `PITCH_ORDER`, `PITCH_RELEASE_A`, `computePitchVelocities`, `pitchBaseKmh` |
| AI 투수 구종 선택 / AI 타자 성향 | `engine/gameplay-sim.js` | `chooseAiPitchKey`, `releaseAiPitch`, `AI_APPROACHES`, `decideAiBatter` |
| 스윙 판정(타이밍·존·파울·헛스윙) | `engine/gameplay-sim.js` | `judgeUserSwing`, `swingWindows`, `predictCross`, `inZone`, `zoneCell`, `gradeFromPos` |
| 타구 물리(발사각·회전·비거리·홈런) | `engine/gameplay-sim.js` | `makeBattedBall`, `simulateBattedFlight`, `predictHR`, `startBattedBall`, `stepSpinAir` |
| 타자 폼(마크 3)·스윙/회수/배트플립 | `engine/poses-anim.js` | `STANCE`, `SWING_HC_K/BD_K/HL_K/HR_K`, `batterPoseAt`, `poseBatter`, `_finRootPose` |
| 투수 폼·투구 모션 | `engine/poses-anim.js` | `PITCH_ARM_R/L`, `PITCH_HIP_*`, `PITCH_FOOT_*`, `pitcherArm`, `posePitcher` |
| 포수·야수·주자 자세/달리기/다이빙 | `engine/poses-anim.js` | `poseCrouch`, `evalRunPose`, `poseFielder`, `ik2`, `poseArm`, `poseLeg` |
| 선수 몸(리그 메시)·유니폼·등번호 | `engine/rigs.js` | `makeRig`, `initSharedGeo/Mats`, `dressRig`, `bakeRigs`, `RIG_POOL` |
| 구장(챔피언스 필드)·담장·관중석·조명·스코어보드 | `engine/core-scene.js` | `buildField`, `buildStadium`, `buildSkyAndLights`, `paintFieldTexture`, `paintScoreboard`, `updateScoreboard3D` |
| 파티클·타격 스파크·슬라이딩 먼지 | `engine/core-scene.js` | `spawnParticles`, `spawnHitSparks`, `spawnSlideDust`, `spawnWallDust`, `updateParticles` |
| 카메라 구도·추적·흔들림 | `engine/objects-camera.js` | `computeCameraGoal`, `updateCamera`, `applyCameraNow`, `debugCam`, `snapPlayCamera` |
| 공·궤적 리본·존 오버레이·링·배트플립 오브젝트 | `engine/objects-camera.js` | `buildBallAndFx`, `buildZoneGroup`, `ENG` |
| 매 프레임 캐릭터/공/오버레이 동기화 | `engine/scene-sync.js` | `syncEngine` → `syncFielders/syncPitcher/syncCatcherAndUmp/syncBatter/syncRunners/syncBallAndTrail/syncParticles/syncOverlays/syncSparks` |
| 2D FX 오버레이(타이밍 링·ABS 판정·조준선) | `engine/scene-sync.js` | `drawFxOverlay`, `resetFxCanvas` |
| 그래픽 품질·FPS·60fps 자동 하향·일시정지 | `engine/quality-boot.js` | `QUALITY_CFG`, `applyQuality`, `applyDynDpr`, `initPerfUI`, `setPaused` |
| 화면 크기/리사이즈·엔진 초기화·입력 배선·boot | `engine/quality-boot.js` | `resize`, `setupScene`, `initEngine`, `initInput`, `boot`, `render` |
| 수비 AI(내야/외야 추격)·컷오프·송구 | `engine/fielding-play.js` | `updateFieldersAI`, `computeGroundChaser`, `assignOutfieldCutoff`, `beginThrow`, `releaseThrow`, `resolveThrowArrival`, `onCatch` |
| 주루·슬라이딩·태그업·홈런·파울 처리 | `engine/fielding-play.js` | `updateRunners`, `goOnHit`, `startHomeRunRunners`, `onHomeRun`, `resolveFoulBallInPlay` |
| 플레이 결과 판정(아웃/세이프/실책) | `engine/fielding-play.js` | `updatePlay`, `endPlay`, `hardResolvePlay`, `onRunnerScores` |
| 하프 이닝/경기 종료·승패·스코어 | `engine/game-loop.js` | `simHalfRuns`, `finishHalf`, `afterPlay`, `finishGame`, `tick` |
| 인게임 HUD(점수판·카운트·베이스·배지) | `ui/hud-comm.js` | `updateHUD`, `updateLiveHUD`, `liveBases`, `updateGuessPad`, `buildPitchGrid` |
| 배너·판정 콜아웃 | `ui/hud-comm.js` | `showBanner`, `showCallout`, `gradeColor` |
| KBO 문자 중계 티커/로그 | `ui/hud-comm.js` | `commSay`, `renderCommLog`, `setCommOpen`, `placeCommWrap` |
| RTTS 수비 이동·다이빙·포구·송구 버튼·베이스 커버 | `engine/rtts-defense.js` | `rttsTick`, `rttsBindInput`, `rttsTryField`, `rttsOnAirCatch`, `rttsOnGroundPick`, `rttsHoldBall`, `rttsStartThrow`, `rttsThrowInput`, `rttsPivotReceive` |
| RTTS 수비 카메라·드래그 회전 | `engine/rtts-defense.js` | `rttsComputeCameraGoal`, `rttsCamDragStart/Move/End/Tick` |
| RTTS 찬스 확률·시뮬 스킵·도루 저지·다이빙 기상 | `engine/rtts-chance-highlight.js` | `RTTS_CHANCE_P`, `rttsSimStep`, `rttsTryChance`, `rttsRollChance`, `rttsSteal*`, `rttsBeginGetup` |
| 커리어 하이라이트 경기(내 타석/수비만 직접) | `engine/rtts-chance-highlight.js` (+ `ui/career-hub.js`의 `hl-badge`) | `HL_INNINGS`, `hlNewState`, `hlSimStep`, `hlFinishHalf`, `hlEnterBatting`, `hlAtBatPlan` |
| 커리어 스탯·OVR·성장/시즌 평가·오퍼/계약·결과 카드 | `ui/career-core.js` | `CAREER_*` 상수, `newCareer`, `careerSanitize`, `careerOvr`, `careerScoreSeason`, `careerApplySeasonGrowth`, `careerMakeOffers`, `careerApplyGame`, `showCareerResult` |
| 커리어 허브 5탭 UI | `ui/career-hub.js` | `openCareerHub`, `careerHubSetTab`, `renderCareerHub`, `careerHub*Html`, `careerSetTraining` |
| 병역·집중 훈련 규칙 | `ui/career-hub.js` | `CAREER_MIL`, `CAREER_TRAINING`, `careerMil`, `careerMilAct`, `careerMilSeasonCheck`, `careerTrainingBonus` |
| 커리어 팀 오브젝트(KBO 실제 로스터/고교 컬러/MLB)·선발 로테이션 | `engine/career-sim.js` | `careerTeamObject`, `careerApplyTeamsForMatch`, `careerClubStrength`, `careerClubRankHint` |
| 커리어 리그 시즌·순위 시뮬·연봉/계약 조건·커뮤니티 글 | `engine/career-sim.js` | `careerBuildSeason`, `careerSimLeagueRound`, `careerStandingsView`, `careerTermsFor`, `careerCommAdd`, `careerCommOpinion` |
| 스타일(색·레이아웃·반응형·모달) | `assets/styles.css` | ①base ②hub6 ③hl7 ④hl8 ⑤rot10 ⑥slim11 ⑦patch14 ⑧hud15 섹션 |
| 화면 마크업(버튼·패널·모달 DOM) | `index.html` | `<body>` 안 마크업 (`#title-screen`, `#patch-notes-modal`, `#career-hub`, HUD…) |
| 검증용 훅(테스트에서 쓰는 API) | `engine/test-hooks.js` | `window.__BB`, `__BB.rtts`, `__BB.hl`, `__BB.career`, `__BB.rot` |

## 4. 패치할 때 지킬 규칙

1. **전역 스코프 공유**: 모든 최상위 `const/let/function`은 다른 파일에서 그대로 보인다. **같은 이름을 다시 `const/let`으로 선언하면 SyntaxError**(그래서 파일마다 헤더 주석에 소유 모듈을 명확히 적는다). 새 전역 이름은 기존 870개 이름과 겹치지 않게.
2. **`"use strict";` 유지**: 각 파일 첫 문장. 원본 IIFE의 strict 의미를 그대로 보존한다.
3. **새 파일 추가 시**: `index.html` 하단 `<script src="...">` 목록의 올바른 위치(의존성 순서)에 추가하고 이 문서 표를 갱신.
4. **로드 시점에 실행되는 코드 주의**: 최상위 초기화식(`const X = f()`)은 반드시 **자기보다 먼저 로드된** 파일의 것만 참조할 수 있다(함수 호이스팅은 파일 내부에서만 유효). 실행은 `boot()` 이후 런타임에만 하는 것이 원칙.
5. **DOM/이벤트 리스너 등록 순서**: 파일 로드 순서 = 원본에서 등록하던 순서와 동일하게 유지(`app-shell`의 사운드 unlock → `quality-boot`의 resize → `rot-button`의 resize/orientationchange).
6. **데이터만 바꿀 때는 `data/`만, 모양만 바꿀 때는 `assets/styles.css`(+ `index.html` 마크업)만** 건드리면 된다.
7. **검증 없이 배포 금지**: 아래 5장 절차(문법 체크 → 로컬 Playwright → 라이브 Vercel 200/오류 0)를 통과한 뒤 커밋.

## 5. 16차에서 정리한 데드코드 (0회 참조 확인 후 제거)

JS 15건 (전 파일 grep + AST 참조 분석으로 0회 참조 확인):

| 이름 | 원래 위치 | 비고 |
|---|---|---|
| `snapCam` | app-shell | 미사용 1줄 함수 |
| `dist2D` | app-shell | 미사용 헬퍼 |
| `buildGuessPad` | hud-comm | 미사용(정적 마크업으로 대체된 잔재) |
| `lastActionLabel` | hud-comm | 미사용 변수 |
| `paintCrowd` | core-scene | 미사용(→ `paintCrowdDense` 사용 중) |
| `paintPitcherRubber` | core-scene | `return null` 스텁 |
| `skyMats` | core-scene | 미사용 객체 |
| `makeArcBowl` | core-scene | 미사용 지오메트리 헬퍼 |
| `CATCHER_GEAR_MAT` | rigs | 미사용 상수 |
| `GLOVE_TEX` | rigs | 선언만 되고 미사용(→ 선언 목록에서 제거) |
| `recEase` | poses-anim | 구 타자 회수 곡선(마크 3 이전 잔재) |
| `mixBatterPose` | poses-anim | 구 회수 블렌더(마크 3 이전 잔재) |
| `BAT_RDY_POSE` | poses-anim | 미사용 |
| `REC_HC_K` / `REC_BD_K` / `REC_HL_K` / `REC_HR_K` | poses-anim | 구 회수 키프레임 4종 + 관련 주석 |
| `getNumTex` | objects-camera | 미사용 |
| `camSnapFromEngine` | objects-camera | 미사용 변수(→ `let camCat = ""`) |
| `CAREER_AGE_START` | career-hub | 미사용 상수 |
| `careerNextOpponentId` | career-sim | 미사용 |

CSS 2건 (HTML/JS 어디에도 등장하지 않는 셀렉터): `.dock-top`(1줄) · `.co-txt` 계열 규칙 14줄 (현재 마크업은 `.co-top/.co-name` 사용).
그 외 `/*__PART3_END__*/` 같은 임시 마커 주석 제거.

> 원칙: **1%라도 동작 영향이 의심되면 보존.** 위 목록 외의 코드·주석은 손대지 않았다.

## 6. 검증 방법 (16차 기준)

- **문법**: 각 `.js` 23개 파일을 `esprima.parseScript` 로 전수 파싱 → ALL OK.
- **로컬 스모크/회귀**: `python3 /workspace/tmp/refactor16/verify16.py local` (25개 리소스 200 · 4xx 0 · pageerrors 0 · consoleErrors 0 · 타이틀 · 패치노트 15개 · 바로 한 판 타격 · KBO 140명/양현종 구종 한정 · RTTS 이동/포구/송구/드래그 · 허브 5탭 · 스크린샷 `title_1280.png` / `ingame_bat_844.png`).
- **15차 회귀 91체크**: `/workspace/tmp/task15/verify15.py` (PORT만 바꾼 사본) → 91 OK / 0 FAIL.
- **커리어 UI e2e**: `/workspace/tmp/career-hub/e2e_ui.py` → 9 OK ALL PASS.
- **하이라이트 경기 e2e**: `/workspace/tmp/career-highlight/e2e_highlight.py` → 12 OK / 1 FAIL(원본 모놀리식에서도 동일하게 나오는 기존 테스트 기대치 문제 — 8차 `HL_SIM_DELAY=0.07` 변경 이후 `sims>=20` 기준이 낡음. 분리 회귀 아님).
- **라이브**: `python3 /workspace/tmp/refactor16/verify16.py live` → `https://kbo-baseball-3d.vercel.app/` 기준 동일 체크(25개 파일 HTTP 200 · 404 0 · pageerrors 0).

## 7. 백업 / 원복

- 파일 백업: `/workspace/backups/baseball-3d_before_16th_refactor.html` (1,824,107 B, 18,137줄)
- git 태그: `v0.15-monolith-backup` → `3d35e17`
- 원복: `git -C repos/baseball-3d checkout v0.15-monolith-backup -- index.html` 후 Vercel 재배포(새 폴더 `assets/ data/ engine/ ui/ vendor/` 는 삭제해도 무방).
