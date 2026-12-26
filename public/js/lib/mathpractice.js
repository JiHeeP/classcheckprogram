// 분수 연산 마스터(mathpractice) 읽기 — 예전 math_alert.py 를 옮긴 것
// mathpractice 의 Firestore 는 반 코드만 알면 명단·기록을 읽을 수 있다 (REST, 키는 공개용 웹 키).
// 브라우저와 Node(테스트) 양쪽에서 동작한다.

import { SchoolCalendar, parseOffDays, todayKST, timeKST, label, addDays } from './schoolday.js';

export const DEFAULT_PROJECT_ID = 'mathpractice-1d8f9';
export const DEFAULT_API_KEY = 'AIzaSyD-0OnV9CfNbglUojNh1Sz-WpVzZImereY';
const TIMEOUT_MS = 15000;

// 분수 연산 마스터의 레벨 (mathpractice js/levels.js 기준). 값은 도전 문제 수(chalQ)
//   만점: L1 90점부터 레벨당 +5 (L9-2 는 나중에 끼워 넣어 133 고정)
//   통과(다음 레벨 도전이 열림): 만점 - 허용 오답 × 2점. 허용 오답은 문제 10개 이하면 1개, 아니면 2개
export const LEVEL_CHAL_Q = {
  L1: 20, L2: 20, L3: 20, L4: 20, L5: 20, L6: 20, L7: 20, L8: 20, L9: 20, 'L9-2': 10, L10: 20, L11: 10,
  L12: 20, L13: 10, L14: 20, L15: 8, L16: 15, L17: 8, L18: 15, L19: 20, L20: 20, L21: 20, L22: 20,
  L23: 10, L24: 10, L25: 8, L26: 8, L27: 15,
  L28: 10, L29: 10, L30: 8, L31: 8, L32: 15, L33: 10, L34: 10, L35: 8, L36: 15,
};
export const LEVEL_ORDER = Object.keys(LEVEL_CHAL_Q);
const LEVEL_MAX = {};
LEVEL_ORDER.filter((lv) => lv !== 'L9-2').forEach((lv, i) => { LEVEL_MAX[lv] = 90 + i * 5; });
LEVEL_MAX['L9-2'] = 133;

export function passScore(level) {
  if (!LEVEL_MAX[level]) return Infinity;
  // 점수만 있는 예전 기록용 — 20문제였다가 10문제로 줄인 레벨(WAS_Q)은 예전 판이 20문제였으므로 그때 기준(만점 − 4)
  const q = WAS_Q.has(level) ? 20 : LEVEL_CHAL_Q[level];
  return LEVEL_MAX[level] - (q <= 10 ? 1 : 2) * 2;
}

// 기초 연산 B1~B10 (mathpractice 2026-11-17 추가). 항상 열려 있고, 줄(뺄셈·곱셈·나눗셈·약수와 배수)마다 쉬운 것부터.
//   값은 도전 문제 수(chalQ). 통과는 '한 판 안'에서만 판정한다 (아래 passWindow)
export const BASIC_LINES = { sub: ['B1'], mul: ['B2', 'B3', 'B4'], div: ['B5', 'B6', 'B7', 'B8'], fm: ['B9', 'B10'] };
export const BASIC_ORDER = [...BASIC_LINES.sub, ...BASIC_LINES.mul, ...BASIC_LINES.div, ...BASIC_LINES.fm];
//   B3·B7 은 2026-11-19 에 20문제 → 10문제로 줄었다 (mathpractice levels.js). 그 전의 20문제 판은 그때 규칙(20문제 중 18개)으로 본다
const BASIC_CHAL_Q = { B1: 20, B2: 20, B3: 10, B4: 10, B5: 20, B6: 20, B7: 10, B8: 10, B9: 10, B10: 10 };
// 소수의 곱셈 D1~D6 · 도형의 넓이 A1~A6 (mathpractice 2026-11-18~20 추가). 분수·소수처럼 앞 레벨을 통과해야 열리고,
//   통과도 분수·소수와 같은 '이어 붙이는 창'. WAS_Q: 20문제였다가 10문제로 줄인 레벨(2026-11-19) — 예전 20문제 판은 20문제 중 18개
export const DMUL_ORDER = ['D1', 'D2', 'D3', 'D4', 'D5', 'D6'];
export const AREA_ORDER = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'];
const TRACK_CHAL_Q = {
  D1: 10, D2: 10, D3: 10, D4: 10, D5: 10, D6: 10,
  A1: 20, A2: 10, A3: 10, A4: 10, A5: 10, A6: 10,
};
//   2026-12-20: 3구역 4지선다 L24·L29·L34 와 D1·D2·D5·D6 도 20 → 10문제 (mathpractice levels.js wasQ)
const WAS_Q = new Set(['D3', 'A2', 'A3', 'A4', 'A5', 'A6', 'L24', 'L29', 'L34', 'D1', 'D2', 'D5', 'D6']);
// 잠기는 트랙 — 학생 화면에 보이는 순서 (기초 다음). mathpractice levels.js TRACKS 와 같음
const LOCKED_TRACKS = [LEVEL_ORDER, DMUL_ORDER, AREA_ORDER];
const ALL_ORDER = [...BASIC_ORDER, ...LEVEL_ORDER, ...DMUL_ORDER, ...AREA_ORDER];
// 5학년 복습 6·7구역 (mathpractice 2026-12-18 추가). 늘 열려 있고 '오늘 할 것'·'모든 레벨 통과'에는 넣지 않는다.
//   한 판 = 주제 × 5문제. 통과는 최근 한 판 길이만큼 보고 10문제마다 1개까지 틀려도 됨 (mathpractice levels.js passWindow)
const REVIEW_CHAL_Q = {
  R1: 20, // 1학기 종합 (잠깐 운영에 있던 것 — 예전 기록용)
  R11: 10, R12: 15, R13: 10, R14: 20, R15: 20, R16: 10,
  R21: 10, R22: 20, R23: 15, R24: 10, R25: 15, R26: 10,
};
// 주제마다 한 단계(R1-1~R1-17 · R2-1~R2-16, 5문제 다 맞혀야 통과)로 바뀌어도 그대로 세도록 미리 넣어 둔다
for (let i = 1; i <= 17; i += 1) REVIEW_CHAL_Q[`R1-${i}`] = 5;
for (let i = 1; i <= 16; i += 1) REVIEW_CHAL_Q[`R2-${i}`] = 5;
const isReview = (level) => Object.prototype.hasOwnProperty.call(REVIEW_CHAL_Q, level);
const CHAL_Q = { ...LEVEL_CHAL_Q, ...BASIC_CHAL_Q, ...TRACK_CHAL_Q, ...REVIEW_CHAL_Q };
const isBasic = (level) => Object.prototype.hasOwnProperty.call(BASIC_CHAL_Q, level);

/** 같은 트랙(기초는 같은 줄) 안에서 다음 레벨 이름 (마지막이면 '') — mathpractice levels.js nextInTrack 과 같음 */
export function nextLevel(level) {
  const list = isBasic(level) ? Object.values(BASIC_LINES).find((l) => l.includes(level))
    : LOCKED_TRACKS.find((t) => t.includes(level)) || [];
  const i = list.indexOf(level);
  return i >= 0 && i < list.length - 1 ? list[i + 1] : '';
}

// ---------------------------------------------------------------------------
// 통과 판정 — mathpractice js/levels.js 의 computeProgress 와 똑같이 센다 (2026-11-17 개편)
//   시간은 통과에 넣지 않는다. 맞힌 개수만 본다.
//   - 분수·소수(L): 문제별 정오(seq '1101…')를 여러 판에 걸쳐 시간 순서대로 이어 붙여
//                    최근 20문제 중 18개(문제 10개 이하 레벨은 최근 10문제 중 9개)를 맞히면 통과.
//                    중간에 그만둔 판(aborted)과 일찍 통과한 판(passed_early, 점수 없음)도 들어간다.
//   - 기초(B): 한 판 안에서만. 20문제 중 18개(10문제 레벨은 10문제 중 9개)
//   - seq 가 없는 예전 기록: 예전 규칙(끝까지 푼 판의 점수 ≥ 통과 점수)
//   mathpractice 의 규칙이 바뀌면 여기도 같이 바꿔야 한다.
// ---------------------------------------------------------------------------

const allowedWrong = (level) => (CHAL_Q[level] <= 10 ? 1 : 2);

/**
 * 판이 지금 문제 수보다 길면 예전에 더 긴 판(20문제)으로 푼 기록이다 (B3·B7: 2026-11-19 20 → 10).
 * 그런 판은 그때 규칙(20문제 중 18개)으로 본다 — mathpractice runPassed 와 같음
 */
