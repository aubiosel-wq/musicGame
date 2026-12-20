'use strict';
// Standalone independent offline renderer oracle. No hardware audio is needed.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),pw=require('playwright'),crypto=require('node:crypto');
const root=path.resolve(process.env.PCM_SOURCE_ROOT||path.join(__dirname,'..'));
const buf=kind=>fs.readFileSync(path.resolve(process.env['PCM_'+kind.toUpperCase()+ '_FILE']||path.join(root,'src/harmony-planing-studio-'+kind+'.js')));
const m=buf('model'),a=buf('audio');
const browserName=process.env.QA_BROWSER||process.env.PCM_BROWSER||'chromium';
const digest=data=>crypto.createHash('sha256').update(data).digest('hex');
const fixtures={
 guide:{step:220,T:16,starts:[0,3,8,11],gates:[2,3,2,4],pedal:43,soloPedal:[3330,3435],
  a:[[60,64,67],[62,66,69],[64,68,71],[65,69,72]],b:[[60,64,67],[62,65,69],[64,67,71],[65,69,72]],
  witness:{index:1,voice:'middle',delta:1},voice:'middle',indices:[1,1],band:[755,1105]},
 transfer:{step:265,T:12,starts:[0,2,6,9],gates:[2,3,2,3],pedal:39,soloPedal:[1380,1520],
  a:[[53,60,68],[52,59,67],[50,57,65],[48,55,63]],b:[[53,60,68],[51,58,67],[50,56,65],[48,55,63]],
  witness:{index:1,voice:'low',delta:1},voice:'low',indices:[1,0],band:[635,1120]}
};
const s=http.createServer((q,r)=>{
 if(!['/','/model.js','/audio.js'].includes(q.url)){r.writeHead(404);r.end();return;}
 r.writeHead(200,{'Content-Type':q.url==='/'?'text/html;charset=utf-8':'text/javascript;charset=utf-8'});
 r.end(q.url==='/'?'<!doctype html><title>Offline planing QA</title>':q.url==='/model.js'?m:a);
});
(async()=>{
 let b;
 try{
  await new Promise(r=>s.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+s.address().port;
  b=await pw[browserName].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...browserName==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage(),err=[],outside=[];
  await p.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
  p.on('pageerror',e=>err.push(e.message));
  await p.goto(origin);
  const report=await p.evaluate(async fixtures=>{
   const m=await import('/model.js'),{createHarmonyPlaningTransport}=await import('/audio.js');
   const rate=48000,to=t=>Math.round((t+100)*48);
   const hz=midi=>440*2**((midi-69)/12);
   const voices=['low','middle','top'],tone=['triangle','sine','triangle'];
   const must=(ok,message)=>{if(!ok)throw Error(message);};
   const level=(p,c,[lo,hi])=>{
    const a=to(lo),b=to(hi);let energy=0;for(let i=a;i<b;i++)energy+=p[c][i]**2;return Math.sqrt(energy/(b-a));
   };
   const amp=(p,c,[lo,hi],freq)=>{
    const a=to(lo),n=to(hi)-a;let re=0,im=0,w=0;
    for(let j=0;j<n;j++){const window=.5-.5*Math.cos(2*Math.PI*j/(n-1)),pn=p[c][a+j]*window;
     re+=pn*Math.cos(2*Math.PI*freq*j/rate);im+=pn*Math.sin(2*Math.PI*freq*j/rate);w+=window;}
    return Math.hypot(im,re)*2/w;
   };
   function expected(c,take,scope,alt){
    const rows=[];
    if(['all','pedal'].includes(scope))rows.push([0,c.T*c.step,hz(c.pedal),'sine']);
    if(scope!=='pedal')for(const [i,slot] of (alt??(take==='strict'?c.a:c.b)).entries())
     for(const [j,x] of slot.entries())if(x!==null&&(scope==='all'||scope===voices[j]))
      rows.push([c.starts[i]*c.step,(c.starts[i]+c.gates[i])*c.step,hz(x),tone[j]]);
    return rows;
   }
   function setup(id,d){
    let data=m.emptyDraft(id);
    for(let i=1;i<4;i++){
     data=m.update(id,data,{type:'top',index:i,value:d.a[i][2]});
     for(const [take,st] of [['strict',d.a],['scale',d.b]])for(const [j,voice] of voices.slice(0,2).entries())
      data=m.update(id,data,{type:'voice',take,voice,index:i,value:st[i][j]});
    }
    const {index,voice,delta}=d.witness;
    return m.update(id,data,{type:'witness',index,voice,value:delta});
   }
   async function render(id,c,d,take,scope,alt){
    const plan=m.auditionPlan(id,d,take,scope),trace=[],offline=new OfflineAudioContext(2,to(c.T*c.step+85),rate);
    const restore=Object.getOwnPropertyDescriptor(window,'AudioContext');
    Object.defineProperty(window,'AudioContext',{configurable:true,value:class {
     state='running';currentTime=0;destination=offline.destination;addEventListener(){}
     createGain(){return offline.createGain();}createStereoPanner(){return offline.createStereoPanner();}
     createOscillator(){const o=offline.createOscillator(),start=o.start.bind(o),stop=o.stop.bind(o);let here;
      o.start=t=>{here=[t*1000-100,null,o.frequency.value,o.type];trace.push(here);start(t);};
      o.stop=t=>{here[1]=t*1000-100;stop(t);};return o;}
    }});
    let run;
    try{run=await createHarmonyPlaningTransport().start(plan)}
    finally{if(restore)Object.defineProperty(window,'AudioContext',restore);else delete window.AudioContext;}
    const exp=expected(c,take,scope,alt);
    must((exp.length===0?!run:run?.elapsedMs()===-100),id+' transport origin');
    must(trace.length===exp.length,id+' actual native oscillator count '+[take,scope,trace.length,exp.length]);
    for(const [i,[on,off,f,type]] of exp.entries()){
     const e=trace[i];
     must(Math.abs(e[0]-on)<1e-6&&Math.abs(e[1]-off)<1e-6&&Math.abs(e[2]-f)<1e-4&&e[3]===type,
       id+' native time/tone mismatch '+[take,scope,i,...e,on,off,f,type].join(','));
    }
    const pcm=await offline.startRendering();must(pcm.sampleRate===rate,id+' exact rate');
    const out=[pcm.getChannelData(0),pcm.getChannelData(1)];
    must(level(out,0,[-100,-5])===0&&level(out,0,[c.T*c.step+3,c.T*c.step+80])===0,id+' no tail spill');
    return {p:out,trace};
   }
   const data=[];
   for(const [id,c] of Object.entries(fixtures)){
    const d=setup(id,c);
    must(m.grade(id,d).passed,id+' current draft should pass');
    const wrongSign=m.update(id,d,{type:'witness',index:c.witness.index,voice:c.witness.voice,value:-c.witness.delta});
    must(!m.grade(id,wrongSign).witness,id+' reversed numeric witness');
    must(JSON.stringify(m.auditionPlan(id,d,'strict','all'))===JSON.stringify(m.auditionPlan(id,wrongSign,'strict','all')),id+' writing evidence cannot change actual sound');
    const jobs={};
    for(const t of ['strict','scale'])for(const scope of ['all',...voices,'pedal'])
     jobs[t+':'+scope]=await render(id,c,d,t,scope);
    const pp=(x,y)=>jobs[x+':'+y].p;
    let fixedError=0,sumError=0,deltaResidual=0;
    for(let k=0;k<2;k++)for(let i=0;i<pp('strict','all')[k].length;i++){
     for(const scope of ['top','pedal'])fixedError=Math.max(fixedError,Math.abs(pp('strict',scope)[k][i]-pp('scale',scope)[k][i]));
     for(const t of ['strict','scale']){
      const actual=pp(t,'all')[k][i],signed=['low','middle','top','pedal'].reduce((v,n)=>v+pp(t,n)[k][i],0);
      sumError=Math.max(sumError,Math.abs(actual-signed));
     }
     const actual=pp('strict','all')[k][i]-pp('scale','all')[k][i],
      nonFixed=['low','middle'].reduce((v,n)=>v+pp('strict',n)[k][i]-pp('scale',n)[k][i],0);
     deltaResidual=Math.max(deltaResidual,Math.abs(actual-nonFixed));
    }
    must(fixedError<1e-8&&sumError<1e-6&&deltaResidual<1e-6,id+' scope/additive control '+[fixedError,sumError,deltaResidual]);
    const [slot,j]=c.indices,A=c.a[slot][j],B=c.b[slot][j],f=hz(A),g=hz(B),selected=c.voice,side=selected==='low'?0:1;
    const motion=[amp(pp('strict',selected),side,c.band,f),amp(pp('scale',selected),side,c.band,g)];
    const opposing=[amp(pp('strict',selected),side,c.band,g),amp(pp('scale',selected),side,c.band,f)];
    must(A-B===c.witness.delta&&motion.every(x=>x>.02)&&opposing.every(x=>x<.012),id+' actually changed signed pitch '+[A,B,...motion,...opposing]);
    const gap=[...voices.map(v=>level(pp('strict',v),0,c.soloPedal)),level(pp('strict','pedal'),0,c.soloPedal)];
    must(gap.slice(0,3).every(x=>x===0)&&gap[3]>.012,id+' true whole pedal not tied fake engraving');
    const blank=m.emptyDraft(id),bSparse=blank;
    const sparseAlt=[c.a[0],...Array.from({length:3},()=>[null,null,null])];
    const sparse=await render(id,c,bSparse,'strict','all',sparseAlt);
    must(sparse.trace.length===4,id+' preprinted actual notes and one pedal only; no fill');
    const foil=structuredClone(d);[foil.strict.low[0],foil.strict.middle[0]]=[foil.strict.middle[0],foil.strict.low[0]];
    const swapped=c.a.map(x=>[...x]);[swapped[1][0],swapped[1][1]]=[swapped[1][1],swapped[1][0]];
    must(!m.grade(id,foil).order,id+' swapped rank rejected with same pitch bag');
    const foilWitness=await render(id,c,foil,'strict','middle',swapped);
    const rankEnv=amp(foilWitness.p,1,c.band,hz(swapped[1][1])),
     rankGhost=amp(foilWitness.p,1,c.band,hz(c.a[1][1]));
    must(rankEnv>.02&&rankGhost<.012,id+' named rail obeys entered identity '+[rankEnv,rankGhost]);
    data.push({id,rate,signedWitnessMidi:[A,B],range:c.band,bandStrengthByTake:motion,otherPitchLeak:opposing,
      fixedTopAndPedalMaxDelta:fixedError,sumError,deltaResidual,pedalOnlyGap:gap,
      rawSources:{strict:jobs['strict:all'].trace.length,scale:jobs['scale:all'].trace.length,onlyScoreOpening:sparse.trace.length,
       top:jobs['strict:top'].trace.length,pedal:jobs['strict:pedal'].trace.length},rankFoil:[rankEnv,rankGhost]});
   }
   return data;
  },fixtures);
  A.deepEqual(err,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine:browserName,version:b.version(),model:digest(m),audio:digest(a),offlineNativeRate:48000,results:report,physicalVerified:false}));
 }finally{
  try{await b?.close()}catch{}
  await new Promise(r=>s.close(r));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
