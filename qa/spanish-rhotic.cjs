'use strict';
// Trusted browser input and playback only. No device, singer, phonetics,
// speech, learner efficacy, or screen-reader acceptance is claimed.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {realpath,readFile}=require('node:fs/promises');
const {resolve,sep,extname}=require('node:path');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
const port=Number(process.env.QA_PORT||0);
const built=Boolean(process.env.QA_STATIC_DIR);
assert.ok(['chromium','webkit'].includes(engine));
assert.ok(Number.isInteger(port)&&port>=0&&port<=65535);

const fixtures={
  guide:{duration:1440,vowel:720,late:756,words:['pero','perro']},
  transfer:{duration:1680,vowel:840,late:880,words:['caro','carro']},
};
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const el=(page,id)=>page.locator('#sr-'+id);
const fields=(page,id,...names)=>el(page,id).evaluate((n,k)=>k.map(x=>n.dataset[x]??''),names);
const fieldsByStation={word:'kind',contacts:'pattern',anchor:'vowel'};
const fieldsForDraft=Object.values(fieldsByStation);
const takeIds=['tap','trill'];
const nativeWord={tap:'a',trill:'b'};
const stations=Object.keys(fieldsByStation);
const blank=['','',''], pass=[true,true,true,true,true];
const app=page=>fields(page,'app','case','word','station');
const draft=page=>Promise.all(takeIds.map(take=>fields(page,'draft-'+take,...fieldsForDraft)));
const heard=async page=>Number((await fields(page,'audio','heard'))[0]);
const focus=page=>page.evaluate(()=>document.activeElement?.id);
const stats=page=>page.evaluate(()=>window.spanishRhoticQA);
const readonly=page=>page.evaluate(()=>{
  const {storage,idb,media,hash}=window.spanishRhoticQA;
  const map=s=>Object.fromEntries(Object.keys(s).sort().map(k=>[k,s.getItem(k)]));
  return {storage,idb,media,hash,url:location.href,length:history.length,local:map(localStorage),session:map(sessionStorage)};
});