const OLD_WINDOW = { size: 20, need: 18 };
const isOldRun = (level, seq) => (isBasic(level) || WAS_Q.has(level)) && seq.length > CHAL_Q[level];

/** 통과 판정 창 {size, need, run}. run: 한 판 안에서만 판정(기초) */
export function passWindow(level) {
  if (isBasic(level)) {
    const size = CHAL_Q[level];
    return { size, need: size - allowedWrong(level), run: true };
  }
  if (isReview(level)) {
    const size = CHAL_Q[level];
    return { size, need: size - Math.floor(size / 10), run: false };
  }
  const size = CHAL_Q[level] <= 10 ? 10 : 20;
  return { size, need: size - allowedWrong(level), run: false };
}

const SEQ_RE = /^[01]{1,400}$/;
const countOnes = (s) => [...s].reduce((n, c) => n + (c === '1' ? 1 : 0), 0);

/** 연속 size 문제 안에서 가장 많이 맞힌 개수 (푼 문제가 size 보다 적으면 푼 것 전체에서) */
export function bestWindow(seq, size) {
  if (seq.length <= size) return countOnes(seq);
  let n = countOnes(seq.slice(0, size));
  let best = n;
  for (let i = size; i < seq.length; i += 1) {
    n += (seq[i] === '1' ? 1 : 0) - (seq[i - size] === '1' ? 1 : 0);
    if (n > best) best = n;
  }
  return best;
}

/** 기록을 날짜·시각 순서로 (통과 창은 푼 순서대로 이어 붙여야 해서) */
const byTime = (a, b) => (a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : (a.ts || 0) - (b.ts || 0));

/**
 * 기록 → 통과 기록에 더하기 (mathpractice 와 같은 규칙, 위 설명).
 *   passes  = {번호: {레벨: 처음 통과한 날}}
 *   windows = {번호: {레벨: 최근 문제 정오 '1101…'}} — 분수·소수 레벨의 이어 붙이는 창 (다음에 이어서 셈)
 *   hits    = {번호: {레벨: {날짜: {c: 그날 연속 창 안에서 가장 많이 맞힌 개수, n: 그날 푼 문제 수}}}} — '했다' 판정용
 * 같은 기록을 두 번 넣으면 창이 틀어지므로, 부르는 쪽이 한 번씩만 넣는다.
 */
export function addProgress(passes, windows, rows, hits = {}) {
  const daySeq = new Map(); // '번호|레벨|날짜' → 그날 이어 붙인 seq
  const dayOld = new Set(); // 그날 예전 긴 판(20문제)이 있는 '번호|레벨|날짜' → 맞힌 개수를 20문제 창으로 잼
  for (const r of [...rows].sort(byTime)) {
    if (!CHAL_Q[r.level] || !r.dateKey || (r.mode !== 'challenge' && r.mode !== 'aborted')) continue;
    const mine = passes[r.no] || (passes[r.no] = {});
    const pass = () => { if (!mine[r.level] || r.dateKey < mine[r.level]) mine[r.level] = r.dateKey; };
    if (typeof r.seq === 'string' && SEQ_RE.test(r.seq)) {
      const key = `${r.no}|${r.level}|${r.dateKey}`;
      if (!isReview(r.level)) daySeq.set(key, (daySeq.get(key) || '') + r.seq); // 복습은 통과만 보고 '지난번보다' 비교는 안 함
      if (isOldRun(r.level, r.seq)) dayOld.add(key);
      const w = passWindow(r.level);
      if (w.run) {
        if (countOnes(r.seq) >= (isOldRun(r.level, r.seq) ? OLD_WINDOW.need : w.need)) pass();
      } else {
        // 창은 최근 20문제까지 들고 있고, 지금 창 크기(10문제 레벨은 10)만큼 본다. 예전 20문제 판은 20문제 중 18개
        const ww = isOldRun(r.level, r.seq) ? OLD_WINDOW : w;
        const myWin = windows[r.no] || (windows[r.no] = {});
        let h = myWin[r.level] || '';
        for (const c of r.seq) {
          h = (h + c).slice(-Math.max(OLD_WINDOW.size, w.size));
          const last = h.slice(-ww.size);
          if (last.length >= ww.need && countOnes(last) >= ww.need) pass();
        }
        myWin[r.level] = h;
      }
    } else if (r.seq == null) {
      const score = challengeScore(r);
      if (score != null && score >= passScore(r.level)) pass();
    }
  }
  for (const [key, seq] of daySeq) {
    const [no, level, date] = key.split('|');
    const byDate = ((hits[no] || (hits[no] = {}))[level] || (hits[no][level] = {}));
    const size = dayOld.has(key) ? OLD_WINDOW.size : passWindow(level).size;
    const prev = byDate[date] || { c: 0, n: 0 };
    // 같은 날 기록이 나눠 들어와도(드묾) 창은 그날 몫끼리만 — 뒤에 온 몫은 따로 재서 큰 값을 남긴다
    // s: 맞힌 개수를 잰 창 크기. 창 크기가 다른 날(문제 수가 바뀌기 전)끼리는 비교하지 않는다
    byDate[date] = { c: Math.max(prev.c, bestWindow(seq, size)), n: prev.n + seq.length, s: size };
  }
  return { passes, windows, hits };
}

/** 화면에 늘어놓는 순서 (기초 → 분수·소수 → 소수의 곱셈 → 도형의 넓이) */
const sortIndex = (level) => {
  const i = ALL_ORDER.indexOf(level);
  return i < 0 ? ALL_ORDER.length : i;
};

const levelIndex = (level) => {
  const i = LEVEL_ORDER.indexOf(level);
  return i < 0 ? LEVEL_ORDER.length : i;
};

/** 점수로 인정되는 도전 기록이면 점수, 아니면 null (중도 포기·문제 수 미달은 점수로 안 침) */
function challengeScore(r) {
  if (r.mode !== 'challenge' || r.score == null || Number.isNaN(Number(r.score))) return null;
  if (typeof r.totalQuestions === 'number' && CHAL_Q[r.level] && r.totalQuestions < CHAL_Q[r.level]) return null;
  return Number(r.score);
}

/**
 * 화면 레벨 이름 — mathpractice와 같은 규칙(선생님 결정 2026-11-20, 2026-12-18 숫자로 바꿈).
 *   1 기초 연산(B1~B10 → 1-1~1-10) · 2 분수·소수 기초(L1~L22, L9-2 = 2-10 → 2-1~2-23)
 *   3 분수의 곱셈(L23~L36 → 3-1~3-14) · 4 소수의 곱셈(D1~D6 → 4-1~4-6) · 5 도형의 넓이(A1~A6 → 5-1~5-6)
 *   6 1학기 복습(R1-1~R1-17 → 6-1~6-17) · 7 2학기 복습(R2-1~R2-16 → 7-1~7-16) — 2026-12-20 단원 안 주제마다 한 단계
 *   예전 단원 돌(R11~R16 · R21~R26, 2026-12-18 ~ 12-20) 기록은 '옛 6-1단원'처럼 보인다
 * 기록·판정은 속 이름(B1·L1·D1·A1·R11)을 그대로 쓰고, 화면에 보일 때만 바꾼다. 모르는 이름은 그대로.
 */
const C_FROM = LEVEL_ORDER.indexOf('L23');
export function levelName(level) {
  if (!level) return level || '';
  const i = LEVEL_ORDER.indexOf(level);
  if (i >= 0) return i < C_FROM ? `2-${i + 1}` : `3-${i - C_FROM + 1}`;
  const t = /^R([12])-(\d+)$/.exec(level);
  if (t) return `${Number(t[1]) + 5}-${t[2]}`;
  const r = /^R([12])([1-9])$/.exec(level);
  if (r) return `옛 ${Number(r[1]) + 5}-${r[2]}단원`;
  const m = /^([BDA])(\d+)$/.exec(level);
  return m ? `${{ B: 1, D: 4, A: 5 }[m[1]]}-${m[2]}` : level;
}

// 마지막 레벨(지금은 L36). 이 레벨을 통과한 학생은 모든 레벨을 끝낸 것이라 수학 확인에서 자동으로 뺀다.
// 레벨이 더 늘면 마지막 레벨도 따라서 바뀐다.
export const FINAL_LEVEL = LEVEL_ORDER[LEVEL_ORDER.length - 1];
export const FINAL_PASS_SCORE = passScore(FINAL_LEVEL); // L36: 261

// 누적 세기: 이 날부터 등교일마다 '안 한 날'을 세고, 이 횟수 이상이면 벌 대상으로 따로 보여 준다
export const DEFAULT_COUNT_START = '2026-10-08';
export const DEFAULT_LIMIT = 3;

