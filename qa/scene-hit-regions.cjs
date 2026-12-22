'use strict';
// Independent browser oracle. Do not import the production hit-region helper:
// geometry is interpreted from each actual canvas's existing data contract.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { realpath, readFile } = require('node:fs/promises');
const { resolve, sep, extname } = require('node:path');
const playwright = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
const built = Boolean(process.env.QA_STATIC_DIR);
const port = Number(process.env.QA_PORT || 0);
const minimum = 44; // Project regression threshold in CSS pixels, not a device/accessibility certification.
const viewports = [[320,690],[390,844],[768,900],[1366,820]];
const cases = ['guide','transfer'];
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
const studies = [
  {slug:'phrygian-half', p:'ph', app:'#ph-app', origin:'top-left',
    lanes:['a','b','c'], lane:'route', stations:['bass','voicing','phrase'],
    drafts:{ a:['bass','voicing','phrase'], b:['bass','voicing','phrase'], c:['bass','voicing','phrase'] }},
  {slug:'spanish-rhotic', p:'sr', app:'#sr-app', origin:'center', lanes:['a','b'], lane:'word',
    laneNames:{a:'tap',b:'trill'}, stations:['word','contacts','anchor'],
    drafts:{tap:['kind','pattern','vowel'],trill:['kind','pattern','vowel']}},
  {slug:'six-four-fork', p:'sf', app:'#sf-app', origin:'center', lanes:['a','b'], lane:'route',
    stations:['kind','bass','upper'], canvasLanes:true,
    drafts:{a:['kind','bass','upper'],b:['kind','bass','upper']}},
  {slug:'snare-grace', p:'sg', app:'main[data-snare-grace]', origin:'center', lanes:['flam','drag'], lane:'line',
    stations:['early-L','early-R','late-L','late-R','main-L','main-R'], cells:true,
    drafts:{'':['early','late','main']}},
];
const selector = (study,id)=>'#'+study.p+'-'+id;
const listen = async root=>{
  const server = createServer(async (req,res)=>{
    try{
      if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
      const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      const file=await realpath(resolve(root,'.'+pathname));
      if(!file.startsWith(root+sep))return res.writeHead(404).end();
      const data=await readFile(file);
      res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream',
        'content-length':data.length,'cache-control':'no-store'});
      return res.end(req.method==='HEAD'?undefined:data);
    }catch{return res.writeHead(404).end();}
  });
  await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
  return {origin:'http://127.0.0.1:'+server.address().port, close:()=>new Promise((yes,no)=>server.close(e=>e?no(e):yes()))};
};
function observe(noCanvas){
  const q=window.sceneHitQA={touch:[],click:[],key:[],audio:0};
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  addEventListener('pointerdown',e=>{if(e.isTrusted&&e.pointerType==='touch')
    q.touch.push({id:e.target.id,x:e.clientX,y:e.clientY});},true);
  addEventListener('click',e=>{if(e.isTrusted)q.click.push(e.target.id);},true);
  addEventListener('keydown',e=>{if(e.isTrusted&&e.key==='Enter')q.key.push(e.target.id);},true);
  for(const key of ['AudioContext','webkitAudioContext']){
    const Audio=window[key]; if(Audio)window[key]=class extends Audio{
      constructor(...args){super(...args);q.audio++;}
    };
  }
}
const stats = page=>page.evaluate(()=>window.sceneHitQA);
const settle = page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const focused = page=>page.evaluate(()=>document.activeElement?.id);
async function snapshot(page,s){
  return page.evaluate(study=>{
    const by=id=>document.getElementById(study.p+'-'+id);
    const data=(node,keys)=>keys.map(k=>node?.dataset[k]??'');
    const app=document.querySelector(study.app);
    return {case:app.dataset.case,lane:app.dataset[study.lane],
      station:study.cells?data(by('selected'),['slot','hand']).join('-'):app.dataset.station,
      answers:Object.entries(study.drafts).map(([id,keys])=>data(by('draft'+(id?'-'+id:'')),keys)),
      receipt:data(by('receipt'),['state','first']),
      audio:data(by('audio'),['state','heard']),contexts:window.sceneHitQA.audio};
  },s);
}
const inert = state=>({answers:state.answers,receipt:state.receipt,audio:state.audio,contexts:state.contexts});
const same = (a,b,msg)=>assert.deepEqual(a,b,msg);
const checkChange = (before,after,s,target)=>{
  same(inert(after),inert(before),'projected selection wrote a draft, receipt or audio');
  assert.equal(after.case,before.case,'projected selection changed lesson case');
  if(s.canvasLanes&&s.lanes.includes(target)){
    assert.equal(after.lane,target,'wrong projected route picked');
    assert.equal(after.station,before.station,'route pick changed the evidence station');
  }else{
    assert.equal(after.station,target,'wrong projected station or cell picked');
    assert.equal(after.lane,before.lane,'station/cell pick changed route, word or line');
  }
};
async function waitCanvas(page,s){
  const targets=[...s.stations,...(s.canvasLanes?s.lanes:[])];
  const key=selector(s,'stage');
  await page.waitForFunction(([k,n])=>{
    const c=document.querySelector(k);
    try{return c&&c.getBoundingClientRect().width>0&&JSON.parse(c.dataset.targets||'[]').length===n;}
    catch{return false;}
  },[key,targets.length],{timeout:3500});
}
async function geometry(page,s){
  const base=await page.locator(selector(s,'stage')).evaluate(c=>{
    const {width,height}=c.getBoundingClientRect();
    return {width,height,targets:JSON.parse(c.dataset.targets||'[]')};
  });
  const expect=[...s.stations,...(s.canvasLanes?s.lanes:[])].sort();
  same(base.targets.map(x=>x.id).sort(),expect,'unexpected projected action roster');
  if(s.cells)for(const t of base.targets)same(t.id.split('-'),[t.slot,t.hand],'bad cell identity');
  const targets=base.targets.map(t=>{
    assert.ok([t.x,t.y,t.w,t.h].every(Number.isFinite),'nonfinite region '+JSON.stringify(t));
    return {...t,left:t.x-(s.origin==='center'?t.w/2:0),top:t.y-(s.origin==='center'?t.h/2:0)};
  }).map(t=>({...t,right:t.left+t.w,bottom:t.top+t.h}));
  const errors=[];
  for(const [i,t] of targets.entries()){
    if(t.w < minimum||t.h < minimum||t.left<0||t.top<0||t.right>base.width||t.bottom>base.height)
      errors.push({type:'undersized-or-clipped',id:t.id,w:t.w,h:t.h,
        box:[t.left,t.top,t.right,t.bottom],bounds:[base.width,base.height]});
    for(const u of targets.slice(0,i)){
      const dx=Math.min(t.right,u.right)-Math.max(t.left,u.left);
      const dy=Math.min(t.bottom,u.bottom)-Math.max(t.top,u.top);
      if(dx>0&&dy>0)errors.push({type:'positive-area-overlap',ids:[u.id,t.id],dx,dy});
    }
  }
  return {...base,rawTargets:base.targets,targets,errors};
}
const contains=(r,x,y)=>x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom;
async function touch(page,s,kind,target){
  const canvas=page.locator(selector(s,'stage'));
  await canvas.scrollIntoViewIfNeeded();
  const box=await canvas.boundingBox(), current=await geometry(page,s);
  assert.ok(box,'canvas not visible during trusted touch');
  const expected=current.targets.find(t=>t.id===target);
  assert.ok(kind==='miss'||expected,'missing expected hit target '+target);
  const y=kind==='miss'?9:expected.top+expected.h/2;
  const x=kind==='miss'?11:kind==='edge'?expected.left+3:expected.left+expected.w/2;
  const prior=await stats(page),before=await snapshot(page,s);
  await page.touchscreen.tap(box.x+x,box.y+y);
  const result=await stats(page);
  const events=result.touch.slice(prior.touch.length);
  assert.equal(events.length,1,'expected one trusted pointer with type touch');
  assert.equal(events[0].id,s.p+'-stage','trusted touch did not hit actual canvas');
  same(result.click.slice(prior.click.length),[s.p+'-stage'],'expected one trusted canvas click');
  const at=events[0], hits=current.targets.filter(r=>contains(r,at.x-box.x,at.y-box.y));
  same(hits.map(r=>r.id),kind==='miss'?[]:[target],'physical event did not land as computed');
  if(kind==='edge')assert.ok(at.x-box.x-expected.left<6,'edge touch drifted too far inward');
  const after=await snapshot(page,s);
  if(kind==='miss')same(after,before,'empty canvas tap changed public state');
  else checkChange(before,after,s,target);
  return after;
}
// Controlled race witness, separate from the unmodified layout sweep. The
// actual native touch starts at a functioning drawn target. A capture handler
// changes only its CSS width during the trusted click, before the room sees it;
// no synthetic events, forged target metadata, or score mutations are used.
async function staleGeometry(page,s){
  const canvas=page.locator(selector(s,'stage'));
  await canvas.scrollIntoViewIfNeeded();
  const prior=await stats(page), before=await snapshot(page,s);
  const live=await geometry(page,s), box=await canvas.boundingBox();
  const target=live.targets.find(t=>s.stations.includes(t.id)&&t.id!==before.station);
  assert.ok(box&&target,'missing distinct stale-geometry witness');
  const x=target.left+target.w/2,y=target.top+target.h/2;
  await canvas.evaluate(node=>{
    node.addEventListener('click',event=>{
      if(!event.isTrusted)return;
      const first=node.getBoundingClientRect();
      node.style.width=(first.width-12)+'px';
      const next=node.getBoundingClientRect();
      window.sceneHitQA.resizeWitness={before:first.width,after:next.width,
        leftStable:first.left===next.left,activeTargets:node.dataset.targets};
    },{capture:true,once:true});
  });
  await page.touchscreen.tap(box.x+x,box.y+y);
  const result=await stats(page), after=await snapshot(page,s);
  const probe=result.resizeWitness;
  assert.ok(probe&&probe.before-probe.after>=11&&probe.leftStable,
    'did not change CSS width before real handler');
  same(JSON.parse(probe.activeTargets),live.rawTargets,
    'race test lost its prior projection before the room handled the click');
  same(result.click.slice(prior.click.length),[s.p+'-stage'],'missing trusted stale-size click');
  same(result.touch.slice(prior.touch.length).map(x=>x.id),[s.p+'-stage'],'missing trusted stale-size touch');
  if(process.env.QA_SCENE_BASELINE_DIR){
    checkChange(before,after,s,target.id);
  }else same(after,before,'stale canvas geometry selected a hidden/shifted action');
  // No listener remains after the one trusted click. Restore the inline
  // style and verify the same target still responds to an unmodified touch.
  await canvas.evaluate(node=>node.style.removeProperty('width'));
  await settle(page);
  if(!process.env.QA_SCENE_BASELINE_DIR)await touch(page,s,'center',target.id);
  return {target:target.id,beforeWidth:probe.before,shrunkWidth:probe.after,
    selectionChanged:before.station!==after.station,recovered:!process.env.QA_SCENE_BASELINE_DIR};
}
async function choose(page,s,id){
  const button=page.locator(selector(s,id));
  await button.click();
}
async function cleanRoom(page,s,origin,faults,noCanvas=false){
  await page.addInitScript(observe,noCanvas);
  page.on('pageerror',e=>faults.push('browser: '+e.message));
  page.on('response',r=>{if(r.status()>=400)faults.push(r.status()+' '+r.url());});
  await page.route('**/*',r=>{
    if(r.request().url().startsWith(origin+'/'))return r.continue();
    faults.push('nonlocal: '+r.request().url());
    return r.abort();
  });
  await page.goto(origin+'/'+s.slug+'.html',{waitUntil:'domcontentloaded'});
  await page.locator(s.app).waitFor();
}
async function exercise(browser,origin,s,width,height,failures){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true});
  const page=await context.newPage(),faults=[];
  const row={room:s.slug,width,height,checkedLayouts:0,hitRegions:0,smallest:null,
    centerTouches:0,edgeTouches:0,emptyTouches:0,caseCount:0,staleGeometry:null};
  let state={case:null,lane:null,station:null};
  try{
    await cleanRoom(page,s,origin,faults);
    await waitCanvas(page,s);
    for(const id of cases){
      state={case:id,lane:null,station:null};
      await choose(page,s,id);
      assert.equal((await snapshot(page,s)).case,id);
      let good=true;
      for(const lane of s.lanes){
        state.lane=lane;
        await choose(page,s,lane);
        assert.equal((await snapshot(page,s)).lane,s.laneNames?.[lane]??lane);
        // The snare geometry varies by exercise/line, not the selected cell.
        for(const station of s.cells?[null]:s.stations){
          state.station=station;
          if(station!==null){
            await choose(page,s,station);
            assert.equal((await snapshot(page,s)).station,station);
          }
          await settle(page);
          const g=await geometry(page,s);
          row.checkedLayouts++;
          row.hitRegions+=g.targets.length;
          const small=Math.min(...g.targets.flatMap(t=>[t.w,t.h]));
          row.smallest=row.smallest===null?small:Math.min(small,row.smallest);
          if(g.errors.length){
            good=false;
            for(const e of g.errors)failures.push({room:s.slug,width,...state,...e});
          }
        }
      }
      row.caseCount++;
      // While investigating a malformed baseline, keep measuring the rest of
      // the matrix but do not treat its ambiguous touches as passing.
      if(!good)continue;
      if(s.canvasLanes){
        const prior=(await snapshot(page,s)).lane;
        await touch(page,s,'center',prior==='a'?'b':'a');
      }else{
        const prior=(await snapshot(page,s)).station;
        const target=s.stations.find(x=>x!==prior);
        await touch(page,s,'center',target);
      }
      row.centerTouches++;
      const prior=(await snapshot(page,s)).station;
      const edge=[...s.stations].reverse().find(x=>x!==prior);
      await touch(page,s,'edge',edge); row.edgeTouches++;
      await touch(page,s,'miss'); row.emptyTouches++;
    }
    if(width===320&&!failures.some(x=>x.room===s.slug&&x.width===width))
      row.staleGeometry=await staleGeometry(page,s);
  }catch(e){failures.push({room:s.slug,width,...state,error:e.message});}
  finally{
    if(faults.length)failures.push({room:s.slug,width,...state,faults});
    await context.close();
  }
  return row;
}
async function fallback(browser,origin,s,failures){
  const context=await browser.newContext({viewport:{width:320,height:690}});
  const page=await context.newPage(),faults=[];
  const row={room:s.slug,width:320,keys:0};
  try{
    await cleanRoom(page,s,origin,faults,true);
    await page.locator(selector(s,'fallback')).waitFor({state:'visible'});
    assert.ok(await page.locator(selector(s,'stage')).isHidden(),'noCanvas stage remains active');
    const station=[...s.stations].reverse().find(x=>x!=='word');
    const id=s.cells?'cell-'+station:station;
    for(const key of ['transfer',...(s.canvasLanes?['b']:[]),id]){
      const locator=page.locator(selector(s,key));
      assert.equal(await locator.evaluate(n=>n.tagName),'BUTTON','expected native button');
      const prior=await stats(page);
      const before=await snapshot(page,s);
      await locator.press('Enter');
      assert.equal(await focused(page),s.p+'-'+key,'fallback action lost keyboard focus');
      same((await stats(page)).key.slice(prior.key.length),[s.p+'-'+key],'expected real Enter');
      const after=await snapshot(page,s);
      if(key==='transfer')assert.equal(after.case,key);
      else checkChange(before,after,s,key==='b'?key:station);
      row.keys++;
    }
    const now=await snapshot(page,s);
    same(now.audio,['idle','0'],'fallback keyboard implicitly played');
    assert.equal(now.contexts,0);
  }catch(e){failures.push({room:s.slug,width:320,mode:'noCanvas',error:e.message});}
  finally{
    if(faults.length)failures.push({room:s.slug,width:320,mode:'noCanvas',faults});
    await context.close();
  }
  return row;
}
(async()=>{
  assert.ok(['chromium','webkit'].includes(engine),'unsupported fixture engine');
  const root=await realpath(process.env.QA_STATIC_DIR || process.env.QA_SCENE_BASELINE_DIR || resolve(__dirname,'..'));
  const base=await listen(root);
  let browser;
  try{
    browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
    const results=[], noCanvas=[], failures=[];
    for(const s of studies){
      for(const [w,h] of viewports)results.push(await exercise(browser,base.origin,s,w,h,failures));
      noCanvas.push(await fallback(browser,base.origin,s,failures));
    }
    const totals=Object.fromEntries(['checkedLayouts','hitRegions','centerTouches','edgeTouches','emptyTouches']
      .map(k=>[k,results.reduce((sum,r)=>sum+r[k],0)]));
    totals.noCanvasKeys=noCanvas.reduce((sum,r)=>sum+r.keys,0);
    totals.staleSizeTrials=results.filter(x=>x.staleGeometry!==null).length;
    console.log(JSON.stringify({engine,version:browser.version(),built,
      baseline:Boolean(process.env.QA_SCENE_BASELINE_DIR),widths:viewports.map(([width])=>width),
      thresholdCSSpx:minimum,totals,results,noCanvas,failures}));
    if(failures.length)process.exitCode=1;
  }finally{
    try{await browser?.close();}finally{await base.close();}
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
