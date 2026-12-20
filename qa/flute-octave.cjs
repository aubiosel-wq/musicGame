/* M348 production UI and AudioContext lifecycle, trusted touch and native keyboard. */
const A=require('node:assert/strict');
const {open,CASES,CLIPS,RATE}=require('./flute-octave-pcm.cjs');
const q=(p,part)=>p.locator('#fo-'+part);
const station=(p,id)=>p.locator('button[data-fo-station="'+id+'"]');
const cases=(p,id)=>p.locator('button[data-fo-case="'+id+'"]');
const receipt=(p,id)=>p.locator('[data-fo-receipt="'+id+'"]');
const all=['reference','a','b'];
const correct='old-f-absent';
const witnessSamples=[137,3899,6800,9743,12521,19025,23501,34081,38334,41999];
const key=async locator=>await locator.press('Enter');

async function noGrade(p){
  A.equal(await q(p,'result').getAttribute('data-passed'),null,'grade disclosed without Check');
  A.equal(await p.locator('main [data-answer],main [data-solution],[data-fo-correct]').count(),0,'answer-labelled DOM before Check');
}
async function completed(p,id,mode){
  await p.waitForFunction(k=>document.querySelector('[data-fo-receipt="'+k+'"]')?.dataset.completed==='true',id,{timeout:7000});
  A.equal(await receipt(p,id).getAttribute('data-mode'),mode,id+' incorrect presentation modality');
  A.ok(await q(p,'stop').isDisabled(),'transport remained active after receipt');
}
async function empty(p){
  for(const id of all)A.equal(await receipt(p,id).getAttribute('data-completed'),'false',id+' appeared completed before deliberate presentation');
  A.ok(await q(p,'write').isDisabled(),'write unlocked before evidence');
  A.ok(await q(p,'check').isDisabled(),'grade unlocked before evidence');
  A.equal(await q(p,'spectrum').isVisible(),false,'coefficients exposed before station observation');
  await noGrade(p);
}
async function inspectSpectrum(p,id,spec){
  A.ok(await q(p,'spectrum').isVisible(),'completed observation lacks spectrum table');
  const spectrum=spec===undefined?null:CLIPS[spec];
  const rows={};
  for(const k of [1,2,4]){
    const loc=q(p,'spectrum').locator('[data-fo-bin="'+k+'"]');
    A.equal(await loc.count(),1,id+' spectrum missing multiplier '+k);
    rows[k]={text:(await loc.innerText()).trim(),amplitude:await loc.getAttribute('data-amplitude')};
    A.ok(rows[k].text,id+' coefficient has no accessible text');
    if(spectrum){
      const expected=spectrum.partials.find(([n])=>n===k)?.[1]??0;
      A.equal(Number(rows[k].amplitude),expected,id+' coefficient table disagrees at '+k+'f');
      A.notEqual(rows[k].amplitude,null,id+' missing stable amplitude witness');
    }
  }
  return rows;
}