// '했다' 기준 (날짜마다 그날 쓰던 기준으로 센다 → 이미 쌓인 누적은 바뀌지 않는다)
//   ~ 11/1        : 접속만 해도 '했다'
//   STRICT_FROM ~ : 연습·도전 기록이 있어야 '했다'. 접속만 한 학생은 '안 함' (11/3 에 바뀜, 11/2 부터)
//   LEVEL_FROM ~  : 게다가 '자기 최고 레벨'(그날 전까지 통과한 가장 높은 레벨의 다음 레벨)을 풀어야 '했다'.
//                   그보다 낮은 레벨만 풀었으면 '안 함' (11/4 에 바뀜, 11/3 부터)
//   SCORE_FROM ~  : 게다가 자기 최고 레벨을 '도전'해서 전날 점수를 넘어야 '했다'.
//                   전날 점수 = 그 레벨을 도전한 가장 최근 날(그날 전)의 가장 높은 점수. 같으면 못 넘은 것.
//                   그 레벨 도전이 처음이면 도전만 끝까지 하면 '했다'. 연습만 했으면 '안 함' (11/16 에 바뀜, 11/16 부터 — 11/17 아침 화면부터 보임)
//   HIT_FROM ~    : mathpractice 개편(11/17)에 맞춘 기준. '어제보다 상승'은 그대로, 재는 것을 점수 → 맞힌 개수로.
//                   자기 레벨 = 학생 화면 '오늘 할 것' 첫째 레벨 (통과 못 한 기초가 있으면 기초, 없으면 분수 다음 레벨).
//                   그 레벨을 그날 ① 통과했거나 ② 연속 20문제(10문제 레벨은 10문제) 안에서 가장 많이 맞힌 개수가
//                   그 레벨을 마지막으로 푼 날보다 많으면 '했다'. 같으면 못 넘은 것.
//                   ③ 그 레벨을 처음 푸는 날(맞힌 개수 기록이 없으면)은 20문제(10문제 레벨은 10문제)를 채우면 '했다'.
//                   ④ 복습(6·7구역) 단계를 그날 처음 통과해도 '했다' (선생님 요청 2026-12-24, 복습이 생긴 REVIEW_FROM 부터 셈).
//                   (점수를 안 쓰는 까닭: 새 앱은 통과한 판을 점수 없이 저장하고, 점수는 통과 못 한 판에만 남는다)
export const STRICT_FROM = '2026-11-02';
export const LEVEL_FROM = '2026-11-03';
export const SCORE_FROM = '2026-11-16';
export const HIT_FROM = '2026-11-18';
// TRACKS_FROM ~ : 소수의 곱셈·도형의 넓이 트랙까지 센다 (선생님 결정 2026-11-23). 분수·소수(L36)와 기초를 끝낸 학생도
//                 '오늘 할 것'(학생 화면과 같음)이 소수의 곱셈 → 도형의 넓이로 이어지고, 세 트랙을 모두 끝내야 '모든 레벨 통과'.
//                 그 전 날은 예전처럼 L36 + 기초를 끝내면 다 끝낸 것 (이미 쌓인 누적은 바뀌지 않게)
export const TRACKS_FROM = '2026-11-23';
// 기준(DONE_RULE)이 PREV_DONE_RULE 에서 바뀐 것이면 RECHECK_FROM 부터의 날만 다시 센다 (그 전 날은 결과가 같아서)
const PREV_DONE_RULE = 'record-from-2026-11-02-level-from-2026-11-03-score-from-2026-11-16-hit-from-2026-11-18';
const RECHECK_FROM = '2026-11-19';
const PREV_DONE_RULE_2 = `${PREV_DONE_RULE}-q10-${RECHECK_FROM}`; // B3·B7 10문제 반영 뒤 (트랙 추가 전)
const PREV_DONE_RULE_3 = `${PREV_DONE_RULE_2}-tracks-${TRACKS_FROM}`; // 트랙 추가 뒤 (늦게 올라온 기록 반영 전)
// 늦게 올라온 기록 반영(2026-11-26): 그 전 저장본은 늦게 올라온 기록을 빠뜨렸을 수 있어 HIT_FROM 부터 다시 센다
const LATE_FROM = HIT_FROM;
// 기준이 바뀌면 이 값도 바뀐다. 결과 캐시와, 새 기준 날짜의 지난 저장본(dayCache)을 버리고 다시 센다.
const PREV_DONE_RULE_4 = `${PREV_DONE_RULE_3}-late-${LATE_FROM}`; // 복습 통과를 세기 전
export const REVIEW_FROM = '2026-12-18'; // 복습 단계가 생긴 날. 이날부터만 다시 센다
export const DONE_RULE = `${PREV_DONE_RULE_4}-review-${REVIEW_FROM}`;
// 통과 계산 방식이 바뀌면 이 값도 바뀐다. 저장해 둔 통과 기록(passCache)을 버리고 반 전체를 다시 읽는다.
//   3: B3·B7 한 판 10문제(2026-11-19) 반영, 맞힌 개수에 창 크기(s)를 함께 저장
//   4: 저장본은 RECENT_DAYS 일 전까지만 굳히고, 그 뒤 날짜는 열 때마다 다시 읽는다 (늦게 올라온 기록, 2026-11-26)
//   5: 복습(R…) 통과도 셈 (2026-12-24)
export const PASS_VERSION = 5;
// 학생 기기에 남아 있다가 며칠 뒤에 올라오는 기록이 있다 (기기 보관함 — 인터넷이 끊겼거나 창을 닫았을 때).
//   2026-11-26 까지 10건, 가장 늦은 것은 5일 뒤. 그래서 최근 RECENT_DAYS 일(달력 날짜)은 굳히지 않고 열 때마다
//   다시 읽어 센다. 이보다 더 늦게 올라온 기록은 사이트가 못 센다 (분수 연산 마스터 화면에는 들어감)
export const RECENT_DAYS = 7;
/**
 * 저장본에 굳히는 마지막 날: RECENT_DAYS 일 전 (어제보다 뒤일 수 없음).
 * LATE_FROM 전 날짜는 예전처럼 어제까지 굳힌다 (그때 기준으로 이미 센 날이라 다시 세지 않음)
 */
export function settleDay(today) {
  const yesterday = addDays(today, -1);
  const floor = addDays(LATE_FROM, -1);
  const d = addDays(today, -(RECENT_DAYS + 1));
  const settle = d > floor ? d : floor;
  return settle < yesterday ? settle : yesterday;
}
// 판단 보류한 날: 분수 연산 마스터가 바뀐 날(11/17)이라 그날 한 것은 따지지 않는다 (선생님 결정).
//   그날 기준 화면(11/18 아침)은 안 한 학생 명단을 비우고 '판단 보류'로 보여 주고, 누적에도 세지 않는다.
//   11/19 아침 화면(11/18 한 것)부터 '오늘 할 것' 레벨 기준으로 판정한다.
export const HOLD_DAYS = ['2026-11-17'];

/**
 * 반 문서의 기초 시작점 basicStart = {'번호': {sub, mul, div, g}} (값 'B1'~'B8' 또는 '-' = 그 줄은 통과).
 * 학생 이름은 없고 번호만 있다. 모양이 이상한 값은 버린다.
 */
export function parseBasicStart(raw) {
  const out = {};
  if (!isObj(raw) || Array.isArray(raw)) return out;
  for (const [no, e] of Object.entries(raw)) {
    if (!isObj(e)) continue;
    const v = {};
    for (const line of ['sub', 'mul', 'div']) if (typeof e[line] === 'string') v[line] = e[line];
    if (typeof e.g === 'string') v.g = e.g;
    out[String(Number(no))] = v;
  }
  return out;
}

/** 시작점 앞이거나 '-'(통과)로 정한 줄의 레벨인가 — mathpractice levels.js basicSkipped 와 같음 */
function basicSkipped(start, level) {
  if (!start) return false;
  const line = Object.keys(BASIC_LINES).find((k) => BASIC_LINES[k].includes(level));
  if (!line || line === 'fm') return false;
  const st = start[line];
  if (st === '-') return true;
  const list = BASIC_LINES[line];
  return list.indexOf(st) > list.indexOf(level);
}

/**
 * day 에 '오늘 할 것' 첫째 레벨 (mathpractice app.js todayLevels()[0] 과 같음). 통과 기록은 day 전 것만 본다.
 *   통과 못 한 기초 레벨(시작점 앞은 통과로 침)이 있으면 그것, 없으면 분수·소수에서 아직 통과 못 했고 도전이 열린 첫 레벨.
 *   L9-2 는 그 뒤 레벨을 통과했으면 통과로 친다(나중에 끼워 넣은 레벨). 모두 끝냈으면 ''.
 */
