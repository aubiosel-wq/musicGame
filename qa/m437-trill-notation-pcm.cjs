'use strict';
// Native OfflineAudioContext plus a separate immutable authored-event and PCM oracle.
const A=require('node:assert/strict'),{readFile}=require('node:fs/promises');
const {createServer}=require('node:http'),{resolve}=require('node:path'),pw=require('playwright');
const dir=resolve(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const mode=process.env.QA_STATIC_DIR?'static':'source';
const cases=[
 {id:'guide',principal:76,written:78,unmarked:77,slot:4800,slots:6,start:'upper',arrival:28800,cue:79,frames:38400},
 {id:'transfer',principal:71,written:72,unmarked:73,slot:3840,slots:8,start:'principal',arrival:30720,cue:74,frames:40320}
];
(async()=>{
 const files=new Set(['/src/trill-notation-model.js','/src/trill-notation-audio.js']);
 A.ok(['chromium','webkit'].includes(engine));
 const server=createServer(async(req,res)=>{
  if(req.url==='/'){res.end('<title>Native trill PCM</title>');return;}
  if(!files.has(req.url)){res.writeHead(404).end();return;}
  try{res.writeHead(200,{'Content-Type':'text/javascript'}).end(await readFile(resolve(dir,'.'+req.url)));}
  catch(e){if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(0,'127.0.0.1',yes));let b;
 try{
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const page=await b.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  const rows=await page.evaluate(async cases=>{
   const {trillPlan}=await import('/src/trill-notation-model.js');
   const {playTrill}=await import('/src/trill-notation-audio.js');
   const rate=48000, pad=1024, lenCue=9600;
   const max=(a,b,start=0,end=a.length)=>{let d=0;for(let j=start;j<end;j++){
    const e=Math.abs(a[j]-(b?.[j]??0));if(!Number.isFinite(e))throw Error('non-finite PCM');d=Math.max(d,e);
   }return d;};
   const against=new Map(), planRows=[];
   for(const c of cases){
    const results=[];
    for(const upper of ['written','unmarked'])for(const start of ['upper','principal'])for(const tail of ['short','fit','late']){
     const n=tail==='short'?c.slots-2:tail==='fit'?c.slots:c.slots+2;
     const expected=Array.from({length:n},(_,i)=>({
      midi:((i%2===0)===(start==='upper'))?c[upper]:c.principal,
      at:i*c.slot,length:c.slot,track:'trill',
     }));
     expected.push({midi:c.cue,at:c.arrival,length:lenCue,track:'cue'});
     expected.sort((a,b)=>a.at-b.at);
     const plan=trillPlan(c.id,{upper,start,tail});
     if(!plan||plan.frames!==c.frames||plan.events.length!==expected.length||
       !plan.events.every((row,i)=>['midi','at','length','track'].every(k=>row[k]===expected[i][k])))throw Error('authored plan disagreement '+JSON.stringify({c,draft:[upper,start,tail],plan,expected}));
     const frames=c.frames+2*pad, want=new Float32Array(frames), cueOnly=new Float32Array(frames);
     for(const row of expected){
      const radians=(2*Math.PI*440/rate)*Math.pow(2,(row.midi-69)/12);
      for(let i=0;i<row.length;i++){
       const gain=(row.track==='cue'?.12:.18)*Math.min(1,i/144,(row.length-i)/240);
       const k=pad+row.at+i, x=gain*Math.sin(radians*i);
       want[k]+=x;if(row.track==='cue')cueOnly[k]+=x;
      }
     }
     const ctx=new OfflineAudioContext(1,frames,rate);
     let starts=0,buffers=0,metadata;
     const make=ctx.createBufferSource.bind(ctx);
     ctx.createBufferSource=(...args)=>{
      buffers++;const source=make(...args), real=source.start.bind(source);
      source.start=(...values)=>{starts++;metadata=[source.buffer.sampleRate,source.buffer.length,source.buffer.numberOfChannels,values[0]];return real(...values);};
      return source;
     };
     const handle=playTrill(ctx,plan,{at:pad/rate});
     if(!handle||typeof handle.stop!=='function'||starts!==1||buffers!==1)throw Error('expected one native buffer source');
     const pcm=(await ctx.startRendering()).getChannelData(0);
     const key=[upper,start,tail].join('/');
     against.set(key,pcm);
     results.push({key,frames,metadata,starts,buffers,residual:max(pcm,want),before:max(pcm,null,0,pad),
      after:max(pcm,null,frames-pad),cueResidual:max(pcm,cueOnly,pad+c.arrival,pad+c.arrival+2400),
      cuePresent:max(cueOnly,null,pad+c.arrival+144,pad+c.arrival+1200),
      lateBeforeCueEnvelope:tail==='late'?max(pcm,null,pad+c.arrival+4,pad+c.arrival+144):null,
      gap:max(pcm,null,pad+c.arrival-2*c.slot,pad+c.arrival),
     });
    }
    const ref=against.get('written/'+c.start+'/fit'), flip=c.start==='upper'?'principal':'upper';
    const foils={
     altered:max(ref,against.get('unmarked/'+c.start+'/fit'),pad,pad+2*c.slot),
     first:max(ref,against.get('written/'+flip+'/fit'),pad,pad+c.slot),
     early:max(ref,against.get('written/'+c.start+'/short'),pad+c.arrival-2*c.slot,pad+c.arrival),
     late:max(ref,against.get('written/'+c.start+'/late'),pad+c.arrival,pad+c.arrival+2*c.slot)
    };
    planRows.push({id:c.id,arrival:c.arrival,frames:c.frames,foils,variants:results});
   }
   return planRows;
  },cases);
  A.deepEqual(errors,[]);
  for(const row of rows){
   A.equal(row.variants.length,12);A.ok(Object.values(row.foils).every(x=>x>.12),JSON.stringify(row.foils));
   for(const v of row.variants){
    A.deepEqual(v.metadata,[48000,row.frames,1,1024/48000]);A.equal(v.starts,1);A.equal(v.buffers,1);
    A.ok(v.residual<2e-7&&v.before<1e-8&&v.after<1e-8&&v.cuePresent>.10,JSON.stringify(v));
    if(v.key.endsWith('/short'))A.ok(v.gap<1e-8&&v.cueResidual<2e-7,JSON.stringify(v));
    if(v.key.endsWith('/fit'))A.ok(v.gap>.15&&v.cueResidual<2e-7,JSON.stringify(v));
    if(v.key.endsWith('/late'))A.ok(v.gap>.15&&v.cueResidual>.15&&v.lateBeforeCueEnvelope>.04,JSON.stringify(v));
   }
  }
  console.log(JSON.stringify({engine,version:b.version(),serve:mode,rate:48000,rows,
   total:rows.flatMap(x=>x.variants).reduce((n,x)=>n+x.frames,0),nativeOnly:true}));
 }finally{await b?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
