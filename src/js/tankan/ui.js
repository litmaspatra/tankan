'use strict';

        // 11. EVENT LISTENERS & LIFECYCLE
        // ─────────────────────────────────────────────────────────────
        el.canvas.addEventListener('mousedown', (e) => {
            e.preventDefault();
            el.hiddenInput.focus({preventScroll:true});
        });

        document.addEventListener('keydown', (e) => {
            if(e.target.closest&&e.target.closest('#key-popup, [role="button"]'))return;
            const tag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
            /* Tab/Shift+Tab and links keep their own focus: stealing it here trapped keyboard users on the footer Guides link. */
            if (e.key === 'Tab') return;
            if (tag !== 'select' && tag !== 'button' && tag !== 'a' && tag !== 'input' && tag !== 'textarea' && !e.ctrlKey && !e.metaKey) {
                el.hiddenInput.focus({preventScroll:true});
            }
        });

        el.hiddenInput.addEventListener('input', () => {
            // Windows can deliver the OS-composed Alt-code symbol as a bare
            // insertion with no keydown and no Alt keyup: commit the buffer.
            if (altCodeActive) commitPracticeAltCode();
            el.hiddenInput.value = '';
        });
        el.hiddenInput.addEventListener('focus', () => el.canvas.classList.add('active-focus'));
        el.hiddenInput.addEventListener('blur', () => el.canvas.classList.remove('active-focus'));

        // Match keybr's modifier-aware per-key calibration. This changes no
        // lesson elapsed time or score. Alt-code entry keeps its whole-action
        // timing rather than turning its numpad digits into fast samples.
        el.hiddenInput.addEventListener('keydown', e => {
            if(e.key==='Shift'&&!e.repeat)pendingShiftTiming.add(e.code||e.key);
        });
        el.hiddenInput.addEventListener('keyup', e => {
            if(e.key==='Shift')pendingShiftTiming.delete(e.code||e.key);
        });
        el.hiddenInput.addEventListener('blur',()=>pendingShiftTiming.clear());

        // Keystroke Dispatcher on hiddenInput
        el.hiddenInput.addEventListener('keydown', (e) => {
            // A fresh Alt press while a code is still pending means the previous
            // Alt release was swallowed by the OS: flush the old entry first.
            if (e.key === 'Alt' && altCodeActive) commitPracticeAltCode();

            // Alt + Numpad entry
            if (e.altKey && NUMPAD_DIGIT_MAP[e.code]) {
                e.preventDefault();
                if(!altCodeActive)altEntryStartedAt=Date.now();
                altCodeActive = true;
                altCodeBuffer += NUMPAD_DIGIT_MAP[e.code];
                return;
            }

            // A non-modifier key arriving while an Alt code is pending means
            // Windows swallowed the Alt keyup: commit the buffered code first.
            if (altCodeActive && !MODIFIER_KEYS.includes(e.key)) commitPracticeAltCode();

            // Swallow the OS-composed Alt-code symbol itself (always non-ASCII
            // for KrutiDev codes); the buffered code above already handled it.
            if (e.key.length === 1 && e.key.charCodeAt(0) > 127 && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                return;
            }

            // Numpad never types: number-row practice must come from the top
            // row, so plain numpad keys are ignored. The only numpad path is
            // Alt-code entry (handled above).
            if (e.code && e.code.startsWith('Numpad')) {
                e.preventDefault();
                return;
            }

            // Ignored system keys
            if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab', 'Escape',
                 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12'].includes(e.key)) {
                return;
            }

            // BUG 2: Non-character keys (Enter, Arrow keys, Delete, Home, End, PageUp, PageDown, Insert, etc.)
            if (e.key.length > 1 && e.key !== 'Backspace') return;

            if (e.ctrlKey || e.metaKey) return;

            e.preventDefault();

            // Backspace handling
            if (e.key === 'Backspace') {
                if(lessonCompleted)return;
                if (cursorIndex > 0) {
                    cursorIndex--;
                    const removed=measurementEvents.pop();
                    const active=KEY_PROGRESSION[unlockedIndex];
                    if(removed?.key===active.k&&removed.ms>0&&!active.conjunct&&!active.alt)keyStats[active.k].targetSamples=Math.max(0,(keyStats[active.k].targetSamples||0)-1);
                    sessionCorrect=Math.max(0,sessionCorrect-1);
                    if (rawKeys.length > 0) rawKeys.pop();
                    sound.click();
                    updateDisplay();
                    updateMasteryCard();
                }
                return;
            }

            // Layout normalization by physical code. Some input sources (phone
            // soft keyboards, IME composition, automation) deliver the shifted
            // symbol in e.key with shiftKey=false - trust e.key when it already
            // IS the shifted symbol, or those sources can never type ~ { } + etc.
            let pressed = e.key;
            if (e.code === 'Space') pressed = ' ';
            else if (e.code === 'Semicolon') pressed = (e.shiftKey||e.key===':') ? ':' : ';';
            else if (e.code === 'Quote') pressed = (e.shiftKey||e.key==='"') ? '"' : "'";
            else if (e.code === 'Comma') pressed = (e.shiftKey||e.key==='<') ? '<' : ',';
            else if (e.code === 'Period') pressed = (e.shiftKey||e.key==='>') ? '>' : '.';
            else if (e.code === 'Slash') pressed = (e.shiftKey||e.key==='?') ? '?' : '/';
            else if (e.code === 'BracketLeft') pressed = (e.shiftKey||e.key==='{') ? '{' : '[';
            else if (e.code === 'BracketRight') pressed = (e.shiftKey||e.key==='}') ? '}' : ']';
            else if (e.code === 'Backquote') pressed = (e.shiftKey||e.key==='~') ? '~' : '`';
            else if (e.code === 'Equal') pressed = (e.shiftKey||e.key==='+') ? '+' : '=';
            else if (e.code === 'Minus') pressed = (e.shiftKey||e.key==='_') ? '_' : '-';

            const expectedByte=targetKrutiText[cursorIndex];
            const alias=ALT_CODES_CATALOG.find(x=>unicodeToKrutiDev(x.glyph,{noAlt:false})===expectedByte&&x.gail.length>1);
            if(alias&&(practiceAlias||pressed===alias.gail[0])){
                e.preventDefault();practiceAlias+=pressed;
                if(practiceAlias===alias.gail){practiceAlias='';handleKeystroke(expectedByte);}
                else if(!alias.gail.startsWith(practiceAlias)){practiceAlias='';handleKeystroke(pressed);}
                return;
            }
            handleKeystroke(pressed);
            el.hiddenInput.value = '';
        });

        // Commit a buffered Alt code as one input unit. Windows composes
        // Alt+numpad codes at the OS level: it can swallow the Alt keyup and
        // push the composed (non-ASCII) symbol into the field instead, so the
        // keyup below is only one of several commit signals (see the keydown
        // and input handlers on hiddenInput).
        function commitPracticeAltCode() {
            if (!altCodeActive) return;
            const code = altCodeBuffer;
            // Alt+numpad is one committed text action, not 4/5 fast synthetic keys.
            // Its duration includes the whole entry and preceding recognition time.
            altCodeBuffer = '';
            altCodeActive = false;
            altEntryStartedAt=null;

            const char = KRUTIDEV_ALT_CODES[code];
            if (char) {
                // कर्त्तव्य's dedicated त्त् target uses one Alt+0217 byte.
                // Keep existing Alt aliases unchanged for all other targets.
                const krutiSeq = code === '0217' && targetKrutiText[cursorIndex] === 'Ù'
                    ? 'Ù' : unicodeToKrutiDev(char,{noAlt:false});
                // One Alt-code glyph is ONE input unit (see Settings > How
                // measurements work). Run each expected byte through the
                // normal path so the cursor, error blocking, display and
                // sounds stay correct, then merge the synthetic per-byte
                // measurements and counters into a single unit. The first
                // byte's interval reaches back to the previous committed
                // key, so it already spans the whole Alt entry.
                const startCursor = cursorIndex;
                const typedBefore = totalTypedCount, correctBefore = sessionCorrect;
                for (const k of krutiSeq) {
                    if (cursorIndex >= targetKrutiText.length) break;
                    const matched = k === targetKrutiText.charAt(cursorIndex);
                    handleKeystroke(k);
                    if (!matched) break; // one wrong Alt glyph = one error; cursor stays blocked
                }
                const addedTyped = totalTypedCount - typedBefore, addedCorrect = sessionCorrect - correctBefore;
                if (addedTyped > 1) totalTypedCount -= addedTyped - 1;
                if (addedCorrect > 1) sessionCorrect -= addedCorrect - 1;
                const committed = cursorIndex - startCursor;
                if (committed > 1 && committed === krutiSeq.length) {
                    const added = measurementEvents.splice(measurementEvents.length - committed, committed);
                    const wholeMs = added.reduce((sum, ev) => sum + ev.ms, 0);
                    measurementEvents.push({ key: krutiSeq, ms: wholeMs, typo: added[0].typo });
                    if (wholeMs > 0) {
                        const lastBuf = targetKeyBuffer[targetKeyBuffer.length - 1];
                        if (lastBuf && lastBuf.isCorrect && !lastBuf.wpm && Date.now() - lastBuf.timestamp < 100) lastBuf.wpm = 12000 / wholeMs;
                    }
                }
                el.hiddenInput.value = '';
            }
        }

        // Keyup for Alt-code release (unreliable on Windows; see above).
        window.addEventListener('keyup', (e) => {
            if (e.key === 'Alt' || e.code === 'AltLeft' || e.code === 'AltRight') commitPracticeAltCode();
        });

        window.addEventListener('blur',pauseLesson);
        document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseLesson();});
        const exportBtn=document.getElementById('export-progress-btn');
        if(exportBtn)exportBtn.onclick=()=>{
            let data={};
            try{data=JSON.parse(localStorage.getItem('hikeybr_store_v3')||'{}');}catch(_){}
            const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
            const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='tankan-progress.json';a.click();
            setTimeout(()=>URL.revokeObjectURL(a.href),5000);
        };
        const importFile=document.getElementById('import-progress-file');
        if(importFile)importFile.addEventListener('change',e=>{
            const f=e.target.files&&e.target.files[0];if(!f)return;
            const r=new FileReader();
            r.onload=()=>{try{
                const data=JSON.parse(r.result);
                if(!data||typeof data!=='object'||Array.isArray(data))throw 0;
                localStorage.setItem('hikeybr_store_v3',JSON.stringify(data));
                window.dispatchEvent(new Event('tankan-progress-changed'));
                location.reload();
            }catch(_){alert('That file is not a valid Tankan progress export.');}};
            r.readAsText(f);
        });
        // Navigation Tabs switching
        document.querySelectorAll('.nav-tab[data-target]').forEach(tab => {
            tab.addEventListener('click', () => {
                const target = tab.dataset.target;
                if(target!=='practice')pauseLesson();

                document.querySelectorAll('.nav-tab[data-target]').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                /* Keep the address bar in step with the view, so reload and Back land where the user is. */
                const wantHash = target === 'practice' ? '' : '#' + target;
                if (['practice', 'test', 'profile', 'settings', 'leaderboard'].includes(target) && location.hash !== wantHash && (location.hash || wantHash)) {
                    history.pushState(null, '', location.pathname + location.search + wantHash);
                }

                document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
                const targetPanel = document.getElementById(`panel-${target}`);
                if (targetPanel) targetPanel.classList.add('active');

                if (target === 'profile') {
                    if (window.TankanProfileRefresh) TankanProfileRefresh();
                    else { updateProfileTable(); renderProfileCharts(); }
                }
                if (target === 'practice') {
                    setTimeout(() => el.hiddenInput.focus({preventScroll:true}), 60);
                }
            });
        });

        // Logo click -> Jump to Practice
        document.getElementById('logo-btn').addEventListener('click', () => {
            const practiceTab = document.querySelector('.nav-tab[data-target="practice"]');
            // Already on the practice (home) view: the logo reloads the page.
            if (practiceTab.classList.contains('active')) { location.reload(); return; }
            practiceTab.click();
        });

        // Deep links from the static guide pages (index.html#profile,
        // #settings, #leaderboard): open the matching panel directly.
        const openHashPanel = () => {
            const hashPanel = (location.hash || '').slice(1);
            if (['test', 'profile', 'settings', 'leaderboard'].includes(hashPanel)) {
                const hashTab = document.querySelector(`.nav-tab[data-target="${hashPanel}"]`);
                if (hashTab) hashTab.click();
            } else if (!hashPanel) {
                const pt = document.querySelector('.nav-tab[data-target="practice"]');
                if (pt && !pt.classList.contains('active')) pt.click();
            }
        };
        openHashPanel();
        window.addEventListener('hashchange', openHashPanel);

        // Speed Goal Selector
        el.speedGoalSelect.addEventListener('change', (e) => {
            targetSpeedGoal = parseInt(e.target.value, 10);
            if (el.settingsSpeedGoal) el.settingsSpeedGoal.value = targetSpeedGoal;
            targetKeyBuffer = [];
            updateMasteryCard();
            saveStorage();
        });

        // Quick Controls
        el.jumpSelect.addEventListener('change', (e) => {
            reviewMode=e.target.value!=='auto';
            const selected=reviewMode?parseInt(e.target.value,10):highestUnlocked;
            if(!Number.isInteger(selected)||selected<0||selected>highestUnlocked)return;
            unlockedIndex=selected;
            targetKeyBuffer = [];
            saveStorage();
            regenerateLesson();
        });

        if (el.reviewResumeBtn) el.reviewResumeBtn.addEventListener('click', () => {
            reviewMode = false;
            unlockedIndex = highestUnlocked;
            targetKeyBuffer = [];
            populateJumpSelect();
            saveStorage();
            regenerateLesson();
        });

        el.wordsSelect.addEventListener('change', ()=>{saveStorage();regenerateLesson();});
        // ---- Lessons panel (keybr-style) ----
        const $id=id=>document.getElementById(id);
        /* Lesson tabs: Left/Right/Home/End move between tabs, like a standard tab list. */
        (function(){const list=document.querySelector('.ls-tabs');if(!list)return;
            list.addEventListener('keydown',e=>{
                if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
                const tabs=[...list.querySelectorAll('.ls-tab')].filter(t=>t.offsetParent!==null);
                const i=tabs.indexOf(document.activeElement);if(i<0)return;
                e.preventDefault();
                const n=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
                tabs[n].click();[120,300].forEach(d=>setTimeout(()=>tabs[n].focus({preventScroll:true}),d));
            });})();
        const refocus=()=>setTimeout(()=>el.hiddenInput.focus({preventScroll:true}),60);
        const applyOpts=(regen)=>{saveStorage();syncSettingsUI();if(regen)regenerateLesson();};
        document.querySelectorAll('.ls-tab').forEach(t=>t.addEventListener('click',()=>{
            const tab=t.dataset.lstab;
            const books=window.HIKEYBR_BOOKS||[];
            const previousSource=textSource;
            if(tab==='words')textSource='words';
            else if(tab==='books'){const lb=findBook(opts.lastBook);textSource=(lb&&lb.kind!=='essay')?opts.lastBook:((books.find(b=>b.kind!=='essay')||{}).id)||'words';}
            else if(tab==='essays'){const le=findBook(opts.lastEssay);textSource=(le&&le.kind==='essay')?opts.lastEssay:((books.find(b=>b.kind==='essay')||{}).id)||'words';}
            else if(tab==='official')textSource='official';
            else textSource=opts.customText.trim()?'custom':'words';
            // Opening the selected mode is navigation, not a new lesson.
            const nextForceTab=(tab==='custom'&&!opts.customText.trim())?'custom':null;
            if((tab==='books'||tab==='essays')&&textSource===previousSource){
                forceTab=nextForceTab;syncSettingsUI();
                if(forceTab)$id('custom-text').focus({preventScroll:true});else refocus();
                return;
            }
            // Generation reserves the next paragraph. Keep the unfinished
            // paragraph available when leaving a book/essay via the mode tabs.
            const previousBook=findBook(previousSource);
            if(previousBook&&bookIsReady(previousBook)&&!lessonCompleted)bookPos[previousBook.id]=lastLessonParaStart;
            if(tab!=='official'){officialFallbackNote='';officialFallbackAt=-1;}
            forceTab=(tab==='custom'&&!opts.customText.trim())?'custom':null;
            saveStorage();syncSettingsUI();regenerateLesson();
            if(forceTab)$id('custom-text').focus({preventScroll:true});else refocus();
        }));
        $id('book-select').addEventListener('change',e=>{opts.lastBook=e.target.value;textSource=e.target.value;applyOpts(true);refocus();});
        $id('opt-slow-words').addEventListener('change',e=>{opts.slowWords=e.target.checked;applyOpts(true);refocus();});
        $id('essay-select').addEventListener('change',e=>{opts.lastEssay=e.target.value;textSource=e.target.value;applyOpts(true);refocus();});
        $id('para-range').addEventListener('change',e=>{const b=findBook(textSource);if(!b)return;bookPos[b.id]=parseInt(e.target.value,10)-1;applyOpts(true);refocus();});
        $id('para-range').addEventListener('input',e=>{$id('para-val').textContent='#'+e.target.value;});
        const stepPara=d=>{const b=findBook(textSource);if(!b||!bookIsReady(b))return;const n=bookParagraphs(b).length;if(!n)return;bookPos[b.id]=(((lastLessonParaStart+d)%n)+n)%n;applyOpts(true);refocus();};
        $id('para-prev').onclick=()=>stepPara(-1);$id('para-next').onclick=()=>stepPara(1);
        $id('opt-strict').onchange=e=>{opts.strict=e.target.checked;targetKeyBuffer=[];applyOpts(true);updateMasteryCard();};
        $id('opt-repeat').oninput=e=>{opts.repeat=parseInt(e.target.value,10);$id('opt-repeat-val').textContent=opts.repeat;};
        $id('opt-repeat').onchange=()=>{applyOpts(true);refocus();};
        $id('opt-punct').oninput=e=>{opts.punct=parseInt(e.target.value,10);$id('opt-punct-val').textContent=opts.punct+'%';};
        $id('opt-punct').onchange=()=>{applyOpts(true);refocus();};
        ['opt-removepunct','opt-removepunct2'].forEach(id=>$id(id).onchange=e=>{opts.removePunct=e.target.checked;applyOpts(true);});
        $id('opt-no-alt').onchange=e=>{
            opts.noAltCodes=e.target.checked;
            encodedWordBank=null;eligibleWordCache.clear();
            Object.keys(bookWordCache).forEach(k=>delete bookWordCache[k]);
            saveStorage();syncSettingsUI();regenerateLesson({keepText:true});refocus();
        };
        $id('opt-stop').onchange=e=>{opts.stopOnError=e.target.checked;applyOpts(false);};
        $id('opt-skip').onchange=e=>{opts.spaceSkips=e.target.checked;applyOpts(false);};
        $id('opt-cursor').onchange=e=>{opts.cursorHighlight=e.target.checked;applyOpts(false);};

        // Focus mode: the paragraph box glides from its current spot to fill
        // the screen (below the exit button), the rest of the UI fades out.
        // Esc or the corner button exits; everything animates back.
        // A placeholder keeps the canvas's slot in the layout the whole time,
        // so nothing below it (keyboard, stats) shifts when the canvas goes
        // fixed on entry or snaps back into the flow on exit - that snap was
        // the visible choppiness on exit.
        let focusMode=false,focusRect=null,focusPlaceholder=null,focusTarget='practice';
        const FOCUS_SIDE=12;
        // Practice focus sits the paragraph in the middle of the screen instead
        // of hugging the top (Kartik 2026-12-19): the same clear band above and
        // below, about 190px each on a desktop, so the block reads as centred.
        // A short window shrinks the band rather than pushing text off screen.
        const focusTargetRect=(which)=>{
            const w=window.innerWidth,width=Math.min(Math.max(280,w-2*FOCUS_SIDE),920); // comfortable reading width on desktop
            const pad=Math.min(190,Math.max(60,Math.round((window.innerHeight-320)/2)));
            return {top:pad,left:Math.round((w-width)/2),width,height:Math.max(160,window.innerHeight-2*pad)};
        };
        const applyCanvasRect=(cv,r)=>{cv.style.top=r.top+'px';cv.style.left=r.left+'px';cv.style.width=r.width+'px';cv.style.height=r.height+'px';};
        // Shared by Practice and Test: the target picks which canvas fills the
        // screen. Practice glides its pinned canvas; Test uses its own button
        // and its own chrome to hide, so the two never fight over the same
        // element (Kartik 2026-12-19).
        // The Test tab does not pin its canvas: the board has to stay below the
        // text and the results screen has to scroll, and a fixed canvas floats
        // over both (Kartik 2026-12-23 - the board was drawn across the text,
        // and a finished test could not be scrolled). Test focus only toggles
        // the classes and real fullscreen; the .focus-test rules in the
        // stylesheet grow the canvas to fill the screen in the page flow.
        const setFocusMode=(on,target)=>{
            const which=target||(on?'practice':focusTarget);
            const isTest=which==='test';
            const flowOnly=isTest;
            const cv=$id(isTest?'test-canvas':'typing-canvas'),b=$id(isTest?'test-focus-toggle':'focus-toggle');
            if(!cv)return;
            if(on){
                focusTarget=which;
                focusMode=true;
                if(!flowOnly){
                    const r=cv.getBoundingClientRect(),cs=getComputedStyle(cv);
                    focusRect={top:r.top,left:r.left,width:r.width,height:r.height};
                    focusPlaceholder=document.createElement('div');
                    focusPlaceholder.style.cssText=`height:${r.height}px;margin:${cs.margin};flex:0 0 auto;visibility:hidden;pointer-events:none`;
                    cv.parentNode.insertBefore(focusPlaceholder,cv);
                    cv.style.position='fixed';cv.style.margin='0';cv.style.zIndex='100';
                    applyCanvasRect(cv,focusRect);
                }
                cv.classList.add('focus-canvas');
                document.documentElement.classList.add('focus-mode');
                document.documentElement.classList.toggle('focus-test',isTest);
                if(b){b.textContent='\u2715';b.title='Exit focus mode (Esc)';}
                if(!flowOnly)requestAnimationFrame(()=>requestAnimationFrame(()=>{if(focusMode)applyCanvasRect(cv,focusTargetRect(focusTarget));}));
                // Real fullscreen, not only an in-page overlay (Kartik
                // 2026-11-20). The click on the toggle is the user gesture;
                // a denial (or file://) just leaves the overlay mode.
                if(!document.fullscreenElement&&document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});
            }else{
                focusMode=false;
                if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(()=>{});
                document.documentElement.classList.remove('focus-mode');
                document.documentElement.classList.remove('focus-test');
                if(b){b.textContent='\u26F6';b.title=isTest?'Focus mode: show only the test text':'Focus mode: show only the typing text';}
                if(flowOnly){
                    // Nothing was pinned or animated, so drop the class at once.
                    cv.classList.remove('focus-canvas');
                    cv.style.position='';cv.style.top='';cv.style.left='';cv.style.width='';cv.style.height='';cv.style.margin='';cv.style.zIndex='';
                }else{
                    // Glide back to the placeholder's live rect (it tracks the
                    // layout even after a resize), then land in the flow.
                    const target=focusPlaceholder?(()=>{const r=focusPlaceholder.getBoundingClientRect();return {top:r.top,left:r.left,width:r.width,height:r.height};})():focusRect;
                    if(target)applyCanvasRect(cv,target); // glides back; .focus-canvas still on
                    // Land just after the .38s glide ends. A timer (not
                    // transitionend) so reduced-motion and re-entry behave:
                    // if focus mode was re-entered meanwhile, do nothing.
                    setTimeout(()=>{
                        if(focusMode)return;
                        if(focusPlaceholder){focusPlaceholder.remove();focusPlaceholder=null;}
                        cv.classList.remove('focus-canvas');
                        cv.style.position='';cv.style.top='';cv.style.left='';cv.style.width='';cv.style.height='';cv.style.margin='';cv.style.zIndex='';
                    },420);
                }
            }
            const back=isTest?$id('test-input'):el.hiddenInput;
            if(back)back.focus({preventScroll:true});
        };
        $id('focus-toggle').addEventListener('click',()=>setFocusMode(!focusMode,'practice'));
        const testFocusBtn=$id('test-focus-toggle');
        if(testFocusBtn)testFocusBtn.addEventListener('click',()=>setFocusMode(!focusMode,'test'));
        document.addEventListener('keydown',e=>{if(e.key==='Escape'&&focusMode){e.preventDefault();setFocusMode(false);}});
        // Esc inside native fullscreen is consumed by the browser: it exits
        // fullscreen without a keydown. Sync the overlay state back off.
        document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&focusMode)setFocusMode(false);});
        // Only the pinned Practice canvas needs its rect re-applied on resize;
        // the Test layout follows the window by itself.
        window.addEventListener('resize',()=>{if(focusMode&&focusTarget!=='test')applyCanvasRect($id('typing-canvas'),focusTargetRect(focusTarget));});
        document.querySelectorAll('input[name=snd]').forEach(r=>r.onchange=()=>{if(r.value==='none'){soundEnabled=false;}else{opts.soundMode=r.value;soundEnabled=true;}updateSoundUI();applyOpts(false);saveStorage();sound.click();});
        $id('opt-volume').oninput=e=>{opts.volume=parseInt(e.target.value,10);$id('opt-volume-val').textContent=opts.volume+'%';};
        $id('opt-volume').onchange=()=>{saveStorage();sound.click();};
        $id('opt-theme').onchange=e=>{opts.soundTheme=e.target.value;applyOpts(false);sound.click();};
        $id('opt-font').onchange=async e=>{
            const requested=e.target.value;
            await ensureFontLoaded(requested);
            document.documentElement.dataset.fontReady='1';
            displayFont=requested;if(document.getElementById('display-font-select'))document.getElementById('display-font-select').value=displayFont;saveStorage();applyDisplayPreferences();updateDisplay();
        };
        $id('opt-text-size').oninput=e=>{opts.textSize=parseInt(e.target.value,10)||32;$id('opt-text-size-val').textContent=opts.textSize+'px';applyPracticeTextPrefs();saveStorage();};
        /* Wheel zoom like keybr: the wheel over the typing text (and over the on-screen
           keyboard) scales it by ~5% per notch; Alt+click resets. Ctrl+wheel (browser zoom)
           and the wheel anywhere else are left alone, so ordinary page scroll still works. */
        (function(){
            let saveT=null;
            const later=()=>{clearTimeout(saveT);saveT=setTimeout(saveStorage,250);};
            const step=e=>-Math.sign(e.deltaY)*0.05*Math.min(1,Math.max(0.2,Math.abs(e.deltaY)/100));
            const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
            const syncSize=()=>{const s=$id('opt-text-size'),l=$id('opt-text-size-val');if(s)s.value=Math.round(opts.textSize);if(l)l.textContent=Math.round(opts.textSize)+'px';};
            const canvas=$id('typing-canvas'),kb=$id('keyboard-frame');
            if(canvas){
                canvas.addEventListener('wheel',e=>{
                    if(e.ctrlKey||!e.deltaY)return;
                    e.preventDefault();
                    opts.textSize=Math.round(clamp((opts.textSize||32)*(1+step(e)),18,64)*10)/10;
                    applyPracticeTextPrefs();syncSize();later();
                },{passive:false});
                canvas.addEventListener('click',e=>{if(e.altKey){opts.textSize=32;applyPracticeTextPrefs();syncSize();saveStorage();}});
            }
            if(kb){
                kb.addEventListener('wheel',e=>{
                    if(e.ctrlKey||!e.deltaY)return;
                    e.preventDefault();
                    // Cap at the natural size: wider than the practice column is
                    // unusable (Kartik 2026-11-11). Shrink stays proportional.
                    opts.kbScale=Math.round(clamp((opts.kbScale||1)*(1+step(e)),0.5,1)*100)/100;
                    applyPracticeTextPrefs();later();
                },{passive:false});
                kb.addEventListener('click',e=>{if(e.altKey){opts.kbScale=1;applyPracticeTextPrefs();saveStorage();}});
            }
        })();
        $id('custom-text').onchange=e=>{opts.customText=e.target.value;Object.keys(bookWordCache).forEach(k=>{if(k.startsWith('custom'))delete bookWordCache[k];});
            textSource=opts.customText.trim()?'custom':'words';forceTab=opts.customText.trim()?null:'custom';applyOpts(true);};
        el.speedGoalSelect.addEventListener('input',e=>{const v=parseInt(e.target.value,10);const l=$id('speed-goal-val');if(l)l.textContent=v.toFixed(1)+' wpm';});

        const dgl=document.getElementById('daily-goal-select-lesson');
        if(dgl){dgl.addEventListener('change',e=>{dailyGoalMinutes=Number(e.target.value);const d=document.getElementById('daily-goal-select');if(d)d.value=dailyGoalMinutes;saveStorage();updateInsights();});}

        // Sound Toggle
        el.soundBtn.addEventListener('click', () => {
            soundEnabled = !soundEnabled;
            updateSoundUI();
            saveStorage();
            if (soundEnabled) sound.click();
        });

        if (el.themeSelect) {
            el.themeSelect.addEventListener('change', (e) => {
                currentTheme = e.target.value;
                document.documentElement.setAttribute('data-theme', currentTheme);
                saveStorage();
            });
        }

        if (el.fingerHintSelect) {
            el.fingerHintSelect.addEventListener('change', (e) => {
                showFingerHint = e.target.value === 'show';
                el.leadFinger.style.display = showFingerHint ? 'block' : 'none';
                saveStorage();
            });
        }

        // Fullscreen toggle (Fullscreen API - the programmatic equivalent of F11).
        const fsBtn=document.getElementById('fullscreen-btn');
        if(fsBtn){
            const fsNote=document.getElementById('fullscreen-status');
            const reqFs=document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen;
            const exitFs=document.exitFullscreen||document.webkitExitFullscreen;
            const fsEl=()=>document.fullscreenElement||document.webkitFullscreenElement;
            const fsLabel=()=>{fsBtn.textContent=fsEl()?'Exit Fullscreen':'Enter Fullscreen';};
            if(!reqFs){
                fsBtn.disabled=true;
                if(fsNote)fsNote.textContent='Fullscreen is not supported in this browser. On iPhone, use Safari\'s "Add to Home Screen" for a fullscreen app.';
            }else{
                fsBtn.addEventListener('click',()=>{
                    const p=fsEl()?exitFs.call(document):reqFs.call(document.documentElement);
                    if(p&&p.catch)p.catch(()=>{});
                });
                document.addEventListener('fullscreenchange',fsLabel);
                document.addEventListener('webkitfullscreenchange',fsLabel);
                fsLabel();
            }
        }

        // Practice-page Alt-sequence alias state (shared with the hint catalog).
        let practiceAlias='';

        document.getElementById('key-font-select').addEventListener('change',e=>{keyFont=e.target.value;applyDisplayPreferences();saveStorage();});
        const smoothSlider=document.getElementById('smoothness');
        if(smoothSlider)smoothSlider.addEventListener('input',()=>renderSpeedChart());

        // Reset Modal Handlers
        function openResetModal() {
            const layoutId=(window.TankanProfileLayoutId&&TankanProfileLayoutId())||'kruti';
            const txt=document.getElementById('reset-modal-text');
            if(txt)txt.textContent=layoutId==='inscript'
                ?'This will erase your Inscript progress, keystroke stats and typing speed records, and start the Inscript lessons fresh. Your Kruti Dev progress, theme, sound and practice preferences stay unchanged.'
                :'This will erase your unlocked Kruti Dev progress, keystroke stats and typing speed records. Start fresh with the first four keys (क, ा, ि, र). Your Inscript progress, theme, sound and practice preferences stay unchanged.';
            el.confirmModal.classList.add('open');
        }
        function closeResetModal() {
            el.confirmModal.classList.remove('open');
        }

        if (el.resetSettingsBtn) el.resetSettingsBtn.addEventListener('click', openResetModal);
        el.modalCancelBtn.addEventListener('click', closeResetModal);
        el.confirmModal.addEventListener('click', (e) => {
            if (e.target === el.confirmModal) closeResetModal();
        });

        el.modalConfirmBtn.addEventListener('click', () => {
            const layoutId=(window.TankanProfileLayoutId&&TankanProfileLayoutId())||'kruti';
            if(layoutId==='inscript'&&window.TankanInscript&&typeof TankanInscript.reset==='function'){
                // Reset the Inscript store only; Kruti Dev progress stays.
                TankanInscript.reset();
                if(window.TankanProfileRefresh)TankanProfileRefresh();
                closeResetModal();
                setTimeout(() => el.hiddenInput.focus({preventScroll:true}), 60);
                return;
            }
            // Clear only learning data; immediately save the retained preferences.
            reviewMode=false;
            unlockedIndex = INITIAL_UNLOCKED_COUNT - 1;
            highestUnlocked=unlockedIndex;
            totalTypedCount = 0;
            totalErrorsCount = 0;
            targetKeyBuffer = [];
            keyStats = {};
            wordStats = {};
            recentLessonWords=[];
            lessonHistory = []; keyLearning = {}; dailyPractice = {day:'',seconds:0}; accuracyStreak=0;
            altCodeBuffer = '';
            altCodeActive = false;
            initKeyStats();
            populateJumpSelect();
            regenerateLesson();
            updateProfileTable();
            saveStorage();
            closeResetModal();
            setTimeout(() => el.hiddenInput.focus({preventScroll:true}), 60);
        });

        // ─────────────────────────────────────────────────────────────

        // Short score explanation. This never changes the scoring formula.
        const scoreHelpDialog=document.getElementById('score-help-dialog');
        const scoreHelpBtn=document.getElementById('score-help-btn');
        if(scoreHelpDialog&&scoreHelpBtn){
            scoreHelpBtn.addEventListener('click',()=>scoreHelpDialog.showModal());
            document.getElementById('score-help-close').addEventListener('click',()=>scoreHelpDialog.close());
            scoreHelpDialog.addEventListener('click',e=>{if(e.target===scoreHelpDialog)scoreHelpDialog.close();});
        }