function observe(noCanvas){
  const q=window.spanishRhoticQA={touch:[],key:[],contexts:0,starts:[],stops:[],ends:[],storage:0,idb:0,media:0,hash:0};
  if(noCanvas) HTMLCanvasElement.prototype.getContext=()=>null;
  addEventListener('pointerdown',e=>{
    if(e.isTrusted&&e.pointerType==='touch')q.touch.push(e.target.closest('button,canvas,select,a')?.id??e.target.id);
  },true);
  addEventListener('keydown',e=>{if(e.isTrusted)q.key.push([e.target.id,e.key]);},true);
  addEventListener('hashchange',()=>q.hash++);
  for(const key of ['AudioContext','webkitAudioContext']){
    const original=globalThis[key];
    if(original)globalThis[key]=class extends original{
      constructor(...args){super(...args);q.contexts++;}
    };
  }
  const Source=window.AudioBufferSourceNode?.prototype;
  if(Source){
    const {start,stop}=Source;
    const ids=new WeakMap();
    Source.start=function(...args){
      const id=q.starts.length;
      const result=Reflect.apply(start,this,args);
      ids.set(this,id);
      const closures=[];
      const pcm=this.buffer?.getChannelData(0), transfer=(pcm?.length??0)>75000;
      if(pcm){let at=null;
        // Contact windows lie strictly between two accompaniment attacks.
        for(let i=(transfer?735:610)*48;i<=(transfer?825:700)*48;i++){
          if(pcm[i]===0){if(at===null)at=i;}
          else if(at!==null){if(i-at>=8*48)closures.push([at,i]);at=null;}
        }
      }
      q.starts.push({id,frames:this.buffer?.length,rate:this.buffer?.sampleRate,
        channels:this.buffer?.numberOfChannels,args,closures});
      this.addEventListener('ended',()=>q.ends.push(id),{once:true});
      return result;
    };
    Source.stop=function(...args){
      const id=ids.get(this);
      const result=Reflect.apply(stop,this,args);
      if(Number.isInteger(id))q.stops.push(id);
      return result;
    };
  }
  for(const [prototype,methods,field] of [
    [Storage.prototype,['setItem','removeItem','clear'],'storage'],
    [window.IDBObjectStore?.prototype,['add','put','delete','clear'],'idb'],
    [HTMLMediaElement.prototype,['play'],'media'],
  ]){
    for(const name of methods){
      const original=prototype?.[name];
      if(!original)continue;
      prototype[name]=function(...args){q[field]++;return Reflect.apply(original,this,args);};
    }
  }
}
async function serverAt(){
  const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
  const refused=[];
  const server=createServer(async(req,res)=>{
    if(!['GET','HEAD'].includes(req.method)){refused.push(req.method);return res.writeHead(405).end();}
    try{
      const u=new URL(req.url,'http://localhost');
      if(u.pathname==='/favicon.ico')return res.writeHead(204).end();
      const file=await realpath(resolve(root,'.'+decodeURIComponent(u.pathname)));
      if(!file.startsWith(root+sep))return res.writeHead(404).end();
      const body=await readFile(file);
      res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'});
      res.end(req.method==='HEAD'?undefined:body);
    }catch{if(!res.headersSent)res.writeHead(404);res.end();}
  });
  await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
  return {origin:'http://127.0.0.1:'+server.address().port,refused,server};
}
async function act(page,id,touch,position){
  const n=el(page,id), elementId='sr-'+id;
  const prior=await stats(page);
  if(touch){
    const box=await n.boundingBox();
    assert.ok(box?.width>=44&&box?.height>=44,elementId+' has an undersized touch target: '+JSON.stringify(box));
    await n.tap(position?{position}:undefined);
    assert.deepEqual((await stats(page)).touch.slice(prior.touch.length),[elementId],
      elementId+' did not receive trusted real touch');
  }else{
    assert.equal(await n.evaluate(node=>node.tagName),'BUTTON',elementId+' is not a native fallback control');
    await n.press('Enter');
    assert.ok((await stats(page)).key.slice(prior.key.length).some(k=>k[0]===elementId&&k[1]==='Enter'),
      elementId+' did not receive Enter as a native keyboard event');
  }
}
async function targets(page){
  const n=el(page,'stage');
  await page.waitForFunction(ids=>{
    try{const t=JSON.parse(document.querySelector('#sr-stage')?.dataset.targets||'[]');
      return ids.every(id=>t.some(p=>p.id===id));}catch{return false;}
  },stations);
  const items=JSON.parse(await n.getAttribute('data-targets')),box=await n.boundingBox();
  assert.ok(box,'no visible spatial stage');
  assert.ok(items.length>=3 && new Set(items.map(x=>x.id)).size===items.length,'invalid station geometry');
  for(const [index,t] of items.entries()){
    assert.ok([t.x,t.y,t.w,t.h].every(Number.isFinite)&&t.w>=44&&t.h>=44&&
      t.x-t.w/2>=-.75&&t.x+t.w/2<=box.width+.75&&t.y-t.h/2>=-.75&&t.y+t.h/2<=box.height+.75,
      'undersized/clipped '+JSON.stringify(t)+' within '+JSON.stringify(box));
    for(const other of items.slice(0,index))
      assert.ok(Math.abs(t.x-other.x)>=(t.w+other.w)/2-.45||Math.abs(t.y-other.y)>=(t.h+other.h)/2-.45,
        'ambiguous hit area '+JSON.stringify({t,other}));
  }
  return items;
}
async function point(page,station,touch){
  const before=await draft(page), snap=await stats(page), r=await fields(page,'receipt','state');
  if(touch){
    const t=(await targets(page)).find(t=>t.id===station);
    await act(page,'stage',true,{x:t.x,y:t.y});
  }else{
    await act(page,station,false);
    assert.equal(await focus(page),'sr-'+station,'fallback station lost focus');
  }
  assert.equal((await app(page))[2],station,'selected wrong projected evidence station '+station);
  assert.deepEqual(await draft(page),before,'station selection wrote an answer');
  assert.deepEqual(await fields(page,'receipt','state'),r,'station selection scored a draft');
  assert.equal((await stats(page)).starts.length,snap.starts.length,'station selection started sound');
}
async function word(page,take,touch){
  const [study]=await app(page),button=el(page,nativeWord[take]),before=await draft(page);
  assert.equal(await button.getAttribute('lang'),'es','missing Spanish word language');
  assert.match((await button.textContent()).trim(),new RegExp('^'+fixtures[study].words[takeIds.indexOf(take)]+'(?:\\s|$)'));
  await act(page,nativeWord[take],touch);
  assert.equal((await app(page))[1],take,'selected wrong word');
  assert.deepEqual(await draft(page),before,'selecting a word wrote an answer');
}
async function write(page,station,value,touch){
  await point(page,station,touch);
  const [study,take]=await app(page),before=await draft(page),ti=takeIds.indexOf(take),field=fieldsByStation[station];
  const selected=el(page,'choice-'+field),si=fieldsForDraft.indexOf(field);
  assert.equal(await selected.evaluate(n=>n.tagName),'SELECT','not a native select');
  assert.ok(await selected.isEnabled(),'selected station does not permit editing');
  assert.equal(await selected.inputValue(),before[ti][si],'native choice disagrees with draft');
  await selected.focus();
  await selected.evaluate(n=>n.scrollIntoView({block:'center'}));
  const values=await selected.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value));
  const to=values.indexOf(String(value)),from=values.indexOf(before[ti][si]);
  assert.ok(to>=0&&from>=0&&to!==from,'missing option or same value '+JSON.stringify(values));
  const key=to>from?'ArrowDown':'ArrowUp',oldK=(await stats(page)).key.length;
  for(let i=0;i<Math.abs(to-from);i++)await page.keyboard.press(key);
  if(await selected.inputValue()!==String(value))await page.keyboard.press('Enter');
  assert.equal(await selected.inputValue(),String(value),'trusted select failed '+study+'/'+take+'/'+field);
  assert.ok((await stats(page)).key.slice(oldK).some(x=>x[0]==='sr-choice-'+field&&x[1]===key),
    'no trusted select key was delivered');
  const expected=before.map((d,idx)=>d.map((v,i)=>idx===ti&&i===si?String(value):v));
  assert.deepEqual(await draft(page),expected,'editing modified another scoring field');
}
async function writeTake(page,take,values,touch){
  await word(page,take,touch);
  const initial=(await draft(page))[takeIds.indexOf(take)];
  for(const [i,v] of values.entries())if(initial[i]!==String(v))await write(page,stations[i],v,touch);
  assert.deepEqual((await draft(page))[takeIds.indexOf(take)],values.map(String));
}
async function assess(page,trill,touch){
  await act(page,'assess',touch);
  const keys=['category','count','timing','vowel','pass'];
  const bits=v=>v.map(x=>x?'1':'0');
  assert.deepEqual(await fields(page,'grade-tap',...keys),bits(pass));
  assert.deepEqual(await fields(page,'grade-trill',...keys),bits(trill));
  assert.deepEqual(await fields(page,'receipt','state'),[trill[4]?'pass':'retry']);
}
const waitAudio=(page,state)=>page.locator('#sr-audio[data-state="'+state+'"]').waitFor({state:'attached',timeout:8500});
const ended=(page,id)=>page.waitForFunction(n=>window.spanishRhoticQA.ends.includes(n),id,{timeout:8500});
async function start(page,scope,touch){
  const now=(await stats(page)),[study]=await app(page);
  await act(page,'play-'+scope,touch);
  await waitAudio(page,'playing');
  const q=await stats(page),hit=q.starts.at(-1);
  assert.equal(q.starts.length,now.starts.length+1,'one explicit request must begin one real source');
  assert.deepEqual([hit.frames,hit.rate,hit.channels],[fixtures[study].duration*48,48000,1],
    study+' emitted incorrect native buffer geometry');
  return hit;
}
async function stop(page,source,touch){
  await act(page,'stop',touch);
  await waitAudio(page,'stopped');
  await ended(page,source.id);
  assert.ok((await stats(page)).stops.includes(source.id),'Stop did not stop the native source');
}
const draftCredit=async page=>String((await fields(page,'audio','draftHeard'))[0]);
const isCredit=s=>s==='1'||s==='true';
async function fresh(page){
  assert.deepEqual(await draft(page),[blank,blank]);
  assert.deepEqual(await fields(page,'receipt','state'),['idle']);
  assert.equal(await heard(page),0);
  assert.ok(!isCredit(await draftCredit(page)), 'empty pattern credited');
}
function contactEvidence(page){
  return el(page,'trace').locator('[data-start][data-end]').evaluateAll(cards=>cards.map(n=>[
    Number(n.dataset.start),Number(n.dataset.end),
  ]));
}
const snapshotAnchor=page=>el(page,'trace').locator('[data-midi][data-onset]').evaluateAll(cards=>cards.map(
  n=>[Number(n.dataset.midi),Number(n.dataset.onset)]));
