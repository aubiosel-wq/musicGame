'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),crypto=require('node:crypto'),pw=require('playwright');
const src=path.resolve(process.env.PCM_SOURCE_ROOT||path.join(__dirname,'../src')),engine=process.env.QA_BROWSER||'chromium';
const modules=['echo-answer-teaching-studio-model.js','echo-answer-teaching-studio-audio.js'];
const files=Object.fromEntries(modules.map(n=>['/'+n,fs.readFileSync(path.join(src,n))]));
const getSha=n=>crypto.createHash('sha256').update(files['/'+n]).digest('hex');
const cues=[
 {id:'guide',step:230,count:1840,entry:8,silentFrom:6,home:60,pool:[60,62,64,67],a:[[8,2,64],[11,1,67],[14,2,60]],b:[[8,1,67],[10,2,62],[14,2,60]],end:16},
 {id:'transfer',step:255,count:1530,entry:6,silentFrom:4,home:62,pool:[62,65,69,74],a:[[6,1,65],[7,2,69],[9,3,62]],b:[[6,2,69],[8,1,74],[9,3,62]],end:12}
];
(async()=>{
 let browser;
 const srv=http.createServer((q,r)=>{
  if(q.url==='/'){r.writeHead(200,{'Content-Type':'text/html'});r.end('<!doctype html><title>Literal response AudioContext</title>');return;}
  const bytes=files[q.url];if(!bytes){r.writeHead(404);r.end();return;}
  r.writeHead(200,{'Content-Type':'text/javascript'});r.end(bytes);
 });
 try{
  await new Promise((r,j)=>{srv.once('error',j);srv.listen(0,'127.0.0.1',r);});
  const origin='http://127.0.0.1:'+srv.address().port;
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage(),ext=[],err=[];
  await p.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();ext.push(r.request().url());return r.abort();});
  p.on('pageerror',e=>err.push(e.message));await p.goto(origin);
  const data=await p.evaluate(async cases=>{
   const model=await import('/echo-answer-teaching-studio-model.js'),{createEchoAnswerTransport}=await import('/echo-answer-teaching-studio-audio.js');
   const rate=48000,f=(m)=>440*2**((m-69)/12),at=(t)=>Math.round((.10+t/1000)*rate);
   const need=(yes,reason)=>{if(!yes)throw Error(reason);};
   async function render(plan){
    const offline=new OfflineAudioContext(1,at(plan.durationMs+100),rate),rows=[];
    globalThis.AudioContext=class{
     constructor(){this.state='running';this.currentTime=0;this.destination=offline.destination;}
     addEventListener(){}
     createGain(){return offline.createGain();}
     createOscillator(){
      const osc=offline.createOscillator(),start=osc.start.bind(osc),stop=osc.stop.bind(osc),rec={};
      osc.start=(t)=>{rec.start=t;rec.hz=osc.frequency.value;rows.push(rec);return start(t);};
      osc.stop=(t)=>{rec.stop=t;return stop(t);};
      return osc;
     }
    };
    const result=await createEchoAnswerTransport().start(plan);
    need(result!==null,'actual transport refused canonical plan');
    const audio=(await offline.startRendering()).getChannelData(0);
    return {audio,rows};
   }
   const peak=(x,lo,hi)=>{let max=0;for(let i=at(lo);i<at(hi);i++)max=Math.max(max,Math.abs(x[i]));return max;};
   const diff=(x,y,lo,hi)=>{let max=0;for(let i=at(lo);i<at(hi);i++)max=Math.max(max,Math.abs(x[i]-y[i]));return max;};
   const power=(x,lo,hi,hz)=>{
    const a=at(lo),b=at(hi);let u=0,v=0;
    for(let i=a;i<b;i++){const w=.5-.5*Math.cos(2*Math.PI*(i-a)/(b-a-1)),t=2*Math.PI*hz*i/rate;u+=w*x[i]*Math.cos(t);v+=w*x[i]*Math.sin(t);}
    return Math.hypot(u,v)*4/(b-a);
   };
   const out=[];
   for(const c of cases){
    const abs=t=>c.count+t*c.step;
    let d=model.update(c.id,model.emptyDraft(c.id),{type:'entry',value:c.entry});
    d=model.update(c.id,d,{type:'pool',pitches:c.pool});
    for(const k of ['a','b'])for(const [at,length,midi] of c[k])d=model.update(c.id,d,{type:'put',answer:k,at,length,midi});
    need(model.grade(c.id,d)?.passed,'signed two routes should pass');
    const C=await render(model.auditionPlan(c.id,null,'call'));
    const A=await render(model.auditionPlan(c.id,d,'a')),B=await render(model.auditionPlan(c.id,d,'b'));
    need(diff(C.audio,A.audio,0,abs(c.entry))===0&&diff(A.audio,B.audio,0,abs(c.entry))===0,'shared call unexpectedly changed');
    for(const s of [C,A,B])need(peak(s.audio,abs(c.silentFrom),abs(c.entry))===0,'silence unexpectedly filled');
    need(peak(C.audio,abs(c.entry),abs(c.end))===0,'invented answer in call-only');
    for(const [k,s] of [['a',A],['b',B]]){
     for(const n of c[k]){
      const scheduled=s.rows.find(r=>Math.abs(r.start-(.1+abs(n[0])/1000))<1e-8&&Math.abs(r.hz-f(n[2]))<.0001);
      need(scheduled&&Math.abs(scheduled.stop-(.1+abs(n[0]+n[1])/1000))<1e-8,'literal note clock drift');
     }
    }
    const firstA=power(A.audio,abs(c.entry)+24,abs(c.entry)+139,f(c.a[0][2])),
          firstB=power(B.audio,abs(c.entry)+24,abs(c.entry)+139,f(c.b[0][2])),
          between=diff(A.audio,B.audio,abs(c.entry),abs(c.end));
    need(firstA>.01&&firstB>.01&&between>.01,'assigned replies not independently present');
    out.push({case:c.id,sharedCallResidual:0,reservedSilence:0,callOnlyAnswerPeak:0,firstA,firstB,independentReplyDifference:between,
     nodes:[C.rows.length,A.rows.length,B.rows.length],physical:false});
   }
   return {sampleRate:rate,out};
  },cues);
  assert.deepEqual(err,[]);assert.deepEqual(ext,[]);
  console.log(JSON.stringify({engine,version:browser.version(),model:getSha(modules[0]),audio:getSha(modules[1]),...data}));
 }finally{await browser?.close();await new Promise(r=>srv.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
