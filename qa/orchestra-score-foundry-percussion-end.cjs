'use strict';

const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const http=require('node:http'),crypto=require('node:crypto'),pw=require('playwright');
const source=path.resolve(process.env.PCM_SOURCE_ROOT||path.join(__dirname,'../src'));
const files=['large-form-rehearsal-model.js','orchestra-score-foundry-frames.js',
  'orchestra-score-foundry-model.js','orchestra-score-foundry-audio.js'];
const bodies=new Map(files.map(name=>['/'+name,fs.readFileSync(path.join(source,name))]));
const engine=process.env.QA_BROWSER||'chromium';
const server=http.createServer((req,res)=>{
  if(req.url==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><meta charset=utf-8><title>P18 offline end-order control</title>');
  if(!bodies.has(req.url))return res.writeHead(404).end();
  return res.writeHead(200,{'Content-Type':'text/javascript'}).end(bodies.get(req.url));
});

(async()=>{
  assert.ok(['chromium','webkit'].includes(engine));
  let browser;
  try{
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    const origin='http://127.0.0.1:'+server.address().port;
    browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--no-sandbox']}: {})});
    const page=await browser.newPage(),errors=[],external=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.route('**/*',r=>{
      if(new URL(r.request().url()).origin===origin)return r.continue();
      external.push(r.request().url());return r.abort();
    });
    await page.goto(origin);
    const record=await page.evaluate(async()=>{
      const M=await import('/orchestra-score-foundry-model.js');
      const {createOrchestraScoreTransport}=await import('/orchestra-score-foundry-audio.js');
      const sampleRate=48000, stopFrame=1686397, quantumFrame=1686400, initialFrame=1661569;
      const verify=(value,message)=>{if(!value)throw new Error(message);};
      const full=M.auditionPlan(M.emptyDraft());
      const e=full.events.find(event=>event.id==='cym-15');
      verify(e?.partId==='P18'&&e.kind==='unpitched'&&e.sourceStartTick===126
        &&e.sourceEndTick===128&&e.gain===.09&&e.pan===.31,'unexpected original P18 plan');
      const plan={durationMs:full.durationMs,events:[e]};
      const descriptor=Object.getOwnPropertyDescriptor(window,'AudioContext');
      async function render(deferCleanup){
        const offline=new OfflineAudioContext(2,quantumFrame+1024,sampleRate);
        let audioInstances=0,starts=[],stops=[],events=[],applicationOrder=[];
        let markTrustedEnded;
        const delivered=new Promise(resolve=>{markTrustedEnded=resolve;});
        const deferred=[];
        Object.defineProperty(window,'AudioContext',{configurable:true,value:class{
          constructor(){audioInstances++;}
          state='running';currentTime=0;sampleRate=offline.sampleRate;destination=offline.destination;
          addEventListener(){}
          createGain(){return offline.createGain();}
          createBuffer(...args){return offline.createBuffer(...args);}
          createBiquadFilter(){return offline.createBiquadFilter();}
          createStereoPanner(){return offline.createStereoPanner();}
          createBufferSource(){
            const node=offline.createBufferSource(),start=node.start.bind(node),stop=node.stop.bind(node);
            const on=node.addEventListener.bind(node);
            node.start=t=>{starts.push(t);return start(t);};
            node.stop=t=>{stops.push(t);return stop(t);};
            node.addEventListener=(type,listener,options)=>{
              if(type!=='ended')return on(type,listener,options);
              return on(type,event=>{
                if(!event.isTrusted)return;
                events.push({trusted:event.isTrusted,frame:Math.round(offline.currentTime*sampleRate)});
                const cleanup=()=>{applicationOrder.push(Math.round(offline.currentTime*sampleRate));listener.call(node,event);};
                if(deferCleanup)deferred.push(cleanup);else cleanup();
                markTrustedEnded();
              },options);
            };
            return node;
          }
        }});
        let run;
        try{run=await createOrchestraScoreTransport().start(plan);}
        finally{if(descriptor)Object.defineProperty(window,'AudioContext',descriptor);else delete window.AudioContext;}
        verify(run?.elapsedMs()===-120&&audioInstances===1&&starts.length===1&&stops.length===1,'different event graph');
        verify(Math.round(starts[0]*sampleRate)===initialFrame&&Math.round(stops[0]*sampleRate)===stopFrame,
          'absolute native note timing changed: '+JSON.stringify({starts,stops}));
        const hold=offline.suspend(quantumFrame/sampleRate);
        const promise=offline.startRendering();
        await hold;
        let timer;
        try{await Promise.race([delivered,new Promise((_,reject)=>{
          timer=setTimeout(()=>reject(new Error('trusted native ended did not arrive before resume')),2500);
        })]);}finally{clearTimeout(timer);}
        verify(events.length===1&&events[0].frame===quantumFrame,'wrong native ended witness: '+JSON.stringify(events));
        verify(applicationOrder.length===(deferCleanup?0:1),'test did not actually order cleanup before/after render');
        await offline.resume();
        const rendered=await promise;
        verify(rendered.numberOfChannels===2&&rendered.sampleRate===sampleRate,'wrong PCM format');
        for(const finalize of deferred)finalize();
        verify(applicationOrder.length===1&&(deferCleanup?applicationOrder[0]>quantumFrame:applicationOrder[0]===quantumFrame),
          'cleanup did not complete on the assigned side');
        return {pcm:[rendered.getChannelData(0),rendered.getChannelData(1)],events,applicationOrder};
      }
      const early=await render(false),late=await render(true),count=early.pcm[0].length;
      let maxDifference=0,postStopPeak=0,preStopPeak=0,comparisons=0;
      for(let c=0;c<2;c++)for(let i=0;i<count;i++){
        const a=early.pcm[c][i],b=late.pcm[c][i];
        verify(Number.isFinite(a)&&Number.isFinite(b),'nonfinite PCM');
        maxDifference=Math.max(maxDifference,Math.abs(a-b));comparisons++;
        if(i>=stopFrame)postStopPeak=Math.max(postStopPeak,Math.abs(a),Math.abs(b));
        if(i>=initialFrame+128&&i<stopFrame-128)preStopPeak=Math.max(preStopPeak,Math.abs(a));
      }
      const preStopHash=await Promise.all(early.pcm.map(async channel=>{
        const digest=await crypto.subtle.digest('SHA-256',channel.subarray(0,stopFrame));
        return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
      }));
      return {sampleRate,initialFrame,stopFrame,quantumFrame,comparedStereoSamples:comparisons,
        maxDifference,preStopPeak,postStopPeak,preStopHash,earlyEnded:early.events[0],lateEnded:late.events[0],
        earlyCleanup:early.applicationOrder[0],lateCleanup:late.applicationOrder[0]};
    });
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    // Preserve diagnostic data even when verifying an older implementation.
    console.log(JSON.stringify({engine,version:browser.version(),physical:false,
      resolved:Object.fromEntries([...bodies].map(([name,bytes])=>[name.slice(1),crypto.createHash('sha256').update(bytes).digest('hex')])),...record}));
    assert.ok(record.preStopPeak>.007,'cymbal must still make sound');
    assert.equal(record.maxDifference,0,'native PCM changed with callback ordering');
    assert.equal(record.postStopPeak,0,'nonzero PCM beyond the render-clock end');
  } finally{
    await browser?.close();await new Promise(resolve=>server.close(resolve));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
