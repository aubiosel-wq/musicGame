'use strict';
// Original two scores written explicitly here rather than importing the
// exercise's MIDI rows, marker answers, synthesis or sample-clock constants.
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {createServer}=require('node:http'),{resolve}=require('node:path'),pw=require('playwright');
const root=resolve(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const serve=process.env.QA_STATIC_DIR?'static':'source';
const cases=[
 {id:'guide',p:9600,entry:4,cadence:4,theme:4,lead:[72,74,76,71,72,74,76,72],bass:[48,48,48,43,48,48,48,48],
  head:[[55,64],[55,64],[55,64],[53,62],[55,64],[55,64],[55,64],[55,64]],tail:64},
 {id:'transfer',p:10800,entry:5,cadence:5,theme:7,lead:[67,69,71,74,66,67,null,67,69,71],bass:[43,43,43,50,50,43,43,43,43,43],
  head:[[59,62],[59,62],[59,62],[57,66],[57,60],[59,62],[59,62],[59,62],[59,62],[59,62]],tail:62},
];
(async()=>{
 const names=new Set(['phrase-hinge-model.js','phrase-hinge-audio.js']);
 assert.ok(['chromium','webkit'].includes(engine));
 const server=createServer(async(req,res)=>{
  if(req.url==='/'){res.end('<title>Native phrase-hinge PCM</title>');return;}
  const name=req.url.split('/').at(-1);
  if(!names.has(name)){res.writeHead(404).end();return;}
  try{const body=await fs.readFile(resolve(root,'src',name));res.writeHead(200,{'Content-Type':'text/javascript'}).end(body);}
  catch{res.writeHead(404).end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(0,'127.0.0.1',yes));let b;
 try{
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--no-sandbox']}: {})});
  const p=await b.newPage();await p.goto('http://127.0.0.1:'+server.address().port);
  const rows=await p.evaluate(async cases=>{
   const {planPhraseHinge}=await import('/src/phrase-hinge-model.js');
   const {schedulePhraseHinge}=await import('/src/phrase-hinge-audio.js');
   const rate=48000,pad=2048,rows=[];
   const max=(a,b,start=0,end=a.length)=>{
    let d=0;for(let j=start;j<end;j++){const e=Math.abs(a[j]-(b?.[j]??0));if(!Number.isFinite(e))throw new Error('non-finite PCM');d=Math.max(d,e);}return d;
   };
   for(const c of cases){
    const n=2*pad+c.p*c.lead.length, oracle=new Float32Array(n), withoutLead=new Float32Array(n);
    function note(t,midi,length,partial,stem){
     if(midi===null)return;
     const phase=2*Math.PI*440*2**((midi-69)/12)/rate;
     for(let frame=1;frame<length-1;frame++){
      const envelope=Math.min(1,frame/192,(length-frame-1)/480);
      const wave=partial.reduce((a,g,j)=>a+g*Math.sin(phase*frame*(j+1)),0)*envelope;
      // Math.fround models each authored note before accumulation into a
      // native mono float buffer. The global mixing order is not structural.
      const k=t+pad+frame;
      oracle[k]+=Math.fround(wave);if(stem!=='lead')withoutLead[k]+=Math.fround(wave);
     }
    }
    for(const [j,m] of c.lead.entries()){
     const t=j*c.p;
     note(t,m,c.p*7/8,[.1176,.0224],'lead');
     note(t,c.bass[j],c.p*7/8,[.085],'bass');
     for(const x of c.head[j])note(t,x,c.p*(j<c.entry?3/4:3/8),[.03055,.01128,.00517],'support');
     if(j>=c.entry)note(t+c.p/2,c.tail,c.p/4,[.03055,.01128,.00517],'support');
    }
    const valid=c.id==='guide'?'shared':'support-only', invalid=c.id==='guide'?'support-only':'shared';
    const actions=[
     ['source',{},'source'],
     ['blank',{},'draft'],
     ['correct',{cadence:c.cadence,theme:c.theme,relation:valid},'draft'],
     ['wrong-relation',{cadence:c.cadence,theme:c.theme,relation:invalid},'draft'],
     ['wrong-cadence',{cadence:c.cadence-1,theme:c.theme,relation:valid},'draft'],
     ['same-pitch-wrong-event',{cadence:c.cadence,theme:c.id==='guide'?0:c.cadence,relation:valid},'draft'],
    ];
    let first;const variants=[];
    for(const [name,draft,mode] of actions){
     const ctx=new OfflineAudioContext(1,n,rate);
     schedulePhraseHinge(ctx,ctx.destination,planPhraseHinge(c.id,draft,mode),pad/rate);
     const pcm=(await ctx.startRendering()).getChannelData(0);
     first??=pcm;
     const sharedOrSamePitch=id=>id==='guide'?
      max(pcm.subarray(pad,pad+2000),pcm.subarray(pad+4*c.p,pad+4*c.p+2000)):
      max(pcm.subarray(pad+5*c.p,pad+6*c.p),pcm.subarray(pad+7*c.p,pad+8*c.p));
     variants.push({name,n,residual:max(pcm,oracle),equal:max(pcm,first),before:max(pcm,null,0,pad),after:max(pcm,null,n-pad),
       leadPresent:max(pcm,withoutLead,pad+c.theme*c.p+192,pad+c.theme*c.p+2000),
       samePitchWindow:sharedOrSamePitch(c.id),gap:c.id==='transfer'?max(pcm,withoutLead,pad+6*c.p,pad+7*c.p):null});
    }
    rows.push({id:c.id,variants});
   }
   return rows;
  },cases);
  for(const {id,variants} of rows)for(const v of variants){
   assert.ok(v.residual<2e-7&&v.before<1e-8&&v.after<1e-8&&v.equal<1e-8&&v.samePitchWindow<1e-8&&v.leadPresent>.08,JSON.stringify(v));
   if(id==='transfer')assert.ok(v.gap<2e-7,JSON.stringify(v));
  }
  console.log(JSON.stringify({engine,version:b.version(),serve,rate:48000,rows,total:rows.flatMap(x=>x.variants).reduce((n,x)=>n+x.n,0)}));
 }finally{await b?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
