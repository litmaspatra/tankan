// Generates the tables in alt-codes.html from the tutor's own key and Alt-code
// tables (src/js/tankan/progression.js, src/js/tankan/inscript.js), so the
// reference page can never drift from what the app teaches and shows in its
// hints. Run: node tools/build-alt-reference.cjs   (tests/alt-reference.cjs
// fails if the page is out of date).
const fs = require('node:fs');
const path = require('node:path');
const { load, ROOT } = require('./extract.cjs');

const PAGE = path.join(ROOT, 'alt-codes.html');
const data = load();

// ── helpers ──────────────────────────────────────────────────────────────
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const isDeva = s => /[\u0900-\u097F]/.test(s);

// Alt code per glyph. A glyph can sit on more than one code; the lowest wins.
const altByGlyph = {};
for (const [code, glyph] of Object.entries(data.KRUTIDEV_ALT_CODES)) {
  if (!altByGlyph[glyph] || code < altByGlyph[glyph]) altByGlyph[glyph] = code;
}

// Names, in the app's own words: key-hint names, then the Alt catalog, then
// the progression descriptions.
const nameByGlyph = {};
for (const v of Object.values(data.KRUTI_HINT_DESCS)) if (v.hi && v.name) nameByGlyph[v.hi] = v.name;
for (const e of data.ALT_CODES_CATALOG) if (!nameByGlyph[e.glyph]) nameByGlyph[e.glyph] = e.desc;
for (const e of data.KEY_PROGRESSION) if (!nameByGlyph[e.h] && e.d && !/^(Type|Shift|Alt)/.test(e.d)) nameByGlyph[e.h] = e.d;
const digitNames = { '१': 'Digit 1', '२': 'Digit 2', '३': 'Digit 3', '४': 'Digit 4', '५': 'Digit 5', '६': 'Digit 6', '७': 'Digit 7', '८': 'Digit 8', '९': 'Digit 9', '०': 'Digit 0' };
const extraNames = {
  'घ': 'Gha', 'भ': 'Bha', 'ट': 'Tta', 'ठ': 'Ttha', 'ड': 'Dda', 'ढ': 'Ddha', 'झ': 'Jha', 'फ': 'Pha',
  'क्': 'Half Ka', 'स्': 'Half Sa', 'म्': 'Half Ma', 'त्': 'Half Ta', 'ज्': 'Half Ja', 'ल्': 'Half La',
  'न्': 'Half Na', 'प्': 'Half Pa', 'व्': 'Half Va', 'च्': 'Half Cha', 'ग्': 'Half Ga', 'ब्': 'Half Ba',
  'द्': 'Half Da', 'र्': 'Reph (after the letter)', 'य्': 'Half Ya', 'श्': 'Half Sha', 'ष्': 'Half Shha',
  '़': 'Nukta', '्': 'Halant (virama)', 'ृ': 'Ri matra', 'ॅ': 'Candra E matra', 'ः': 'Visarga',
  'ऋ': 'Ri vowel', 'रु': 'Ru', 'रू': 'Roo', 'ऱ': 'Rra', 'ऽ': 'Avagraha', 'ह्': 'Half Ha',
  '१': 'Digit 1', '२': 'Digit 2', '३': 'Digit 3', '४': 'Digit 4', '५': 'Digit 5',
  '६': 'Digit 6', '७': 'Digit 7', '८': 'Digit 8', '९': 'Digit 9', '०': 'Digit 0',
};
for (const [g, n] of Object.entries(extraNames)) if (!nameByGlyph[g]) nameByGlyph[g] = n;
for (const [g, n] of Object.entries(digitNames)) nameByGlyph[g] = n;

// ── Kruti Dev key groups ─────────────────────────────────────────────────
const kb = {};
for (const row of data.KB_MATRIX) for (const k of row) if (k.code) kb[k.code] = k;

