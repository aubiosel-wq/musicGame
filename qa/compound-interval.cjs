/* M349 production UI, trusted touch/keyboard, and AudioContext lifecycle. */
const A=require('node:assert/strict');
const {open,CASES,RATE,length,sampleAt}=require('./compound-interval-pcm.cjs');
const q=(p,part)=>p.locator('#ci-'+part);
const station=(p,id)=>p.locator('button[data-ci-station="'+id+'"]');
const caseButton=(p,id)=>p.locator('button[data-ci-case="'+id+'"]');
const receipt=(p,id,view)=>p.locator('[data-ci-receipt="'+id+'-'+view+'"]');
const note=(p,id)=>q(p,'transcript').locator('[data-ci-note="'+id+'"]');
const keys=['full-number','full-quality','folded-number','folded-quality'];
const good='same-sound-different-spelling';
const indices=[0,3255,4099,6201,9371,13987,16111,19341,23953,29741,33899,36773];
const key=async loc=>await loc.press('Enter');

async function noResult(p){
  A.equal(await q(p,'result').getAttribute('data-passed'),null,'grade disclosed without explicit check');
  A.equal(await p.locator('main [data-answer],main [data-solution],[data-ci-correct]').count(),0,'answer-labelled DOM before check');
}
async function gatherReceipts(p){
  const rows={};
  for(const id of ['a','b'])for(const v of ['full','fold']){
    const loc=receipt(p,id,v);
    rows[id+'-'+v]=[await loc.getAttribute('data-completed'),await loc.getAttribute('data-mode')];
  }
  return rows;
}
async function empty(p){
  for(const [id,row] of Object.entries(await gatherReceipts(p)))A.equal(row[0],'false',id+' inherited a receipt without observation');
  A.ok(await q(p,'write').isDisabled(),'write unlocked before compare');
  A.ok(await q(p,'check').isDisabled(),'check unlocked before compare');
  A.equal(await q(p,'transcript').isVisible(),false,'sample transcript shown before playback or presentation');
  await noResult(p);
}
async function setStation(p,id){
  await key(station(p,id));
  A.equal(await q(p,'stage').getAttribute('data-station'),id,'native station rejected trusted Enter');
}
async function setView(p,wanted){
  const before=await q(p,'stage').getAttribute('data-view');
  if(before!==wanted)await key(q(p,'lift'));
  await p.waitForFunction(v=>document.querySelector('#ci-stage').dataset.view===v&&!document.querySelector('#ci-lift').disabled,wanted,{timeout:3500});
}
async function completed(p,id,view,mode){
  const target=id+'-'+view;
  await p.waitForFunction(target=>document.querySelector('[data-ci-receipt="'+target+'"]')?.dataset.completed==='true',target,{timeout:7000});
  A.equal(await receipt(p,id,view).getAttribute('data-mode'),mode,target+' wrong presentation modality');
  A.ok(await q(p,'stop').isDisabled(),'transport remains active after an observation');
}
async function play(p,id,view,mode,spec){
  await setStation(p,id);
  await setView(p,view);
  await key(q(p,'play'));
  await completed(p,id,view,mode);
  const observed=[spec.lower,spec[view][id]];
  A.ok(await q(p,'transcript').isVisible(),'completed sample lacks accessible transcript');
  for(const [j,k] of ['lower','upper'].entries()){
    const item=note(p,k),[midi,written]=observed[j];
    A.equal(await item.getAttribute('data-midi'),String(midi),id+'/'+view+' wrong actual '+k+' pitch');
    const visible=(await item.innerText()).replaceAll(' ','');
    A.ok(visible.includes(written)||await item.getAttribute('data-note')===written,id+'/'+view+' transcript lost written spelling: '+visible);
  }
  await noResult(p);
}
async function write(p,spec,reason,alter){
  for(const id of ['a','b'])for(const [j,field] of keys.entries()){
    const value=alter?.id===id&&alter?.field===field?alter.value:spec.labels[id][j];
    await q(p,id+'-'+field).selectOption(String(value));
  }
  await q(p,'reason').selectOption(reason);
  await noResult(p);
  A.ok(await q(p,'check').isDisabled(),'review available before the explicit write');
  await key(q(p,'write'));
  await noResult(p);
  A.ok(await q(p,'check').isEnabled(),'written record cannot be checked');
  await key(q(p,'check'));
  A.equal(await q(p,'result').getAttribute('data-passed'),String(reason===good&&!alter),
    'unexpected grade for '+JSON.stringify({reason,alter}));
}

