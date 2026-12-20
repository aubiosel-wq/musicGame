'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4439),origin='http://127.0.0.1:'+port;
const engine=process.env.QA_BROWSER||'chromium',mode=process.env.QA_VIS_MODE;
const scenes=[
 {name:'touch',w:320,h:568,touch:true},{name:'desktop',w:1440,h:900},
 {name:'reduced',w:390,h:680,reduced:true},{name:'no-canvas',w:320,h:568,deny:true}
];
const css='.hall-canvas';
(async()=>{
 let b,s;
 try{
  s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
  for(let i=0;i<=100;i++){
   if(await fetch(origin).then(x=>x.ok).catch(()=>false))break;
   if(i===100)throw Error('Local room unavailable');await new Promise(r=>setTimeout(r,50));
  }
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  for(const f of scenes.filter(x=>!mode||mode===x.name)){
   const p=await b.newPage({viewport:{width:f.w,height:f.h},hasTouch:!!f.touch,reducedMotion:f.reduced?'reduce':'no-preference'});
   try{
    const errors=[],other=[];p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();other.push(r.request().url());return r.abort();});
    await p.addInitScript(({deny})=>{
     const q=window.__pose={audio:0,copies:0,touches:0};
     const orig=CanvasRenderingContext2D.prototype.drawImage;
     CanvasRenderingContext2D.prototype.drawImage=function(...a){
      const value=orig.apply(this,a);if(this.canvas.matches('.hall-canvas'))q.copies++;
      return value;
     };
     if(deny){const context=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(...a){return this.matches('.hall-canvas')?null:context.apply(this,a);};}
     const AC=window.AudioContext||window.webkitAudioContext;
     if(AC)window.AudioContext=class extends AC{constructor(...a){super(...a);q.audio++;}};
     document.addEventListener('touchstart',e=>{if(e.isTrusted&&e.target.id==='hall-prepare-poly')q.touches++;},true);
    },f);
    await p.goto(origin+'/concert-hall.html');
    await p.locator('#hall-prepare-poly').waitFor({state:'visible'});
    await p.evaluate(()=>document.fonts.ready);
    const stable=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
    const get=()=>p.evaluate(css=>{
     const c=document.querySelector(css), q=window.__pose;
     const rect=c.getBoundingClientRect();
     return {image:c.toDataURL(),width:c.width,height:c.height,copies:q.copies,audio:q.audio,
      visible:rect.bottom>0&&rect.top<innerHeight,touches:q.touches};
    },css);
    await stable();const cold=await get();
    const prepare=p.locator('#hall-prepare-poly');
    if(f.touch)await prepare.tap();else await prepare.press('Enter');
    await stable();const guide=await get();
    A.equal(await p.evaluate(()=>document.activeElement.id),'hall-poly-start');
    A.equal(guide.audio,0);
    A.equal(guide.width,cold.width);A.equal(guide.height,cold.height);
    if(!f.deny){
     A.notEqual(guide.image,cold.image,'explicit guide preparation uses a different camera');
     A.equal(guide.copies,cold.copies+1,'one target-canvas paint after one pose change');
    }else A.equal(guide.copies,0);
    await stable();A.equal((await get()).copies,guide.copies);
    await p.locator('[data-mode="listen"]').click();await stable();const audience=await get();
    A.equal(audience.image,cold.image,'returning to audience restores neutral raster');
    await p.locator('[data-mode="guided"]').click();await stable();const seven=await get();
    A.equal(seven.image,audience.image,'7/8/conducting mode keeps audience camera');
    if(f.touch)A.equal(guide.touches,1);
    A.deepEqual(errors,[]);A.deepEqual(other,[]);
    console.log(JSON.stringify({engine,mode:f.name,steadyGuide:!f.deny,audienceRasterRestored:true,protectedConduct:true,
     guidesWithoutAudio:true,mobileStagePossiblyOffscreen:f.w===320&&!guide.visible,physical:false}));
   }finally{await p.close();}
  }
 }finally{await b?.close();s?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
