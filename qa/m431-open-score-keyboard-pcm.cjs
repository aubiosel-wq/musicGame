'use strict';
const fs=require('node:fs/promises'),{createServer}=require('node:http'), {resolve}=require('node:path'),pw=require('playwright'), assert=require('node:assert/strict');
// Fixed concert MIDI/attack oracle, independent from the lesson model and scheduler.
const root=resolve(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const serve=process.env.QA_STATIC_DIR?'static':'source';
const files=new Set(['open-score-keyboard-audio.js','open-score-keyboard-model.js']);
(async()=>{
 const server=createServer(async(req,res)=>{
  if(req.url==='/'){res.end('<title>Independent PCM witness</title>');return;}
  const f=req.url.split('/').at(-1);
  if(!files.has(f)){res.writeHead(404).end();return;}
  res.setHeader('Content-Type','text/javascript');res.end(await fs.readFile(resolve(root,'src',f)));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let b;
 try{
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined, ...(engine==='chromium'?{args:['--no-sandbox']}: {})});
  const p=await b.newPage();await p.goto('http://127.0.0.1:'+server.address().port);
  const receipt=await p.evaluate(async()=>{
   const m=await import('/src/open-score-keyboard-model.js');
   const {scheduleOpenScore}=await import('/src/open-score-keyboard-audio.js');
   const rate=48000,pre=1920,tail=2048;
   const expected=[
      [[67,0,.96],[64,0,.48],[60,0,.48],[48,0,.48],[59,.48,.48],[55,.48,.48],[43,.48,.48]],
      [[69,0,.6],[66,0,.6],[62,0,.6],[50,0,.6],[71,.6,.6],[56,.6,.6],[64,.6,.6],[52,.6,.6]]
   ];
   const max=(a,b,start=0,end=a.length)=>{let d=0;for(let i=start;i<end;i++)d=Math.max(d,Math.abs(a[i]-(b?.[i]||0)));return d;};
   async function render(duration,fn){
    const ctx=new OfflineAudioContext(1,pre+Math.round(duration*rate)+tail,rate);
    fn(ctx,pre/rate);return (await ctx.startRendering()).getChannelData(0);
   }
   async function independent(duration, plans){
    return render(duration,(ctx,at)=>{
     for(const [midi,t,len] of plans){
      const osc=new OscillatorNode(ctx,{type:'triangle',frequency:440*2**((midi-69)/12)});
      const g=new GainNode(ctx,{gain:0});const first=at+t,last=first+len;
      g.gain.setValueAtTime(0,first);g.gain.linearRampToValueAtTime(.112,first+.012);
      g.gain.linearRampToValueAtTime(.068,last-.012);g.gain.linearRampToValueAtTime(0,last);
      osc.connect(g).connect(ctx.destination);osc.start(first);osc.stop(last);
     }
    });
   }
   const doc=[];
   for(const [i,c] of m.OPEN_SCORE_CASES.entries()){
    const duration=i===0?.96:1.2;
    function draft(variant){
     let d=m.blankOpenScoreDraft(c);
     for(const [n,s] of c.slices.entries())for(const id of ['inner','double']){
      const v=s.voices.find(v=>v.id===id);const hand=id==='inner'?(i===1&&n===1?'left':'right'):(variant==='other'?'right':'left');
      const actual=variant==='octave'&&id==='inner'&&n===0?v.midi-12:v.midi;
      const omit=n===0&&((variant==='omit'&&id==='double')||(variant==='essential'&&id==='inner'));
      d=m.setOpenScoreChoice(c,d,s.id,id,'midi',actual);d=m.setOpenScoreChoice(c,d,s.id,id,'hand',omit?'omit':hand);
     }
     return d;
    }
    const source=await independent(duration,expected[i]);const rows=[];
    for(const k of ['source','exact','other','octave','omit','essential',...(i===0?['reattack']:[])]){
     let authored=expected[i].map(x=>[...x]), active=c;
     if(k==='octave')authored[1][0]-=12;
     if(k==='omit')authored.splice(2,1);
     if(k==='essential')authored.splice(1,1);
     if(k==='reattack'){active=structuredClone(c);active.slices[1].voices[0].hold=false;authored[0][2]=.48;authored.splice(4,0,[67,.48,.48]);}
     const ref=await independent(duration,authored);
     const plan=m.planOpenScore(active,draft(k),k==='source'||k==='reattack'?'source':'draft');
     const cur=await render(duration,(ctx,at)=>scheduleOpenScore(ctx,ctx.destination,plan,at));
     rows.push({k,len:cur.length,diff:max(cur,ref),source:max(cur,source),pre:max(cur,null,0,pre),after:max(cur,null,pre+Math.round(duration*rate)+2),events:plan.notes.length});
    }
    doc.push({id:c.id,rows});
   }
   return {rate,names:doc.map(x=>x.id),doc};
  });
  assert.deepEqual(receipt.names,['guide','transfer']);
  for(const {rows} of receipt.doc)for(const x of rows){
   assert.ok(x.diff<1e-7&&x.pre<1e-7&&x.after<1e-7,JSON.stringify(x));
   if(['source','exact','other'].includes(x.k))assert.ok(x.source<1e-7,JSON.stringify(x));
   else assert.ok(x.source>.02,JSON.stringify(x));
  }
  console.log(JSON.stringify({engine,version:b.version(),serve,...receipt,total:receipt.doc.reduce((n,c)=>n+c.rows.reduce((n,r)=>n+r.len,0),0)}));
 }finally{await b?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
