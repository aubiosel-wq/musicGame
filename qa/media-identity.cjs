'use strict';
// Independent experiment: neither answers nor geometry helpers are imported.
// Trusted browser input is exercised against the normal page or exact build.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {realpath,readFile}=require('node:fs/promises');
const {extname,resolve,sep}=require('node:path');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
const port=Number(process.env.QA_PORT||0);
assert.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png',
  '.woff2':'font/woff2','.json':'application/json'};
const get=(page,id)=>page.locator('#mi-'+id);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const edges=({x,y,w,h})=>[x-w/2,y-h/2,x+w/2,y+h/2];

async function serve(){
  const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
  const server=createServer(async(req,res)=>{
    if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
    try{
      const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      if(path==='/favicon.ico')return res.writeHead(204).end();
      const file=await realpath(resolve(root,'.'+path));
      if(!file.startsWith(root+sep))return res.writeHead(404).end();
      const bytes=await readFile(file);
      res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream',
        'Content-Length':bytes.length,'Cache-Control':'no-store'});
      res.end(req.method==='HEAD'?undefined:bytes);
    }catch{
      if(!res.headersSent)res.writeHead(404);
      res.end();
    }
  });
  await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
  return {origin:'http://127.0.0.1:'+server.address().port,
    close:()=>new Promise((yes,no)=>server.close(err=>err?no(err):yes()))};
}
function observe(noCanvas){
  const q=window.mediaQA={touches:[],clicks:[],enters:[],race:null};
  document.addEventListener('pointerdown',e=>{
    if(e.isTrusted&&e.pointerType==='touch')q.touches.push(e.target.id);
  },true);
  document.addEventListener('click',e=>{if(e.isTrusted)q.clicks.push(e.target.id);},true);
  document.addEventListener('keydown',e=>{
    if(e.isTrusted&&e.key==='Enter')q.enters.push(e.target.id);
  },true);
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  // Observe exact native payloads when the product starts a BufferSource.
  // Nothing here starts, stops, decodes, or replaces product audio.
  q.starts=[];q.stops=[];q.contexts=0;
  for(const key of ['AudioContext','webkitAudioContext']){
    const Base=window[key];
    if(Base)window[key]=class extends Base{constructor(...a){super(...a);q.contexts++;}};
  }
  const proto=window.AudioBufferSourceNode?.prototype;
  if(!proto)return;
  const start=proto.start,stop=proto.stop,seq=new WeakMap();
  proto.start=function(...args){
    const out=start.apply(this,args);
    const buffer=this.buffer, id=q.starts.length;
    seq.set(this,id);
    const channels=buffer?Array.from({length:buffer.numberOfChannels},(_,ch)=>{
      const pcm=buffer.getChannelData(ch);
      return new Uint32Array(pcm.slice().buffer);
    }):[];
    q.starts.push({id,buffer,channels,frames:buffer?.length??0,rate:buffer?.sampleRate??0,
      owner:this.context,ended:false});
    this.addEventListener('ended',e=>{q.starts[id].ended=e.isTrusted;},{once:true});
    return out;
  };
  proto.stop=function(...args){
    const out=stop.apply(this,args);
    q.stops.push(seq.get(this)??-1);return out;
  };
}
async function open(browser,app,noCanvas,run){
  const context=await browser.newContext({viewport:{width:320,height:800},
    hasTouch:!noCanvas,reducedMotion:'reduce',serviceWorkers:'block'});
  try{
    const page=await context.newPage(), faults=[];
    page.setDefaultTimeout(5500);
    page.on('pageerror',e=>faults.push('uncaught: '+e.message));
    page.on('console',m=>{if(m.type()==='error')faults.push('console: '+m.text());});
    page.on('response',r=>{if(r.status()>=400)faults.push(r.status()+' '+r.url());});
    await context.route('**/*',route=>{
      const request=route.request();
      if(['GET','HEAD'].includes(request.method())&&new URL(request.url()).origin===app.origin)return route.continue();
      faults.push('blocked '+request.method()+' '+request.url());return route.abort();
    });
    await page.addInitScript(observe,noCanvas);
    assert.equal((await page.goto(app.origin+'/media-identity.html')).status(),200);
    await page.waitForFunction(()=>document.querySelector('#mi-main')?.dataset.case==='guide'&&
      document.querySelectorAll('#mi-drafts tbody tr').length===4);
    const result=await run(page);
    assert.deepEqual(faults,[],'runtime or resource failures');
    return result;
  }finally{await context.close();}
}
async function snapshot(page){
  return page.evaluate(()=>{
    const el=k=>document.getElementById('mi-'+k);
    const fields=(o,keys)=>Object.fromEntries(keys.map(key=>[key,o.dataset[key]??'']));
    return {caseId:el('main').dataset.case,packet:el('main').dataset.packet,
      drafts:Object.fromEntries([...el('drafts').querySelectorAll('tbody tr')].map(tr=>
        [tr.dataset.packet,fields(tr,['work','media','identity'])])),
      receipt:fields(el('receipt'),['state','first','work','media','identity'])};
  });
}
const blank=(ids)=>Object.fromEntries(ids.map(id=>[id,{work:'',media:'',identity:''}]));
const idle=first=>({state:'idle',first,work:'',media:'',identity:''});
async function expectBlank(page,caseId,ids){
  const s=await snapshot(page);
  assert.equal(s.caseId,caseId);
  assert.deepEqual(s.drafts,blank(ids),'new case inherited an answer');
  assert.deepEqual(s.receipt,idle(''),'verdict present before submission');
  assert.equal(await get(page,'submit').isDisabled(),true,'empty draft can be scored');
  assert.equal(await get(page,'explanation').isVisible(),false,'scored explanation visible on new case');
}
async function geometry(page,ids){
  const stage=get(page,'stage');
  await stage.waitFor();
  await page.waitForFunction(n=>{
    const c=document.getElementById('mi-stage');
    try{return !c.hidden&&JSON.parse(c.dataset.targets||'[]').length===n;}
    catch{return false;}
  },ids.length+8);
  const {width,height,raw,opaque}=await stage.evaluate(c=>{
    const {width,height}=c.getBoundingClientRect(),g=c.getContext('2d');
    let opaque=0;
    for(const u of [.15,.35,.55,.75,.91])for(const v of [.15,.35,.55,.75,.91])
      if(g.getImageData(Math.floor(c.width*u),Math.floor(c.height*v),1,1).data[3]>0)opaque++;
    return {width,height,raw:c.dataset.targets,opaque};
  });
  const tiles=JSON.parse(raw), keys=tiles.map(t=>t.id);
  const expected=ids.map(x=>'packet-'+x).concat([
    'work-link-work','work-hold','media-audio','media-video','media-hold',
    'identity-use-a','identity-use-v','identity-hold']);
  assert.deepEqual(keys.sort(),expected.sort(),'projected packet and decision inventory');
  assert.ok(opaque>=8,'no substantial region of canvas visibly painted');
  for(const [i,t] of tiles.entries()){
    const [a,b,c,d]=edges(t);
    assert.deepEqual(Object.keys(t).sort(),['h','id','w','x','y'],'answer annotations leaked into hit geometry');
    assert.ok([t.x,t.y,t.w,t.h].every(Number.isFinite)&&t.w>=44&&t.h>=44&&
      a>=-.0001&&b>=-.0001&&c<=width+.0001&&d<=height+.0001,'invalid mobile tile '+JSON.stringify(t));
    for(const u of tiles.slice(0,i)){
      const [e,f,g,h]=edges(u);
      assert.ok(Math.min(c,g)-Math.max(a,e)<=.0001||Math.min(d,h)-Math.max(b,f)<=.0001,
        'overlapping choices: '+t.id+' and '+u.id);
    }
  }
  return {width,height,tiles,raw};
}
async function touch(page,id,ids,options={}){
  const stage=get(page,'stage'),layout=await geometry(page,ids);
  const tile=layout.tiles.find(t=>t.id===id);
  assert.ok(tile,'target '+id+' was not painted');
  const [beforeTouch,beforeClick]=await page.evaluate(()=>[mediaQA.touches.length,mediaQA.clicks.length]);
  await stage.tap({position:{x:options.nearEdge?tile.x-tile.w/2+3:tile.x,y:tile.y}});
  assert.deepEqual(await page.evaluate(([t,c])=>[mediaQA.touches.slice(t),mediaQA.clicks.slice(c)],
    [beforeTouch,beforeClick]),[['mi-stage'],['mi-stage']],id+' did not cause exactly one trusted canvas touch and click');
  return layout;
}
async function key(page,id,{checkFocus=true}={}){
  const b=get(page,id);
  const len=await page.evaluate(()=>mediaQA.enters.length);
  await b.press('Enter');
  assert.deepEqual(await page.evaluate(n=>mediaQA.enters.slice(n),len),['mi-'+id],'trusted Enter '+id);
  if(!checkFocus)return; // stop may become disabled, which legitimately moves focus
  const focus=await b.evaluate(e=>{
    const r=e.getBoundingClientRect(), css=getComputedStyle(e);
    return {native:e.tagName,focused:e===document.activeElement,outline:css.outlineStyle,
      w:r.width,h:r.height};
  });
  assert.ok(focus.native==='BUTTON'&&focus.focused&&focus.outline!=='none'&&focus.w>=44&&focus.h>=44,
    'fallback button has no usable focus target: '+id+' '+JSON.stringify(focus));
}
async function select(page,id,operate){
  const before=await snapshot(page);
  assert.ok(own(before.drafts,id),'unknown packet '+id);
  await operate('packet-'+id);
  assert.deepEqual(await snapshot(page),{...before,packet:id},'packet navigation wrote a draft or altered a receipt');
  const evidence=await Promise.all(['work-evidence','media-evidence','identity-evidence'].map(x=>get(page,x).innerText()));
  assert.ok(evidence.every(x=>x.trim().length>0)&&new Set(evidence).size===3,'absent or conflated provenance evidence');
}
async function write(page,axis,value,operate){
  const before=await snapshot(page);
  assert.notEqual(before.drafts[before.packet][axis],value,'fixture expects a genuine write');
  await operate(axis+'-'+value);
  assert.deepEqual(await snapshot(page),{...before,
    drafts:{...before.drafts,[before.packet]:{...before.drafts[before.packet],[axis]:value}},
    receipt:idle(before.receipt.first)},'write crossed axis or packet, or retained stale grade');
  assert.equal(await get(page,'explanation').isVisible(),false,'edited draft retained scored explanation');
}
async function routePacket(page,id,choice,operate){
  await select(page,id,operate);
  for(const [axis,value] of Object.entries(choice))await write(page,axis,value,operate);
}
async function score(page,want,trigger){
  const before=await snapshot(page);
  assert.ok(await get(page,'submit').isEnabled(),'complete assignment cannot be submitted');
  await trigger('submit');
  assert.deepEqual(await snapshot(page),{...before,receipt:want},'submission scored wrong axis or rewrote draft');
}
async function race(page,ids){
  const before=await snapshot(page);
  const original=await get(page,'stage').evaluate(c=>c.getAttribute('style'));
  await get(page,'stage').evaluate(canvas=>{
    canvas.addEventListener('click',e=>{
      if(!e.isTrusted)return;
      const old=canvas.getBoundingClientRect(), raw=canvas.dataset.targets;
      Object.assign(canvas.style,{width:(old.width+35)+'px',maxWidth:'none',boxSizing:'border-box'});
      const next=canvas.getBoundingClientRect();
      mediaQA.race={oldWidth:old.width,newWidth:next.width,
        stable:old.height===next.height&&old.x===next.x&&old.y===next.y&&raw===canvas.dataset.targets,
        x:e.clientX-next.x,y:e.clientY-next.y};
    },{capture:true,once:true});
  });
  const layout=await touch(page,'work-link-work',ids);
  const witness=await page.evaluate(()=>mediaQA.race);
  assert.ok(witness?.stable&&witness.newWidth>witness.oldWidth+25,'did not exercise genuine stale dimensions');
  const [l,t,r,b]=edges(layout.tiles.find(tile=>tile.id==='work-link-work'));
  assert.ok(witness.x>=l&&witness.x<r&&witness.y>=t&&witness.y<b,
    'trusted cancel was not on a former write target');
  assert.deepEqual(await snapshot(page),before,'a trusted click against stale dimensions wrote a draft');
  await get(page,'stage').evaluate((canvas,value)=>{
    if(value===null)canvas.removeAttribute('style');else canvas.setAttribute('style',value);
  },original);
  await page.waitForFunction(w=>document.querySelector('#mi-stage').getBoundingClientRect().width===w,
    witness.oldWidth);
  return [witness.oldWidth,witness.newWidth];
}
const packets=['audio','video','reencode','unknown'];
const routes=Object.freeze({
  audio:{work:'link-work',media:'audio',identity:'use-a'},
  video:{work:'link-work',media:'video',identity:'use-v'},
  reencode:{work:'link-work',media:'video',identity:'use-v'},
  unknown:{work:'link-work',media:'hold',identity:'hold'},
});
const pass=(first='retry')=>({state:'pass',first,work:'pass',media:'pass',identity:'pass'});
const foil=axis=>({...pass(),state:'retry',[axis]:'fail'});
const sound=page=>page.evaluate(()=>({
  contexts:mediaQA.contexts,
  starts:mediaQA.starts.map(({id,frames,rate,channels,ended})=>({id,frames,rate,channels:channels.length,ended})),
  stops:[...mediaQA.stops],
}));
async function quiet(page,expected){assert.deepEqual(await sound(page),expected,'non-audition interaction activated audio');}
async function startPreview(page){
  const before=await sound(page), state=await snapshot(page);
  await key(page,'play',{checkFocus:false});
  await page.waitForFunction(n=>mediaQA.starts.length>n,before.starts.length);
  const after=await sound(page);
  assert.equal(after.starts.length,before.starts.length+1,'one explicit audition initiated multiple native sources');
  const src=after.starts.at(-1);
  assert.deepEqual(await get(page,'audio').evaluate(x=>[x.dataset.state,x.dataset.case,x.dataset.packet]),
    ['playing',state.caseId,state.packet],'playing indicator not linked to the previewed packet');
  assert.ok(src.frames>1000&&src.rate>=8000&&src.channels===1,'unexpected native audio witness '+JSON.stringify(src));
  assert.deepEqual(await snapshot(page),state,'audition graded or modified the draft');
  return src.id;
}
async function stopped(page,id,why){
  await page.waitForFunction(i=>mediaQA.stops.includes(i),id);
  assert.ok((await sound(page)).stops.includes(id),why);
}
async function fourPreviews(page,touchPacket,{leavePlaying=false}={}){
  const ids=[];
  const previous=(await sound(page)).starts.length;
  for(const [i,id] of packets.entries()){
    await select(page,id,touchPacket);
    assert.equal((await sound(page)).starts.length,previous+i,'selecting a packet autoplays');
    if(i===1)await stopped(page,ids[0],'packet change did not cancel active preview');
    const source=await startPreview(page);ids.push(source);
    if((i===1||i===2||(!leavePlaying&&i===3))){
      const drafted=await snapshot(page);
      await key(page,'stop',{checkFocus:false});await stopped(page,source,'manual stop retained active preview');
      assert.equal((await sound(page)).starts.length,previous+i+1);
      assert.deepEqual(await snapshot(page),drafted,'stopping preview graded or modified the draft');
    }
  }
  return ids;
}
function compareBuffers(groups){
  const inspected=groups.map(ids=>ids.map(id=>mediaQA.starts[id]));
  const exact=(a,b)=>a.rate===b.rate&&a.frames===b.frames&&a.channels.length===b.channels.length&&
    a.channels.every((pcm,ch)=>pcm.length===b.channels[ch].length&&pcm.every((bits,i)=>bits===b.channels[ch][i]));
  const stats=inspected.map(group=>{
    const [start]=group;
    const peak=new Float32Array(start.channels[0].buffer).reduce((m,x)=>Math.max(m,Math.abs(x)),0);
    return {frames:start.frames,rate:start.rate,peak,bitIdentical:group.every(x=>exact(x,start)),
      sharedBuffer:group.every(x=>x.buffer===start.buffer),
      oneOwner:group.every(x=>x.owner===start.owner),packets:group.length};
  });
  return {stats,different:!exact(inspected[0][0],inspected[1][0])};
}
function stableCase(s){const {packet,...rest}=s;return rest;}
async function play(page){
  const touchAll=(id,options)=>touch(page,id,packets,options);
  const click=id=>get(page,id).click();
  const initial=await sound(page);
  assert.deepEqual(initial,{contexts:0,starts:[],stops:[]},'fresh room is not silent');
  const widths=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
  assert.deepEqual(widths,[320,320],'horizontal scroll at 320 CSS px');
  await expectBlank(page,'guide',packets);
  assert.equal(await get(page,'help').isVisible(),true);
  const figure=await page.locator('.mi-art').evaluate(x=>x.outerHTML);
  const firstLayout=await geometry(page,packets);
  await select(page,'audio',touchAll);
  const raceWidths=await race(page,packets);
  await get(page,'stage').evaluate(c=>{mediaQA.paintBefore=c.toDataURL();});
  await write(page,'work','link-work',id=>touchAll(id,{nearEdge:true}));
  assert.ok(await get(page,'stage').evaluate(c=>c.toDataURL()!==mediaQA.paintBefore),
    'a real draft entry failed to alter the projection');
  await write(page,'media','audio',touchAll);
  await write(page,'identity','use-a',touchAll);
  await routePacket(page,'video',{...routes.video,identity:'use-a'},touchAll);
  await routePacket(page,'reencode',routes.reencode,touchAll);
  await routePacket(page,'unknown',routes.unknown,touchAll);
  await score(page,foil('identity'),click);
  await select(page,'video',touchAll);await write(page,'identity','use-v',touchAll);
  await select(page,'reencode',touchAll);await write(page,'media','audio',touchAll);
  await score(page,foil('media'),click);
  await write(page,'media','video',touchAll);
  await select(page,'unknown',touchAll);await write(page,'work','hold',touchAll);
  await score(page,foil('work'),click);
  await write(page,'work','link-work',touchAll);
  await score(page,pass(),click);
  const priorGuide=await snapshot(page);
  await quiet(page,initial);

  const guideStarts=await fourPreviews(page,touchAll,{leavePlaying:true});
  await click('transfer');
  await stopped(page,guideStarts.at(-1),'case switch did not cancel active preview');
  assert.equal((await sound(page)).starts.length,4,'case switch auto-started a witness buffer');
  await expectBlank(page,'transfer',packets);
  assert.equal(await get(page,'help').isVisible(),false,'guided help is visible in transfer');
  const secondLayout=await geometry(page,packets);
  await routePacket(page,'unknown',routes.unknown,touchAll);
  await routePacket(page,'reencode',{...routes.reencode,work:'hold',identity:'hold'},touchAll);
  await routePacket(page,'audio',routes.audio,touchAll);
  await routePacket(page,'video',routes.video,touchAll);
  await score(page,foil('identity'),click);
  await select(page,'reencode',touchAll);await write(page,'identity','use-v',touchAll);
  await score(page,pass(),click);
  const priorTransfer=await snapshot(page);

  const transferStarts=await fourPreviews(page,touchAll);
  const proof=await page.evaluate(compareBuffers,[guideStarts,transferStarts]);
  assert.ok(proof.different,'new case did not actually switch its audio motif');
  for(const s of proof.stats)assert.ok(s.packets===4&&s.bitIdentical&&s.sharedBuffer&&s.oneOwner&&
    s.peak>0.001&&s.peak<1,'no exact audible shared source across all packet simulations: '+JSON.stringify(s));
  await click('guide');
  assert.deepEqual(stableCase(await snapshot(page)),stableCase(priorGuide),'transfer replaced guide draft or receipt');
  await click('transfer');
  assert.deepEqual(stableCase(await snapshot(page)),stableCase(priorTransfer),'transfer draft / receipt lost on switch');
  assert.equal((await sound(page)).starts.length,8);
  assert.equal(await page.locator('.mi-art').evaluate(x=>x.outerHTML),figure,
    'the generic storyboard is an answer key instead of a shared illustration');
  return {viewport:widths[0],stage:[firstLayout.width,firstLayout.height],
    tiles:[firstLayout.tiles.length,secondLayout.tiles.length],raceWidths,
    trustedCanvasTouches:await page.evaluate(()=>mediaQA.touches.length),
    independentAxes:['identity-only fault','media-only fault','work-only fault'],
    caseIsolation:true,firstReceiptImmutable:true,previewOnlyOnGesture:true,
    activePreviewCancelledOnPacketAndCase:true,exactNativePcm:proof};
}
async function fallback(page){
  assert.equal(await get(page,'stage').isVisible(),false);
  await get(page,'fallback').waitFor();
  assert.equal(await get(page,'stage').getAttribute('data-targets'),'[]');
  await page.keyboard.press('Tab');
  assert.ok(await page.locator('.mi-skip').evaluate(el=>el===document.activeElement),'first Tab did not find room skip link');
  await page.keyboard.press('Enter');
  assert.ok(await get(page,'controls').evaluate(el=>el===document.activeElement),'skip did not reach native workbench');
  await expectBlank(page,'guide',packets);
  const enter=id=>key(page,id);
  for(const id of packets)await routePacket(page,id,routes[id],enter);
  await score(page,pass('pass'),enter);
  assert.deepEqual(await sound(page),{contexts:0,starts:[],stops:[]},'fallback input auto-started audio');
  const src=await startPreview(page);
  await key(page,'stop',{checkFocus:false});await stopped(page,src,'fallback keyboard stop did not cancel source');
  return {viewport:320,nativeFixture:true,nativePreview:true,keys:await page.evaluate(()=>mediaQA.enters.length)};
}
(async()=>{
  const app=await serve();let b;
  try{
    b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      args:engine==='chromium'?['--no-sandbox']:[]});
    const display=await open(b,app,false,play), keyboard=await open(b,app,true,fallback);
    console.log(JSON.stringify({engine,version:b.version(),built:Boolean(process.env.QA_STATIC_DIR),
      display,keyboard,limits:'Native Linux browser/audio software only; same generated preview, not real encoding, empirical hearing, licensing or learner/device evidence.'}));
  }finally{try{await b?.close();}finally{await app.close();}}
})().catch(e=>{console.error(e);process.exitCode=1;});