export function todayLevel(passesOfStudent, start, day, { tracks = day >= TRACKS_FROM } = {}) {
  const passed = {};
  for (const [level, date] of Object.entries(passesOfStudent || {})) if (date < day) passed[level] = true;
  const i92 = LEVEL_ORDER.indexOf('L9-2');
  if (!passed['L9-2'] && Object.keys(passed).some((lv) => LEVEL_ORDER.indexOf(lv) > i92)) passed['L9-2'] = true;
  const basic = BASIC_ORDER.find((lv) => !passed[lv] && !basicSkipped(start, lv));
  if (basic) return basic;
  if (!tracks) return LEVEL_ORDER.find((lv, i) => !passed[lv] && (i === 0 || passed[LEVEL_ORDER[i - 1]])) || '';
  // TRACKS_FROM 부터: 분수·소수 → 소수의 곱셈 → 도형의 넓이 중 통과 못 한 레벨이 남은 첫 트랙에서, 열린 첫 레벨
  //   (mathpractice levels.js currentTrack · nextInTrackFor 와 같음)
  const track = LOCKED_TRACKS.find((t) => t.some((lv) => !passed[lv]));
  if (!track) return '';
  return track.find((lv, i) => !passed[lv] && (i === 0 || passed[track[i - 1]])) || '';
}

// 수학 확인에서 항상 빼는 이름 (우리 반 탭에서 바꿀 수 있음)
export const DEFAULT_EXCLUDE_TEXT = '전지현\n테스트';

/** 한국 시간 하루 [시작, 다음 날 시작) 의 밀리초. 접속 기록(logs)의 ts 가 밀리초라서 필요 */
export function kstDayRange(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const start = Date.UTC(y, m - 1, d) - 9 * 3600 * 1000;
  return [start, start + 24 * 3600 * 1000];
}

/** 결석 기록의 열쇠: 날짜와 번호를 이어 붙인 것 ('2026-11-02_3'). 학생 이름은 저장하지 않는다 */
export const absentKey = (dateKey, no) => `${dateKey}_${no}`;

/** 줄·쉼표로 나뉜 이름 목록. '#' 뒤는 메모 */
export function parseNames(text) {
  const out = new Set();
  for (const line of String(text || '').split(/\r?\n/)) {
    for (const part of line.split('#')[0].split(',')) {
      const name = part.trim();
      if (name) out.add(name);
    }
  }
  return [...out];
}

export class MathError extends Error {
  constructor(code, message, status = 502) {
    super(message);
    this.code = code;     // nocode | notfound | quota | denied | network | http
    this.status = status;
  }
}

export const DEFAULT_BASE = `https://firestore.googleapis.com/v1/projects/${DEFAULT_PROJECT_ID}/databases/(default)/documents`;

/** 오래된 브라우저(전자칠판)에는 AbortSignal.timeout 이 없을 수 있다. */
function timeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) return AbortSignal.timeout(ms);
  if (typeof AbortController === 'undefined') return undefined;
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

/** Firestore 값 객체 → JS 값 */
export function decodeValue(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeValue);
  if ('mapValue' in v) {
    const out = {};
    for (const [k, x] of Object.entries(v.mapValue.fields || {})) out[k] = decodeValue(x);
    return out;
  }
  return null;
}

function fields(doc) {
  const out = {};
  for (const [k, v] of Object.entries(doc?.fields || {})) out[k] = decodeValue(v);
  return out;
}

function numKey(no) {
  const n = Number(no);
  return Number.isInteger(n) ? [0, n] : [1, 0];
}

export function sortByNo(list) {
  return [...list].sort((a, b) => {
    const [ka, kb] = [numKey(a.no), numKey(b.no)];
    return ka[0] - kb[0] || ka[1] - kb[1] || String(a.no).localeCompare(String(b.no));
  });
}

/** Firestore 기록 → {no, dateKey, level, mode, score, totalQuestions} (번호 없으면 null) */
function resultRow(f) {
  if (f.studentNo == null) return null;
  return {
    no: String(f.studentNo), dateKey: String(f.dateKey || ''), level: String(f.level || ''), mode: String(f.mode || ''),
    score: f.score ?? null, totalQuestions: typeof f.totalQuestions === 'number' ? f.totalQuestions : null,
    ts: typeof f.ts === 'number' ? f.ts : 0, seq: typeof f.seq === 'string' ? f.seq : null,
  };
}

/**
 * 기록 → 통과 기록에 더하기. passes = {번호: {레벨: 처음 통과한 날}}
 * 통과 = 도전 점수가 통과 점수 이상 (분수 연산 마스터에서 다음 레벨 도전이 열리는 기준)
 */
export function addPasses(passes, rows) {
  for (const r of rows) {
    const score = challengeScore(r);
    if (score == null || score < passScore(r.level) || !r.dateKey) continue;
    const mine = passes[r.no] || (passes[r.no] = {});
    if (!mine[r.level] || r.dateKey < mine[r.level]) mine[r.level] = r.dateKey;
  }
  return passes;
}

/**
 * 기록 → 날짜별 가장 높은 도전 점수에 더하기. best = {번호: {레벨: {날짜: 점수}}}
 * (중도 포기·문제 수 미달은 점수로 안 침)
 */
export function addBest(best, rows) {
  for (const r of rows) {
    const score = challengeScore(r);
    if (score == null || !r.dateKey || !r.level) continue;
    const byLevel = best[r.no] || (best[r.no] = {});
    const byDate = byLevel[r.level] || (byLevel[r.level] = {});
    if (!(byDate[r.dateKey] >= score)) byDate[r.dateKey] = score;
  }
  return best;
}

/** day 전에 그 레벨을 도전한 가장 최근 날과 그날 가장 높은 점수 {date, score} (없으면 null) */
export function lastScore(byDate, day) {
  let date = '';
  for (const d of Object.keys(byDate || {})) if (d < day && d > date) date = d;
  return date ? { date, score: byDate[date] } : null;
}

/**
 * day 에 풀어야 하는 '자기 최고 레벨': day 전까지 통과한 가장 높은 레벨의 다음 레벨.
 * 하나도 통과 못 했으면 L1, 마지막 레벨까지 통과했으면 ''.
 */
export function requiredLevel(passesOfStudent, day) {
  let top = -1;
  for (const [level, date] of Object.entries(passesOfStudent || {})) {
    const i = LEVEL_ORDER.indexOf(level);
    if (i > top && date < day) top = i;
  }
  return top < 0 ? LEVEL_ORDER[0] : (LEVEL_ORDER[top + 1] || '');
}

export class MathPracticeClient {
  constructor(classCode, { fetchImpl, base = DEFAULT_BASE, apiKey = DEFAULT_API_KEY } = {}) {
    this.code = String(classCode || '').trim().toUpperCase();
    this.fetch = fetchImpl || ((...a) => globalThis.fetch(...a));
    this.base = base;
    this.apiKey = apiKey;
  }

  url(path, params = {}) {
    const q = new URLSearchParams(params);
    if (this.apiKey) q.set('key', this.apiKey);
    const qs = q.toString();
    return `${this.base}/${path}${qs ? `?${qs}` : ''}`;
  }

  async call(path, { body, params } = {}) {
    let res;
    try {
      res = await this.fetch(this.url(path, params), {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: timeoutSignal(TIMEOUT_MS),
      });
    } catch {
      throw new MathError('network', '분수 연산 마스터에 연결하지 못했어요 (인터넷 연결 확인)');
    }
    if (res.status === 404) throw new MathError('notfound', `반 코드 '${this.code}'를 찾을 수 없어요`, 404);
    if (res.status === 429) {
      throw new MathError('quota', '분수 연산 마스터의 오늘 무료 사용량이 끝났어요. 오후 4시 이후 다시 됩니다.', 429);
    }
    if (res.status === 401 || res.status === 403) throw new MathError('denied', '분수 연산 마스터가 접근을 거부했어요', 403);
    if (!res.ok) throw new MathError('http', `분수 연산 마스터 오류 (HTTP ${res.status})`);
    return res.json();
  }

  async fetchClass() {
    const f = fields(await this.call(`classes/${encodeURIComponent(this.code)}`));
    return {
      name: f.name || '',
      archived: Boolean(f.archived),
      offDays: parseOffDays(f.offDays || []),
      basicStart: parseBasicStart(f.basicStart),
    };
  }

  async fetchStudents() {
    const out = [];
    let pageToken;
    do {
      const params = { pageSize: '300' };
      if (pageToken) params.pageToken = pageToken;
      const res = await this.call(`classes/${encodeURIComponent(this.code)}/students`, { params });
      for (const doc of res.documents || []) {
        const f = fields(doc);
        const no = String(f.number ?? doc.name.split('/').pop());
        out.push({ no, name: String(f.name || '') });
      }
      pageToken = res.nextPageToken;
    } while (pageToken);
    return sortByNo(out);
  }

