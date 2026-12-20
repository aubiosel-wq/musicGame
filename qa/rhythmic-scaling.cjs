/* Production UI at 320px, trusted touch + keyboard/noCanvas, and native audio transport. */
const A=require('node:assert/strict');
const {open,source,rate}=require('./rhythmic-scaling-pcm.cjs');

const rightBasis='scale-each-on-fixed-grid';
const paths=['reference','draft','tempo-only'];
const q=(p,k)=>p.locator('#rs-'+k);
const playback=(p,k)=>p.locator('[data-rs-play="'+k+'"]');
const receipt=(p,k)=>p.locator('[data-rs-receipt="'+k+'"]');
const uiCase=(p,k)=>p.locator('[data-rs-case="'+k+'"]');
const readDraft=(p,key='draft')=>q(p,key).getAttribute('data-steps');
const charts=[];
async function timeline(p,id,take,values){
 const s=source[id],tempo=take==='tempo-only',steps=values??(take==='reference'||tempo?s.base:s.scaled);
 const tick=tempo?s.tempoStep:s.stepMs;
 let at=100;
 const score=steps.map((n,i)=>{
  const end=at+n*tick, pitch=s.notes[i];
  const row=[pitch===null?'rest':'note',at,end,pitch,i];at=end;return row;
 });
 const clicks=[];
 for(let ms=100;ms<at;ms+=2*tick)clicks.push(['click',ms,ms+18,null,null]);
 const expected=[...score,...clicks].sort((a,b)=>a[1]-b[1]||(a[0]==='click'?-1:1));
 const actual=await q(p,'timeline').locator('li').evaluateAll(rows=>rows.map(({dataset:d})=>
  [d.role,Number(d.atMs),Number(d.endMs),d.pitch===''?null:Number(d.pitch),d.segment===''?null:Number(d.segment)]));
 A.deepEqual(actual,expected,id+'/'+take+' actual timeline ledger does not match the shared physical clock and separate rest windows');
 return actual.length;
}
async function noGrade(p){
 A.equal(await q(p,'result').getAttribute('data-passed'),null,'grade disclosed before explicit check');
 A.equal(await p.locator('main [data-answer],main [data-solution],main [data-correct]').count(),0,'answer-labelled element before grade');
}
async function active(p,k){
 await p.waitForFunction(source=>document.querySelector('#rs-stage-shell')?.dataset.playing===source,k);
 A.ok(await q(p,'stop').isEnabled(),'transport not stoppable '+k);
}
async function finish(p,k,mode){
 await p.waitForFunction(k=>document.querySelector('[data-rs-receipt="'+k+'"]')?.dataset.completed==='true',k,{timeout:9000});
 A.equal(await receipt(p,k).getAttribute('data-mode'),mode,k+' incorrectly witnessed playback modality');
 A.ok(await q(p,'stop').isDisabled(),'transport still active after '+k);
}

