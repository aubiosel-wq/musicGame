'use strict';
// Private local browser witness: ride a real route and stop actual BufferSources on return.
const A=require('node:assert/strict'),pw=require('playwright'),http=require('node:http'),{spawn}=require('node:child_process'),{once}=require('node:events'),{randomUUID}=require('node:crypto');
const engine=process.env.QA_BROWSER||'chromium',front=Number(process.env.QA_PORT||6611),back=front+1,origin='http://127.0.0.1:'+front,app='http://127.0.0.1:'+back,hall='/koto-practice-corridor.html',room='/japanese-score-listening-desk.html';
(async()=>{
 const child=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),env:{...process.env,PORT:String(back)},stdio:'ignore'});
 const nav=[],cuts=[];let browser;
 const proxy=http.createServer((q,r)=>{
  const path=new URL(q.url,origin).pathname;
  if(path==='/__kpcAudioReturn'&&q.method==='POST'){
   let s='';q.on('data',v=>{s+=v;if(s.length>600)q.destroy();});
   q.on('end',()=>{try{cuts.push(JSON.parse(s));r.writeHead(204).end();}catch{r.writeHead(400).end();}});return;
  }
  if(path===hall||path===room)nav.push({path,url:q.url,referer:q.headers.referer??''});
  const target=http.request(app+q.url,{method:q.method,headers:q.headers},x=>{r.writeHead(x.statusCode,x.headers);x.pipe(r);});
  target.on('error',()=>r.writeHead(502).end());q.pipe(target);
 });
 try{
  await new Promise((ok,no)=>{proxy.once('error',no);proxy.listen(front,'127.0.0.1',ok);});
  for(let i=0;i<140;i++){
   if(await fetch(app+'/').then(r=>r.ok).catch(()=>false))break;
   if(i===139)throw Error('Local server not ready');
   await new Promise(r=>setTimeout(r,50));
  }
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  for(const direct of [false,true]){
   const nonce=randomUUID(),p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce'}),errors=[],external=[];
   await p.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();external.push(r.request().url());return r.abort();});
   p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(({nonce,direct})=>{
    if(direct)HTMLCanvasElement.prototype.getContext=()=>null;
    const q=window.__kpcReturn={contexts:0,sources:[]};const AC=window.AudioContext??window.webkitAudioContext;
    const C=class extends AC{
     constructor(...a){super(...a);q.contexts++;q.c=this;}
     createBufferSource(){
      const n=super.createBufferSource(),start=n.start.bind(n),stop=n.stop.bind(n),rec={on:null,off:null,index:q.sources.length};q.sources.push(rec);
      n.start=(...a)=>{const out=start(...a);rec.on=a[0]??this.currentTime;return out;};
      n.stop=(...a)=>{
       const at=this.currentTime,out=stop(...a);
       if(a.length)rec.off=a[0];
       else try{navigator.sendBeacon('/__kpcAudioReturn',JSON.stringify({nonce,index:rec.index,at,on:rec.on,off:rec.off,running:this.state==='running'}));}catch{}
       return out;
      };
      return n;
     }
    };
    if(window.AudioContext)window.AudioContext=C;else window.webkitAudioContext=C;
   },{nonce,direct});
   const k=id=>p.locator('#kpc-'+id),j=id=>p.locator('#jsl-'+id),
    pos=()=>k('position').evaluate(e=>[e.dataset.state,e.dataset.at,+e.dataset.x,+e.dataset.z]);
   await p.goto(origin+hall+'?test_marker='+nonce+'#only-local');
   await k('destination').locator('option[value="listening"]').waitFor({state:'attached'});
   A.deepEqual(await pos(),['idle','hub',0,5.65]);A.equal(await k('enter').isDisabled(),true);
   A.equal(await p.evaluate(()=>__kpcReturn.contexts),0);
   const navStart=nav.length;
   if(direct){
    await k('direct').locator('summary').press('Enter');A.deepEqual(await pos(),['idle','hub',0,5.65]);
    await Promise.all([p.waitForURL(origin+room),k('direct').locator('a[href="./japanese-score-listening-desk.html"]').press('Enter')]);
   }else{
    await k('canvas').press('4');A.deepEqual(await pos(),['requested','hub',0,5.65]);A.equal(await k('enter').isDisabled(),true);
    await k('canvas').press('Enter');A.equal(await p.evaluate(()=>document.activeElement.id),'kpc-walk');await k('walk').press('Enter');
    const steps=[[0,3.35],[0,1.60],[-2.45,-.45]];
    for(let i=0;i<steps.length;i++){
     await k('step-walk').press('Enter');A.deepEqual((await pos()).slice(2),steps[i]);
     A.equal(await k('enter').isDisabled(),i!==2);
    }
    A.deepEqual(await pos(),['arrived','listening',-2.45,-.45]);A.equal(await p.evaluate(()=>__kpcReturn.contexts),0);A.equal(nav.length,navStart);
    for(const id of ['technical','docent','audio-controls','evidence'])A.equal(await k(id).isVisible(),false);
    await Promise.all([p.waitForURL(origin+room),k('enter').press('Enter')]);
   }
   A.deepEqual(nav.at(-1),{path:room,url:room,referer:''});
   await j('field').locator('option').nth(1).waitFor({state:'attached'});
   const cold=await p.evaluate(()=>({ref:document.referrer,contexts:__kpcReturn.contexts,stores:[localStorage.length,sessionStorage.length],
    placed:[...document.querySelectorAll('#jsl-drafts [data-value]')].map(e=>e.dataset.value),
    proofs:['a-full','b-full','b-without-bed'].map(k=>document.getElementById('jsl-play-proof').getAttribute('data-'+k))}));
   A.deepEqual([cold.ref,cold.contexts,cold.stores,cold.proofs],['',0,[0,0],['false','false','false']]);A.ok(cold.placed.length===7&&cold.placed.every(x=>x===''));
   await j('play-b').press('Enter');
   await p.waitForFunction(()=>{const q=__kpcReturn,t=q.c?.currentTime;return q.sources.length===15&&q.c.state==='running'&&q.sources.some(s=>t>=s.on+.05&&t+.2<s.off);},null,{timeout:6000});
   const link=direct?p.locator('footer a[href="./koto-practice-corridor.html"]'):j('corridor-return');
   await Promise.all([p.waitForURL(origin+hall),link.press('Enter')]);
   A.deepEqual(nav.at(-1),{path:hall,url:hall,referer:''});
   await k('destination').locator('option[value="listening"]').waitFor({state:'attached'});
   A.deepEqual(await pos(),['idle','hub',0,5.65]);A.equal(await k('enter').isDisabled(),true);
   A.deepEqual(await p.evaluate(()=>[document.referrer,__kpcReturn.contexts,localStorage.length,sessionStorage.length]),['',0,0,0]);
   for(let i=0;i<80&&cuts.filter(r=>r.nonce===nonce).length<15;i++)await new Promise(r=>setTimeout(r,25));
   const receipt=cuts.filter(r=>r.nonce===nonce);
   A.equal(receipt.length,15);A.equal(new Set(receipt.map(r=>r.index)).size,15);
   A.ok(receipt.every(r=>Number.isFinite(r.on)&&Number.isFinite(r.off)));
   const early=receipt.filter(r=>r.running&&r.on<=r.at&&r.at<r.off);
   A.ok(early.length>0,'no actual native cut inside a playing interval');
   A.deepEqual(errors,[]);A.deepEqual(external,[]);
   console.log(JSON.stringify({engine,direct,originalCuts:receipt.length,actuallyActiveEarlyCuts:early.length,firstActive:early[0],coldBothWays:true,explicitSameTab:true,externalRequests:0,physicalAcceptance:false}));
   await p.close();
  }
 }finally{
  if(browser)await browser.close();
  await new Promise(resolve=>{proxy.close(resolve);proxy.closeAllConnections?.();});
  if(child.exitCode===null){child.kill();await once(child,'exit');}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