  /**
   * runQuery 를 끝까지 나눠 읽는다 (한 번에 PAGE 건). orderBy 마지막은 문서 이름이라 겹치거나 빠지지 않는다.
   * order: 범위 조건이 있는 필드 (그 필드로 먼저 정렬해야 함). 없으면 문서 이름 순.
   */
  async queryAll(where, order = '') {
    const PAGE = 1000;
    const orderBy = [...(order ? [{ field: { fieldPath: order }, direction: 'ASCENDING' }] : []),
      { field: { fieldPath: '__name__' }, direction: 'ASCENDING' }];
    const out = [];
    let cursor = null;
    for (;;) {
      const structuredQuery = { from: [{ collectionId: 'results' }], where, orderBy, limit: PAGE };
      if (cursor) structuredQuery.startAt = { values: cursor, before: false };
      const rows = (await this.call(`classes/${encodeURIComponent(this.code)}:runQuery`, { body: { structuredQuery } })) || [];
      const docs = rows.filter((r) => r.document).map((r) => r.document);
      out.push(...docs);
      if (docs.length < PAGE) return out;
      const last = docs[docs.length - 1];
      cursor = [...(order ? [last.fields[order]] : []), { referenceValue: last.name }];
    }
  }

  /**
   * 반 전체 도전 기록(끝까지 푼 판 + 중간에 그만둔·일찍 통과한 판) — 통과 기록을 처음 만들 때 한 번만.
   * 새 통과 규칙은 중간에 그만둔 판의 문제도 이어 붙여 세서 aborted 도 읽는다.
   */
  async fetchChallengeHistory() {
    const docs = await this.queryAll({
      fieldFilter: {
        field: { fieldPath: 'mode' }, op: 'IN',
        value: { arrayValue: { values: [{ stringValue: 'challenge' }, { stringValue: 'aborted' }] } },
      },
    });
    return docs.map((d) => resultRow(fields(d))).filter(Boolean);
  }

  /** dateKey 가 since 보다 뒤인 모든 기록(연습·도전) [{no, dateKey, level, mode, score, totalQuestions}] */
  async fetchResultsSince(since) {
    const docs = await this.queryAll(
      { fieldFilter: { field: { fieldPath: 'dateKey' }, op: 'GREATER_THAN', value: { stringValue: since } } }, 'dateKey');
    return docs.map((d) => resultRow(fields(d))).filter(Boolean);
  }

  /**
   * dateKey(한국 시간) 하루 동안 분수 연산 마스터에 접속(로그인)한 학생 번호 Set.
   * 학생이 화면을 켜고 들어오면 연습·도전을 안 풀어도 접속 기록(logs)이 남는다.
   */
  async fetchAccessed(dateKey) {
    const [start, end] = kstDayRange(dateKey);
    const range = (op, v) => ({ fieldFilter: { field: { fieldPath: 'ts' }, op, value: { integerValue: String(v) } } });
    const body = {
      structuredQuery: {
        from: [{ collectionId: 'logs' }],
        where: { compositeFilter: { op: 'AND', filters: [range('GREATER_THAN_OR_EQUAL', start), range('LESS_THAN', end)] } },
        limit: 5000,
      },
    };
    const rows = await this.call(`classes/${encodeURIComponent(this.code)}:runQuery`, { body });
    const accessed = new Set();
    for (const row of rows || []) {
      if (!row.document) continue;
      const f = fields(row.document);
      if (f.studentNo != null) accessed.add(String(f.studentNo));
    }
    return accessed;
  }

  /** dateKey 날짜의 연습·도전 기록(중간에 그만둔 것 포함) [{no, level, mode, score, totalQuestions}] */
  async fetchDayResults(dateKey) {
    const body = {
      structuredQuery: {
        from: [{ collectionId: 'results' }],
        where: { fieldFilter: { field: { fieldPath: 'dateKey' }, op: 'EQUAL', value: { stringValue: dateKey } } },
        limit: 5000,
      },
    };
    const rows = await this.call(`classes/${encodeURIComponent(this.code)}:runQuery`, { body });
    return (rows || []).filter((row) => row.document).map((row) => resultRow(fields(row.document))).filter(Boolean);
  }
}

/**
 * 하루 기록 → 학생별 레벨·점수.
 *   scores: 레벨마다 그날 가장 높은 도전 점수 [{level, score}] (레벨 순)
 *   practice: 점수 없이 연습만 한 레벨
 */
export function summarizeDay(rows) {
  const by = new Map();
  for (const r of rows) {
    const e = by.get(r.no) || { scores: new Map(), practice: new Set() };
    by.set(r.no, e);
    const score = challengeScore(r);
    if (score == null) {
      if (r.level) e.practice.add(r.level);
    } else if (!e.scores.has(r.level) || score > e.scores.get(r.level)) {
      e.scores.set(r.level, score);
    }
  }
  const out = new Map();
  for (const [no, e] of by) {
    const byLevel = (a, b) => sortIndex(a) - sortIndex(b);
    const scores = [...e.scores.keys()].sort(byLevel).map((level) => ({ level, score: e.scores.get(level) }));
    out.set(no, {
      scores,
      practice: [...e.practice].filter((lv) => !e.scores.has(lv)).sort(byLevel),
    });
  }
  return out;
}

const isObj = (x) => Boolean(x) && typeof x === 'object';

/**
 * 통과 기록 passes {번호: {레벨: 처음 통과한 날}} 과 날짜별 도전 점수 best {번호: {레벨: {날짜: 점수}}} 를 받아 온다.
 * passCache({load(code)→{through, passes, best}|null, save(code, {through, passes, best})}) 가 있으면
 * 저장해 둔 것에 through 다음 날부터의 기록만 더한다 (처음 한 번만 반 전체 도전 기록을 읽음).
 * 점수 기록(best)이 없는 예전 저장본이면 한 번 반 전체를 다시 읽는다.
 */
async function loadPasses(client, passCache, today) {
  const saved = passCache ? await passCache.load(client.code).catch(() => null) : null;
  let passes, best, windows, hits, rows, since = '', allModes = false;
  // 통과 규칙이 바뀌기 전 저장본(PASS_VERSION 이 다름)은 버리고 반 전체를 다시 읽는다
  if (saved && saved.v === PASS_VERSION && typeof saved.through === 'string'
    && isObj(saved.passes) && isObj(saved.best) && isObj(saved.windows) && isObj(saved.hits)) {
    ({ passes, best, windows, hits } = saved);
    since = saved.through;
    rows = await client.fetchResultsSince(since);
    allModes = true;
  } else {
    passes = {}; best = {}; windows = {}; hits = {};
    rows = await client.fetchChallengeHistory();
  }
  // 오늘 기록은 넣지 않는다: 이어 붙이는 창이 다음에 오늘 것을 또 넣으면 틀어진다 (판정은 어제까지만 씀)
  const todayRows = allModes ? rows.filter((r) => r.dateKey === today) : null;
  rows = rows.filter((r) => r.dateKey && r.dateKey < today);
  // through(굳힌 날) 까지만 저장본에 넣는다. 그 뒤 최근 RECENT_DAYS 일은 늦게 올라오는 기록이 있어 매번 다시 센다
  const settle = settleDay(today);
  const through = since > settle ? since : settle;
  const old = rows.filter((r) => r.dateKey <= through);
  const recent = rows.filter((r) => r.dateKey > through);
  addProgress(passes, windows, old, hits);
  addBest(best, old);
  if (passCache) {
    await passCache.save(client.code, { v: PASS_VERSION, through, passes, best, windows, hits }).catch(() => {});
  }
  // 최근 날짜는 저장본을 건드리지 않게 복사본에 더한다
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const now = { passes: copy(passes), best: copy(best), windows: copy(windows), hits: copy(hits) };
  addProgress(now.passes, now.windows, recent, now.hits);
  addBest(now.best, recent);
  // recentRows: 최근 날짜의 모든 기록(연습 포함) — 날짜별 '했다'를 다시 셀 때 또 읽지 않게. 반 전체를 처음 읽은 때는 도전 기록뿐이라 null
  // todayRows: 오늘 기록 (저장본에서 이어 읽은 때만. 아니면 null)
  return { ...now, through, recentRows: allModes ? recent : null, todayRows };
}

const isStrict = (day) => day >= STRICT_FROM;
const isLevelRule = (day) => day >= LEVEL_FROM;
const isScoreRule = (day) => day >= SCORE_FROM;
const isHitRule = (day) => day >= HIT_FROM;

