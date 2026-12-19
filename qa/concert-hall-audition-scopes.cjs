'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),http=require('node:http'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(process.env.QA_APP_ROOT||resolve(__dirname,'..')),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6840),host='http://127.0.0.1:'+port,origin='http://127.0.0.1:'+(port+1),tapPath='/__qa_hall_audition_capture.js';
const observer='class Trace extends AudioWorkletProcessor {constructor(){super();this.n=0;this.left=new Float32Array(2048);this.right=new Float32Array(2048);} process(inputs){const a=inputs[0];if(!a?.[0])return true;if(!this.n)this.from=currentFrame;const l=a[0],r=a[1]??l;this.left.set(l,this.n);this.right.set(r,this.n);this.n+=l.length;if(this.n===2048){this.port.postMessage({from:this.from,left:this.left.slice(),right:this.right.slice()});this.n=0;}return true;}} registerProcessor("hall-trace",Trace);';
const expected=[];for(let c=0;c<6;c++){for(const i of [0,2,4])for(const hz of [155,433])expected.push([(c*6+i)*310000,hz]);for(const i of [0,3])for(const hz of [495,801])expected.push([(c*6+i)*310000,hz]);}
const pwr=(v,f,r)=>{let x=0,y=0;for(let j=0;j<v.length;j++){const w=.5-.5*Math.cos(2*Math.PI*j/(v.length-1)),phase=2*Math.PI*f*j/r;x+=v[j]*w*Math.cos(phase);y+=v[j]*w*Math.sin(phase);}return Math.hypot(x,y)/v.length;};const rms=x=>Math.sqrt(x.reduce((s,v)=>s+v*v,0)/x.length);
(async()=>{
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port+1)},stdio:'ignore'});
 const proxy=http.createServer((req,res)=>{if(new URL(req.url,host).pathname===tapPath){res.writeHead(200,{'Content-Type':'text/javascript'}).end(observer);return;}const x=http.request(origin+req.url,{method:req.method,headers:req.headers},u=>{res.writeHead(u.statusCode,u.headers);u.pipe(res);});x.on('error',()=>res.writeHead(502).end());req.pipe(x);});let browser;
 try{await new Promise((ok,fail)=>{proxy.once('error',fail);proxy.listen(port,'127.0.0.1',ok);});
 for(let i=0;i<140;i++){if(await fetch(origin+'/').then(r=>r.ok).catch(()=>false))break;if(i===139)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
 browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']} : {});
 const page=await browser.newPage({viewport:{width:390,height:650},hasTouch:true,reducedMotion:'reduce'}),errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>{if(r.request().url().startsWith(host+'/'))return r.continue();external.push(r.request().url());return r.abort();});
 await page.addInitScript(tapPath=>{
 const q=window.__scopeProof={contexts:0,starts:[],automation:[],blocks:[],ready:false,observerError:null,touches:[],stemRefs:[]},AC=window.AudioContext??window.webkitAudioContext,os=OscillatorNode.prototype.start,connect=AudioNode.prototype.connect,stems=new WeakMap();let master=null;
 class CaptureContext extends AC{constructor(...a){super(...a);q.contexts++;q.ctx=this;}}if(window.AudioContext)window.AudioContext=CaptureContext;else window.webkitAudioContext=CaptureContext;
 OscillatorNode.prototype.start=function(at=0,...a){const r=os.call(this,at,...a);q.starts.push({at,hz:this.frequency.value});return r;};
 AudioNode.prototype.connect=function(dst,...a){const answer=connect.call(this,dst,...a);
 if(this instanceof GainNode&&typeof StereoPannerNode==='function'&&dst instanceof StereoPannerNode){
  const pan=dst.pan.value, side=pan<-.1?'a':pan>.1?'b':null;
  if(side){const param=this.gain;q.stemRefs.push(param);stems.set(param,side);}
 }
 if(this instanceof GainNode&&dst===q.ctx?.destination&&!master){master=this;const c=q.ctx;if(!c.audioWorklet||typeof AudioWorkletNode!=='function'){q.observerError='native AudioWorklet unavailable';return answer;}
 c.audioWorklet.addModule(tapPath).then(()=>{const n=new AudioWorkletNode(c,'hall-trace',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit'});n.port.onmessage=e=>{q.blocks.push(e.data);};connect.call(master,n);connect.call(n,c.destination);q.ready=true;}).catch(e=>{q.observerError=e.message;});}
 return answer;};
 for(const k of ['cancelScheduledValues','setValueAtTime','linearRampToValueAtTime']){const fn=AudioParam.prototype[k];AudioParam.prototype[k]=function(...a){const r=fn.apply(this,a),v=stems.get(this);if(v)q.automation.push({v,k,args:a});return r;};}
 document.addEventListener('pointerup',e=>{const l=e.target.closest?.('[data-audition-seat]');if(e.isTrusted&&l)q.touches.push([l.dataset.auditionSeat,e.pointerType]);},true);
 },tapPath);
 await page.goto(host+'/concert-hall.html');const scope=page.locator('#hall-audition-scope'),play=page.locator('#hall-listen'),radio=k=>page.locator('#hall-voice-'+k),seat=k=>page.locator('[data-audition-seat="'+k+'"]');
 await play.waitFor();A.equal(await scope.evaluate(e=>e.disabled),true);A.equal(await radio('mix').isChecked(),true);A.equal(await page.evaluate(()=>__scopeProof.contexts),0);await play.tap();
 await page.waitForFunction(()=>{const q=__scopeProof;return q.observerError||(q.ready&&q.starts.length===60);},null,{timeout:6500});
 const intro=await page.evaluate(()=>{const q=__scopeProof;return{err:q.observerError,st:q.starts,rate:q.ctx.sampleRate,contexts:q.contexts};});A.equal(intro.err,null);A.equal(intro.contexts,1);A.equal(await scope.getAttribute('data-active'),'true');A.deepEqual(intro.st.map((x,_,a)=>[Math.round((x.at-a[0].at)*1e6),x.hz]),expected);
 const t0=intro.st[0].at,rate=intro.rate,waitAt=at=>page.waitForFunction(at=>__scopeProof.ctx.currentTime>=at,at);
 async function state(k,want=60){A.equal(await scope.getAttribute('data-scope'),k);A.equal(await radio(k).isChecked(),true);for(const j of ['mix','a','b'].filter(x=>x!==k))A.equal(await radio(j).isChecked(),false);A.deepEqual(await page.evaluate(()=>[__scopeProof.contexts,__scopeProof.starts.length,__scopeProof.ctx.state]),[1,want,'running']);}
 await state('mix');await page.evaluate(()=>{__scopeProof.automation=[];});await seat('a').scrollIntoViewIfNeeded();
 const hit=await seat('a').evaluate(l=>{const r=l.getBoundingClientRect(),x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;return{x,y,w:r.width,h:r.height,same:document.elementFromPoint(x,y)?.closest('label')===l};});A.ok(hit.same&&hit.w>=44&&hit.h>=44,JSON.stringify(hit));
 await waitAt(t0+2.14);await page.touchscreen.tap(hit.x,hit.y);await state('a');await waitAt(t0+4.03);await seat('b').tap();await state('b');await waitAt(t0+5.90);await radio('b').press('ArrowLeft');await state('mix');await waitAt(t0+7.61);
 await page.waitForFunction(({t0,rate})=>{const q=__scopeProof.blocks.at(-1);return q&&q.from+q.left.length>=Math.round((t0+4*1.86+.126)*rate);},{t0,rate});
 const automation=await page.evaluate(()=>__scopeProof.automation),lamps=['a','b'],to=[[1,0],[0,1],[1,1]],states=[[1,1],[1,0],[0,1]];A.equal(automation.length,18,JSON.stringify(automation));
 for(let i=0;i<3;i++){const q=automation.slice(i*6,i*6+6),at=q[0].args[0];for(let j=0;j<2;j++){
 A.deepEqual(q.slice(j*3,j*3+3).map(x=>x.v),Array(3).fill(lamps[j]));A.deepEqual(q.slice(j*3,j*3+3).map(x=>x.k),['cancelScheduledValues','setValueAtTime','linearRampToValueAtTime']);
 A.deepEqual(q[j*3].args,[at]);A.deepEqual(q[j*3+1].args,[states[i][j],at]);A.equal(q[j*3+2].args[0],to[i][j]);A.ok(Math.abs(q[j*3+2].args[1]-at-.045)<1e-10);}
 A.ok(at+.045<t0+1.86*(i+2),'did not allow enough settling before the signed frame');}
 const pcm=await page.evaluate(({t0,rate})=>{const a=__scopeProof.blocks,windows=[];for(const i of [1,2,3,4]){
 const lo=Math.round((t0+i*1.86+.018)*rate),hi=Math.round((t0+i*1.86+.126)*rate),x=[[],[]];let pos=lo;
 for(const q of a){const l=Math.max(lo,q.from),h=Math.min(hi,q.from+q.left.length);if(l>=h)continue;if(pos!==l)throw Error('native PCM frame gap '+pos+' -> '+l);for(let j=l;j<h;j++){x[0].push(q.left[j-q.from]);x[1].push(q.right[j-q.from]);}pos=h;}
 if(pos!==hi)throw Error('incomplete native PCM window '+i+' '+pos+'/'+hi);windows.push({i,lo,hi,signal:x});}return windows;},{t0,rate});
 let residual=0,repeat=0,ref=0;const [mix,a,b,again]=pcm.map(o=>o.signal);for(let j=0;j<2;j++)for(let k=0;k<mix[j].length;k++){residual+=(a[j][k]+b[j][k]-mix[j][k])**2;repeat+=(again[j][k]-mix[j][k])**2;ref+=mix[j][k]**2;}
 const cancel=Math.sqrt(residual/ref),repeatDelta=Math.sqrt(repeat/ref),prA=[pwr(a[0],155,rate),pwr(a[0],495,rate)],prB=[pwr(b[1],155,rate),pwr(b[1],495,rate)];
 A.ok(prA[0]>20*prA[1]&&prB[1]>20*prB[0],JSON.stringify({prA,prB}));A.ok(rms(a[0])>1.4*rms(a[1])&&rms(b[1])>1.4*rms(b[0]),'spatial relation');A.ok(cancel<.002&&repeatDelta<.002,JSON.stringify({cancel,repeatDelta}));
 const trusted=await page.evaluate(()=>__scopeProof.touches);A.ok(trusted.some(q=>q[0]==='a'&&q[1]==='touch'));
 await play.tap();A.equal(await scope.evaluate(e=>e.disabled),true);A.equal(await radio('mix').isChecked(),true);await play.tap();await page.waitForFunction(()=>__scopeProof.starts.length===120);await state('mix',120);
 await page.locator('[data-mode=poly-guided]').click();A.equal(await scope.isVisible(),false);A.equal(await scope.evaluate(e=>e.disabled),true);A.deepEqual(errors,[]);A.deepEqual(external,[]);
 console.log(JSON.stringify({engine,version:browser.version(),rate,originalStarts:60,scopeGainPairs:3,nativePcmWindows:pcm.map(({i,lo,hi})=>({i,lo,hi})),cancel,repeatDelta,prA,prB,stageTouch:trusted,physicalAcceptance:false}));
 }finally{if(browser)await browser.close();await new Promise(r=>{proxy.close(r);proxy.closeAllConnections?.();});if(child.exitCode===null){child.kill();await once(child,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
