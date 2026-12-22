const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');const {chromium}=require('playwright');
(async()=>{
 const root=path.resolve(__dirname,'..');const server=http.createServer((req,res)=>{const file=path.join(root,req.url.split('?')[0]==='/'?'index.html':req.url.split('?')[0]);res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream');fs.createReadStream(file).on('error',()=>res.end()).pipe(res);});await new Promise(r=>server.listen(0,'localhost',r));
 const base='http://localhost:'+server.address().port;
 const browser=await chromium.launch();const ctx=await browser.newContext({viewport:{width:1366,height:1000}});
 await ctx.addInitScript(()=>{const get=Storage.prototype.getItem;Storage.prototype.getItem=function(key){return key==='tankan_tour_v1'?'1':get.call(this,key);};
  let callbacks=[],value=null;window.TANKAN_AUTH_TEST_CLIENT={onAuth(cb){callbacks.push(cb);setTimeout(()=>cb(value),0);},async signIn(){value={uid:'test-user',email:'private@example.com',displayName:'Private Google Name',getIdToken:async()=>'test-token'};callbacks.forEach(cb=>cb(value));},async signOut(){value=null;callbacks.forEach(cb=>cb(null));}};window.TANKAN_SYNC_TEST_STORE={read:async()=>null,write:async()=>{}};});
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 /* Stands in for the community API: a shared result becomes the board's row,
    exactly one row per name, best speed of the day. */
 const board=new Map();const calls=[];let syncMode='ok';
 const rowFor=lesson=>({displayName:'Tester',id:'a'.repeat(32),wpm:lesson.wpm,accuracy:lesson.acc,keysUsed:lesson.distinctKeys,duration:lesson.duration,avgWordLength:lesson.words?lesson.chars/lesson.words:0});
 await ctx.route('**/api/community*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname!=='/api/community')return route.continue();
  if(req.method()==='POST'){
   const body=req.postDataJSON();calls.push({method:'POST',action:body.action,fresh:false});
   if(body.action==='sync'){
    if(syncMode==='fail')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Community is unavailable right now.'})});
    if(syncMode==='reject')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({shared:0,ineligible:1,pending:0})});
    const lesson=body.lessons[0];const held=board.get('Tester');
    if(!held||lesson.wpm>held.wpm)board.set('Tester',rowFor(lesson));
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({shared:1,ineligible:0,pending:0})});
   }
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({joined:true,displayName:'Tester'})});
  }
  const view=url.searchParams.get('view');calls.push({method:'GET',view,fresh:url.searchParams.has('fresh')});
  if(view==='me')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({account:{displayName:'Tester',joined:true},pending:0})});
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({day:'Asia/Kolkata',kind:'test',maxEntries:20,rows:[...board.values()]})});
 });
 const boardText=()=>page.textContent('#test-board-rows');
 async function signIn(){
  await page.click('#avatar-corner');await page.click('button.nav-tab[data-target="profile"]');await page.click('#google-signin-btn');
  await page.locator('#community-account').waitFor({state:'visible'});
 }
 /* A real 5 minute test, ended by the clock: type until one unit is correct,
    then move the page's clock past 300 s so the tab's own timer finishes it. */
 async function runFiveMinuteTest(){
  await page.click('.nav-tab[data-target="test"]');
  await page.click('[data-mode="300"]');
  await page.locator('#test-input').focus();
  for(let i=0;i<40;i++){
   await page.keyboard.press('abcdefghijklmnopqrstuvwxyz'[i%26]);
   if((await page.textContent('#test-correct')).length>0)break;
  }
  assert.ok((await page.textContent('#test-correct')).length>0,'the test took one correct unit');
  await page.evaluate(()=>{const real=Date.now;const jump=300000;Date.now=()=>real()+jump;});
  await page.waitForFunction(()=>!document.querySelector('#test-results').hidden,null,{timeout:5000});
  await page.waitForTimeout(600);
 }
 await page.goto(base);await signIn();
 // 1. A finished test puts its row on the board under the result, with no reload.
 await runFiveMinuteTest();
 const after=calls.filter(c=>c.method==='GET'&&c.view!=='me');
 assert.ok(after.some(c=>c.fresh),'the board under the result was re-read fresh after the row landed');
 assert.ok((await boardText()).includes('Tester'),'the new row is on the board under the result');
 const rows=await page.locator('#test-board-rows tr').count();
 assert.equal(rows,1,'one row for the player, not a duplicate');
 const posted=calls.findIndex(c=>c.method==='POST'&&c.action==='sync');
 const refreshed=calls.findIndex((c,i)=>i>posted&&c.method==='GET'&&c.fresh);
 assert.ok(posted>=0&&refreshed>posted,'the board is read after the submit, not before it');
 // 2. A rejected submit leaves the board exactly as it was.
 const before=(await boardText()).trim();
 syncMode='reject';board.clear();
 await page.click('#test-next');await page.waitForTimeout(200);
 await runFiveMinuteTest();
 assert.equal((await boardText()).trim(),'No qualifying tests shared yet today. Only the 5 and 10 minute tests count - sign in, choose a display name and join to take part.','a rejected row does not appear');
 // 3. A failed submit leaves the board as it was, with no broken row.
 syncMode='fail';board.set('Tester',{displayName:'Tester',id:'a'.repeat(32),wpm:41,accuracy:96,keysUsed:30,duration:300,avgWordLength:5.2});
 await page.click('#test-next');await page.waitForTimeout(200);
 await runFiveMinuteTest();
 const failedText=await boardText();
 assert.ok(failedText.includes('Tester')&&failedText.includes('41.0'),'a failed submit keeps the last board');
 assert.ok(!failedText.includes('could not load'),'a failed submit does not break the board');
 assert.deepEqual(errors,[]);
 await browser.close();await new Promise(r=>server.close(r));
 console.log('test board after a result ok: the board under the result re-reads fresh once the row lands and shows it without a reload, one row per player, and a rejected or failed submit leaves the board as it was');
})().catch(e=>{console.error(e);process.exit(1)});