(async()=>{
  const run=await open(),errors=[],external=[];
  try{
    async function view(fallback){
      const p=await run.browser.newPage({viewport:{width:320,height:680},hasTouch:true,reducedMotion:fallback?'reduce':'no-preference'});
      p.on('pageerror',e=>errors.push(String(e.stack??e)));
      p.on('response',r=>{if(r.url().startsWith(run.origin+'/')&&r.status()>=400)errors.push(String(r.status())+' '+r.url());});
      await p.route('**/*',r=>{
        const u=r.request().url();
        if(u.startsWith(run.origin+'/')||u.startsWith('data:')||u.startsWith('blob:'))return r.continue();
        external.push(u);return r.abort();
      });
      await p.addInitScript(({native,indices})=>{
        const d=window.__foQA={starts:[],entries:0,touches:0,writes:0};
        if(native)HTMLCanvasElement.prototype.getContext=()=>null;
        for(const method of ['setItem','removeItem','clear']){
          const f=Storage.prototype[method];
          Storage.prototype[method]=function(...args){d.writes++;return f.apply(this,args);};
        }
        document.addEventListener('keydown',e=>{if(e.isTrusted&&e.key==='Enter')d.entries++;},true);
        document.addEventListener('touchstart',e=>{if(e.isTrusted&&e.target.id==='fo-canvas')d.touches++;},true);
        const Audio=window.AudioContext??window.webkitAudioContext;
        if(!Audio)return;
        const original=Audio.prototype.createBufferSource;
        Audio.prototype.createBufferSource=function(...args){
          const node=original.apply(this,args),start=node.start.bind(node),stop=node.stop.bind(node);
          let row;
          node.start=(...params)=>{
            const b=node.buffer;
            d.ctx=this;
            row={bufferRate:b?.sampleRate,samples:b?.length,origin:params[0],running:this.state,callAt:this.currentTime,
              endedAt:null,stoppedAt:null,wave:b?indices.map(i=>b.getChannelData(0)[i]):null};
            d.starts.push(row); return start(...params);
          };
          node.stop=(...params)=>{
            if(row&&row.endedAt===null)row.stoppedAt=this.currentTime;
            return stop(...params);
          };
          node.addEventListener('ended',()=>{if(row)row.endedAt=this.currentTime;});
          return node;
        };
      },{native:fallback,indices:witnessSamples});
      A.equal((await p.goto(run.origin+'/flute-octave.html')).status(),200);
      await p.waitForFunction(mode=>document.querySelector('#fo-stage')?.dataset.renderer===mode,fallback?'native':'canvas',{timeout:7000});
      A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320,'unexpected horizontal overflow at 320 CSS px');
      await empty(p);
      A.equal(await p.evaluate(()=>__foQA.starts.length),0,'native output starts before user intent');
      A.equal(await q(p,'canvas').isVisible(),!fallback,'noCanvas alternative rendered incorrectly');
      return p;
    }
    async function targets(p){
      const rows=[];
      const controls=[...all.map(id=>[id,station(p,id)]),...['play','stop','candidate','basis','write','check'].map(id=>[id,q(p,id)])];
      for(const [id,loc] of controls){
        const box=await loc.boundingBox();
        A.ok(box&&Math.min(box.width,box.height)>=44,id+' touch target under 44 CSS px: '+JSON.stringify(box));
        rows.push([id,Math.round(box.width*10)/10,Math.round(box.height*10)/10]);
      }
      return rows;
    }
    async function projectTap(p,id){
      const c=q(p,'canvas');
      await c.scrollIntoViewIfNeeded();
      const area=await c.evaluate(async (canvas,id)=>{
        const {projectFluteOctave}=await import('/src/flute-octave-scene.js');
        const {getStudy}=await import('/src/flute-octave-model.js');
        const stage=document.querySelector('#fo-stage'),study=getStudy('guide');
        const projected=projectFluteOctave(canvas.clientWidth,canvas.clientHeight,{study,caseId:'guide',station:stage.dataset.station});
        const target=projected?.targets.find(x=>x.id===id);
        if(!target)return null;
        const b=canvas.getBoundingClientRect();
        const {data}=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
        const palette=new Set();
        for(let i=0;i<data.length;i+=4*131)if(data[i+3])palette.add(Array.from(data.slice(i,i+3)).join(','));
        return {width:target.w,height:target.h,x:b.left+target.x+target.w/2,y:b.top+target.y+target.h/2,palette:palette.size};
      },id);
      A.ok(area&&area.width>=44&&area.height>=44&&area.palette>=12,'render/projected target invalid: '+JSON.stringify(area));
      await p.touchscreen.tap(area.x,area.y);
      A.equal(await q(p,'stage').getAttribute('data-station'),id,'trusted canvas touch failed to select bay');
      A.ok(await p.evaluate(()=>__foQA.touches)>0,'touch was not trusted on canvas');
      A.equal(await p.evaluate(()=>__foQA.starts.length),0,'choosing station unexpectedly starts sound');
      A.equal(await receipt(p,id).getAttribute('data-completed'),'false','choosing station grants observation');
      A.equal(await q(p,'spectrum').isVisible(),false,'choosing station exposed unobserved coefficients');
      await noGrade(p);
      return area;
    }
    async function choose(p,id){
      await key(station(p,id));
      A.equal(await q(p,'stage').getAttribute('data-station'),id,'keyboard did not select requested station');
    }
    async function play(p,id,mode){
      await choose(p,id);
      await key(q(p,'play'));
      await completed(p,id,mode);
    }
    async function commitAndCheck(p,id,basis,passed){
      await q(p,'candidate').selectOption(id);
      await q(p,'basis').selectOption(basis);
      A.ok(await q(p,'check').isDisabled(),'draft grading available before write');
      await noGrade(p);
      await key(q(p,'write'));
      await noGrade(p);
      A.ok(await q(p,'check').isEnabled(),'written draft cannot be explicitly checked');
      await key(q(p,'check'));
      A.equal(await q(p,'result').getAttribute('data-passed'),String(passed),'unexpected grade for '+[id,basis].join('/'));
    }

    const full=await view(false),nativeTargets=await targets(full),projected=await projectTap(full,'b');
    // Prove real native cancellation: wait for source.start, then stop while
    // still in its playback window, wait past duration and reject a receipt.
    await key(q(full,'play'));
    await full.waitForFunction(()=>__foQA.starts.length===1,{},{timeout:5000});
    A.ok(await q(full,'stop').isEnabled(),'real native clip not cancellable');
    await key(q(full,'stop'));
    await full.waitForTimeout(1030);
    A.equal(await receipt(full,'b').getAttribute('data-completed'),'false','cancelled native clip received credit');
    const canceled=await full.evaluate(()=>__foQA.starts[0]);
    A.equal(canceled.bufferRate,RATE);
    A.equal(canceled.samples,43200);
    A.ok(canceled.running==='running'&&canceled.stoppedAt!==null&&canceled.stoppedAt<canceled.origin+.9,'stop did not cancel scheduled graph: '+JSON.stringify(canceled));
    // A native context interruption is not a visual completion, and does not
    // produce credit. The following trusted Play must recover instead.
    await key(q(full,'play'));
    await full.waitForFunction(()=>__foQA.starts.length===2,{},{timeout:5000});
    await full.evaluate(()=>__foQA.ctx.suspend());
    await full.waitForFunction(()=>document.querySelector('#fo-stop').disabled,{},{timeout:5000});
    A.equal(await receipt(full,'b').getAttribute('data-completed'),'false','suspended native transport received credit');
    const suspended=await full.evaluate(()=>({state:__foQA.ctx.state,row:__foQA.starts[1]}));
    A.equal(suspended.state,'suspended');
    A.ok(suspended.row.stoppedAt!==null,'suspension did not cancel the native source');

    const display={};
    for(const [id,label] of [['reference','reference'],['b','foil'],['a','target']]){
      await play(full,id,'audio');display[id]=await inspectSpectrum(full,id,label);
      if(id!=='a')A.ok(await q(full,'write').isDisabled(),'partial set of stations enabled the write');
      await noGrade(full);
    }
    const natural=await full.evaluate(()=>__foQA.starts.slice(2));
    A.equal(natural.length,3,'unexpected number of deliberate native clips');
    for(const [i,row] of natural.entries()){
      A.equal(row.samples,43200);
      A.equal(row.bufferRate,RATE);
      A.equal(row.running,'running');
      A.equal(row.stoppedAt,null,'natural clip was cut before native end');
      A.ok(Number.isFinite(row.origin)&&row.origin>=row.callAt&&row.endedAt>=row.origin+.885,
        'claimed receipt before the real source clock ended: '+JSON.stringify(row));
      const label=['reference','foil','target'][i], {freq}=CASES.guide, {partials}=CLIPS[label];
      for(const [j,sample] of witnessSamples.entries()){
        const n=sample-3840,env=n<0||sample>=38400?0:Math.min(1,n/576,(38399-sample)/1824);
        const value=partials.reduce((x,[k,g])=>x+g*env*Math.sin(2*Math.PI*freq*k*n/RATE),0);
        A.ok(Math.abs(row.wave[j]-value)<2e-6,label+' emitted wrong native buffer at '+sample);
      }
    }
    await commitAndCheck(full,'b',correct,false);
    await commitAndCheck(full,'a','upper-louder',false);
    await commitAndCheck(full,'a',correct,true);
    await key(cases(full,'transfer'));
    await empty(full);
    A.equal(await q(full,'candidate').inputValue(),'','cross-case candidate leaked');
    A.equal(await q(full,'basis').inputValue(),'','cross-case evidence leaked');

    const native=await view(true),fallbackTargets=await targets(native);
    await key(cases(native,'transfer'));
    await empty(native);
    await q(native,'visual').press('Space');
    A.equal(await q(native,'visual').isChecked(),true,'alternative visual route not keyboard accessible');
    const fallbackBins={};
    for(const [id,label] of [['reference','reference'],['a','foil'],['b','target']]){
      await play(native,id,'visual');fallbackBins[id]=await inspectSpectrum(native,id,label);
    }
    A.equal(await native.evaluate(()=>__foQA.starts.length),0,'visual route actuated audio');
    await commitAndCheck(native,'a',correct,false);
    await commitAndCheck(native,'b','same-fingering',false);
    await commitAndCheck(native,'b',correct,true);
    A.ok(await native.evaluate(()=>__foQA.entries)>=12,'keyboard route lacked trusted keyboard activation');
    await q(native,'visual').press('Space');
    await empty(native);
    A.equal((await full.evaluate(()=>__foQA.writes))+(await native.evaluate(()=>__foQA.writes)),0,'local scoring unexpectedly persisted an observation');
    A.deepEqual(errors,[]);
    A.deepEqual(external,[]);
    console.log(JSON.stringify({engine:run.engine,browserVersion:run.browser.version(),viewport:320,projected,nativeTargets,fallbackTargets,
      actualNativeStarts:natural,canceled,suspended,display,fallbackBins,wrongLouderComponentRejected:true,wrongFingeringProofRejected:true,
      exactBothCasesAccepted:true,scope:'software only; no device, real flute, or learner outcomes'},null,2));
  }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
