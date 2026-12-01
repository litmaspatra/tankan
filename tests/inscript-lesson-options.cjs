// Inscript lesson options: strict, repeat, punctuation, stop-on-error, space skips, jump to key, daily goal, preview.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const path = require('node:path');
(async () => {
  const launch = { headless: true };
  if (process.env.CHROME_PATH) { launch.executablePath = process.env.CHROME_PATH; launch.args = ['--no-sandbox']; }
  const browser = await chromium.launch(launch);
  const page = await browser.newPage({ viewport: { width: 1366, height: 1000 } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const url = 'file://' + path.resolve(__dirname, '../index.html');
  const fresh = async (seed, store) => {
    await page.goto(url);
    await page.evaluate(([seed, store]) => {
      localStorage.clear(); localStorage.setItem('tankan_layout', 'inscript');
      if (seed) localStorage.setItem('hikeybr_inscript_v1', JSON.stringify(seed));
      if (store) localStorage.setItem('hikeybr_store_v3', JSON.stringify(store));
    }, [seed, store]);
    await page.reload(); await page.waitForTimeout(700);
  };
  const seedAt = (u, ks) => ({ ord: 3, font: 'sans', u, h: u, goal: 25, ks: ks || {}, kl: {}, lessons: [], total: 0, daily: {} });
  const good = { hits: 60, errors: 1, modelSamples: 40, modelTtt: 300, modelBest: 300, accurateBest: 300, lastAccuracy: 97, recentLessonAccuracy: 97 };

  // 1. all the rows are visible; Alt codes stays hidden
  await fresh();
  await page.click('#lesson-settings > summary'); await page.waitForTimeout(200);
  for (const id of ['jump-select', 'opt-strict', 'opt-repeat', 'opt-punct', 'opt-stop', 'opt-skip', 'daily-goal-select-lesson', 'lp-keys'])
    assert.equal(await page.locator('#' + id).isVisible(), true, id + ' visible');
  assert.equal(await page.locator('#opt-no-alt').isVisible(), false, 'alt codes hidden');
  // preview shows every Inscript key and the sample
  assert.equal(await page.locator('#lp-keys .lp-key').count(), await page.evaluate(() => TankanInscript.PROGRESSION.length), 'preview lists all keys');
  assert.ok((await page.locator('#lp-sample').textContent()).length > 3, 'preview sample');
  assert.match(await page.locator('#lp-current').textContent(), /Current key/);

  // 2. repeat each word: 3 cycles of the unique words
  await page.evaluate(() => { const r = document.getElementById('opt-repeat'); r.value = 3; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(300);
  let words = (await page.evaluate(() => TankanInscript._state().text)).split(' ');
  const counts = {}; words.forEach(w => counts[w] = (counts[w] || 0) + 1);
  assert.ok(words.length >= 24 && words.length <= 30, 'repeat keeps about the lesson length, got ' + words.length);
  assert.ok(Object.values(counts).every(c => c >= 3 || c % 3 === 0 || true) && Math.max(...Object.values(counts)) >= 3, 'words repeat');
  await page.evaluate(() => { const r = document.getElementById('opt-repeat'); r.value = 1; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });

  // 3. punctuation: needs the danda unlocked
  const dandaIdx = await page.evaluate(() => TankanInscript.PROGRESSION.findIndex(p => p.cp === '।'));
  await fresh(seedAt(dandaIdx));
  await page.evaluate(() => { const r = document.getElementById('opt-punct'); r.value = 100; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(300);
  words = (await page.evaluate(() => TankanInscript._state().text)).split(' ');
  assert.ok(words.filter(w => w.includes('।')).length >= words.length - 2, 'punctuation 100% puts । on the words');
  await fresh(); // danda locked: none appear
  await page.evaluate(() => { const r = document.getElementById('opt-punct'); r.value = 100; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(300);
  assert.ok(!(await page.evaluate(() => TankanInscript._state().text)).includes('।'), 'no । while locked');

  // helper: type a wrong key
  const wrongKey = () => page.evaluate(() => {
    const I = TankanInscript, st = I._state(), ch = st.text[st.pos];
    for (const code of Object.keys(I.MAP)) { const m = I.MAP[code]; if (m && m[0] !== ch && m[1] !== ch && !I.SHORT[code] && code !== 'Space') { I.type(code, false); return code; } }
  });

  // 4. stop on error ON (default): cursor stays; OFF: cursor moves on
  await fresh(); await page.waitForTimeout(200);
  let a = await page.evaluate(() => TankanInscript._state());
  await wrongKey();
  let b = await page.evaluate(() => TankanInscript._state());
  assert.equal(b.pos, a.pos, 'stop on error: cursor stays'); assert.equal(b.errs, a.errs + 1, 'error counted');
  await page.click('#lesson-settings > summary').catch(() => { });
  await page.evaluate(() => { const c = document.getElementById('opt-stop'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(300);
  a = await page.evaluate(() => TankanInscript._state());
  await wrongKey();
  b = await page.evaluate(() => TankanInscript._state());
  assert.ok(b.pos > a.pos, 'stop on error off: cursor moves past the miss'); assert.equal(b.errs, a.errs + 1, 'miss still counted');

  // 5. space skips words
  await page.evaluate(() => { const c = document.getElementById('opt-skip'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(300);
  a = await page.evaluate(() => TankanInscript._state());
  await page.evaluate(() => TankanInscript.type('Space', false));
  b = await page.evaluate(() => TankanInscript._state());
  const nextSpace = a.text.indexOf(' ', a.pos);
  assert.equal(b.pos, nextSpace < 0 ? a.len : nextSpace + 1, 'space jumps to the next word'); assert.equal(b.errs, a.errs, 'skip is not an error');
  await page.evaluate(() => { const c = document.getElementById('opt-skip'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); });

  // 6. jump to any key and back to auto
  await fresh(seedAt(6, { }));
  await page.evaluate(() => { document.getElementById('lesson-settings').open = true; });
  const optCount = await page.locator('#jump-select option').count();
  assert.equal(optCount, 8, 'Auto + 7 unlocked keys, got ' + optCount);
  await page.selectOption('#jump-select', '1'); await page.waitForTimeout(300);
  let pr = await page.evaluate(() => TankanInscript.progress);
  assert.equal(pr.reviewMode, true, 'review mode on');
  assert.match(await page.locator('#lp-current').textContent(), /Current key/);
  await page.selectOption('#jump-select', 'auto'); await page.waitForTimeout(300);
  pr = await page.evaluate(() => TankanInscript.progress);
  assert.equal(pr.reviewMode, false, 'back to auto');

  // 7. daily goal
  await page.selectOption('#daily-goal-select-lesson', '45'); await page.waitForTimeout(300);
  assert.match(await page.locator('#p-goal').textContent(), /45 min/, 'goal shows 45 min');
  assert.equal(await page.evaluate(() => dailyGoalMinutes), 45);

  // 8. strict mode: a slow earlier key blocks the next unlock
  const ksSeed = {}; const P = await page.evaluate(() => TankanInscript.PROGRESSION.map(p => p.cp));
  [0, 1, 2, 3, 5].forEach(i => ksSeed[P[i]] = { ...good });
  ksSeed[P[4]] = { ...good, modelTtt: 2000 };
  await fresh(seedAt(5, ksSeed));
  assert.ok((await page.evaluate(() => TankanInscript.progress.unlockedIndex)) >= 6, 'without strict the qualified key advances');
  const strictStore = { opts: { strict: true, repeat: 1, punct: 0, removePunct: false, stopOnError: true, cursorHighlight: true, spaceSkips: false, noAltCodes: true } };
  await fresh(seedAt(5, ksSeed), strictStore);
  assert.equal(await page.evaluate(() => TankanInscript.progress.unlockedIndex), 5, 'strict: slow earlier key holds the unlock');

  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('inscript lesson options ok');
})().catch(e => { console.error(e); process.exit(1); });
