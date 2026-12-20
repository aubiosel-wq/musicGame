'use strict';
const A=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), pw=require('playwright');
const {spawn}=require('node:child_process');
const root=path.resolve(process.env.QA_APP_ROOT||path.resolve(__dirname,'..'));
const port=Number(process.env.QA_PORT||4431),origin='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium';
const fixtures=[
 {name:'touch',touch:true},{name:'keys',allowSound:true},{name:'reduced',reduced:true},{name:'forced',forced:true},{name:'no-canvas',deny:true}
];
(async()=>{
 let b,s;
 try{
  s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
  for(let i=0;i<100;i++){
   if(await fetch(origin+'/concert-hall.html').then(r=>r.ok).catch(()=>false))break;
   if(i===99)throw Error('No local hall');
   await new Promise(r=>setTimeout(r,50));
  }
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  for(const f of fixtures){
   const p=await b.newPage({viewport:{width:320,height:568},hasTouch:!!f.touch,forcedColors:f.forced?'active':'none',reducedMotion:f.reduced?'reduce':'no-preference'});
   try{
    const errors=[],network=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();network.push(r.request().url());return r.abort();});
    await p.addInitScript(({deny})=>{
     const probe=window.__hallRouteProof={created:0,voices:0,stops:0,keys:[],touch:[]};
     const C=window.AudioContext||window.webkitAudioContext;
     if(C)window.AudioContext=class extends C{constructor(...x){super(...x);probe.created++;}};
     for(const [fn,key] of [['start','voices'],['stop','stops']]){
      const original=OscillatorNode.prototype[fn];
      OscillatorNode.prototype[fn]=function(...a){
       const r=original.apply(this,a);probe[key]++;
       if(fn==='start'&&probe.firstAt===undefined&&Number.isFinite(a[0])){probe.firstAt=a[0];probe.ctx=this.context;}
       return r;
      };
     }
     document.addEventListener('touchstart',e=>{if(e.target.id==='hall-prepare-poly')probe.touch.push([e.isTrusted,e.touches.length]);},true);
     document.addEventListener('keydown',e=>{if(e.target.id==='hall-prepare-poly')probe.keys.push([e.isTrusted,e.key]);},true);
     if(deny){const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(...x){return null;};}
    },f);
    await p.goto(origin+'/concert-hall.html');
    const button=id=>p.locator('#'+id),prep=button('hall-prepare-poly'),start=button('hall-poly-start'),listen=button('hall-listen');
    if(f.forced&&!await p.evaluate(()=>matchMedia('(forced-colors: active)').matches)){
     console.log(JSON.stringify({engine,case:f.name,unsupported:'forced-colors'}));continue;
    }
    await prep.waitFor({state:'visible'});await p.evaluate(()=>document.fonts.ready);
    A.equal(await p.evaluate(()=>scrollY),0);
    const visible=id=>p.evaluate(id=>{
     const x=document.getElementById(id),r=x.getBoundingClientRect();
     return {w:r.width,h:r.height,top:r.top,bottom:r.bottom,viewport:innerHeight,scrollTop:scrollY,inside:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,
       target:x.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),focused:document.activeElement===x,horizontal:document.documentElement.scrollWidth-innerWidth};
    },id);
    for(const id of ['hall-listen','hall-prepare-poly']){
     const q=await visible(id);A.ok(q.w>=44&&q.h>=44&&q.inside&&q.target&&q.horizontal<=1,id+': '+JSON.stringify(q));
    }
    const activate=async()=>{
     if(f.touch)await prep.tap();
     else {
      await listen.focus();await p.keyboard.press('Tab');
      A.ok(await prep.evaluate(e=>document.activeElement===e),'listening action must tab directly to prepare');
      await p.keyboard.press('Enter');
     }
    };
    const moved=async()=>{
     A.equal(await p.locator('[data-mode="poly-guided"]').getAttribute('aria-pressed'),'true');
     A.ok(await listen.isHidden());A.ok(await button('hall-feedback').isHidden());
     A.match(await start.innerText(),/开始演奏/);
     A.ok(await p.locator('[data-mode="poly-transfer"]').isDisabled());
     await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     const q=await visible('hall-poly-start');A.ok(q.focused&&q.target&&q.inside&&q.w>=44&&q.h>=44,JSON.stringify(q));
    };
    await activate();await moved();
    if(f.touch)A.deepEqual(await p.evaluate(()=>__hallRouteProof.touch),[[true,1]]);
    else A.deepEqual(await p.evaluate(()=>__hallRouteProof.keys),[[true,'Enter']]);
    A.deepEqual(await p.evaluate(()=>[__hallRouteProof.created,__hallRouteProof.voices]),[0,0]);
    if(f.allowSound){
     await p.locator('[data-mode="listen"]').click();
     await listen.click();await p.waitForFunction(()=>__hallRouteProof.ctx?.state==='running'&&__hallRouteProof.ctx.currentTime>=__hallRouteProof.firstAt+.025);
     const before=await p.evaluate(()=>({created:__hallRouteProof.created,voices:__hallRouteProof.voices,stops:__hallRouteProof.stops}));
     await prep.click();await moved();
     const after=await p.evaluate(()=>({created:__hallRouteProof.created,voices:__hallRouteProof.voices,stops:__hallRouteProof.stops}));
     A.equal(before.created,1);A.equal(after.created,before.created);A.equal(after.voices,before.voices);
     A.ok(after.stops>before.stops,'old audition must stop, not start a guide');
    }
    A.deepEqual(errors,[]);A.deepEqual(network,[]);
    console.log(JSON.stringify({engine,case:f.name,firstFold:true,coldFocus:true,oldSoundStopped:!!f.allowSound,guideDidNotAutostart:true,physical:false}));
   }finally{await p.close();}
  }
 }finally{await b?.close();s?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
