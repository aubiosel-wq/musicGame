'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),http=require('node:http');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||7088);
const origin='http://127.0.0.1:'+port,upstream='http://127.0.0.1:'+(port+1);
const logPath='/__qa_pedal_cut';
(async()=>{
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port+1)},stdio:'ignore'});
 const receipts=new Map();
 const proxy=http.createServer((req,res)=>{
  if(new URL(req.url,origin).pathname===logPath&&req.method==='POST'){
   let body='';req.on('data',s=>{body+=s;if(body.length>30000)req.destroy();});
   req.on('end',()=>{try{const event=JSON.parse(body);receipts.set(event.marker,event);res.writeHead(204).end();}catch{res.writeHead(400).end();}});
   return;
  }
  const up=http.request(upstream+req.url,{method:req.method,headers:req.headers},reply=>{
   res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);
  });up.on('error',()=>res.writeHead(502).end());req.pipe(up);
 });
 let b;
 try {
  await new Promise((ok,no)=>{proxy.once('error',no);proxy.listen(port,'127.0.0.1',ok);});
  for(let i=0;i<125;i++){if(await fetch(upstream).then(r=>r.ok).catch(()=>false))break;
   if(i===124)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const external=[],errors=[];
  async function setup(fallback){
   const p=await b.newPage({viewport:{width:320,height:650},hasTouch:true,reducedMotion:fallback?'reduce':'no-preference',
    ...(fallback?{forcedColors:'active'}:{})});
   await p.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort();});
   p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(fallback=>{
    const q=window.__pedal={starts:[],cuts:[],masters:new WeakSet(),disconnects:[],projectedTaps:0};
    if(fallback){
     const get=HTMLCanvasElement.prototype.getContext;
     HTMLCanvasElement.prototype.getContext=function(...a){return this.id==='ppc-canvas'?null:get.apply(this,a);};
    }
    const ids=new WeakMap(),start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
    const conn=AudioNode.prototype.connect,dis=AudioNode.prototype.disconnect;
    OscillatorNode.prototype.start=function(at=0,...args){
     const r=start.call(this,at,...args);ids.set(this,q.starts.length);
     q.starts.push({at,end:null,hz:this.frequency.value});q.ctx=this.context;return r;
    };
    OscillatorNode.prototype.stop=function(...args){
     const r=stop.apply(this,args),i=ids.get(this);
     if(i!==undefined){
      if(args.length)q.starts[i].end=args[0];
      else q.cuts.push({i,at:this.context.currentTime,state:this.context.state});
     }
     return r;
    };
    AudioNode.prototype.connect=function(x,...rest){
     const result=conn.call(this,x,...rest);
     if(this instanceof GainNode&&x===this.context.destination)q.masters.add(this);
     return result;
    };
    AudioNode.prototype.disconnect=function(...rest){
     const result=dis.apply(this,rest);
     if(!rest.length&&q.masters.has(this))q.disconnects.push(this.context.currentTime);
     return result;
    };
    document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.target.id==='ppc-canvas'&&e.pointerType==='touch')q.projectedTaps++;},true);
   },fallback);
   return p;
  }
  const f=(p,k)=>p.locator('#ppc-'+k);
  async function cleanPage(p,path){
   await p.waitForURL(origin+'/'+path);
   A.deepEqual(await p.evaluate(()=>[location.pathname,location.search,location.hash,document.referrer]),['/'+path,'','','']);
   A.equal(await p.evaluate(()=>__pedal.starts.length),0);
   A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
  }
  async function leave(p,from,play,marker){
   const link=p.locator('[data-pedal-corridor]');
   A.equal(await link.getAttribute('href'),'./pedal-practice-corridor.html');
   A.equal(await link.getAttribute('referrerpolicy'),'no-referrer');
   await p.evaluate(({marker,logPath})=>{
    addEventListener('pagehide',()=>{
     const {starts,cuts,disconnects}=__pedal;
     navigator.sendBeacon(logPath,JSON.stringify({marker,starts,cuts,disconnects}));
    },{once:true});
   },{marker,logPath});
   await p.locator(play).press('Enter');
   await p.waitForFunction(()=>__pedal.starts.length>2&&__pedal.ctx?.state==='running'&&
    __pedal.ctx.currentTime>=Math.min(...__pedal.starts.map(n=>n.at))+.028);
   await link.press('Enter');
   await cleanPage(p,'pedal-practice-corridor.html');
   for(let i=0;i<100&&!receipts.has(marker);i++)await new Promise(r=>setTimeout(r,40));
   const stats=receipts.get(marker);A.ok(stats,from+' missing post-app pagehide witness');
   A.ok(stats.cuts.some(cut=>{
    const n=stats.starts[cut.i];
    return n&&cut.at>=n.at+.012&&cut.at<n.end-.012;
   }),JSON.stringify({from,stats}));
   A.deepEqual([...new Set(stats.cuts.map(x=>x.i))].sort((a,b)=>a-b),stats.starts.map((_,i)=>i));
   if(from==='center')A.ok(stats.disconnects.length>0,'active center output must disconnect');
   return {starts:stats.starts.length,cut:stats.cuts.length,disconnects:stats.disconnects.length};
  }
  async function go(p,to,wanted){
   await f(p,'destination').selectOption(to);
   A.ok(await f(p,'enter').isDisabled());
   await f(p,'move').press('Enter');
   await p.waitForFunction(s=>document.getElementById('ppc-location').textContent.includes(s),wanted);
  }
  const p=await setup(false);
  await p.goto(origin+'/damper-pedal-rail.html');
  await p.locator('#dp-draft').waitFor();
  await p.locator('#dp-tick').selectOption('1');await p.locator('#dp-down').press('Enter');
  await p.locator('#dp-save').press('Enter');A.ok(!(await p.locator('#dp-a').isDisabled()));
  A.match(await p.locator('#dp-marks').textContent(),/格 1 下踏/);
  const right=await leave(p,'right','#dp-draft','right-early');
  A.ok(await f(p,'enter').isDisabled());
  A.deepEqual(await f(p,'destination').locator('option').evaluateAll(e=>e.map(x=>x.value)),['','junction']);
  const nodeRem=await p.evaluate(async()=>{
   const {getCorridor,enterCorridor,getView}=await import('/src/pedal-practice-corridor-model.js');
   const {projectPedalPracticeCorridor}=await import('/src/pedal-practice-corridor-scene.js');
   const c=document.getElementById('ppc-canvas'),r=c.getBoundingClientRect();
   const p=projectPedalPracticeCorridor(Math.round(r.width),Math.round(r.height),getCorridor(),{state:getView(enterCorridor()),selected:''});
   return p.targets.find(t=>t.kind==='move'&&t.value==='junction');
  });
  A.ok(nodeRem&&nodeRem.w>=44&&nodeRem.h>=44);
  await f(p,'canvas').tap({position:{x:nodeRem.x,y:nodeRem.y}});
  A.equal(await p.evaluate(()=>__pedal.projectedTaps),1);
  A.equal(await f(p,'destination').inputValue(),'junction');A.ok(await f(p,'enter').isDisabled());
  await f(p,'move').press('Enter');
  await p.waitForFunction(()=>document.getElementById('ppc-location').textContent.includes('正在'));
  A.ok(await f(p,'enter').isDisabled());
  await p.keyboard.press('Escape');
  A.match(await f(p,'location').textContent(),/入口/);
  await f(p,'canvas').focus();await p.keyboard.press('ArrowRight');
  A.equal(await f(p,'destination').inputValue(),'junction');
  A.match(await f(p,'location').textContent(),/入口/);
  await go(p,'junction','分流点');
  await f(p,'destination').selectOption('center');await f(p,'move').press('Enter');
  await p.waitForFunction(()=>!document.getElementById('ppc-enter').disabled);
  A.equal(new URL(p.url()).pathname,'/pedal-practice-corridor.html');
  await f(p,'enter').dispatchEvent('click');
  A.equal(new URL(p.url()).pathname,'/pedal-practice-corridor.html');
  const centerDoor=await p.evaluate(async()=>{
   const m=await import('/src/pedal-practice-corridor-model.js');
   const v=await import('/src/pedal-practice-corridor-scene.js');
   const state=m.advanceMove(m.startMove(m.advanceMove(m.startMove(m.enterCorridor(),'junction'),917),'center'),1235);
   const box=document.getElementById('ppc-canvas').getBoundingClientRect();
   return v.projectPedalPracticeCorridor(Math.round(box.width),Math.round(box.height),m.getCorridor(),{state:m.getView(state),selected:''})
    .targets.find(x=>x.kind==='door'&&x.value===m.getView(state).door.id);
  });
  A.ok(centerDoor&&centerDoor.w>=44&&centerDoor.h>=44);
  await f(p,'canvas').tap({position:{x:centerDoor.x,y:centerDoor.y}});
  A.equal(await p.evaluate(()=>document.activeElement.id),'ppc-enter');
  await f(p,'enter').press('Enter');await cleanPage(p,'sostenuto-select-studio.html');
  A.ok(await p.locator('#sos-check').isDisabled());
  A.match(await p.locator('#sos-draft').textContent(),/未存踏板类型/);
  // Use an authored held center note to leave enough real sounding time
  // even when native keyboard navigation scrolls a long narrow page.
  await p.locator('#sos-pedal').selectOption('center');
  await p.locator('#sos-commit-pedal').press('Enter');
  await p.locator('#sos-tick').selectOption('2');await p.locator('#sos-down').press('Enter');
  await p.locator('#sos-tick').selectOption('11');await p.locator('#sos-lift').press('Enter');
  const center=await leave(p,'center','#sos-play-draft','center-early');
  A.ok(await f(p,'enter').isDisabled());

  const q=p;await q.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
  await q.waitForFunction(()=>document.getElementById('ppc-fallback').hidden===false);
  A.ok(await f(q,'canvas').isHidden());A.ok(await f(q,'stage-keys').isHidden());
  A.ok(await f(q,'move').evaluate(e=>e.getBoundingClientRect().height>=44));
  A.ok(await f(q,'enter').isDisabled());
  await go(q,'junction','分流点');
  await f(q,'destination').selectOption('right');A.ok(await f(q,'enter').isDisabled());
  await f(q,'move').press('Enter');await q.waitForFunction(()=>!document.getElementById('ppc-enter').disabled);
  A.equal(new URL(q.url()).pathname,'/pedal-practice-corridor.html');
  await f(q,'enter').press('Enter');await cleanPage(q,'damper-pedal-rail.html');
  A.match(await q.locator('#dp-marks').textContent(),/没有踏板接点/);A.ok(await q.locator('#dp-a').isDisabled());
  const denied=await setup(true);await denied.goto(origin+'/pedal-practice-corridor.html');
  await denied.waitForFunction(()=>document.getElementById('ppc-fallback').hidden===false);
  A.ok(await f(denied,'enter').isDisabled());
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
  console.log(JSON.stringify({engine,version:b.version(),right,center,coldNoReferrer:true,coldSameTabDraftReset:true,fallbackApproachRequired:true,
   genuinePointerAndKeyboard:true,cancelReturnsOrigin:true,noCourseClaim:true,hardwareVerified:false}));
 }finally{
  await b?.close();if(proxy.listening)await new Promise(r=>{proxy.close(r);proxy.closeAllConnections?.();});
  if(child.exitCode===null){child.kill();await once(child,'exit');}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
