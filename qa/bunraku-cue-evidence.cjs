'use strict';

// Independent playback and input witness. The score, envelopes and expectations below
// are the authored acceptance contract, not imports from the production model or scene.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFile,realpath}=require('node:fs/promises');
const {resolve,extname,sep}=require('node:path');
const playwright=require('playwright');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||0);
const built=Boolean(process.env.QA_STATIC_DIR);
assert.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg',
 '.webp':'image/webp','.woff2':'font/woff2','.json':'application/json'};
const $=(p,id)=>p.locator('#br-'+id);
const stage=p=>p.locator('canvas#br-stage');
const axes=['role','placement','provenance'],blank=['','',''];
const offers={role:['before-narration','carry-story','before-character'],placement:['a','b'],
 provenance:['documented-role','role-only','recording-identified']};
const correct={guide:['before-narration','a','documented-role'],transfer:['carry-story','b','role-only']};
const poll={polling:20,timeout:9500},RATE=48000;
const docs=[
 'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc26/shamisen/shikumi3.html',
 'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc21/himotoku/d9/2b.html',
 'https://koizumi.geidai.ac.jp/db/opentape/or033904/',
];
const score={
 guide:{frames:124800,character:110400,narrator:[['opening',52800,67200,223]],a:[24000,43200],b:[72000,91200]},
 transfer:{frames:153600,staleEnd:46080,narrator:[['previous',28800,55680,186],['next',124800,144000,264]],a:[48000,67200],b:[105600,124800]},
};
async function serve(){
 const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
 const server=createServer(async(req,res)=>{
  try{
   const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname),type=mime[extname(path)];
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   if(path==='/favicon.ico')return res.writeHead(204).end();
   if(!type)return res.writeHead(404).end();
   const file=await realpath(resolve(root,'.'+path));
   if(!file.startsWith(root+sep))return res.writeHead(404).end();
   const body=await readFile(file);
   res.writeHead(200,{'Content-Type':type,'Content-Length':body.length,'Cache-Control':'no-store'});
   res.end(req.method==='HEAD'?undefined:body);
  }catch{
   if(!res.headersSent)res.writeHead(404);
   res.end();
  }
 });
 await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
 return {origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise((yes,no)=>server.close(e=>e?no(e):yes()))};
}
function observe(noCanvas){
 const log=window.brQA={touch:[],click:[],keys:[],contexts:0,starts:[],stops:[],ends:[]};
 if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
 const owner=e=>(e.target.closest('button,input')||e.target).id;
 document.addEventListener('pointerdown',e=>{
  if(e.isTrusted&&e.pointerType==='touch')log.touch.push(owner(e));
 },true);
 document.addEventListener('click',e=>{if(e.isTrusted)log.click.push(owner(e));},true);
 document.addEventListener('keydown',e=>{if(e.isTrusted)log.keys.push([e.key,e.code,owner(e)]);},true);
 for(const key of ['AudioContext','webkitAudioContext']){
  const Native=window[key];
  if(Native)window[key]=class extends Native{constructor(...args){super(...args);log.contexts++;}};
 }
 const proto=AudioBufferSourceNode.prototype,{start,stop}=proto,records=new WeakMap();
 proto.start=function(...args){
  const value=start.apply(this,args),buffer=this.buffer,id=log.starts.length;
  records.set(this,id);
  log.starts.push({id,args,rate:buffer?.sampleRate??0,channels:buffer?.numberOfChannels??0,
   frames:buffer?.length??0,context:this.context,pcm:buffer?.getChannelData(0).slice()??null});
  this.addEventListener('ended',e=>log.ends.push({id,trusted:e.isTrusted,state:this.context.state}),{once:true});
  return value;
 };
 proto.stop=function(...args){
  const value=stop.apply(this,args);
  if(records.has(this))log.stops.push(records.get(this));
  return value;
 };
}
const counts=p=>p.evaluate(()=>{
 const l=brQA;
 return {touch:l.touch.length,click:l.click.length,keys:l.keys.length,starts:l.starts.length,
  stops:l.stops.length,contexts:l.contexts};
});
async function run(browser,app,noCanvas,task){
 const c=await browser.newContext({viewport:{width:320,height:760},hasTouch:!noCanvas,
  reducedMotion:'reduce',serviceWorkers:'block'});
 try{
  const p=await c.newPage(),faults=[];
  p.setDefaultTimeout(7000);
  p.on('pageerror',e=>faults.push(e.message));
  p.on('console',m=>{if(m.type()==='error')faults.push('console: '+m.text());});
  p.on('response',r=>{if(r.status()>=400)faults.push(r.status()+' '+r.url());});
  await c.route('**/*',r=>{
   const req=r.request();
   if(['GET','HEAD'].includes(req.method())&&new URL(req.url()).origin===app.origin)return r.continue();
   faults.push('outside request '+req.method());return r.abort();
  });
  await p.addInitScript(observe,noCanvas);
  assert.equal((await p.goto(app.origin+'/bunraku-cue-evidence.html')).status(),200);
  await p.waitForFunction(()=>document.querySelector('#br-app')?.dataset.case==='guide'
   &&document.querySelector('#br-choice-role-before-narration'),null,poll);
  await width(p,320);
  assert.equal(await stage(p).isVisible(),!noCanvas);
  assert.equal(await $(p,'fallback').isVisible(),noCanvas);
  const r=await task(p);
  assert.deepEqual(faults,[],'page/network faults');
  return r;
 }finally{await c.close();}
}
async function width(p,w){
 assert.deepEqual(await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[w,w],'no horizontal overflow');
}
async function state(p){
 return p.evaluate(keys=>{
  const $=id=>document.getElementById('br-'+id);
  const a=$('app').dataset, r=$('receipt').dataset, q=$('audio').dataset;
  return {caseId:a.case,station:a.station,draft:keys.map(k=>a[k]??''),
   grade:{state:r.state,first:r.first??'',axes:keys.map(k=>$('grade-'+k).dataset.correct??'')},
   audio:{state:q.state,scope:q.scope??'',reference:q.heardReference,draft:q.heardDraft,narrator:q.heardNarrator,cue:q.heardCue}};
 },axes);
}
async function activate(p,mode,id,{focus=true,key='Enter'}={}){
 const n=$(p,id),box=await n.boundingBox(),old=await counts(p),domId='br-'+id;
 assert.ok(box&&box.width>=44&&box.height>=44,id+' is clipped/undersized');
 assert.ok(await n.evaluate(e=>['BUTTON','INPUT'].includes(e.tagName)),id+' is not native control');
 if(mode==='canvas'){
  await n.tap();
  assert.deepEqual(await p.evaluate(o=>[brQA.touch.slice(o.touch),brQA.click.slice(o.click)],old),
   [[domId],[domId]],'trusted touch '+id);
 }else{
  await n.press(key);
  assert.deepEqual(await p.evaluate(o=>[brQA.keys.slice(o.keys),brQA.click.slice(o.click)],old),
   [[[key==='Space'?' ':key,key,domId]],[domId]],'trusted key '+id);
  if(focus)assert.ok(await n.evaluate(e=>e===document.activeElement),'focus lost after '+id);
 }
}
async function geometry(p,field){
 const ids=axes.map(x=>'station-'+x).concat(offers[field].map(x=>'choice-'+field+'-'+x));
 await p.waitForFunction(ids=>{
  const c=document.querySelector('canvas#br-stage');
  try{const a=JSON.parse(c.dataset.targets||'[]');return a.length===ids.length&&
   ids.every(id=>a.some(t=>t.id===id));}catch{return false;}
 },ids,poll);
 const q=await stage(p).evaluate(c=>{
  const r=c.getBoundingClientRect(),g=c.getContext('2d');
  let pixels=0;for(const x of [.12,.29,.51,.72,.9])for(const y of [.12,.29,.51,.72,.9])
   if(g.getImageData(Math.floor(x*c.width),Math.floor(y*c.height),1,1).data[3])pixels++;
  return {w:r.width,h:r.height,targets:JSON.parse(c.dataset.targets),pixels};
 });
 assert.ok(q.pixels>=8,'stage did not paint');
 assert.deepEqual(q.targets.map(t=>t.id).sort(),ids.sort());
 q.targets.forEach((a,i)=>{
  assert.deepEqual(Object.keys(a).sort(),['h','id','w','x','y']);
  assert.ok([a.x,a.y,a.w,a.h].every(Number.isFinite)&&a.w>=44&&a.h>=44&&a.x>=-.5&&a.y>=-.5&&
   a.x+a.w<=q.w+.5&&a.y+a.h<=q.h+.5,'clipped/undersized target '+JSON.stringify(a));
  for(const b of q.targets.slice(0,i))
   assert.ok(a.x+a.w<=b.x+.001||b.x+b.w<=a.x+.001||a.y+a.h<=b.y+.001||b.y+b.h<=a.y+.001,
    'overlapping proof targets '+a.id+' '+b.id);
 });
 return q;
}
async function touch(p,name,nearEdge=false){
 const c=stage(p),q=await geometry(p,(await state(p)).station),t=q.targets.find(t=>t.id===name);
 assert.ok(t,name+' unavailable');
 const before=await counts(p);
 await c.tap({position:{x:t.x+(nearEdge?4:t.w/2),y:t.y+t.h/2}});
 assert.deepEqual(await p.evaluate(o=>[brQA.touch.slice(o.touch),brQA.click.slice(o.click)],before),
  [['br-stage'],['br-stage']],'trusted projected action '+name);
}
async function beforeSubmit(p,caseId,unfilled=false){
 const q=await state(p);
 assert.equal(q.caseId,caseId);
 assert.equal(q.grade.state,'idle');
 assert.deepEqual(q.grade.axes,blank);
 assert.ok(await $(p,'result').isHidden(),'pre-submit score/answer leak');
 assert.equal(await p.locator('#br-trace li[data-actor]').count(),0,'hidden pre-submit trace prepopulated');
 assert.equal(await $(p,'hint').isHidden(),caseId==='transfer');
 if(unfilled){
  assert.deepEqual(q.draft,blank);
  assert.equal(q.grade.first,'');
  assert.deepEqual([q.audio.reference,q.audio.draft,q.audio.narrator,q.audio.cue],['0','0','0','0']);
  for(const id of ['assess','play-draft','play-narrator','play-cue','stop'])assert.ok(await $(p,id).isDisabled(),'freshly enabled '+id);
 }
}
async function route(p,mode,field){
 const old=await state(p);
 if(field===old.station)return false;
 if(mode==='canvas')await touch(p,'station-'+field);
 else await activate(p,mode,'station-'+field);
 const after=await state(p);assert.equal(after.station,field);
 assert.deepEqual(after.draft,old.draft,'browsing wrote draft');
 assert.deepEqual(after.grade,old.grade,'browsing rewrote grade');
 return true;
}
async function choose(p,mode,field,id){
 await route(p,mode,field);
 const old=await state(p),i=axes.indexOf(field);
 if(mode==='canvas')await touch(p,'choice-'+field+'-'+id,true);
 else await activate(p,mode,'choice-'+field+'-'+id);
 const after=await state(p);
 assert.deepEqual(after.draft,old.draft.map((x,j)=>i===j?id:x),'choice edited another axis');
 if(old.draft[i]!==id){
  assert.equal(after.grade.first,old.grade.first,'editing rewrote the first grade');
  await beforeSubmit(p,old.caseId);
 }
}
async function write(p,mode,d){for(let i=0;i<axes.length;i++)if(d[i]!==null)await choose(p,mode,axes[i],d[i]);}
async function grade(p,mode,values,first){
 const old=await state(p),starts=(await counts(p)).starts;
 await activate(p,mode,'assess',{focus:false});
 const q=await state(p);
 assert.equal(q.grade.state,values.every(Boolean)?'pass':'retry');
 assert.equal(q.grade.first,first);
 assert.deepEqual(q.grade.axes,values.map(x=>x?'1':'0'));
 assert.deepEqual(q.draft,old.draft);
 assert.ok(await $(p,'result').isVisible());
 assert.equal((await counts(p)).starts,starts,'grading auto-played a clip');
}
async function begin(p,mode,scope){
 const old=await counts(p),before=await state(p);
 await activate(p,mode,'play-'+scope,{focus:false});
 await p.waitForFunction(n=>brQA.starts.length>n,old.starts,poll);
 assert.equal((await counts(p)).starts,old.starts+1,'one gesture must schedule exactly one real PCM buffer');
 const after=await state(p);
 assert.deepEqual([after.audio.state,after.audio.scope],['playing',scope]);
 assert.deepEqual(after.grade,before.grade,'audition changed grade');
 return old.starts;
}
async function complete(p,id,scope){
 await p.waitForFunction(({id,scope})=>brQA.ends.some(x=>x.id===id&&x.trusted)&&
  document.getElementById('br-audio').dataset.state==='ended'&&
  document.getElementById('br-audio').dataset.scope===scope,{id,scope},poll);
 assert.equal((await state(p)).audio[scope],'1','owned natural completion did not earn correct receipt');
 assert.ok(await $(p,'stop').isDisabled(),'completed sound still owns Stop');
 const evidence=await p.evaluate(i=>({ended:brQA.ends.filter(x=>x.id===i),stopped:brQA.stops.includes(i)}),id);
 assert.deepEqual(evidence,{ended:[{id,trusted:true,state:'running'}],stopped:false});
}
async function stop(p,mode,id,scope,late=false){
 await activate(p,mode,'stop',{focus:false});
 await interrupted(p,id,scope,late);
}
async function interrupted(p,id,scope,late=false){
 // WebKit need not dispatch ended for a disconnected source stopped before its
 // scheduled onset. Require actual stop and absence of credit, not that event.
 await p.waitForFunction(i=>brQA.stops.includes(i),id,poll);
 if(late)await p.waitForFunction(i=>{
  const s=brQA.starts[i];return s.context.currentTime>s.args[0]+s.frames/s.rate+.06;
 },id,poll);
 const flags=(await state(p)).audio;
 assert.equal(flags[scope],'0','stopped/replaced buffer earned a receipt');
 assert.ok(!['starting','playing'].includes(flags.state),'canceled source still owns audio transport');
}
function oracle(caseId,placement,scope){
 const k=score[caseId],windows={narrator:k.narrator.map(([,start,end])=>[start,end]),cue:placement?[k[placement]]:[]};
 const items=k.narrator.map(([marker,start,end,hz])=>({track:'narrator',marker,start,end,hz}));
 if(placement)items.push({track:'cue',marker:'pluck',start:k[placement][0],end:k[placement][1],hz:410});
 return {frames:k.frames,windows,items:items.filter(x=>['reference','draft'].includes(scope)||scope===x.track)};
}
async function trace(p,caseId,placement){
 const rows=await p.locator('#br-trace li[data-actor]').evaluateAll(a=>a.map(e=>
  [e.dataset.actor,e.getAttribute('data-windows')?.split(',').filter(Boolean).map(s=>s.split(':').map(Number))??null]));
 assert.equal(rows.length,2,'both narrator and cue rows must be present');
 assert.equal(new Set(rows.map(([actor])=>actor)).size,2);
 assert.deepEqual(Object.fromEntries(rows),oracle(caseId,placement,'draft').windows,'post-submit trace differs from actual authored windows');
 assert.equal(await $(p,'result').getAttribute('data-duration-frames'),String(score[caseId].frames));
 assert.equal(await $(p,'result').getAttribute('data-placement'),placement);
}
async function pcm(p,id,caseId,placement,scope){
 const {items,frames,windows}=oracle(caseId,placement,scope);
 const actual=await p.evaluate(({id,items,frames})=>{
  const r=brQA.starts[id];
  if(!r?.pcm)return null;
  const spec={narrator:{gain:.075,rise:960,fall:1440,partials:[[1,1],[1.33,.22]]},
   cue:{gain:.12,rise:240,fall:19200,partials:[[1,1],[1.58,.31],[2.46,.16]]}};
  const out=new Float64Array(frames);
  // Independently evaluate every authored half-open window, without model imports.
  for(const {track,start,end,hz} of items){
   const a=spec[track];
   for(let i=start;i<end;i++){
    const n=i-start,e=Math.min(1,n/a.rise,(end-1-i)/a.fall),ph=2*Math.PI*hz*n/48000;
    out[i]+=e*a.gain*a.partials.reduce((sum,[m,w])=>sum+w*Math.sin(m*ph),0);
   }
  }
  let max=0,peak=0,nonFinite=0,where=0,nonzero=0,outsideSupport=0;
  r.pcm.forEach((x,i)=>{
   if(!Number.isFinite(x))nonFinite++;
   const d=Math.abs(x-out[i]);if(d>max){max=d;where=i;}
   peak=Math.max(peak,Math.abs(x));
   if(x!==0){nonzero++;if(!items.some(w=>w.start<=i&&i<w.end))outsideSupport++;}
  });
  return {frames:r.frames,rate:r.rate,channels:r.channels,nonFinite,peak,max,where,nonzero,outsideSupport,args:r.args};
 },{id,items,frames});
 assert.ok(actual,'native source lacked PCM');
 assert.deepEqual([actual.frames,actual.rate,actual.channels,actual.nonFinite,actual.outsideSupport],[frames,RATE,1,0,0]);
 assert.ok(actual.args.length===1&&Number.isFinite(actual.args[0]),'not one simple scheduled native buffer');
 assert.ok(actual.peak>.035&&actual.peak<.7&&Number.isFinite(actual.max)&&actual.max<1.25e-7,
  'native PCM differs at authored frame '+JSON.stringify({scope,caseId,placement,actual}));
 return {id,caseId,scope,placement,windows,...actual};
}
async function diff(p,a,b,fromA,fromB,frames){
 const result=await p.evaluate(({a,b,fromA,fromB,frames})=>{
  const x=brQA.starts[a].pcm,y=brQA.starts[b].pcm;
  if(fromA<0||fromB<0||frames<=0||fromA+frames>x.length||fromB+frames>y.length)return null;
  const u=new Uint32Array(x.buffer,x.byteOffset,x.length),v=new Uint32Array(y.buffer,y.byteOffset,y.length);
  let changes=0,max=0,nonzero=0;
  for(let i=0;i<frames;i++){
   if(x[fromA+i]!==0)nonzero++;
   if(u[fromA+i]!==v[fromB+i]){changes++;max=Math.max(max,Math.abs(x[fromA+i]-y[fromB+i]));}
  }
  return {frames,changes,max,nonzero};
 },{a,b,fromA,fromB,frames});
 assert.ok(result,'comparison window lies outside independently captured frames');
 return result;
}
async function audible(p,mode,caseId,placement,scope,raw,{natural=false,late=false}={}){
 const id=await begin(p,mode,scope);
 if(natural)await complete(p,id,scope);else await stop(p,mode,id,scope,late);
 raw.push(await pcm(p,id,caseId,placement,scope));
 return id;
}
function report(raw){
 return {raw,checkedSamples:raw.reduce((sum,row)=>sum+row.frames,0),maxPcmResidual:Math.max(...raw.map(row=>row.max))};
}
async function langAndSources(p){
 const evidence=await p.evaluate(()=>{
  const tokens=/愁ワリ三重|ソナエ|オクリ|マクラ|三重|義太夫節/g;
  const exact=/^(愁ワリ三重|ソナエ|オクリ|マクラ|三重|義太夫節)$/;
  const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  const records=[];
  while(w.nextNode()){
   const text=w.currentNode;const m=[...text.textContent.matchAll(tokens)];
   if(!m.length)continue;
   for(const [term] of m){
    const el=text.parentElement,actual=el.closest('[lang]');
    records.push({term,lang:actual?.lang??'',span:actual?.localName??'',isExact:exact.test(actual?.textContent??''),
      surrounding:actual?.parentElement?.closest('[lang]')?.lang??''});
   }
  }
  const links=Array.from(document.querySelectorAll('a[href]')).map(el=>el.getAttribute('href')).filter(h=>/^https?:/.test(h));
  const card=document.getElementById('br-source-text')?.textContent??'';
  const receipt=document.getElementById('br-receipt');
  return {records,links,card,rootLang:document.documentElement.lang,
    live:[document.getElementById('br-audio')?.getAttribute('role'),receipt?.querySelector('#br-feedback')?.getAttribute('role')],
    media:document.querySelectorAll('audio,video,iframe,object,embed').length};
 });
 assert.equal(evidence.rootLang,'zh-CN');
 assert.equal(evidence.media,0,'institutional sources must stay link-only');
 assert.deepEqual(evidence.live,['status','status']);
 if((await state(p)).caseId==='transfer'){
  assert.match(evidence.card,/or033904.*副题.*愁ワリ三重.*オクリ.*分类笔记.*并非.*条目题名.*录音日期存疑/u,
   'actual archive UI conflates the named title and its classified memo');
 }else assert.match(evidence.card,/ソナエ.*マクラ/u,'opening guide did not contrast the actual documented terms');
 for(const href of docs)assert.ok(evidence.links.includes(href),'missing source link '+href);
 assert.ok(evidence.records.length>=5);
 assert.ok(evidence.records.every(r=>r.lang==='ja'&&r.span==='span'&&r.isExact&&r.surrounding==='zh-CN'),
  'Japanese term missing exact lang=ja or labels swallow surrounding Chinese '+JSON.stringify(evidence.records));
 return {terms:evidence.records.length,sources:docs.length,mediaElements:evidence.media};
}
async function canvasFlow(p){
 const mode='canvas',g='guide',raw=[];
 await beforeSubmit(p,g,true);
 assert.deepEqual(await counts(p),{touch:0,click:0,keys:0,starts:0,stops:0,contexts:0},'fresh room autoplayed');
 const initial=await geometry(p,'role');
 const initialLang=await langAndSources(p);
 const ref=await audible(p,mode,g,null,'reference',raw,{natural:true});
 await write(p,mode,['before-character','a','documented-role']);
 await grade(p,mode,[false,true,true],'retry');await trace(p,g,'a');
 const roleFoil=await audible(p,mode,g,'a','draft',raw);
 await write(p,mode,['before-narration','b',null]);
 await grade(p,mode,[true,false,true],'retry');await trace(p,g,'b');
 const movedB=await audible(p,mode,g,'b','cue',raw);
 const bMix=await audible(p,mode,g,'b','draft',raw);
 await write(p,mode,[null,'a','recording-identified']);
 await grade(p,mode,[true,true,false],'retry');await trace(p,g,'a');
 const archiveFoil=await audible(p,mode,g,'a','draft',raw);
 await choose(p,mode,'provenance',correct.guide[2]);
 await grade(p,mode,[true,true,true],'retry');await trace(p,g,'a');
 const right=await begin(p,mode,'draft');
 const stopsBefore=(await counts(p)).stops;
 await route(p,mode,'role');
 assert.equal((await counts(p)).stops,stopsBefore,'browsing station interrupted retained playback');
 await complete(p,right,'draft');raw.push(await pcm(p,right,g,'a','draft'));
 const movedA=await audible(p,mode,g,'a','cue',raw);
 const narrator=await audible(p,mode,g,'a','narrator',raw);
 const k=score.guide;
 const dry=await diff(p,movedA,movedB,k.a[0],k.b[0],19200);
 const narratorIdentity=await diff(p,ref,narrator,0,0,k.frames);
 const roleIdentity=await diff(p,roleFoil,right,0,0,k.frames);
 const provenanceIdentity=await diff(p,archiveFoil,right,0,0,k.frames);
 const afterNarrator=await diff(p,bMix,ref,k.b[0],k.b[0],19200);
 assert.equal(dry.changes,0);assert.ok(dry.nonzero>19000,'matched silent cue windows');
 assert.equal(narratorIdentity.changes,0);assert.ok(narratorIdentity.nonzero>14000);
 assert.equal(roleIdentity.changes,0);assert.equal(provenanceIdentity.changes,0);
 assert.ok(k.b[0]>=k.narrator[0][2]&&k.b[1]<=k.character&&afterNarrator.changes>19000,
  'B must precede first character but follow first narration');
 const finalLang=await langAndSources(p);
 await p.setViewportSize({width:390,height:760});
 await width(p,390);
 await p.waitForFunction(w=>document.getElementById('br-stage')?.getBoundingClientRect().width>w+5,initial.w,poll);
 assert.ok((await geometry(p,'role')).w>initial.w);
 await p.setViewportSize({width:320,height:760});
 await width(p,320);
 const c=await counts(p);
 return {viewport:320,trustedTouches:c.touch,starts:c.starts,independentFoils:['character-before-narration','misplaced-cue','overclaimed-recording'],
  dry,narratorIdentity,roleIdentity,provenanceIdentity,afterNarrator,initialLang,finalLang,browseKeptAudio:true,firstAttemptStable:true,...report(raw)};
}
async function keyboardFlow(p){
 const mode='native',t='transfer',raw=[];
 await beforeSubmit(p,'guide',true);
 await activate(p,mode,'transfer',{focus:false});await beforeSubmit(p,t,true);
 assert.ok(await $(p,'hint').isHidden(),'guide opened in transfer');
 const freshLang=await langAndSources(p);
 const ref=await audible(p,mode,t,null,'reference',raw,{late:true});
 await write(p,mode,['carry-story','a','role-only']);
 await grade(p,mode,[true,false,true],'retry');await trace(p,t,'a');
 const badCue=await audible(p,mode,t,'a','cue',raw);
 const badMix=await audible(p,mode,t,'a','draft',raw);
 await write(p,mode,[null,'b','recording-identified']);
 await grade(p,mode,[true,true,false],'retry');await trace(p,t,'b');
 const badClaim=await audible(p,mode,t,'b','draft',raw);
 await choose(p,mode,'provenance',correct.transfer[2]);
 assert.ok(await $(p,'choice-provenance-role-only').evaluate(e=>e===document.activeElement&&getComputedStyle(e).outlineStyle!=='none'),
  'no visible native focus after choosing provenance');
 await grade(p,mode,[true,true,true],'retry');await trace(p,t,'b');
 const right=await audible(p,mode,t,'b','draft',raw,{natural:true});
 const goodCue=await audible(p,mode,t,'b','cue',raw);
 const narrator=await audible(p,mode,t,'b','narrator',raw);
 const k=score.transfer;
 const dry=await diff(p,badCue,goodCue,k.a[0],k.b[0],19200);
 const narratorIdentity=await diff(p,ref,narrator,0,0,k.frames);
 const provenanceIdentity=await diff(p,badClaim,right,0,0,k.frames);
 const staleOverlap=await diff(p,badMix,ref,k.a[0],k.a[0],k.narrator[0][2]-k.a[0]);
 const boundaryIdentity=await diff(p,right,ref,k.b[1],k.b[1],k.narrator[1][2]-k.b[1]);
 const startPart=await diff(p,right,ref,k.b[0],k.b[0],19200);
 const startFromZero=await p.evaluate(({id,end})=>({atEnd:brQA.starts[id].pcm[end],audibleBefore:brQA.starts[id].pcm.subarray(end-19200,end).some(x=>x!==0)}),{id:goodCue,end:k.b[1]});
 assert.equal(dry.changes,0);assert.ok(dry.nonzero>19000);
 assert.equal(narratorIdentity.changes,0);assert.ok(narratorIdentity.nonzero>45000);
 assert.equal(provenanceIdentity.changes,0);
 assert.ok(k.a[0]>=k.staleEnd&&k.a[0]<k.narrator[0][2]&&staleOverlap.frames===7680&&staleOverlap.changes>7600);
 assert.equal(k.b[1],k.narrator[1][1]);assert.equal(boundaryIdentity.changes,0);
 assert.ok(startPart.changes>19000);
 assert.deepEqual(startFromZero,{atEnd:0,audibleBefore:true});
 const finalLang=await langAndSources(p);
 await activate(p,mode,'reset',{focus:false});await beforeSubmit(p,t,true);
 const c=await counts(p);
 return {viewport:320,canvasAbsent:true,trustedKeyboardActivations:c.keys,starts:c.starts,dry,narratorIdentity,provenanceIdentity,
  staleOverlap,boundaryIdentity,startPart,freshLang,finalLang,lateCancellationNoReceipt:true,resetClearsEvidence:true,...report(raw)};
}
(async()=>{
 const app=await serve();let browser;
 try{
  browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   args:engine==='chromium'?['--no-sandbox']:[]});
  const display=await run(browser,app,false,canvasFlow),keyboard=await run(browser,app,true,keyboardFlow);
  console.log(JSON.stringify({engine,version:browser.version(),built,display,keyboard,physical:false,
   limitation:'Browser gameplay and authored abstract PCM only; not sound or formal identification of an actual Bunraku performance.'}));
 }finally{try{await browser?.close();}finally{await app.close();}}
})().catch(e=>{console.error(e);process.exitCode=1;});
