const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',src=path.resolve(__dirname,'../src');
const names=['string-harmonic-luthier-model.js','string-harmonic-luthier-audio.js'];
(async()=>{
 const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
 try{
  const reports=[];
  for(const id of ['guide','transfer']){
   const page=await browser.newPage();
   try{
    await page.route('http://harmonic-luthier.test/**',async r=>{
     const name=new URL(r.request().url()).pathname.slice(1);
     if(!name)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>String practice oscillator witness</title>'});
     if(names.includes(name))return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(src,name),'utf8')});
     return r.abort();
    });
    await page.goto('http://harmonic-luthier.test/');
    const out=await page.evaluate(async (id)=>{
     const {CASES,newDraft,put,auditionPlan,grade}=await import('/string-harmonic-luthier-model.js');
     const {renderHarmonicLuthier}=await import('/string-harmonic-luthier-audio.js');
     const rows=id==='guide'?[['III','2/3'],['III','1/4'],['I','1/2'],['III','1/2'],['II','1/2'],['III','3/4']]:
      [['III','2/3'],['III','1/2'],['I','1/2'],['IV','1/4'],['IV','1/3'],['II','1/2']];
     const c=CASES[id], valid=rows.reduce((d,[string,detent],i)=>put(c,d,{slot:'n'+(i+1),string,detent,method:'touch'}),newDraft(c));
     const [string,detent]=rows[0], stop=put(c,valid,{slot:'n1',string,detent,method:'stop'});
     const alias=id==='guide'?put(c,valid,{slot:'n2',string:'III',detent:'2/4',method:'touch'}):
      put(c,valid,{slot:'n4',string:'IV',detent:'2/4',method:'touch'});
     const a=auditionPlan(c,valid,{mode:'draft'}), b=auditionPlan(c,stop,{mode:'draft'}),
       backing=auditionPlan(c,alias,{mode:'draft',stem:'accompaniment'}), reference=auditionPlan(c,valid,{mode:'reference',stem:'accompaniment'});
     const lead=auditionPlan(c,valid,{mode:'draft',stem:'lead'}), sr=48000;
     const O=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
     if(!O)throw Error('Native offline audio unavailable');
     async function render(plan){
      const ctx=new O(1,Math.round(plan.seconds*sr)+384,sr);
      renderHarmonicLuthier(ctx,plan,128/sr);
      return (await ctx.startRendering()).getChannelData(0);
     }
     function residual(a,b){let v=0;for(let i=0;i<a.length;i++)v=Math.max(v,Math.abs(a[i]-b[i]));return v;}
     function peak(a,lo=0,hi=a.length){let v=0;for(let i=lo;i<hi;i++)v=Math.max(v,Math.abs(a[i]));return v;}
     function pitchPeak(a,f){
      let re=0,im=0;const first=128+Math.round(.22*sr),len=Math.round(.48*sr);
      for(let i=0;i<len;i++){
       const w=.5-.5*Math.cos(2*Math.PI*i/(len-1)),angle=2*Math.PI*i*f/sr;
       re+=a[first+i]*Math.cos(angle)*w;im+=a[first+i]*Math.sin(angle)*w;
      }
      return Math.hypot(re,im)/len;
     }
     const good=await render(a),same=await render(b),one=await render(lead),sup=await render(backing),supRef=await render(reference);
     const bl=grade(c,stop),ok=grade(c,valid),lost=grade(c,alias);
     const f=id==='guide'?880.9943037522228:587.9931539726239;
     const i0=128+Math.ceil(1.57*60/c.bpm*sr),i1=128+Math.floor(1.94*60/c.bpm*sr);
     const spectral=(p)=>p.events.map(({method,...n})=>n);
     return {id,length:good.length,exactPitchAndTiming:JSON.stringify(spectral(a))===JSON.stringify(spectral(b)),sameNativeWave:residual(good,same),unchangedBacking:residual(sup,supRef),
      gapPeak:peak(one,i0,i1),range:peak(good),pitchWitness:pitchPeak(one,f),octaveBelow:pitchPeak(one,f/2),
      valid:ok.pass,wrongMethodOnly:!bl.pass&&bl.issues.length===1&&bl.issues[0].code==='wrong-method',
      halfNotFourth:!lost.pass&&lost.issues.some(i=>i.code==='wrong-pitch')};
    },id);
    assert.equal(out.exactPitchAndTiming,true);
    // Independent native oscillator graphs can differ in floating-point summing order.
    assert.ok(out.sameNativeWave<=8e-8&&out.unchangedBacking<=8e-8,JSON.stringify(out));
    assert.equal(out.gapPeak,0);assert.ok(out.range>.018&&out.range<.15);
    assert.ok(out.pitchWitness>.004&&out.pitchWitness>out.octaveBelow*100);
    assert.ok(out.valid&&out.wrongMethodOnly&&out.halfNotFourth);
    reports.push(out);
   }finally{await page.close();}
  }
  console.log(JSON.stringify({engine,version:browser.version(),reports}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
