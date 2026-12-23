'use strict';
// M437: live native interaction and real 48 kHz source-buffer witness.
// Expected note/frame positions are separately authored; this never imports
// the product model or synthesizer to build its reference.
const A=require('node:assert/strict'),pw=require('playwright'),path=require('node:path');
const {readFile,realpath}=require('node:fs/promises'),{createServer}=require('node:http');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const serve=process.env.QA_STATIC_DIR?'static':'source';
const baseline=process.env.QA_M437_EXPECT_BASELINE==='1';
const route='/appoggiatura-time-atelier.html',port=Number(process.env.QA_PORT||0),height=568;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const modules=['/src/trill-notation-audio.js','/src/trill-notation-game.js','/src/trill-notation-model.js','/src/trill-notation.css'];
const cases={
 guide:{principal:76,marked:78,unmarked:77,first:'upper',slot:4800,n:6,cue:79,at:28800,frames:38400,width:264},
 transfer:{principal:71,marked:72,unmarked:73,first:'principal',slot:3840,n:8,cue:74,at:30720,frames:40320,width:320},
};
const keys=['upper','start','tail'];
const Q=(p,k)=>p.locator('#trn-'+k),old=(p,k)=>p.locator('#ata-'+k);
const view=p=>Q(p,'canvas'),sheet=p=>Q(p,'result');
const act=(e,how)=>how==='touch'?e.tap():e.press('Enter');
const frames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const screen=p=>p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.documentElement.scrollLeft]);
const draft=p=>Q(p,'draft').evaluate((e,keys)=>keys.map(k=>e.dataset[k]??''),keys);
const phase=p=>Q(p,'audio').getAttribute('data-state');
const volume=p=>old(p,'muted');
const right=id=>({upper:'written',start:cases[id].first,tail:'fit'});
const isolated=id=>[
 ['unmarked', ['upper','unmarked'], [false,true,true]],
 ['wrong-start', ['start',cases[id].first==='upper'?'principal':'upper'], [true,false,true]],
 ['early', ['tail','short'], [true,true,false]],
 ['late', ['tail','late'], [true,true,false]]
];
A.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
async function host(){
 const root=await realpath(process.env.QA_STATIC_DIR||process.env.QA_APP_ROOT||path.resolve(__dirname,'..'));
 const server=createServer(async(req,res)=>{
  try{
   const u=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(u==='/favicon.ico')return res.writeHead(204).end();
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const f=await realpath(path.resolve(root,'.'+u));
   if(!f.startsWith(root+path.sep))return res.writeHead(404).end();
   const bytes=await readFile(f);
   res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
 return {server,origin:'http://127.0.0.1:'+server.address().port};
}
function observe(mode){
 const log=window.__trnQA={touch:[],pointer:[],keys:[],changes:[],clicks:[],storage:[],history:[],media:[],
  contexts:[],tones:[],buffers:[],data:[],clock:[],denied:0,seq:0};
 if(mode==='noCanvas'){
  const original=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...a){
   if(this.id==='trn-canvas'){log.denied++;return null;}
   return original.apply(this,a);
  };
 }
 const id=e=>e.target.closest?.('[id]')?.id||'';
 document.addEventListener('touchstart',e=>{if(e.isTrusted)log.touch.push(id(e));},{capture:true,passive:true});
 document.addEventListener('pointerdown',e=>{if(e.isTrusted)log.pointer.push([id(e),e.pointerType]);},true);
 document.addEventListener('keydown',e=>{if(e.isTrusted)log.keys.push([id(e),e.key]);},true);
 document.addEventListener('change',e=>log.changes.push([id(e),e.target.value,e.isTrusted]),true);
 document.addEventListener('click',e=>{if(e.isTrusted)log.clicks.push([id(e),e.detail]);},true);
 for(const k of ['setItem','removeItem','clear']){
  const original=Storage.prototype[k];Storage.prototype[k]=function(...a){log.storage.push(k);return original.apply(this,a);};
 }
 for(const k of ['pushState','replaceState']){
  const original=History.prototype[k];History.prototype[k]=function(...a){log.history.push(k);return original.apply(this,a);};
 }
 const htmlPlay=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(...a){log.media.push(this.id);return htmlPlay.apply(this,a);};
 const gains=new WeakMap(),contexts=new WeakMap(),installed=new WeakSet();
 for(const name of ['AudioContext','webkitAudioContext']){
  const C=window[name];if(typeof C!=='function')continue;
  if(!installed.has(C.prototype)){
   installed.add(C.prototype);
   const gain=C.prototype.createGain;
   Object.defineProperty(C.prototype,'createGain',{configurable:true,writable:true,value:function(...a){
    const g=gain.apply(this,a),d=g.disconnect.bind(g),ctx=this,z={disconnects:[]};
    gains.set(g,z);g.disconnect=(...b)=>{const r=d(...b);z.disconnects.push([ctx.currentTime,++log.seq]);return r;};return g;
   }});
   for(const [method,bucket] of [['createBufferSource','buffers'],['createOscillator','tones'],['createConstantSource','clock']]){
    const create=C.prototype[method];if(typeof create!=='function')continue;
    Object.defineProperty(C.prototype,method,{configurable:true,writable:true,value:function(...a){
     const n=create.apply(this,a),ctx=this,connect=n.connect.bind(n),start=n.start.bind(n),stop=n.stop.bind(n),disconnect=n.disconnect.bind(n);
     let gain,r;
     n.connect=(to,...x)=>{const ret=connect(to,...x);gain=gains.get(to)??null;return ret;};
     n.start=(...x)=>{
      // Observe the exact native boundary without delaying the real start.
      const called=ctx.currentTime,before=++log.seq,ret=start(...x),b=n.buffer;
      r={when:x[0]??0,called,seq:before,args:x.length,context:contexts.get(ctx)??null,gain,
       rate:b?.sampleRate??null,frames:b?.length??null,channels:b?.numberOfChannels??null,
       stops:[],disconnects:[],ended:0};
      log[bucket].push(r);
      if(bucket==='buffers')log.data.push(b?.numberOfChannels===1?b.getChannelData(0):null);
      return ret;
     };
     n.stop=(...x)=>{
      const at=ctx.currentTime,seq=++log.seq,ret=stop(...x);
      r?.stops.push({at,when:x[0]??at,seq});return ret;
     };
     n.disconnect=(...x)=>{
      const ret=disconnect(...x);r?.disconnects.push([ctx.currentTime,++log.seq]);return ret;
     };
     n.addEventListener('ended',e=>{if(r&&e.isTrusted)r.ended++;});
     return n;
    }});
   }
  }
  window[name]=new Proxy(C,{construct(target,a,actual){
   const ctx=Reflect.construct(target,a,actual);
   contexts.set(ctx,log.contexts.length);log.contexts.push({name,rate:ctx.sampleRate});
   return ctx;
  }});
 }
}
const input=p=>p.evaluate(()=>{const {touch,pointer,keys,changes,clicks,denied}=__trnQA;return {touch,pointer,keys,changes,clicks,denied};});
const playback=p=>p.evaluate(()=>{const {tones,clock,buffers,contexts}=__trnQA;return {tones,clock,buffers,contexts};});
async function openPage(browser,origin,how,observed){
 const context=await browser.newContext({viewport:{width:320,height},hasTouch:how==='touch',reducedMotion:'reduce',serviceWorkers:'block'});
 try{
  const p=await context.newPage();p.setDefaultTimeout(7000);
  p.on('pageerror',e=>observed.errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')observed.errors.push(m.text());});
  p.on('response',r=>{if(r.status()>=400)observed.http.push([r.status(),r.url()]);});
  const requests=[];
  await context.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(modules.includes(u.pathname)||u.pathname.startsWith('/src/trill-notation'))requests.push(u.pathname);
   if(u.origin!==origin)observed.external.push(u.href);
   if(!['GET','HEAD'].includes(req.method()))observed.methods.push([req.method(),u.href]);
   if(req.resourceType()==='media'||/\.(flac|mp3|mp4|wav|ogg|opus)$/i.test(u.pathname))observed.media.push(u.href);
   return u.origin===origin&&['GET','HEAD'].includes(req.method())?r.continue():r.abort();
  });
  await p.addInitScript(observe,how);
  A.equal((await p.goto(origin+route)).status(),200);
  await p.locator('#ata-stage-shell[data-ready=true]').waitFor({state:'attached'});
  return {context,p,requests};
 }catch(e){await context.close();throw e;}
}
async function byKeyboard(p,loc,value){
 const {now,goal}=await loc.evaluate((n,text)=>({now:n.selectedIndex,goal:[...n.options].findIndex(o=>o.value===text)}),value);
 A.ok(now>=0&&goal>=0,'unknown value '+value+' for '+await loc.getAttribute('id'));
 if(now!==goal){
  const offset=(await input(p)).changes.length;
  await loc.focus();
  for(let i=0;i<Math.abs(now-goal);i++)await p.keyboard.press(now<goal?'ArrowDown':'ArrowUp');
  A.deepEqual((await input(p)).changes.slice(offset).at(-1),[await loc.getAttribute('id'),value,true],
   'selection was not a trusted native keyboard change');
 }
 A.equal(await loc.inputValue(),value);
}
async function parentState(p){
 return p.evaluate(()=>{
  const n=k=>document.getElementById('ata-'+k);
  const verdict=n('result'),score=n('draft');
  return {draft:['start','resolve','end','join','read'].map(k=>score.dataset[k]??''),arrival:n('arrival').textContent,
   scope:n('mode').value,proof:n('proof').dataset.heard,verdict:[verdict.dataset.pass??null,verdict.textContent],
   study:document.querySelector('[data-ata-study][aria-pressed=true]')?.dataset.ataStudy,
   location:location.pathname+location.search+location.hash};
 });
}
async function seedParent(p,how){
 await act(old(p,'read'),how);
 await byKeyboard(p,old(p,'station'),'divide');await act(old(p,'go'),how);
 await byKeyboard(p,old(p,'boundary'),'start');await byKeyboard(p,old(p,'tick'),'4');
 await act(old(p,'write'),how);
 await byKeyboard(p,old(p,'station'),'review');await act(old(p,'go'),how);
 A.ok(await old(p,'play-before').isEnabled());A.deepEqual((await parentState(p)).draft,['4','','','','true']);
 return parentState(p);
}
async function noDurable(p){
 A.deepEqual(await p.evaluate(()=>[__trnQA.storage,__trnQA.history,__trnQA.media,localStorage.length,sessionStorage.length]),[[],[],[],0,0]);
}
async function quietGrade(p){
 A.ok(await sheet(p).isHidden(),'a draft was graded without explicit activation');
 A.equal(await sheet(p).getAttribute('data-pass'),null,'stale verdict');
}
async function chooseCase(p,id,how){
 if(!await p.locator('[data-trn-case='+id+'][aria-pressed=true]').count())await act(p.locator('[data-trn-case='+id+']'),how);
 await frames(p);
}
async function project(p,id){
 const m=await view(p).evaluate(async (n,caseId)=>{
  const {projectTrillNotation}=await import('/src/trill-notation-game.js');
  const w=n.clientWidth,h=n.clientHeight;
  return {w,h,targets:projectTrillNotation(w,h,caseId).targets,left:n.clientLeft,top:n.clientTop};
 },id);
 A.equal(m.targets.length,7,'expected 7 projected choices');
 A.deepEqual([...new Set(m.targets.map(t=>t.field+'='+t.value))].sort(),['start=principal','start=upper','tail=fit','tail=late','tail=short','upper=unmarked','upper=written']);
 for(const a of m.targets){
  A.ok(a.w>=43.99&&a.h>=43.99,'projected target below 44px '+JSON.stringify(a));
  A.ok(a.x>=-.15&&a.y>=-.15&&a.x+a.w<=m.w+.15&&a.y+a.h<=m.h+.15,'projected target offscreen '+JSON.stringify(a));
  for(const b of m.targets)if(a!==b)A.ok(a.x+a.w<=b.x+.1||b.x+b.w<=a.x+.1||a.y+a.h<=b.y+.1||b.y+b.h<=a.y+.1,
   'overlapping projected targets '+JSON.stringify([a,b]));
 }
 return m;
}
async function bitmap(p){
 return view(p).evaluate(c=>{
  const values=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let hash=2166136261,count=0;
  for(let i=0;i<values.length;i+=16){hash=Math.imul(hash^(values[i]+(values[i+1]<<8)+(values[i+2]<<16)+(values[i+3]<<24)),16777619);count+=values[i+3]>0;}
  return [hash>>>0,count];
 });
}
async function put(p,id,k,v,how){
 const prev=await draft(p),i=keys.indexOf(k);
 if(prev[i]===v)return false;
 if(how==='touch'){
  const c=view(p);await c.scrollIntoViewIfNeeded();await frames(p);
  const {targets,left,top}=await project(p,id),a=targets.find(x=>x.field===k&&x.value===v);
  const before=await bitmap(p),n=(await input(p)).touch.length;
  A.ok(before[1]>1000,'3D canvas appears transparent');
  await c.tap({position:{x:a.x+a.w/2+left,y:a.y+a.h/2+top}});
  const after=await input(p);await frames(p);
  A.deepEqual(after.touch.slice(n),['trn-canvas']);A.deepEqual(after.pointer.at(-1),['trn-canvas','touch']);
  A.notEqual((await bitmap(p))[0],before[0],'real tap did not repaint a visible selection');
 }else await byKeyboard(p,Q(p,k),v);
 prev[i]=v;
 A.deepEqual(await draft(p),prev,'one answer wrote a second field');
 A.equal(await Q(p,k).inputValue(),v);
 await quietGrade(p);return true;
}
async function setDraft(p,id,d,how){
 for(const k of keys)await put(p,id,k,d[k],how);
}
async function grade(p,a,how){
 await act(Q(p,'check'),how);
 A.ok(await sheet(p).isVisible());A.equal(await sheet(p).getAttribute('data-pass'),String(a.every(Boolean)));
 for(const [i,k] of keys.entries())A.equal(await sheet(p).locator('[data-criterion="'+k+'"]').getAttribute('data-ok'),String(a[i]),k);
}
async function sizes(p,id,how){
 const result=[];
 for(const w of [264,320,1366]){
  await p.setViewportSize({width:w,height});await frames(p);
  A.deepEqual(await screen(p),[w,w,0],'horizontal overflow with elective open at '+w);
  const native=await Q(p,'room').evaluate(r=>[...r.querySelectorAll('summary,button,select')].filter(n=>n.getClientRects().length)
   .map(n=>{const z=n.getBoundingClientRect();return [n.id||n.dataset.trnCase,z.width,z.height];}));
  A.ok(native.length>=10,native);
  for(const [k,w,h] of native)A.ok(w>=43.99&&h>=43.99,k+' actual bounds '+w+'×'+h);
  let projectedMinimum=null;
  if(how==='touch'){
   A.ok(await view(p).isVisible());projectedMinimum=Math.min(...(await project(p,id)).targets.flatMap(t=>[t.w,t.h]));
  }else A.ok(await view(p).isHidden()&&await Q(p,'fallback').isVisible());
  result.push({width:w,nativeMinimum:Math.min(...native.flatMap(n=>n.slice(1))),projectedMinimum});
 }
 return result;
}
async function keyboardFocus(p){
 await Q(p,'open').focus();
 for(let i=1;i<=12;i++){
  await p.keyboard.press('Tab');
  if(await Q(p,'upper').evaluate(n=>n===document.activeElement)){
   const mode=await Q(p,'upper').evaluate(n=>{const s=getComputedStyle(n);return [n.matches(':focus-visible'),s.outlineStyle,parseFloat(s.outlineWidth)];});
   A.ok(mode[0]&&mode[1]!=='none'&&mode[2]>=2,JSON.stringify(mode));return i;
  }
 }
 throw Error('Tab never reached original native auxiliary control');
}
async function expectedBuffer(p,index,c,d){
 const stats=await p.evaluate(({index,c,d})=>{
  const got=__trnQA.data[index];if(!got)return null;
  const target=new Float64Array(c.frames);
  const trem=d.upper==='written'?c.marked:c.unmarked;
  const n=c.n+({short:-2,fit:0,late:2}[d.tail]);
  const notes=[];
  const voice=(m,k,length,a)=>{
   const phase=2*Math.PI*(440*2**((m-69)/12))/48000;
   for(let i=0;i<length;i++){
    const env=i<144?i/144:i>length-240?(length-i)/240:1;
    target[k+i]+=a*Math.sin(phase*i)*env;
   }
  };
  for(let i=0;i<n;i++){
   const midi=((i%2===0)===(d.start==='upper'))?trem:c.principal;
   voice(midi,c.slot*i,c.slot,.18);notes.push(midi);
  }
  voice(c.cue,c.at,9600,.12);
  let residual=0,hash=2166136261,peak=0,silence=0,finite=true;
  for(let i=0;i<target.length;i++){
   const y=got[i];finite&&=Number.isFinite(y);
   residual=Math.max(residual,Math.abs(y-target[i]));peak=Math.max(peak,Math.abs(y));
   if(i>=c.slot*n&&i<c.at)silence=Math.max(silence,Math.abs(y));
   hash=Math.imul(hash^(Math.round(y*1e7)|0),16777619);
  }
  return {residual,hash:hash>>>0,peak,finite,silence,gapFrames:Math.max(0,c.at-c.slot*n),
   overlapFrames:Math.max(0,c.slot*n-c.at),notes,cue:{midi:c.cue,at:c.at},frames:got.length};
 },{index,c,d});
 A.ok(stats?.finite&&stats.residual<1.2e-7,JSON.stringify({draft:d,stats}));
 A.ok(stats.peak>.16&&stats.peak<.33);
 A.equal(stats.frames,c.frames);if(d.tail==='short')A.equal(stats.silence,0,'early solution moved cue or failed to leave audible blank');
 return stats;
}
async function start(p,id,d,how,kind){
 const before=await playback(p),index=before.buffers.length;
 await act(Q(p,kind),how);
 await p.waitForFunction(i=>__trnQA.buffers.length>i,index);
 await p.locator('#trn-audio[data-state="playing"]').waitFor({state:'attached'});
 const after=await playback(p),r=after.buffers[index],c=cases[id];
 A.equal(after.buffers.length,index+1,'an additional source was scheduled for the authored cue');
 A.equal(after.tones.length,before.tones.length,'new pane used legacy oscillator path');
 A.deepEqual([r.rate,r.frames,r.channels,r.args],[48000,c.frames,1,1]);
 A.ok(r.when>=r.called-.033&&r.when-r.called<.25,'unexpected audio start bound '+JSON.stringify(r));
 A.equal(await Q(p,'audio').getAttribute('data-mode'),kind==='reference'?'reference':'draft');
 const facts=await expectedBuffer(p,index,c,d);
 return {index,seq:r.seq,context:r.context,liveRate:after.contexts[r.context]?.rate??null,rate:r.rate,...facts};
}
async function finished(p,b){
 await p.locator('#trn-audio[data-state="complete"]').waitFor({state:'attached',timeout:5000});
 await p.waitForFunction(i=>__trnQA.buffers[i]?.ended===1&&__trnQA.buffers[i]?.disconnects.length===1,b.index);
 const r=(await playback(p)).buffers[b.index];
 A.deepEqual([r.stops.length,r.disconnects.length,r.gain?.disconnects.length,r.ended],[0,1,1,1]);
 A.ok(r.disconnects[0][0]+.07>=r.when+r.frames/r.rate,'phantom natural completion');
 return {...b,ended:1};
}
async function cut(p,b,reason){
 await p.waitForFunction(i=>__trnQA.buffers[i]?.stops.length===1&&__trnQA.buffers[i]?.disconnects.length===1,b.index);
 const r=(await playback(p)).buffers[b.index];
 A.deepEqual([r.stops.length,r.disconnects.length,r.gain?.disconnects.length],[1,1,1]);
 A.ok(r.stops[0].when<r.when+r.frames/r.rate,'cut happened after audible completion '+JSON.stringify(r));
 A.notEqual(await phase(p),'complete','cut credited natural completion');
 return {reason,stops:1,sourceDisconnects:1,masterDisconnects:1,at:r.stops[0].when,nativeSequence:r.stops[0].seq};
}
async function playParent(p,how){
 const before=await playback(p);
 await act(old(p,'play-before'),how);
 await p.waitForFunction(n=>__trnQA.tones.length>n,before.tones.length);
 await p.locator('#ata-audio-status[data-state="playing"]').waitFor({state:'attached'});
 const z=await playback(p),tones=z.tones.slice(before.tones.length);
 A.ok(tones.length>=3,'legacy sound positive control did not really schedule tones');
 A.ok(tones.every(t=>t.stops.length===1&&t.disconnects.length===0));
 return {start:before.tones.length,count:tones.length,seq:tones[0].seq,context:tones[0].context};
}
async function live(p,how){
 const casesOut={},cuts=[];
 for(const [id,c] of Object.entries(cases)){
  await p.setViewportSize({width:c.width,height});await frames(p);
  await chooseCase(p,id,how);
  A.deepEqual(await draft(p),['','',''],'starting a new case must not autofill any answer');
  await quietGrade(p);
  A.ok(await Q(p,'play').isDisabled(),'draft audible despite missing answers');
  const d=right(id),natural=await finished(p,await start(p,id,d,how,'reference'));
  A.deepEqual(await draft(p),['','',''],'score reading or natural end wrote a draft');
  await quietGrade(p);
  await setDraft(p,id,d,how);await grade(p,[true,true,true],how);
  const correct=await start(p,id,d,how,'play');A.equal(correct.hash,natural.hash);
  await act(Q(p,'stop'),how);cuts.push(await cut(p,correct,id+'-manual'));
  const variants=[['matched',[true,true,true],correct]];
  for(const [label,[k,value],expected] of isolated(id)){
   await put(p,id,k,value,how);
   await grade(p,expected,how);
   const foil=await start(p,id,{...d,[k]:value},how,'play');
   A.notEqual(foil.hash,correct.hash,'incorrect action did not change the actual native buffer');
   A.deepEqual(foil.cue,correct.cue,'cue moved between drafts');
   const reverted=await put(p,id,k,d[k],how);A.ok(reverted);
   cuts.push(await cut(p,foil,id+'-edit-'+label));
   variants.push([label,expected,foil]);
  }
  A.deepEqual(await draft(p),keys.map(k=>d[k]));
  await grade(p,[true,true,true],how);await noDurable(p);
  casesOut[id]={viewport:c.width,reference:natural,variants,corrected:true};
 }
 let b=await start(p,'transfer',right('transfer'),how,'reference');
 await chooseCase(p,'guide',how);cuts.push(await cut(p,b,'case-switch'));
 A.deepEqual(await draft(p),['','',''],'returning to an alternate case restored an obsolete draft');
 b=await start(p,'guide',right('guide'),how,'reference');
 await act(Q(p,'open'),how);cuts.push(await cut(p,b,'close'));
 A.equal(await Q(p,'room').evaluate(n=>n.open),false);
 const n=(await playback(p)).buffers.length;
 await act(Q(p,'open'),how);await frames(p);
 A.equal((await playback(p)).buffers.length,n,'reopen auto-resumed');
 A.notEqual(await phase(p),'complete');

 b=await start(p,'guide',right('guide'),how,'reference');
 if(how==='touch')await volume(p).tap();else await volume(p).press('Space');
 A.equal(await volume(p).isChecked(),true);
 cuts.push(await cut(p,b,'shared-room-mute'));
 const m=await playback(p);
 for(const button of [Q(p,'reference'),old(p,'play-before')])if(await button.isEnabled())await act(button,how);
 await frames(p);const muted=await playback(p);
 A.deepEqual([muted.buffers.length,muted.tones.length],[m.buffers.length,m.tones.length],'a room transport bypassed mute');
 if(how==='touch')await volume(p).tap();else await volume(p).press('Space');
 A.equal(await volume(p).isChecked(),false);await frames(p);
 A.deepEqual([(await playback(p)).buffers.length,(await playback(p)).tones.length],[m.buffers.length,m.tones.length],'unmuting played automatically');

 const original=await playParent(p,how);
 b=await start(p,'guide',right('guide'),how,'reference');
 const after=(await playback(p)).tones.slice(original.start,original.start+original.count);
 A.equal(b.context,original.context,'room transports did not share a single native context');
 A.ok(after.length===original.count&&after.every(t=>t.stops.length===2&&t.stops[1].seq<b.seq&&
  t.stops[1].when<t.stops[0].when&&t.disconnects.length===1&&t.gain?.disconnects.length===1),
  'annex started before releasing original transport graph');
 const reverse=await playParent(p,how),release=await cut(p,b,'original-takes-over');
 A.ok(release.nativeSequence<reverse.seq,'legacy original started before releasing annex transport');cuts.push(release);
 await act(old(p,'stop'),how);await noDurable(p);
 return {cases:casesOut,cuts,originalDetached:after.length,backOriginalTones:reverse.count,sharedContext:true,mutedSilent:true};
}
async function test(browser,origin,how,observed){
 const {context,p,requests}=await openPage(browser,origin,how,observed);
 try{
  if(baseline){
   A.equal(await Q(p,'room').count(),0);await seedParent(p,how);await noDurable(p);
   await p.setViewportSize({width:264,height});await frames(p);
   return {mode:how,oldRoute:true,narrow:await screen(p),assets:requests};
  }
  A.equal(await Q(p,'room').evaluate(n=>n.open),false);A.equal(await Q(p,'upper').count(),0);A.deepEqual(requests,[]);
  const oldState=await seedParent(p,how);
  await p.setViewportSize({width:264,height});await frames(p);
  const beforeFit=await screen(p);
  A.deepEqual(beforeFit,[264,264,0],'closed original parent overflows at 264px');
  await p.setViewportSize({width:320,height});await frames(p);
  await act(Q(p,'open'),how);
  await p.locator('#trn-stage[data-ready=true]').waitFor({state:'visible'});
  A.equal(await Q(p,'stage').getAttribute('data-renderer'),how==='touch'?'canvas':'native');
  A.deepEqual([...new Set(requests)].sort(),modules);A.equal(requests.length,modules.length,'extra optional requests');
  A.deepEqual(await playback(p),{tones:[],clock:[],buffers:[],contexts:[]},'load or preview started audio');
  A.deepEqual(await draft(p),['','','']);await quietGrade(p);
  const layout=await sizes(p,'guide',how),tabs=how==='noCanvas'?await keyboardFocus(p):null;
  const audio=await live(p,how);
  A.deepEqual(await parentState(p),oldState,'playing optional content changed parent draft, receipt, or route');
  A.deepEqual([...new Set(requests)].sort(),modules);A.equal(requests.length,modules.length);
  await noDurable(p);
  const t=await input(p),counts={canvasTaps:t.touch.filter(x=>x==='trn-canvas').length,
   nativeWrites:t.changes.filter(([id,,trusted])=>id.startsWith('trn-')&&trusted).length,denied:t.denied,tabs};
  if(how==='touch')A.ok(counts.canvasTaps>=22&&counts.denied===0);
  else A.ok(counts.canvasTaps===0&&counts.nativeWrites>=22&&counts.denied>0&&tabs);
  return {mode:how,sourceAssets:modules,beforeFit,layout,counts,audio,closeFocusRestored:true,parentPreserved:true,noDurableWrites:true};
 }finally{await context.close();}
}
(async()=>{
 const {server,origin}=await host();let b;
 try{
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const variants=[],observed={errors:[],http:[],external:[],methods:[],media:[]};
  for(const mode of ['touch','noCanvas'])variants.push(await test(b,origin,mode,observed));
  A.deepEqual(observed,{errors:[],http:[],external:[],methods:[],media:[]});
  console.log(JSON.stringify({engine,version:b.version(),serve,baseline,variants,observed,nativeStudyOnly:true,historyOrPerformanceCertified:false}));
 }finally{try{await b?.close();}finally{await new Promise(r=>server.close(r));}}
})().catch(e=>{console.error(e);process.exitCode=1;});
