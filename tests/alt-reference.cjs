// The reference tables in alt-codes.html are generated from the tutor's own
// key and Alt-code tables. This test fails if the page drifts from the app,
// or if a keyed character or an Alt code is missing from the page.
// Run: node tests/alt-reference.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const { build } = require('../tools/build-alt-reference.cjs');

const html = fs.readFileSync(path.join(ROOT, 'alt-codes.html'), 'utf8');
const { out } = build(html);
assert.equal(out, html, 'alt-codes.html is out of date: run node tools/build-alt-reference.cjs');

// every Kruti Dev key glyph and every Alt code appears in both languages
const { keyGlyphs } = require('../tools/build-alt-reference.cjs');
const { load } = require('../tools/extract.cjs');
const data = load();
for (const lang of ['en', 'hi']) {
  const block = html.slice(html.indexOf(`<div id="content-${lang}"`));
  const body = block.slice(0, block.indexOf(`<!-- GEN:ins-${lang} END -->`));
  for (const glyph of keyGlyphs) {
    assert.ok(body.includes(glyph), lang + ': keyed character present: ' + glyph);
  }
  for (const code of Object.keys(data.KRUTIDEV_ALT_CODES)) {
    assert.ok(body.includes('Alt + ' + code), lang + ': Alt code present: ' + code);
  }
  for (const code of Object.keys(data.INS_MAP)) {
    assert.ok(data.INS_MAP[code].length === 2, 'Inscript map shape: ' + code);
  }
}
console.log('alt-reference: ok');