function sameIntervals(actual,want){
  assert.equal(actual.length,want.length,JSON.stringify(actual));
  for(const [i,[a,b]] of actual.entries()){
    assert.ok(Math.abs(a-want[i][0]*48)<=1&&Math.abs(b-want[i][1]*48)<=1,
      'native source contains wrong closure '+JSON.stringify({actual,want}));
  }
}
async function exercise(browser,origin,touch,errors){
  const context=await browser.newContext({viewport:{width:320,height:690},hasTouch:touch,
    reducedMotion:'reduce',serviceWorkers:'block'});
  try{
    const page=await context.newPage(),navigation=[];
    page.setDefaultTimeout(8500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('framenavigated',f=>{if(f===page.mainFrame())navigation.push(f.url());});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    page.on('popup',p=>{errors.push('unexpected popup '+p.url());p.close().catch(()=>{});});
    await page.addInitScript(observe,!touch);
    await context.route('**/*',route=>{
      const r=route.request(),url=new URL(r.url());
      if(url.origin===origin&&['GET','HEAD'].includes(r.method())&&
        !['media','fetch','xhr','eventsource','websocket','ping'].includes(r.resourceType()))return route.continue();
      errors.push('unexpected '+r.method()+' '+r.resourceType()+' '+r.url());return route.abort();
    });
    const address=origin+'/spanish-rhotic.html';
    assert.equal((await page.goto(address)).status(),200);
    await page.waitForFunction(()=>document.querySelector('#sr-draft-tap')?.dataset.kind!==undefined);
    assert.deepEqual(await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[320,320]);
    assert.equal((await app(page))[0],'guide');
    await fresh(page);
    const q0=await stats(page);
    assert.deepEqual([q0.contexts,q0.starts.length],[0,0],'audio started on launch');
    if(touch)await targets(page);
    else{
      await el(page,'fallback').waitFor();
      assert.ok(await el(page,'stage').isHidden(),'noCanvas did not activate a native alternate path');
    }
    const baseline=await readonly(page);
    await point(page,'word',touch);
    assert.equal(await el(page,'trace').locator('strong[lang="es"]').first().textContent(),'pero');
    await writeTake(page,'tap',['tap','single',720],touch);
    // A prolonged contact at the same total length fails count and timing.
    // A moved repeated contact preserves count yet still fails timing alone.
    await writeTake(page,'trill',['trill','held',720],touch);
    await point(page,'contacts',touch);
    assert.deepEqual(await contactEvidence(page),[[650,686]]);
    assert.match(await el(page,'trace').textContent(),/累计接触时长36 ms/);
    await assess(page,[true,false,false,true,false],touch);
    if(touch){
      const bad=await start(page,'draft',touch);
      sameIntervals(bad.closures,[[650,686]]);
      await stop(page,bad,touch);
      assert.equal(await heard(page),0,'stopped foil was counted');
      assert.ok(!isCredit(await draftCredit(page)));
    }
    await write(page,'contacts','shifted',touch);
    assert.deepEqual(await contactEvidence(page),[[626,638],[656,668],[674,686]]);
    assert.match(await el(page,'trace').textContent(),/累计接触时长36 ms/);
    await assess(page,[true,true,false,true,false],touch);
    if(touch){
      const displaced=await start(page,'draft',touch);
      sameIntervals(displaced.closures,[[626,638],[656,668],[674,686]]);
      await stop(page,displaced,touch);
      assert.equal(await heard(page),0,'stopped timing foil was counted');
    }
    await write(page,'contacts','repeated',touch);
    await write(page,'anchor',756,touch);
    assert.deepEqual(await snapshotAnchor(page),[[60,0],[62,720]],'incorrect draft shifted the reference score');
    assert.match(await el(page,'trace').textContent(),/你的第二元音756 ms/);
    await assess(page,[true,true,true,false,false],touch);
    await write(page,'anchor',720,touch);
    await write(page,'word','tap',touch);
    await assess(page,[false,true,true,true,false],touch);
    await write(page,'word','trill',touch);
    await assess(page,pass,touch);
    assert.deepEqual(await fields(page,'receipt','first'),['retry'],'rewriting overwrote the first complete submission');
    assert.equal(await heard(page),0,'assessment fabricated playback');
    if(touch){
      const naturally=await start(page,'draft',touch);
      sameIntervals(naturally.closures,[[626,638],[650,662],[674,686]]);
      await waitAudio(page,'ended');await ended(page,naturally.id);
      assert.ok(!(await stats(page)).stops.includes(naturally.id),'natural hearing depended on stop');
      assert.equal(await heard(page),1,'natural source did not credit exactly once');
      assert.ok(isCredit(await draftCredit(page)),'natural draft not credited');
      assert.deepEqual(await fields(page,'receipt','state'),['pass'],'playback changed grading result');
      await write(page,'contacts','shifted',touch);
      assert.ok(!isCredit(await draftCredit(page)),'changed draft inherited old receipt');
      await write(page,'contacts','repeated',touch);
      const transferInterrupt=await start(page,'reference',touch);
      await act(page,'transfer',touch);
      await ended(page,transferInterrupt.id);
      assert.ok((await stats(page)).stops.includes(transferInterrupt.id),'case switch left real source open');
    }else await act(page,'transfer',touch);
    assert.equal((await app(page))[0],'transfer');
    await fresh(page);
    assert.ok(await el(page,'hint').isHidden(),'guided answer panel appeared in transfer');
    const f=fixtures.transfer;
    await writeTake(page,'trill',['trill','shifted',f.vowel],touch);
    await writeTake(page,'tap',['tap','single',f.vowel],touch);
    await assess(page,[true,true,false,true,false],touch);
    await word(page,'trill',touch);
    await write(page,'contacts','repeated',touch);
    assert.deepEqual(await contactEvidence(page),[[752,766],[780,794],[808,822]]);
    await point(page,'anchor',touch);
    assert.deepEqual(await snapshotAnchor(page),[[65,0],[64,840]],'transfer uses incorrect score anchors');
    await assess(page,pass,touch);
    if(touch){
      const reset=await start(page,'draft',touch);
      sameIntervals(reset.closures,[[752,766],[780,794],[808,822]]);
      await act(page,'reset',touch);
      await ended(page,reset.id);
      assert.ok((await stats(page)).stops.includes(reset.id),'reset left a native preview audible');
    }else await act(page,'reset',touch);
    await fresh(page);
    await act(page,'guide',touch);
    assert.deepEqual(await draft(page),[['tap','single','720'],['trill','repeated','720']],
      'transfer reset damaged the guide draft');
    const done=await stats(page),canvasTouches=done.touch.filter(x=>x==='sr-stage').length;
    if(touch){
      assert.ok(canvasTouches>=15&&done.key.length>=12&&done.starts.length===5,JSON.stringify(done));
      assert.equal(done.stops.length,4);
    }else assert.ok(done.touch.length===0&&done.key.length>=24&&done.starts.length===0&&done.contexts===0);
    assert.deepEqual(await readonly(page),baseline,'unexpected storage, media or address changes');
    assert.deepEqual(navigation,[address]);
    return{mode:touch?'touch-3D/native-select':'keyboard-noCanvas',touches:done.touch.length,canvasTouches,
      keys:done.key.length,actualSourceStarts:done.starts.length,actualSourceStops:done.stops.length,
      nativeEndedEvents:done.ends.length,witnesses:['independent category/count/timing/vowel','same summed closure foil',
        'shifted same-count foil','late vowel foil','independent cases','no persisted state']};
  }finally{await context.close();}
}

(async()=>{
  const app=await serverAt();
  let browser;
  try{
    browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
    const errors=[],results=[];
    for(const mode of [true,false])results.push(await exercise(browser,app.origin,mode,errors));
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.refused,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built,results}));
  }finally{
    try{await browser?.close();}
    finally{await new Promise(ok=>app.server.close(ok));}
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
