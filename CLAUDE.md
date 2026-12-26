# 학급 관리 사이트 (classcheckprogram) 작업 안내

교사가 쓰는 교실 관리 사이트: 과제 체크, 번호 뽑기, **수학 확인**, 우리 반. 정적 웹앱(ES 모듈, 빌드 없음) + Firebase Firestore, Vercel 배포(`public/`).
운영 https://chatbotmaker-mauve.vercel.app/#math · 학교 PC 팝업은 `?popup=1`

**짝 저장소:** `JiHeeP/mathpractice`(학생용 수학 앱). 이 사이트는 그 앱의 Firestore를 **읽기만** 해서 그날 '했음/안 함'과 누적(벌 명단)을 계산한다.
계산식은 `public/js/lib/mathpractice.js`에 따로 들어 있으므로, 수학 앱 `js/levels.js`의 통과 규칙·오늘 목표·레벨 목록이 바뀌면 여기도 같이 바꿔 짝 PR로 낸다.

## 꼭 지킬 것
- 학생은 **번호로만**. 이름을 코드·파일·PR·메모에 새로 남기지 않는다.
- 수학 앱 Firestore에 쓰지 않는다. 반 코드를 어디에도 적지 않는다.
- 판정 규칙을 바꾸면 `PASS_VERSION`·`DONE_RULE`을 올려 저장된 계산을 다시 하게 한다(안 올리면 옛 결과가 남는다).
- PR 하나에 변경 하나.

## 합치기 기준 (선생님 결정 2026-12-27)
승인이 꼭 필요한 것: ① 후보가 3개 이상인 작업 ② 통과 기준(통과 규칙·한 판 문제 수·'했음' 판정) ③ 벌 명단(누적 계산·지난 기록 다시 세기) ④ 삭제.
나머지는 검사를 통과하면 승인 없이 합치고, 합친 뒤 전후 그림과 되돌리는 방법을 알린다.
이 사이트의 `lib/mathpractice.js` 판정 부분은 거의 다 ②·③에 닿는다 → 숫자표(누가 몇 회에서 몇 회로)를 붙여 승인받는다.

## 확인 절차
1. `npm test` (Node 22 이상) — PR마다 자동으로도 돈다(`.github/workflows/test.yml`).
2. 두 프로그램 대조 검사: `test/cross-app.test.js`. 옆 폴더 `../mathpractice`가 있으면 `npm test`에 포함되고, 없으면 건너뛴다. 같은 가짜 기록으로 통과 레벨·오늘 할 레벨·'했다'를 양쪽 계산식으로 구해 비교한다.
3. 서버가 필요한 검사 10개: `npm ci` 뒤 `npx -y firebase-tools@15 emulators:exec --only firestore --project demo-classroom "node --test test/store.test.js"`. 2026-12-27 현재 '수학: 결과를 room 캐시에…' 1개가 실패한다(까닭 미확인).
4. 화면이 바뀌면 `npm run dev` + 에뮬레이터로 열어 전후 그림을 찍는다(README 5장).
5. 합친 뒤: main 커밋의 Vercel 표시가 success인지 본다. 열어 둔 창은 저절로 새 버전을 받는다(`lib/update.js`).

## 어디에 무엇이 있나
| 파일 | 내용 |
|---|---|
| `public/js/lib/mathpractice.js` | 수학 앱 기록 읽기, 통과 계산(`addProgress`), 오늘 할 레벨(`todayLevel`), '했다' 판정(`judgeDay`), 누적·명단(`buildReport`) |
| `public/js/views/math.js` | 수학 확인 화면 |
| `public/js/store.js` | 이 사이트의 Firestore 저장소와 계산 캐시(mathBase·mathDays·mathPass) |
| `public/js/lib/schoolday.js` | 등교일·공휴일 계산 |
| `public/js/lib/update.js` | 새 버전 자동 반영 |
| `public/js/views/check.js` `draw.js` `class.js` | 과제 체크, 번호 뽑기, 우리 반(명단·수학 연동 설정) |
| `school-pc/` | 학교 PC 바탕화면 팝업 등록 파일 |
