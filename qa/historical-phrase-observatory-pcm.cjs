'use strict';
// Independent factual score witness against genuine 48 kHz offline native audio.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),pw=require('playwright'),crypto=require('node:crypto');
const root=path.resolve(process.env.PCM_SOURCE_ROOT||path.join(__dirname,'..'));
const defaults={model:'src/historical-phrase-observatory-model.js',ledger:'src/historical-phrase-score-ledger.js',audio:'src/historical-phrase-observatory-audio.js'};
const bytes=kind=>fs.readFileSync(path.resolve(process.env['PCM_'+kind.toUpperCase()+'_FILE']||path.join(root,defaults[kind])));
const map=new Map([['/model.js',bytes('model')],['/historical-phrase-score-ledger.js',bytes('ledger')],['/audio.js',bytes('audio')]]);
const digest=body=>crypto.createHash('sha256').update(body).digest('hex');
const engine=process.env.QA_BROWSER||process.env.PCM_BROWSER||'chromium';
const s=http.createServer((q,r)=>{
 const data=map.get(q.url);
 if(q.url==='/'||data){r.writeHead(200,{'Content-Type':q.url==='/'?'text/html;charset=utf-8':'text/javascript;charset=utf-8'});r.end(data??'<!doctype html><title>Historical Phrase PCM QA</title>');}
 else{r.writeHead(404);r.end();}
});
(async()=>{
 let b;
 try{
  await new Promise((r,j)=>{s.once('error',j);s.listen(Number(process.env.QA_PORT||0),'127.0.0.1',r);});
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage(),errors=[],outside=[],origin='http://127.0.0.1:'+s.address().port;
  await p.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
  p.on('pageerror',e=>errors.push(e.message));await p.goto(origin);
  const result=await p.evaluate(async()=>{
   const m=await import('/model.js'),{createHistoricalPhraseTransport}=await import('/audio.js');
   const RATE=48000,theHz=n=>440*2**((n-69)/12),fr=t=>Math.round((t+100)*48);
   const must=(x,msg)=>{if(!x)throw Error(msg);};
   const ordered=(x)=>[...x].sort((a,b)=>a-b);
   const near=(a,b,x=1e-5)=>Math.abs(a-b)<x;
   function energy(p,k,[a,b]){
    let v=0;for(let i=fr(a);i<fr(b);i++)v+=p[k][i]**2;
    return Math.sqrt(v/(fr(b)-fr(a)));
   }
   function tone(p,k,[a,b],f){
    let re=0,im=0,w=0;const n=fr(b)-fr(a);
    for(let i=0;i<n;i++){
     const w0=.5-.5*Math.cos(2*Math.PI*i/(n-1)),v=p[k][fr(a)+i]*w0;
     re+=v*Math.cos(2*Math.PI*f*i/RATE);im+=v*Math.sin(2*Math.PI*f*i/RATE);w+=w0;
    }
    return Math.hypot(re,im)*2/w;
   }
   function rmsRange(p,[start,end]){
    return [energy(p,0,[start,end]),energy(p,1,[start,end])];
   }
   function eventEq(e,p){return near(e.on,p.atMs)&&near(e.off,p.atMs+p.durationMs)&&near(e.hz,theHz(p.midi),.00012)&&e.instrument==='triangle';}
   async function capture(plan){
    const real=new OfflineAudioContext(2,fr(plan.durationMs+72),RATE),native=Object.getOwnPropertyDescriptor(window,'AudioContext'),trace=[];
    Object.defineProperty(window,'AudioContext',{configurable:true,value:class {
     state='running';currentTime=0;destination=real.destination;addEventListener(){}
     createGain(){return real.createGain();}createStereoPanner(){return real.createStereoPanner();}
     createOscillator(){
      const o=real.createOscillator(),start=o.start.bind(o),stop=o.stop.bind(o);let witness;
      o.start=t=>{witness={on:1000*t-100,hz:o.frequency.value,instrument:o.type};trace.push(witness);start(t);};
      o.stop=t=>{witness.off=1000*t-100;stop(t);};return o;
     }
    }});
    let run;
    try{run=await createHistoricalPhraseTransport().start(plan)}
    finally{if(native)Object.defineProperty(window,'AudioContext',native);else delete window.AudioContext;}
    must(!!run&&run.elapsedMs()===-100,'actual native clock origin');
    must(trace.length===plan.events.length&&trace.every((x,i)=>eventEq(x,plan.events[i])),plan.id+' native starts, ends and Hz');
    const pcm=await real.startRendering();must(pcm.sampleRate===RATE,'actual WebAudio sample rate');
    const out=[pcm.getChannelData(0),pcm.getChannelData(1)];
    must(rmsRange(out,[-100,-5]).every(x=>x===0)&&rmsRange(out,[plan.durationMs+3,plan.durationMs+65]).every(x=>x===0),'native silence before and after bounded window');
    return {p:out,trace};
   }
   const result={rate:RATE,sources:{},pairing:{}};
   for(const [id,countR,countL,quarter,total] of [['guide',44,56,360,13320],['transfer',102,66,480,23520]]){
    const plans=['all','right','left'].map(k=>m.auditionPlan(id,k));
    must(plans.every(p=>p.durationMs===total&&p.quarterMs===quarter),id+' immutable full clock');
    must(plans.map(p=>p.events.length).join(',')===[countL+countR,countR,countL].join(','),id+' independent actual source count');
    for(const [i,hand] of ['right','left'].entries()){
     const expected=plans[0].events.filter(e=>e.staff===hand);
     must(JSON.stringify(expected)===JSON.stringify(plans[i+1].events),id+' same literal hands/time across playback scopes');
    }
    const [mix,r,l]=[await capture(plans[0]),await capture(plans[1]),await capture(plans[2])];
    let err=0;
    for(let c=0;c<2;c++)for(let i=0;i<mix.p[c].length;i++)err=Math.max(err,Math.abs(mix.p[c][i]-r.p[c][i]-l.p[c][i]));
    must(err<1e-6,id+' actual linear A/B staff mix residual '+err);
    result.sources[id]={nativeNotes:[mix.trace.length,r.trace.length,l.trace.length],commonMixError:err,durationMs:total};
   }
   const guide=m.auditionPlan('guide','all','m8q3'),foilm=m.auditionPlan('guide','all','m4q4'),
    guideRH=m.auditionPlan('guide','right','m8q3'),foilRH=m.auditionPlan('guide','right','m4q4'),
    foilLH=m.auditionPlan('guide','left','m4q4');
   const close=m.readAnchor('guide','m8q2'),ferm=m.readAnchor('guide','m8q3'),newLeaf=m.readAnchor('guide','m8q4');
   must(close.anchor.tick===11520&&ordered(close.fresh.map(e=>e.midi)).join(',')==='60,67,76','written dominant');
   must(ferm.anchor.tick===11904&&ferm.silent&&newLeaf.anchor.tick===12288&&newLeaf.fresh[0].midi===43,'written rest/new impulse');
   must(guide.startTick===11520&&guide.endTick===12672&&guide.durationMs===1080&&guide.events.length===4,'ferm including intended local scope');
   must(foilm.startTick===5760&&foilm.endTick===6912,'real earlier anchor clip');
   const g=await capture(guide),gR=await capture(guideRH),wR=await capture(foilRH),wL=await capture(foilLH);
   const silence=rmsRange(g.p,[390,680]),heardE=tone(gR.p,1,[90,275],theHz(76)),heardPickup=tone(g.p,0,[775,1010],theHz(43));
   const trueWrongSilence=rmsRange(wR.p,[410,650]),wrongBass=tone(wL.p,0,[410,650],theHz(52));
   must(silence.every(x=>x===0)&&heardE>.014&&heardPickup>.014,'real fermata rest with pitched neighbors');
   must(trueWrongSilence.every(x=>x===0)&&wrongBass>.014,'wrong marked chord audible as earlier actual LH E3 with RH quiet');
   result.pairing.guide={anchor:'m8q3',localDominant:[0,360],localRest:[360,720],localPickup:[720,1080],
    silence,heardE,heardPickup,wrongMarkerActualRight:trueWrongSilence,wrongMarkerActualBass:wrongBass};
   const middle=m.readAnchor('transfer','m8q1'),end=m.readAnchor('transfer','m16q1');
   must(middle.anchor.tick===8448&&ordered(middle.fresh.map(e=>e.midi)).join(',')==='52,57,61,64,73','actual first Chopin closure');
   must(end.anchor.tick===17664&&ordered(end.fresh.map(e=>e.midi)).join(',')==='57,64,73,81'&&end.carried.length===1,'actual second Chopin closure');
   const tied=end.carried[0];
   must(tied.staff==='right'&&tied.midi===69&&tied.sourceStartTick===16896&&tied.sourceEndTick===18432,'continuous original written A4');
   const fullR=m.auditionPlan('transfer','right'),endR=m.auditionPlan('transfer','right','m16q1'),
    endL=m.auditionPlan('transfer','left','m16q1'),middleR=m.auditionPlan('transfer','right','m8q1'),
    middleL=m.auditionPlan('transfer','left','m8q1');
   const wholeT=fullR.events.find(e=>e.id===tied.id),croppedT=endR.events.find(e=>e.id===tied.id);
   must(wholeT.atMs===21120&&wholeT.durationMs===1920&&!wholeT.continuesAtStart&&!wholeT.continuesAtEnd,'full true A4 interval');
   must(endR.startTick===17280&&endR.endTick===18432&&endR.durationMs===1440&&croppedT.atMs===0&&croppedT.durationMs===1440&&croppedT.continuesAtStart&&!croppedT.continuesAtEnd,'crop preserves origin provenance');
   must(!endR.events.some(e=>e.midi===69&&e.atMs===480),'no synthetic A4 reattack at barline');
   const nativeCarry=await capture({...endR,events:[croppedT]}),lastRight=await capture(endR),
    lastLeft=await capture(endL),midRight=await capture(middleR),midLeft=await capture(middleL);
   const carryBand=[tone(nativeCarry.p,1,[397,473],440),tone(nativeCarry.p,1,[510,598],440)];
   const writtenDifferent=[tone(midRight.p,1,[545,870],theHz(73)),tone(lastRight.p,1,[545,870],theHz(81)),
    tone(midLeft.p,0,[545,870],theHz(52)),tone(lastLeft.p,0,[545,870],theHz(57))];
   let zero=0;for(let i=fr(475);i<fr(485);i++)zero+=nativeCarry.p[1][i]**2;
   const barCentreRms=Math.sqrt(zero/(fr(485)-fr(475)));
   must(carryBand.every(x=>x>.011)&&barCentreRms>.009&&Math.abs(carryBand[0]/carryBand[1]-1)<.08,'actual continuous A4 across cut bar with no edge dip');
   must(writtenDifferent.every(x=>x>.015),'actual independent two upper notes/lower notes in 48k');
   must(nativeCarry.trace.length===1&&near(nativeCarry.trace[0].on,0)&&near(nativeCarry.trace[0].off,1440),'one clipped A4 oscillator only');
   result.pairing.transfer={firstUpperMidi:73,lastUpperMidi:81,firstLowerMidi:52,lastLowerMidi:57,keepTiedA4:{full:[21120,23040],clip:[0,1440],noAttackAtLocal480:true,band:carryBand,barCentreRms},
    writtenRoleStrength:writtenDifferent};
   return result;
  });
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),model:digest(map.get('/model.js')),ledger:digest(map.get('/historical-phrase-score-ledger.js')),
   audio:digest(map.get('/audio.js')),offlineNativeRate:48000,...result,physicalVerified:false,historicalPerformanceClaim:false}));
 }finally{
  try{await b?.close()}catch{}
  await new Promise(r=>s.close(r));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
