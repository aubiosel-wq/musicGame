'use strict';
// Independent timing and PCM oracle for synthetic pulses, not a speech,
// voice, hearing, phonetics, device or real performance acceptance test.
const assert=require('node:assert/strict');
const {readFile,realpath}=require('node:fs/promises');
const {resolve}=require('node:path');
const {chromium,webkit}=require('playwright');
const engine=process.env.QA_BROWSER||'chromium',built=Boolean(process.env.QA_STATIC_DIR);
const origin='http://spanish-rhotic-oracle.test';
const paths=['/src/spanish-rhotic-model.js','/src/spanish-rhotic-audio.js'];
// Authored fixture, deliberately not calculated from any lesson helper.
const cases=[
  {id:'guide',length:1440,anchor:720,late:756,end:1260,vowels:['e','o'],melody:[60,62],
    beats:[[0,48],[360,55],[720,52],[1080,55]],
    single:[[674,686]],repeated:[[626,638],[650,662],[674,686]],
    held:[[650,686]],shifted:[[626,638],[656,668],[674,686]],'single-early':[[650,662]]},
  {id:'transfer',length:1680,anchor:840,late:880,end:1470,vowels:['a','o'],melody:[65,64],
    beats:[[0,53],[420,60],[840,57],[1260,60]],
    single:[[808,822]],repeated:[[752,766],[780,794],[808,822]],
    held:[[780,822]],shifted:[[752,766],[786,800],[808,822]],'single-early':[[780,794]]},
];

