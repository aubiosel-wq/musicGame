'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(process.env.QA_APP_ROOT||resolve(__dirname,'..')),port=Number(process.env.QA_PORT||6871),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium',old=process.env.QA_EXPECT_OLD==='1';
const expected=[];for(let i=0;i<24;i++){const k=Math.round(i*.31*1e6);expected.push([k,320]);if([0,2,4].includes(i%6))for(const hz of [155,433])expected.push([k,hz]);if([0,3].includes(i%6))for(const hz of [495,801])expected.push([k,hz]);}
(async()=>{const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let browser;try{
 for(let i=0;i<125;i++){if(await fetch(host+'/').then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('test server not ready');await new Promise(r=>setTimeout(r,50));}
 browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']} : {});
 const p=await browser.newPage({viewport:{width:320,height:568},reducedMotion:'reduce'}),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{if(r.request().url().startsWith(host+'/'))return r.continue();external.push(r.request().url());return r.abort();});
 await p.addInitScript(()=>{const q=window.__early={starts:[],presses:[],status:[],phase:[]},native=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(at=0,...args){const out=native.call(this,at,...args);q.starts.push({at,hz:this.frequency.value});q.ctx=this.context;return out;};
 document.addEventListener('keydown',e=>{if(e.isTrusted&&e.code==='Space'&&q.v&&e.target.closest?.('[data-pad]')){q.v.stamp=e.timeStamp;q.presses.push({raw:q.v.at-q.starts[0].at,pad:e.target.dataset.pad});}},true);});
 const f=id=>p.locator('#hall-'+id);await p.goto(host+'/concert-hall.html');await p.locator('[data-mode=poly-guided]').press('Enter');A.equal(await p.locator('[data-cal-apply]').isChecked(),false);
 await f('poly-start').press('Enter');await p.waitForFunction(()=>__early.starts.length===64);const schedule=await p.evaluate(()=>__early.starts.map((x,_,a)=>[Math.round((x.at-a[0].at)*1e6),x.hz]));A.deepEqual(schedule,expected);A.equal(await p.evaluate(()=>document.activeElement.dataset.pad),'a');
 const t0=await p.evaluate(()=>{const q=__early,c=q.ctx;q.v={at:c.currentTime,stamp:null};Object.defineProperties(c,{currentTime:{configurable:true,get:()=>q.v.at},getOutputTimestamp:{configurable:true,value:()=>({contextTime:q.v.at,performanceTime:q.v.stamp??performance.now()})}});return q.starts[0].at;});
 const move=async t=>p.evaluate(async({t0,t})=>{__early.v.at=t0+t;__early.v.stamp=null;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return{status:document.getElementById('hall-status').textContent,phase:document.getElementById('hall-phase').textContent};},{t0,t});
 const opening=await move(.31);A.equal(opening.phase,'示范周期 1 / 2');
 await p.evaluate(()=>{const q=__early;for(const[k,id]of [['status','hall-status'],['phase','hall-phase']]){const node=document.getElementById(id);new MutationObserver(()=>{const text=node.textContent;if(q[k].at(-1)!==text)q[k].push(text);}).observe(node,{subtree:true,childList:true,characterData:true});}});
 const handoff=await move(2.02),early=await move(3.580);A.equal(handoff.phase,'示范周期 2 / 2');A.deepEqual(early,handoff);
 if(old)A.match(early.status,/暂不记分/);else A.equal(early.status,'示范周期 2 / 2：先听，准备跟拍。');
 await p.keyboard.press('Space');A.equal(await p.evaluate(()=>__early.starts.length),64,'too early cannot schedule user onset');
 const later=await move(3.670);A.deepEqual(later,early);await p.keyboard.press('Space');
 const activity=await p.evaluate(()=>({notes:__early.starts.slice(64).map(x=>[Math.round((x.at-__early.starts[0].at)*1e6),x.hz]),keys:__early.presses,status:__early.status,phase:__early.phase}));
 A.deepEqual(activity.notes,[155,433,495,801].map(hz=>[3677000,hz]));A.equal(activity.keys.length,2);A.ok(activity.keys.every(k=>k.pad==='a'));A.deepEqual(activity.keys.map(k=>Math.round(k.raw*1000)),[3580,3670]);A.deepEqual(activity.status,[handoff.status]);A.deepEqual(activity.phase,[handoff.phase]);
 const normal=await move(3.750);A.equal(normal.phase,'演奏周期 1 / 2');if(!old)A.equal(normal.status,'进入演奏阶段，请按听到的周期击打。');
 const changes=await p.evaluate(()=>[__early.status.length,__early.phase.length]);A.deepEqual(changes,[2,2]);
 await move(7.460);await f('feedback').waitFor({state:'visible'});const score=await f('summary').textContent();A.match(score,/A 命中 1\/6，多击 0 次，平均误差 50 毫秒.*B 命中 1\/4，多击 0 次，平均误差 50 毫秒.*合拍 1\/2/);A.equal(await p.locator('[data-mode=poly-transfer]').isDisabled(),true);A.equal(await f('poly-recovery-action').getAttribute('data-action'),'practice-both');
 await p.evaluate(()=>{delete __early.ctx.currentTime;delete __early.ctx.getOutputTimestamp;delete __early.v;});A.deepEqual(errors,[]);A.deepEqual(external,[]);
 console.log(JSON.stringify({engine,version:browser.version(),old,authoredStarts:schedule.length,earlyWindow:[3.5867,3.72],tooEarly3_580Rejected:true,accepted3_670WithFourOriginalUserPartials:true,score,changes,demoNotice:handoff.status,hardwareVerified:false}));
 }finally{if(browser)await browser.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}})().catch(e=>{console.error(e);process.exitCode=1});
