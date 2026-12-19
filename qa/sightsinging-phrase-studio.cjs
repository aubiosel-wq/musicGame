'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),http=require('node:http');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||7065);
const origin='http://127.0.0.1:'+port,upstream='http://127.0.0.1:'+(port+1);
const atomPath='/__qa_sfp_atom.js';
const atom=`class SyntheticPhrase extends AudioWorkletProcessor{
 constructor(o){super();this.frames=0;this.notes=o.processorOptions.notes;this.restMode=o.processorOptions.restMode;this.rest=o.processorOptions.rest;}
 process(_,output){
  const y=output[0][0];
  for(let i=0;i<y.length;i++,this.frames++){
   const t=this.frames*1000/sampleRate,n=this.notes.find(x=>t>=x[0]&&t<x[1]);
   if(n){
    const hz=440*2**((n[2]-69)/12);
    const env=Math.min(1,(t-n[0])/6,(n[1]-t)/6);
    y[i]=.19*env*Math.sin(2*Math.PI*hz*this.frames/sampleRate);
   }else if(this.rest&&t>=this.rest[0]&&t<this.rest[1]){
    y[i]=this.restMode==='dc'?.24:this.restMode==='tone'?.16*Math.sin(2*Math.PI*257*this.frames/sampleRate):0;
   }
   else y[i]=0;
  }
  return true;
 }
} registerProcessor('overtone-synthetic-phrase-qa',SyntheticPhrase);`;
const guide={notes:[[750,1250,60],[1750,2250,65]],rest:[1250,1750]};
const transfer={notes:[[540,1080,57],[1080,1440,64],[1980,2700,62]],rest:[1440,1980]};
(async()=>{
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port+1)},stdio:'ignore'});
 const server=http.createServer((req,res)=>{
  if(new URL(req.url,origin).pathname===atomPath){res.writeHead(200,{'content-type':'text/javascript'}).end(atom);return;}
  const proxy=http.request(upstream+req.url,{method:req.method,headers:req.headers},reply=>{res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);});
  proxy.on('error',()=>res.writeHead(502).end());req.pipe(proxy);
 });
 let b;
 try{
  await new Promise((yes,no)=>{server.once('error',no);server.listen(port,'127.0.0.1',yes);});
  for(let i=0;i<125;i++){if(await fetch(upstream).then(r=>r.ok).catch(()=>false))break;
   if(i===124)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const errors=[],outside=[];
  async function setup(deniedCanvas=false){
   const p=await b.newPage({viewport:{width:320,height:650},hasTouch:true,reducedMotion:'reduce',
    ...(deniedCanvas?{forcedColors:'active'}:{})});
   await p.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();outside.push(r.request().url());return r.abort();});
   p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(({atomPath,deniedCanvas})=>{
    if(deniedCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
    const q=window.__sing={active:null,notes:[],rest:null,restMode:'none',requests:0,leases:[],sourceCount:0,
     hold:false,permissionDenied:false,allow:null,refs:[],sampleRate:null};
    const A=window.AudioContext||window.webkitAudioContext,osc=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(t=0,...args){q.refs.push([t,this.frequency.value]);return osc.call(this,t,...args);};
    class SyntheticSourceContext extends A {
     constructor(...arg){super(...arg);q.active=this;q.sampleRate=this.sampleRate;}
     createMediaStreamSource(stream){
      q.sourceCount++;
      if(!q.leases.includes(stream))throw Error('Physical microphone must never be used in this fixture');
      return new AudioWorkletNode(this,'overtone-synthetic-phrase-qa',{
       numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[1],
       processorOptions:{notes:q.notes,rest:q.rest,restMode:q.restMode},
      });
     }
    }
    if(window.AudioContext)window.AudioContext=SyntheticSourceContext;else window.webkitAudioContext=SyntheticSourceContext;
    q.fakeRequest=async constraints=>{
     q.requests++;q.constraints=constraints;
     if(q.permissionDenied)throw new DOMException('simulated denial','NotAllowedError');
     await q.active.audioWorklet.addModule(atomPath);
     const lease=q.active.createMediaStreamDestination().stream;
     q.leases.push(lease);
     if(q.hold)await new Promise(r=>{q.allow=r;});
     return lease;
    };
    // Use an own property, not a method override on a potentially replaced
    // native MediaDevices wrapper (WebKit exposes a new wrapper in this rig).
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:q.fakeRequest}});
   },{atomPath,deniedCanvas});
   await p.goto(origin+'/sightsinging-phrase-studio.html');
   await p.waitForFunction(()=>document.getElementById('sfp-score').querySelectorAll('li').length===3);
   A.ok(await p.evaluate(()=>navigator.mediaDevices?.getUserMedia===__sing.fakeRequest),'synthetic capture is required before clicking');
   A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   return p;
  }
  const f=(p,id)=>p.locator('#sfp-'+id);
  const status=async(p,s)=>{
   try{return await p.waitForFunction(s=>document.getElementById('sfp-input-status').dataset.state===s,s,{timeout:11000});}
   catch(err){
    const observed=await p.evaluate(()=>{
     const el=document.getElementById('sfp-input-status'),q=window.__sing;
     return {state:el.dataset.state,message:el.textContent,requests:q.requests,sources:q.sourceCount,rate:q.sampleRate,
      contextState:q.active?.state,refs:q.refs.length,leases:q.leases.map(x=>x.getAudioTracks().map(t=>[t.readyState,t.enabled,t.muted]))};
    });
    throw Error('Expected '+s+' but observed '+JSON.stringify(observed)+' pageErrors='+JSON.stringify(errors),{cause:err});
   }
  };
  const set=async(p,shape,restMode='none')=>p.evaluate(({shape,restMode})=>Object.assign(__sing,{...shape,restMode}),{shape,restMode});
  const p=await setup(false);
  A.deepEqual(await p.evaluate(()=>[__sing.requests,__sing.refs.length]),[0,0]);
  A.ok(await f(p,'canvas').isVisible());
  A.ok(await f(p,'review-desk').isHidden());
  const projected=await p.evaluate(async()=>{
   const {getStudy}=await import('/src/sightsinging-phrase-model.js');
   const {projectSightSingingPhrase}=await import('/src/sightsinging-phrase-scene.js');
   const c=document.getElementById('sfp-canvas'),r=c.getBoundingClientRect(),study=getStudy('guide');
   return projectSightSingingPhrase(Math.round(r.width),Math.round(r.height),study,{}).targets;
  });
  const t=projected.find(r=>r.index===1);A.ok(t&&t.w>=44&&t.h>=44);
  await f(p,'canvas').tap({position:{x:t.x,y:t.y}});
  A.equal(await f(p,'score-slot').inputValue(),t.value);
  A.deepEqual(await p.evaluate(()=>[__sing.requests,__sing.refs.length]),[0,0]);
  await f(p,'notation-value').selectOption('2');await f(p,'notation-commit').press('Enter');
  A.match(await f(p,'notation-result').textContent(),/与纸谱相符.*不计作读唱/);
  A.equal(await f(p,'result').getAttribute('data-status'),null);
  {
   // Explicit first-pitch reference opens the software output, not a microphone.
   await f(p,'reference').press('Enter');
   await p.waitForFunction(()=>__sing.refs.length>0);
   A.equal(await p.evaluate(()=>__sing.requests),0);
   await f(p,'stop').press('Enter');
  }
  async function pressCapture(p){
   A.ok(await p.evaluate(()=>navigator.mediaDevices?.getUserMedia===__sing.fakeRequest),
    'test must not request a real microphone');
   await f(p,'capture').press('Enter');
  }
  async function capture(p,shape,expected,restMode='none'){
   await set(p,shape,restMode);
   const ref=await p.evaluate(()=>__sing.refs.length);
   await pressCapture(p);A.ok(await f(p,'review-desk').isHidden());
   await status(p,'complete');
   const result=await f(p,'result').getAttribute('data-status');
   if(expected==='not-pass')A.notEqual(result,'pass');
   else A.equal(result,expected);
   A.equal(await f(p,'result').getAttribute('data-modality'),'microphone');
   A.equal(await p.evaluate(()=>__sing.refs.length),ref,'reference started during evidence');
   A.ok(await p.evaluate(()=>__sing.leases.every(s=>s.getTracks().every(t=>t.readyState==='ended'))));
   return result;
  }
  const good=await capture(p,guide,'pass');
  A.ok(await f(p,'review-desk').isVisible());A.ok(await f(p,'review-panel').isHidden());
  const beforeInspection=await p.evaluate(()=>[__sing.refs.length,__sing.requests,__sing.sourceCount]);
  await f(p,'review-open').press('Enter');
  A.equal(await f(p,'review-open').getAttribute('aria-expanded'),'true');
  A.match(await f(p,'review-selection').textContent(),/谱面 750–1250 毫秒/);
  A.match(await f(p,'review-text').textContent(),/发声起点：约 [0-9]+–[0-9]+ 毫秒/);
  const measured=await f(p,'review-slot').locator('option').evaluateAll(es=>es.map(e=>({id:e.value,text:e.textContent})));
  const rest=measured.find(x=>x.text.includes('休止'));A.ok(rest);
  const reviewBox=await f(p,'review-canvas').boundingBox();
  const w=Math.round(reviewBox.width),h=Math.round(reviewBox.height),tw=(w-16-2*4)/3;
  await f(p,'review-canvas').tap({position:{x:8+tw/2+(tw+4),y:h-28}});
  A.equal(await f(p,'review-slot').inputValue(),rest.id);
  A.match(await f(p,'review-text').textContent(),/安静样本数.*不是连续的实测边界/);
  await f(p,'review-canvas').focus();await p.keyboard.press('Escape');
  A.ok(await f(p,'review-panel').isHidden());
  A.equal(await p.evaluate(()=>document.activeElement.id),'sfp-review-open');
  A.deepEqual(await p.evaluate(()=>[__sing.refs.length,__sing.requests,__sing.sourceCount]),beforeInspection);

  const shifted={...guide,notes:guide.notes.map(([a,b,m])=>[a+190,b+190,m])};
  const badTiming=await capture(p,shifted,'not-pass');
  await f(p,'review-open').press('Enter');
  A.match(await f(p,'review-text').textContent(),/未取得可靠边界/);
  const dcRest=await capture(p,guide,'not-pass','dc');
  const silent=await capture(p,{...guide,notes:[]},'not-pass');
  await f(p,'review-open').press('Enter');
  A.doesNotMatch(await f(p,'review-text').textContent(),/约 [0-9]+–[0-9]+ 毫秒/);
  await p.locator('[data-study="transfer"]').press('Enter');
  A.ok(await f(p,'demo-reference').isHidden());
  A.equal(await f(p,'result').getAttribute('data-status'),null);
  const held=await capture(p,transfer,'pass');
  const up={...transfer,notes:transfer.notes.map(([a,b,m])=>[a,b,m+12])};
  const badOct=await capture(p,up,'not-pass');
  await set(p,transfer);
  await pressCapture(p);await status(p,'capturing');
  await p.evaluate(()=>{__sing.leases.at(-1).getAudioTracks()[0].enabled=false;});
  await status(p,'stopped');
  A.equal(await f(p,'result').getAttribute('data-status'),null);
  A.ok(await p.evaluate(()=>__sing.leases.every(s=>s.getTracks().every(t=>t.readyState==='ended'))));
  // A permission-style delayed stream cannot start a new graph after Stop.
  await p.evaluate(()=>{__sing.hold=true;__sing.allow=null;});
  const sources=await p.evaluate(()=>__sing.sourceCount);
  await pressCapture(p);await status(p,'requesting');
  await p.waitForFunction(()=>typeof __sing.allow==='function');
  await f(p,'stop').press('Enter');await status(p,'stopped');
  await p.evaluate(()=>{__sing.hold=false;__sing.allow();});
  await p.waitForFunction(()=>__sing.leases.every(s=>s.getTracks().every(t=>t.readyState==='ended')));
  A.equal(await p.evaluate(()=>__sing.sourceCount),sources);
  A.equal(await f(p,'result').getAttribute('data-status'),null);
  A.ok(await f(p,'review-desk').isHidden());
  await p.evaluate(()=>__sing.permissionDenied=true);
  await pressCapture(p);await status(p,'denied');
  A.equal(await f(p,'result').getAttribute('data-status'),null);
  const q=await setup(true);
  A.ok(await f(q,'fallback').isVisible());A.ok(await f(q,'canvas').isHidden());
  A.ok(await f(q,'notation-commit').evaluate(e=>e.getBoundingClientRect().height>=44));
  A.equal(await q.evaluate(()=>__sing.requests),0);
  await capture(q,guide,'pass');await f(q,'review-open').press('Enter');
  A.ok(await f(q,'review-canvas').isHidden());A.ok(await f(q,'review-fallback').isVisible());
  A.ok(await f(q,'review-keys').isHidden());A.match(await f(q,'review-text').textContent(),/发声起点：约/);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),presentedReferenceOnly:true,actualWorkletSynthetic:true,deviceUsed:false,
   trustedProjection:true,notationIndependent:true,guide:good,badTiming,dcRest,held,badOct,delayedTrackReleased:true,postAttemptCompare:true,actualReviewCanvasTouch:true,inspectionNoAudio:true,inconclusiveNoBand:true,silent,
   deniedNoResult:true,disabledTrackNotCounted:true,forcedNoCanvas:true,rate:await p.evaluate(()=>__sing.sampleRate)}));
 }finally{
  await b?.close();if(server.listening)await new Promise(r=>{server.close(r);server.closeAllConnections?.();});
  if(child.exitCode===null){child.kill();await once(child,'exit');}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
