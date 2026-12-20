/* Product AudioContext scheduling through trusted actions, not a device or listener test. */
const A=require('node:assert/strict');
const {open}=require('./m345-pedal-point-runner.cjs');

(async()=>{
 const run=await open();
 try{
  const p=await run.browser.newPage({viewport:{width:1120,height:790},hasTouch:true});
  const errors=[];p.on('pageerror',e=>errors.push(e.stack??String(e)));
  await p.addInitScript(()=>{
   const C=window.AudioContext??window.webkitAudioContext;
   const data=window.__bpLive={rows:[],droppedFrames:0,playClicks:0};
   let ignoreUntil=0;
   const request=window.requestAnimationFrame.bind(window);
   window.requestAnimationFrame=f=>request(function next(now){
    if(now<ignoreUntil){data.droppedFrames++;request(next);}
    else f(now);
   });
   const bufferSource=C.prototype.createBufferSource;
   C.prototype.createBufferSource=function(...args){
    const source=bufferSource.apply(this,args),start=source.start.bind(source),stop=source.stop.bind(source);
    let row;
    source.addEventListener('ended',()=>{if(row){row.ended=true;row.endClock=this.currentTime;row.endState=this.state;}});
    source.start=(...args)=>{
     const b=source.buffer;
     row={contextRate:this.sampleRate,bufferRate:b.sampleRate,samples:b.length,state:this.state,origin:args[0],ended:false,stoppedBeforeEnd:false,stopClock:null};
     data.rows.push(row);
     if(data.rows.length===1)ignoreUntil=performance.now()+620;
     return start(...args);
    };
    source.stop=(...args)=>{
     if(row&&!row.ended){row.stoppedBeforeEnd=true;row.stopClock=this.currentTime;}
     return stop(...args);
    };
    data.context=this;
    return source;
   };
   document.addEventListener('click',e=>{if(e.isTrusted&&e.target.closest('[data-bp-play]'))data.playClicks++;},true);
  });
  const q=id=>p.locator('#bp-'+id),play=id=>p.locator('[data-bp-play="'+id+'"]');
  A.equal((await p.goto(run.origin+'/bass-pedal-point.html')).status(),200);
  await p.waitForFunction(()=>document.querySelector('#bp-stage-shell')?.dataset.renderer==='canvas');
  A.equal(await p.evaluate(()=>__bpLive.rows.length),0,'page started audio without trust');
  await q('open').tap();A.equal(await q('mode').isChecked(),false);
  await q('version').selectOption('a'); await q('members-0').selectOption('member');
  A.equal(await p.evaluate(()=>__bpLive.rows.length),0,'source created during a score open/edit');
  await play('a').tap();
  await p.waitForFunction(()=>document.querySelector('[data-bp-proof="a"]')?.dataset.complete==='true',undefined,{timeout:9500});
  await play('b').tap();
  // Require scheduling AND some elapsed native time after the first written
  // attack before stopping; an unscheduled or purely visual stop is not evidence.
  await p.waitForFunction(()=>__bpLive.rows.length===2&&__bpLive.context.currentTime>=__bpLive.rows[1].origin+.13,undefined,{timeout:4000});
  await q('stop').tap();
  await p.waitForFunction(()=>document.querySelector('#bp-stop').disabled);
  const report=await p.evaluate(()=>({
    rows:__bpLive.rows,droppedFrames:__bpLive.droppedFrames,playClicks:__bpLive.playClicks,
    complete:document.querySelector('[data-bp-proof="a"]').dataset.complete,
    cancelled:document.querySelector('[data-bp-proof="b"]').dataset.complete
  }));
  A.equal(report.playClicks,2);
  A.equal(report.complete,'true');A.equal(report.cancelled,'false');
  A.ok(report.droppedFrames>0,'instrumentation did not enforce a visual gap during real audio');
  for(const row of report.rows){A.equal(row.bufferRate,48000);A.equal(row.samples,89280);A.equal(row.state,'running');A.ok(row.origin>0);}
  const [natural,manual]=report.rows;
  A.equal(natural.ended,true);A.equal(natural.stoppedBeforeEnd,false);
  A.equal(natural.endState,'running');A.ok(natural.endClock>=natural.origin+1.86-.012);
  A.equal(manual.stoppedBeforeEnd,true);A.ok(manual.stopClock>manual.origin+.1&&manual.stopClock<manual.origin+1.86);
  A.deepEqual(errors,[]);
  console.log(JSON.stringify({engine:run.engine,version:run.browser.version(),...report},null,2));
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
