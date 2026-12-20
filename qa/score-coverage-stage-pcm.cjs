'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49292),base='http://127.0.0.1:'+port;
const signs={
 guide:{tick:150,duration:1960,absent:'a',alternate:'c',melody:[[0,2,62],[2,4,64],[4,6,67],[6,8,65],[8,10,64],[10,12,62]],
  bass:[[0,4,50],[4,8,48],[8,12,50]],moves:{a:[],b:[3,4],c:[3,5]},probes:[
   [3,67,740,900],[4,65,1030,1180],[5,64,1355,1510],
  ]},
 transfer:{tick:190,duration:1870,absent:'c',alternate:'a',melody:[[0,1,65],[1,3,69],[3,5,67],[5,6,66],[6,7,64],[7,9,62]],
  bass:[[0,3,53],[3,6,50],[6,9,48]],moves:{a:[5,6],b:[4,6],c:[]},probes:[
   [4,66,1070,1160],[5,64,1260,1355],[6,62,1480,1730],
  ]},
};
const F=local=>4800+48*local,hz=m=>440*2**((m-69)/12);
const about=(x,y,t,where)=>a.ok(Math.abs(x-y)<=t,JSON.stringify({where,got:x,want:y,t}));
const ordering=(a,b)=>a.start-b.start||a.hz-b.hz||a.stop-b.stop;
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=145)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});

  const p=await b.newPage();
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  a.equal((await p.goto(base+'/score-coverage-stage.html')).status(),200);
  const data=await p.evaluate(async signs=>{
   const {auditionPlan}=await import('/src/score-coverage-model.js');
   const {scheduleScoreCoverage}=await import('/src/score-coverage-stage-audio.js');
   const {scheduleChoralRepertoire}=await import('/src/choral-repertoire-hall-audio.js');
   const A=window.OfflineAudioContext||window.webkitOfflineAudioContext,rate=48000,origin=.1;
   const F=ms=>4800+48*ms,Q=t=>Math.round(t*rate),hz=m=>440*2**((m-69)/12);
   async function render(plan,legacy=false){
    if(!plan)throw Error('missing plan');
    const c=new A(1,F(plan.durationMs+90),rate),osc=[],markers=[],makeOsc=c.createOscillator.bind(c),makeClock=c.createConstantSource.bind(c);
    c.createOscillator=()=>{
     const n=makeOsc(),on=n.start.bind(n),off=n.stop.bind(n),r={};osc.push(r);
     n.start=t=>{r.start=Q(t);r.hz=n.frequency.value;r.wave=n.type;return on(t);};
     n.stop=t=>{r.stop=Q(t);return off(t);};return n;
    };
    c.createConstantSource=()=>{
     const n=makeClock(),on=n.start.bind(n),off=n.stop.bind(n),r={};markers.push(r);
     n.start=t=>{r.start=Q(t);r.offset=n.offset.value;return on(t);};
     n.stop=t=>{r.stop=Q(t);return off(t);};return n;
    };
    const job=(legacy?scheduleChoralRepertoire:scheduleScoreCoverage)(c,plan,{start:origin});
    if(!job)throw Error('transport would not schedule '+JSON.stringify([plan.card,plan.mode,plan.scope,plan.events.length]));
    const rendered=await c.startRendering(),x=rendered.getChannelData(0);let peak=0,off=0;
    for(let i=0;i<x.length;i++){
     const n=Math.abs(x[i]);peak=Math.max(peak,n);
     if(osc.every(e=>i<e.start-2||i>=e.stop+2))off=Math.max(off,n);
    }
    return {x,summary:{osc,markers,rate:rendered.sampleRate,peak,off,origin:job.start,end:job.end}};
   }
   function raw(f,from,to,x){
    let cc=0,ss=0,cs=0,cy=0,sy=0,max=0;
    for(let i=F(from);i<F(to);i++){
     const t=2*Math.PI*f*(i-F(from))/rate,c=Math.cos(t),s=Math.sin(t),v=x[i];
     max=Math.max(max,Math.abs(v));cc+=c*c;ss+=s*s;cs+=s*c;cy+=c*v;sy+=s*v;
    }
    const d=cc*ss-cs*cs;return {max,amp:Math.hypot((cy*ss-sy*cs)/d,(sy*cc-cy*cs)/d)};
   }
   function diff(x,y,z=null){
    let peak=0;
    for(let i=0;i<x.length;i++)peak=Math.max(peak,Math.abs(x[i]-y[i]-(z?.[i]??0)));
    return peak;
   }
   const result={};
   for(const [id,s] of Object.entries(signs)){
    const r={cards:{},againstLegacy:{},fullEquality:{}},full={};
    const old=[];
    for(const [role,chart] of [['melody',s.melody],['bass',s.bass]])for(const [i,[u,v,m]] of chart.entries()){
     old.push({voice:role==='melody'?'upper':'lower',midi:m,hz:hz(m),wave:'sine',gain:role==='melody'?.09:.07,
      atMs:80+u*s.tick,endMs:80+v*s.tick,attackMs:12,releaseMs:38});
    }
    old.sort((a,b)=>a.atMs-b.atMs);
    const ref=await render({id,card:'independent-reference',scope:'mix',durationMs:s.duration,events:old},true);
    for(const card of Object.keys(s.moves)){
     const per={},sounds={};
     for(const mode of ['full','absent']){
      const scope=['mix','melody','bass'],values=[];
      for(const lane of scope)values.push(await render(auditionPlan(id,card,mode,lane)));
      const [mix,melody,bass]=values;
      sounds[mode]={mix,melody,bass};
      per[mode]={samples:s.probes.map(([n,m,u,v])=>({n,m,u,v,...raw(hz(m),u,v,melody.x)})),
       additivity:diff(mix.x,melody.x,bass.x),scope:Object.fromEntries(scope.map((k,i)=>[k,values[i].summary]))};
     }
     full[card]=sounds.full.mix.x;
     r.againstLegacy[card]=diff(ref.x,full[card]);
     r.cards[card]={...per,bassNull:diff(sounds.full.bass.x,sounds.absent.bass.x),
      absenceComplement:diff(sounds.full.mix.x,sounds.absent.melody.x,sounds.absent.bass.x)};
    }
    r.fullEquality.ab=diff(full.a,full.b);r.fullEquality.ac=diff(full.a,full.c);result[id]=r;
   }
   return result;
  },signs);

  for(const [id,s] of Object.entries(signs)){
   const r=data[id];
   a.ok(Object.values(r.fullEquality).every(n=>n<2e-7));
   a.ok(Object.values(r.againstLegacy).every(n=>n<2e-7));
   for(const [card,moved] of Object.entries(s.moves)){
    const c=r.cards[card];
    a.ok(c.bassNull<2e-7&&c.absenceComplement>.04);
    for(const mode of ['full','absent']){
     const m=c[mode];
     a.ok(m.additivity<2e-6);
     for(const [scope,t] of Object.entries(m.scope)){
      a.equal(t.rate,48000);about(t.origin,.1,1e-10,id);
      about(t.end,.1+s.duration/1000,1e-10,id);a.deepEqual(t.markers,[{start:4800,offset:0,stop:F(s.duration)}]);
      a.ok(t.off<1e-7&&t.peak<.161);
      const wanted=[];
      for(const [role,chart] of [['melody',s.melody],['bass',s.bass]])if(scope==='mix'||scope===role){
       for(const [i,[u,v,midi]] of chart.entries())if(mode==='full'||role==='bass'||moved.includes(i+1))
        wanted.push({start:F(80+u*s.tick),stop:F(80+v*s.tick),hz:hz(midi),wave:'sine'});
      }
      wanted.sort(ordering);const got=t.osc.slice().sort(ordering);
      a.equal(got.length,wanted.length,JSON.stringify({id,card,mode,scope,got,wanted}));
      for(const [i,x] of wanted.entries()){
       a.deepEqual([got[i].start,got[i].stop,got[i].wave],[x.start,x.stop,x.wave]);
       about(got[i].hz,x.hz,4e-5,id+card+scope+i);
      }
     }
     for(const x of m.samples){
      if(mode==='full'||moved.includes(x.n))about(x.amp,.09,.001,id+card+mode+x.n);
      else a.ok(x.max<1e-7,JSON.stringify({id,card,mode,x}));
     }
    }
    if(!moved.length)a.equal(c.absent.scope.melody.peak,0,'paper cue is not an audible musician');
   }
  }
  console.log(JSON.stringify({engine,version:b.version(),nativeSampleRate:48000,fullMixComparisonsSameSamples:true,
   fixedBassSignedMelodyRetainMissingWindows:true,exactPerModeNativeScopes:36,inkOnlySilentClipHasEndMarker:true,
   equalGainNoTimbreSideChannel:true,establishedTransportReference:true,realPlayerOrScoreSuitability:false,physical:false,data}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});