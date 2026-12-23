'use strict';
// Native 48 kHz rendered clips, compared to a score-frame oracle that does not
// read the product's cases, pitch table, buffer builder or timing constants.
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {createServer}=require('node:http'),{resolve}=require('node:path'),pw=require('playwright');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const serve=process.env.QA_STATIC_DIR?'static':'source';
const root=resolve(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
const cases=[
 {id:'guide',rate:440,grid:5760,strokes:8,m:[3840,49920],u:[57600,103680],cue:[107520,113280],
   a:[0,4320,10080,15120,21840,28800,35136,40704],b:[0,3600,7600,12400,15900,20600,25500,30500,35700,42000]},
 {id:'transfer',rate:587.3295358348151,grid:9600,strokes:6,m:[5760,63360],u:[70560,128160],cue:[132000,137760],
   a:[0,4848,10608,17088,22080,28944,34848,41664,48336,54288],b:[0,4080,8880,13680,19008,23184,28032,33600,37920,44064,50112,54768]},
];
(async()=>{
 const names=new Set(['bow-tremolo-model.js','bow-tremolo-audio.js']);
 assert.ok(['chromium','webkit'].includes(engine));
 const server=createServer(async(req,res)=>{
  if(req.url==='/'){res.end('<title>Native tremolo PCM</title>');return;}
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
   const {planBowTremolo}=await import('/src/bow-tremolo-model.js');
   const {scheduleTremolo}=await import('/src/bow-tremolo-audio.js');
   const rate=48000,pad=2048;
   const kinds=['reference','aligned','alternative','shifted','beat','early','late','blank'];
   function comparison(a,b,start=0,end=a.length){
    let max=0;for(let i=start;i<end;i++){const e=Math.abs(a[i]-(b?.[i]??0));if(!Number.isFinite(e))return Infinity;max=Math.max(max,e);}return max;
   }
   const partial=(x)=>.76*Math.sin(x)+.18*Math.sin(2*x)+.06*Math.sin(3*x);
   function oracle(length,regions){
    const wave=new Float32Array(length);
    for(const r of regions){
     const span=r.end-r.start,fo=2*Math.PI*r.freq/rate;
     for(let k=1;k<span-1;k++){
      const turn=r.turns.find(t=>k>=t-360&&k<=t+580);
      const d=k-turn;
      const strength=turn===undefined?1:(d<0?.17-d*.83/360:.17+d*.83/580);
      const shape=Math.min(1,k/440,(span-1-k)/(r.cue?1570:620));
      wave[pad+r.start+k]+=(r.cue?.115:.18)*(r.cue?Math.sin(k*fo):partial(k*fo))*shape*strength;
     }
    }
    return wave;
   }
   const output=[];
   // Serialize independent native renders; an engine offline render need not
   // be scheduled concurrently with an unrelated case for this witness.
   for(const c of cases){
    const measurements=[],grid=Array.from({length:c.strokes},(_,j)=>j*c.grid);
    let original;
    for(const k of kinds){
     const m=k==='shifted'?'shifted':'aligned',u=k==='alternative'?'free-b':k==='beat'?'beat-locked':'free-a';
     const rel=k==='early'?'early':k==='late'?'late':'within';
     const end=c.u[1]+(k==='early'?-5760:k==='late'?5760:0);
     const support={start:c.cue[0],end:c.cue[1],freq:c.rate*2,turns:[],cue:true};
     const regions=k==='blank'?[support]:[
      {start:c.m[0],end:c.m[1],freq:c.rate,turns:grid.slice(1).map(x=>x+(k==='shifted'?c.grid/4:0))},
      {start:c.u[0],end,freq:c.rate,turns:(k==='alternative'?c.b:k==='beat'?grid:c.a).slice(1).filter(t=>c.u[0]+t<end)},
      support];
     const n=2*pad+c.cue[1],ctx=new OfflineAudioContext(1,n,rate);
     const plan=planBowTremolo(c.id,k==='blank'?{}:{measured:m,unmeasured:u,release:rel},k==='reference'?'reference':'draft');
     // No live completion listener here; the separate live fixture tests it.
     scheduleTremolo(ctx,ctx.destination,plan,pad/rate);
     const samples=(await ctx.startRendering()).getChannelData(0);
     const expected=oracle(n,regions);
     original??=samples;
     measurements.push({k,n,residual:comparison(samples,expected),before:comparison(samples,null,0,pad),
      after:comparison(samples,null,pad+c.cue[1]),silentJoin:comparison(samples,null,pad+c.m[1],pad+c.u[0]),
      measuredDiff:comparison(samples,original,pad+c.m[0],pad+c.m[1]),
      freeDiff:comparison(samples,original,pad+c.u[0],pad+c.u[1]),
      releaseGap:comparison(samples,null,pad+c.u[1],pad+c.cue[0]),
      cueDiff:comparison(samples,original,pad+c.cue[0],pad+c.cue[1])});
    }
    output.push({id:c.id,measurements});
   }
   return output;
  },cases);
  for(const {measurements} of rows)for(const q of measurements){
   assert.ok(q.residual<1e-6&&q.before<1e-8&&q.after<1e-8&&q.silentJoin<1e-8,JSON.stringify(q));
   assert.ok((q.k==='late'?q.releaseGap>.04:q.releaseGap<1e-8),JSON.stringify(q));
   assert.ok((q.k==='late'?q.cueDiff>.04:q.cueDiff<1e-8),JSON.stringify(q));
   assert.ok((['shifted','blank'].includes(q.k)?q.measuredDiff>.045:q.measuredDiff<1e-8),JSON.stringify(q));
   assert.ok((['alternative','beat','early','late','blank'].includes(q.k)?q.freeDiff>.045:q.freeDiff<1e-8),JSON.stringify(q));
  }
  console.log(JSON.stringify({engine,version:b.version(),serve,rate:48000,rows,total:rows.flatMap(x=>x.measurements).reduce((n,x)=>n+x.n,0)}));
 }finally{await b?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
