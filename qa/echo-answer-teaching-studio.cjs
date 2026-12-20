'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{resolve}=require('node:path'),{spawn}=require('node:child_process');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||4460),origin='http://127.0.0.1:'+port;
const cases=[{name:'audio-guide',touch:true},{name:'visual-transfer',deny:true},{name:'forced-transfer',forced:true,reduced:true}];
const url='/echo-answer-teaching-studio.html';
(async()=>{
 let b,server;
 try{
  server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
  for(let i=0;i<=100;i++){
   if(await fetch(origin+url).then(r=>r.ok).catch(()=>false))break;
   if(i===100)throw Error('Local room not ready');await new Promise(r=>setTimeout(r,50));
  }
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  for(const c of cases.filter(x=>!process.env.QA_VIS_MODE||process.env.QA_VIS_MODE===x.name)){
   const p=await b.newPage({viewport:{width:320,height:568},hasTouch:!!c.touch,forcedColors:c.forced?'active':'none',reducedMotion:c.reduced?'reduce':'no-preference'});
   try{
    const f=id=>p.locator('#erl-'+id),errors=[],outside=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
    await p.addInitScript(({deny})=>{
     const q=window.__erl={graphs:0,starts:[],touch:[]};
     const Native=window.AudioContext||window.webkitAudioContext;
     if(Native)window.AudioContext=class extends Native{constructor(...a){super(...a);q.graphs++;}};
     const original=OscillatorNode.prototype.start;
     OscillatorNode.prototype.start=function(t,...a){const v=original.call(this,t,...a);q.ctx=this.context;q.starts.push([t,this.frequency.value]);return v;};
     document.addEventListener('touchstart',e=>{if(e.target.id==='erl-canvas')q.touch.push([e.isTrusted,e.touches.length]);},true);
     if(deny){const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(...a){return this.id==='erl-canvas'?null:get.apply(this,a);};}
    },c);
    await p.goto(origin+url);
    if(c.forced&&!await p.evaluate(()=>matchMedia('(forced-colors: active)').matches)){console.log(JSON.stringify({engine,mode:c.name,unsupported:'forced-colors'}));continue;}
    await f('pitch').locator('option').nth(4).waitFor({state:'attached'});
    A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===320));
    const isVisual=!!(c.deny||c.forced);
    A.equal(await f('canvas').isHidden(),isVisual);
    A.ok(await f('check').isDisabled());
    const sel=(k,m)=>f(k).selectOption(String(m)),key=x=>f(x).press('Enter');
    const still=()=>p.evaluate(()=>[__erl.graphs,__erl.starts.length]);
    A.deepEqual(await still(),[0,0]);
    if(c.touch){
     const hit=await p.evaluate(async()=>{
      const model=await import('/src/echo-answer-teaching-studio-model.js'),scene=await import('/src/echo-answer-teaching-studio-scene.js');
      const cv=document.querySelector('#erl-canvas'),r=cv.getBoundingClientRect();
      const t=scene.projectEchoAnswerTeachingStudio(Math.round(r.width),Math.round(r.height),model.getStudy('guide'),{activeTake:'a'}).targets.find(t=>t.kind==='take'&&t.value==='b');
      scrollBy(0,r.top+t.y-innerHeight/2);const after=cv.getBoundingClientRect(),x=after.left+t.x,y=after.top+t.y;
      return {x,y,w:t.w,h:t.h,actual:document.elementFromPoint(x,y)===cv};
     });
     A.ok(hit.actual&&hit.w>=44&&hit.h>=44);await p.touchscreen.tap(hit.x,hit.y);
     A.equal(await f('take').inputValue(),'b');A.equal(await f('draft').locator('[data-take]').count(),0);
     A.deepEqual(await p.evaluate(()=>__erl.touch),[[true,1]]);
    }
    const write=async(t,[i,l,m])=>{
     await sel('take',t);await sel('start',i);await sel('length',l);await sel('pitch',m);await key('write');
     A.equal(await f('draft').locator('[data-take="'+t+'"][data-start="'+i+'"]').getAttribute('data-midi'),String(m));
    };
    async function cue(entry,pitches){
     await sel('entry',entry);
     for(const n of pitches)await f('pool').locator('input[value="'+n+'"]').check();
     await key('write-cue');
    }
    async function play(scope,{cross=false}={}){
     await f('play-'+scope).click();
     if(cross){
      await p.waitForFunction(()=>document.querySelector('#erl-playhead').textContent.startsWith('A 答句 · 第'));
      await sel('take','b');
      A.match(await f('playhead').innerText(),/^A 答句/);
     }
     await p.waitForFunction(()=>document.querySelector('#erl-stop').disabled,null,{timeout:8500});
     A.match(await f('status').innerText(),/已完整呈现/);
    }
    if(isVisual){
     await p.locator('[data-study="transfer"]').press('Enter');await f('visual-only').check();
     await cue(6,[62,65,69,74]);
     for(const row of [[6,1,65],[7,2,69],[9,3,62]])await write('a',row);
     for(const row of [[6,2,69],[8,1,74],[9,3,62]])await write('b',row);
     await play('call');await play('a');await play('b');await key('check');
     A.equal(await f('result').getAttribute('data-passed'),'true');
     A.equal(await f('result').getAttribute('data-modality'),'visual');
     A.deepEqual(await still(),[0,0]);
    }else{
     await cue(8,[60,62,64,67]);
     for(const row of [[8,1,64],[14,2,60]])await write('a',row);
     for(const row of [[8,2,64],[14,2,60]])await write('b',row);
     A.deepEqual(await still(),[0,0]);
     await play('call');await play('a',{cross:true});await play('b');await key('check');
     A.equal(await f('result').getAttribute('data-passed'),'false');
     A.match(await f('result').innerText(),/两份答句确实在中间出现不同起音／音高：需调整/);
     A.match(await f('result').innerText(),/B 的入点、音集、结尾和实际句形：符合/);
     await write('b',[8,2,67]);A.ok(await f('result').isHidden()&&await f('check').isDisabled());
     await play('call');await play('a');await play('b');await key('check');
     A.equal(await f('result').getAttribute('data-passed'),'true');
     A.equal(await f('result').getAttribute('data-modality'),'audio');
     A.ok(await p.evaluate(()=>__erl.graphs===1&&__erl.starts.length>=20));
    }
    A.deepEqual(errors,[]);A.deepEqual(outside,[]);
    console.log(JSON.stringify({engine,mode:c.name,heldOut:isVisual,selectionNotPlayback:true,literalAnswers:true,hardware:false}));
   }finally{await p.close();}
  }
 }finally{await b?.close();server?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