/**
 * day 전에 그 레벨을 푼 가장 최근 날의 맞힌 개수 {date, c} (없으면 null).
 * size 를 주면 같은 창 크기로 잰 날만 본다 (B3·B7 처럼 문제 수가 바뀐 레벨은 바뀐 뒤 처음 푼 날이 '처음')
 */
export function lastHit(byDate, day, size = 0) {
  let date = '';
  for (const d of Object.keys(byDate || {})) {
    if (size && (byDate[d].s ?? size) !== size) continue;
    if (d < day && d > date) date = d;
  }
  return date ? { date, c: byDate[date].c } : null;
}

/** day 에 복습 단계를 처음 통과했는가 (이미 통과한 복습을 다시 푼 것은 아님) — mathpractice todayGoal 의 review 와 같음 */
const reviewPassed = (passesOfStudent, day) => Object.entries(passesOfStudent || {})
  .some(([level, date]) => date === day && isReview(level));

/** 그날 처음 통과한 레벨 중 화면에 보일 하나: 원래 트랙의 가장 높은 레벨, 없으면 복습 */
function topPassed(passesOfStudent, day) {
  const ups = Object.entries(passesOfStudent || {}).filter(([, date]) => date === day).map(([level]) => level);
  return ups.sort((a, b) => Number(isReview(a)) - Number(isReview(b)) || sortIndex(b) - sortIndex(a))[0] || '';
}

/** HIT_FROM 부터의 '했다' (위 설명). rows 는 그날 기록 */
function judgeHitDay(day, rows, passes, hits, basicStart) {
  const byNo = new Map();
  for (const r of rows) (byNo.get(r.no) || byNo.set(r.no, []).get(r.no)).push(r);
  const done = new Set();
  const lower = new Map();
  const notBeat = new Map();
  for (const [no, mine] of byNo) {
    const need = todayLevel(passes[no], basicStart[no], day);
    if (reviewPassed(passes[no], day)) { done.add(no); continue; } // 복습 단계를 그날 처음 통과
    if (!need || passes[no]?.[need] === day) { done.add(no); continue; } // 다 끝냈거나 그날 통과
    const onNeed = mine.filter((r) => r.level === need && (r.mode === 'challenge' || r.mode === 'aborted')).sort(byTime);
    if (!onNeed.length) {
      const solved = new Map(); // 다른 레벨만 풂 → 가장 많이 푼 레벨을 보여 줌
      for (const r of mine) solved.set(r.level, (solved.get(r.level) || 0) + (r.seq?.length || r.totalQuestions || 1));
      const did = [...solved].sort((a, b) => b[1] - a[1])[0][0];
      lower.set(no, { did, need });
      continue;
    }
    const seq = onNeed.map((r) => (typeof r.seq === 'string' && SEQ_RE.test(r.seq) ? r.seq : '')).join('');
    const { size } = passWindow(need);
    const c = bestWindow(seq, size);
    const prev = lastHit(hits[no]?.[need], day, size);
    if (prev ? c > prev.c : seq.length >= size) done.add(no);
    else notBeat.set(no, { level: need, hits: c, solved: seq.length, size, prev: prev ? prev.c : null, prevDate: prev ? prev.date : '' });
  }
  return { done, lower, notBeat };
}

/**
 * day 하루의 기록·접속으로 '했다'인 학생과, 안 한 까닭.
 *   rows: 그날 기록, accessed: 그날 접속한 번호 Set, passes: 통과 기록, best: 날짜별 도전 점수
 *   → { done: Set, lower: Map 번호 → {did, need}, notBeat: Map 번호 → {level, score, prev, prevDate} }
 *     lower: 자기 최고 레벨보다 낮은 레벨만 풂
 *     notBeat: 자기 최고 레벨은 풀었지만 전날 점수를 못 넘음 (score 가 null 이면 연습만 하고 도전은 안 함)
 */
export function judgeDay(day, rows, accessed, passes, best = {}, hits = {}, basicStart = {}) {
  if (isHitRule(day)) return judgeHitDay(day, rows, passes, hits, basicStart);
  const withRecord = new Set(rows.map((r) => r.no));
  if (!isStrict(day)) return { done: new Set([...withRecord, ...accessed]), lower: new Map(), notBeat: new Map() };
  if (!isLevelRule(day)) return { done: withRecord, lower: new Map(), notBeat: new Map() };
  const top = new Map(); // 번호 → 그날 푼 가장 높은 레벨 순서
  for (const r of rows) top.set(r.no, Math.max(top.get(r.no) ?? -1, levelIndex(r.level)));
  const done = new Set();
  const lower = new Map();
  const notBeat = new Map();
  for (const [no, i] of top) {
    const need = requiredLevel(passes[no], day);
    const needIndex = LEVEL_ORDER.indexOf(need);
    if (!need || i > needIndex) done.add(no);
    else if (i < needIndex) lower.set(no, { did: LEVEL_ORDER[i], need });
    else if (!isScoreRule(day)) done.add(no);
    else if (passes[no]?.[need] === day) done.add(no); // 그날 통과(새 앱의 자동 통과는 점수가 없음)도 상승
    else {
      let score = null; // 그날 그 레벨 도전에서 가장 높은 점수
      for (const r of rows) {
        const s = r.no === no && r.level === need ? challengeScore(r) : null;
        if (s != null && (score == null || s > score)) score = s;
      }
      const prev = lastScore(best[no]?.[need], day);
      if (score != null && (!prev || score > prev.score)) done.add(no);
      else notBeat.set(no, { level: need, score, prev: prev ? prev.score : null, prevDate: prev ? prev.date : '' });
    }
  }
  return { done, lower, notBeat };
}

/**
 * 분수 연산 마스터 명단 → 세는 학생 / 다 끝낸 학생 / 항상 뺄 학생 [{no, name}].
 * 이름은 우리 반 명단(roster) 이름을 먼저 쓴다. day 는 판정하는 날 (HIT_FROM 부터는 기초까지 끝내야 다 끝낸 것).
 */
/** 다 끝낸 학생인가 (day 의 기준으로). TRACKS_FROM 부터는 세 트랙 + 기초를 모두 통과해야 */
function isGraduated(passesOfStudent, start, day) {
  const all = '9999-12-31'; // 통과 기록 전부를 본다
  if (day >= TRACKS_FROM) return todayLevel(passesOfStudent, start, all, { tracks: true }) === '';
  // L36 통과. HIT_FROM 부터는 게다가 통과 못 한 기초가 없어야 (학생 화면 '오늘 할 것'에 기초가 남음)
  return Boolean(passesOfStudent?.[FINAL_LEVEL])
    && (!isHitRule(day) || !isBasic(todayLevel(passesOfStudent, start, all, { tracks: false })));
}

function splitStudents(students, roster, excludeNames, passes, basicStart, day) {
  const nameByNo = new Map(roster.map((s) => [String(s.no), s.name]));
  const excludeSet = new Set(excludeNames.map((n) => String(n).trim()).filter(Boolean));
  const counted = [];
  const graduated = [];
  const excluded = [];
  for (const s of students) {
    const name = nameByNo.get(s.no) || s.name;
    const entry = { no: s.no, name };
    if (excludeSet.has(name) || excludeSet.has(s.name)) excluded.push(entry);
    // 다 끝낸 학생: L36 통과. HIT_FROM 부터는 게다가 통과 못 한 기초가 없어야 (학생 화면 '오늘 할 것'에 기초가 남음)
    else if (isGraduated(passes[s.no], basicStart[s.no], day)) graduated.push(entry);
    else counted.push(entry);
  }
  return { counted, graduated, excluded };
}

/**
 * 이전 등교일에 수학을 하지 않은 학생 목록.
 * - roster 가 있으면 번호가 같은 학생의 이름은 우리 반 명단 이름을 쓴다.
 * - excludeNames 에 있는 이름은 세지 않는다.
 * - 마지막 레벨(FINAL_LEVEL)을 통과한 학생은 모든 레벨을 끝낸 것이라 자동으로 세지 않는다 (누적도 안 셈).
 * - absent({'날짜_번호': true}) 에 있는 학생은 그날 결석이라 그날 명단·누적에서 뺀다 (차감).
 * - '했다' 기준은 날짜마다 다르다 (STRICT_FROM·LEVEL_FROM·SCORE_FROM 위 설명, judgeDay).
 *   안 한 학생에는 까닭을 붙인다: accessOnly(접속만), lower({did, need}: 낮은 레벨만 풂),
 *   notBeat({level, score, prev, prevDate}: 전날 점수를 못 넘음, score null 이면 도전 안 함)
 * - 누적: countStart 부터 이전 등교일까지 등교일마다 '안 한 날'을 학생별로 센다.
 *   cleared[번호] = 'YYYY-MM-DD' 이면 그 날까지의 횟수는 지운 것(해제)이라 다음 날부터 센다.
 *   limit 이상이면 overLimit 에 담는다.
 * - 레벨·점수: 이전 등교일에 기록이 있는 학생마다 그날 도전 점수와, 처음 통과한 레벨(레벨 상승)을 담는다.
 * - dayCache({load(classCode)→{날짜:[번호…]}, save(classCode, {날짜:[번호…]})}) 를 주면 지난 날짜의
 *   '한 학생' 목록을 저장해 두고 다시 조회하지 않는다 (분수 연산 마스터의 무료 읽기 한도 절약).
 * - passCache 를 주면 통과 기록을 저장해 두고 새 날짜 것만 더 읽는다 (loadPasses).
 * - baseCache({load(classCode)→base|null, save(classCode, base)}) 를 주면 오늘 한 번 받은
 *   반 정보·명단·통과 기록·이전 등교일 기록을 오늘 하루 동안 다시 쓴다. 이전 등교일은 이미 끝난 날이라
 *   하루 안에 결과가 바뀌지 않는다. refresh 면 무시하고 새로 받는다 (새로고침 버튼).
 */
