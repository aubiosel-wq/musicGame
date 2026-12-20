'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4450),origin='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium';
const cases=[
 {name:'native',w:320,h:568,touch:true},{name:'forced',w:320,h:568,forced:true},
 {name:'denied-canvas',w:320,h:568,deny:true},{name:'reduced',w:390,h:700,reduced:true},
];
const G=[[0,2,'attack',60],[2,1,'rest'],[3,1,'attack',67],[4,2,'carry'],[6,1,'rest'],[7,1,'attack',64]];
const T=[[0,1,'rest'],[1,1,'attack',62],[2,1,'carry'],[3,2,'carry'],[5,1,'rest'],[6,3,'attack',69],[9,1,'rest'],[10,2,'attack',65]];
(async()=>{
 let b,s;
 try{
  s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
  for(let i=0;i<=100;i++){
   if(await fetch(origin+'/rote-to-note-classroom.html').then(r=>r.ok).catch(()=>false))break;
   if(i===100)throw Error('Rote to note route not ready');await new Promise(r=>setTimeout(r,50));
  }
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  for(const cfg of cases.filter(x=>!process.env.QA_VIS_MODE||x.name===process.env.QA_VIS_MODE)){
   const p=await b.newPage({viewport:{width:cfg.w,height:cfg.h},hasTouch:!!cfg.touch,reducedMotion:cfg.reduced?'reduce':'no-preference',forcedColors:cfg.forced?'active':'none'});
   try{
    const f=x=>p.locator('#rtc-'+x),error=[],outside=[];
    p.on('pageerror',e=>error.push(e.message));
    await p.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
    await p.addInitScript(({deny})=>{
     const q=window.__rtc={graphs:0,starts:[],touches:[]};
     const AC=window.AudioContext||window.webkitAudioContext;
     if(AC)window.AudioContext=class extends AC{constructor(...a){super(...a);q.graphs++;}};
     const native=OscillatorNode.prototype.start;
     OscillatorNode.prototype.start=function(when,...a){const result=native.call(this,when,...a);q.ctx=this.context;q.starts.push({when,pitch:this.frequency.value});return result;};
     if(deny){const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(...a){return this.id==='rtc-canvas'?null:original.apply(this,a);};}
     document.addEventListener('touchstart',e=>{if(e.target.id==='rtc-canvas')q.touches.push([e.isTrusted,e.touches.length]);},true);
    },cfg);
    await p.goto(origin+'/rote-to-note-classroom.html');
    if(cfg.forced&&!await p.evaluate(()=>matchMedia('(forced-colors: active)').matches)){console.log(JSON.stringify({engine,mode:cfg.name,unsupported:'forced-colors'}));continue;}
    await f('at').locator('option').nth(7).waitFor({state:'attached'});
    A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),cfg.w);
    A.ok(await f('play-call').evaluate(e=>{
     const r=e.getBoundingClientRect(),x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;
     return scrollY===0&&r.width>=44&&r.height>=44&&r.top>=0&&r.bottom<=innerHeight&&e.contains(document.elementFromPoint(x,y));
    }),'first-fold listening action must be fully visible and tappable');
    A.ok(await f('reference').isHidden()&&await f('score-assist').isHidden()&&await f('check').isDisabled());
    A.deepEqual(await p.evaluate(()=>[__rtc.graphs,__rtc.starts.length]),[0,0]);
    const select=(k,n)=>f(k).selectOption(String(n)),act=k=>f(k).press('Enter');
    async function card([i,l,k,m]){
     await select('at',i);await select('kind',k);await select('ticks',l);if(k==='attack')await select('midi',m);
     await act('write-tile');
     A.equal(await f('draft').locator('[data-tick="'+i+'"]').getAttribute('data-kind'),k);
    }
    async function putPulse(i){await select('pulse',i);await act('write-pulse');}
    async function complete(scope){
     await f('play-'+scope).click();
     await p.waitForFunction(()=>document.getElementById('rtc-stop').disabled,null,{timeout:7800});
     A.match(await f('status').innerText(),/已完整呈现/);
    }
    const noStage=cfg.forced||cfg.deny;
    A.equal(await f('canvas').isHidden(),!!noStage);
    A.equal(await f('fallback').isHidden(),!noStage);
    if(cfg.touch){
     await f('canvas').scrollIntoViewIfNeeded();
     const point=await p.evaluate(async()=>{
      const s=await import('/src/rote-to-note-classroom-model.js'),scene=await import('/src/rote-to-note-classroom-scene.js');
      const canvas=document.getElementById('rtc-canvas'),r=canvas.getBoundingClientRect();
      const b=scene.projectRoteToNoteClassroom(Math.round(r.width),Math.round(r.height),s.getStudy('guide')).targets.find(t=>t.kind==='position'&&t.value===2);
      if(r.top+b.y<55||r.top+b.y>innerHeight-45)scrollBy(0,r.top+b.y-innerHeight/2);
      const now=canvas.getBoundingClientRect();return {x:now.left+b.x,y:now.top+b.y,w:b.w,h:b.h};
     });
     A.ok(point.w>=44&&point.h>=44);await p.touchscreen.tap(point.x,point.y);
     A.equal(await f('at').inputValue(),'2');A.ok(await f('draft').locator('[data-kind]').count()===0);
     A.deepEqual(await p.evaluate(()=>__rtc.touches),[[true,1]]);
    }
    if(cfg.name==='native'){
     const image=()=>f('canvas').evaluate(c=>c.toDataURL());
     await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     const cold=await image(),blank=await f('draft').innerText();
     await f('play-call').click();
     const witness=await p.waitForFunction(expected=>{
      const n=__rtc.starts.find(e=>Math.abs(e.pitch-261.625565)<.1),t=__rtc.ctx?.currentTime;
      if(__rtc.ctx?.state!=='running'||!n||t<n.when+.035||t>=n.when+.44)return null;
      return {same:document.getElementById('rtc-canvas').toDataURL()===expected,offset:t-n.when};
     },cold);
     const raw=await witness.jsonValue();A.equal(raw.same,true);A.ok(raw.offset<.44);
     A.equal(await f('draft').innerText(),blank);A.ok(await f('reference').isHidden());
     A.match(await f('playhead').innerText(),/^原始口令播放中；谱面保持不显示答案。$/);
     await p.waitForFunction(()=>document.getElementById('rtc-stop').disabled,null,{timeout:7000});
     A.match(await f('status').innerText(),/已完整呈现/);
     await putPulse(2);for(const a of G)await card(a);
     A.ok(await f('check').isDisabled());
     await complete('pulse');A.ok(await f('check').isDisabled());await complete('readback');
     await act('check');A.equal(await f('result').getAttribute('data-passed'),'true');
     A.equal(await f('result').getAttribute('data-modality'),'audio');
     await p.locator('[data-study=transfer]').click();A.ok(await f('result').isHidden());A.ok(await f('check').isDisabled());
     await complete('call');await putPulse(3);for(const a of T)await card(a);
     const nBefore=await p.evaluate(()=>__rtc.starts.length);
     const dCount=()=>p.evaluate(()=>__rtc.starts.filter(x=>Math.abs(x.pitch-293.66477)<.1).length);
     await complete('pulse');const beforeWrong=await dCount();await complete('readback');
     A.equal((await dCount())-beforeWrong,1);
     await act('check');A.equal(await f('result').getAttribute('data-passed'),'false');
     A.match(await f('result').innerText(),/实际新起音的位置：需调整/);
     A.match(await f('result').innerText(),/实际响的音高与时值：符合/);
     await card([2,1,'attack',62]); A.ok(await f('result').isHidden());
     await complete('pulse');const beforeFixed=await dCount();await complete('readback');
     A.equal((await dCount())-beforeFixed,2);
     await act('check');A.equal(await f('result').getAttribute('data-passed'),'true');
     A.ok(await p.evaluate(n=>__rtc.graphs===1&&__rtc.starts.length>n,nBefore));
    }else{
     await f('visual-only').check();A.ok(await f('reference').isHidden());
     await act('score-assist');
     A.ok(await f('reference').isVisible());A.match(await f('reference').innerText(),/读谱辅助/);
     await putPulse(2);for(const a of G)await card(a);
     await complete('pulse');await complete('readback');await act('check');
     A.equal(await f('result').getAttribute('data-passed'),'true');
     A.equal(await f('result').getAttribute('data-modality'),'score-assisted');
     A.equal(await f('result').getAttribute('data-assisted-seen'),'true');
     A.deepEqual(await p.evaluate(()=>[__rtc.graphs,__rtc.starts.length]),[0,0]);
     await f('visual-only').uncheck();
     A.ok(await f('reference').isHidden());A.equal(await f('reference').textContent(),'');
     A.ok(await f('result').isHidden());A.ok(await f('check').isDisabled());
    }
    A.deepEqual(error,[]);A.deepEqual(outside,[]);
    console.log(JSON.stringify({engine,mode:cfg.name,sourceNeutralDuringCall:cfg.name==='native',actualDoubleAttackSeparated:cfg.name==='native',clearedAssist:cfg.name!=='native',physical:false}));
   }finally{await p.close();}
  }
 }finally{await b?.close();s?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
