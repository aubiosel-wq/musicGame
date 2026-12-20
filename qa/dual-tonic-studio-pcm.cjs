'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),pw=require('playwright'),crypto=require('node:crypto');
const root=path.resolve(process.env.PCM_SOURCE_ROOT||path.join(__dirname,'..'));
const file=kind=>path.join(root,'src/dual-tonic-studio-'+kind+'.js');
const a=fs.readFileSync(file('audio')),m=fs.readFileSync(file('model'));
const digest=d=>crypto.createHash('sha256').update(d).digest('hex');
const browserName=process.env.PCM_BROWSER||process.env.QA_BROWSER||'chromium';
const s=http.createServer((q,r)=>{
 if(!['/','/model.js','/audio.js'].includes(q.url)){r.writeHead(404);r.end();return;}
 if(q.url==='/'){r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end('<!doctype html><title>Offline PCM oracle</title>');return;}
 r.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});r.end(q.url==='/model.js'?m:a);
});
const CASES={
 guide:{step:225,T:16,a:[[48,0,2],[52,2,2],[55,5,2],[47,9,2],[48,11,4]],b:[[62,1,2],[69,3,3],[66,6,2],[64,10,2],[62,13,3]],
  mask:[505,600,52,62],positive:[225,1300],shared:[5,4],pause:[1850,1950],badGap:[1200,1700],same:[72,67,64,71,72],oneSide:[3,1]},
 transfer:{step:275,T:12,a:[[69,0,2],[76,2,1],[73,4,2],[71,7,1],[69,9,3]],b:[[51,1,2],[55,3,2],[58,5,1],[50,6,2],[51,8,3]],
  mask:[610,735,76,51],positive:[275,810],shared:[4,3],soloB:[910,1020,55],badGap:[1430,1600],same:[57,52,61,59,57],oneSide:[5,1]},
};
(async()=>{
 let b;
 try{
  await new Promise(r=>s.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+s.address().port;
  const exe=process.env.BROWSER_EXECUTABLE||undefined;
  b=await pw[browserName].launch(browserName==='chromium'?{executablePath:exe,args:['--no-sandbox']}:{executablePath:exe});
  const page=await b.newPage(),err=[],requests=[];
  await page.route('**/*',x=>{if(x.request().url().startsWith(origin+'/'))return x.continue();requests.push(x.request().url());return x.abort();});
  page.on('pageerror',e=>err.push(e.message));
  await page.goto(origin);
  const report=await page.evaluate(async fixtures=>{
   const model=await import('/model.js'), {createDualTonicTransport}=await import('/audio.js');
   const rate=48000,to=ms=>Math.round((100+ms)*48),hz=m=>440*2**((m-69)/12);
   const assert=(v,label)=>{if(!v)throw Error(label);};
   const clone=x=>structuredClone(x);
   const author=(id,defs)=>{
    let x=model.emptyDraft(id);
    for(const k of ['a','b'])for(const [i,[midi,start,length]] of defs[k].entries())
     for(const [type,value] of Object.entries({midi,start,length}))x=model.update(id,x,{type,layer:k,index:i,value});
    return x;
   };
   function rms(p,[from,through],side=0){
    let pow=0,n=0;for(let f=to(from);f<to(through);f++,n++)pow+=p[side][f]**2;
    return Math.sqrt(pow/n);
   }
   function amplitude(p,[from,through],frequency,side=0){
    let cos=0,sin=0,sum=0;const off=to(from),end=to(through),size=end-off;
    for(let f=0;f<size;f++){const win=.5-.5*Math.cos(2*Math.PI*f/(size-1)),v=p[side][off+f]*win;
     cos+=v*Math.cos(2*Math.PI*frequency*f/rate);sin+=v*Math.sin(2*Math.PI*frequency*f/rate);sum+=win;
    }
    return 2*Math.hypot(cos,sin)/sum;
   }
   function expected(c,x,scope){
    const jobs=[];
    for(const k of ['a','b'])if(scope==='both'||scope===k)
     for(const [j,n] of x[k].entries())if(n.midi!==null&&n.start!==null&&n.length!==null)jobs.push([k,j,n]);
    jobs.sort((a,b)=>a[2].start-b[2].start||a[0].localeCompare(b[0])||a[1]-b[1]);
    return jobs.map(([k,i,n])=>[n.start*c.step,(n.start+n.length)*c.step,hz(n.midi),k==='a'?'triangle':'sine']);
   }
   async function render(id,c,x,scope){
    const plan=model.auditionPlan(id,x,scope),result=[],offline=new OfflineAudioContext(2,to(c.step*c.T+100),rate);
    const Native=window.AudioContext;
    window.AudioContext=class {
     state='running';currentTime=0;destination=offline.destination;addEventListener(){}
     createGain(){return offline.createGain();}
     createStereoPanner(){return offline.createStereoPanner();}
     createOscillator(){const o=offline.createOscillator(),start=o.start.bind(o),stop=o.stop.bind(o);let e;
      o.start=t=>{e={start:t*1000-100,hz:o.frequency.value,type:o.type};result.push(e);start(t);};
      o.stop=t=>{e.end=t*1000-100;stop(t);};return o;}
    };
    let run;
    try {run=await createDualTonicTransport().start(plan);}
    finally {window.AudioContext=Native;}
    const exp=expected(c,x,scope);
    assert(exp.length===result.length,id+' oscillator count');
    assert(!exp.length?run===null:run.elapsedMs()===-100,id+' transport owner/origin');
    for(const [i,[on,off,f,wave]] of exp.entries()){
     const e=result[i];
     assert(Math.abs(e.start-on)<1e-6&&Math.abs(e.end-off)<1e-6&&Math.abs(e.hz-f)<1e-4&&e.type===wave,
       id+' native graph mismatch: '+JSON.stringify([e,on,off,f,wave]));
    }
    const buffer=await offline.startRendering();
    assert(buffer.sampleRate===rate,id+' exact rate');
    const pcm=[buffer.getChannelData(0),buffer.getChannelData(1)];
    const quiet=[rms(pcm,[-80,-2]),rms(pcm,[c.step*c.T+3,c.step*c.T+86])];
    assert(quiet.every(x=>x===0),id+' before/after schedule');
    return {pcm,trace:result};
   }
   const result=[];
   for(const [id,c] of Object.entries(fixtures)){
    const right=author(id,c),grade=model.grade(id,right);
    assert(grade.passed&&grade.sharedTicks.join(',')===c.shared.join(','),id+' accepted signed clock');
    const same=clone(right);
    c.same.forEach((v,i)=>{same.b[i].midi=v;});
    const sameGrade=model.grade(id,same);
    assert(!sameGrade.distinct&&sameGrade.interaction&&sameGrade.layers.b.localMajor&&!sameGrade.passed,id+' same-centre foil');
    const sequential=clone(right);
    for(const k of ['a','b'])for(const [i,n] of sequential[k].entries()){n.start=i+(k==='a'?0:c.T/2);n.length=1;}
    const seqGrade=model.grade(id,sequential);
    assert(seqGrade.layers.a.tonality&&seqGrade.layers.b.tonality&&!seqGrade.interaction&&seqGrade.sharedTicks.join(',')==='0,0',id+' sequential foil');
    const blankEnd=clone(right);blankEnd.a[1].midi=null;
    const soloA=await render(id,c,right,'a'),soloB=await render(id,c,right,'b'),
     mix=await render(id,c,right,'both'),sameAudio=await render(id,c,same,'both'),
     seq=await render(id,c,sequential,'both'),blank=await render(id,c,blankEnd,'a'),
     empty=await render(id,c,model.emptyDraft(id),'both');
    const [from,to,am,bm]=c.mask,band=[from,to],fA=hz(am),fB=hz(bm);
    const strengths=[amplitude(soloA.pcm,band,fA),amplitude(soloB.pcm,band,fB,1),
      amplitude(mix.pcm,band,fA),amplitude(mix.pcm,band,fB,1)];
    const leaked=[amplitude(soloA.pcm,band,fB),amplitude(soloB.pcm,band,fA,1)];
    const pan=[rms(soloA.pcm,band)/rms(soloA.pcm,band,1),rms(soloB.pcm,band,1)/rms(soloB.pcm,band)];
    assert(strengths.every(x=>x>.016),id+' both signed tones actually present '+strengths);
    assert(leaked.every(x=>x<.001),id+' separate scopes passed unwanted frequency '+leaked);
    assert(pan.every(x=>x>1.50),id+' actual left/right stereo placement '+pan);
    let residual=0;
    for(let k=0;k<2;k++)for(let i=0;i<mix.pcm[k].length;i++)
     residual=Math.max(residual,Math.abs(mix.pcm[k][i]-soloA.pcm[k][i]-soloB.pcm[k][i]));
    assert(residual<1e-6,id+' native common-clock sum residual '+residual);
    const silence=rms(seq.pcm,c.badGap),blankGap=rms(blank.pcm,band),emptyTone=rms(empty.pcm,c.positive);
    assert(silence===0&&blankGap===0&&emptyTone===0,id+' no synthesized gaps or unknown slips '+[silence,blankGap,emptyTone]);
    const firstB=[c.step+30,c.step+145],asWritten=amplitude(sameAudio.pcm,firstB,hz(c.same[0]),1);
    const wronglyReplaced=amplitude(sameAudio.pcm,firstB,hz(c.b[0][0]),1);
    assert(asWritten>.025&&wronglyReplaced<.01,id+' same-key foil must actually sound as written '+[asWritten,wronglyReplaced]);
    const rest=c.pause?[rms(mix.pcm,c.pause),rms(mix.pcm,c.pause,1)]:
     [rms(soloA.pcm,c.soloB.slice(0,2)),amplitude(soloB.pcm,c.soloB.slice(0,2),hz(c.soloB[2]),1)];
    assert(id==='guide'?rest.every(x=>x===0):rest[0]===0&&rest[1]>.02,id+' exact true rest vs opposite span');
    result.push({id,windows:{band,firstB},sourceCounts:[soloA.trace.length,soloB.trace.length,mix.trace.length,blank.trace.length,empty.trace.length],
     strengths,leaked,pan,residual,silence,blankGap,asWritten,wronglyReplaced,rest});
   }
   return result;
  },CASES);
  A.deepEqual(err,[]);A.deepEqual(requests,[]);
  console.log(JSON.stringify({engine:browserName,version:b.version(),model:digest(m),audio:digest(a),results:report,physicalVerified:false}));
 }finally{
  try{await b?.close()}catch{}
  await new Promise(r=>s.close(r));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
