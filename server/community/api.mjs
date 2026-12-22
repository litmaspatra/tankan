import {authenticate} from './auth.mjs';
import {validateDisplayName,validateLesson} from './model.mjs';
const AGE=14*86400000;
const HEADERS={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'};
const json=(body,status=200,cache,extra)=>new Response(JSON.stringify(body),{status,headers:{...HEADERS,...(cache?{'Cache-Control':cache}:{}),...(extra||{})}});
const fields=row=>row?{wpm:row.wpm,accuracy:row.accuracy,keysUsed:row.keys_used??row.distinct_keys}:null;
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
/* The daily board is the same answer for everybody for a few seconds at a time,
   so the edge may keep it that long: a repeat visit then skips the D1 query and
   the row mapping. A device that has only now shared a result asks with its own
   cache key (&fresh=...), so its new row shows at once instead of waiting out
   the kept copy. Pages does not put function answers in the CDN cache by itself,
   so the board is kept in the runtime's own cache. */
const BOARD_CACHE='public, max-age=30, s-maxage=30';
const cacheStore=()=>{try{return typeof caches==='undefined'?null:(caches.default||null);}catch(_){return null;}};
export async function handle(request,env,{auth=authenticate,now=Date.now(),waitUntil}={}){
 if(!env?.COMMUNITY_DB)return json({error:'Community setup is not complete yet.'},503);
 const db=env.COMMUNITY_DB,url=new URL(request.url),cutoff=now-AGE;
 try{
  if(request.method==='GET'){
   const view=url.searchParams.get('view')||'rankings';
   if(view==='rankings'){
    // kind=test is the Test tab's board. It shares the table and the daily rule
    // with Practice; only timed 5 and 10 minute runs qualify, because a
    // full-paragraph run's length depends on the passage.
    const kind=url.searchParams.get('kind')==='test'?'test':'practice';
    // Daily board: each person's best lesson of the day, ranked by speed (WPM),
    // ties broken by accuracy and then by who got there first. The day boundary
    // is fixed to India time (UTC+5:30, no DST) - the players are Hindi typists,
    // mostly in India. Practice rows keep the clean-lesson standard (95%+);
    // the Test board counts every completed timed test, so accuracy does not
    // filter it.
    const istStart=Math.floor((now+19800000)/86400000)*86400000-19800000;
    const filter=kind==='test'?"AND l.kind='test' AND l.duration IN (300,600)":"AND l.kind='practice' AND l.accuracy>=95";
    /* The kept copy lives under the board's own address, without the per-device
       fresh key, so one visitor's fresh read never displaces what everyone else
       is served. */
    const fresh=url.searchParams.has('fresh'),store=cacheStore();
    const keptKey=store?new Request(url.origin+url.pathname+'?view=rankings&kind='+kind,{method:'GET'}):null;
    if(keptKey&&!fresh){
     const kept=await store.match(keptKey);
     if(kept){
      const headers=new Headers(kept.headers);headers.set('x-board-cache','hit');
      return new Response(await kept.text(),{status:kept.status,headers});
     }
    }
    const result=await db.prepare("SELECT display_name,public_id,wpm,accuracy,keys_used,duration,avg_word_length FROM (SELECT a.display_name AS display_name,a.public_id AS public_id,l.wpm AS wpm,l.accuracy AS accuracy,l.distinct_keys AS keys_used,l.duration AS duration,l.completed_at AS completed_at,CASE WHEN l.words>0 THEN CAST(l.chars AS REAL)/l.words ELSE 0 END AS avg_word_length,ROW_NUMBER() OVER (PARTITION BY l.uid ORDER BY l.wpm DESC,l.accuracy DESC,l.completed_at DESC) AS rn FROM community_lessons l JOIN community_accounts a ON a.uid=l.uid WHERE a.joined=1 AND l.review_status='accepted' AND l.completed_at>=? "+filter+") WHERE rn=1 ORDER BY wpm DESC,accuracy DESC,completed_at ASC,public_id ASC LIMIT 20").bind(istStart).all();
    const body={day:'Asia/Kolkata',kind,maxEntries:20,rows:result.results.map(row=>({displayName:row.display_name,id:row.public_id,wpm:row.wpm,accuracy:row.accuracy,keysUsed:row.keys_used,duration:row.duration,avgWordLength:row.avg_word_length}))};
    /* X-Board-Cache says whether this answer came from the kept copy, so a
       change in the board's speed can be checked against it. A fresh read is
       never served from the kept copy, and is never kept in the reader's own
       cache, but it does replace the kept copy: the row it just carried is the
       newest board there is, and everyone else should see it at once instead of
       waiting out the older copy. */
    const answer=json(body,200,fresh?undefined:BOARD_CACHE,{'X-Board-Cache':fresh?'fresh':'miss'});
    if(keptKey){
     const put=store.put(keptKey,json(body,200,BOARD_CACHE));
     if(waitUntil)waitUntil(put);else await put;
    }
    return answer;
   }
   if(view==='profile'){
    const id=url.searchParams.get('id');if(!/^[a-f0-9]{32}$/.test(id||''))return json({error:'Public profile not found.'},404);
    const account=await db.prepare('SELECT uid,display_name FROM community_accounts WHERE public_id=? AND joined=1').bind(id).first();
    if(!account)return json({error:'Public profile not found.'},404);
    const best=await db.prepare("SELECT wpm,accuracy,distinct_keys FROM community_lessons WHERE uid=? AND completed_at>=? AND kind='practice' AND review_status='accepted' AND accuracy>=95 ORDER BY wpm DESC,accuracy DESC,completed_at DESC LIMIT 1").bind(account.uid,cutoff).first();
    const count=await db.prepare("SELECT COUNT(*) AS n FROM community_lessons WHERE uid=? AND completed_at>=? AND kind='practice' AND review_status='accepted' AND accuracy>=95").bind(account.uid,cutoff).first();
    return json({displayName:account.display_name,best:fields(best),sharedLessons:count.n});
   }
   if(view==='me'){
    const {uid}=await auth(request);
    const row=await db.prepare('SELECT display_name,joined FROM community_accounts WHERE uid=?').bind(uid).first();
    const pending=await db.prepare("SELECT COUNT(*) AS n FROM community_lessons WHERE uid=? AND review_status='pending' AND completed_at>=?").bind(uid,cutoff).first();
    return json({account:row?{displayName:row.display_name,joined:row.joined===1}:null,pending:pending.n});
   }
   return json({error:'Not found.'},404);
  }
  if(request.method!=='POST')return json({error:'Method not allowed.'},405);
  const origin=request.headers.get('origin');if(origin&&origin!==url.origin)return json({error:'Use the Tankan page to make changes.'},403);
  if(!(request.headers.get('content-type')||'').startsWith('application/json'))return json({error:'JSON required.'},415);
  const {uid}=await auth(request);
  const text=await request.text();if(text.length>40000)return json({error:'Too much data in one request.'},413);
  let body;try{body=JSON.parse(text);}catch{return json({error:'Invalid JSON.'},400);}
  if(!plain(body))return json({error:'Invalid request.'},400);
  if(body.action==='profile'){
   if(Object.keys(body).some(k=>!['action','displayName'].includes(k)))return json({error:'Unexpected profile field.'},400);
   const name=validateDisplayName(body.displayName),id=crypto.randomUUID().replace(/-/g,'');
   await db.prepare('INSERT INTO community_accounts(uid,display_name,public_id,joined,created_at,updated_at) VALUES(?,?,?,0,?,?) ON CONFLICT(uid) DO UPDATE SET display_name=excluded.display_name,updated_at=excluded.updated_at').bind(uid,name,id,now,now).run();
   return json({displayName:name});
  }
  const account=await db.prepare('SELECT display_name,joined FROM community_accounts WHERE uid=?').bind(uid).first();
  if(!account)return json({error:'Save a display name first.'},409);
  if(body.action==='participation'){
   if(typeof body.joined!=='boolean'||Object.keys(body).some(k=>!['action','joined'].includes(k)))return json({error:'Choose whether to join.'},400);
   await db.prepare('UPDATE community_accounts SET joined=?,updated_at=? WHERE uid=?').bind(body.joined?1:0,now,uid).run();
   return json({joined:body.joined});
  }
  if(body.action!=='sync')return json({error:'Not found.'},404);
  if(account.joined!==1)return json({error:'Join the leaderboard before sharing scores.'},403);
  if(Object.keys(body).some(k=>!['action','lessons'].includes(k))||!Array.isArray(body.lessons)||body.lessons.length>10)return json({error:'Invalid score batch.'},400);
  const lessons=[];let ineligible=0;
  // Entire batch is validated before any write. Old records with unknown
  // complexity are deliberately not imported as qualified results.
  for(const value of body.lessons){
   const lesson=validateLesson(value);
   if(lesson.ts>now+60000)throw Error('Invalid saved lesson date.');
   if(lesson.ts<cutoff){ineligible++;continue;}
   // Practice keeps the app's own clean-lesson standard: 95%+ accuracy, at
   // least 50 correct input units and 10 different keys. The Test board counts
   // every completed test, sloppy or clean, so those bars do not apply to it.
   // It still ranks timed runs only: a passage's length would otherwise decide
   // the speed.
   if(lesson.kind==='test'){
    if(lesson.duration!==300&&lesson.duration!==600){ineligible++;continue;}
   }else if(lesson.acc<95||lesson.chars<50||lesson.distinctKeys<10){ineligible++;continue;}
   const existing=await db.prepare('SELECT lesson_id FROM community_lessons WHERE uid=? AND lesson_id=?').bind(uid,lesson.id).first();
   if(!existing&&!lessons.some(l=>l.id===lesson.id))lessons.push(lesson);
  }
  const statements=[];
  for(const lesson of lessons){
   statements.push(db.prepare("INSERT OR IGNORE INTO community_lessons(uid,lesson_id,received_at,completed_at,score,wpm,accuracy,chars,distinct_keys,kind,duration,words,review_status,review_reason) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'accepted',NULL)").bind(uid,lesson.id,now,Math.min(now,lesson.ts),lesson.score,lesson.wpm,lesson.acc,lesson.chars,lesson.distinctKeys,lesson.kind||'practice',lesson.duration||0,lesson.words||0));
  }
  // Active users have expired private summaries cleaned up. Rankings
  // are filtered on every read, so expiry needs no external paid scheduler.
  statements.push(db.prepare('DELETE FROM community_lessons WHERE uid=? AND completed_at<?').bind(uid,cutoff));
  await db.batch(statements);
  return json({shared:lessons.length,ineligible,pending:0});
 }catch(e){
  if(/Sign in/.test(e.message))return json({error:e.message},401);
  if(/Invalid|Use a display name|Use 2-40|Use a name|Lesson|Unexpected/.test(e.message))return json({error:e.message},400);
  return json({error:'Community is unavailable right now. Your private progress is unchanged.'},503);
 }
}
