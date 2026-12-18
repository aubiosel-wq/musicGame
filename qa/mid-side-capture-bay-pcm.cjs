'use strict';
// Original M/S point-source fixture plus actual two-channel PCM at 48 kHz in native offline browsers.
// Existing Playwright and local source/build: QA_TREE, QA_BROWSER=chromium|webkit, BROWSER_EXECUTABLE optional.
// QA_MODE=matrix|isolated|fresh-process. Default Chromium matrix, WebKit fresh process per full transport.
// No assets, recorded audio, input devices, legacy OS mixer/downmix, filesystem output, or hardware claims.
const PW=require('playwright'),fs=require('node:fs/promises'),path=require('node:path'),{createServer}=require('node:http');
const {once}=require('node:events'),{createHash}=require('node:crypto'),assert=require('node:assert/strict');
const engine=process.env.QA_BROWSER||'chromium',root=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
const src=path.basename(root)==='src'?root:path.join(root,'src');
const names=['mid-side-capture-bay-model.js','mid-side-capture-bay-audio.js'];
// Test-side extract of independently authored source and matrix worksheet SHA-256 883481a539929afdc5bd131e87fec89f5b6b56d15df3a0dd94fc1da54df4001e.
const design={"guide":{"anchor":[0,0],"frontYaw":0,"durationMillis":5000,"sources":{"C":{"distance":2.4,"relativeYaw":0},"L":{"distance":2,"relativeYaw":-55},"R":{"distance":2.8,"relativeYaw":35}},"events":{"C":[[180,940,0.32,[[500,1],[1000,0.34]]],[2980,3220,0.16,[[261.625565,1]]],[3240,3480,0.16,[[329.627557,1]]],[3540,4090,0.16,[[391.995436,1]]]],"L":[[1150,1720,0.25,[[330,1]]],[3060,3400,0.18,[[196,1]]],[3470,3870,0.15,[[220,1]]]],"R":[[1950,2520,0.24,[[440,1]]],[3150,3590,0.18,[[523.251131,1]]],[3670,4210,0.12,[[293.664768,1]]]]},"witness":{"centerMs":[320,800],"leftMs":[1280,1600],"rightMs":[2070,2400],"centerFundamental":500,"passHarmonic":1000,"badDelaySamples":48},"positive":{"A":{"mid":{"slot":"coincident","yaw":0,"pattern":"cardioid"},"side":{"slot":"coincident","yaw":-90,"pattern":"figure8"},"L":[1,1,0,0],"R":[1,-1,0,0],"widths":[0.32,0.72]},"B":{"mid":{"slot":"coincident","yaw":0,"pattern":"cardioid"},"side":{"slot":"coincident","yaw":90,"pattern":"figure8"},"L":[1,-1,0,0],"R":[1,1,0,0],"widths":[0.4,0.75]}},"foils":[{"id":"side-orientation-only-swaps-image","base":"A","side":{"yaw":90},"rawFoldEqualsReference":true,"expect":"left/right witnesses reversed"},{"id":"common-side-offset-is-not-a-mono-failure","base":"A","side":{"slot":"leftSleeve"},"rawFoldEqualsReference":true,"expect":"coincidence and Side central null fail, but symmetric matrix sums to unchanged M"},{"id":"common-side-delay-is-not-a-mono-failure","base":"A","L":[1,1,0,48],"R":[1,-1,0,48],"rawFoldEqualsReference":true,"expect":"brief branch timing fails despite invariant algebra"},{"id":"whole-right-invert","base":"A","R":[-1,1,0,0],"rawFoldEqualsReference":false,"expect":"F=kS, center fundamental and harmonic both absent; nonzero stereo raw power"},{"id":"delayed-mid-on-right-only","base":"A","R":[1,-1,48,0],"rawFoldEqualsReference":false,"expect":"F=(M+D48M)/2, 500 notch, 1000 intact; side still cancels"},{"id":"same-side-sign","base":"A","R":[1,1,0,0],"rawFoldEqualsReference":false,"expect":"identical L/R; F=M+kS"},{"id":"no-side","base":"A","widths":[0,0],"rawFoldEqualsReference":true,"expect":"clean mono with no width despite common RMS match"}]},"transfer":{"anchor":[1.25,-0.5],"frontYaw":30,"durationMillis":5500,"sources":{"C":{"distance":2.75,"relativeYaw":0},"L":{"distance":2.2,"relativeYaw":-42},"R":{"distance":2.4,"relativeYaw":63}},"events":{"C":[[220,1000,0.3,[[750,1],[1500,0.34]]],[3030,3260,0.18,[[349.228231,1]]],[3350,3710,0.16,[[440,1]]],[3740,4320,0.16,[[523.251131,1]]]],"R":[[1180,1710,0.23,[[390,1]]],[3100,3550,0.2,[[329.627557,1]]],[3740,4170,0.18,[[293.664768,1]]]],"L":[[1920,2430,0.24,[[285,1]]],[3200,3570,0.14,[[174.614116,1]]],[3690,4250,0.17,[[261.625565,1]]]]},"witness":{"centerMs":[360,840],"leftMs":[2040,2320],"rightMs":[1300,1580],"centerFundamental":750,"passHarmonic":1500,"badDelaySamples":32},"positive":{"A":{"mid":{"slot":"coincident","yaw":30,"pattern":"cardioid"},"side":{"slot":"coincident","yaw":-60,"pattern":"figure8"},"L":[1,1,0,0],"R":[1,-1,0,0],"widths":[0.32,0.72]},"B":{"mid":{"slot":"coincident","yaw":30,"pattern":"cardioid"},"side":{"slot":"coincident","yaw":120,"pattern":"figure8"},"L":[1,-1,0,0],"R":[1,1,0,0],"widths":[0.4,0.75]}},"foils":[{"id":"copied-world-angles","base":"A","mid":{"yaw":0},"side":{"yaw":-90},"rawFoldEqualsReference":false,"expect":"sums to own M, not healthy authored mid reference"},{"id":"fold-equality-not-enough-wrong-pattern","base":"A","side":{"pattern":"unsigned8"},"rawFoldEqualsReference":true,"expect":"wrong polarity on one lobe; right witness rendered left; model foil, not offered hardware"},{"id":"delayed-mid-on-right-only","base":"A","R":[1,-1,32,0],"rawFoldEqualsReference":false,"expect":"F=(M+D32M)/2, 750 notch, 1500 intact; side still cancels"},{"id":"different-delay-in-side-branches","base":"A","R":[1,-1,0,32],"rawFoldEqualsReference":false,"expect":"F=M+(k/2)(S-D32S); central witness remains, lateral leaks"},{"id":"same-width-despite-common-rms","base":"A","widths":[0.4,0.4],"rawFoldEqualsReference":true,"expect":"no width difference, common level adjustment cannot pass"},{"id":"whole-right-invert","base":"A","R":[-1,1,0,0],"rawFoldEqualsReference":false,"expect":"F=kS, both center tones lost although left/right energy remains"}]},"positions":{"coincident":[0,0],"leftSleeve":[0.36,-90],"rightSleeve":[0.36,90],"backSleeve":[0.32,180]}};
async function matrix(){
 assert(['chromium','webkit'].includes(engine),'Select QA_BROWSER=chromium or webkit.');
 const files=new Map(await Promise.all(names.map(async f=>[f,await fs.readFile(path.join(src,f))])));
 const s=createServer((q,r)=>{
  if(q.method!=='GET')return r.writeHead(405).end();
  if(q.url==='/')return r.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Local native M/S synthetic PCM verification</title>');
  const b=files.get(q.url.slice(1));if(!b)return r.writeHead(404).end();
  return r.writeHead(200,{'content-type':'text/javascript'}).end(b);
 });
 s.listen(0,'127.0.0.1');await once(s,'listening');const url='http://127.0.0.1:'+s.address().port;let browser;
 try{
  const executablePath=process.env.BROWSER_EXECUTABLE||undefined;
  browser=await PW[engine].launch(engine==='chromium'?{executablePath,args:['--disable-dev-shm-usage']}:{executablePath});
  const p=await browser.newPage(),offsite=[],requests=[];
  p.on('request',r=>requests.push(r.url()));
  await p.route(/^https?:\/\//,r=>{if(r.request().url().startsWith(url+'/'))return r.continue();offsite.push(r.request().url());return r.abort();});
  await p.goto(url+'/');
  const verdict=await p.evaluate(async d=>{
   const m=await import('/mid-side-capture-bay-model.js'),{renderMidSide}=await import('/mid-side-capture-bay-audio.js');
   const sr=48000,edgeFrames=960,pre=512,tail=544,eps=1.5e-7,frame=ms=>Math.round(ms*48);
   const ok=(x,l,v)=>{if(!x)throw Error(l+(v===undefined?'':': '+JSON.stringify(v)));};
   const eq=(a,b,l)=>ok(JSON.stringify(a)===JSON.stringify(b),l,[a,b]);
   const near=(a,b,t,l)=>ok(Math.abs(a-b)<=t,l,[a,b,t]);
   const rad=x=>Math.PI*x/180, heading=x=>[Math.sin(rad(x)),Math.cos(rad(x))];
   const scalar=(x,y)=>x[0]*y[0]+x[1]*y[1];
   const louder=(x,y)=>10*Math.log10(Math.max(1e-30,x)/Math.max(1e-30,y));
   const peak=(x,from=0,to=x.length)=>{let p=0;for(let i=from;i<to;i++)p=Math.max(p,Math.abs(x[i]));return p;};
   const pow=(x,from=0,to=x.length)=>{let p=0;for(let i=from;i<to;i++)p+=x[i]**2;return p/(to-from);};
   const diff=(a,b,from=0,to=a.length)=>{eq(a.length,b.length,'compared sources use one time base');let p=0;for(let i=from;i<to;i++)p=Math.max(p,Math.abs(a[i]-b[i]));return p;};
   const sl=(x,i)=>i>=0?x[i]:0;
   const fold=(left,right)=>Float32Array.from(left,(n,i)=>(n+right[i])*.5);
   const mult=(x,g)=>Float32Array.from(x,n=>n*g);
   function spectra(x,ms,frequencies){
    const [a,b]=ms.map(frame),n=b-a;
    return frequencies.map(f=>{
     let re=0,im=0;const omega=2*Math.PI*f/sr;
     for(let i=a;i<b;i++){const t=omega*(i-a);re+=x[i]*Math.cos(t);im+=x[i]*Math.sin(t);}
     return 2*Math.hypot(re,im)/n;
    });
   }
   const positive=(x,i=0)=>{for(let n=i;n<x.length;n++)if(Math.abs(x[n])>1e-13)return n;return null;};
   function authored(s){
    // Separate CPU oracle from product: build ideal virtual source/stereo recording directly from the signed fixture.
    // Time windows tied to exact samples; no use of product public measurements to infer the expected geometry.
    const N=frame(s.durationMillis), dry={};
    for(const [name,events] of Object.entries(s.events)){
     const data=new Float64Array(N);
     for(const [first,last,level,partials] of events){
      const start=frame(first),n=frame(last)-start;
      for(let j=0;j<n;j++){
       const smooth=.5-.5*Math.cos(Math.PI*Math.min(j,edgeFrames,n-j)/edgeFrames);
       let x=0;for(const [f,g] of partials)x+=g*Math.sin(2*Math.PI*f*j/sr);
       data[start+j]+=level*smooth*x;
      }
     }
     dry[name]=data;
    }
    function capture(mic){
     const [offset,angle]=d.positions[mic.slot], h=heading(s.frontYaw+angle), u=heading(mic.yaw), track=new Float64Array(N), geometry={};
     for(const [id,{distance,relativeYaw}] of Object.entries(s.sources)){
      const source=heading(s.frontYaw+relativeYaw),v=[source[0]*distance-h[0]*offset,source[1]*distance-h[1]*offset];
      const len=Math.hypot(v[0],v[1]),cos=scalar(v,u)/len, delay=Math.round(sr*len/343);
      const scale={omni:1,cardioid:(1+cos)/2,figure8:cos,unsigned8:Math.abs(cos)}[mic.pattern]/len;
      geometry[id]={delay,scale};
      for(let i=delay;i<N;i++)track[i]+=scale*dry[id][i-delay];
     }
     return {track,geometry};
    }
    const ref=capture({slot:'coincident',yaw:s.frontYaw,pattern:'cardioid'});
    function route(q,k){
     const M=capture(q.mid),S=capture(q.side),[lm,ls,lmd,lsd]=q.L,[rm,rs,rmd,rsd]=q.R;
     const L=Float32Array.from(M.track,(x,i)=>lm*sl(M.track,i-lmd)+k*ls*sl(S.track,i-lsd));
     const R=Float32Array.from(M.track,(x,i)=>rm*sl(M.track,i-rmd)+k*rs*sl(S.track,i-rsd));
     const p=(pow(L)+pow(R))/2,rawPeak=Math.max(peak(L),peak(R)),need=p>1e-12?Math.sqrt(pow(ref.track)/p):0;
     const g=p>1e-12?Math.min(need,2,.25/rawPeak):0;
     const left=mult(L,g),right=mult(R,g);
     return {M,S,L,R,F:fold(L,R),g,need,left,right,Fmon:fold(left,right),p};
    }
    return {N,ref,route};
   }
   function typedValid(id,blank){
    let x=m.emptyDraft(), res;
    for(const lane of ['mid','side']){res=m.setCapsule(id,x,lane,blank[lane]);ok(res.ok,'authored capsule options not writable through live model'),x=res.draft;}
    for(const lane of ['L','R']){
     const [mSign,sSign,mDelay,sDelay]=blank[lane];
     res=m.setBranch(id,x,lane,{mSign,sSign,mDelay,sDelay});ok(res.ok,'signed branch options not writable');x=res.draft;
    }
    for(const [i,take] of ['narrow','wide'].entries()){
     res=m.setWidth(id,x,take,blank.widths[i]);ok(res.ok,'signed width step not writable');x=res.draft;
    }
    eq(x,blank,'valid draft contains just requested original options');return x;
   }
   function patched(base,f){
    return {mid:{...base.mid,...f.mid},side:{...base.side,...f.side},L:f.L??base.L,R:f.R??base.R,widths:f.widths??base.widths};
   }
   async function native(plan,expected,checkProtection=false){
    eq([plan.sampleRate,plan.channels.length],[sr,2],'monitor output is explicit two-channel PCM even when routed as dual mono');
    const [L,R]=plan.channels,N=L.length;
    ok(L instanceof Float32Array&&R instanceof Float32Array&&L.length===R.length&&L!==R,'two independently owned safe monitor arrays');
    near(diff(L,expected[0]),0,eps,'guarded preview actually exposes expected left samples');near(diff(R,expected[1]),0,eps,'guarded preview actually exposes expected right samples');
    const ctx=new OfflineAudioContext(2,pre+N+tail,sr), nativeCreate=ctx.createBufferSource.bind(ctx);
    let actualStarts=0,actualConnections=0,hz=null,channels=null,duration=null,buffers=0;
    ctx.createBufferSource=()=>{
     const n=nativeCreate(),start=n.start.bind(n),connect=n.connect.bind(n);buffers++;
     n.start=function(t){actualStarts++;channels=n.buffer.numberOfChannels;hz=n.buffer.sampleRate;duration=n.buffer.length;near(t,pre/sr,1e-12,'native stream start aligned at integer frame');return start.apply(n,arguments);};
     n.connect=function(...a){actualConnections++;return connect(...a);};return n;
    };
    const out=renderMidSide(ctx,plan,pre/sr);
    const before=checkProtection?L.slice():L;
    if(checkProtection)L.fill(0); // actual native buffer must own its PCM, never retain a writable draft view.
    const x=await ctx.startRendering();out.release();
    if(checkProtection)L.set(before);
    eq([buffers,actualStarts,actualConnections,channels,hz,duration,x.sampleRate,x.numberOfChannels],[1,1,1,2,sr,N,sr,2],'one actual native source with no implicit nodes/mixer in application graph');
    near(out.seconds,N/sr,1e-10,'native transport duration');
    const l=x.getChannelData(0),r=x.getChannelData(1);
    eq([peak(l,0,pre),peak(r,0,pre),peak(l,pre+N),peak(r,pre+N)],[0,0,0,0],'native pre-roll/post-roll exactly zero');
    const cuts=[l.subarray(pre,pre+N),r.subarray(pre,pre+N)];
    const nativeErr=Math.max(diff(cuts[0],before),diff(cuts[1],R));
    near(nativeErr,0,eps,'actual native 48 kHz PCM preserves supplied authored sample values');
    ok(Math.max(peak(cuts[0]),peak(cuts[1]))<=.250001,'native monitor protected peak');
    return {cuts,nativeErr};
   }
   function resultParity(app, oracle, label){
    const compare={
     M:diff(app.raw.M,oracle.M.track),S:diff(app.raw.S,oracle.S.track),
     L:diff(app.raw.L,oracle.L),R:diff(app.raw.R,oracle.R),F:diff(app.raw.fold,oracle.F),
     monitorL:diff(app.monitor.L,oracle.left),monitorR:diff(app.monitor.R,oracle.right),monitorFold:diff(app.monitor.fold,oracle.Fmon),
    };
    for(const [k,v] of Object.entries(compare))near(v,0,eps,label+' independent absolute PCM '+k);
    near(app.monitor.gain,oracle.g,1e-7,label+' one linked common monitor gain');
    return Math.max(...Object.values(compare));
   }
   function monoExpected(x){const p=peak(x);return p<=.25?x:mult(x,.25/p);}
   const output=[];
   for(const id of ['guide','transfer']){
    const s=d[id],ref=authored(s),meta=m.publicMeta(id),[ca,cb]=s.witness.centerMs.map(frame),lw=s.witness.leftMs.map(frame),rw=s.witness.rightMs.map(frame);
    const frequencies=[s.witness.centerFundamental,s.witness.passHarmonic], center=s.witness.centerMs, baseFreq=spectra(ref.ref.track,center,frequencies);
    eq([meta.frames,meta.sampleRate,meta.frontYaw],[ref.N,sr,s.frontYaw],'exact signed authored room frames and rotation');
    const {mounts}=meta;eq(mounts.coincident.pos,s.anchor,'same precise physical-coordinate ideal mount for both virtual capsules');
    ok(baseFreq.every(x=>x>.025),'discriminating center two-tone witness',baseFreq);
    const valid=[], bad=[], actors={};
    for(const [name,start] of Object.entries(s.positive)){
     const q=typedValid(id,start),rank=m.grade(id,q);
     ok(rank.pass,'two signed equivalent orientations should independently pass',{id,name,issues:rank.issues});
     const variants=[];
     for(const [j,take] of ['narrow','wide'].entries()){
      const k=q.widths[j],actual=m.render(id,q,{take}),exp=ref.route(q,k),pcm=resultParity(actual,exp,id+'/'+name+'/'+take);
      const geometry=['C','L','R'].map(lane=>[lane,exp.M.geometry[lane].delay,exp.S.geometry[lane].delay]);
      eq(geometry.map(x=>x[1]),id==='guide'?[336,280,392]:[385,308,336],'independent absolute arrival samples from fixed virtual scene');
      for(const [lane,a,b] of geometry)eq(a,b,'coincident capsules share arrival even when pickup gain differs '+lane);
      eq(positive(actual.raw.M),frame(s.events.C[0][0])+exp.M.geometry.C.delay+1,'real first Mid sample has exact independently signed onset');
      near(peak(actual.raw.S,ca,cb),0,1e-13,'aligned signed transversal Side has actual deep central null, not a zero-track dummy');
      for(const [lane,window] of [['L',lw],['R',rw]])ok(peak(actual.raw.S,...window)>.03,'Side actually has signed lateral energy '+lane);
      near(diff(actual.raw.fold,actual.raw.M),0,eps,'raw unscaled (L+R)/2=M at matching geometry');
      ok(actual.monitor.matched&&!actual.monitor.limited&&!actual.monitor.silent,'healthy variants achieve honest matched level');
      const main=await native(m.previewPlan(actual,'stereo'),[exp.left,exp.right],name==='A'&&j===0);
      const fromAudible=fold(...main.cuts);
      const folded=await native(m.previewPlan(actual,'fold'),[exp.Fmon,exp.Fmon]);
      near(diff(fromAudible,mult(actual.raw.M,actual.monitor.gain)),0,eps,'explicit fold of actual normalized playback is gM, not raw M');
      near(diff(folded.cuts[0],fromAudible),0,eps,'explicit dual-mono monitored fold is samplewise identical to arithmetic from actually audible stereo');
      eq(diff(folded.cuts[0],folded.cuts[1]),0,'explicit dual-mono no operating-system mix');
      ok(diff(fromAudible,actual.raw.M)>.001,'actual normalization semantics are acoustically distinct numerically');
      const held=(pow(main.cuts[0])+pow(main.cuts[1]))/2, referencePower=pow(ref.ref.track), matchDb=louder(held,referencePower);
      near(matchDb,0,.05,'actual digital RMS matched to source; not perceived loudness');
      const leftDb=louder(pow(main.cuts[0],...lw),pow(main.cuts[1],...lw)),rightDb=louder(pow(main.cuts[1],...rw),pow(main.cuts[0],...rw));
      ok(leftDb>2.5&&rightDb>2.5,'signed stereo identifies both actual sides under either orientation',{id,name,take,leftDb,rightDb});
      if(j===1){
       const first=variants[0];ok(leftDb-first.leftDb>3&&rightDb-first.rightDb>3,'wider actual PCM improves both lateral separations despite matched total level');
       for(const [mode,x] of Object.entries({mid:actual.raw.M,side:actual.raw.S,left:exp.left,right:exp.right})){
        const expected=monoExpected(x), solo=await native(m.previewPlan(actual,mode),[expected,expected]);
        eq(diff(solo.cuts[0],solo.cuts[1]),0,'solo '+mode+' is an explicit true two-channel duplicate with no new gain');
       }
      }
      variants.push({take,k,geometry,matchDb,leftDb,rightDb,gain:actual.monitor.gain,peak:Math.max(peak(main.cuts[0]),peak(main.cuts[1])),
       nativeResidual:main.nativeErr,independentResidual:pcm,foldNativeResidual:folded.nativeErr,centerSidePeak:peak(actual.raw.S,ca,cb)});
      if(j===1)actors[name]={q,actual,play:main.cuts};
     }
     valid.push({name,variants});
    }
    const A=actors.A,B=actors.B;
    ok(diff(A.actual.raw.S,B.actual.raw.S)>.12,'opposite physical Side orientation actually changes signed raw Side waveform');
    near(diff(A.actual.raw.S,mult(B.actual.raw.S,-1)),0,eps,'the alternative rotated figure-eight is genuine sign inversion');
    const alt=m.setWidth(id,B.q,'wide',A.q.widths[1]);ok(alt.ok,'equivalent orientation can be matched at exactly the same width');
    const matched=m.render(id,alt.draft,{take:'wide'}), same=await native(m.previewPlan(matched,'stereo'),A.play);
    const equivalent=Math.max(diff(same.cuts[0],A.play[0]),diff(same.cuts[1],A.play[1]));
    near(equivalent,0,eps,'reversed Side mounting plus opposite branch signs recover identical native stereo at same width');

    for(const f of s.foils){
     const q=patched(s.positive[f.base],f),g=m.grade(id,q),actual=m.render(id,q,{take:'wide'}),e=ref.route(q,q.widths[1]);
     ok(!g.pass,'distinct signed diagnostic foil must not receive a passing grade',{id,foil:f.id,result:g});
     const numeric=resultParity(actual,e,id+'/'+f.id),rawReference=diff(actual.raw.fold,ref.ref.track),own=diff(actual.raw.fold,actual.raw.M);
     if(f.rawFoldEqualsReference){near(rawReference,0,eps,'shared Side polarity/delay/position algebra may preserve the raw mono fold');}
     else ok(rawReference>.015,'the raw mono fold really differs from independently authored Mid',{foil:f.id,rawReference});
     const nativeFold=await native(m.previewPlan(actual,'fold'),[e.Fmon,e.Fmon]), wave=nativeFold.cuts[0], c=spectra(wave,center,frequencies);
     const ratios=c.map((v,i)=>v/(baseFreq[i]*e.g));
     const detail={id:f.id,issues:g.issues.map(x=>x.code),independentResidual:numeric,own,rawReference,ratios,nativeError:nativeFold.nativeErr};
     switch(f.id){
      case 'side-orientation-only-swaps-image': {
       const x=await native(m.previewPlan(actual,'stereo'),[e.left,e.right]);
       near(diff(x.cuts[0],A.play[1]),0,eps,'identical Mid fold can coexist with actually exchanged speakers');
       near(diff(x.cuts[1],A.play[0]),0,eps,'actual right becomes left on single orientation reversal');
       break;
      }
      case 'common-side-offset-is-not-a-mono-failure':
       ok(peak(actual.raw.S,ca,cb)>.005,'offset Side actually captures central note, independently of mono algebra');
       ok(g.issues.some(x=>x.code==='coincidence'),'non-coincident virtual capsules cannot pass on fold alone');
       break;
      case 'common-side-delay-is-not-a-mono-failure': {
       const x=await native(m.previewPlan(actual,'stereo'),[e.left,e.right]);ok(diff(x.cuts[0],A.play[0])>.03,'aligned symmetric Side delay really changes stereo signal');
       near(own,0,eps,'shared Side delay must not be claimed as a mono failure');eq(g.issues.some(x=>x.code==='shared-side-delay'),true,'practical brief still requires aligned patch chord');
       break;
      }
      case 'whole-right-invert':
       ratios.forEach(x=>near(x,0,.001,'entire R inversion removes both original centered tones'));
       ok((pow(actual.raw.L)+pow(actual.raw.R))/2>1e-4,'whole-Side fold is not silent stereo');
       near(diff(actual.raw.fold,mult(actual.raw.S,q.widths[1])),0,eps,'joint R inversion makes physical signed Side (not Mid) the fold');
       break;
      case 'delayed-mid-on-right-only':
       eq(q.R[2],s.witness.badDelaySamples,'independent N-sample destructive alignment case');
       near(ratios[0],0,.001,'genuine named base-frequency native PCM notch');near(ratios[1],1,2e-6,'center octave is preserved when R Mid is delayed');
       break;
      case 'different-delay-in-side-branches':
       ratios.forEach(x=>near(x,1,2e-6,'asymmetric Side delay leaves center Mid frequency witness intact'));
       ok(own>.03,'actual full clip fold still breaks even though neither center tone was affected');
       break;
      case 'copied-world-angles':
       near(own,0,eps,'incorrect signed microphone yaw can still algebraically fold to its own captured Mid');
       ok(peak(actual.raw.M,ca,cb)>.05&&ratios[0]>.5&&ratios[0]<.99,'wrong yaw must be non-silent, physically different and not disguised as closed/missing capsule',detail);
       ok(g.issues.some(x=>x.section==='mid'),'wrong virtual pointing fails independently of own fold');
       break;
      case 'fold-equality-not-enough-wrong-pattern': {
       const x=await native(m.previewPlan(actual,'stereo'),[e.left,e.right]);
       ok(louder(pow(x.cuts[1],...rw),pow(x.cuts[0],...rw))<0,'unsigned diagnostic pattern sends actual right witness to left');
       eq(g.issues.some(x=>x.code==='signed-figure8'),true,'wrong polar response independently rejected');
       break;
      }
      case 'same-side-sign':
       eq(diff(actual.raw.L,actual.raw.R),0,'same-sign stereo sends identical L/R with lateral content mistakenly left in raw fold');
       break;
      case 'no-side':
       eq(diff(actual.raw.L,actual.raw.R),0,'zero Side makes actual mono through a falsely labeled wide setting');
       break;
      case 'same-width-despite-common-rms': {
       const q2=m.render(id,q,{take:'narrow'});
       eq(diff(q2.monitor.L,actual.monitor.L),0,'common gain cannot manufacture a wider unchanged native ratio');
       eq(diff(q2.monitor.R,actual.monitor.R),0,'identical width preserves level and speaker samples');
       break;
      }
     }
     bad.push(detail);
    }
    output.push({id,seconds:meta.seconds,center:s.witness.centerMs,frequencies,centerAbsoluteInputAmplitude:baseFreq,
     physicalRefRms:Math.sqrt(pow(ref.ref.track)),sameWidthOrientationNativeResidual:equivalent,valid,bad});
   }
   for(const wrong of [[new Float32Array([.251]),new Float32Array([0])],[new Float32Array([NaN]),new Float32Array([0])]]){
    const ctx=new OfflineAudioContext(2,128,sr);let error=null;
    try{renderMidSide(ctx,{sampleRate:sr,channels:wrong},0);}catch(e){error=e.name;}
    eq(error,'RangeError','adapter rejects genuinely unsafe guarded playback values, not silently scales user PCM');
   }
   return {sampleRate:sr,scope:'original ideal virtual point-source PCM, native samples; no microphone or OS downmix',output};
  },design);
  assert.deepEqual(offsite,[]);
  assert.deepEqual(requests.map(x=>x.slice(url.length)).sort(),['/',...names.map(x=>'/'+x)].sort(),'No requests besides signed local modules and test page.');
  console.log(JSON.stringify({engine,version:browser.version(),sha:Object.fromEntries([...files].map(([f,b])=>[f,createHash('sha256').update(b).digest('hex')])),requests:requests.length,offsite:0,...verdict},null,2));
 }finally{if(browser)await browser.close();s.close();}
}

// Retain every failed native sample check. No discard/retry. Repeated OfflineAudioContext in one busy Linux WebKit
// document can independently insert a render quantum even with bare AudioBufferSourceNode and no game adapter.
async function isolated(freshProcess){

 const bytes=new Map(await Promise.all(names.map(async x=>[x,await fs.readFile(path.join(src,x))])));
 const s=createServer((q,r)=>{const b=bytes.get(q.url.slice(1));return b?r.writeHead(200,{'content-type':'text/javascript'}).end(b):r.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Isolated signed native M/S check</title>');});
 s.listen(0,'127.0.0.1');await once(s,'listening');const host='http://127.0.0.1:'+s.address().port;
 let browser,version;const rows=[],bad=[];
 const executablePath=process.env.BROWSER_EXECUTABLE||undefined;
 const launch=()=>PW[engine].launch(engine==='chromium'?{executablePath,args:['--disable-dev-shm-usage']}:{executablePath});
 try{
  if(!freshProcess)browser=await launch();
  for(const id of ['guide','transfer']){
   const cfg=design[id], tests=[];
   for(const [k,x] of Object.entries(cfg.positive))for(const take of ['narrow','wide'])for(const mode of ['stereo','fold'])tests.push({name:k,take,mode,draft:x,good:true});
   for(const x of cfg.foils){
    const d=cfg.positive[x.base];tests.push({name:x.id,take:'wide',mode:'fold',rawReference:x.rawFoldEqualsReference,draft:{mid:{...d.mid,...x.mid},side:{...d.side,...x.side},L:x.L??d.L,R:x.R??d.R,widths:x.widths??d.widths},good:false});
   }
   for(const mode of ['mid','side','left','right'])tests.push({name:'A',take:'wide',mode,draft:cfg.positive.A,good:true});
   for(const test of tests){
    const active=freshProcess?await launch():browser;
    version??=active.version();
    const ctx=await active.newContext(), p=await ctx.newPage(), network=[];
    await p.route(/^https?:\/\//,r=>r.request().url().startsWith(host+'/')?r.continue():r.abort());p.on('request',r=>network.push(r.url()));
    try{
     await p.goto(host+'/');
     const val=await p.evaluate(async({id,test,witness})=>{
      const {render,previewPlan,grade}=await import('/mid-side-capture-bay-model.js'),{renderMidSide}=await import('/mid-side-capture-bay-audio.js');
      const sr=48000,pre=512,art=render(id,test.draft,{take:test.take}),plan=previewPlan(art,test.mode),N=art.frames;
      if(plan.channels.length!==2||plan.channels[0]===plan.channels[1])throw Error('not-owned stereo/two explicit mono copies');
      const ctx=new OfflineAudioContext(2,N+pre+544,sr),g=renderMidSide(ctx,plan,pre/sr);
      const b=await ctx.startRendering();g.release();
      const native=[b.getChannelData(0),b.getChannelData(1)], max=[0,0], first=[null,null], lanePeak=[0,0];
      let align=0;
      for(let c=0;c<2;c++)for(let i=0;i<N;i++){
       const x=native[c][pre+i],d=Math.abs(x-plan.channels[c][i]);max[c]=Math.max(max[c],d);lanePeak[c]=Math.max(lanePeak[c],Math.abs(x));
       if(d>1.5e-7&&first[c]===null)first[c]=i;
       if(c===1)align=Math.max(align,Math.abs(x-native[0][pre+i]));
      }
      if(b.sampleRate!==sr||b.numberOfChannels!==2)throw Error('not measured two 48k channels');
      if(max.some(x=>x>1.5e-7))throw Error(JSON.stringify({max,first,mode:test.mode,name:test.name}));
      function spectral(a,b,f){
       let x=0,y=0;const w=2*Math.PI*f/sr;
       for(let i=a;i<b;i++){const v=.5*(native[0][pre+i]+native[1][pre+i]);x+=v*Math.cos(w*(i-a));y+=v*Math.sin(w*(i-a));}
       return 2*Math.hypot(x,y)/(b-a);
      }
      const range=witness.centerMs.map(x=>x*48),freq=[witness.centerFundamental,witness.passHarmonic];
      const absolute=freq.map(f=>spectral(...range,f)),gain=art.monitor.gain;
      const analyticHealthy=id==='guide'?[.32/2.4,.32*.34/2.4]:[.30/2.75,.30*.34/2.75];
      const ratio=absolute.map((x,i)=>x/(gain*analyticHealthy[i]));
      if(test.good&&['stereo','fold'].includes(test.mode)&&ratio.some(x=>Math.abs(1-x)>2e-6))throw Error('healthy centered harmonic differs');
      if(test.name==='delayed-mid-on-right-only'&&(ratio[0]>.001||Math.abs(ratio[1]-1)>2e-6))throw Error('notch not rendered');
      if(test.name==='whole-right-invert'&&ratio.some(x=>x>.001))throw Error('center inversion not rendered');
      if(test.name==='different-delay-in-side-branches'&&ratio.some(x=>Math.abs(1-x)>2e-6))throw Error('centre changed under Side-only asymmetry');
      if(test.name==='copied-world-angles'&&ratio.some(x=>Math.abs(.9330127018922193-x)>2e-6))throw Error('wrong axis not actual changed mid');
      if(test.mode!=='stereo'&&align!==0)throw Error('explicit actual solo/fold lanes differ');
      const side=[witness.leftMs,witness.rightMs].map((w,i)=>{
       let main=0,other=0;
       for(let j=w[0]*48;j<w[1]*48;j++){main+=native[i][pre+j]**2;other+=native[1-i][pre+j]**2;}
       return 10*Math.log10(Math.max(1e-30,main)/Math.max(1e-30,other));
      });
      if(test.mode==='stereo'&&test.good&&side.some(x=>x<2.5))throw Error('actual signed stereo does not distinguish a lateral witness');
      if(test.mode==='stereo'&&test.good){
       let p=0,foldErr=0;
       for(let n=0;n<N;n++){
        const l=native[0][pre+n],r=native[1][pre+n];p+=(l*l+r*r)*.5;
        foldErr=Math.max(foldErr,Math.abs((l+r)*.5-art.raw.M[n]*gain));
       }
       if(Math.abs(10*Math.log10((p/N)/(art.meters.referenceRms**2)))>.05||foldErr>1.5e-7)throw Error('actual linked gain does not preserve gM or matched digital RMS');
      }
      if(test.rawReference===true&&art.meters.intendedFoldResidual>1.5e-7)throw Error('diagnostic physically preserved fold changed');
      if(test.rawReference===false&&art.meters.intendedFoldResidual<.015)throw Error('diagnostic physically changed fold was unexpectedly preserved');
      if(grade(id,test.draft).pass!==test.good)throw Error('independent notation/geometry grade mismatch');
      return {atlasRate:b.sampleRate,frames:N,max,actualPeak:Math.max(...lanePeak),ratios:ratio,side,selectedFoldResidual:art.meters.selectedFoldResidual,referenceFoldResidual:art.meters.intendedFoldResidual};
     },{id,test,witness:cfg.witness});
     assert(network.length===3&&network.every(x=>x.startsWith(host+'/')));
     rows.push({id,name:test.name,take:test.take,mode:test.mode,...val});
    }catch(e){bad.push({id,name:test.name,take:test.take,mode:test.mode,error:e.message});}finally{await ctx.close();if(freshProcess)await active.close();}
   }
   for(const name of ['A','B']){
    const a=rows.find(r=>r.id===id&&r.name===name&&r.mode==='stereo'&&r.take==='narrow'),b=rows.find(r=>r.id===id&&r.name===name&&r.mode==='stereo'&&r.take==='wide');
    if(a&&b&&b.side.some((d,i)=>d-a.side[i]<3))bad.push({id,name,error:'Actual wide PCM did not increase both separations by three dB.'});
   }
  }
  console.log(JSON.stringify({mode:freshProcess?'fresh-process, one complete native transport per browser process, no retries':'isolated, one complete native transport per fresh page, no retries',browser:engine,version,sha:Object.fromEntries([...bytes].map(([k,x])=>[k,createHash('sha256').update(x).digest('hex')])),rows,bad},null,2));
  if(bad.length)process.exitCode=1;
 }finally{if(browser)await browser.close();s.close();}

}
const mode=process.env.QA_MODE||(engine==='webkit'?'fresh-process':'matrix');
assert(['matrix','isolated','fresh-process'].includes(mode),'Set QA_MODE=matrix, isolated or fresh-process.');
(mode==='matrix'?matrix():isolated(mode==='fresh-process')).catch(e=>{console.error(e);process.exitCode=1;});
