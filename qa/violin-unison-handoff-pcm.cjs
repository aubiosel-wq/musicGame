// Native sample evidence at 48 kHz for actual authored-chair stems, not a physical violin claim.
'use strict';
const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {resolve}=require('node:path'),{chromium,webkit}=require('playwright');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6124);
const tree=process.env.QA_TREE||resolve(__dirname,'..'),base='http://127.0.0.1:'+port;
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:tree,env:{...process.env,PORT:String(port)},stdio:'ignore'});
 let browser;
 try{
  for(let n=0;n<150;n++){
   if(await fetch(base+'/').then(r=>r.ok).catch(()=>false))break;
   if(n===149)throw Error('local server failed to open');
   await new Promise(r=>setTimeout(r,55));
  }
  const launch=engine==='chromium'&&process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined;
  browser=await ({chromium,webkit})[engine].launch(launch);
  const page=await browser.newPage();await page.goto(base+'/');
  const proof=await page.evaluate(async()=>{
   const m=await import('/src/violin-unison-handoff-model.js');
   const {renderViolinUnisonHandoff:render}=await import('/src/violin-unison-handoff-audio.js');
   const rate=48000,origin=.050;
   const defs={guide:{chairs:['high','low','low','high'],carry:'p2',other:'p3',moving:'p4',seam:8,tick:.260},
    transfer:{chairs:['high','low','high','low'],carry:'p3',other:'p1',moving:'p4',seam:6,tick:.230}};
   const draft=(id,def,{carry=def.carry,lead=2,early=false}={})=>{
    let d=m.emptyDraft(id);
    def.chairs.forEach((part,i)=>{
     const player='p'+(i+1);
     d=m.update(id,d,{kind:'split',player,value:part});
     d=m.update(id,d,{kind:'entry',player,value:player===carry?'carry':'fresh'});
     if(player!==carry)d=m.update(id,d,{kind:'onset',player,value:early&&player===def.moving?def.seam-1:def.seam});
    });
    return m.update(id,d,{kind:'cue',value:def.seam-lead});
   };
   const plan=(id,d)=>m.auditionPlan(id,'draft',d);
   const stem=(p,chair)=>({ ...p,events:p.events.filter(e=>e.player===chair)});
   async function pcm(p){
    const ctx=new OfflineAudioContext(2,Math.ceil((p.durationMs/1000+origin+.06)*rate),rate);
    render(ctx,p,origin,ctx.destination);
    const b=await ctx.startRendering();
    return [b.getChannelData(0),b.getChannelData(1)];
   }
   function rms(x,a,z){
    const l=Math.max(0,Math.round(a*rate)),r=Math.min(x.length,Math.round(z*rate));
    let acc=0;for(let i=l;i<r;i++)acc+=x[i]*x[i];return Math.sqrt(acc/(r-l));
   }
   const peakDiff=(a,b)=>{
    let max=0;
    for(let ch=0;ch<2;ch++)for(let i=0;i<a[ch].length;i++)max=Math.max(max,Math.abs(a[ch][i]-b[ch][i]));
    return max;
   };
   const facts={};
   for(const [id,def] of Object.entries(defs)){
    const correct=plan(id,draft(id,def)),moved=plan(id,draft(id,def,{lead:1})),
     swapped=plan(id,draft(id,def,{carry:def.other})),early=plan(id,draft(id,def,{early:true}));
    const [c,w,g,e,a,b]=await Promise.all([pcm(stem(correct,def.carry)),pcm(stem(swapped,def.carry)),
     pcm(stem(correct,def.moving)),pcm(stem(early,def.moving)),pcm(correct),pcm(moved)]);
    const seam=origin+def.seam*def.tick;
    const fresh=await Promise.all(['p1','p2','p3','p4'].filter(chair=>chair!==def.carry).map(async chair=>{
     const channels=await pcm({...correct,events:correct.events.filter(e=>e.player===chair&&e.phase==='unis')});
     return {chair,before:channels.map(x=>rms(x,seam-.040,seam-.005)),after:channels.map(x=>rms(x,seam+.055,seam+.078))};
    }));
    facts[id]={rate,frames:a[0].length,cueDifference:peakDiff(a,b),fresh,
     correctAtSeam:c.map(x=>rms(x,seam-.006,seam+.006)),
     resetAtSeam:w.map(x=>rms(x,seam-.006,seam+.006)),
     silentBefore:g.map(x=>rms(x,seam-def.tick*.60,seam-def.tick*.40)),
     prematureBefore:e.map(x=>rms(x,seam-def.tick*.60,seam-def.tick*.40)),
     normalAfter:g.map(x=>rms(x,seam+.055,seam+.078)),
     finalSilence:a.map(x=>rms(x,x.length/rate-.03,x.length/rate))};
   }
   return facts;
  });
  for(const [id,x] of Object.entries(proof)){
   assert.equal(x.rate,48000);assert.ok(x.frames>135000);assert.ok(x.cueDifference<=1e-7,JSON.stringify(x));
   for(let c=0;c<2;c++){
    assert.ok(x.correctAtSeam[c]>.015,JSON.stringify(x));
    assert.ok(x.correctAtSeam[c]>x.resetAtSeam[c]*4,JSON.stringify(x));
    assert.equal(x.silentBefore[c],0);assert.ok(x.prematureBefore[c]>.01);
    assert.ok(x.normalAfter[c]>.01);assert.equal(x.finalSilence[c],0);
   }
   assert.equal(new Set(x.fresh.map(y=>y.chair)).size,3);
   for(const stem of x.fresh){
    assert.ok(stem.before.every(v=>v===0)&&stem.after.every(v=>v>.009),JSON.stringify(stem));
   }
   const louder=id==='guide'?0:1;
   assert.ok(x.correctAtSeam[louder]>x.correctAtSeam[1-louder]*1.18);
  }
  console.log(JSON.stringify({engine,browser:browser.version(),proof}));
 }finally{if(browser)await browser.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
