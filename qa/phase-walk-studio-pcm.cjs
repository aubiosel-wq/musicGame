'use strict';
// Observe actual 48 kHz OfflineAudioContext samples on both product lanes.
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||7262),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium';
const cases=[
 {id:'guide',cell:[60,67,64,null,65,62],step:230,gate:90,origin:140,unit:57.5,
  gradual:[1,2,3,4],alternate:[0,0,2,4],leap:[0,0,0,4],negative:[-1,-2,-3,-4],duration:8640},
 {id:'transfer',cell:[62,null,67,64,69],step:255,gate:105,origin:180,unit:63.75,
  gradual:[2,4,6,8],alternate:[0,0,4,8],leap:[0,0,0,8],negative:[-2,-4,-6,-8],duration:8090},
];
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(host).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('test server unavailable');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const p=await b.newPage(),errors=[],outside=[];
  p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{if(r.request().url().startsWith(host+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
  await p.goto(host+'/');
  const report=await p.evaluate(async cases=>{
   const a=await import('/src/phase-walk-studio-audio.js'),m=await import('/src/phase-walk-studio-model.js');
   const rate=48000,to=t=>Math.round((t+100)*48),notes=[];
   async function render(plan){
    const audio=new OfflineAudioContext(2,to(9050),rate),native=window.AudioContext,edges=[];
    window.AudioContext=class{
     state='running';currentTime=0;destination=audio.destination;
     addEventListener(){}
     createGain(){return audio.createGain();}
     createStereoPanner(){return audio.createStereoPanner();}
     createOscillator(){
      const o=audio.createOscillator(),go=o.start.bind(o),end=o.stop.bind(o);let edge;
      o.start=t=>{edge={at:Math.round(t*rate),m:Math.round(69+12*Math.log2(o.frequency.value/440))};edges.push(edge);go(t);};
      o.stop=t=>{edge.end=Math.round(t*rate);end(t);};return o;
     }
    };
    let pre;
    try{pre=(await a.createPhaseWalkTransport().start(plan)).elapsedMs();}
    finally{window.AudioContext=native;}
    const n=await audio.startRendering();return {ch:[n.getChannelData(0),n.getChannelData(1)],edges,pre,rate:n.sampleRate};
   }
   const max=(left,right)=>{
    let peak=0;for(let i=0;i<left.length;i++)peak=Math.max(peak,Math.abs(left[i]-right[i]));
    return peak;
   };
   const peak=(pcm,start,end)=>{
    let out=0;for(let k=to(start);k<to(end);k++)out=Math.max(out,Math.abs(pcm[k]));return out;
   };
   function writer(id,s,finish){
    let d=m.emptyDraft(id);
    for(const [i,value] of s.entries())d=m.update(id,d,{type:'phase',index:i,value});
    return m.update(id,d,{type:'finish',value:finish});
   }
   function signed(caseData,s,finish,scope){
    const {step,gate,origin,unit,cell}=caseData;
    const end=s.at(-1),delta=finish==='continue'?s[3]-s[2]:0;
    const lead=[0,...s,end+delta,end+2*delta].map(x=>unit*x),period=step*cell.length;
    const product=[];
    for(const voice of ['reference','moving']){
     if(scope!=='both'&&voice!==scope)continue;
     for(let c=0;c<6;c++){
      const begin=voice==='reference'?0:lead[c],next=voice==='reference'?0:lead[c+1];
      const start=origin+period*c-begin,spacing=(period+begin-next)/cell.length;
      for(const [i,m] of cell.entries())if(m!==null){
       const at=start+i*spacing;product.push({at:to(at),end:to(at+Math.min(gate,spacing*.72)),m});
      }
     }
    }
    return product.sort((a,b)=>a.at-b.at||a.m-b.m||a.end-b.end);
   }
   for(const c of cases){
    const table=[
     ['reference',c.gradual,'lock','reference'],
     ['gradual',c.gradual,'lock','moving'],
     ['alternate',c.alternate,'lock','moving'],
     ['late',c.leap,'lock','moving'],
     ['reverse',c.negative,'lock','moving'],
     ['drift',c.gradual,'continue','moving'],
     ['both',c.gradual,'lock','both']
    ];
    const runs={};
    for(const [tag,s,finish,scope] of table){
     const draft=writer(c.id,s,finish),plan=m.auditionPlan(c.id,draft,scope),r=await render(plan);
     const e=signed(c,s,finish,scope),o=r.edges.sort((x,y)=>x.at-y.at||x.m-y.m||x.end-y.end);
     runs[tag]={...r,grade:m.grade(c.id,draft),e,o};
    }
    const g=runs.gradual,l=runs.late,d=runs.drift,alt=runs.alternate,reverse=runs.reverse,R=runs.reference,both=runs.both;
    const key=(cycle)=>c.origin+c.cell.length*c.step*cycle;
    const earlyComparison=[key(1)-c.unit*.8,key(1)-c.unit*.15];
    const lockedStart=key(4)-c.gradual.at(-1)*c.unit;
    const alternativeLocked=max(g.ch[0].subarray(to(lockedStart+2)),alt.ch[0].subarray(to(lockedStart+2)));
    const lateLocked=max(g.ch[0].subarray(to(lockedStart+2)),l.ch[0].subarray(to(lockedStart+2)));
    const continueDelta=max(g.ch[0].subarray(to(lockedStart+c.cell.length*c.step+25)),
      d.ch[0].subarray(to(lockedStart+c.cell.length*c.step+25)));
    const mixError=[0,1].map(i=>{
     let difference=0;
     for(let k=0;k<both.ch[i].length;k++)difference=Math.max(difference,Math.abs(both.ch[i][k]-(g.ch[i][k]+R.ch[i][k])));
     return difference;
    });
    notes.push({id:c.id,entries:table.map(([tag])=>{
     const {e,o,pre,rate,grade}=runs[tag];return {tag,e,o,pre,rate,passed:grade.passed};
    }),early:[peak(g.ch[1],...earlyComparison),peak(l.ch[1],...earlyComparison)],
     opposite:peak(reverse.ch[1],key(1)+c.unit*.08,key(1)+c.unit*.88),
     alternativeLocked,lateLocked,continueDelta,mixError,
     resting:peak(R.ch[1],c.origin+(c.cell.indexOf(null))*c.step+15,c.origin+(c.cell.indexOf(null)+1)*c.step-10)});
   }
   return notes;
  },cases);
  for(const c of report){
   for(const r of c.entries){
    A.equal(r.rate,48000);A.equal(r.pre,-100);
    A.deepEqual(r.o,r.e,c.id+' '+r.tag+' native schedule differs');
   }
   A.deepEqual(c.entries.map(r=>r.passed),[true,true,true,false,false,false,true]);
   A.ok(c.early[0]>.018&&c.early[1]===0&&c.opposite===0,JSON.stringify({id:c.id,early:c.early,opposite:c.opposite}));
   A.equal(c.alternativeLocked,0);A.equal(c.lateLocked,0);
   A.ok(c.continueDelta>.01);A.ok(c.mixError.every(x=>x<1e-6),JSON.stringify(c.mixError));
   A.equal(c.resting,0);
  }
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  const flat=report.map(r=>({...r,entries:r.entries.map(x=>({tag:x.tag,nativeEventCount:x.o.length,passed:x.passed}))}));
  console.log(JSON.stringify({engine,version:b.version(),nativeOffline48k:true,guideAndTransfer:flat,physicalVerified:false}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
