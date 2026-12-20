/* M344 real AudioContext through trusted gestures. Not physical speaker or
   learner evidence. The visual fixture separately requires coverage. */
const A=require('node:assert/strict');
const {open}=require('./m344-hemiola-runner.cjs');

(async()=>{
 const run=await open();
 try{
  const p=await run.browser.newPage({viewport:{width:1120,height:790},hasTouch:true});
  const errors=[];p.on('pageerror',e=>errors.push(e.stack??String(e)));
  await p.addInitScript(()=>{
   const C=window.AudioContext??window.webkitAudioContext;
   const state=window.__hbLive={rows:[],droppedFrames:0,explicitPlayClicks:0};
   let ignoreUntil=0;
   const raf=window.requestAnimationFrame.bind(window);
   window.requestAnimationFrame=f=>raf(function next(now){
    if(now<ignoreUntil){state.droppedFrames++;raf(next);}
    else f(now);
   });
   const sb=C.prototype.createBufferSource;
   C.prototype.createBufferSource=function(...args){
    const source=sb.apply(this,args),nativeStart=source.start,nativeStop=source.stop;
    let row;
    source.addEventListener('ended',()=>{
     if(row){row.ended=true;row.endClock=this.currentTime;row.endState=this.state;}
    });
    source.start=(...params)=>{
     const b=source.buffer;
     row={contextRate:this.sampleRate,bufferRate:b.sampleRate,samples:b.length,origin:params[0],
      state:this.state,ended:false,stoppedBeforeEnd:false};
     state.rows.push(row);if(state.rows.length===1)ignoreUntil=performance.now()+610;
     return nativeStart.apply(source,params);
    };
    source.stop=(...params)=>{
     if(row&&!row.ended)row.stoppedBeforeEnd=true;
     return nativeStop.apply(source,params);
    };
    return source;
   };
   document.addEventListener('click',e=>{
    if(e.isTrusted&&e.target.closest('[data-hb-play]'))state.explicitPlayClicks++;
   },true);
  });
  const q=id=>p.locator('#hb-'+id),play=id=>p.locator('[data-hb-play="'+id+'"]');
  await p.goto(run.origin+'/hemiola-bridge.html');
  await p.waitForFunction(()=>document.querySelector('#hb-stage-shell')?.dataset.renderer==='canvas');
  A.equal(await p.evaluate(()=>window.__hbLive.rows.length),0,'page autoplays');
  await q('open').tap();
  A.equal(await q('visual').isChecked(),false,'audio should be available on user choice');
  A.equal(await p.evaluate(()=>window.__hbLive.rows.length),0,'opening score auto-starts sound');
  await play('score').tap();
  await p.waitForFunction(()=>document.querySelector('[data-hb-proof="score"]')?.dataset.complete==='true',undefined,{timeout:9000});
  await play('a').tap();
  await p.waitForFunction(()=>__hbLive.rows.length===2,undefined,{timeout:4000});
  await q('stop').tap();
  await p.waitForFunction(()=>document.querySelector('#hb-stop').disabled);
  const report=await p.evaluate(()=>({...window.__hbLive,
   score:document.querySelector('[data-hb-proof="score"]').dataset.complete,
   stopped:document.querySelector('[data-hb-proof="a"]').dataset.complete}));
  A.equal(report.explicitPlayClicks,2);
  A.equal(report.score,'true');A.equal(report.stopped,'false');
  A.ok(report.droppedFrames>0,'test did not enforce a real renderer-clock gap');
  for(const row of report.rows){A.equal(row.bufferRate,48000);A.equal(row.samples,99840);A.equal(row.state,'running');A.ok(row.origin>0);}
  A.equal(report.rows[0].ended,true);A.equal(report.rows[0].stoppedBeforeEnd,false);
  A.equal(report.rows[1].stoppedBeforeEnd,true);A.deepEqual(errors,[]);
  console.log(JSON.stringify({engine:run.engine,version:run.browser.version(),...report},null,2));
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
