// Captures the guide screenshots from the real app, locally served from this
// repo (identical code to tankan.in). Writes PNGs to /tmp/shots/.
const { start } = require('./serve.cjs');
const { chromium } = require('playwright');
const fs = require('node:fs');
const OUT = '/tmp/shots';
fs.mkdirSync(OUT, { recursive: true });
const SHIFT_BASE = { '~': '`', '!': '1', '@': '2', '#': '3', '$': '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0', '_': '-', '+': '=', '{': '[', '}': ']', '|': '\\', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/' };
function keyFor(ch) {
  if (/[A-Z]/.test(ch)) return { key: ch.toLowerCase(), shift: true };
  if (SHIFT_BASE[ch]) return { key: SHIFT_BASE[ch], shift: true };
  return { key: ch, shift: false };
}
(async () => {
  const { server, port } = await start();
  const browser = await chromium.launch();
  const url = `http://localhost:${port}/index.html`;

  // ── 1. The lesson screen, exactly as a first-time visitor sees it
  const skipTour = p => p.addInitScript(() => { try { localStorage.setItem('tankan_tour_v1', '1'); } catch (e) {} });
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 2 });
  await skipTour(page);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(url);
  await page.waitForTimeout(2500);
  await page.locator('#panel-practice').screenshot({ path: `${OUT}/lesson-screen.png` });
  await page.locator('#keyboard-frame').screenshot({ path: `${OUT}/keyboard.png` });
  await page.locator('.alphabet-strip').screenshot({ path: `${OUT}/key-strip-locked.png` });
  await page.click('#toggle-locked-keys-btn');
  await page.waitForTimeout(500);
  await page.locator('.alphabet-strip').screenshot({ path: `${OUT}/key-strip.png` });
  console.log('lesson text:', (await page.locator('#text-remaining').innerText()).slice(0, 60));
  console.log('unlocked:', await page.locator('#metric-unlocked').innerText());

  // ── 2. The Alt-code hint, from a real lesson on a word that needs one
  const alt = await browser.newPage({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 2 });
  await skipTour(alt);
  await alt.goto(url);
  await alt.waitForTimeout(2000);
  await alt.click('#lesson-settings > summary');
  await alt.waitForTimeout(200);
  await alt.click('.ls-tab[data-lstab="custom"]');
  await alt.waitForTimeout(200);
  await alt.fill('#custom-text', 'ऊन ऊँट ऊषा');
  await alt.dispatchEvent('#custom-text', 'change');
  await alt.waitForTimeout(800);
  const noAlt = alt.locator('#opt-no-alt');
  console.log('no-alt checked:', await noAlt.isChecked());
  if (await noAlt.isChecked()) { await noAlt.uncheck(); await alt.waitForTimeout(800); }
  await alt.fill('#custom-text', 'ऊन ऊँट ऊषा');
  await alt.dispatchEvent('#custom-text', 'change');
  await alt.waitForTimeout(1500);
  console.log('custom lesson:', (await alt.locator('#text-remaining').innerText()).slice(0, 40));
  console.log('alt bar visible:', await alt.locator('#alt-helper-bar').isVisible());
  console.log('alt bar text:', (await alt.locator('#alt-helper-bar').innerText()).replace(/\s+/g, ' ').trim());
  console.log('hint:', (await alt.locator('#live-hint-strip').innerText()).replace(/\s+/g, ' ').trim());
  await alt.locator('#lesson-settings > summary').click();
  await alt.waitForTimeout(500);
  await alt.screenshot({ path: `${OUT}/alt-screen.png` });
  if (await alt.locator('#alt-helper-bar').isVisible()) {
    await alt.locator('#alt-helper-bar').screenshot({ path: `${OUT}/alt-hint.png` });
  }
  await alt.locator('#live-hint-strip').screenshot({ path: `${OUT}/hint-strip.png` });
  console.log('errors:', errs);
  await browser.close(); server.close();
})();
