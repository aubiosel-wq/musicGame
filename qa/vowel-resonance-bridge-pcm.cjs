const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',root=path.resolve(__dirname,'../src');
const names=['vowel-resonance-bridge-model.js','vowel-resonance-bridge-audio.js'];
const witnesses={
 guide:{length:110400,rests:[[0,7200],[45600,60000],[100800,110400]],band:[1490,1890],f0:[146.8323839587038,220],rise:[.1327,.1614]},
 transfer:{length:153600,rests:[[0,9600],[44160,57600],[91680,105600],[142560,153600]],band:[240,475],f0:[195.99771799087463,293.6647679174076,233.08188075904496],rise:[.7625,.8538,.3317]}
};
(async()=>{
 const b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{executablePath:process.env.BROWSER_EXECUTABLE||undefined});
 const rows=[];
 try{
  for(const [id,f] of Object.entries(witnesses)){
   const p=await b.newPage();
   try{
    await p.route('http://resonance-bridge.test/**',async r=>{
     const name=new URL(r.request().url()).pathname.slice(1);
     if(!name)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Resonance gate</title>'});
     if(names.includes(name))return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(root,name),'utf8')});
     return r.abort();
    });
    await p.goto('http://resonance-bridge.test/');
    const out=await p.evaluate(async ({id,f})=>{
     const {CASES,newDraft,put,grade,auditionPlan}=await import('/vowel-resonance-bridge-model.js');
     const {renderResonanceBridge}=await import('/vowel-resonance-bridge-audio.js');
     const c=CASES[id],sr=48000,O=window.OfflineAudioContext||window.webkitOfflineAudioContext;
     const a=auditionPlan(c,null,{mode:'anchor',level:'clear'}),r=auditionPlan(c,null,{mode:'reference',level:'clear'});
     const axis=id==='guide'?'f2':'f1', hz=id==='guide'?1680:390;
     let d=put(c,newDraft(c),{kind:'axis',axis});d=put(c,d,{kind:'band',band:axis,hz});
     const built=auditionPlan(c,d,{mode:'draft',level:'clear'});
     const w=put(c,newDraft(c),{kind:'axis',axis:axis==='f1'?'f2':'f1'});
     async function native(plan){
      const ctx=new O(1,f.length+240,sr),freq=[];
      const create=ctx.createOscillator.bind(ctx);
      ctx.createOscillator=function(){
       const s=create(),p=s.frequency,z=p.setValueAtTime.bind(p);
       p.setValueAtTime=(x,t)=>{freq.push([x,t]);return z(x,t);};return s;
      };
      renderResonanceBridge(ctx,plan,0);
      const b=await ctx.startRendering();
      return {samples:b.getChannelData(0),freq};
     }
     function summary(data,e,band){
      const first=Math.ceil((e.start+.09)*sr),len=Math.floor((e.end-e.start-.18)*sr),s=data.samples;
      let square=0,max=0,sum=0,weighted=0;
      for(let n=0;n<len;n++){square+=s[first+n]**2;max=Math.max(max,Math.abs(s[first+n]));}
      for(let k=1;k<e.amp.length;k++){
       let re=0,im=0;
       const inc=Math.PI*2*k*e.hz/sr;
       for(let n=0;n<len;n++){
        const v=s[first+n]*(.5-.5*Math.cos(2*Math.PI*n/(len-1)));
        re+=v*Math.cos(n*inc);im+=v*Math.sin(n*inc);
       }
       const power=re*re+im*im;sum+=power;
       if(band[0]<=k*e.hz&&k*e.hz<=band[1])weighted+=power;
      }
      return {rms:Math.sqrt(square/len),ratio:weighted/sum,max};
     }
     function zero(data){let peak=0;for(const [a,b] of f.rests)for(let i=a;i<b;i++)peak=Math.max(peak,Math.abs(data.samples[i]));return peak;}
     function residual(a,b){let peak=0;for(let i=0;i<a.samples.length;i++)peak=Math.max(peak,Math.abs(a.samples[i]-b.samples[i]));return peak;}
     const A=await native(a),R=await native(r),D=await native(built);
     const bands=r.events.map((e,i)=>{
      const x=summary(A,a.events[i],f.band),y=summary(R,e,f.band);
      return {anchorRms:x.rms,referenceRms:y.rms,delta:y.ratio-x.ratio,peak:Math.max(x.max,y.max)};
     });
     return {id,freq:R.freq,rawClocksEqual:JSON.stringify(A.freq)===JSON.stringify(R.freq)&&JSON.stringify(R.freq)===JSON.stringify(D.freq),
      rests:[zero(A),zero(R),zero(D)],nativeTargetResidual:residual(R,D),nativeColorChange:residual(A,R),bands,
      correct:grade(c,d).pass,wrongAxis:grade(c,w).pass};
    },{id,f});
    assert.ok(out.rawClocksEqual&&out.correct&&!out.wrongAxis);
    assert.equal(out.freq.length,f.f0.length);
    out.freq.forEach(([x],i)=>assert.ok(Math.abs(x-f.f0[i])<1e-9));
    assert.ok(out.rests.every(x=>x===0));
    assert.ok(out.nativeColorChange>.03&&out.nativeTargetResidual<=1e-7);
    out.bands.forEach((x,i)=>{
     assert.ok(x.peak<.29);
     assert.ok(Math.abs(x.anchorRms-.06)<.001&&Math.abs(x.referenceRms-.06)<.001);
     assert.ok(Math.abs(x.delta-f.rise[i])<.015,JSON.stringify(x));
    });
    rows.push(out);
   }finally{await p.close();}
  }
  console.log(JSON.stringify({engine,version:b.version(),rows}));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
