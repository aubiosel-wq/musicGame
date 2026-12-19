'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url');
const root=resolve(process.env.QA_APP_ROOT||resolve(__dirname,'..')),port=Number(process.env.QA_PORT||6861),engine=process.env.QA_BROWSER||'chromium',host='http://127.0.0.1:'+port;
const edit=(p,id)=>p.locator('#hall-'+id),m=(p,mode)=>p.locator('[data-mode="'+mode+'"]'),delay=ms=>new Promise(r=>setTimeout(r,ms));
const range=Array.from({length:24},(_,i)=>i),wood=[155,433],metal=[495,801];
function nativeSchedule(variant,step){const out=[],A0=variant===0?[1,3,5]:variant===1?[0,2,4]:[1,3,5],B0=variant===0||variant===1?[1,4]:[0,3];
 for(const i of range){const t=Math.round(i*step*1e6),a=variant===null?[0,2,4]:A0,b=variant===null?[0,3]:B0;out.push([t,320]);
 if(variant===null||i<12){if(a.includes(i%6))for(const hz of wood)out.push([t,hz]);if(b.includes(i%6))for(const hz of metal)out.push([t,hz]);}}
 return out;}
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let browser;
 try{for(let i=0;i<125;i++){if(await fetch(host+'/').then(x=>x.ok).catch(()=>false))break;if(i===124)throw Error('fixture server not ready');await delay(50);}
 const {polyPlan}=await import(pathToFileURL(resolve(root,'src/concert-hall-poly.js')));
 browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']} : {});
 const noCanvas=process.env.QA_NO_CANVAS==='1',p=await browser.newPage({viewport:{width:320,height:568},hasTouch:!noCanvas,reducedMotion:'reduce'}),errors=[],outside=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async r=>{const u=r.request().url();if(!u.startsWith(host+'/')){outside.push(u);return r.abort();}if(new URL(u).pathname!=='/src/concert-hall-scene.js')return r.continue();
 const res=await r.fetch(),raw=await res.text();A.equal(raw.split('export function mountConcertHall').length,2);
 const body=raw.replace('export function mountConcertHall','function actual')+'\nexport function mountConcertHall(canvas){const v=actual(canvas);return {...v,render(s){window.__recoverProbe.visual=s;return v.render(s);}}}';return r.fulfill({contentType:'text/javascript; charset=utf-8',body});});
 await p.addInitScript(noCanvas=>{if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;const q=window.__recoverProbe={contexts:0,starts:[],touches:0,visual:null};
 const old=OscillatorNode.prototype.start,C=window.AudioContext??window.webkitAudioContext;class Counter extends C{constructor(...a){super(...a);q.ctx=this;q.contexts++;}}if(window.AudioContext)window.AudioContext=Counter;else window.webkitAudioContext=Counter;
 OscillatorNode.prototype.start=function(at=0,...a){const out=old.call(this,at,...a);q.ctx=this.context;q.starts.push({at,hz:this.frequency.value});return out;};
 document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.closest?.('#hall-poly-recovery-action'))q.touches++;},true);},noCanvas);
 const recover=edit(p,'poly-recovery'),action=edit(p,'poly-recovery-action'),go=edit(p,'poly-start'),focus=edit(p,'poly-focus'),result=edit(p,'feedback'),unlock=m(p,'poly-transfer'),audience=edit(p,'listen');
 const counts=()=>p.evaluate(()=>[__recoverProbe.contexts,__recoverProbe.starts.length]);const active=async(mode)=>A.equal(await m(p,mode).getAttribute('aria-pressed'),'true');const summary=()=>edit(p,'summary').textContent(),receipts=[];
 async function save(label,expect,pass,regex){await recover.waitFor({state:'visible'});A.equal(await action.getAttribute('data-action'),expect);const feedback=await summary(),outcome=await edit(p,'results-title').textContent();A.equal(outcome.includes('已通过'),pass);if(regex)A.match(feedback,regex);receipts.push({label,action:expect,score:feedback});}
 async function choose(next,{voice='both',touch=false}={}){const before=await counts();
 if(touch&&!noCanvas){await action.scrollIntoViewIfNeeded();const hit=await action.evaluate(e=>{const r=e.getBoundingClientRect(),x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;return{x,y,w:r.width,h:r.height,match:document.elementFromPoint(x,y)?.closest('button')===e};});A.ok(hit.match&&hit.w>=44&&hit.h>=44,JSON.stringify(hit));await p.touchscreen.tap(hit.x,hit.y);}else await action.press('Enter');
 await active(next);await recover.waitFor({state:'hidden'});A.equal(await result.isVisible(),false);A.equal(await go.evaluate(e=>e===document.activeElement),true);if(next==='poly-guided')A.equal(await focus.inputValue(),voice);A.deepEqual(await counts(),before,'preparation scheduled audio or constructed context');}
 async function round({blind=false,attempt=0,voice='both'}={}){
 await p.evaluate(()=>{const q=__recoverProbe,c=q.ctx,v=q.v={time:c.currentTime,stamp:null};q.starts=[];Object.defineProperties(c,{currentTime:{configurable:true,get:()=>v.time},getOutputTimestamp:{configurable:true,value:()=>({contextTime:v.time,performanceTime:v.stamp??performance.now()})}});});
 A.equal(await recover.isVisible(),false);const plan=polyPlan(blind?'poly-transfer':'poly-guided',attempt,voice);
 await go.press('Enter');await p.waitForFunction(n=>__recoverProbe.starts.length===n,blind?44:64);const ledger=await p.evaluate(()=>__recoverProbe.starts);
 A.deepEqual(ledger.map((a,_,all)=>[Math.round((a.at-all[0].at)*1e6),a.hz]),nativeSchedule(blind?attempt:null,plan.step));A.equal(await recover.isVisible(),false);A.equal(await result.isVisible(),false);
 if(blind&&!noCanvas){const preview=await p.evaluate(async({t0,step})=>{const q=__recoverProbe,arr=[];for(const i of [0,1,3,4,7,11,12]){q.v.time=t0+(i+.10)*step;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));arr.push(q.visual);}return arr;},{t0:ledger[0].at,step:plan.step});A.ok(preview.every(s=>s?.groupA===0&&s?.groupB===0),'recovery exposed hidden authored voices');}
 return {plan,t0:ledger[0].at};}
 const restore=()=>p.evaluate(()=>{const q=__recoverProbe;delete q.ctx.currentTime;delete q.ctx.getOutputTimestamp;delete q.v;});
 async function inject(r,input){await p.evaluate(({t0,duration,input})=>{const q=__recoverProbe,keys={a:'KeyF',b:'KeyJ',both:'Space'},events=new Map(),list=document.querySelectorAll('[data-pad]');const pad=[...list].find(x=>!x.disabled);
 for(const[k,row]of Object.entries(input))for(const t of row)events.set(t,events.has(t)&&events.get(t)!==k?'both':k);
 for(const[t,k]of [...events].sort((a,b)=>a[0]-b[0])){const e=new KeyboardEvent('keydown',{code:keys[k],bubbles:true,cancelable:true});q.v.time=t0+t;q.v.stamp=e.timeStamp;pad.dispatchEvent(e);}q.v.stamp=null;q.v.time=t0+duration+.010;
 },{t0:r.t0,duration:r.plan.duration,input});await recover.waitFor({state:'visible'});await restore();}
 await p.goto(host+'/concert-hall.html');await audience.waitFor();A.deepEqual(await counts(),[0,0]);A.equal(await recover.isVisible(),false);
 await audience.press('Enter');await p.waitForFunction(()=>__recoverProbe.starts.length===60&&__recoverProbe.ctx.currentTime>__recoverProbe.starts[0].at+.022);A.equal(await recover.isVisible(),false);
 await m(p,'poly-guided').press('Enter');
 let r=await round();await go.press('Enter');await restore();A.equal(await result.isVisible(),false);A.equal(await recover.isVisible(),false);A.equal(await unlock.isDisabled(),true);
 r=await round();await p.locator('[data-pad=a]').focus();await inject(r,{a:r.plan.targets.a.slice(0,1),b:r.plan.targets.b});
 await save('needs A','practice-a',false,/A 命中 1\/6.*B 命中 4\/4/);
 A.equal(await edit(p,'results-title').evaluate(e=>document.activeElement===e&&e.getBoundingClientRect().top>=0&&e.getBoundingClientRect().bottom<=innerHeight),true,'completed owned focus has visible result');
 await choose('poly-guided',{voice:'a',touch:true});A.equal(await unlock.isDisabled(),true);
 r=await round({voice:'a'});A.equal(await p.locator('[data-pad=b]').isDisabled(),true);await inject(r,{a:r.plan.targets.a,b:[]});
 await save('solo A passes, remains locked','practice-both',true,/A 命中 6\/6/);A.equal(await unlock.isDisabled(),true);await choose('poly-guided');
 r=await round();await p.locator('.hall-brand').focus();await inject(r,{a:r.plan.targets.a,b:r.plan.targets.b.slice(1)});await save('needs B','practice-b',false,/A 命中 6\/6.*B 命中 3\/4/);
 A.equal(await p.locator('.hall-brand').evaluate(e=>document.activeElement===e),true,'completed round must not steal unrelated focus');
 await choose('poly-guided',{voice:'b'});
 await focus.selectOption('both');r=await round();await inject(r,{a:r.plan.targets.a.map(t=>t-.05),b:r.plan.targets.b.map(t=>t+.05)});
 await save('individual passes but common strikes miss by 100 ms','practice-joint',false,/A 命中 6\/6.*B 命中 4\/4.*合拍 0\/2/);await choose('poly-guided');
 r=await round();await inject(r,r.plan.targets);await save('complete both','open-transfer',true,/A 命中 6\/6.*B 命中 4\/4.*合拍 2\/2/);A.equal(await unlock.isDisabled(),false);await choose('poly-transfer');A.equal(await focus.isVisible(),false);
 r=await round({blind:true,attempt:0});A.equal(r.plan.step,.27);await inject(r,{a:[12,14,16,18,20,22].map(x=>x*.27),b:[12,15,18,21].map(x=>x*.27)});
 await save('blind old pattern fails','practice-both',false,/A 命中 0\/6.*B 命中 0\/4/);await choose('poly-guided');A.equal(await unlock.isDisabled(),false);await unlock.press('Enter');
 r=await round({blind:true,attempt:1});A.equal(r.plan.step,.34);await inject(r,r.plan.targets);await save('fresh held-out success','retry-transfer',true,/A 命中 6\/6.*B 命中 4\/4.*合拍 2\/2/);await choose('poly-transfer');
 r=await round({blind:true,attempt:2});A.equal(r.plan.step,.29);await go.press('Enter');await restore();A.equal(await recover.isVisible(),false);A.equal(await result.isVisible(),false);A.equal(await unlock.isDisabled(),false);
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);A.deepEqual(errors,[]);A.deepEqual(outside,[]);
 const touches=await p.evaluate(()=>__recoverProbe.touches);A.equal(touches,noCanvas?0:1);
 console.log(JSON.stringify({engine,version:browser.version(),noCanvas,touches,receipts,blindTempos:[.27,.34,.29],preparationNoSound:true,visibleResultAndExternalFocusKept:true,ownClockNotHumanProof:true,canvasBlindVisualProtected:!noCanvas}));
 }finally{if(browser)await browser.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
