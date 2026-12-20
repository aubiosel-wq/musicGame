'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49280),base='http://127.0.0.1:'+port;
const url=base+'/provenance-independence-archive.html',model='/src/provenance-independence-model.js';
const q=(p,k)=>p.locator('#pia-'+k), select=(p,k,v)=>q(p,k).selectOption(v);
const act=(p,k,key)=>key?q(p,k).press('Enter'):q(p,k).click();
const active=p=>p.evaluate(()=>document.activeElement?.id);
const finding='supported-but-disputed';
const links=(origin)=>[['a','firsthand'],['b','firsthand'],['opposed','firsthand'],['edition',origin],['digest','edition'],['gap','unresolved']];
const storage=p=>p.evaluate(()=>[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)])));
async function station(p,w){
 const ds=await Promise.all(['sources','trace','judgment'].map(async k=>[k,await q(p,k+'-panel').isVisible()]));
 a.equal(ds.filter(x=>x[1]).length,1);
 if(w)a.ok(ds.find(([k])=>k===w)[1], 'expected '+w+' dock, got '+JSON.stringify(ds));
 return ds.find(x=>x[1])[0];
}
async function move(p,where,key=false){
 const have=await station(p);
 if(have===where)return;
 if(have!=='sources'&&where!=='sources')await move(p,'sources',key);
 await select(p,'station',where);
 await act(p,'go',key);
 await q(p,where+'-panel').waitFor({state:'visible'});
 await station(p,where);
 a.equal(await active(p),'pia-arrival');
}
async function setLink(p,k,v,key=false,controlled=false){
 await select(p,'record',k);
 const before=await q(p,'draft').getAttribute('data-link-count');
 await select(p,'link',v);
 if(controlled)a.equal(await q(p,'draft').getAttribute('data-link-count'),before,'select is not write');
 await act(p,'write-link',key);
}
async function role(p,k,v,key=false){
 await select(p,'record',v);await select(p,'cluster',k);await act(p,'post',key);
}
async function check(p,yes,key=false,criterion=null){
 await act(p,'check',key);
 const result=q(p,'result');
 a.equal(await result.getAttribute('data-pass'),String(yes));
 if(criterion){
  const item=result.locator('[data-criterion="'+criterion+'"]');
  a.equal(await item.getAttribute('data-ok',{timeout:3000}),'false',criterion);
 }
}
async function choose(p,id,key=false){
 const b=p.locator('[data-pia-study="'+id+'"]');
 if(key)await b.press('Enter');else await b.click();
 a.equal(await b.getAttribute('aria-pressed'),'true');
 await empty(p,id);
}
async function empty(p,id){
 await station(p,'sources');
 a.equal(await p.locator('[data-pia-study="'+id+'"]').getAttribute('aria-pressed'),'true');
 a.ok(await q(p,'result').isHidden());
 a.equal(await q(p,'draft').getAttribute('data-read-count'),'0');
 a.equal(await q(p,'draft').getAttribute('data-link-count'),'0');
}
async function sourceEvidence(p,id,key){
 await station(p,'sources');
 await select(p,'record','a');
 const before=await q(p,'draft').getAttribute('data-link-count');
 const readBefore=Number(await q(p,'draft').getAttribute('data-read-count'));
 await act(p,'read',key);
 a.equal(Number(await q(p,'draft').getAttribute('data-read-count')),readBefore+1);
 const record=await p.evaluate(async ({model,id})=>(await import(model)).getStudy(id).records.find(r=>r.id==='a'),{model,id});
 const squish=s=>s.replace(/\s+/g,' ').trim();
 a.ok(squish(await q(p,'evidence').innerText()).includes(squish(record.excerpt)), 'explicit read exposes authored excerpt');
 a.equal(await q(p,'draft').getAttribute('data-link-count'),before,'explicit evidence reading is not classification');
}
async function readRemaining(p,key=false){
 await station(p,'sources');
 for(const k of ['b','edition','digest','opposed','gap']){
  await select(p,'record',k);await act(p,'read',key);
 }
 a.equal(await q(p,'draft').getAttribute('data-read-count'),'6');
}
async function prepare(p,id,origin,key=false){
 await sourceEvidence(p,id,key);await readRemaining(p,key);
 await move(p,'trace',key);
 for(const [k,v] of links(origin))await setLink(p,k,v,key,true);
 await move(p,'judgment',key);
 await role(p,'supportA',id==='guide'?'b':'a',key);
 await role(p,'supportB','digest',key);
 await role(p,'objection','opposed',key);
 await role(p,'gap','gap',key);
 await select(p,'ruling',finding);
 await act(p,'write-ruling',key);
}
async function init(b,opts,mode){
 const p=await b.newPage(opts),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 await p.addInitScript(mode=>{
  const native=window.AudioContext||window.webkitAudioContext;
  window.piaQA={audio:0,media:0,writes:[],touch:0};
  if(native){
   class Count extends native{constructor(...args){super(...args);window.piaQA.audio++;}}
   if(window.AudioContext)window.AudioContext=Count;
   if(window.webkitAudioContext)window.webkitAudioContext=Count;
  }
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){window.piaQA.media++;return play.apply(this,args);};
  for(const key of ['setItem','removeItem','clear']){
   const f=Storage.prototype[key];
   Storage.prototype[key]=function(...args){window.piaQA.writes.push([key,...args.map(String)]);return f.apply(this,args);};
  }
  document.addEventListener('pointerdown',e=>{
   if(e.isTrusted&&e.pointerType==='touch'&&e.target?.id==='pia-canvas')window.piaQA.touch++;
  },true);
  if(mode==='noCanvas'){
   const f=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='pia-canvas'?null:f.apply(this,args);};
  }
 },mode??'');
 a.equal((await p.goto(url)).status(),200);
 a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 await station(p,'sources');
 a.ok(await q(p,'result').isHidden());
 return {p,errors};
}
async function noEffects(p,mark,touches){
 const trace=await p.evaluate(()=>window.piaQA);
 a.equal(trace.audio,0);a.equal(trace.media,0);a.deepEqual(trace.writes,[]);
 a.equal(trace.touch,touches);a.deepEqual(await storage(p),mark);
}
async function canvasTap(p,kind,value,viewpoint='aisle'){
 const c=q(p,'canvas');
 const point=await c.evaluate(async(n,{kind,value,model,viewpoint})=>{
  const {getStudy,emptyDraft}=await import(model);
  const {projectProvenanceArchive,hitProvenanceArchive}=await import('/src/provenance-independence-archive-scene.js');
  const s=getStudy('guide');
  const projection=projectProvenanceArchive(n.clientWidth,n.clientHeight,s,{
   station:'sources',destination:'sources',record:'a',draft:emptyDraft('guide'),viewpoint,recordOrder:s.records.map(x=>x.id)
  });
  const t=projection.targets.find(v=>v.kind===kind&&v.value===value);
  if(!t||!projection.available)throw Error('missing projected '+kind+' '+value);
  const x=t.x+t.w/2,y=t.y+t.h/2,hit=hitProvenanceArchive(projection,x,y);
  return {x:x+n.clientLeft,y:y+n.clientTop,w:t.w,h:t.h,hit};
 },{kind,value,model,viewpoint});
 a.ok(Math.min(point.w,point.h)>=44);
 a.deepEqual(point.hit,{kind,value});
 await c.tap({position:{x:point.x,y:point.y}});
}
async function writeGuideAfterFirst(p){
 for(const [k,v] of links('a').slice(1))await setLink(p,k,v,false,true);
 await select(p,'record','digest');
 const witness=await p.evaluate(async model=>{
  const s=(await import(model)).getStudy('guide');
  return ['digest','edition','a'].map(id=>s.records.find(r=>r.id===id).title).join(' → ');
 },model);
 a.ok((await q(p,'trace').innerText()).includes(witness),'native trace shows the written transitive chain in order');
 for(const [k,v] of [['supportA','a'],['supportB','digest'],['objection','opposed'],['gap','gap']]){
  await move(p,'judgment');await role(p,k,v);
 }
 await select(p,'ruling',finding);
 const before=await q(p,'draft').innerText();
 await act(p,'write-ruling');a.notEqual(await q(p,'draft').innerText(),before);
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=140)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});

  const {p,errors}=await init(b,{viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:2});
  const mark=await storage(p),draft=await q(p,'draft').innerText();
  const evidence=await q(p,'evidence').textContent(),view='tower';
  await p.locator('[data-pia-view='+view+']').click();
  a.equal(await q(p,'draft').innerText(),draft);
  await q(p,'canvas').press('ArrowRight');
  await station(p,'sources');
  const visited=new Set();
  for(let i=0;i<8;i++){
   await q(p,'canvas').press('ArrowRight');
   const value=await q(p,'record').inputValue();
   if(value)visited.add(value);
  }
  a.equal(visited.size,6,'arrow focus traverses all records even if a prior destination still selected');
  a.equal(await q(p,'draft').innerText(),draft);
  a.equal(await q(p,'draft').getAttribute('data-read-count'),'0');
  await canvasTap(p,'record','digest',view);
  a.equal(await q(p,'record').inputValue(),'digest');
  a.equal(await q(p,'evidence').textContent(),evidence);a.equal(await q(p,'draft').innerText(),draft);
  a.equal(await q(p,'draft').getAttribute('data-read-count'),'0');
  a.equal(await q(p,'draft').getAttribute('data-link-count'),'0');
  await sourceEvidence(p,'guide',false);
  const afterRead=await q(p,'draft').innerText();
  await canvasTap(p,'station','trace',view);
  a.equal(await q(p,'station').inputValue(),'trace');await station(p,'sources');
  a.equal(await q(p,'draft').innerText(),afterRead);
  await act(p,'go');await station(p,'trace');a.equal(await active(p),'pia-arrival');
  await select(p,'record','a');
  const unwritten=await q(p,'draft').innerText();
  const bLink=q(p,'link').locator('option[value=b]');
  a.equal(await bLink.count(),0,'cannot select an unread cited observation');
  a.equal(await q(p,'draft').innerText(),unwritten,'cannot write an unread cited observation');
  await move(p,'sources');await readRemaining(p);
  await move(p,'trace');
  await setLink(p,'a','firsthand',false,true);
  a.equal(await q(p,'draft').getAttribute('data-link-count'),'1');
  await act(p,'clear-link');
  a.equal(await q(p,'draft').getAttribute('data-link-count'),'0','the committed link can be cleared without a full reset');
  await setLink(p,'a','firsthand',false,true);
  await writeGuideAfterFirst(p);
  await check(p,false,false,'supports'); // visually separated A and digest share original A.

  await role(p,'supportA','b');await check(p,true); // inherited digest is useful in an independent pair.
  await role(p,'supportB','a');await check(p,true); // two original observations under the same custodian.
  await role(p,'supportB','opposed');
  await check(p,false,false,'supports'); // directly captured but opposite is not positive corroboration.
  await role(p,'supportB','a');
  await role(p,'objection','edition');await check(p,false,false,'objection');
  await role(p,'objection','opposed');
  await role(p,'gap','digest');await check(p,false,false,'gap');
  await role(p,'gap','gap');await check(p,true);
  await move(p,'trace');
  await setLink(p,'edition','firsthand'); // a structurally possible but false reclassification
  await move(p,'judgment');await check(p,false,false,'links');
  await move(p,'trace');await setLink(p,'edition','a');
  await move(p,'judgment');await check(p,true);
  await noEffects(p,mark,2);a.deepEqual(errors,[]);

  await choose(p,'transfer');
  await empty(p,'transfer');
  await prepare(p,'transfer','b');
  await check(p,true); // transferred publishing line changes; A + inherited digest now crosses roots.
  await role(p,'supportA','b');await check(p,false,false,'supports');
  await role(p,'supportA','a');await check(p,true);
  await noEffects(p,mark,2);
  await act(p,'reset');await empty(p,'transfer');
  await p.goto(base+'/learning-atlas.html#provenance-independence-archive');
  await p.goBack();await p.waitForURL(url);
  await empty(p,'guide');
  await p.reload();await empty(p,'guide');
  a.equal(await q(p,'draft').innerText(),draft);
  await noEffects(p,mark,0);a.deepEqual(errors,[]);
  await p.close();

  for(const mode of ['forced','noCanvas']){
   const {p:h,errors:errs}=await init(b,{viewport:{width:320,height:568},forcedColors:mode==='forced'?'active':'none',reducedMotion:'reduce'},mode);
   const marker=await storage(h);
   await q(h,'fallback').waitFor({state:'visible'});a.ok(await q(h,'canvas').isHidden());
   const id=mode==='forced'?'guide':'transfer';
   if(id==='transfer')await choose(h,id,true);
   await prepare(h,id,id==='guide'?'a':'b',true);
   await check(h,true,true);
   await noEffects(h,marker,0);a.deepEqual(errs,[]);
   await h.close();
  }
  console.log(JSON.stringify({engine,version:b.version(),signedCases:2,derivedPairAndSameCustodianAccepted:true,
   copiedRootRejected:true,directContradictionSeparate:true,brokenProvenanceUnresolved:true,
   nativeTrustedTouch:2,explicitSelectionAndRoute:true,keyboardForcedAndNoCanvas:true,
   stateColdOnResetReloadOrReturn:true,storageWrites:0,realHistoryOrExpertMastery:false,physical:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});