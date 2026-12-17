'use strict';

        // 9. DISPLAY & CURSOR UPDATER (KRUTIDEV 010 ENGINE)
        // ─────────────────────────────────────────────────────────────
        const rakarPrototypeActive=()=>FONT_REGISTRY[displayFont]?.encoding!=='unicode';
        function renderLessonFont() {
            const font=FONT_REGISTRY[displayFont]||FONT_REGISTRY.tankan;
            el.textStreamContainer.style.fontFamily=`'${font.family}', 'Noto Sans Devanagari', sans-serif`;
            if(font.encoding!=='unicode'){
                window.TankanLegacyRenderer.stream([el.textCorrect,el.textCurrent,el.textRemaining],targetKrutiText,cursorIndex,displayFont,missedPositions);return;
            }
            // Split at grapheme-cluster boundaries only: Indic shaping never crosses
            // a cluster, so the exact cluster being typed (base + its matra) is
            // highlighted without breaking glyphs in any Unicode font (Mangal, Noto).
            const text=currentLessonText||'';
            const segs=segmenter?Array.from(segmenter.segment(text),s=>s.segment):Array.from(text);
            const ends=[];let off=0;
            for(const g of segs){off+=(g===' '?1:unicodeToKrutiDev(g).length);ends.push(off);}
            let idx=segs.length;
            for(let i=0;i<segs.length;i++){if(cursorIndex<ends[i]){idx=i;break;}}
            el.textCorrect.textContent=segs.slice(0,idx).join('');
            el.textCurrent.textContent=idx<segs.length?segs[idx]:'';
            el.textCurrent.className='text-current'+(idx<segs.length&&segs[idx]===' '?' space-cursor':'');
            el.textRemaining.textContent=idx<segs.length?segs.slice(idx+1).join(''):'';
        }

        function updateDisplay() {
            if (el.srLesson && el.srLesson.dataset.text !== currentLessonText) {
                el.srLesson.dataset.text = currentLessonText;
                el.srLesson.textContent = currentLessonText;
            }
            if (!targetKrutiText) {
                targetKrutiText = unicodeToKrutiDev(currentLessonText || generateLessonText());
            }

            // 1. Correct portion: KrutiDev font renders complete green Hindi glyphs!
            // When a half-letter like "'" (श्) is typed, ONLY the half-letter is sliced in textCorrect!
            if(!rakarPrototypeActive())el.textCorrect.textContent = targetKrutiText.substring(0, cursorIndex);

            // 2. Error portion is always empty because cursor never advances on error
            if (el.textError) el.textError.textContent = '';

            // 3. Current character & Remaining text
            if (document.getElementById('live-hint-prefix')) document.getElementById('live-hint-prefix').textContent = cursorIndex < targetKrutiText.length ? 'Next to type: ' : '';
            if (document.getElementById('live-hint-for')) document.getElementById('live-hint-for').textContent = cursorIndex < targetKrutiText.length ? ' for ' : ' ';
            if (cursorIndex < targetKrutiText.length) {
                const currChar = targetKrutiText.charAt(cursorIndex);
                if(!rakarPrototypeActive())el.textCurrent.textContent = currChar;
                el.textCurrent.className = 'text-current' + (currChar === ' ' ? ' space-cursor' : '');
                if(!rakarPrototypeActive())el.textRemaining.textContent = targetKrutiText.substring(cursorIndex + 1);
            } else {
                if(!rakarPrototypeActive())el.textCurrent.textContent = '';
                el.textCurrent.className = 'text-current';
                if(!rakarPrototypeActive())el.textRemaining.textContent = '';
            }

            renderLessonFont();

            // Keep cursor smoothly scrolled in view
            if (el.textCurrent && el.textCurrent.textContent) {
                // Keep the cursor visible inside the stream container only;
                // never move the page (settings changes must not jump the view).
                // Scroll in whole-line steps: the window is exactly three
                // line-heights tall, so a pixel-margin scroll parks a clipped
                // sliver of the next line at the bottom edge (Devanagari ink
                // starts above the line box and paints inside the container).
                const cont = el.textStreamContainer;
                const r = el.textCurrent.getBoundingClientRect(), c = cont.getBoundingClientRect();
                const lh = parseFloat(getComputedStyle(cont).lineHeight);
                if (lh > 0) {
                    const line = Math.round((r.top - c.top + cont.scrollTop) / lh);
                    const maxLineScroll = Math.max(0, Math.floor((cont.scrollHeight - cont.clientHeight) / lh) * lh);
                    const target = Math.min(Math.max(0, (line - 1) * lh), maxLineScroll);
                    if (Math.abs(cont.scrollTop - target) > 1) cont.scrollTop = target;
                }
            }

            // 4. Keyboard highlight & live hint strip
            if (cursorIndex < targetKrutiText.length) {
                const expected = targetKrutiText.charAt(cursorIndex);
                const prev = cursorIndex > 0 ? targetKrutiText.charAt(cursorIndex - 1) : null;
                const hint = getKrutiKeystrokeHint(expected, prev);

                el.liveHintKey.textContent = hint.keyLabel;
                el.liveHintChar.textContent = hint.hindiChar;
                el.liveHintDetail.textContent = hint.detail ? `(${hint.detail})` : '';

                updateKeyboardHighlights({
                    targetKey: hint.physicalKey,
                    isShifted: hint.isShifted
                });

                // Screen-reader progress (same idea as Inscript): the visible stream is
                // aria-hidden, so after each keystroke the polite live region names the
                // next key to press. The counter keeps repeats unique so the same key
                // twice in a row is announced again. Nothing is spoken before the first key.
                if (el.srAnnounce && cursorIndex > 0 || (el.srAnnounce && sessionErrors > 0)) {
                    const lbl = hint.keyLabel + (hint.hindiChar && hint.hindiChar !== hint.keyLabel ? ' (' + hint.hindiChar + ')' : '');
                    el.srAnnounce.textContent = previousAttemptWrong
                        ? 'Expected ' + lbl + ' - error ' + sessionErrors
                        : 'Next ' + (cursorIndex + 1) + ' of ' + targetKrutiText.length + ': ' + lbl;
                } else if (el.srAnnounce) el.srAnnounce.textContent = '';

                // Alt code: folded into the fixed-height hint strip so the
                // page layout never shifts when a conjunct comes up.
                const altCode = GLYPH_TO_ALT_CODE[hint.hindiChar];
                if (altCode) {
                    const catalogRow = ALT_CODES_CATALOG.find(x => x.glyph === hint.hindiChar);
                    el.liveHintDetail.textContent = (hint.detail ? '(' + hint.detail + ') ' : '') + '• Alt + ' + altCode + ' on Numpad' + (catalogRow?.gail ? ' • ' + catalogRow.gail : '');
                }
            } else {
                if (el.srAnnounce) el.srAnnounce.textContent = '';
                el.liveHintKey.textContent = '✓';
                el.liveHintChar.textContent = 'Lesson Complete!';
                el.liveHintDetail.textContent = '';
                el.altHelperBar.classList.remove('active');
                updateKeyboardHighlights(null);

                // Complete once, and introduce any queued key only afterward.
                if (!lessonCompleted) {
                    lessonCompleted = true;
                    lessonEndedAt=Date.now();
                    recordCompletedLesson();
                    // Books/essays: capture the finished lesson's speed graph
                    // before regenerate resets the session; shown after, and any
                    // keystroke dismisses it into the fresh paragraph.
                    const lessonGraphHtml=(typeof findBook==='function'&&findBook(textSource)&&typeof buildLessonGraph==='function')?buildLessonGraph():null;
                    updateMasteryCard();
                    const item = KEY_PROGRESSION[unlockedIndex];
                    const ks = keyStats[item.k];
                    ks.targetLessons = (ks.targetLessons || 0) + 1;
                    const state = currentUnlockState();
                    if (state.ready) pendingUnlockIndex = unlockedIndex;
                    // Both speeds must reach the goal (Kartik 2026-12-17): the key
                    // itself, and the whole lesson. A fast key inside a slow lesson
                    // no longer unlocks.
                    const lessonWpm = lessonSpeedWpm();
                    const cleared = !reviewMode && textSource==='words' && unlockedIndex === highestUnlocked && pendingUnlockIndex === unlockedIndex &&
                        sessionCorrect/Math.max(1,sessionCorrect+sessionErrors)>=.95 && lessonWpm >= targetSpeedGoal && unlockedIndex < KEY_PROGRESSION.length - 1;
                    if (cleared) {
                        unlockedIndex=advancePastSkipped(unlockedIndex+1);
                        highestUnlocked=Math.max(highestUnlocked,unlockedIndex);
                        pendingUnlockIndex = null;
                        targetKeyBuffer = [];
                        populateJumpSelect();
                        updateAlphabetStrip();
                        el.metricUnlocked.textContent = KEY_PROGRESSION.filter((it,i)=>i<=highestUnlocked&&!it.skip).length;
                        el.leadSamplesStatus.textContent = 'Key cleared - the next lesson has begun';
                        el.liveHintChar.textContent = `Key cleared: ${item.h}!`;
                        el.liveHintDetail.textContent = `Next lesson introduces ${KEY_PROGRESSION[unlockedIndex].h}`;
                    }
                    if(cleared)sound.unlock();
                    saveStorage();
                    // keybr-style everywhere: the finished lesson's stats fold into
                    // the metrics and history, and a freshly generated lesson
                    // REPLACES the text instantly - a separate lesson, not appended
                    // text, and no Enter/Continue/toast.
                    const guidance=textSource!=='words'?'':cleared?'Key cleared. Next: '+KEY_PROGRESSION[unlockedIndex].h:state.ready?(lessonWpm<targetSpeedGoal?`Key at goal, lesson ${lessonWpm.toFixed(1)} WPM - reach ${targetSpeedGoal} WPM in a lesson to unlock.`:'Ready. Continue to practice.'):!state.recentAccuracy?'Reach 95% accuracy in a completed lesson.':state.samples<10?'Need 10 clean target timings.':!state.starterReady?'Calibrate each starter key at goal speed.':'Best target speed is below your '+targetSpeedGoal+' WPM goal.';
                    if(textSource==='words')flashPracticeEvent([guidance,...pendingLessonEvents].filter(Boolean).join(' · '));
                    pendingLessonEvents=[];
                    regenerateLesson();
                    if(lessonGraphHtml&&typeof showLessonGraph==='function')showLessonGraph(lessonGraphHtml);
                }
            }
        }

        function regenerateLesson({keepText=false}={}) {
            missedPositions = new Set();
            lessonCompleted = false;
            pausedAt=null;pausedTotal=0;lessonEndedAt=null;
            pendingUnlockIndex = null;
            lessonKeyTimes = {}; measurementEvents=[]; lessonErrorTimes=[]; previousAttemptWrong=false; lessonActiveSeconds = 0; activityAt = null;
            { const gp=document.getElementById('lesson-graph-panel'); if(gp) gp.hidden=true; }
            if(!keepText)currentLessonText = generateLessonText();
            targetKrutiText = unicodeToKrutiDev(currentLessonText);
            cursorIndex = 0;
            rawKeys = [];practiceAlias='';
            sessionCorrect = 0;
            sessionErrors = 0;
            sessionStartTime = null;
            lastKeystrokeTime = null;
            pendingShiftTiming.clear();
            { const ht=document.getElementById('canvas-hint-text'); if(ht) ht.textContent='Start typing'; }

            updateDisplay();
            updateAlphabetStrip();
            updateMasteryCard();
            updateLiveStats();
            updateLessonPreview();updateBookPanel();
        }

        // ─────────────────────────────────────────────────────────────