(async()=>{
  assert.ok(['chromium','webkit'].includes(engine));
  const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
  const browser=await ({chromium,webkit})[engine].launch({
    executablePath:process.env.BROWSER_EXECUTABLE||undefined,
    ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  try{
    const c=await browser.newContext({serviceWorkers:'block'}),errors=[];
    await c.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(request.method()!=='GET'||url.origin!==origin||url.search||!['/',...paths].includes(url.pathname)){
        errors.push(request.method()+' '+url.href);return route.abort();
      }
      if(url.pathname==='/')return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Rhotic timing witness</title>'});
      return route.fulfill({status:200,contentType:'text/javascript',body:await readFile(resolve(root,'.'+url.pathname))});
    });
    const page=await c.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    assert.equal((await page.goto(origin)).status(),200);
    const results=await page.evaluate(async({paths,cases})=>{
      const [model,audio]=await Promise.all(paths.map(p=>import(p)));
      const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
      const rate=48000,fpms=48,lead=631,tail=1103;
      const need=(ok,message)=>{if(!ok)throw Error(message);};
      const eq=(a,b,label)=>need(JSON.stringify(a)===JSON.stringify(b),label+': '+JSON.stringify(a)+' !== '+JSON.stringify(b));
      need(typeof Offline==='function','native OfflineAudioContext missing');
      const energy=(a,start,end)=>{let s=0;for(let i=start*fpms;i<end*fpms;i++)s+=a[i]*a[i];return s;};
      const difference=(a,b,start=0,end=a.length/fpms,threshold=.001)=>{
        let n=0;for(let i=start*fpms;i<end*fpms;i++)if(Math.abs(a[i]-b[i])>threshold)n++;return n;
      };
      const totals=[];
      for(const f of cases){
        const frames=f.length*fpms;
        let nativeRenders=0,bodySamples=0,guardSamples=0,innerClosureSamples=0,maxNativeDiff=0,maxMixDiff=0,maxOracleDiff=0;
        const heard={};
        const colors={e:[.68,.11,.18,.11,.04],a:[.66,.25,.37,.14,.06],o:[.87,.25,.07,.05,.03]};
        const basis=(midi,i)=>i*880*Math.PI*Math.pow(2,(midi-69)/12)/rate;
        // Rebuild both signals from the frozen fixture table, separately
        // attenuating adjacent samples around known contact windows.
        function expectedPiano(){
          const pulse=new Float64Array(frames);
          for(const [ms,pitch] of f.beats)
            for(let i=0;i<1344;i++){
              const w=basis(pitch,i);
              pulse[ms*fpms+i]=.155*Math.exp(-i/336)*Math.min(i/72,1,(1343-i)/240)*
                (.75*Math.sin(w)+.25*Math.sin(2*w));
            }
          return pulse;
        }
        function expectedCarrier(pattern,onset){
          const result=new Float64Array(frames);
          const taper=new Float64Array(frames);taper.fill(1);
          for(const [lo,hi] of f[pattern].map(x=>x.map(v=>v*fpms))){
            taper.fill(0,lo,hi);
            for(let edge=1;edge<96;edge++){
              taper[lo-edge]=Math.min(taper[lo-edge],edge/96);
              taper[hi+edge-1]=Math.min(taper[hi+edge-1],edge/96);
            }
          }
          const notes=[[0,onset,f.melody[0],f.vowels[0]],[onset,f.end,f.melody[1],f.vowels[1]]];
          for(const [at,end,pitch,vowel] of notes){
            const lo=at*fpms,n=(end-at)*fpms;
            for(let i=1;i<n-1;i++){
              if(taper[lo+i]===0)continue;
              const p=basis(pitch,i);
              const amplitude=colors[vowel].map((w,k)=>w*Math.sin(p*(k+1))).reduce((a,b)=>a+b,0);
              result[lo+i]=.22*amplitude*Math.min(i/96,(n-i-1)/96,taper[lo+i]);
            }
          }
          return result;
        }
        function checkOracle(got,want,label){
          for(let i=0;i<frames;i++){
            const delta=Math.abs(got[i]-want[i]);
            need(Number.isFinite(delta)&&delta<8e-8,f.id+'/'+label+' wrong native sample '+i+' delta '+delta);
            maxOracleDiff=Math.max(maxOracleDiff,delta);
          }
        }
        const oraclePiano=expectedPiano();
        async function native(plan,lane,gain=1){
          const ctx=new Offline(1,lead+frames+tail,rate);
          const node=ctx.createGain();node.connect(ctx.destination);
          const opts={when:lead/rate,destination:node,...(lane==='mix'?{}:{lane}),...(gain===1?{}:{gain})};
          const playback=audio.playSpanishRhotic(ctx,plan,opts),buffer=playback?.source?.buffer;
          need(typeof playback?.stop==='function'&&buffer,'expected an owned native AudioBufferSourceNode');
          eq([buffer.numberOfChannels,buffer.sampleRate,buffer.length],[1,rate,frames],f.id+' native buffer geometry');
          const pcm=audio.renderSpanishRhoticPCM(plan,{lane});
          need(pcm instanceof Float32Array&&pcm.length===frames,f.id+' analytic PCM geometry');
          const output=(await ctx.startRendering()).getChannelData(0);
          need(output.length===lead+frames+tail&&output.subarray(0,lead).every(v=>v===0)&&
            output.subarray(lead+frames).every(v=>v===0),f.id+' '+lane+' exact native outer silence');
          const body=output.subarray(lead,lead+frames),source=buffer.getChannelData(0);
          for(let i=0;i<frames;i++){
            const diff=Math.abs(body[i]-pcm[i]*gain);
            // Implementations can apply master gain to the native buffer or at
            // the destination, so distinguish source shape from audible PCM.
            if(gain===1)need(source[i]===pcm[i],f.id+' '+lane+' source changed sample '+i);
            need(Number.isFinite(diff)&&diff<8e-8,f.id+' '+lane+' real output sample '+i+' delta '+diff);
            maxNativeDiff=Math.max(maxNativeDiff,diff);
          }
          nativeRenders++;bodySamples+=frames;guardSamples+=lead+tail;
          return body;
        }
        const blank=model.emptyDraft(f.id);
        const draft=(pattern,onset)=>{
          let d=blank;
          for(const [field,value] of [['category','trill'],['pattern',pattern],['onsetMs',onset]])
            d=model.update(f.id,d,{take:'trill',field,value});
          return d;
        };
        const specs=[
          ['tap','tap','single',f.anchor],['trill','trill','repeated',f.anchor],
          ['draft-repeat','draft-trill','repeated',f.anchor],
          ['prolonged','draft-trill','held',f.anchor],
          ['shifted','draft-trill','shifted',f.anchor],
          ['misplaced-single','draft-trill','single-early',f.anchor],
          ['late','draft-trill','repeated',f.late],
        ];
        const pianoPlan=model.auditionPlan(f.id,'accompaniment',blank);
        eq(pianoPlan.beats.map(n=>[n.atMs,n.midi]),f.beats,f.id+' fixed metronomic accompaniment');
        const piano=await native(pianoPlan,'piano');
        checkOracle(piano,oraclePiano,'fixed piano');
        const pianoMix=await native(pianoPlan,'mix');
        need(difference(piano,pianoMix,0,f.length,0)===0,f.id+' accompaniment emitted an undeclared carrier');
        need(energy(piano,f.anchor+3,f.anchor+15)>.001,f.id+' fixed anchor lacks an accompaniment event');
        for(const [label,mode,pattern,onset] of specs){
          const plan=model.auditionPlan(f.id,mode,draft(pattern,onset));
          eq([plan.durationMs,plan.onsetMs],[f.length,onset],f.id+'/'+label+' duration/vowel onset');
          eq(plan.closures.map(x=>[x.atMs,x.endMs]),f[pattern],f.id+'/'+label+' contact intervals');
          eq(plan.beats.map(x=>[x.atMs,x.midi]),f.beats,f.id+'/'+label+' accompaniment moved');
          eq(plan.notes.map(x=>[x.vowel,x.midi,x.atMs,x.endMs]),
            [[f.vowels[0],f.melody[0],0,onset],[f.vowels[1],f.melody[1],onset,f.end]],f.id+'/'+label+' note landmarks');
          const p=audio.renderSpanishRhoticPCM(plan,{lane:'piano'});
          need(difference(p,piano,0,f.length,0)===0,f.id+'/'+label+' accompaniment samples changed');
          const carrier=await native(plan,'carrier');
          const mix=await native(plan,'mix');
          const oracleCarrier=expectedCarrier(pattern,onset);
          checkOracle(carrier,oracleCarrier,label+' carrier');
          checkOracle(mix,oracleCarrier.map((x,i)=>x+oraclePiano[i]),label+' mix');
          for(let i=0;i<frames;i++){
            const delta=Math.abs(mix[i]-(carrier[i]+piano[i]));
            need(Number.isFinite(delta)&&delta<1e-7,f.id+'/'+label+' mix lanes do not reconcile at '+i);
            maxMixDiff=Math.max(maxMixDiff,delta);
          }
          for(const [a,b] of f[pattern]){
            need(carrier.subarray(a*fpms,b*fpms).every(v=>v===0),f.id+'/'+label+' nonzero closed carrier');
            innerClosureSamples+=(b-a)*fpms;
          }
          // Dips separated by open intervals rather than equal summed closure
          // duration. Probe safely inward from each fade, not at an edge.
          for(let j=1;j<f[pattern].length;j++){
            const a=f[pattern][j-1][1],b=f[pattern][j][0];
            need(energy(carrier,a+2,b-2)>1e-5,f.id+'/'+label+' missing reopened carrier');
          }
          need(energy(carrier,100,150)>.001&&energy(carrier,onset+18,onset+50)>.001,
            f.id+'/'+label+' quiet or missing vowel carrier');
          need(carrier.subarray(f.end*fpms).every(x=>x===0),f.id+'/'+label+' carrier leaks after scored endpoint');
          heard[label]=carrier;
          if(label==='shifted')await native(plan,'mix',.375);
        }
        const closed=x=>x.reduce((n,[a,b])=>n+b-a,0);
        eq(closed(f.repeated),closed(f.held),f.id+' foil must have same summed closure');
        eq([f.single.length,f.repeated.length,f.held.length],[1,3,1],f.id+' contrast');
        eq(difference(heard.trill,heard['draft-repeat'],0,f.length,0),0,f.id+' valid draft differs from reference');
        eq(difference(heard.tap,heard.trill,0,f.repeated[0][0]-5,0),0,f.id+' ordinary pre-contact carrier changed');
        for(const label of ['tap','prolonged','shifted','misplaced-single']){
          need(difference(heard.trill,heard[label],f.repeated[0][0]-5,f.anchor)>100,f.id+'/'+label+' audible contrast disappeared');
          eq(difference(heard.trill,heard[label],f.anchor+18,f.end,0),0,f.id+'/'+label+' unchanged post-anchor vowel differs');
        }
        need(difference(heard.trill,heard.late,f.anchor+12,f.late-2)>150,f.id+' late vowel foil has no native witness');
        totals.push({case:f.id,plans:specs.length+1,nativeRenders,bodySamples,guardSamples,innerClosureSamples,
          equalClosedMs:closed(f.repeated),anchorMs:f.anchor,lateMs:f.late,invariantPianoSamples:frames,
          maxNativeDiff,maxMixDiff,maxOracleDiff});
      }
      return totals;
    },{paths,cases});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built,sampleRate:48000,results}));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
