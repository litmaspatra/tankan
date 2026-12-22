import {chromium} from 'playwright';

const URL = 'https://tankan.in/';
const runs = Number(process.env.RUNS || 5);

const browser = await chromium.launch();

async function measure(kind, context) {
  const page = await context.newPage();
  const apiTimings = [];
  page.on('requestfinished', async req => {
    const u = req.url();
    if (!u.includes('/api/community')) return;
    try {
      const t = await req.timing();
      apiTimings.push({url: u.replace('https://tankan.in', ''), start: Math.round(t.startTime), ttfb: Math.round(t.responseStart - t.startTime), total: Math.round(t.responseEnd - t.startTime), status: (await req.response()).status(), size: (await req.response()).headers()['content-length'] || ''});
    } catch {}
  });
  const t0 = Date.now();
  await page.goto(URL, {waitUntil: 'load', timeout: 60000});
  const loadMs = Date.now() - t0;

  // click Test tab and time until the board shows real content
  const res = await page.evaluate(async () => {
    const rows = document.getElementById('test-board-rows');
    const board = document.getElementById('test-board');
    const tab = document.querySelector('.nav-tab[data-target="test"]');
    const now = () => performance.now();
    const clickAt = now();
    tab.click();
    // wait for the board to become visible
    let visibleAt = null, contentAt = null, sawLoading = false;
    const start = now();
    while (now() - start < 20000) {
      if (!board.hidden && visibleAt === null) visibleAt = now();
      const text = rows.textContent || '';
      if (text.includes('Loading')) sawLoading = true;
      const hasReal = rows.children.length > 0 && !text.includes('Loading');
      if (hasReal) { contentAt = now(); break; }
      await new Promise(r => setTimeout(r, 10));
    }
    const firstRow = rows.children.length ? rows.children[0].textContent.trim().slice(0, 60) : '(none)';
    return {boardVisibleMs: visibleAt ? Math.round(visibleAt - clickAt) : null,
            contentMs: contentAt ? Math.round(contentAt - clickAt) : null,
            sawLoading, rows: rows.children.length, firstRow};
  });

  // resource timing for the api call as the browser sees it
  const rt = await page.evaluate(() => performance.getEntriesByType('resource')
    .filter(e => e.name.includes('/api/community'))
    .map(e => ({url: e.name.replace(location.origin, ''), start: Math.round(e.startTime), ttfb: Math.round(e.responseStart), dur: Math.round(e.duration), transfer: e.transferSize, encoded: e.encodedBodySize})));

  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0];
    return {domContentLoaded: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), transfer: n.transferSize};
  });

  await page.close();
  return {kind, loadMs, nav, ...res, resource: rt, api: apiTimings};
}

// cold: brand new context, no cache
const cold = [];
for (let i = 0; i < runs; i++) {
  const ctx = await browser.newContext();
  cold.push(await measure('cold', ctx));
  await ctx.close();
}
// repeat: same context, reload
const ctx = await browser.newContext();
const repeat = [];
for (let i = 0; i < runs; i++) repeat.push(await measure('repeat', ctx));
await ctx.close();

console.log(JSON.stringify({cold, repeat}, null, 1));
await browser.close();