(async()=>{
  const run=await open(),errors=[],external=[];
  try{
    async function page(fallback){
      const p=await run.browser.newPage({viewport:{width:320,height:680},hasTouch:true,reducedMotion:fallback?'reduce':'no-preference'});
      p.on('pageerror',e=>errors.push(String(e.stack??e)));
      p.on('response',r=>{if(r.url().startsWith(run.origin+'/')&&r.status()>=400)errors.push(String(r.status())+' '+r.url());});
      await p.route('**/*',r=>{
        const u=r.request().url();
        if(u.startsWith(run.origin+'/')||u.startsWith('data:')||u.startsWith('blob:'))return r.continue();
        external.push(u);return r.abort();
      });
      await p.addInitScript(({native,indices})=>{
        const d=window.__ciQA={starts:[],entries:0,touches:0,writes:0};
        if(native)HTMLCanvasElement.prototype.getContext=()=>null;
        for(const method of ['setItem','removeItem','clear']){
          const f=Storage.prototype[method];
          Storage.prototype[method]=function(...args){d.writes++;return f.apply(this,args);};
        }
        document.addEventListener('keydown',e=>{if(e.isTrusted&&(e.key==='Enter'||e.key===' '))d.entries++;},true);
        document.addEventListener('touchstart',e=>{if(e.isTrusted&&e.target.id==='ci-canvas')d.touches++;},true);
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
            d.starts.push(row);return start(...params);
          };
          node.stop=(...params)=>{
            if(row&&row.endedAt===null)row.stoppedAt=this.currentTime;
            return stop(...params);
          };
          node.addEventListener('ended',()=>{if(row)row.endedAt=this.currentTime;});
          return node;
        };
      },{native:fallback,indices});
      A.equal((await p.goto(run.origin+'/compound-interval.html')).status(),200);
      await p.waitForFunction(mode=>document.querySelector('#ci-stage')?.dataset.renderer===mode,fallback?'native':'canvas',{timeout:7000});
      A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320,'horizontal overflow at 320 CSS px');
      await empty(p);
      A.equal(await p.evaluate(()=>__ciQA.starts.length),0,'native output starts before user intent');
      A.equal(await q(p,'canvas').isVisible(),!fallback,'noCanvas alternative state');
      return p;
    }
    async function targets(p){
      const rows=[];
      const controls=[...['a','b'].map(id=>[id,station(p,id)]),...['lift','play','stop','reason','write','check',
        ...['a','b'].flatMap(id=>keys.map(k=>id+'-'+k))].map(id=>[id,q(p,id)])];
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
        const {projectCompoundInterval}=await import('/src/compound-interval-scene.js');
        const {getStudy}=await import('/src/compound-interval-model.js');
        const stage=document.querySelector('#ci-stage'),study=getStudy('guide');
        const projected=projectCompoundInterval(canvas.clientWidth,canvas.clientHeight,study,
          {station:stage.dataset.station,view:stage.dataset.view});
        const target=projected?.targets.find(x=>x.id===id);
        if(!target)return null;
        const steps=p=>p.columns.map(row=>Math.round((p.yFloor-row.upperY)/(p.yFloor-p.rung(1))));
        const opened=projectCompoundInterval(canvas.clientWidth,canvas.clientHeight,study,{station:'b',view:'full',progress:0});
        const lowered=projectCompoundInterval(canvas.clientWidth,canvas.clientHeight,study,{station:'b',view:'fold',progress:1});
        const geometry={opened:steps(opened),lowered:steps(lowered),fixedAnchor:opened.yFloor===lowered.yFloor};
        const b=canvas.getBoundingClientRect(),{data}=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
        const palette=new Set();
        for(let i=0;i<data.length;i+=4*131)if(data[i+3])palette.add(Array.from(data.slice(i,i+3)).join(','));
        return {width:target.w,height:target.h,x:b.left+target.x+target.w/2,y:b.top+target.y+target.h/2,palette:palette.size,geometry};
      },id);
      A.ok(area&&area.width>=44&&area.height>=44&&area.palette>=10,'invalid render or projected target: '+JSON.stringify(area));
      A.deepEqual(area.geometry,{opened:[9,10],lowered:[2,3],fixedAnchor:true},'canvas did not move upper platform seven written steps with fixed low anchor');
      await p.touchscreen.tap(area.x,area.y);
      return area;
    }
    const full=await page(false),nativeTargets=await targets(full);
    const projected=[await projectTap(full,'b')];
    A.equal(await q(full,'stage').getAttribute('data-station'),'b','trusted touch failed to select spelling');
    projected.push(await projectTap(full,'lift'));
    await full.waitForFunction(()=>document.querySelector('#ci-stage')?.dataset.view==='fold'&&!document.querySelector('#ci-lift').disabled,{},{timeout:3500});
    A.ok(await full.evaluate(()=>__ciQA.touches)>=2,'trusted touch not delivered to canvas');
    A.equal(await full.evaluate(()=>__ciQA.starts.length),0,'station/lift unexpectedly autoplayed');
    await empty(full);

    // Intentional stop and separate native context interruption must not
    // present the score or grant one of any of the four independent receipts.
    await key(q(full,'play'));
    await full.waitForFunction(()=>__ciQA.starts.length===1,{},{timeout:5000});
    A.ok(await q(full,'stop').isEnabled(),'native clip not cancellable');
    await key(q(full,'stop'));
    await full.waitForTimeout(950);
    await empty(full);
    const canceled=await full.evaluate(()=>__ciQA.starts[0]);
    A.equal(canceled.bufferRate,RATE);
    A.equal(canceled.samples,length);
    A.ok(canceled.running==='running'&&canceled.stoppedAt!==null&&canceled.stoppedAt<canceled.origin+.8,'stop did not cancel scheduled native graph');
    await key(q(full,'play'));
    await full.waitForFunction(()=>__ciQA.starts.length===2,{},{timeout:5000});
    await full.evaluate(()=>__ciQA.ctx.suspend());
    await full.waitForFunction(()=>document.querySelector('#ci-stop').disabled,{},{timeout:5000});
    await empty(full);
    const suspended=await full.evaluate(()=>({state:__ciQA.ctx.state,row:__ciQA.starts[1]}));
    A.equal(suspended.state,'suspended');
    A.ok(suspended.row.stoppedAt!==null,'suspension did not cancel native source');

    // Operating the lift mid-clip is not a completed observation in either
    // view. The same source must stop before the moved clip can be selected.
    await key(q(full,'play'));
    await full.waitForFunction(()=>__ciQA.starts.length===3,{},{timeout:5000});
    await setView(full,'full');
    await full.waitForTimeout(950);
    await empty(full);
    const liftCanceled=await full.evaluate(()=>__ciQA.starts[2]);
    A.ok(liftCanceled.stoppedAt!==null&&liftCanceled.stoppedAt<liftCanceled.origin+.8,
      'lift did not cancel an unfinished fold sample');

    const pairs=[['a','full'],['b','full'],['b','fold'],['a','fold']];
    const spec=CASES.guide;
    for(const [i,[id,view]] of pairs.entries()){
      await play(full,id,view,'audio',spec);
      const seen=await gatherReceipts(full);
      A.equal(Object.values(seen).filter(([done,mode])=>done==='true'&&mode==='audio').length,i+1,'visit wrongly credited other pair/view');
      if(i<3)A.ok(await q(full,'write').isDisabled(),'partial observations unlock writing');
    }
    const natural=await full.evaluate(()=>__ciQA.starts.slice(3));
    A.equal(natural.length,pairs.length,'mode leak or accidental playback');
    for(const [i,row] of natural.entries()){
      const [id,view]=pairs[i],pitches=[spec.lower[0],spec[view][id][0]];
      A.equal(row.bufferRate,RATE);
      A.equal(row.samples,length);
      A.equal(row.running,'running');
      A.equal(row.stoppedAt,null,'receipt credited a stopped clip');
      A.ok(Number.isFinite(row.origin)&&row.origin>=row.callAt&&row.endedAt>=row.origin+.785,
        'claimed receipt before natural AudioContext end '+JSON.stringify(row));
      for(const [j,sample] of indices.entries())A.ok(Math.abs(row.wave[j]-sampleAt(sample,pitches))<2e-6,id+'/'+view+' wrong native sample at '+sample);
    }
    A.deepEqual(natural[0].wave,natural[1].wave,'enharmonic full comparison altered output');
    A.deepEqual(natural[2].wave,natural[3].wave,'enharmonic fold comparison altered output');
    await write(full,spec,good,{id:'b',field:'full-number',value:10});
    await write(full,spec,'same-sound-same-name');
    await write(full,spec,good);
    await q(full,'visual').press('Space');
    A.ok(await q(full,'check').isDisabled(),'audio observations unlocked mixed-modality check');
    A.ok(await q(full,'write').isDisabled(),'audio observations unlocked mixed-modality write');
    await key(caseButton(full,'transfer'));
    await empty(full);

    const native=await page(true),fallbackTargets=await targets(native);
    await key(caseButton(native,'transfer'));
    await empty(native);
    await q(native,'visual').press('Space');
    A.ok(await q(native,'visual').isChecked(),'visual mode not keyboard accessible');
    const transfer=CASES.transfer;
    for(const [id,view] of pairs)await play(native,id,view,'visual',transfer);
    A.equal(await native.evaluate(()=>__ciQA.starts.length),0,'noCanvas visual lane actuated audio');
    await write(native,transfer,good,{id:'a',field:'folded-quality',value:'minor'});
    await write(native,transfer,'fold-is-inversion');
    await write(native,transfer,good);
    A.ok(await native.evaluate(()=>__ciQA.entries)>=12,'native alternative lacked trusted key events');
    A.equal((await full.evaluate(()=>__ciQA.writes))+(await native.evaluate(()=>__ciQA.writes)),0,'scoring unexpectedly persisted state');
    A.deepEqual(errors,[]);
    A.deepEqual(external,[]);
    console.log(JSON.stringify({engine:run.engine,browserVersion:run.browser.version(),viewport:320,projected,nativeTargets,fallbackTargets,
      scorePairs:CASES,actualNativeStarts:natural,canceled,suspended,liftCanceled,enharmonicAudioEqual:true,
      wrongUnfoldedAndFoldedLabelsRejected:true,wrongReasonsRejected:true,scope:'software only; no device or learner outcomes'},null,2));
  }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
