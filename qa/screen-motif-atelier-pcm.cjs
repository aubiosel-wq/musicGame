'use strict';
const A=require('node:assert/strict'),pw=require('playwright');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||7012),origin='http://127.0.0.1:'+port;
const root=resolve(__dirname,'..');
const rows=[
 {id:'guide',a:[2,'wood',[55,58,60,57]],b:[4,'bow',[66,69,71,68]],attack:[360,720,1080,1800,4340,4860,5380,6420],dur:[180,180,180,360,260,260,260,520],target:[1800,6420]},
 {id:'guide',a:[1,'wood',[55,58,60,57]],b:[4,'bow',[66,69,71,68]],attack:[180,540,900,1620,4340,4860,5380,6420],dur:[180,180,180,360,260,260,260,520],target:[1800,6420],bad:true},
 {id:'guide',a:[2,'wood',[55,60,58,57]],b:[4,'bow',[66,69,71,68]],attack:[360,720,1080,1800,4340,4860,5380,6420],dur:[180,180,180,360,260,260,260,520],target:[1800,6420],wrongIdentity:true},
 {id:'transfer',a:[5,'felt',[55,53,56,52]],b:[2,'glass',[69,67,70,66]],attack:[1100,1540,2420,2860,4690,5000,5620,5930],dur:[220,220,220,440,155,155,155,310],target:[2860,5930]},
];
(async()=>{
 const s=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<120;i++){
   if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;
   if(i===119)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));
  }
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const p=await b.newPage(),errs=[],outs=[];
  p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();outs.push(r.request().url());return r.abort();});
  await p.goto(origin+'/screen-motif-atelier.html');
  const results=await p.evaluate(async rows=>{
   const m=await import('/src/screen-motif-model.js'),a=await import('/src/screen-motif-audio.js');
   const sr=48000, time=i=>Math.round(i*sr/1000),hz=midi=>440*2**((midi-69)/12),ans=[];
   for(const row of rows){
    let draft=m.emptyDraft(row.id);
    for(const key of ['a','b']){
     const [start,instrument,notes]=row[key];
     draft=m.update(row.id,draft,{scene:key,type:'start',value:start});
     draft=m.update(row.id,draft,{scene:key,type:'instrument',value:instrument});
     for(let i=0;i<notes.length;i++)draft=m.update(row.id,draft,{scene:key,type:'pitch',index:i,value:notes[i]});
    }
    const plan=m.auditionPlan(row.id,draft,'both'),sc=m.grade(row.id,draft);
    const offline=new OfflineAudioContext(2,time(plan.durationMs+200),sr);
    const seen=[];const Native=window.AudioContext;
    window.AudioContext=class {
     state='running';currentTime=0;destination=offline.destination;
     addEventListener(){}
     createGain(){return offline.createGain();}
     createStereoPanner(){return offline.createStereoPanner();}
     createOscillator(){
      const o=offline.createOscillator(),play=o.start.bind(o),stop=o.stop.bind(o);
      let note;
      o.start=at=>{note={at,hz:o.frequency.value,type:o.type};seen.push(note);play(at);};
      o.stop=at=>{if(note)note.end=at;stop(at);};
      return o;
     }
    };
    try{
     const t=a.createScreenMotifTransport();
     if(!await t.start(plan))throw Error('no product schedule');
    }finally{window.AudioContext=Native;}
    const pcm=await offline.startRendering(),L=pcm.getChannelData(0),R=pcm.getChannelData(1);
    function peak(signal,start,end){
     let p=0;for(let i=start;i<end;i++)p=Math.max(p,Math.abs(signal[i]));return p;
    }
    function power(signal,from,to,f){
     let x=0,y=0;for(let i=from;i<to;i++){
      const w=.5-.5*Math.cos(2*Math.PI*(i-from)/(to-from-1)),r=2*Math.PI*f*(i-from)/sr;
      x+=signal[i]*w*Math.cos(r);y+=signal[i]*w*Math.sin(r);
     }return Math.hypot(x,y)/(to-from);
    }
    const cues=row.attack.map((at,i)=>{
     const fr=time(at+110),f=hz((i<4?row.a[2]:row.b[2])[i%4]),from=fr+time(31),to=fr+time(121);
     const main=i<4?L:R;return{frame:fr,pre:Math.max(peak(L,fr-time(23),fr-time(5)),peak(R,fr-time(23),fr-time(5))),
      left:peak(L,fr+time(14),fr+time(100)),right:peak(R,fr+time(14),fr+time(100)),
      harmonic:power(main,from,to,f),control:Math.max(power(main,from,to,f*.75),power(main,from,to,f*1.29))};
    });
    const base=plan.scenes[1].baseMs,gap=peak(L,time(base-330+110),time(base-90+110))+
     peak(R,time(base-330+110),time(base-90+110));
    const aAction=peak(L,time(row.target[0]+110),time(row.target[0]+110+37));
    ans.push({id:row.id,bad:Boolean(row.bad),wrongIdentity:Boolean(row.wrongIdentity),sr,length:pcm.length,seen,cues,gap,aAction,
     timing:sc.scenes.a.timing,identity:sc.scenes.a.identity,passed:sc.passed});
   }
   return ans;
  },rows);
  for(const [i,result] of results.entries()){
   const want=rows[i], notes=[...want.a[2],...want.b[2]];
   A.equal(result.sr,48000);A.equal(result.seen.length,8);
   A.equal(result.timing,!want.bad);A.equal(result.passed,!want.bad&&!want.wrongIdentity);A.equal(result.identity,!want.wrongIdentity);
   A.equal(result.gap,0,'separator must be silent');
   A.ok(result.aAction>.008,'action overlap is not a valid attack oracle');
   for(const [j,x] of result.cues.entries()){
    A.equal(x.frame,Math.round(result.seen[j].at*48000));
    A.ok(Math.abs(result.seen[j].hz-440*2**((notes[j]-69)/12))<.001);
    A.equal(x.pre,0,'sound before native attack '+j);
    A.equal(Math.round(result.seen[j].end*48000),x.frame+want.dur[j]*48);
    A.ok((j<4?x.left/x.right:x.right/x.left)>1.05,'authored stereo shot side');
    A.ok(x.harmonic>.003&&x.harmonic>10*x.control,JSON.stringify({i,j,x}));
   }
  }
  A.deepEqual(errs,[]);A.deepEqual(outs,[]);
  console.log(JSON.stringify({engine,version:b.version(),results,softwareOfflinePcm:true,hardwareVerified:false}));
 }finally{await b?.close();if(s.exitCode===null){s.kill();await once(s,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