(async()=>{
 const run=await open(),errors=[],outside=[];
 try{
  async function view(native){
   const p=await run.browser.newPage({viewport:{width:320,height:680},hasTouch:true,reducedMotion:native?'reduce':'no-preference'});
   p.on('pageerror',e=>errors.push(e.stack??String(e)));
   p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(run.origin+'/'))errors.push(String(r.status())+' '+r.url());});
   await p.route('**/*',r=>{
    const url=r.request().url();if(url.startsWith(run.origin+'/'))return r.continue();
    if(url.startsWith('data:')||url.startsWith('blob:'))return r.continue();
    outside.push(url);return r.abort();
   });
   await p.addInitScript(native=>{
    const d=window.__rsQA={rows:[],trustedEnter:0,canvasTouches:0,storage:0};
    if(native)HTMLCanvasElement.prototype.getContext=()=>null;
    for(const method of ['setItem','removeItem','clear']){
     const original=Storage.prototype[method];
     Storage.prototype[method]=function(...args){d.storage++;return original.apply(this,args);};
    }
    document.addEventListener('keydown',e=>{if(e.isTrusted&&e.key==='Enter')d.trustedEnter++;},true);
    document.addEventListener('touchstart',e=>{if(e.isTrusted&&e.target.id==='rs-canvas')d.canvasTouches++;},true);
    const Audio=window.AudioContext??window.webkitAudioContext;
    if(!Audio)return;
    const create=Audio.prototype.createBufferSource;
    Audio.prototype.createBufferSource=function(...args){
     const node=create.apply(this,args),start=node.start.bind(node),stop=node.stop.bind(node);
     let row;
     node.start=(...args)=>{
      const b=node.buffer;
      d.context=this;
      row={bufferRate:b?.sampleRate,samples:b?.length,origin:args[0],startedAt:this.currentTime,state:this.state,endAt:null,stoppedAt:null};
      d.rows.push(row);
      return start(...args);
     };
     node.stop=(...args)=>{
      if(row&&row.endAt===null)row.stoppedAt=this.currentTime;
      return stop(...args);
     };
     node.addEventListener('ended',()=>{if(row)row.endAt=this.currentTime;});
     return node;
    };
   },native);
   A.equal((await p.goto(run.origin+'/rhythmic-scaling.html')).status(),200);
   await p.waitForFunction(renderer=>{
    const d=document.querySelector('#rs-stage-shell')?.dataset;
    return d?.ready==='true'&&d.renderer===renderer;
   },native?'native':'canvas2d');
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320,'horizontal overflow');
   A.equal(await p.evaluate(()=>__rsQA.rows.length),0,'audio before action');
   await noGrade(p);
   if(native)A.equal(await q(p,'canvas').isVisible(),false,'native fallback must not require canvas');
   else{
    const markers=await q(p,'canvas').evaluate(canvas=>{
     const {data}=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
     const colors=new Set();
     for(let i=0;i<data.length;i+=103*4)if(data[i+3])colors.add(data.slice(i,i+3).join(','));
     return {w:canvas.width,h:canvas.height,colors:colors.size};
    });
    A.ok(markers.w>100&&markers.h>100&&markers.colors>18,'blank projective view');
    charts.push(markers);
   }
   return p;
  }
  async function selectAndOpen(p,id,mode){
   await uiCase(p,id)[mode](...(mode==='press'?['Enter']:[]));
   await q(p,'open')[mode](...(mode==='press'?['Enter']:[]));
   await q(p,'work').waitFor({state:'visible'});
   A.match(await readDraft(p),/^,{4}$/,'initial draft is pre-filled '+id);
   A.ok(await q(p,'check').isDisabled(),'grade available before completed write');
   for(const k of paths)A.equal(await receipt(p,k).getAttribute('data-completed'),'false');
   await noGrade(p);
   A.equal(await playback(p,'tempo-only').isVisible(),false,'worked foil shown before independent check');
   const targets=[];
   for(const k of ['step-0','step-1','step-2','step-3','step-4','basis','write','check']){
    const b=await q(p,k).boundingBox();
    A.ok(b&&b.width>=44&&b.height>=44,k+' must keep 44 CSS pixels on 320px viewport: '+JSON.stringify(b));
    targets.push([k,Math.round(b.width),Math.round(b.height)]);
   }
   return targets;
  }
  async function edit(p,values,basis,{old}={}){
   const before=await readDraft(p);
   if(old!==undefined)A.equal(before,old,'wrong committed starting draft');
   for(let i=0;i<values.length;i++)await q(p,'step-'+i).selectOption(String(values[i]));
   await q(p,'basis').selectOption(basis);
   A.equal(await readDraft(p),before,'preselection mutated committed draft');
   A.equal(await readDraft(p,'pending'),values.join(','),'preselection omitted a span');
   A.ok(await q(p,'check').isDisabled(),'unsaved edit must be committed before checking');
   await q(p,'write').press('Enter');
   A.equal(await readDraft(p),values.join(','),'write lost a duration value or an interior rest');
   A.ok(await q(p,'check').isEnabled(),'complete committed draft must be gradable');
   await noGrade(p);
  }
  async function grade(p,good,wrong=[]){
   await q(p,'check').press('Enter');
   A.equal(await q(p,'result').getAttribute('data-passed'),String(good),'unexpected grade');
   const rows=q(p,'result').locator('[data-rs-segment][data-correct]');
   A.equal(await rows.count(),5,'per-segment feedback missing');
   for(let i=0;i<5;i++){
    const row=q(p,'result').locator('[data-rs-segment="'+i+'"]');
    A.equal(await row.getAttribute('data-correct'),String(!wrong.includes(i)),'incorrect individual span '+i);
   }
  }

  const touch=await view(false),guide=source.guide;
  const guideTargets=await selectAndOpen(touch,'guide','tap');
  // Canvas owns the spatial timeline; a trusted tap must give focus but not edit.
  await q(touch,'canvas').scrollIntoViewIfNeeded();
  const targets=await q(touch,'canvas').evaluate(async canvas=>{
   const {projectRhythmicScaling}=await import('/src/rhythmic-scaling-scene.js');
   const {getStudy,emptyDraft}=await import('/src/rhythmic-scaling-model.js');
   const box=canvas.getBoundingClientRect();
   const study=getStudy('guide'),draft=emptyDraft('guide');
   const result=projectRhythmicScaling(box.width,box.height,study,{draft,pending:draft,opened:true,editing:true,playing:null,selected:null});
   return result.targets.map(t=>({i:t.index,x:t.x,y:t.y,w:t.w,h:t.h}));
  });
  A.equal(targets.length,5,'missing projected edit target');
  const hit=targets.find(x=>x.i===1);
  A.ok(hit&&hit.w>=44&&hit.h>=44,'reachable 44px projected rest target');
  await q(touch,'canvas').tap({position:{x:hit.x+hit.w/2,y:hit.y+hit.h/2}});
  A.equal(await touch.evaluate(()=>document.activeElement?.id),'rs-step-1','projected rest failed to focus matching edit');
  A.equal(await readDraft(touch),',,,,','projected focus wrote the answer');
  A.equal(await touch.evaluate(()=>__rsQA.canvasTouches),1,'projected interaction was not trusted touch');
  await edit(touch,guide.foil,rightBasis);await grade(touch,false,[1,2]);
  A.equal(await playback(touch,'tempo-only').isVisible(),false,'same-total false draft unlocks worked foil');
  await edit(touch,guide.scaled,'change-global-tempo',{old:guide.foil.join(',')});await grade(touch,false);
  A.equal(await playback(touch,'tempo-only').isVisible(),false,'changing tempo cannot unlock worked foil');
  await edit(touch,guide.scaled,rightBasis,{old:guide.scaled.join(',')});await grade(touch,true);
  A.equal(await touch.evaluate(()=>__rsQA.rows.length),0,'audio during edits or checking');
  await playback(touch,'reference').tap();await active(touch,'reference');await timeline(touch,'guide','reference');await finish(touch,'reference','audio');
  await playback(touch,'draft').tap();await active(touch,'draft');await timeline(touch,'guide','draft');
  await touch.waitForFunction(()=>{
   const d=window.__rsQA;
   return d.rows.length===2&&d.context.currentTime>=d.rows[1].origin+.18;
  },null,{timeout:5000});
  await q(touch,'stop').tap();
  A.equal(await receipt(touch,'draft').getAttribute('data-completed'),'false','cancelled draft recorded as finished');
  A.equal(await receipt(touch,'reference').getAttribute('data-completed'),'true','independent reference witness lost on stopping draft');
  await playback(touch,'tempo-only').tap();await active(touch,'tempo-only');await timeline(touch,'guide','tempo-only');await finish(touch,'tempo-only','audio');
  const live=await touch.evaluate(()=>__rsQA.rows);
  A.deepEqual(live.map(r=>[r.bufferRate,r.samples,r.state]),[[rate,94080,'running'],[rate,178560,'running'],[rate,178560,'running']]);
  for(const [i,r] of live.entries()){
   A.ok(r.origin>=r.startedAt&&r.origin>0,'fixture did not use an actual scheduled native start');
   if(i===1)A.ok(r.stoppedAt>=r.origin+.16&&r.stoppedAt<r.origin+3.72,'no independently timed native stop');
   else{
    A.equal(r.stoppedAt,null,'natural completion explicitly stopped');
    A.ok(r.endAt>=r.origin+r.samples/rate-.02,'audio did not naturally finish');
   }
  }
  // Interrupt across the AudioContext lifecycle, not merely using the app
  // Stop button. Clear old credits by an explicit modality reset first.
  await q(touch,'mode').check();
  await q(touch,'mode').uncheck();
  A.equal(await receipt(touch,'reference').getAttribute('data-completed'),'false');
  await playback(touch,'reference').tap();await active(touch,'reference');
  await touch.waitForFunction(()=>{
   const d=window.__rsQA;
   return d.rows.length===4&&d.context.currentTime>=d.rows[3].origin+.18;
  },null,{timeout:5000});
  await touch.evaluate(()=>__rsQA.context.suspend());
  await touch.waitForFunction(()=>document.querySelector('#rs-stop')?.disabled);
  A.equal(await receipt(touch,'reference').getAttribute('data-completed'),'false','suspended clock granted a natural completion receipt');
  const suspension=await touch.evaluate(()=>({state:__rsQA.context.state,row:__rsQA.rows[3]}));
  A.equal(suspension.state,'suspended');
  A.ok(suspension.row.stoppedAt>=suspension.row.origin+.16&&suspension.row.stoppedAt<suspension.row.origin+1.96,
   'suspension did not abort the actual source');
  await touch.close();

  const key=await view(true),transfer=source.transfer;
  const transferTargets=await selectAndOpen(key,'transfer','press');
  await edit(key,transfer.foil,rightBasis);await grade(key,false,[1,2]);
  await edit(key,transfer.scaled,rightBasis,{old:transfer.foil.join(',')});await grade(key,true);
  await q(key,'mode').check();
  await playback(key,'draft').press('Enter');await active(key,'draft');await timeline(key,'transfer','draft');await finish(key,'draft','visual');
  A.equal(await key.evaluate(()=>__rsQA.rows.length),0,'visual-only fallback started native audio');
  A.ok(await key.evaluate(()=>__rsQA.trustedEnter)>=6,'no real keyboard workflow exercised');
  A.equal(await key.evaluate(()=>__rsQA.storage),0,'new room wrote persistent data without an export/save action');
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine:run.engine,browserVersion:run.browser.version(),viewport:320,guideTargets,transferTargets,
   canvas:charts[0],projectedRestTarget:hit,nativeNoCanvas:true,live,suspension,wrongSameTotalRejected:true,exactBothRatiosAccepted:true,
   correctDurationsWrongTempoReasonRejected:true,cancelledDraftNotCompleted:true,scope:'software; no device audio or learner outcomes'},null,2));
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
