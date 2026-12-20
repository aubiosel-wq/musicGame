/* M340 user-gesture, receipt and native/Canvas parity checks.
   Visual proof uses a fake clock. The audio-modality path uses the simulated
   clocked AudioContext at the production scheduling boundary, not a hardware test. */
const A=require('node:assert/strict');
const {launchAndServe}=require('./organ-stop-coupler-runner.cjs');
const q=(p,name)=>p.locator('#osc-'+name),key=(p,name)=>q(p,name).press('Enter');
const sel=(p,name,v)=>q(p,name).selectOption(String(v)),text=(p,name)=>q(p,name).innerText();
const off=async(p,name)=>A.ok(await q(p,name).isDisabled(),'expected disabled: '+name);
const on=async(p,name)=>A.ok(await q(p,name).isEnabled(),'expected enabled: '+name);
const hide=async(p,name)=>A.ok(await q(p,name).isHidden(),'expected hidden: '+name);
const panel=(p,id)=>q(p,id+'-panel').waitFor({state:'visible'});
const mark=p=>p.evaluate(()=>__osc.start=__osc.clock);
const advance=(p,steps)=>p.evaluate(async t=>{
 for(const ms of t){__osc.clock=__osc.start+ms;await new Promise(res=>requestAnimationFrame(res));}
},steps);
const finish=async(p,duration,audio=false)=>{
 const offset=audio?85:0,step=43;
 await advance(p,[...Array.from({length:Math.ceil(duration/step)},(_,j)=>offset+j*step),duration+offset+5]);
 await p.waitForFunction(()=>document.querySelector('#osc-stop').disabled);
};
async function travel(p,from,to){
 const d=await text(p,'draft');
 await sel(p,'station',to);await panel(p,from);await hide(p,to+'-panel');A.equal(await text(p,'draft'),d);
 await mark(p);await key(p,'go');
 if(await q(p,'station').isDisabled())await advance(p,[250,500,750,1000,1250,1500,1750,2000]);
 await panel(p,to);A.equal(await p.evaluate(()=>document.activeElement.id),'osc-arrival');A.equal(await text(p,'draft'),d);
}
async function edit(p,kind,id,action){
 const before=await text(p,'draft');
 await sel(p,kind+'-choice',id);A.equal(await text(p,'draft'),before);
 await key(p,kind+'-'+action);
}
async function probe(p,id){
 const before=await text(p,'draft');
 await sel(p,'probe',id);A.equal(await text(p,'draft'),before);
 await key(p,'probe-write');
}
async function witness(p,id,midi){
 const before=await text(p,'draft');
 await sel(p,'witness-key',id);
 const field=q(p,'witness-midi');
 if(await field.evaluate(e=>e.tagName==='SELECT'))await sel(p,'witness-midi',midi);else await field.fill(String(midi));
 A.equal(await text(p,'draft'),before);await key(p,'witness-write');
}
async function start(p,scope){
 await mark(p);await key(p,'play-'+scope);await on(p,'stop');
}
async function complete(p,scope,ms,audio=false){
 await start(p,scope);await finish(p,ms,audio);
}
async function proof(p,target,isolated){
 const s=await text(p,'proof');
 A.equal(/目标轨：已呈现/.test(s),target,s);
 A.equal(/当前隔离轨：已呈现/.test(s),isolated,s);
}
async function grade(p,pass,flags){
 await on(p,'check');await key(p,'check');
 A.equal(await q(p,'result').getAttribute('data-passed'),String(pass));
 const lines=(await q(p,'result').locator('li').allTextContents()).map(s=>s.trim());
 A.equal(lines.length,5);
 if(flags)A.deepEqual(lines.map(s=>s.endsWith('：符合')),flags);
 else if(pass)A.ok(lines.every(s=>s.endsWith('：符合')),lines.join('\n'));
 else A.ok(lines.some(s=>s.endsWith('：需调整')),lines.join('\n'));
}
const sort=a=>a.sort((x,y)=>x[4]-y[4]||x[3]-y[3]||x[0].localeCompare(y[0]));
async function timeline(p,expected){
 const got=await q(p,'event-timeline').locator('li[data-stop-id]').evaluateAll(l=>l.map(({dataset:e})=>
  [e.stopId,e.division,e.keys,+e.midi,+e.atMs,+e.endMs]));
 A.deepEqual(sort(got),sort(expected));
}
const guideLow=[['g8','great','k1',60,80,720],['g8','great','k2',62,1040,1680]];
const guideFoilHigh=[['g4','great','k1',72,80,720],['g4','great','k2',74,1040,1680]];
const guideTargetHigh=[['s4','swell','k1',72,80,720],['s4','swell','k2',74,1040,1680]];
const guideSentinel=['s4','swell','k3',77,560,1200];
const heldLow=[['p16','pedal','k1',36,80,840],['p16','pedal','k2',31,1220,1980]];
const heldTargetHigh=[['g8','great','k1',48,80,840],['g8','great','k2',43,1220,1980]];
const heldSentinel=['g8','great','k3',64,650,1410];
(async()=>{
 const run=await launchAndServe(),errors=[],outside=[];
 try{
  async function open(native){
   const p=await run.browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:native?'reduce':'no-preference'});
   p.on('pageerror',e=>errors.push(e.stack??String(e)));
   await p.route('**/*',route=>{
    const url=route.request().url();
    if(url.startsWith(run.url+'/'))return route.continue();
    outside.push(url);return route.abort();
   });
   await p.addInitScript(({native})=>{
    const clock=window.__osc={clock:10000,start:10000,tap:0,writes:0,buffers:0,sources:0,armed:0};
    performance.now=()=>clock.clock;
    const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>raf(()=>cb(clock.clock));
    if(native)HTMLCanvasElement.prototype.getContext=()=>null;
    for(const op of ['setItem','removeItem','clear']){
     const fn=Storage.prototype[op];Storage.prototype[op]=function(...args){clock.writes++;return fn.apply(this,args);};
    }
    class DryAudioContext extends EventTarget {
     state='running';destination={};
     get currentTime(){return clock.clock/1000;}
     resume(){return Promise.resolve();}
     createBuffer(n,length,sampleRate){
      if(n!==1||sampleRate!==48000||length<=0)throw Error('unexpected audio-modal buffer metadata');
      clock.buffers++;
      const pcm=new Float32Array(length);
      return {getChannelData(index){if(index!==0)throw Error('not mono');return pcm;}};
     }
     createBufferSource(){
      clock.sources++;
      return Object.assign(new EventTarget(),{
       connect(){},disconnect(){},stop(){},
       start(origin){if(!this.buffer||!Number.isFinite(origin))throw Error('not a valid scheduled node');clock.armed++;}
      });
     }
    }
    window.AudioContext=DryAudioContext;
    document.addEventListener('touchstart',event=>{
     if(event.isTrusted&&event.target.closest('#osc-read'))clock.tap++;
    },true);
   },{native});
   await p.goto(run.url+'/organ-stop-coupler.html');
   await p.waitForFunction(mode=>document.querySelector('#osc-stage-shell')?.dataset.renderer===mode,native?'native':'canvas');
   if(!native)await p.waitForFunction(()=>{const c=document.querySelector('#osc-canvas'),g=c?.getContext('2d');return c?.clientHeight>=455&&g?.getImageData(10,10,1,1).data[3]===255;});
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
   A.equal(await q(p,'fallback').isVisible(),native);
   await panel(p,'reference');
   A.deepEqual(await p.evaluate(()=>[__osc.writes,__osc.armed]),[0,0]);
   return p;
  }

  const g=await open(false);
  await q(g,'read').tap();A.ok(await g.evaluate(()=>__osc.tap)>0);
  await q(g,'spec').waitFor({state:'visible'});
  await travel(g,'reference','console');
  for(const id of ['g8','g4','s4'])await edit(g,'stop',id,'enable');
  await travel(g,'console','review');
  await probe(g,'s4');await witness(g,'k1',72);
  await q(g,'visual-only').check();await proof(g,false,false);await off(g,'check');
  await start(g,'mix');
  await timeline(g,[...guideLow,...guideFoilHigh,guideSentinel]);
  await finish(g,2080);await proof(g,false,false);await off(g,'check');
  await start(g,'target');await advance(g,[90,400]);await key(g,'stop');await proof(g,false,false);
  await start(g,'target');await advance(g,[2085]);await proof(g,false,false);await off(g,'check');
  await start(g,'target');
  await timeline(g,[...guideLow,...guideFoilHigh]);
  await finish(g,2080);await proof(g,true,false);await off(g,'check');
  await start(g,'isolated');await timeline(g,[...guideLow,...guideFoilHigh]);await finish(g,2080);
  await proof(g,true,true);await hide(g,'result');await grade(g,false,[true,false,true,false,false]);
  await travel(g,'review','console');
  await edit(g,'stop','g4','disable');await edit(g,'coupler','sg','enable');
  await travel(g,'console','review');
  await proof(g,false,false);await off(g,'check');await hide(g,'result');
  await start(g,'target');
  await timeline(g,[...guideLow,...guideTargetHigh]);
  await finish(g,2080);
  await start(g,'isolated');await timeline(g,[...guideLow]);await finish(g,2080);
  await proof(g,true,true);await grade(g,true);
  await probe(g,'g8');
  await proof(g,true,false);await off(g,'check');
  await probe(g,'s4');
  await proof(g,true,false);await complete(g,'isolated',2080);await grade(g,true);
  await witness(g,'k2',72);
  await proof(g,true,true);await hide(g,'result');await grade(g,false,[true,true,true,false,true]);
  await witness(g,'k2',74);
  await proof(g,true,true);await hide(g,'result');await grade(g,true);
  A.deepEqual(await g.evaluate(()=>[__osc.writes,__osc.buffers,__osc.sources,__osc.armed]),[0,0,0,0]);
  await g.close();

  const t=await open(true);
  await t.locator('[data-osc-case=transfer]').press('Enter');await key(t,'read');
  await travel(t,'reference','console');
  for(const id of ['p16','g8'])await edit(t,'stop',id,'enable');
  await edit(t,'coupler','gp','enable');await travel(t,'console','review');
  await probe(t,'g8');await witness(t,'k1',48);
  await q(t,'visual-only').check();await complete(t,'target',2440);await proof(t,true,false);
  await q(t,'visual-only').uncheck();
  await start(t,'mix');await timeline(t,[...heldLow,...heldTargetHigh,heldSentinel]);await finish(t,2440,true);await off(t,'check');
  await start(t,'isolated');await timeline(t,[...heldLow]);await finish(t,2440,true);await off(t,'check');
  await start(t,'target');await timeline(t,[...heldLow,...heldTargetHigh]);await finish(t,2440,true);
  await proof(t,true,true);await grade(t,true);
  A.deepEqual(await t.evaluate(()=>[__osc.writes,__osc.buffers,__osc.sources,__osc.armed]),[0,3,3,3]);
  await key(t,'reset');await panel(t,'reference');await hide(t,'result');await off(t,'check');await t.close();

  A.deepEqual({errors,outside},{errors:[],outside:[]});
  console.log(JSON.stringify({browser:run.engine,version:run.browser.version(),passed:true,modality:'dry audio lifecycle + visual modality receipts',scenarios:['320px trusted guide touch/Canvas','320px held keyboard/native','wrong heard-equivalent foil fails','scope and sparse observation rejected','target + isolated same modality only','probe and witness invalidation scopes','explicit reset, zero storage writes']},null,2));
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
