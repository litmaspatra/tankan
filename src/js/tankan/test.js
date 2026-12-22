'use strict';
/* Test tab: timed (1/5/10 min) and full-paragraph typing tests.
   Self-contained: it reads the shared engine helpers but never writes lessons,
   progress, stats, sync or the leaderboard, and stores nothing at all. */
(function () {
    const $ = id => document.getElementById(id);
    const panel = $('panel-test');
    if (!panel) return;
    const PASSAGES = Object.assign({}, window.TANKAN_TEST_PASSAGES || {});
    /* The long paragraph library (data/test-passages-2.js) is fetched the first
       time the Test tab is opened, so the practice screen never pays for it. */
    let extraState = 0;                 // 0 not requested, 1 loading, 2 ready
    let lastText = '';
    function mergeExtra() {
        const X = window.TANKAN_TEST_PASSAGES_EXTRA;
        if (!X) return;
        for (const b of Object.keys(X)) PASSAGES[b] = (PASSAGES[b] || []).concat(X[b].map(x => typeof x === 'string' ? { t: x } : x));
        pool = { key: '', list: [] };
        extraState = 2;
    }
    function ensureExtraPassages() {
        if (extraState) return;
        extraState = 1;
        const s = document.createElement('script');
        s.src = '/data/test-passages-2.js?v=20261221-bands1';
        s.onload = mergeExtra;
        s.onerror = () => { extraState = 0; };
        document.head.appendChild(s);
    }
    const input = $('test-input'), stream = $('test-stream');
    const nodes = [$('test-correct'), $('test-current'), $('test-remaining')];
    const kbBtn = $('tst-kb'), kbDot = $('tst-kbdot'), kbSlot = $('test-kbd-slot');
    const PUNCT = '।,.-?!';
    const SHIFTED = /[A-Z~!@#$%^&*()_+{}|:"<>?]/;
    const BAND_HINTS = {
        5: 'Band 5: story prose averaging about 4.9 keys per word.',
        6: 'Band 6: denser prose averaging about 5.6 keys per word.',
        7: 'Band 7: random longer words averaging 7 keys per word (no passages).'
    };

    const T = { mode: 300, band: 6, kb: false };     // settings live in memory only
    let run = null;                                   // current test state
    let pool = { key: '', list: [] };                 // shuffled passages not yet used
    let wordBank = null;
    let tick = null;
    let kbHome = null;

    const isInscript = () => !!(window.TankanInscript && TankanInscript.active);
    /* Test text never needs Alt codes. Chandrabindu is shown as bindu (ं) on Kruti; the few words
       with letters that exist only as Alt codes (ऊ, ञ other than ज्ञ, ऽ) are left out of the Test. */
    const conv = t => unicodeToKrutiDev(t.replace(/ँ/g, 'ं'), { noAlt: true });
    const needsAlt = t => /ऊ|ऽ|(?<!ज्)ञ/.test(t);
    const typeable = t => !needsAlt(t) && !/[\u0900-\u097F]/.test(conv(t));
    const inscriptOk = t => Array.from(t).every(c => c === ' ' || PUNCT.includes(c) || c in TankanInscript.REV);
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const fmtTime = s => { s = Math.max(0, s); const m = Math.floor(s / 60); return String(m).padStart(2, '0') + ':' + (s - m * 60).toFixed(1).padStart(4, '0'); };
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    /* ---------- text supply ---------- */
    function buildWordBank() {
        if (wordBank) return wordBank;
        /* loan-word nuktas (ज़ फ़ क़ ख़ ग़ य़) are dropped; ड़ and ढ़ stay, they are native Hindi letters */
        const noLoanNukta = w => w.normalize('NFD').replace(/([\u091c\u092b\u0915\u0916\u0917\u092f])\u093c/g, '$1').normalize('NFC');
        const all = [...new Set([...HINDI_WORD_BANK, ...FREQUENCY_WORDS, ...OFFICIAL_WORDS].map(noLoanNukta))];
        wordBank = { 6: [], 7: [], 8: [] };
        const BAD = new Set(['काळजो', 'कोऽपि', 'देवोऽपि', 'सोऽपि', 'सोऽहम्', 'मुद्दाई', 'नगरविकास', 'मुख्यसचिव', 'रुपरेखा', 'ह्लादन', 'ह्लादिनी']);
        for (const w of all) {
            if (BAD.has(w) || !isSuitableWord(w) || !typeable(w)) continue;
            const n = conv(w).length;
            if (wordBank[n] && (!isInscript() || inscriptOk(w))) wordBank[n].push(w);
        }
        return wordBank;
    }
    function bankPassage() {
        const b = buildWordBank(), out = [];
        for (let i = 0; i < 30; i++) {
            const r = Math.random(), n = r < 0.25 ? 6 : r < 0.75 ? 7 : 8;
            const list = b[n].length ? b[n] : b[7];
            out.push(list[Math.floor(Math.random() * list.length)]);
        }
        return { t: out.join(' ') + '।', bank: true };
    }
    function nextPassage() {
        if (T.band === 7) return bankPassage();
        const key = T.band + (isInscript() ? 'i' : 'k');
        if (pool.key !== key || !pool.list.length) {
            let l = (PASSAGES[T.band] || []).slice();
            l = l.filter(p => isInscript() ? inscriptOk(p.t) : typeable(p.t));
            pool = { key, list: shuffle(l) };
        }
        return pool.list.pop();
    }

    /* A timed test gets one long text (about 3000 words, far more than anyone types
       in 10 minutes) so only the clock ends it, whatever the duration. */
    function timedPassage() {
        const target = 3000, parts = [];
        let words = 0;
        while (words < target) {
            const p = nextPassage();
            parts.push(p); words += p.t.split(/\s+/).length;
        }
        return { t: parts.map(x => x.t).join(' '), parts, bank: parts[0].bank };
    }
    const unitLen = t => isInscript() ? Array.from(t).length : conv(t).length;

    /* ---------- one passage as typing units ---------- */
    function makeSeg(p) {
        const ins = isInscript();
        const units = ins ? Array.from(p.t) : conv(p.t).split('');
        const punct = ins ? new Set(PUNCT.split('')) : new Set(PUNCT.split('').map(c => conv(c)));
        return { p, units, punct, pos: 0, miss: new Set(), typed: false };
    }

    /* ---------- rendering ---------- */
    function render(flash) {
        const s = run.seg, ins = isInscript();
        /* Long timed texts: draw only a window around the cursor so each key stays cheap. */
        let vUnits = s.units, vPos = s.pos, vMiss = s.miss;
        if (s.p.parts) {
            if (s.win === undefined || s.pos < s.win || s.pos - s.win > 500) {
                let a = Math.max(0, s.pos - 120);
                while (a > 0 && s.units[a] !== ' ') a--;
                /* Re-start the window on a line that is already on screen, so no word
                   changes line when the window moves (a different first word re-wraps everything). */
                if (!ins && s.win !== undefined && s.pos >= s.win) {
                    try {
                        let off = 0, lastTop = null, best = null;
                        for (const n of nodes) for (const c of n.childNodes) {
                            const len = c.textContent.length;
                            if (c.nodeType === 1 && c.classList.contains('w')) {
                                const top = Math.round(c.getBoundingClientRect().top);
                                if (lastTop === null || top > lastTop + 4) { if (s.win + off <= s.pos - 60) best = s.win + off; lastTop = top; }
                            }
                            off += len;
                        }
                        if (best !== null && best <= s.pos - 60 && (s.units[best] === undefined || s.units[best] !== ' ')) a = best;
                    } catch (_) { /* keep the plain window start */ }
                }
                s.win = a;
            }
            /* end the window on a whole word, never mid-word (the text itself never runs out) */
            let wEnd = Math.min(s.units.length, s.win + 1400);
            if (wEnd < s.units.length) { while (wEnd > s.win + 600 && s.units[wEnd] !== ' ') wEnd--; }
            vUnits = s.units.slice(s.win, wEnd); vPos = s.pos - s.win;
            vMiss = new Set(); s.miss.forEach(m => { if (m >= s.win) vMiss.add(m - s.win); });
        }
        if (!ins) {
            const font = FONT_REGISTRY[displayFont] || FONT_REGISTRY.tankan;
            stream.style.fontFamily = `'${font.family}', 'Noto Sans Devanagari', sans-serif`;
            const text = vUnits.join('');
            window.TankanLegacyRenderer.stream(nodes, text, vPos, displayFont, vMiss);
            nodes[1].className = 'text-current' + (vUnits[vPos] === ' ' ? ' space-cursor' : '');
        } else {
            stream.style.fontFamily = "'Mangal','Noto Sans Devanagari',sans-serif";
            const text = vUnits.join('');
            const segs = segmenter ? Array.from(segmenter.segment(text), x => x.segment) : vUnits;
            let off = 0, idx = segs.length;
            for (let i = 0; i < segs.length; i++) { const len = Array.from(segs[i]).length; if (vPos < off + len) { idx = i; break; } off += len; }
            nodes[0].textContent = segs.slice(0, idx).join('');
            nodes[1].textContent = idx < segs.length ? segs[idx] : '';
            nodes[1].className = 'text-current' + (segs[idx] === ' ' ? ' space-cursor' : '');
            nodes[2].textContent = segs.slice(idx + 1).join('');
        }
        if (flash) {
            nodes[1].classList.remove('error-flash'); void nodes[1].offsetWidth; nodes[1].classList.add('error-flash');
            setTimeout(() => nodes[1].classList.remove('error-flash'), 220);
        }
        const sr = $('test-sr'); if (sr && sr.dataset.t !== s.p.t) { sr.dataset.t = s.p.t; sr.textContent = s.p.t; }
        if (s.p.parts) {
            const cur = nodes[1], lh = parseFloat(getComputedStyle(stream).lineHeight) || 36;
            const ln = Math.round((cur.offsetTop - stream.offsetTop - 6) / lh); stream.scrollTop = Math.max(0, (ln - 1) * lh);
        }
        keyHint();
    }
    function keyHint() {
        if (!T.kb || isInscript() || !run || run.state === 'done') return;
        const s = run.seg;
        if (s.pos >= s.units.length) return;
        try {
            const hint = getKrutiKeystrokeHint(s.units[s.pos], s.pos > 0 ? s.units[s.pos - 1] : null);
            updateKeyboardHighlights({ targetKey: hint.physicalKey, isShifted: hint.isShifted });
            document.querySelectorAll('#keyboard-frame .unlocked,#keyboard-frame [class*="heat-"]').forEach(k => k.classList.remove('unlocked', 'heat-1', 'heat-2', 'heat-3'));
        } catch (_) { /* hint is cosmetic */ }
    }
    function updateStats() {
        if (!run) return;
        const el = elapsed(), c = run.correct, e = run.errors;
        const acc = c + e ? c / (c + e) * 100 : 100;
        const wpm = el > 0 ? c / 5 / (el / 60) : 0;
        const shown = T.mode ? Math.max(0, T.mode - el) : el;
        $('test-stats').textContent = `${fmtTime(shown)} / ${c} / ${acc.toFixed(1)}% / ${wpm.toFixed(1)}wpm`;
    }
    const elapsed = () => !run || !run.t0 ? 0 : ((run.tEnd || Date.now()) - run.t0) / 1000;

    /* ---------- lifecycle ---------- */
    function newTest(again) {
        const prevFirst = again === true && run && run.used[0] ? run.used[0].p : null;
        clearInterval(tick); tick = null;
        $('test-results').hidden = true; $('test-play').hidden = false;
        /* Idle: the board belongs under the stats line, above the results. */
        const boardIdle = $('test-board'), resIdle = $('test-results');
        if (boardIdle && resIdle.nextElementSibling === boardIdle) resIdle.before(boardIdle);
        const first = prevFirst || (T.mode ? timedPassage() : nextPassage());
        run = { state: 'idle', seg: makeSeg(first), used: [], correct: 0, errors: 0, keys: 0, words: 0, keyDepress: 0, ev: [], errT: [], t0: 0, tEnd: 0, curWord: false, distinct: new Set() };
        run.used.push(run.seg);
        stream.scrollTop = 0;
        render(false); updateStats();
        $('test-band-hint').textContent = BAND_HINTS[T.band];
        input.focus({ preventScroll: true });
    }
    function begin() {
        run.state = 'running'; run.t0 = Date.now();
        tick = setInterval(() => {
            if (T.mode && elapsed() >= T.mode) { finish(); return; }
            updateStats();
        }, 100);
    }
    function finish() {
        if (!run || run.state === 'done') return;
        run.tEnd = run.t0 + (T.mode ? Math.min(Date.now() - run.t0, T.mode * 1000) : Date.now() - run.t0);
        run.state = 'done';
        run.doneAt = Date.now();
        clearInterval(tick); tick = null;
        updateStats();
        showResults();
        shareTest();
    }

    /* ---------- input ---------- */
    function hit(matched, shifted, ch) {
        const s = run.seg;
        if (!run.t0) begin();
        s.typed = true;
        for (let i = 0; i < matched; i++) {
            const u = s.units[s.pos + i];
            run.correct++;
            if (u === ' ') { if (run.curWord) run.words++; run.curWord = false; }
            else if (!s.punct.has(u)) { run.keys++; run.curWord = true; run.distinct.add(u); if (SHIFTED.test(u) && !isInscript()) run.keyDepress++; }
        }
        run.keyDepress += matched + (isInscript() && shifted ? 1 : 0);
        run.ev.push([Date.now() - run.t0, matched]);
        s.pos += matched;
        try { sound.click(); } catch (_) { }
        if (s.pos >= s.units.length) {
            if (run.curWord) { run.words++; run.curWord = false; }
            if (!T.mode) { finish(); return; }
            const nxt = makeSeg(T.mode ? timedPassage() : nextPassage());
            run.seg = nxt; run.used.push(nxt);
            stream.scrollTop = 0;
        }
        render(false); updateStats();
    }
    function miss() {
        const s = run.seg;
        if (!run.t0) begin();
        s.typed = true;
        run.errors++; run.errT.push(Date.now() - run.t0);
        s.miss.add(s.pos);
        try { sound.error(); } catch (_) { }
        render(true); updateStats();
    }
    function pressKruti(pressed) {
        const u = run.seg.units[run.seg.pos];
        if (pressed === u || false) hit(1, false, pressed); else miss();
    }
    function pressInscript(code, shift) {
        const I = TankanInscript, m = I.MAP[code];
        if (!m) return;
        const opts = shift && I.SHORT[code] ? [I.SHORT[code], m[1]] : [m[shift ? 1 : 0]];
        const s = run.seg;
        for (const o of opts) {
            const a = Array.from(o);
            if (s.units.slice(s.pos, s.pos + a.length).join('') === o) { hit(a.length, shift, o); return; }
        }
        miss();
    }
    input.addEventListener('keydown', e => {
        if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta' || e.key === 'CapsLock' || e.key === 'Tab') return;
        /* In focus mode Esc leaves fullscreen instead of starting a new test. */
        if (e.key === 'Escape') { if (document.documentElement.classList.contains('focus-mode')) return; e.preventDefault(); newTest(); return; }
        if (e.ctrlKey || e.metaKey) return;
        if (e.code && e.code.startsWith('Numpad')) { e.preventDefault(); return; }
        if (e.key === 'Enter' && run && run.state === 'done') { e.preventDefault(); return; }
        if (e.key.length > 1) { if (e.key === 'Backspace' || e.key === 'Enter') e.preventDefault(); return; }
        e.preventDefault();
        if (!run) return;
        if (run.state === 'done') return;   /* results stay until Next test / Retry is tapped */
        if (e.getModifierState && e.getModifierState('CapsLock')) return;
        if (isInscript()) { pressInscript(e.code, e.shiftKey); return; }
        let pressed = e.key;
        if (e.code === 'Space') pressed = ' ';
        else if (e.code === 'Semicolon') pressed = (e.shiftKey || e.key === ':') ? ':' : ';';
        else if (e.code === 'Quote') pressed = (e.shiftKey || e.key === '"') ? '"' : "'";
        else if (e.code === 'Comma') pressed = (e.shiftKey || e.key === '<') ? '<' : ',';
        else if (e.code === 'Period') pressed = (e.shiftKey || e.key === '>') ? '>' : '.';
        else if (e.code === 'Slash') pressed = (e.shiftKey || e.key === '?') ? '?' : '/';
        else if (e.code === 'BracketLeft') pressed = (e.shiftKey || e.key === '{') ? '{' : '[';
        else if (e.code === 'BracketRight') pressed = (e.shiftKey || e.key === '}') ? '}' : ']';
        else if (e.code === 'Backquote') pressed = (e.shiftKey || e.key === '~') ? '~' : '`';
        else if (e.code === 'Equal') pressed = (e.shiftKey || e.key === '+') ? '+' : '=';
        else if (e.code === 'Minus') pressed = (e.shiftKey || e.key === '_') ? '_' : '-';
        pressKruti(pressed);
    });
    input.addEventListener('input', () => { input.value = ''; });
    $('test-canvas').addEventListener('mousedown', e => { e.preventDefault(); input.focus({ preventScroll: true }); });
    // While the Test tab is open, keep keystrokes away from the practice input.
    document.addEventListener('keydown', e => {
        if (!panel.classList.contains('active')) return;
        const tag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
        if (tag !== 'input' && tag !== 'select' && tag !== 'textarea' && !(tag === 'button' && run && run.state === 'done') && !e.ctrlKey && !e.metaKey) input.focus({ preventScroll: true });
    }, true);

    /* ---------- results ---------- */
    let gData = null;
    /* Hover/touch readout on the results graph: time, wpm, raw. */
    function wireGraphHover() {
        const box = document.querySelector('#test-results .tst-graph'), svg = box && box.querySelector('svg'), ov = svg && svg.querySelector('#tg-ov');
        if (!ov || !gData) return;
        const { raw, cum, total, L, R, W, B, Tp, top } = gData, h = svg.querySelector('#tg-h'), tip = document.createElement('div');
        tip.className = 'tst-tip'; tip.hidden = true; box.appendChild(tip);
        const Y = v => B - v / top * (B - Tp);
        const move = e => {
            const r = svg.getBoundingClientRect(), vx = (e.clientX - r.left) / r.width * W;
            const sec = Math.max(1, Math.min(total, Math.round((vx - L) / (R - L) * (total - 1) + 1))), x = L + (sec - 1) / (total - 1) * (R - L);
            const l = svg.querySelector('#tg-l'), c = svg.querySelector('#tg-c'), q = svg.querySelector('#tg-r');
            l.setAttribute('x1', x); l.setAttribute('x2', x); c.setAttribute('cx', x); c.setAttribute('cy', Y(cum[sec - 1])); q.setAttribute('cx', x); q.setAttribute('cy', Y(raw[sec - 1]));
            h.style.display = '';
            tip.innerHTML = '<i>' + sec + 's</i><br><b>' + cum[sec - 1].toFixed(1) + '</b> wpm<br>' + raw[sec - 1].toFixed(1) + ' raw';
            tip.hidden = false;
            const br = box.getBoundingClientRect(), pxp = r.left - br.left + x / W * r.width, pyp = r.top - br.top + Y(raw[sec - 1]) / (B + 22) * r.height;
            tip.style.left = (pxp > br.width * 0.7 ? pxp - tip.offsetWidth - 12 : pxp + 12) + 'px';
            tip.style.top = Math.max(0, pyp - 20) + 'px';
        };
        const hide = () => { h.style.display = 'none'; tip.hidden = true; };
        ov.addEventListener('pointermove', move); ov.addEventListener('pointerdown', move); ov.addEventListener('pointerleave', hide); ov.addEventListener('pointercancel', hide);
    }
    function graph() {
        const total = Math.max(1, Math.round(elapsed()));
        const W = 540, H = 170, L = 26, R = 520, B = 148, Tp = 16;
        const cum = [], raw = [];
        for (let s = 1; s <= total; s++) {
            let c = 0, w = 0;
            for (const [t, m] of run.ev) { if (t <= s * 1000) c += m; if (t > (s - 5) * 1000 && t <= s * 1000) w += m; }
            cum.push(c / 5 / (s / 60)); raw.push(w / 5 / (Math.min(s, 5) / 60));
        }
        const maxV = Math.max(10, ...raw, ...cum), top = Math.ceil(maxV / 10) * 10;
        const X = s => total > 1 ? L + (s - 1) / (total - 1) * (R - L) : L, Y = v => B - v / top * (B - Tp);
        const pl = a => a.map((v, i) => X(i + 1).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
        let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Speed over time"><line x1="${L}" x2="${R}" y1="${B}" y2="${B}" stroke="currentColor" opacity=".3"/><line x1="${L}" x2="${R}" y1="${Y(top / 2)}" y2="${Y(top / 2)}" stroke="currentColor" opacity=".15"/>`;
        svg += `<text class="lg-tick" x="2" y="${Tp + 3}">${top}</text><text class="lg-tick" x="2" y="${Y(top / 2) + 3}">${top / 2}</text><text class="lg-tick" x="2" y="${B + 3}">0</text>`;
        const step = Math.max(1, Math.ceil(total / 7));
        for (let s = 1; s <= total; s += step) svg += `<text class="lg-tick" x="${X(s)}" y="${B + 14}" text-anchor="middle">${s}s</text>`;
        if (total > 1) svg += `<polyline points="${pl(raw)}" fill="none" stroke="currentColor" opacity=".55" stroke-dasharray="3 3" stroke-width="1"/><polyline points="${pl(cum)}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>`;
        for (const t of run.errT) { if (t > run.tEnd - run.t0) continue; const x = X(Math.max(1, Math.min(total, t / 1000))); svg += `<path d="M${x - 4} ${Tp - 6}l8 8m0-8l-8 8" stroke="var(--error)" stroke-width="2" fill="none"/>`; }
        gData = { raw, cum, total, L, R, W, B, Tp, top };
        if (total > 1) {
            /* Peak of the raw line: ring plus small label, kept inside the chart. */
            const pk = Math.max(...raw), pi = raw.indexOf(pk), px = X(pi + 1), py = Y(pk);
            const ly = py - 8 < 9 ? py + 16 : py - 8, anc = px < L + 24 ? 'start' : px > R - 24 ? 'end' : 'middle';
            svg += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3.5" fill="var(--bg)" stroke="var(--text)" stroke-width="1.8"/><text x="${px.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anc}" style="font-size:10px;font-weight:600;fill:var(--text)">Peak ${Math.round(pk)}</text>`;
            svg += `<g id="tg-h" style="display:none;pointer-events:none"><line id="tg-l" y1="${Tp - 4}" y2="${B}" stroke="currentColor" opacity=".35"/><circle id="tg-c" r="3" fill="var(--accent)"/><circle id="tg-r" r="3" fill="var(--bg)" stroke="currentColor" stroke-width="1.2"/></g><rect id="tg-ov" x="${L}" y="0" width="${R - L}" height="${B}" fill="transparent" style="touch-action:pan-y"/>`;
        }
        return svg + '</svg>';
    }
    /* Result card: drawn on a canvas in the user's current theme (accent as the card, background colour as ink). Nothing is uploaded or stored. */
    async function drawCard(d) {
        const cs = getComputedStyle(document.documentElement);
        const v = (n, f) => (cs.getPropertyValue(n) || '').trim() || f;
        const card = v('--accent', '#f0a62c'), ink = v('--bg', '#1a1205');
        const FAM = '"Space Grotesk","Noto Sans Devanagari",system-ui,sans-serif';
        try { await Promise.all([document.fonts.load('700 100px "Space Grotesk"'), document.fonts.load('700 60px "Noto Sans Devanagari"', 'टंकण')]); } catch (_) { /* fall back to system fonts */ }
        const S = 1080, c = document.createElement('canvas'); c.width = c.height = S;
        const x = c.getContext('2d');
        const rr = (X, Y, W, H, R) => { x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); };
        x.fillStyle = card; x.fillRect(0, 0, S, S);
        x.textBaseline = 'alphabetic';
        // logo tile
        x.fillStyle = ink; rr(80, 80, 96, 96, 22); x.fill();
        x.fillStyle = card; x.font = '700 54px ' + FAM; x.textAlign = 'center'; x.fillText('टं', 128, 146);
        x.textAlign = 'left'; x.fillStyle = ink; x.font = '700 58px ' + FAM; x.fillText('टंकण', 198, 130);
        x.globalAlpha = .8; x.font = '600 28px ' + FAM; x.fillText('Hindi typing test', 198, 168); x.globalAlpha = 1;
        // big number
        let fs = 420; x.font = '800 ' + fs + 'px ' + FAM;
        while (x.measureText(d.wpm).width > S - 160 && fs > 200) { fs -= 10; x.font = '800 ' + fs + 'px ' + FAM; }
        x.fillText(d.wpm, 74, 590);
        x.font = '700 70px ' + FAM; x.fillText('words per minute', 80, 700);
        x.globalAlpha = .85; x.font = '600 38px ' + FAM; x.fillText('avg word length ' + d.avg + ' keys', 80, 748); x.globalAlpha = 1;
        // pills
        x.font = '700 40px ' + FAM; let px = 80;
        for (const t of [d.acc, d.len, d.layout]) {
            const w = x.measureText(t).width + 68;
            x.fillStyle = ink; rr(px, 770, w, 80, 40); x.fill();
            x.fillStyle = card; x.fillText(t, px + 34, 824); px += w + 18;
        }
        x.fillStyle = ink; x.font = '700 36px ' + FAM; x.fillText('Can you beat it?', 80, 975);
        x.font = '700 48px ' + FAM; x.textAlign = 'right'; x.fillText('tankan.in', S - 80, 980);
        return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('card')), 'image/png'));
    }
    function showResults() {
        const el = Math.max(0.001, elapsed()), c = run.correct, e = run.errors;
        const acc = c + e ? c / (c + e) * 100 : 100, wpm = c / 5 / (el / 60);
        /* Average word length is the same measure the board stores and shows:
           every correct input unit - letters, matras, spaces and punctuation -
           over the words completed. The old line counted run.keys, which drops
           spaces and punctuation, so the results screen read about one key low
           and could not agree with the row the board prints for the same test. */
        const avg = run.words ? run.correct / run.words : 0;
        const secs = T.mode ? T.mode : Math.round(el);
        const used = [];
        for (const sg of run.used) {
            if (!sg.typed) continue;
            if (!sg.p.parts) { const id = sg.p.u || sg.p.p; if (id && !used.some(x => (x.p.u || x.p.p) === id)) used.push({ p: sg.p }); continue; }
            let off = 0;
            for (const part of sg.p.parts) {
                if (off < sg.pos && part.u && !used.some(x => x.p.u === part.u)) used.push({ p: part });
                off += unitLen(part.t) + 1;
            }
        }
        let credits = '';
        if (used.length) {
            credits = '<div class="tst-credits"><h4>Passages in this test</h4><ul>' + used.map(s => {
                const p = s.p;
                if (!/^https?:/.test(p.u || '')) return `<li>${esc(p.p)} &middot; original essay written for टंकण</li>`;
                return `<li><a href="${esc(p.u)}" target="_blank" rel="noopener">${esc(p.p)}</a>, ${esc(p.a)} (public domain) &middot; adapted<br><span>Transcription: CC BY-SA 4.0 (Hindi Wikisource)</span></li>`;
            }).join('') + '</ul><div class="tst-foot">Passages are from public-domain works as transcribed on Hindi Wikisource, whose editor contributions are CC BY-SA 4.0. "Adapted" means brackets, invisible characters and dashes were tidied.</div></div>';
        }
        const r = $('test-results');
        r.innerHTML = `<div class="tst-big"><b>${wpm.toFixed(1)}</b> wpm &middot; <b>${acc.toFixed(1)}%</b> accuracy &middot; ${secs}s</div>
<div class="tst-sub">avg word length ${avg.toFixed(1)} keys &middot; ${run.keyDepress} key depressions</div>
<div class="tst-share"><div class="tst-sharebtns"><button type="button" class="tst-sharebtn" id="test-next">Next test</button><button type="button" class="tst-sharebtn alt" id="test-retry">Retry</button></div><img id="test-card-prev" class="tst-cardprev" alt="Result card preview" width="220" height="220"><div class="tst-sharebtns"><button type="button" class="tst-sharebtn" id="test-share">Share</button><button type="button" class="tst-sharebtn alt" id="test-copyimg">Copy image</button><button type="button" class="tst-sharebtn alt" id="test-saveimg">Save</button></div><span class="tst-sharemsg" id="test-share-msg" role="status"></span></div>
<div class="tst-note">counted in typed keys, not rendered characters: each half letter is one key, spaces excluded</div>
<div class="tst-graph">${graph()}<div class="tst-leg"><span style="color:var(--accent)">&mdash; wpm</span><span>-- raw</span><span style="color:var(--error)">&times; errors</span><i>Tap Next test for another &middot; ${BOARD_LIVE ? (T.mode ? 'saved for signed-in members' : 'not on the board: only the 5 and 10 min tests count') : 'results are not saved'}</i></div></div>${credits}`;
        wireGraphHover();
        const shareText = `I typed ${wpm.toFixed(1)} WPM with ${acc.toFixed(1)}% accuracy in ${secs}s on Tankan's Hindi typing test (${isInscript() ? 'Inscript' : 'Kruti Dev'}). Try it: https://tankan.in/`;
        const layoutName = isInscript() ? 'Inscript' : 'Kruti Dev';
        const shareMsg = $('test-share-msg');
        let cardBlob = null;
        const say = m => { shareMsg.textContent = m; clearTimeout(say.t); if (m) say.t = setTimeout(() => { shareMsg.textContent = ''; }, 3000); };
        const getBlob = async () => cardBlob || (cardBlob = await drawCard({ wpm: wpm.toFixed(1), acc: acc.toFixed(1) + '% accuracy', len: secs + 's', layout: layoutName, avg: avg.toFixed(1) }));
        /* The preview uses a data URL, not a blob URL: the site's Content-Security-Policy
           img-src allows data: but not blob:, so a blob preview is blocked. */
        const blobToDataURL = b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); });
        getBlob().then(b => blobToDataURL(b)).then(u => { $('test-card-prev').src = u; }).catch(() => { $('test-card-prev').hidden = true; });
        $('test-next').addEventListener('click', e => { e.stopPropagation(); newTest(); });
        $('test-retry').addEventListener('click', e => { e.stopPropagation(); newTest(true); });
        ['test-next', 'test-retry'].forEach(id => $(id).addEventListener('keydown', e => e.stopPropagation()));
        const refocus = () => input.focus({ preventScroll: true });
        const guard = el => { el.addEventListener('keydown', e => e.stopPropagation()); };
        ['test-share', 'test-copyimg', 'test-saveimg'].forEach(id => guard($(id)));
        $('test-share').addEventListener('click', async e => {
            e.stopPropagation();
            try {
                const blob = await getBlob(), file = new File([blob], 'tankan-result.png', { type: 'image/png' });
                if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: shareText }); refocus(); return; }
                if (navigator.share) { await navigator.share({ title: 'My Tankan typing result', text: shareText }); refocus(); return; }
                say('Sharing is not available here. Use Copy image or Save.');
            } catch (err) { if (!(err && err.name === 'AbortError')) say('Could not share. Use Copy image or Save.'); }
            refocus();
        });
        $('test-copyimg').addEventListener('click', async e => {
            e.stopPropagation();
            try {
                if (!window.ClipboardItem || !navigator.clipboard || !navigator.clipboard.write) throw new Error('no clipboard');
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': getBlob() })]);
                say('Image copied. Paste it anywhere.');
            } catch (_) { say('This browser cannot copy images. Use Save instead.'); }
            refocus();
        });
        $('test-saveimg').addEventListener('click', async e => {
            e.stopPropagation();
            try {
                const a = document.createElement('a'); a.href = await blobToDataURL(await getBlob()); a.download = 'tankan-result.png';
                document.body.appendChild(a); a.click(); a.remove();
                say('Saved.');
            } catch (_) { say('Could not save the image.'); }
            refocus();
        });
        $('test-play').hidden = true; r.hidden = false;
        /* Results: the score he just earned outranks the board, so the board
           moves below the result block until the next test starts. */
        const board = $('test-board');
        if (board && r.nextElementSibling !== board) r.after(board);
        input.focus({ preventScroll: true });
    }

    /* ---------- test leaderboard ----------
       Same board as Practice, but only timed 5 and 10 minute tests count: a
       full-paragraph run's length depends on the passage, so its speed is not
       comparable. Nothing is sent unless the visitor is signed in and joined;
       the sync call lives in community.js and is a no-op for everyone else. */
    /* Dark until the community table has its kind column: this flag is flipped
       in the same push that runs the migration. While it is false the block is
       never rendered and a finished test sends nothing. */
    const BOARD_LIVE = true;
    /* While the board is dark the page keeps telling the truth: nothing is
       saved. Flipping the flag above switches both lines in one go. */
    if (BOARD_LIVE) {
        const help = $('test-help');
        if (help) help.textContent = help.textContent.replace('Results are not saved.', 'Only the 5 and 10 minute tests go on the leaderboard, and only when you are signed in.');
    }
    /* The board is always on the page, headings and all, even with no rows: a
       visitor who has never seen a score should still learn the board exists
       and where their own name would go. The empty and failed states fill the
       table with one row that spans every column. */
    const BOARD_EMPTY = 'No qualifying tests shared yet today. Only the 5 and 10 minute tests count - sign in, choose a display name and join to take part.';
    const BOARD_FAILED = 'The test board could not load. Try again in a moment.';
    function boardMessage(list, text) {
        const tr = document.createElement('tr'), td = document.createElement('td');
        td.colSpan = 6; td.className = 'tst-board-empty'; td.textContent = text;
        tr.append(td); list.replaceChildren(tr);
    }
    function boardRows(list, rows) {
        list.replaceChildren();
        rows.forEach((row, i) => {
            const tr = document.createElement('tr');
            const cell = (cls, text) => { const td = document.createElement('td'); td.className = cls; td.textContent = text; return td; };
            /* Average word length is keys per word, the same number the
               result card prints. Rows posted before the word count was
               stored have none, so they show a dash rather than a zero. */
            tr.append(cell('tb-r', String(i + 1)), cell('tb-n', String(row.displayName || '')),
                cell('tb-w', Number(row.wpm || 0).toFixed(1) + ' wpm'),
                cell('tb-a', Number(row.accuracy || 0).toFixed(1) + '%'),
                cell('tb-k', row.avgWordLength > 0 ? Number(row.avgWordLength).toFixed(1) : '\u2013'),
                cell('tb-l', row.duration >= 600 ? '10 min' : '5 min'));
            list.append(tr);
        });
    }
    /* The last board this device saw is kept so a returning visitor sees rows
       straight away: the request then refreshes them behind the reader instead
       of holding an empty table for a round trip. The saved copy is dropped
       once the India-time day changes, because the board itself resets at
       midnight India time. */
    const BOARD_CACHE = 'hikeybr_test_board_v1';
    function istDay() { return new Date(Date.now() + 19800000).toISOString().slice(0, 10); }
    function savedBoard() {
        try {
            const saved = JSON.parse(localStorage.getItem(BOARD_CACHE) || 'null');
            if (!saved || saved.day !== istDay() || !Array.isArray(saved.rows)) return null;
            return saved.rows;
        } catch (_) { return null; }
    }
    function saveBoard(rows) {
        /* A blocked or full store is not an error: the board just falls back to
           waiting for the request on the next visit. */
        try { localStorage.setItem(BOARD_CACHE, JSON.stringify({ day: istDay(), rows })); } catch (_) {}
    }
    async function loadBoard(justShared) {
        const box = $('test-board'), list = $('test-board-rows');
        if (!box || !list) return;
        if (!BOARD_LIVE) { box.hidden = true; return; }
        box.hidden = false;
        const saved = savedBoard();
        if (saved && saved.length) boardRows(list, saved); else boardMessage(list, 'Loading scores…');
        try {
            /* justShared: this device has only now shared a result, so skip the
               short-lived edge copy and read the board fresh. */
            const url = '/api/community?view=rankings&kind=test' + (justShared ? '&fresh=' + Date.now() : '');
            const r = await fetch(url, { cache: 'no-store' });
            if (!r.ok) throw new Error('unavailable');
            const data = await r.json();
            const rows = Array.isArray(data.rows) ? data.rows : [];
            saveBoard(rows);
            if (!rows.length) { boardMessage(list, BOARD_EMPTY); return; }
            boardRows(list, rows);
        } catch {
            /* A failed refresh leaves the last known rows in place; only a
               device with nothing saved says the board could not load. */
            if (!saved || !saved.length) boardMessage(list, BOARD_FAILED);
        }
    }
    async function shareTest() {
        if (!BOARD_LIVE) return;
        /* Full paragraph stays off the board: its length depends on the passage,
           so its speed is not comparable with a timed run. */
        if (!(T.mode === 300 || T.mode === 600)) return;
        const share = window.tankanShareTest;
        if (typeof share !== 'function') return;
        const secs = Math.max(0.001, elapsed()), chars = run.correct, errors = run.errors;
        const acc = chars + errors ? chars / (chars + errors) * 100 : 100;
        /* Every completed timed test counts, sloppy or clean: the Test board is
           the tab's own record, not a prize for a high score. Only a run with
           nothing correct in it is not a lesson the API will take at all. */
        if (!chars) return;
        const cpm = chars / Math.max(0.001, secs / 60), wpm = cpm / 5;
        const score = Math.round(cpm * run.distinct.size / (errors + 1) * (chars / 50));
        const ts = Date.now();
        try {
            const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode([ts, chars, errors, Math.round(secs * 100), score].join(':')));
            const id = Array.from(new Uint8Array(digest), v => v.toString(16).padStart(2, '0')).join('');
            /* The board under the result only moves once the API has taken the
               row: a rejected or failed submit leaves it exactly as it was. */
            const result = await share({ id, wpm, acc, chars, errors, seconds: secs, distinctKeys: run.distinct.size, words: run.words, ts, score, kind: 'test', duration: T.mode });
            if (result && result.shared) await loadBoard(true);
        } catch { /* signed out, or the community API is off: the test itself is unaffected */ }
    }

    /* ---------- settings ---------- */
    function sync() {
        /* Fetch the long paragraph library the first time the Test tab is opened. */
    if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { ensureExtraPassages(); io.disconnect(); } });
        io.observe(panel);
    } else ensureExtraPassages();

    panel.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', +b.dataset.mode === T.mode));
        panel.querySelectorAll('[data-band]').forEach(b => b.classList.toggle('on', +b.dataset.band === T.band));
        const ins = isInscript();
        kbBtn.hidden = ins; kbDot.hidden = ins;
        kbBtn.textContent = 'Keyboard: ' + (T.kb && !ins ? 'shown' : 'hidden');
        kbBtn.setAttribute('aria-pressed', String(T.kb && !ins));
        $('test-band-hint').textContent = BAND_HINTS[T.band];
    }
    function placeKeyboard() {
        const frame = $('keyboard-frame');
        if (!frame) return;
        const show = T.kb && !isInscript() && panel.classList.contains('active');
        if (show && frame.parentNode !== kbSlot) {
            kbHome = { parent: frame.parentNode, next: frame.nextSibling };
            kbSlot.appendChild(frame);
        } else if (!show && kbHome && frame.parentNode === kbSlot) {
            kbHome.parent.insertBefore(frame, kbHome.next && kbHome.next.parentNode === kbHome.parent ? kbHome.next : null);
            kbHome = null;
        }
        if (show) keyHint();
    }
    panel.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { T.mode = +b.dataset.mode; sync(); newTest(); }));
    panel.querySelectorAll('[data-band]').forEach(b => b.addEventListener('click', () => { T.band = +b.dataset.band; pool = { key: '', list: [] }; sync(); newTest(); }));
    kbBtn.addEventListener('click', () => { T.kb = !T.kb; sync(); placeKeyboard(); input.focus({ preventScroll: true }); });

    document.querySelectorAll('.nav-tab[data-target]').forEach(tab => tab.addEventListener('click', () => {
        if (tab.dataset.target === 'test') {
            sync(); newTest(); placeKeyboard(); loadBoard();
            setTimeout(() => input.focus({ preventScroll: true }), 60);
        } else {
            clearInterval(tick); tick = null; run = null;
            placeKeyboard();
        }
    }));
    sync();
    if (panel.classList.contains('active')) loadBoard();
})();
