// 새 버전 자동 반영 — 창을 며칠씩 열어 두면(학교 PC 팝업, 교사 노트북) 새로 올린 코드를 받지 못한다.
//   2026-12-24: 고친 코드를 올린 뒤에도 열어 둔 창은 옛 코드로 계산해 누적 횟수가 그대로였다.
//   화면 파일들의 ETag 를 처음 것과 견주어, 달라졌으면 새로고침한다 (mathpractice js/app.js 의 Update 와 같은 방식).
// 브라우저와 Node(테스트) 양쪽에서 동작하도록 fetch·시계·새로고침을 밖에서 받는다.

export const UPDATE_GAP_MS = 5 * 60 * 1000; // 확인은 5분에 한 번까지만
export const RETRY_MS = 30 * 1000; // 새 버전이 있는데 지금은 새로고침하면 안 될 때(입력 중 등) 다시 볼 때까지

/**
 * files(): 확인할 파일 주소 목록, canReload(): 지금 새로고침해도 되는가, reload(): 새로고침
 * → { start(), check(force) }. check 는 새로고침했으면 true 를 돌려준다.
 */
export function createUpdater({ files, fetchImpl = fetch, now = () => Date.now(), canReload = () => true, reload, gap = UPDATE_GAP_MS }) {
  let base = null;
  let last = 0;
  let busy = false;

  async function signature() {
    const list = await Promise.all(files().map(async (url) => {
      try {
        const r = await fetchImpl(url, { method: 'HEAD', cache: 'no-store' });
        return r.ok ? (r.headers.get('etag') || r.headers.get('last-modified') || '') : '';
      } catch {
        return '';
      }
    }));
    // 하나도 못 읽었으면(오프라인) 모른다고 본다. 일부만 못 읽은 것도 '달라짐'으로 보지 않게 빈 값이 있으면 모름
    return list.length && list.every(Boolean) ? list.join('|') : null;
  }

  async function start() {
    base = await signature();
    last = now();
  }

  async function check(force = false) {
    if (busy || (!force && now() - last < gap)) return false;
    busy = true;
    try {
      if (!base) { await start(); return false; } // 처음에 못 읽었으면 지금 것을 기준으로
      last = now();
      const sig = await signature();
      if (!sig || sig === base) return false;
      if (!canReload()) { last = now() - gap + RETRY_MS; return false; }
      reload();
      return true;
    } finally {
      busy = false;
    }
  }

  return { start, check };
}
