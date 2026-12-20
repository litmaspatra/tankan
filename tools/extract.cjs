// Pull the app's own key/Alt-code tables out of the source files so the
// reference page can never drift from what the tutor teaches.
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');

function literalAt(src, name) {
  const re = new RegExp('(?:const|let|var)\\s+' + name + '\\s*=\\s*');
  const m = re.exec(src);
  if (!m) throw new Error('not found: ' + name);
  let i = m.index + m[0].length, depth = 0, out = '';
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') {           // string literal
      const q = c; out += c; i++;
      for (; i < src.length; i++) {
        out += src[i];
        if (src[i] === '\\') { i++; out += src[i]; continue; }
        if (src[i] === q) break;
      }
      continue;
    }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; out += '\n'; continue; }
    if (c === '/' && src[i + 1] === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++; i++; continue; }
    if (c === '{' || c === '[' || c === '(') depth++;
    if (c === '}' || c === ']' || c === ')') depth--;
    if (depth === 0 && (c === ';' || (c === '\n' && /[}\]"'\d]/.test(out.trim().slice(-1))))) break;
    out += c;
  }
  return out.trim();
}
function value(src, name) { return new Function('return (' + literalAt(src, name) + ')')(); }

function load() {
  const prog = fs.readFileSync(path.join(ROOT, 'src/js/tankan/progression.js'), 'utf8');
  const eng = fs.readFileSync(path.join(ROOT, 'src/js/tankan/engine.js'), 'utf8');
  const ins = fs.readFileSync(path.join(ROOT, 'src/js/tankan/inscript.js'), 'utf8');
  return {
    KEY_PROGRESSION: value(prog, 'KEY_PROGRESSION'),
    KB_MATRIX: value(prog, 'KB_MATRIX'),
    ALT_CODES_CATALOG: value(prog, 'ALT_CODES_CATALOG'),
    KRUTIDEV_ALT_CODES: value(prog, 'KRUTIDEV_ALT_CODES'),
    KRUTI_HINT_DESCS: value(eng, 'KRUTI_HINT_DESCS'),
    INS_MAP: value(ins, 'MAP'),
    INS_ROWS: value(ins, 'ROWS'),
    INS_SHORT: value(ins, 'SHORT'),
    INS_FINGERS: value(ins, 'FINGERS'),
  };
}
module.exports = { load, ROOT };
