'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url');
const port=Number(process.env.QA_PORT||6803),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium',old=process.env.QA_EXPECT_OLD==='1',root=resolve(process.env.QA_APP_ROOT||resolve(__dirname,'..'));
const wood=[155,433],bell=[495,801],seq=Array.from({length:24},(_,i)=>i);
const el=(p,id)=>p.locator('#hall-'+id),mode=(p,x)=>p.locator('[data-mode="'+x+'"]');
const exp=(step,kind)=>{const rows=[],push=(i,notes)=>{for(const hz of notes)rows.push([Math.round(i*step*1e6),hz]);};
 if(kind==='listen')for(let c=0;c<6;c++){for(const i of [0,2,4])push(c*6+i,wood);for(const i of [0,3])push(c*6+i,bell);}
 else for(const i of seq){push(i,[320]);if(kind==='guide'||i<12){if((kind==='guide'?[0,2,4]:[1,3,5]).includes(i%6))push(i,wood);if((kind==='guide'?[0,3]:[1,4]).includes(i%6))push(i,bell);}}return rows;};
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
 for(let i=0;i<125;i++){if(await fetch(host+'/').then(x=>x.ok).catch(()=>false))break;if(i===124)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
 const {polyPlan}=await import(pathToFileURL(resolve(root,'src/concert-hall-poly.js')));
 b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--no-sandbox']}:{})});
 async function setup(fallback){
 const p=await b.newPage({viewport:{width:320,height:568},hasTouch:!fallback,reducedMotion:fallback?'reduce':'no-preference'}),errors=[],external=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async r=>{const url=r.request().url();if(!url.startsWith(host+'/')){external.push(url);return r.abort();}
 if(new URL(url).pathname!=='/src/concert-hall-scene.js')return r.continue();const res=await r.fetch(),src=await res.text();A.equal(src.split('export function mountConcertHall').length,2);
 const body=src.replace('export function mountConcertHall','function actualMountConcertHall')+'\nexport function mountConcertHall(c){const v=actualMountConcertHall(c);return {...v,render(s){window.__hall.frames.push(s);return v.render(s);}}}';return r.fulfill({contentType:'text/javascript; charset=utf-8',body});});
 await p.addInitScript(fallback=>{if(fallback)HTMLCanvasElement.prototype.getContext=()=>null;
 const q=window.__hall={starts:[],frames:[],created:0,disconnects:0,touches:[]},AC=window.AudioContext??window.webkitAudioContext,os=OscillatorNode.prototype.start;
 class Probe extends AC{constructor(...a){super(...a);q.created++;q.ctx=this;}}if(window.AudioContext)window.AudioContext=Probe;else window.webkitAudioContext=Probe;
 OscillatorNode.prototype.start=function(at=0,...a){const out=os.call(this,at,...a);q.ctx=this.context;q.starts.push({at,hz:this.frequency.value});return out;};
 const c=AudioNode.prototype.connect,d=AudioNode.prototype.disconnect,masters=new WeakSet();
 AudioNode.prototype.connect=function(dst,...a){const out=c.call(this,dst,...a);if(this instanceof GainNode&&dst===this.context.destination)masters.add(this);return out;};
 AudioNode.prototype.disconnect=function(...a){const out=d.apply(this,a);if(masters.delete(this))q.disconnects++;return out;};
 document.addEventListener('pointerup',e=>{const id=e.target.closest?.('a,button')?.id;if(e.isTrusted&&['campaign-rehearsal-ticket','hall-listen'].includes(id))q.touches.push([id,e.pointerType]);},true);
 },fallback);return {p,errors,external};}
 const qcount=p=>p.evaluate(()=>__hall.created), normalized=p=>p.evaluate(()=>__hall.starts.map((x,_,a)=>[Math.round((x.at-a[0].at)*1e6),x.hz])),clear=p=>p.evaluate(()=>{__hall.starts=[];__hall.frames=[];});
 async function realTap(p,loc){const hit=await loc.evaluate(a=>{const r=a.getBoundingClientRect(),x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;return{x,y,w:r.width,h:r.height,ok:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&document.elementFromPoint(x,y)?.closest('a,button')===a};});A.ok(hit.ok&&hit.w>=44&&hit.h>=44,JSON.stringify(hit));await p.touchscreen.tap(hit.x,hit.y);return[hit.w,hit.h];}
 async function cross(p,fallback){
 await p.goto(host+'/');await p.locator('#main-view .campaign-hero').waitFor();A.equal(await qcount(p),0);A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 const ticket=p.locator('#campaign-rehearsal-ticket');let size=null;
 if(old){A.equal(await ticket.count(),0);await p.locator('[data-action="nav-toggle"]').tap();await p.locator('#sidebar a[href="./concert-hall.html"]').tap();}
 else{A.equal(await ticket.count(),1);A.equal(await ticket.getAttribute('href'),'./concert-hall.html');
 if(fallback){for(let i=0;i<30&&await p.evaluate(()=>document.activeElement.id)!=='campaign-rehearsal-ticket';i++)await p.keyboard.press('Tab');A.equal(await p.evaluate(()=>document.activeElement.id),'campaign-rehearsal-ticket');await p.keyboard.press('Enter');}
 else size=await realTap(p,ticket);}
 await p.waitForURL(host+'/concert-hall.html');await el(p,'listen').waitFor();A.equal(await qcount(p),0);A.equal(await mode(p,'poly-transfer').isDisabled(),true);
 if(fallback){A.equal(await p.locator('.hall-canvas').isHidden(),true);for(const sel of ['.hall-brand','.room-atlas-return','#hall-listen']){await p.keyboard.press('Tab');A.ok(await p.locator(sel).evaluate(a=>a===document.activeElement));}await p.keyboard.press('Enter');}else await realTap(p,el(p,'listen'));
 await p.waitForFunction(()=>{const q=__hall;return q.starts.length===60&&q.ctx?.state==='running'&&q.ctx.currentTime>q.starts[0].at+.022;});A.deepEqual(await normalized(p),exp(.31,'listen'));A.equal(await qcount(p),1);
 if(!fallback&&!old)A.deepEqual(await p.evaluate(()=>__hall.touches),[['hall-listen','touch']]);return{size,nativeNoteStarts:60,clockPassedFirstOnset:true,fallback};}
 const zero=p=>p.evaluate(()=>__hall.starts[0].at);
 const virtual=p=>p.evaluate(()=>{const q=__hall,c=q.ctx,v=q.v={time:c.currentTime,stamp:null};Object.defineProperties(c,{currentTime:{configurable:true,get:()=>v.time},getOutputTimestamp:{configurable:true,value:()=>({contextTime:v.time,performanceTime:v.stamp??performance.now()})}});});
 const restore=p=>p.evaluate(()=>{delete __hall.ctx.currentTime;delete __hall.ctx.getOutputTimestamp;delete __hall.v;});
 const rows=(p,start,step,indices)=>p.evaluate(async({start,step,indices})=>{const q=__hall,c=document.querySelector('.hall-canvas'),out=[];
 for(const i of indices){const prev=q.frames.length;q.v.time=start+(i+.12)*step;q.v.stamp=null;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));out.push({i,newFrame:q.frames.length>prev,state:q.frames.at(-1),raster:c.toDataURL(),pads:[...document.querySelectorAll('[data-pad]')].map(x=>x.dataset.state??'')});}return out;},{start,step,indices});
 const main=await setup(false),p=main.p,entry=await cross(p,false);
 await mode(p,'poly-guided').click();await clear(p);await virtual(p);await el(p,'poly-start').click();
 await p.waitForFunction(()=>__hall.starts.length===64);A.deepEqual(await normalized(p),exp(.31,'guide'));
 const g0=await zero(p),guide=polyPlan('poly-guided',0),g=await rows(p,g0,.31,[0,2,3,12,14,15]);
 A.ok(g.every(s=>s.newFrame&&s.state.running));A.deepEqual(g.map(({state:s})=>[s.groupA>0,s.groupB>0]),[[true,true],[true,false],[false,true],[true,true],[true,false],[false,true]]);A.ok(g[3].pads.every(s=>s==='active'));
 await p.evaluate(({start,tgt,end})=>{const q=__hall,pad=document.querySelector('[data-pad=a]'),keys={a:'KeyF',b:'KeyJ',both:'Space'},events=new Map();
 for(const [v,a] of Object.entries(tgt))for(const t of a)events.set(t,events.has(t)?'both':v);
 for(const [t,v] of [...events].sort((a,b)=>a[0]-b[0])){const e=new KeyboardEvent('keydown',{code:keys[v],bubbles:true,cancelable:true});q.v.time=start+t;q.v.stamp=e.timeStamp;pad.dispatchEvent(e);}q.v.time=start+end+.008;q.v.stamp=null;},{start:g0,tgt:guide.targets,end:guide.duration});
 await el(p,'feedback').waitFor({state:'visible'});A.match(await el(p,'summary').textContent(),/A 命中 6\/6.*B 命中 4\/4.*合拍 2\/2/);A.equal(await mode(p,'poly-transfer').isDisabled(),false);A.equal(await mode(p,'transfer').isDisabled(),true);
 await restore(p);await p.waitForFunction(()=>__hall.disconnects>=2);
 await mode(p,'poly-transfer').click();await clear(p);await el(p,'poly-start').click();
 await p.waitForFunction(()=>{const q=__hall;return q.starts.length===44&&q.ctx.state==='running'&&q.ctx.currentTime>=q.starts[0].at+.31;});A.deepEqual(await normalized(p),exp(.27,'transfer'));
 if(!old)A.ok(await p.evaluate(()=>__hall.frames.length>0&&__hall.frames.every(s=>s.groupA===0&&s.groupB===0)));
 await virtual(p);const t0=await zero(p),r=await rows(p,t0,.27,seq);A.ok(r.every(s=>s.newFrame&&s.pads.every(v=>!v)));A.deepEqual(r.map(s=>!!s.state.running),seq.map(i=>i<12));
 const leak=a=>a.filter(x=>x.state.groupA>0||x.state.groupB>0).map(x=>x.i),should=old?[1,3,4,5,7,9,10,11]:[];
 A.deepEqual(leak(r),should);await p.emulateMedia({reducedMotion:'reduce'});
 const still=await rows(p,t0,.27,seq);A.ok(still.every(s=>s.newFrame&&s.state.reducedMotion&&s.raster.length>300));A.deepEqual(leak(still),should);
 const rasterCount=new Set(still.map(x=>x.raster)).size;if(old)A.ok(rasterCount>2);else A.equal(rasterCount,1);
 const canvas=p.locator('.hall-canvas'),pre=await canvas.evaluate(c=>c.toDataURL());await p.locator('[data-pad=a]').focus();await p.keyboard.press('f');await p.waitForFunction(()=>document.querySelector('[data-pad=a]').dataset.state==='active');
 const self=await p.evaluate(()=>{const q=__hall,s=q.frames.at(-1);return {a:s.groupA,b:s.groupB,notes:q.starts.slice(44).map(e=>e.hz)}});
 A.ok(self.a>.75);A.equal(self.b,0);A.deepEqual(self.notes,wood);A.notEqual(await canvas.evaluate(c=>c.toDataURL()),pre);
 await el(p,'poly-start').click();await restore(p);A.deepEqual(main.errors,[]);A.deepEqual(main.external,[]);await p.close();
 let fallback=null;if(!old){const f=await setup(true);fallback=await cross(f.p,true);A.deepEqual(f.errors,[]);A.deepEqual(f.external,[]);await f.p.close();}
 console.log(JSON.stringify({engine,version:b.version(),beforeFoil:old,entry,fallback,guidedAudioStarts:64,nativeDemoVoiceSchedules:20,nativeClockPassedFirstVoicedOnset:true,neutralTickStarts:24,transferFramesChecked:r.length,visualLeakPhases:leak(r),reducedTransferRasters:rasterCount,self,physicalAcceptance:false}));
 }finally{if(b)await b.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