export async function buildReport({
  classCode, offDays = [], roster = [], excludeNames = [], now = new Date(), fetchImpl, base,
  countStart = DEFAULT_COUNT_START, limit = DEFAULT_LIMIT, cleared = {}, absent = {}, dayCache = null,
  baseCache = null, passCache = null, refresh = false,
} = {}) {
  if (!classCode) throw new MathError('nocode', '우리 반 탭에서 수학 반 코드를 먼저 적어 주세요', 400);
  const client = new MathPracticeClient(classCode, { fetchImpl, base });
  const today = todayKST(now);

  // 오늘 이미 받아 둔 것이 있으면 분수 연산 마스터를 부르지 않는다
  let saved = null;
  if (baseCache && !refresh) {
    saved = await baseCache.load(client.code).catch(() => null);
    // 통과 기록이 없던 예전 형식이면 새로 받는다
    if (saved?.date !== today || !Array.isArray(saved.prevRows) || !isObj(saved.passes) || !isObj(saved.best)
      || saved.v !== PASS_VERSION || !isObj(saved.hits) || !isObj(saved.windows) || !isObj(saved.cls?.basicStart)) saved = null;
  }
  let cls, students, passes, best, hits, windows, recentRows = null, recentThrough = '';
  if (saved) {
    ({ cls, students, passes, best, hits, windows } = saved);
  } else {
    let history;
    [cls, students, history] = await Promise.all([
      client.fetchClass(), client.fetchStudents(), loadPasses(client, passCache, today),
    ]);
    ({ passes, best, hits, windows, recentRows } = history);
    recentThrough = history.through;
  }
  const cal = new SchoolCalendar([...offDays, ...cls.offDays]);
  const prev = cal.prevSchoolDay(today);
  if (!prev) throw new MathError('http', '이전 등교일을 찾을 수 없어요');

  let prevRows, accessed;
  if (saved && saved.prev === prev) {
    prevRows = saved.prevRows;
    accessed = new Set(saved.accessed);
  } else {
    [prevRows, accessed] = await Promise.all([client.fetchDayResults(prev), client.fetchAccessed(prev)]);
  }
  if (baseCache && !(saved && saved.prev === prev)) {
    await baseCache.save(client.code, {
      v: PASS_VERSION, date: today, cls, students, passes, best, hits, windows, prev, prevRows, accessed: [...accessed],
    }).catch(() => {});
  }
  const withRecord = new Set(prevRows.map((r) => r.no));
  const basicStart = cls.basicStart || {};
  const { done, lower, notBeat } = judgeDay(prev, prevRows, accessed, passes, best, hits, basicStart);

  const isAbsent = (no, day) => absent[absentKey(day, no)] === true;

  const { counted, graduated, excluded } = splitStudents(students, roster, excludeNames, passes, basicStart, prev);
  // 이전 등교일에 결석으로 적어 둔 학생은 그날 명단에서 뺀다 (했어도 결석으로 적었으면 뺌)
  const absentPrev = counted.filter((s) => isAbsent(s.no, prev));
  const present = counted.filter((s) => !isAbsent(s.no, prev));
  const hold = HOLD_DAYS.includes(prev);
  const missing = present.filter((s) => !hold && !done.has(s.no)).map((s) => ({
    ...s,
    accessOnly: !withRecord.has(s.no) && accessed.has(s.no), // 접속만 하고 안 풂
    lower: lower.get(s.no) || null,                           // 자기 최고 레벨보다 낮은 레벨만 풂 {did, need}
    notBeat: notBeat.get(s.no) || null,                       // 전날 점수를 못 넘음 {level, score|null, prev|null, prevDate}
  }));
  const accessOnly = missing.filter((s) => s.accessOnly);

  // ---- 레벨·점수 (이전 등교일에 기록이 있는 학생, 항상 뺄 이름 제외) ----
  const day = summarizeDay(prevRows);
  const progress = [...counted, ...graduated]
    .filter((s) => withRecord.has(s.no))
    .map((s) => {
      const d = day.get(s.no) || { scores: [], practice: [] };
      // 그날 처음 통과한 레벨 중 가장 높은 것 = 레벨 상승
      const passed = topPassed(passes[s.no], prev);
      return {
        ...s,
        levelUp: passed ? { passed, next: nextLevel(passed) } : null,
        scores: d.scores,
        practice: d.practice,
        need: lower.get(s.no)?.need || '', // 자기 최고 레벨을 안 풀었으면 그 레벨
        notBeat: notBeat.get(s.no) || null, // 자기 최고 레벨에서 전날 점수를 못 넘었으면 {level, score, prev, prevDate}
      };
    })
    .sort((a, b) => Number(Boolean(b.levelUp)) - Number(Boolean(a.levelUp))
      || Number(b.scores.length > 0) - Number(a.scores.length > 0)
      || Number(a.no) - Number(b.no));

  // ---- 누적 ----
  const days = (countStart <= prev ? cal.daysBetween(countStart, prev) : []).filter((d) => !HOLD_DAYS.includes(d));
  const doneByDay = new Map([[prev, done]]);
  const known = dayCache ? await dayCache.load(client.code) : {};
  if (known.rule !== DONE_RULE) { // 예전 기준으로 저장한 새 기준 날짜는 버리고 다시 센다
    const from = known.rule === PREV_DONE_RULE_4 ? REVIEW_FROM : known.rule === PREV_DONE_RULE_3 ? LATE_FROM : known.rule === PREV_DONE_RULE_2 ? TRACKS_FROM
      : known.rule === PREV_DONE_RULE ? RECHECK_FROM : STRICT_FROM;
    for (const d of Object.keys(known)) if (d >= from) delete known[d];
  }
  // 최근 RECENT_DAYS 일은 늦게 올라온 기록이 있을 수 있어, 오늘 센 것이 아니면 다시 센다
  if (known.checkedOn !== today) {
    const settle = settleDay(today);
    for (const d of Object.keys(known)) if (d > settle && Array.isArray(known[d])) delete known[d];
  }
  const recentByDay = new Map();
  for (const r of recentRows || []) (recentByDay.get(r.dateKey) || recentByDay.set(r.dateKey, []).get(r.dateKey)).push(r);
  const recentFrom = recentRows ? addDays(recentThrough, 1) : '';
  const todo = days.filter((d) => d !== prev && !doneByDay.has(d));
  const fromCache = todo.filter((d) => Array.isArray(known[d]));
  for (const d of fromCache) doneByDay.set(d, new Set(known[d]));
  const toFetch = todo.filter((d) => !Array.isArray(known[d]));
  const fresh = {};
  for (let i = 0; i < toFetch.length; i += 5) { // 5일씩 묶어서 동시에
    await Promise.all(toFetch.slice(i, i + 5).map(async (d) => {
      // 최근 날짜는 통과 기록을 셀 때 읽은 기록을 다시 쓴다 (분수 연산 마스터 읽기 절약)
      const reuse = recentFrom && d >= recentFrom && isStrict(d);
      const [rows, acc] = await Promise.all([reuse ? (recentByDay.get(d) || []) : client.fetchDayResults(d),
        isStrict(d) ? new Set() : client.fetchAccessed(d)]);
      const set = judgeDay(d, rows, acc, passes, best, hits, basicStart).done;
      doneByDay.set(d, set);
      fresh[d] = [...set];
    }));
  }
  if (!Array.isArray(known[prev]) && days.includes(prev)) fresh[prev] = [...done]; // 이전 등교일은 이미 끝난 날
  if (dayCache && (Object.keys(fresh).length || known.checkedOn !== today)) {
    await dayCache.save(client.code, { ...known, ...fresh, rule: DONE_RULE, checkedOn: today });
  }

  const counts = {};
  for (const s of counted) {
    const from = cleared[s.no] || '';
    // 그날 기준으로 다 끝낸 학생이었던 날은 세지 않는다 (TRACKS_FROM 전에는 L36 + 기초를 끝내면 다 끝낸 것)
    counts[s.no] = days.filter((d) => d > from && !isAbsent(s.no, d) && !doneByDay.get(d).has(s.no)
      && !isGraduated(passes[s.no], basicStart[s.no], d)).length;
  }
  const byCount = (a, b) => b.count - a.count || Number(a.no) - Number(b.no);
  const watch = counted
    .filter((s) => counts[s.no] >= 1 && counts[s.no] < limit)
    .map((s) => ({ ...s, count: counts[s.no] }))
    .sort(byCount);
  const overLimit = counted
    .filter((s) => counts[s.no] >= limit)
    .map((s) => ({ ...s, count: counts[s.no] }))
    .sort(byCount);

  return {
    classCode: client.code,
    className: cls.name,
    dateKey: prev,
    dateLabel: label(prev),
    missing,      // 안 한 학생 [{no, name, accessOnly, lower:{did,need}|null, notBeat:{level,score,prev,prevDate}|null}]
    done: present.length - missing.length,
    total: present.length,
    graduated,   // 마지막 레벨 통과로 자동 제외 [{no, name}]
    excluded,
    absent: absentPrev,   // 이전 등교일 결석으로 뺀 학생 [{no, name}]
    students: counted,    // 세는 학생 전체 (결석 처리 화면용) [{no, name}]
    accessOnly: accessOnly.length, // 접속만 하고 풀지 않아 '안 함'으로 센 학생 수
    lowerLevel: missing.filter((s) => s.lower).length, // 자기 최고 레벨보다 낮은 레벨만 풀어 '안 함'으로 센 학생 수
    notBeatCount: missing.filter((s) => s.notBeat).length, // 전날 점수를 못 넘어(또는 도전 안 해) '안 함'으로 센 학생 수
    levelRule: isLevelRule(prev), // 이전 등교일에 '자기 최고 레벨' 기준을 쓰는지
    scoreRule: isScoreRule(prev), // 이전 등교일에 '전날 점수 넘기' 기준을 쓰는지
    hitRule: isHitRule(prev),     // 이전 등교일에 '오늘 할 것 레벨 · 맞힌 개수' 기준을 쓰는지 (11/18~)
    progress,     // 이전 등교일에 기록 있는 학생의 레벨·점수 [{no, name, levelUp:{passed,next}|null, scores:[{level,score}], practice, need}]
    levelUps: progress.filter((s) => s.levelUp).length,
    countStart,
    limit,
    countedDays: days.length,
    counts,       // 번호 → 누적 횟수 (세는 학생만)
    overLimit,    // 누적 limit 회 이상 [{no, name, count}]
    watch,        // 1회 이상 limit 회 미만 (지켜볼 학생)
    finalLevel: prev >= TRACKS_FROM ? AREA_ORDER[AREA_ORDER.length - 1] : FINAL_LEVEL,
    fetchedAt: timeKST(now),
    fetchedDate: today,
    todayOff: cal.whyOff(today),
    hold,         // 판단 보류한 날이면 true (안 한 학생 명단을 비움, 누적에도 안 셈)
  };
}

