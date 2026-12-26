// 두 프로그램 대조 검사 — 수학 앱(mathpractice)과 이 사이트가 같은 기록을 같은 답으로 계산하는지 본다.
//   같은 기록으로 ① 통과한 레벨 ② 그날 '오늘 할 레벨' ③ 그날 '했다'를 양쪽 계산식으로 각각 구해 비교한다.
//   한쪽만 고치면 "앱은 통과인데 사이트는 안 함"이 생기므로(2026-11-26, 2026-12-24), 두 저장소의 PR 마다 돌린다.
// 수학 앱 코드 위치: 환경 변수 MATHPRACTICE_DIR (없으면 옆 폴더 ../mathpractice). 못 찾으면 건너뛴다.
// 기록은 씨앗이 정해진 난수로 만든 가짜 기록이다 (실제 학생 기록은 읽지 않는다).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { addProgress, judgeDay, todayLevel } from '../public/js/lib/mathpractice.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = process.env.MATHPRACTICE_DIR || path.join(here, '..', '..', 'mathpractice');
const levelsFile = path.join(appDir, 'js', 'levels.js');
const hasApp = fs.existsSync(levelsFile);

function loadApp() {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(levelsFile, 'utf8'), ctx);
  return ctx.window.Levels;
}

/** 씨앗이 정해진 난수 (mulberry32) — 실패하면 같은 기록으로 다시 볼 수 있다 */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const addDay = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const START = '2026-12-21'; // 복습 단계가 생긴 뒤 (지금 규칙만 본다)
const DAYS = 18;

/** 한 학생의 가짜 기록. 앱이 알려 주는 '오늘 할 레벨'을 주로 풀고, 가끔 다른 레벨·복습 단계를 푼다 */
function makeStudent(L, no, rand) {
  const rows = [];
  let ts = 1;
  const skill = 0.6 + rand() * 0.39;
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const reviews = Object.keys(L.LEVEL_CONFIGS).filter((lv) => L.LEVEL_CONFIGS[lv].type === 'review' && !L.LEVEL_CONFIGS[lv].hidden);
  const push = (level, dateKey, seq, mode) => rows.push({ no, level, dateKey, seq, mode, ts: ts += 1 });
  // 시작 전: 앞 레벨 몇 개를 이미 통과한 상태로
  const ahead = Math.floor(rand() * 45);
  for (let i = 0; i < ahead; i += 1) {
    const g = L.todayGoal(rows, null, addDay(START, -1));
    if (!g) break;
    push(g.level, addDay(START, -2), '1'.repeat(Math.max(g.size, L.LEVEL_CONFIGS[g.level].chalQ)), 'challenge');
  }
  for (let d = 0; d < DAYS; d += 1) {
    const day = addDay(START, d);
    if (rand() < 0.25) continue; // 안 푼 날
    const g = L.todayGoal(rows, null, day);
    const runs = 1 + Math.floor(rand() * 4);
    for (let k = 0; k < runs; k += 1) {
      const r = rand();
      const level = !g || r > 0.85 ? pick(reviews) : r > 0.72 ? pick(L.ALL_LEVELS || L.LEVEL_ORDER) : g.level;
      const cfg = L.LEVEL_CONFIGS[level];
      if (!cfg || cfg.hidden) continue;
      const full = rand() < 0.7;
      const len = full ? cfg.chalQ : 1 + Math.floor(rand() * cfg.chalQ);
      let seq = '';
      for (let i = 0; i < len; i += 1) seq += rand() < skill ? '1' : '0';
      push(level, day, seq, full ? 'challenge' : 'aborted');
    }
  }
  return rows;
}

test('두 프로그램 대조: 통과한 레벨 · 오늘 할 레벨 · 했다', { skip: hasApp ? false : `수학 앱 코드가 없음 (${levelsFile})` }, () => {
  const L = loadApp();
  const rand = rng(20261227);
  const diffs = [];
  let compared = 0;
  for (let s = 1; s <= 300; s += 1) {
    const no = String(s);
    const rows = makeStudent(L, no, rand);
    const { passes, hits } = addProgress({}, {}, rows, {});
    // ① 통과한 레벨
    const app = Object.keys(L.computeProgress(rows).passed).sort().join(',');
    const site = Object.keys(passes[no] || {}).sort();
    // 사이트는 L9-2(나중에 끼워 넣은 레벨)를 오늘 할 레벨을 고를 때만 통과로 친다 → 비교에서는 앱과 같게 맞춘다
    if (app.split(',').includes('L9-2') && !site.includes('L9-2')) site.push('L9-2');
    compared += 1;
    if (app !== site.sort().join(',')) diffs.push(`학생 ${no} 통과 레벨: 앱 [${app}] / 사이트 [${site.join(',')}]`);
    const days = [...new Set(rows.map((r) => r.dateKey))].filter((d) => d >= START);
    for (const day of days) {
      const g = L.todayGoal(rows.filter((r) => r.dateKey <= day), null, day);
      // ② 오늘 할 레벨
      const need = todayLevel(passes[no], undefined, day);
      compared += 1;
      if ((g ? g.level : '') !== need) diffs.push(`학생 ${no} ${day} 오늘 할 레벨: 앱 ${g ? g.level : '(끝)'} / 사이트 ${need || '(끝)'}`);
      // ③ 했다
      const dayRows = rows.filter((r) => r.dateKey === day);
      const siteDone = judgeDay(day, dayRows, new Set(), passes, {}, hits, {}).done.has(no);
      const appDone = g ? g.done : true; // 모든 레벨을 끝낸 학생은 사이트에서도 '했다'
      compared += 1;
      if (appDone !== siteDone) diffs.push(`학생 ${no} ${day} 했다: 앱 ${appDone} / 사이트 ${siteDone} (레벨 ${g ? g.level : '-'})`);
    }
  }
  assert.ok(compared > 5000, `비교한 건수가 너무 적음: ${compared}`);
  assert.equal(diffs.length, 0, `${compared}건 중 ${diffs.length}건이 다름\n${diffs.slice(0, 15).join('\n')}`);
});
