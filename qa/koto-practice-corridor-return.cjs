'use strict';
const pw=require('playwright'),assert=require('node:assert/strict'),engine=process.env.QA_BROWSER||'chromium';
const {createServer}=require('node:http'),{readFile}=require('node:fs/promises'),{resolve,extname,sep}=require('node:path'),{once}=require('node:events');
const root=resolve(__dirname,'..'),records=[],hubs=[];
const media={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json'};
const server=createServer(async(req,res)=>{
 const route=new URL(req.url,'http://127.0.0.1').pathname;
 const witness=/^\/__route_witness_koto-(press-studio|release-studio|lineage-gallery)\.html$/.test(route);
 try{
  if(req.method==='POST'&&witness){let body='';for await(const part of req){body+=part;if(body.length>600)throw Error('large witness');}records.push({url:route,...JSON.parse(body)});res.writeHead(204).end();return;}
  if(req.method!=='GET'){res.writeHead(405).end();return;}
  if(route==='/__route_witness_state'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({records,paths:hubs}));return;}
  if(route==='/koto-practice-corridor.html')hubs.push({url:route,referrer:req.headers.referer??null});
  const file=resolve(root,'.'+route);
  if(!file.startsWith(root+sep))throw Error('outside QA root');
  const bytes=await readFile(file);
  res.writeHead(200,{'Content-Type':media[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 }catch{res.writeHead(404).end();}
});
const room={
 press:{stem:'kps',slug:'koto-press-studio',play:'reference',steps:[[0,3.35],[-2,3.35],[-3.25,1.6]]},
 release:{stem:'krs',slug:'koto-release-studio',play:'reference',steps:[[0,3.35],[2,3.35],[3.25,1.6]]},
 lineage:{stem:'klg',slug:'koto-lineage-gallery',play:'play-a',steps:[[0,3.35],[0,1.6],[0,-.4]]},
};
(async()=>{
 server.listen(Number(process.env.QA_PORT||0),'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 let b;
 try{
 b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});

 for(const [dest,x] of Object.entries(room)){
  const touch=dest==='release',probeKey=engine+'-'+dest+'-'+Date.now(),p=await b.newPage({viewport:{width:320,height:568},reducedMotion:'reduce',hasTouch:touch,
    forcedColors:(engine==='chromium'&&dest==='lineage')?'active':'none'});
  const errors=[],paths=[];p.on('pageerror',e=>errors.push(e.message));p.on('framenavigated',f=>{if(f===p.mainFrame())paths.push(new URL(f.url()).pathname);});
  await p.addInitScript(({dest,probeKey})=>{
   // This is only a transparent native-clock observer, not product storage.
   if(dest==='lineage')HTMLCanvasElement.prototype.getContext=()=>null;
   const q=window.kotoReturnClock={start:0,cut:0,touch:0};
   document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id.endsWith('-corridor-exit'))q.touch++;},true);
   const C=window.AudioContext??window.webkitAudioContext;
   window[window.AudioContext?'AudioContext':'webkitAudioContext']=class extends C{
    createOscillator(){return this.watch(super.createOscillator());}
    createBufferSource(){return this.watch(super.createBufferSource());}
    watch(n){
     const a=n.start.bind(n),s=n.stop.bind(n),clock=this;let scheduledEnd=null;
     n.start=(...x)=>{q.start++;return a(...x);};
     n.stop=(...x)=>{const at=clock.currentTime;const out=s(...x);if(!x.length){q.cut++;const data={probeKey,cut:q.cut,touch:q.touch,at,scheduledEnd};try{navigator.sendBeacon('/__route_witness_'+location.pathname.replaceAll('/',''),JSON.stringify(data));}catch{}}else scheduledEnd=x[0];return out;};
     return n;
    }
   };
  },{dest,probeKey});
  const watch=(id,k,v)=>p.waitForFunction(([id,k,v])=>document.getElementById(id)?.getAttribute('data-'+k)===v,[id,k,v],{timeout:9500,polling:25});
  const hub=base+'/koto-practice-corridor.html',lesson=base+'/'+x.slug+'.html';
  await p.goto(hub);await p.locator('#kpc-destination').selectOption(dest);
  await watch('kpc-position','state','requested');
  await p.locator('#kpc-walk').click();
  for(const [xx,z] of x.steps){await p.locator('#kpc-step-walk').click();await watch('kpc-position','x',String(xx));await watch('kpc-position','z',String(z));}
  await watch('kpc-position','at',dest);
  await p.locator('#kpc-enter').click();await p.waitForURL(lesson);
  const top=p.locator('#'+x.stem+'-corridor-return'),foot=p.locator('#'+x.stem+'-corridor-exit');
  await top.waitFor({state:'visible'});
  const structure=await p.evaluate(({stem})=>{
   const r=key=>{const a=document.getElementById(stem+key),b=a.getBoundingClientRect();
    return {height:b.height,width:b.width,href:a.getAttribute('href'),referrer:a.referrerPolicy,tabIndex:a.tabIndex,tag:a.tagName};};
   return {top:r('-corridor-return'),bottom:r('-corridor-exit'),viewport:innerWidth,doc:document.documentElement.scrollWidth,
    storage:[sessionStorage.length,localStorage.length]};
  },x);
  assert.equal(structure.doc,320);assert.equal(structure.viewport,320);
  for(const a of [structure.top,structure.bottom]){assert.equal(a.href,'./koto-practice-corridor.html');assert.equal(a.referrer,'no-referrer');assert.equal(a.tag,'A');assert.equal(a.tabIndex,0);assert.ok(a.width>=44&&a.height>=44);}
  const topActive=await p.evaluate(()=>document.activeElement.id);
  assert.notEqual(topActive,x.stem+'-corridor-return');
  for(let i=0;i<6;i++){
   await p.keyboard.press('Tab');
   if(await p.evaluate(()=>document.activeElement.id)===x.stem+'-corridor-return')break;
  }
  assert.equal(await p.evaluate(()=>document.activeElement.id),x.stem+'-corridor-return');
  if(dest==='lineage'){
   const sel=(k,v)=>p.locator('#klg-'+k).selectOption(v);
   await sel('role','zone');await sel('actor','record');await p.locator('#klg-commit').click();
   await sel('role','kotoCredit');await sel('actor','miyagi');await p.locator('#klg-commit').click();
  }
  await p.locator('#'+x.stem+'-'+x.play).click();
  await watch(x.stem+'-audio','active','true');
  const early=await p.evaluate(()=>kotoReturnClock.start);
  assert.ok(early>0);
  if(touch){
   await foot.scrollIntoViewIfNeeded();
   await foot.tap();
  }else{
   await top.focus();
   await p.keyboard.press('Enter');
  }
  await p.waitForURL(hub);
  await watch('kpc-position','state','idle');await watch('kpc-position','at','hub');
  await watch('kpc-audio','active','false');await watch('kpc-evidence','reference-complete','false');
  await watch('kpc-evidence','choice-complete','false');
  const newState=await p.evaluate(()=>[location.search,location.hash,sessionStorage.length,localStorage.length,kotoReturnClock.start]);
  assert.deepEqual(newState,['','',...structure.storage,0]);
  assert.equal(await p.locator('#kpc-enter').isDisabled(),true);assert.deepEqual(errors,[]);
  assert.deepEqual(paths,['/koto-practice-corridor.html','/'+x.slug+'.html','/koto-practice-corridor.html']);
  const witness=await p.waitForFunction(async ([slug,key])=>{
   const result=await (await fetch('/__route_witness_state')).json(),old=result.records.filter(r=>r.url==='/__route_witness_'+slug+'.html'&&r.probeKey===key);
   return old.length?{old,hubs:result.paths}:false;
  },[x.slug,probeKey],{polling:35,timeout:5000}).then(h=>h.jsonValue());
  assert.ok(witness.old.length<=early&&witness.old.some(v=>v.at<v.scheduledEnd),JSON.stringify(witness.old));
  if(touch)assert.ok(witness.old.some(v=>v.touch===1),JSON.stringify(witness.old));
  assert.equal(witness.hubs.at(-1).referrer,null);
  console.log(engine,JSON.stringify({dest,modality:touch?'touch-footer':'keyboard-heading',cssTargets:[structure.top,structure.bottom],oldNativeStarts:early,cuts:witness.old.length,state:'cold-hub',noStorageWrites:true,referrer:null}));
  await p.close();
 }
 }finally{if(b)await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
