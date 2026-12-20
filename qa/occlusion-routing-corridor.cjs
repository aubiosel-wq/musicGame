'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49283),base='http://127.0.0.1:'+port;
const url=base+'/occlusion-routing-corridor.html',q=(p,k)=>p.locator('#orc-'+k);
const signs={guide:{a:['clear',100,100],b:['blocked',75,25],c:['edge',100,100]},
 transfer:{a:['blocked',50,25],b:['clear',100,100],c:['edge',100,100]}};
const select=(p,k,v)=>q(p,k).selectOption(String(v));
const act=(p,k,key)=>key?q(p,k).press('Enter'):q(p,k).click();
const phase=p=>q(p,'clock').getAttribute('data-state');
const receipt=p=>q(p,'proof').getAttribute('data-heard');
const active=p=>p.evaluate(()=>document.activeElement?.id);
const audit=p=>p.evaluate(()=>window.orcQA);
const storage=p=>p.evaluate(()=>[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)])));
async function init(b,opts,mode){
 const p=await b.newPage(opts),errors=[];
 p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 await p.addInitScript(mode=>{
  const trace=window.orcQA={contexts:0,osc:[],media:0,writes:[],touch:0};
  const A=window.AudioContext||window.webkitAudioContext;
  if(A){
   class Count extends A{
    constructor(...args){super(...args);trace.contexts++;}
    createOscillator(){
     const o=super.createOscillator(),on=o.start.bind(o),off=o.stop.bind(o),row={on:[],off:[]};trace.osc.push(row);
     o.start=t=>{row.hz=o.frequency.value;row.on.push(t);return on(t);};
     o.stop=t=>{row.off.push(t);return off(t);};return o;
    }
   }
   if(window.AudioContext)window.AudioContext=Count;
   if(window.webkitAudioContext)window.webkitAudioContext=Count;
  }
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){trace.media++;return play.apply(this,args);};
  for(const key of ['setItem','removeItem','clear']){
   const f=Storage.prototype[key];
   Storage.prototype[key]=function(...args){trace.writes.push([key,...args.map(String)]);return f.apply(this,args);};
  }
  document.addEventListener('pointerdown',e=>{
   if(e.isTrusted&&e.pointerType==='touch'&&e.target?.id==='orc-canvas')trace.touch++;
  },true);
  if(mode==='noCanvas'){
   const f=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='orc-canvas'?null:f.apply(this,args);};
  }
 },mode??'');
 a.equal((await p.goto(url)).status(),200);
 a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 a.equal(await phase(p),'idle');a.equal(await receipt(p),'');
 a.equal(await q(p,'draft').getAttribute('data-committed'),'0');
 a.ok(await q(p,'audition').isDisabled()&&await q(p,'write').isDisabled());
 return {p,errors};
}
async function touch(p,v){
 const c=q(p,'canvas'),target=await c.evaluate(async (node,v)=>{
  const {getStudy}=await import('/src/occlusion-routing-model.js');
  const {projectOcclusionCorridor,hitOcclusionCorridor}=await import('/src/occlusion-routing-corridor-scene.js');
  const shape=projectOcclusionCorridor(node.clientWidth,node.clientHeight,getStudy('guide'),{viewpoint:'plan',view:'plan'});
  const t=shape.targets.find(t=>t.kind==='station'&&t.value===v);
  if(!shape.available||!t)throw Error('Missing '+v+' station');
  const x=t.x+t.w/2,y=t.y+t.h/2;
  return {x:x+node.clientLeft,y:y+node.clientTop,w:t.w,h:t.h,hit:hitOcclusionCorridor(shape,x,y)};
 },v);
 a.ok(target.w>=44&&target.h>=44);a.deepEqual(target.hit,{kind:'station',value:v});
 await c.tap({position:{x:target.x,y:target.y}});
}
async function go(p,id,key=true,{alreadySelected=false}={}){
 if(!alreadySelected)await select(p,'station',id);
 if(await q(p,'go').isEnabled())await act(p,'go',key);
 a.match(await q(p,'arrival').innerText(),new RegExp(id.toUpperCase()));
 a.equal(await active(p),'orc-arrival');
}
async function write(p,vals,key=true,quiet=false){
 const before=await q(p,'draft').innerText();
 for(const [i,k] of ['path','low','high'].entries())await select(p,k,vals[i]);
 a.equal(await q(p,'draft').innerText(),before);
 await act(p,'write',key);
 a.notEqual(await q(p,'draft').innerText(),before);
 if(quiet)a.equal((await audit(p)).osc.length,0);
}
async function grade(p,expected,foil=null){
 await act(p,'check',true);
 a.equal(await q(p,'result').getAttribute('data-pass'),String(expected));
 a.equal(await active(p),'orc-result');
 if(expected||foil){
  for(const id of ['a','b','c'])for(const k of ['path','low','high']){
   const wrong=foil?.[0]===id&&foil[1].includes(k);
   const field=q(p,'result').locator('[data-station='+id+'] [data-criterion='+k+']');
   a.equal(await field.getAttribute('data-ok',{timeout:3500}),String(!wrong),id+' '+k);
  }
 }
}
async function playing(p){
 const count=(await audit(p)).osc.length;
 await act(p,'audition',true);
 await p.waitForFunction(()=>document.getElementById('orc-clock')?.dataset.state==='playing');
 const next=(await audit(p)).osc;
 a.equal(next.length,count+2);
 for(const node of next.slice(-2)){
  a.equal(node.on.length,1);a.equal(node.off.length,1);
  a.ok(Math.abs(node.off[0]-node.on[0]-.600)<1e-6,JSON.stringify(node));
 }
 return count;
}
async function complete(p){
 await playing(p);
 await p.waitForFunction(()=>document.getElementById('orc-clock')?.dataset.state==='complete');
}
async function canceled(p,count){
 const trace=(await audit(p)).osc.slice(count,count+2);
 a.equal(trace.length,2);
 a.ok(trace.every(x=>x.off.length===2&&x.off[1]<x.off[0]),JSON.stringify(trace));
 a.equal(await phase(p),'stopped');
}
async function sideEffects(p,marker,touches){
 const obs=await audit(p);
 a.equal(obs.media,0);a.equal(obs.touch,touches);a.deepEqual(obs.writes,[]);
 a.deepEqual(await storage(p),marker);
}
async function allRows(p,id){
 for(const [station,vals] of Object.entries(signs[id])){await go(p,station);await write(p,vals);}
 a.equal(await q(p,'draft').getAttribute('data-committed'),'3');
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=145)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});

  const {p,errors}=await init(b,{viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:2});
  const saved=await storage(p),empty=await q(p,'draft').innerText(),arrival=await q(p,'arrival').innerText();
  await grade(p,false);await p.locator('[data-orc-view=plan]').press('Enter');
  await q(p,'canvas').press('ArrowRight');
  a.equal(await q(p,'arrival').innerText(),arrival);
  await touch(p,'b');
  a.equal(await q(p,'station').inputValue(),'b');
  a.equal(await q(p,'arrival').innerText(),arrival);a.equal(await q(p,'draft').innerText(),empty);
  a.ok(await q(p,'audition').isDisabled());a.equal((await audit(p)).contexts,0);
  await go(p,'b',true,{alreadySelected:true});

  await act(p,'inspect',true);
  a.match(await q(p,'inspection').innerText(),/距离平方 72/);
  a.equal(await receipt(p),'');a.equal(await q(p,'draft').innerText(),empty);
  await select(p,'audio-mode','draft');a.ok(await q(p,'audition').isDisabled());
  await select(p,'audio-mode','uniform');a.equal((await audit(p)).contexts,0);
  await complete(p);a.equal(await receipt(p),'');
  await select(p,'audio-mode','scene');
  let count=await playing(p);
  await act(p,'stop',true);await canceled(p,count);
  a.equal(await receipt(p),'');
  count=await playing(p);
  await select(p,'station','a');a.equal(await phase(p),'playing');
  a.match(await q(p,'arrival').innerText(),/B/);
  await go(p,'a',true,{alreadySelected:true});await canceled(p,count);
  // A genuine 720ms finish at the new station must not credit the aborted B.
  await complete(p);a.equal(await receipt(p),'a');a.equal(await q(p,'draft').innerText(),empty);

  await write(p,signs.guide.a);
  await go(p,'b');await complete(p);a.equal(await receipt(p),'a,b');await write(p,signs.guide.b);
  await go(p,'c');await act(p,'inspect',true);
  a.match(await q(p,'inspection').innerText(),/端点/);
  await write(p,signs.guide.c);await grade(p,true);
  await go(p,'b');await write(p,['blocked',75,100]);await grade(p,false,['b',['high']]);
  await write(p,['blocked',75,0]);await grade(p,false,['b',['high']]);
  await select(p,'audio-mode','draft');await complete(p);a.equal(await receipt(p),'a,b');
  await write(p,['clear',75,25]);await grade(p,false,['b',['path']]);
  await write(p,['blocked',50,50]);await grade(p,false,['b',['low','high']]);
  await write(p,signs.guide.b);await grade(p,true);

  await select(p,'audio-mode','scene');count=await playing(p);
  await p.locator('[data-orc-study=transfer]').press('Enter');
  a.equal(await phase(p),'idle');a.equal(await receipt(p),'');
  const retired=(await audit(p)).osc.slice(count,count+2);
  a.ok(retired.every(x=>x.off.length===2&&x.off[1]<x.off[0]),JSON.stringify(retired));
  a.equal(await q(p,'draft').getAttribute('data-committed'),'0');
  await allRows(p,'transfer');await grade(p,true);a.equal(await receipt(p),'');
  await go(p,'a');await write(p,['blocked',75,25]);await grade(p,false,['a',['low']]); // stale guide bands fail.
  await write(p,signs.transfer.a);await grade(p,true);
  await act(p,'reset',true);
  a.equal(await p.locator('[data-orc-study=transfer]').getAttribute('aria-pressed'),'true');
  a.equal(await q(p,'draft').getAttribute('data-committed'),'0');a.equal(await receipt(p),'');
  a.ok(await q(p,'result').isHidden());await sideEffects(p,saved,1);a.deepEqual(errors,[]);

  for(const mode of ['forced','noCanvas']){
   const {p:h,errors:issues}=await init(b,{viewport:{width:320,height:568},forcedColors:mode==='forced'?'active':'none',reducedMotion:'reduce'},mode);
   const marker=await storage(h);
   await q(h,'fallback').waitFor({state:'visible'});a.ok(await q(h,'canvas').isHidden());
   const id=mode==='forced'?'guide':'transfer';
   if(id==='transfer')await h.locator('[data-orc-study=transfer]').press('Enter');
   await allRows(h,id);await grade(h,true);
   await go(h,id==='guide'?'b':'a');const written=await q(h,'draft').innerText();
   await act(h,'compare-text',true);a.match(await q(h,'text-comparison').innerText(),id==='guide'?/低频 75%，高频 25%/:/低频 50%，高频 25%/);
   a.equal(await q(h,'draft').innerText(),written);a.equal(await receipt(h),'');a.equal((await audit(h)).contexts,0);
   await select(h,'audio-mode','uniform');a.ok(await q(h,'text-comparison').isHidden());
   await act(h,'compare-text',true);a.match(await q(h,'text-comparison').innerText(),id==='guide'?/55\.9%，高频 55\.9%/:/39\.5%，高频 39\.5%/);
   a.equal(await receipt(h),'');a.equal((await audit(h)).contexts,0);
   await sideEffects(h,marker,0);a.deepEqual(issues,[]);await h.close();
  }
  console.log(JSON.stringify({engine,version:b.version(),twoSignedCases:true,actual320Touch:true,
   explicitTravelAndAudition:true,nativeManualRouteAndStudyCancellation:true,fullSceneReceiptsOnly:true,
   geometryAndBandFoilsSeparated:true,keyboardForcedAndNoCanvas:true,zeroRecordStorage:true,noPhysicsClaim:true,physical:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});