const KRUTI_GROUPS = [
  { id: 'home', codes: ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'] },
  { id: 'top', codes: ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight', 'Backslash'] },
  { id: 'bottom', codes: ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'] },
  { id: 'number', codes: ['Backquote', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'] },
];
const KEY_LABEL = code => code
  .replace(/^Key/, '').replace(/^Digit/, '')
  .replace('Backquote', '`').replace('Minus', '-').replace('Equal', '=')
  .replace('BracketLeft', '[').replace('BracketRight', ']').replace('Backslash', '\\')
  .replace('Semicolon', ';').replace('Quote', "'").replace('Comma', ',').replace('Period', '.').replace('Slash', '/');

const keyGlyphs = new Set();
for (const g of KRUTI_GROUPS) for (const code of g.codes) {
  const k = kb[code];
  if (!k) throw new Error('KB_MATRIX missing ' + code);
  keyGlyphs.add(k.h); keyGlyphs.add(k.sh);
}

// A matra, halant, nukta or bindu alone has nothing to sit on, so it is shown
// on a dotted circle, the same convention the Inscript guide uses.
const NEEDS_DOT = /^[\u0900-\u0903\u093C-\u094D]/;
const disp = ch => (NEEDS_DOT.test(ch) ? '\u25CC' + ch : ch);

function glyphCell(ch, withAlt = true) {
  if (ch === ' ') return '<td class="ref-cell"><span class="ref-space">space</span></td>';
  const latin = isDeva(ch) ? '' : ' ref-latin';
  const code = altByGlyph[ch];
  const note = code && withAlt ? `<span class="ref-alt-note">Alt + ${code}</span>` : '';
  return `<td class="ref-cell"><span class="ref-glyph${latin}">${esc(disp(ch))}</span>${note}</td>`;
}

const L = {
  en: {
    colKey: 'Key', colTypes: 'Types', colShift: 'With Shift', colAlt: 'Alt code',
    groupHome: 'Home row', groupTop: 'Top row', groupBottom: 'Bottom row', groupNumber: 'Number and symbol row',
    altColChar: 'Character', altColName: 'Name', altColAlt: 'Alt code', altColAlso: 'Or type it as', altColSample: 'Appears in',
    insColKey: 'Key', insColTypes: 'Types', insColShift: 'With Shift',
  },
  hi: {
    colKey: 'कुंजी', colTypes: 'अक्षर', colShift: 'Shift के साथ', colAlt: 'ऑल्ट कोड',
    groupHome: 'होम रो', groupTop: 'ऊपरी पंक्ति', groupBottom: 'निचली पंक्ति', groupNumber: 'संख्या और चिह्न पंक्ति',
    altColChar: 'अक्षर', altColName: 'नाम', altColAlt: 'ऑल्ट कोड', altColAlso: 'या ऐसे टाइप करें', altColSample: 'किस शब्द में',
    insColKey: 'कुंजी', insColTypes: 'अक्षर', insColShift: 'Shift के साथ',
  },
};

// Names for the Alt-code table, translated only where the app's English name
// is a plain letter name; the rest keep the English descriptor.
const NAME_HI = {
  'Chandrabindu (Alt code)': 'चंद्रबिंदु', 'Badi Oo vowel': 'दीर्घ ऊ', 'Avagraha (Alt only)': 'अवग्रह',
  'Half-Pha': 'आधा फ', 'Nya consonant (Alt only)': 'ञ', 'Digit 1': 'अंक १', 'Digit 2': 'अंक २',
  'Digit 3': 'अंक ३', 'Digit 4': 'अंक ४', 'Digit 5': 'अंक ५', 'Digit 6': 'अंक ६',
  'Digit 7': 'अंक ७', 'Digit 8': 'अंक ८', 'Digit 9': 'अंक ९', 'Digit 0': 'अंक ०',
  'Half Ha': 'आधा ह',
};
function nameFor(glyph, lang) {
  const n = nameByGlyph[glyph] || '';
  if (lang === 'hi') return NAME_HI[n] || n;
  return n;
}

// ── key tables ───────────────────────────────────────────────────────────
function keyTable(lang) {
  const t = L[lang];
  const head = `<thead><tr><th>${t.colKey}</th><th>${t.colTypes}</th><th>${t.colShift}</th></tr></thead>`;
  let body = '';
  for (const g of KRUTI_GROUPS) {
    body += `<tbody><tr class="ref-row-head"><th colspan="3" scope="colgroup">${t['group' + g.id[0].toUpperCase() + g.id.slice(1)]}</th></tr>`;
    for (const code of g.codes) {
      const k = kb[code];
      body += `<tr><td class="ref-cell ref-key"><kbd>${esc(KEY_LABEL(code))}</kbd></td>` +
        glyphCell(k.h) + glyphCell(k.sh) + '</tr>';
    }
    body += '</tbody>';
  }
  return `<div class="ref-scroll"><table class="ref-table ref-keys" data-ref-table="${lang}">${head}${body}</table></div>`;
}

// ── Alt-code table (every character that needs a code) ───────────────────
const catalogByGlyph = {};
for (const e of data.ALT_CODES_CATALOG) catalogByGlyph[e.glyph] = e;

// gail byte sequence -> readable keys. Uppercase byte = Shift held.
const SHIFTED_SYMBOL = {
  '~': '`', '!': '1', '@': '2', '#': '3', '$': '4', '%': '5', '^': '6', '&': '7', '*': '8',
  '(': '9', ')': '0', '_': '-', '+': '=', '{': '[', '}': ']', '|': '\\', ':': ';', '"': "'",
  '<': ',', '>': '.', '?': '/',
};
function keyChips(seq) {
  if (!seq) return '';
  const chips = [];
  for (const ch of seq) {
    let label = ch, shift = false;
    if (/[A-Z]/.test(ch)) { label = ch; shift = true; }
    else if (/[a-z]/.test(ch)) { label = ch.toUpperCase(); }
    else if (SHIFTED_SYMBOL[ch]) { label = SHIFTED_SYMBOL[ch]; shift = true; }
    chips.push(`<kbd${shift ? ' class="ref-shift"' : ''}>${esc(label)}</kbd>`);
  }
  return chips.join('<span class="ref-then">+</span>');
}

const cleanName = n => String(n).replace(/\s*\((no Alt code|single key|Alt only|Alt code)\)/g, '');

function altTable(lang) {
  const t = L[lang];
  const withName = lang === 'en';
  const rows = Object.entries(data.KRUTIDEV_ALT_CODES)
    .filter(([, glyph]) => !keyGlyphs.has(glyph))
    .sort((a, b) => a[0].localeCompare(b[0]));
  const head = `<thead><tr><th>${t.altColChar}</th>` + (withName ? `<th>${t.altColName}</th>` : '') +
    `<th>${t.altColAlt}</th><th>${t.altColAlso}</th><th>${t.altColSample}</th></tr></thead>`;
  let body = '<tbody>';
  for (const [code, glyph] of rows) {
    const cat = catalogByGlyph[glyph] || {};
    const hasAlso = Boolean(cat.gail);
    const also = hasAlso ? keyChips(cat.gail) : '<span class="ref-none">&#8211;</span>';
    const showSample = cat.sample && cat.sample !== glyph;
    const sample = showSample ? `<span class="ref-sample">${esc(cat.sample)}</span>` : '<span class="ref-none">&#8211;</span>';
    body += `<tr>${glyphCell(glyph, false).replace('<td class="ref-cell">', `<td class="ref-cell" data-label="${t.altColChar}">`)}` +
      (withName ? `<td class="ref-cell ref-name" data-label="${t.altColName}">${esc(cleanName(nameFor(glyph, lang)))}</td>` : '') +
      `<td class="ref-cell ref-alt" data-label="${t.altColAlt}"><code>Alt + ${code}</code></td>` +
      `<td class="ref-cell${hasAlso ? '' : ' ref-empty'}" data-label="${t.altColAlso}">${also}</td>` +
      `<td class="ref-cell${showSample ? '' : ' ref-empty'}" data-label="${t.altColSample}">${sample}</td></tr>`;
  }
  body += '</tbody>';
  return `<div class="ref-scroll"><table class="ref-table ref-alts" data-ref-table="${lang}">${head}${body}</table></div>`;
}

// ── conjuncts typed with plain keys only ────────────────────────────────
function conjunctTable(lang) {
  const t = L[lang];
  const rows = data.ALT_CODES_CATALOG.filter(e => !e.code);
  const withName = lang === 'en';
  const head = `<thead><tr><th>${t.altColChar}</th>` + (withName ? `<th>${t.altColName}</th>` : '') +
    `<th>${t.altColAlso}</th><th>${t.altColSample}</th></tr></thead>`;
  let body = '<tbody>';
  for (const e of rows) {
    body += `<tr><td class="ref-cell" data-label="${t.altColChar}"><span class="ref-glyph">${esc(disp(e.glyph))}</span></td>` +
      (withName ? `<td class="ref-cell ref-name" data-label="${t.altColName}">${esc(cleanName(e.desc))}</td>` : '') +
      `<td class="ref-cell" data-label="${t.altColAlso}">${keyChips(e.gail)}</td>` +
      `<td class="ref-cell" data-label="${t.altColSample}"><span class="ref-sample">${esc(e.sample)}</span></td></tr>`;
  }
  body += '</tbody>';
  return `<div class="ref-scroll"><table class="ref-table ref-conj" data-ref-table="${lang}">${head}${body}</table></div>`;
}

// ── Inscript layout ─────────────────────────────────────────────────────
const INS_GROUP_TITLES = [
  { id: 'number', from: 0 }, { id: 'top', from: 1 }, { id: 'home', from: 2 }, { id: 'bottom', from: 3 },
];
function insTable(lang) {
  const t = L[lang];
  const head = `<thead><tr><th>${t.insColKey}</th><th>${t.insColTypes}</th><th>${t.insColShift}</th></tr></thead>`;
  let body = '';
  for (const g of INS_GROUP_TITLES) {
    const codes = data.INS_ROWS[g.from];
    body += `<tbody><tr class="ref-row-head"><th colspan="3" scope="colgroup">${t['group' + g.id[0].toUpperCase() + g.id.slice(1)]}</th></tr>`;
    for (const code of codes) {
      const pair = data.INS_MAP[code];
      if (!pair) continue;
      const shifted = data.INS_SHORT[code] || pair[1];
      body += `<tr><td class="ref-cell ref-key"><kbd>${esc(KEY_LABEL(code))}</kbd></td>` +
        glyphCell(pair[0]) + glyphCell(shifted) + '</tr>';
    }
    body += '</tbody>';
  }
  return `<div class="ref-scroll"><table class="ref-table ref-ins" data-ref-table="${lang}">${head}${body}</table></div>`;
}

// ── write into the page ─────────────────────────────────────────────────
const blocks = {
  'keys-en': () => keyTable('en'),
  'keys-hi': () => keyTable('hi'),
  'alts-en': () => altTable('en'),
  'alts-hi': () => altTable('hi'),
  'conj-en': () => conjunctTable('en'),
  'conj-hi': () => conjunctTable('hi'),
  'ins-en': () => insTable('en'),
  'ins-hi': () => insTable('hi'),
};

function build(html) {
  let out = html, count = 0;
  for (const [name, fn] of Object.entries(blocks)) {
    const re = new RegExp('(<!-- GEN:' + name + ' START -->)[\\s\\S]*?(<!-- GEN:' + name + ' END -->)');
    if (!re.test(out)) continue;
    out = out.replace(re, (m, a, b) => a + '\n' + fn() + '\n' + b);
    count++;
  }
  return { out, count };
}

if (require.main === module) {
  const html = fs.readFileSync(PAGE, 'utf8');
  const { out, count } = build(html);
  if (count !== Object.keys(blocks).length) throw new Error('only replaced ' + count + ' blocks');
  if (out !== html) fs.writeFileSync(PAGE, out);
  const rows = Object.keys(data.KRUTIDEV_ALT_CODES).length;
  console.log('alt-codes.html: ' + count + ' tables written (' + rows + ' Alt codes, ' +
    keyGlyphs.size + ' keyed characters)');
}

module.exports = { build, keyGlyphs, nameByGlyph, altByGlyph, PAGE };
