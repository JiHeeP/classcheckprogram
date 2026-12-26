import test from 'node:test';
import assert from 'node:assert/strict';
import { createUpdater, UPDATE_GAP_MS, RETRY_MS } from '../public/js/lib/update.js';

function setup({ canReload = () => true } = {}) {
  const tags = { '/': 'a1', 'js/app.js': 'b1' };
  let t = 0;
  let reloads = 0;
  let calls = 0;
  const fetchImpl = async (url) => {
    calls += 1;
    if (tags[url] === 'offline') throw new Error('offline');
    return { ok: true, headers: { get: (k) => (k === 'etag' ? tags[url] : null) } };
  };
  const up = createUpdater({ files: () => Object.keys(tags), fetchImpl, now: () => t, canReload, reload: () => { reloads += 1; } });
  return { up, tags, tick: (ms) => { t += ms; }, reloads: () => reloads, calls: () => calls };
}

test('파일이 그대로면 새로고침하지 않는다', async () => {
  const s = setup();
  await s.up.start();
  s.tick(UPDATE_GAP_MS);
  assert.equal(await s.up.check(), false);
  assert.equal(s.reloads(), 0);
});

test('파일이 바뀌면 새로고침한다', async () => {
  const s = setup();
  await s.up.start();
  s.tags['js/app.js'] = 'b2';
  s.tick(UPDATE_GAP_MS);
  assert.equal(await s.up.check(), true);
  assert.equal(s.reloads(), 1);
});

test('5분 안에는 다시 확인하지 않는다', async () => {
  const s = setup();
  await s.up.start();
  const before = s.calls();
  s.tags['js/app.js'] = 'b2';
  s.tick(UPDATE_GAP_MS - 1);
  assert.equal(await s.up.check(), false);
  assert.equal(s.calls(), before);
});

test('입력 중이면 미루고, 곧 다시 확인해 새로고침한다', async () => {
  let ok = false;
  const s = setup({ canReload: () => ok });
  await s.up.start();
  s.tags['/'] = 'a2';
  s.tick(UPDATE_GAP_MS);
  assert.equal(await s.up.check(), false);
  ok = true;
  s.tick(RETRY_MS);
  assert.equal(await s.up.check(), true);
  assert.equal(s.reloads(), 1);
});

test('인터넷이 끊겨 못 읽은 것은 바뀐 것으로 보지 않는다', async () => {
  const s = setup();
  await s.up.start();
  s.tags['js/app.js'] = 'offline';
  s.tick(UPDATE_GAP_MS);
  assert.equal(await s.up.check(), false);
  assert.equal(s.reloads(), 0);
});