/**
 * 오늘(지금까지) 현황 — 선생님이 버튼을 누를 때만 부른다 (분수 연산 마스터 읽기 비용).
 *   분수 연산 마스터에서 새로 읽는 것은 오늘 기록(results, dateKey = 오늘) 한 번뿐이다.
 *   반 정보·명단·어제까지의 통과 기록은 오늘 받아 둔 baseCache 를, 이어 붙이는 창은 passCache 를 쓴다
 *   (없으면 buildReport 처럼 받아 옴). 접속 기록(logs)은 읽지 않는다.
 *   판정은 이전 등교일과 같은 '오늘 할 것 레벨 · 맞힌 개수' 기준 (judgeDay). 아직 하는 중일 수 있어서
 *   done(오늘 기준 넘음) / trying(풀었지만 아직 못 넘음, 까닭 lower·notBeat) / notYet(오늘 기록 없음) 으로 나눈다.
 *   결석(absent 에 오늘 날짜)·항상 뺄 이름·다 끝낸 학생은 뺀다. 결과는 저장하지 않는다.
 */
export async function buildTodayReport({
  classCode, roster = [], excludeNames = [], absent = {}, now = new Date(), fetchImpl, base,
  baseCache = null, passCache = null,
} = {}) {
  if (!classCode) throw new MathError('nocode', '우리 반 탭에서 수학 반 코드를 먼저 적어 주세요', 400);
  const client = new MathPracticeClient(classCode, { fetchImpl, base });
  const today = todayKST(now);

  let saved = baseCache ? await baseCache.load(client.code).catch(() => null) : null;
  if (saved?.date !== today || saved.v !== PASS_VERSION || !isObj(saved.cls?.basicStart) || !Array.isArray(saved.students)) saved = null;
  // 반 정보·명단은 오늘 받아 둔 것을 쓴다. 통과 기록은 아침 뒤에 늦게 올라온 기록이 있을 수 있어 매번 최근 날짜를 다시 읽는다
  //   (저장본이 있으면 굳힌 날 다음부터 오늘까지 한 번에 읽고, 그 안의 오늘 기록을 쓴다)
  const [got, history] = await Promise.all([
    saved ? { cls: saved.cls, students: saved.students } : Promise.all([client.fetchClass(), client.fetchStudents()])
      .then(([c, s]) => ({ cls: c, students: s })),
    loadPasses(client, passCache, today),
  ]);
  const { cls, students } = got;
  const { passes, hits, windows } = history;
  let rows = history.todayRows || await client.fetchDayResults(today);
  rows = rows.filter((r) => r.dateKey === today);
  const basicStart = cls.basicStart || {};

  // 오늘 기록을 더한 통과 기록 (저장본은 건드리지 않게 복사). hits 는 오늘 전 것만 비교에 쓴다
  const passesNow = JSON.parse(JSON.stringify(passes));
  addProgress(passesNow, JSON.parse(JSON.stringify(windows || {})), rows, {});
  const { done, lower, notBeat } = judgeDay(today, rows, new Set(), passesNow, {}, hits, basicStart);

  const { counted, graduated, excluded } = splitStudents(students, roster, excludeNames, passesNow, basicStart, today);
  const isAbsent = (no) => absent[absentKey(today, no)] === true;
  const absentToday = counted.filter((s) => isAbsent(s.no));
  const present = counted.filter((s) => !isAbsent(s.no));
  const withRecord = new Set(rows.map((r) => r.no));
  const day = summarizeDay(rows);
  const levelUp = (no) => {
    const passed = topPassed(passesNow[no], today);
    return passed ? { passed, next: nextLevel(passed) } : null;
  };
  const solvedCount = (no) => rows.filter((r) => r.no === no)
    .reduce((n, r) => n + (r.seq && SEQ_RE.test(r.seq) ? r.seq.length : (r.totalQuestions || 0)), 0);
  const entry = (s) => ({
    ...s,
    need: todayLevel(passes[s.no], basicStart[s.no], today), // 오늘 할 것 레벨
    levelUp: levelUp(s.no),
    solved: solvedCount(s.no),
    scores: day.get(s.no)?.scores || [],
    practice: day.get(s.no)?.practice || [],
    lower: lower.get(s.no) || null,
    notBeat: notBeat.get(s.no) || null,
  });
  const doneList = present.filter((s) => done.has(s.no)).map(entry);
  const trying = present.filter((s) => withRecord.has(s.no) && !done.has(s.no)).map(entry);
  const notYet = present.filter((s) => !withRecord.has(s.no)).map((s) => ({
    ...s, need: todayLevel(passes[s.no], basicStart[s.no], today),
  }));

  return {
    classCode: client.code,
    dateKey: today,
    dateLabel: label(today),
    total: present.length,
    done: doneList,     // 오늘 기준을 넘은 학생 [{no, name, need, levelUp, solved, …}]
    trying,             // 풀었지만 아직 못 넘은 학생 (lower: 다른 레벨만, notBeat: 맞힌 개수가 아직 안 늚)
    notYet,             // 오늘 기록이 없는 학생 [{no, name, need}]
    levelUps: [...doneList, ...trying].filter((s) => s.levelUp).length,
    absent: absentToday,
    graduated,
    excluded,
    hitRule: isHitRule(today),
    records: rows.length, // 읽은 오늘 기록 수 (비용 확인용)
    fetchedAt: timeKST(now),
  };
}
