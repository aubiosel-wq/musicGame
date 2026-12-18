'use strict';
const assert=require('node:assert/strict'),{readFile}=require('node:fs/promises'),{createServer}=require('node:http'),{once}=require('node:events'),{resolve}=require('node:path');
const {chromium,webkit}=require('playwright');
const tree=resolve(process.env.QA_TREE||resolve(__dirname,'..')),name=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
const route='/jins-listening-arc.html',el=(p,id)=>p.locator('#ja-'+id),press=(p,id)=>el(p,id).press('Enter'),pick=(p,id,v)=>el(p,id).selectOption(String(v));
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,JSON.stringify([a,b,tol]));
function probe(noCanvas){
 const s=window.jinsQA={frames:[],ctx:[],osc:[],edges:0,writes:[],exiting:false,late:0,inputs:[]};
 if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
 window.addEventListener('pagehide',e=>{if(e.isTrusted)s.exiting=true;},true);
 window.addEventListener('pageshow',e=>{if(e.isTrusted)s.exiting=false;},true);
 document.addEventListener('click',e=>s.inputs.push([e.target.id,e.isTrusted]),true);
 const set=CanvasRenderingContext2D.prototype.setTransform,words=CanvasRenderingContext2D.prototype.fillText;
 CanvasRenderingContext2D.prototype.setTransform=function(){
  if(this.canvas.id==='ja-canvas'){
   const b=this.canvas.getBoundingClientRect();
   s.frames.push({w:b.width,h:b.height,labels:[],spanEdges:[]});if(s.exiting||document.hidden)s.late++;
  }
  return set.apply(this,arguments);
 };
 CanvasRenderingContext2D.prototype.fillText=function(t){
  if(this.canvas.id==='ja-canvas')s.frames.at(-1)?.labels.push(String(t));
  return words.apply(this,arguments);
 };
 const path=CanvasRenderingContext2D.prototype.beginPath,arc=CanvasRenderingContext2D.prototype.arcTo,paint=CanvasRenderingContext2D.prototype.stroke;
 let poly=[];
 CanvasRenderingContext2D.prototype.beginPath=function(){if(this.canvas.id==='ja-canvas')poly=[];return path.apply(this,arguments);};
 CanvasRenderingContext2D.prototype.arcTo=function(x,y,...v){if(this.canvas.id==='ja-canvas')poly.push([x,y]);return arc.call(this,x,y,...v);};
 CanvasRenderingContext2D.prototype.stroke=function(){
  if(this.canvas.id==='ja-canvas'&&(this.strokeStyle==='#b4d7be'||this.strokeStyle==='rgb(180, 215, 190)')&&poly.length===4){
   const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1]);s.frames.at(-1)?.spanEdges.push([(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2]);
  }
  return paint.apply(this,arguments);
 };
 const C=window.AudioContext||window.webkitAudioContext;
 for(const k of ['AudioContext','webkitAudioContext'])if(typeof window[k]==='function')window[k]=new Proxy(window[k],{construct(f,args,n){
  const c=Reflect.construct(f,args,n);s.ctx.push(c);return c;
 }});
 const ctxProto=typeof BaseAudioContext==='function'?BaseAudioContext.prototype:C.prototype;
 const cre=ctxProto.createOscillator,setf=AudioParam.prototype.setValueAtTime,waves=new WeakMap(),data=new WeakMap();
 ctxProto.createOscillator=function(){
  const x=cre.apply(this,arguments);if(this instanceof C){const o={freq:[],stops:[]};waves.set(x,o);data.set(x.frequency,o); }return x;
 };
 AudioParam.prototype.setValueAtTime=function(v,t){
  const rr=setf.apply(this,arguments);data.get(this)?.freq.push([v,t]);return rr;
 };
 const connect=AudioNode.prototype.connect,disc=AudioNode.prototype.disconnect,edges=new WeakMap();
 AudioNode.prototype.connect=function(){
  const rr=connect.apply(this,arguments);if(this.context instanceof C){edges.set(this,(edges.get(this)||0)+1);s.edges++;}return rr;
 };
 AudioNode.prototype.disconnect=function(){
  const rr=disc.apply(this,arguments);if(!arguments.length&&edges.has(this)){s.edges-=edges.get(this);edges.set(this,0);}return rr;
 };
 const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
 OscillatorNode.prototype.start=function(at){
  const rr=start.apply(this,arguments),o=waves.get(this);if(o){o.at=at;s.osc.push(o);}return rr;
 };
 OscillatorNode.prototype.stop=function(at){
  const rr=stop.apply(this,arguments),o=waves.get(this);if(o)o.stops.push(at);return rr;
 };
 const store=Storage.prototype.setItem;
 Storage.prototype.setItem=function(k){if(k!=='__jinsQAExit')s.writes.push(k);return store.apply(this,arguments);};
}
(async()=>{
 const database=require('./jins-original-design.json');
 const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',webp:'image/webp',json:'application/json'};
 const srv=createServer(async(req,res)=>{
  const local=new URL(req.url,'http://127.0.0.1').pathname,f=resolve(tree,'.'+local),ext=f.split('.').at(-1);
  if(!f.startsWith(tree+'/')||req.method!=='GET'||!types[ext])return void res.writeHead(404).end();
  try{const v=await readFile(f);res.writeHead(200,{'content-type':types[ext]+';charset=utf-8'}).end(v);}catch{res.writeHead(404).end();}
 });
 srv.listen(0,'127.0.0.1');await once(srv,'listening');const host='http://127.0.0.1:'+srv.address().port;
 let browser;
 try{
  browser=await(name==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}));
  async function open(w,{noCanvas=false,rng}={}){
   const c=await browser.newContext({viewport:{width:w,height:655},hasTouch:true,isMobile:name==='chromium',reducedMotion:'reduce'});
   const p=await c.newPage();p.setDefaultTimeout(6500);const obs={external:[],media:[],err:[]};
   p.on('pageerror',e=>obs.err.push(e.message));p.on('request',q=>{if(/\.(flac|wav|mp3|ogg)(\?|$)/i.test(q.url()))obs.media.push(q.url());});
   await p.route(/^https?:\/\//,r=>{if(r.request().url().startsWith(host+'/'))return r.continue();obs.external.push(r.request().url());return r.abort();});
   await p.addInitScript(probe,noCanvas);
   // Optional deterministic native fixture for crossing both hidden octaves;
   // never alter/reference frequencies, candidate audio, or layout.
   if(rng)await p.addInitScript(list=>{const original=Math.random;let i=0;Math.random=()=>i<list.length?list[i++]:original();},rng);
   await p.goto(host+route);await p.waitForFunction(()=>document.querySelector('#ja-slot')?.options.length===12);
   return {p,c,obs};
  }
  const clean=o=>assert.deepEqual(o,{external:[],media:[],err:[]});
  const read=p=>p.evaluate(()=>({frames:jinsQA.frames,ctx:jinsQA.ctx.length,edges:jinsQA.edges,notes:jinsQA.osc,late:jinsQA.late,writes:jinsQA.writes,
   title:document.querySelector('#ja-title').textContent,info:document.querySelector('#ja-info').textContent,expanded:document.querySelector('#ja-reveal').open,
   evidence:document.querySelector('#ja-evidence').textContent,refStatus:document.querySelector('#ja-audio').textContent}));
  async function begin(p,key){
   const n=(await read(p)).notes.length;
   await press(p,key);await p.waitForFunction(()=>document.querySelector('#ja-audio').textContent.includes('正在试听'),undefined,{timeout:5500});
   const x=await read(p);assert.ok(x.notes.length>n&&x.edges>0);assert.equal(x.ctx,1);
   assert.ok(await p.evaluate(id=>jinsQA.inputs.some(x=>x[0]===id&&x[1]),'ja-'+key));
   assert.equal(await el(p,'stop').isEnabled(),true,'stop needs actual enabled accessibility semantics');
   return x.notes.slice(n);
  }
  async function stop(p,key,notes){
   await el(p,'stop').focus();await p.keyboard.press('Escape');
   const s=await read(p);assert.equal(s.edges,0);
   assert.ok(s.notes.slice(-notes.length).every(n=>n.stops.length===2));
   assert.equal(await p.evaluate(()=>document.activeElement.id),'ja-'+key);return s;
  }
  async function guide(p){
   for(const [i,plan] of database.guided.entries()){
    if(i)await press(p,'next');
    assert.match((await read(p)).title,/导练/);
    await pick(p,'slot',plan.neutralEvidence[0]);await el(p,'repair-cents').fill(String(database.templates[plan.family].neutralCents));
    await press(p,'repair-apply');
    await pick(p,'return-slot',plan.returnTick);await pick(p,'return-pitch',database.templates[plan.family].tonicCents);await press(p,'return-apply');
    await pick(p,'choice',plan.family.toLowerCase());await press(p,'grade');
    assert.equal(await el(p,'result').getAttribute('data-pass'),'true');
   }
   await press(p,'transfer');
   assert.equal(await el(p,'transfer').getAttribute('aria-pressed'),'true');
  }
  const sealed=frames=>{
   assert.ok(frames.length>0);
   for(const f of frames){
    assert.ok(f.labels.some(t=>t.includes('不显示原型')),JSON.stringify(f.labels));
    assert.ok(!f.labels.some(t=>/^(?:修|归|修归|\d+)$/.test(t)),JSON.stringify(f.labels));
   }
  };
  const log=x=>{if(process.env.QA_VERBOSE)console.error(x);};
  const keyPass=[];
  for(const rng of [[.2,.8],[.8,.2]]){
   log('guided unlock/crossed axis '+rng.join('/'));
   const {p,c,obs}=await open(390,{rng});await guide(p);
   if(process.env.QA_NUMERIC)assert.deepEqual(await el(p,'repair-cents').evaluate(x=>[x.min,x.max,x.step,x.inputMode]),['250','450','1','numeric']);
   const blank=await read(p);
   assert.equal(blank.evidence,'');assert.equal(blank.expanded,false);assert.doesNotMatch(blank.title+' '+blank.info,/Rast|Bayati|F3|F4|330|356/i);
   assert.deepEqual(blank.writes,[]);assert.equal(blank.ctx,0);assert.equal(blank.notes.length,0);
   await press(p,'edit-open');await pick(p,'slot',4);await el(p,'repair-cents').fill('343');await press(p,'repair-apply');
   await pick(p,'return-slot',5);await pick(p,'return-pitch',204);await press(p,'return-apply');
   assert.ok((await read(p)).frames.at(-1).labels.includes('修'));
   log('forced reveal while original is actually sounding');
   await p.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});assert.ok(await el(p,'canvas').isHidden());
   const before=await read(p),one=await begin(p,'reference'),first=one[2].at;
   await p.waitForFunction(t=>jinsQA.ctx[0].currentTime>=t+.08,first,{timeout:5000});
   await p.setViewportSize({width:420,height:680});
   assert.equal((await read(p)).frames.length,before.frames.length);
   await p.emulateMedia({forcedColors:'none',reducedMotion:'reduce'});
   await p.waitForFunction(n=>jinsQA.frames.length>n,before.frames.length);
   const live=(await read(p)).frames.length;
   await p.setViewportSize({width:390,height:655});
   await p.waitForFunction(n=>jinsQA.frames.length>n,live);
   const sealedLive=await read(p);sealed(sealedLive.frames.slice(before.frames.length));
   assert.equal(sealedLive.evidence,'');assert.equal(sealedLive.expanded,false);
   const oneFreq=one.slice(2,5).map(a=>a.freq[0][0]);
   await stop(p,'reference',one);
   const restored=await read(p);assert.ok(restored.frames.at(-1).labels.includes('修'));
   await pick(p,'span-first',4);
   const end=await el(p,'span-last').inputValue();
   if(process.env.QA_SPAN_FIXED)assert.equal(end,'6');
   const own=await begin(p,'span-audio'),o=own[0].at;
   if(process.env.QA_SPAN_FIXED){
    assert.equal(own.length,6);
    const relative=own.map(n=>[n.at-o,n.stops[0]-o]);
    for(const a of relative.slice(0,3)){near(a[0],0);near(a[1],.42);}
    for(const a of relative.slice(3)){near(a[0],.42);near(a[1],.84);}
   }
   await stop(p,'span-audio',own);
   log('exact adjacent tail and next reference');
   await pick(p,'span-last',12);
   const tailDraw=(await read(p)).frames.at(-1);
   assert.equal(tailDraw.spanEdges.length,2,JSON.stringify(tailDraw));
   const expectedTail=await p.evaluate(async()=>{
    const {projectJinsControls}=await import('/src/jins-listening-arc-scene.js'),b=document.querySelector('#ja-canvas').getBoundingClientRect();
    return projectJinsControls(b.width,b.height,{phase:'draft',spanFrom:10,spanTo:12}).slots.slice(10).map(x=>[x.x,x.y]);
   });
   for(const [i,[x,y]] of tailDraw.spanEdges.entries()){near(x,expectedTail[i][0]);near(y,expectedTail[i][1]);}
   await pick(p,'return-slot',10);await pick(p,'return-pitch',204);await press(p,'return-apply');
   const fromFinal=await el(p,'span-first').inputValue(),endFinal=await el(p,'span-last').inputValue();
   assert.deepEqual([fromFinal,endFinal],['10','12']);
   assert.equal(await el(p,'span-first').locator('option[value="11"]').count(),0);
   const last=await begin(p,'span-audio');
   assert.equal(last.length,3);
   for(const n of last)near(n.stops[0]-n.at,.84);
   await stop(p,'span-audio',last);
   await press(p,'next');
   const beforeNext=await read(p);assert.equal(beforeNext.edges,0);assert.equal(beforeNext.ctx,1);
   const two=await begin(p,'reference'),twoFreq=two.slice(2,5).map(a=>a.freq[0][0]);
   assert.equal(one.length,29);assert.equal(two.length,29);
   assert.deepEqual(oneFreq,twoFreq,'unseen family must not determine absolute register at the common first interval');
   const permitted=[database.axisHz.F3,database.axisHz.F4].map(h=>h*2**(498/1200));
   assert.ok(permitted.some(h=>Math.abs(h-oneFreq[0])<.001));
   near(oneFreq[0],permitted[rng[1]<.5?0:1],.001);
   assert.notEqual(one[5].freq[0][0],two[5].freq[0][0]);
   await p.evaluate(n=>addEventListener('pagehide',evt=>sessionStorage.setItem('__jinsQAExit',JSON.stringify({trusted:evt.isTrusted,persisted:evt.persisted,
    zero:jinsQA.edges,late:jinsQA.late,retired:jinsQA.osc.slice(-n).every(a=>a.stops.length===2),writes:jinsQA.writes})),{once:true}),two.length);
   await p.locator('.ja-bar a').first().click();await p.waitForURL(host+'/index.html');
   const terminal=await p.evaluate(()=>{const k='__jinsQAExit',x=JSON.parse(sessionStorage.getItem(k));sessionStorage.removeItem(k);return x;});
   assert.deepEqual([terminal?.trusted,terminal?.zero,terminal?.late,terminal?.retired],[true,0,0,true]);assert.deepEqual(terminal.writes,[]);
   clean(obs);keyPass.push({rng,commonFirstNativeHz:oneFreq[0],differingSecondNativeHz:[one[5].freq[0][0],two[5].freq[0][0]],sealedFramesWhileOriginal:sealedLive.frames.slice(before.frames.length).length,
    restoreWidth:[sealedLive.frames.at(-2).w,sealedLive.frames.at(-1).w],exactOwnSpanEnd:end,exactOwnSpanTones:own.length,endSpan:{from:fromFinal,to:endFinal,highlightedSlots:[10,11],actualSeconds:last[0].stops[0]-last[0].at},terminal});
   await c.close();
  }
  const nc=await open(320,{noCanvas:true});
  assert.ok(await el(nc.p,'fallback').isVisible());
  await nc.p.keyboard.press('Tab');await nc.p.keyboard.press('Enter');
  assert.equal(await nc.p.evaluate(()=>document.activeElement.id),'ja-editor');
  await el(nc.p,'reveal').locator('summary').press('Enter');
  await nc.p.waitForFunction(()=>document.querySelector('#ja-evidence').textContent.includes('音分'));
  assert.ok((await read(nc.p)).evidence.includes('356 音分'));
  assert.equal((await read(nc.p)).ctx,0);clean(nc.obs);await nc.c.close();
  console.log(JSON.stringify({engine:name,version:browser.version(),keyPass,nativeNoCanvasOptIn:true},null,2));
 }finally{await browser?.close();await new Promise(done=>srv.close(done));}
})().catch(e=>{console.error(e);process.exitCode=1;});
