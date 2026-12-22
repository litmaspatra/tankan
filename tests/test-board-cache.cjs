const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');const {chromium}=require('playwright');
(async()=>{
 const root=path.resolve(__dirname,'..');const server=http.createServer((req,res)=>{const file=path.join(root,req.url.split('?')[0]==='/'?'index.html':req.url.split('?')[0]);res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream');fs.createReadStream(file).on('error',()=>res.end()).pipe(res);});await new Promise(r=>server.listen(0,'localhost',r));
 const base='http://localhost:'+server.address().port;
 const browser=await chromium.launch();const ctx=await browser.newContext({viewport:{width:1366,height:900}});
 await ctx.addInitScript(()=>{const get=Storage.prototype.getItem;Storage.prototype.getItem=function(key){return key==='tankan_tour_v1'?'1':get.call(this,key);};});
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const rows=[{displayName:'Student Example',id:'a'.repeat(32),wpm:45,accuracy:99,keysUsed:32,duration:300,avgWordLength:5.4}];
 let answer={delay:0,fail:false,rows};
 await ctx.route('**/api/community*',async route=>{const url=new URL(route.request().url());if(url.pathname!=='/api/community')return route.continue();
  if(answer.delay)await new Promise(r=>setTimeout(r,answer.delay));
  if(answer.fail)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Community is unavailable right now.'})});
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({day:'Asia/Kolkata',kind:'test',rows:answer.rows})});});
 const board=()=>page.textContent('#test-board-rows');
 const openTest=async()=>{await page.click('.nav-tab[data-target="test"]');};

 // 1. Nothing saved: the block says it is loading, then draws the answer and keeps it.
 answer={delay:400,fail:false,rows};
 await page.goto(base);await openTest();
 assert.ok((await board()).includes('Loading scores'),'a device with nothing saved says it is loading');
 await page.waitForFunction(()=>document.querySelector('#test-board-rows').textContent.includes('45.0 wpm'));
 assert.equal(await page.locator('#test-board-rows tr').count(),1);
 const saved=JSON.parse(await page.evaluate(()=>localStorage.getItem('hikeybr_test_board_v1'))||'null');
 assert.ok(saved&&saved.rows.length===1,'the board is kept for the next visit');

 // 2. Returning visit: the kept board is drawn at once, the request refreshes behind it.
 answer={delay:1500,fail:false,rows};
 await page.reload();const clickAt=Date.now();await openTest();
 await page.waitForFunction(()=>document.querySelector('#test-board-rows').textContent.includes('45.0 wpm'),null,{timeout:1000});
 assert.ok(Date.now()-clickAt<400,'the kept board is drawn without waiting for the request');
 assert.ok(!(await board()).includes('Loading scores'),'no loading row when a board is already kept');

 // 3. A failed refresh leaves the last known board alone.
 answer={delay:0,fail:true,rows};
 await page.reload();await openTest();await page.waitForTimeout(500);
 assert.ok((await board()).includes('45.0 wpm'),'a failed refresh keeps the last known board');
 assert.ok(!(await board()).includes('could not load'),'no failure message over rows it still has');

 // 4. With nothing saved a failed load still says so.
 await page.evaluate(()=>localStorage.removeItem('hikeybr_test_board_v1'));
 await page.reload();await openTest();
 await page.waitForFunction(()=>document.querySelector('#test-board-rows').textContent.includes('could not load'));

 // 5. An empty board keeps its always-visible empty state and replaces the kept copy.
 answer={delay:0,fail:false,rows:[]};
 await page.reload();await openTest();
 await page.waitForFunction(()=>document.querySelector('#test-board-rows').textContent.includes('No qualifying tests shared yet today'));
 assert.ok(await page.locator('#test-board').isVisible(),'the block stays on the page with no rows');

 // 6. A board kept on an earlier India-time day is not shown: it resets at midnight.
 await page.evaluate(()=>localStorage.setItem('hikeybr_test_board_v1',JSON.stringify({day:'2020-01-01',rows:[{displayName:'Earlier Day',wpm:99,accuracy:99,keysUsed:20,duration:300,avgWordLength:5}]})));
 answer={delay:400,fail:false,rows};
 await page.reload();await openTest();
 assert.ok((await board()).includes('Loading scores'),'a board kept on an earlier India-time day is not drawn');
 await page.waitForFunction(()=>document.querySelector('#test-board-rows').textContent.includes('45.0 wpm'));
 assert.ok(!(await board()).includes('Earlier Day'),'the earlier day is replaced, not mixed in');

 // 7. The Keys/word column: a row with no stored word count shows a dash, a
 // counted row shows its average, never a zero.
 answer={delay:0,fail:false,rows:[{displayName:'Counted',wpm:50,accuracy:95,keysUsed:40,duration:300,avgWordLength:5.475982532751091},{displayName:'Uncounted',wpm:48,accuracy:95,keysUsed:40,duration:300,avgWordLength:0}]};
 await page.reload();await openTest();
 await page.waitForFunction(()=>document.querySelector('#test-board-rows').textContent.includes('Counted'));
 const cells=await page.locator('#test-board-rows tr').evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent)));
 assert.equal(cells[0][4],'5.5','a counted row shows its average word length');
 assert.equal(cells[1][4],'\u2013','a row with no word count shows a dash, not 0.0');
 assert.deepEqual(errors,[]);await browser.close();await new Promise(r=>server.close(r));
 console.log('test board cache ok: draws the kept board first, refreshes behind it, keeps it when the refresh fails, keeps the empty state, and drops a board from an earlier India-time day');
})().catch(e=>{console.error(e);process.exit(1)});
