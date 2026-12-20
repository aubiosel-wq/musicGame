'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49249),base='http://127.0.0.1:'+port;
const url=base+'/live-settlement-exchange.html';
const q=(p,k)=>p.locator('#lse-'+k),click=(p,k)=>q(p,k).click(),select=(p,k,v)=>q(p,k).selectOption(v);
const docks={
 ticket:[['front-sales','face'],['balcony-sales','face'],['front-refund','refund'],['platform-fees','fees']],
 door:[['comp-issued','comp'],['door-scan','admissions']],
 claims:[['stage-approved','eligible'],['crew-approved','eligible'],['pending-claim','hold'],['other-event','excluded']],
};
const act=(p,k,key)=>key?q(p,k).press('Enter'):click(p,k);
async function enter(p,where,key=false){
 await select(p,'station',where);await act(p,'enter',key);
 a.equal(await p.evaluate(()=>document.activeElement.id),'lse-arrival');
}
async function route(p,where,items=docks[where],key=false){
 if(!(await q(p,'arrival').innerText()).includes('前厅'))await enter(p,'foyer',key);
 await enter(p,where,key);
 for(const [id,which] of items){
  await select(p,'source',id);
  if(await q(p,'collect').isEnabled())await act(p,'collect',key);
  await select(p,'record',id);await select(p,'lane',which);
  if(await q(p,'post').isEnabled())await act(p,'post',key);
 }
}
async function branch(p,which,key=false){
 if(!(await q(p,'arrival').innerText()).includes('结算台')){
  if(!(await q(p,'arrival').innerText()).includes('前厅'))await enter(p,'foyer',key);
  await enter(p,'close',key);
 }
 await select(p,'branch',which);
 if(await q(p,'choose-branch').isEnabled())await act(p,'choose-branch',key);
}
async function check(p,yes,key=false){
 await act(p,'check',key);a.equal(await q(p,'result').getAttribute('data-pass'),String(yes));
 return q(p,'result').innerText();
}
async function init(b,opts,mode){
 const p=await b.newPage(opts);
 await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 if(mode==='noCanvas')await p.addInitScript(()=>{
  const fn=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...a){return this.id==='lse-canvas'?null:fn.apply(this,a);};
 });
 await p.goto(url);
 return p;
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=130)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await init(b,{viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:2});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const c=q(p,'canvas');await c.waitFor({state:'visible'});a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  a.ok(await q(p,'check').isDisabled());a.ok(await q(p,'collect').isDisabled());
  const point=await c.evaluate(async el=>{
   const {getStudy,emptyDraft}=await import('/src/live-settlement-model.js');
   const {projectLiveSettlementExchange}=await import('/src/live-settlement-exchange-scene.js');
   const projection=projectLiveSettlementExchange(el.clientWidth,el.clientHeight,getStudy('guide'),{viewpoint:'intake',draft:emptyDraft('guide')});
   const t=projection.targets.find(o=>o.kind==='station'&&o.value==='ticket');
   return {x:t.x+t.w/2+el.clientLeft,y:t.y+t.h/2+el.clientTop,w:t.w,h:t.h};
  });
  a.ok(Math.min(point.w,point.h)>=44);
  await c.tap({position:{x:point.x,y:point.y}});
  a.equal(await q(p,'station').inputValue(),'ticket');
  a.match(await q(p,'arrival').innerText(),/场馆前厅/);a.ok(await q(p,'collect').isDisabled());
  await act(p,'enter',false);
  a.match(await q(p,'arrival').innerText(),/票务清算台/);
  a.match(await q(p,'preview').innerText(),/0 \/ 10/);
  await select(p,'source','front-sales');await click(p,'collect');
  a.match(await q(p,'preview').innerText(),/0 \/ 10/);
  await route(p,'ticket');await route(p,'door');await route(p,'claims');await branch(p,'split');
  a.match(await q(p,'preview').innerText(),/65,000/);a.match(await q(p,'preview').innerText(),/58（付费 52 \/ 赠票 6）/);
  await check(p,true);
  await route(p,'claims',[['crew-approved','hold'],['pending-claim','eligible']]);await branch(p,'split');
  a.match(await q(p,'preview').innerText(),/65,000/);
  a.match(await check(p,false),/本场票务人手申请.*等额人手追加申请/s);
  await p.locator('[data-lse-study=transfer]').click();a.match(await q(p,'preview').innerText(),/0 \/ 10/);
  await route(p,'ticket');await route(p,'door');await route(p,'claims');await branch(p,'split');
  a.match(await q(p,'preview').innerText(),/65,000/);a.match(await q(p,'preview').innerText(),/44（付费 37 \/ 赠票 7）/);
  await check(p,false);await branch(p,'guarantee');await check(p,true);
  a.deepEqual(errors,[]);
  for(const mode of ['forced','noCanvas']){
   const h=await init(b,{viewport:{width:320,height:568},forcedColors:mode==='forced'?'active':'none',reducedMotion:'reduce'},mode);
   await q(h,'fallback').waitFor({state:'visible'});
   a.ok(await q(h,'canvas').isHidden());
   for(const station of ['ticket','door','claims'])await route(h,station,docks[station],true);
   await branch(h,'split',true);await check(h,true,true);
   await q(h,'reset').press('Enter');a.match(await q(h,'arrival').innerText(),/前厅/);
   a.match(await q(h,'preview').innerText(),/0 \/ 10/);await h.close();
  }
  console.log(JSON.stringify({engine,version:b.version(),nativeProjectedTouch:true,explicitArrivalAndCollection:true,
   samePayoutAndOppositeBranches:true,identicalNetBadDocuments:true,forcedNoCanvas:true,physical:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
