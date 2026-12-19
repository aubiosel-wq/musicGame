// Native 48 kHz stereo carrier evidence; not a prediction of a real string section.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{createServer}=require('node:http'),
 {readFile}=require('node:fs/promises'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',base=process.env.QA_TREE||resolve(__dirname,'..');
const allowed=['violin-divisi-studio-model.js','violin-divisi-studio-audio.js'];
(async()=>{
 const s=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname.replace(/^\/(?:src\/)?/,'');
  if(path===''){res.setHeader('Content-Type','text/html');res.end('<meta charset=utf-8>violin desks');return;}
  if(!allowed.includes(path)){res.writeHead(404).end();return;}
  try{const a=await readFile(resolve(base,'src',path));res.setHeader('Content-Type','text/javascript');res.end(a);}catch{res.writeHead(404).end();}
 });
 await new Promise(r=>s.listen(0,'127.0.0.1',r));let b;
 try{
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const p=await b.newPage();await p.goto('http://127.0.0.1:'+s.address().port+'/');
  const result=await p.evaluate(async()=>{
   const {emptyDraft,update,grade,auditionPlan}=await import('/violin-divisi-studio-model.js');
   const {renderViolinDivisi}=await import('/violin-divisi-studio-audio.js');
   const C=window.OfflineAudioContext||window.webkitOfflineAudioContext,rate=48000,origin=.08,desks=['p1','p2','p3','p4'];
   function construct(id,span='valid'){
    let d=emptyDraft(id);
    for(const take of ['a','b'])for(const slot of [0,1]){
     const bad=(id==='transfer'&&take==='a'&&slot===0),
      method=bad&&span==='valid'?'blocked':take==='a'?'double':'divisi';
     d=update(id,d,{kind:'method',take,slot,value:method});
     if(method!=='blocked')for(let i=0;i<4;i++){
      d=update(id,d,{kind:'assign',take,slot,player:desks[i],value:method==='double'?'both':i%2?'high':'low'});
     }
    }
    return d;
   }
   const unsigned=p=>Array.from(new Set(p.events.map(e=>[e.midi,e.atMs,e.durationMs].join('/')))).sort();
   async function render(plan,filter=null){
    const ctx=new C(2,Math.ceil((origin+plan.durationMs/1000+.10)*rate),rate);
    renderViolinDivisi(ctx,filter?{...plan,events:plan.events.filter(filter)}:plan,origin);
    const out=await ctx.startRendering();return [out.getChannelData(0),out.getChannelData(1)];
   }
   const peak=(audio,from,to)=>Math.max(...audio.map(ch=>{
    let m=0;for(let i=Math.ceil(from*rate);i<Math.floor(to*rate);i++)m=Math.max(m,Math.abs(ch[i]));return m;
   }));
   const rms=(ch,from,to)=>{let e=0,i=Math.ceil(from*rate),z=Math.floor(to*rate);for(let k=i;k<z;k++)e+=ch[k]**2;return Math.sqrt(e/(z-i));};
   const note=(ch,m,from,to)=>{
    let x=0,y=0;const i=Math.ceil(from*rate),n=Math.floor(to*rate)-i,hz=440*2**((m-69)/12);
    for(let t=0;t<n;t++){const a=2*Math.PI*hz*(t+i)/rate,w=.5-.5*Math.cos(2*Math.PI*t/(n-1));x+=w*ch[t+i]*Math.cos(a);y+=w*ch[t+i]*Math.sin(a);}
    return 2*Math.hypot(x,y)/n;
   };
   const guide=construct('guide'),transfer=construct('transfer'),bad=construct('transfer','illegal');
   const gu=['fixed','a','b'].map(m=>auditionPlan('guide',m,guide));
   const tr=['fixed','a','b'].map(m=>auditionPlan('transfer',m,transfer)),invalid=auditionPlan('transfer','a',bad);
   const [vf,va,vb,ta,tb,ti,soleLeft,innerLeft,innerRight,soleRight]=await Promise.all(
    [gu[0],gu[1],gu[2],tr[1],tr[2],invalid].map(p=>render(p)).concat([
     render(gu[1],e=>e.player==='p1'),render(gu[1],e=>e.player==='p2'),
     render(gu[1],e=>e.player==='p3'),render(gu[1],e=>e.player==='p4')]));
   return {rate,flags:[grade('guide',guide).pass,grade('transfer',transfer).pass,grade('transfer',bad).pass],
    guide:gu.map(p=>({events:p.events.length,signature:unsigned(p)})),
    transfer:tr.map(p=>({events:p.events.length,signature:unsigned(p)})),invalid:{events:invalid.events.length,signature:unsigned(invalid)},
    pcm:{guideAmps:[vf,va,vb].map(p=>[note(p[0],55,.22,.77),note(p[0],62,.22,.77)]),
     guideGap:Math.max(...[vf,va,vb].map(p=>peak(p,.99,1.14))),blockedA:peak(ta,.14,.93),blockedIllegal:peak(ti,.14,.93),
     heldoutB:peak(tb,.14,.93),laterA:peak(ta,1.30,1.82),laterIllegal:peak(ti,1.30,1.82),
     heldoutFundamentals:[note(tb[0],62,.2,.79),note(tb[0],66,.2,.79),note(ta[0],64,1.33,1.88),note(ta[0],69,1.33,1.88)],
     pans:[soleLeft,innerLeft,innerRight,soleRight].map(x=>[rms(x[0],.18,.77),rms(x[1],.18,.77)])}};
  });
  A.equal(result.rate,48000);A.deepEqual(result.flags,[true,true,false]);
  A.deepEqual(result.guide.map(x=>x.events),[4,16,8]);A.deepEqual(result.transfer.map(x=>x.events),[4,8,8]);
  A.deepEqual(result.guide[0].signature,result.guide[1].signature);A.deepEqual(result.guide[0].signature,result.guide[2].signature);
  A.deepEqual(result.transfer[0].signature,result.transfer[2].signature);
  A.deepEqual(result.invalid,result.transfer[1]);
  A.deepEqual(result.transfer[1].signature,['64/1150/850','69/1150/850']);
  const v=result.pcm;
  A.ok(v.guideAmps.every(x=>x.every(p=>p>.003)),JSON.stringify(v));
  for(const k of ['guideGap','blockedA','blockedIllegal'])A.ok(v[k]<1e-8,JSON.stringify(v));
  for(const k of ['heldoutB','laterA','laterIllegal'])A.ok(v[k]>.008,JSON.stringify(v));
  A.ok(v.heldoutFundamentals.every(x=>x>.003),JSON.stringify(v));
  const ratios=v.pans.map(([l,r])=>l/r);
  A.ok(ratios[0]>ratios[1]&&ratios[1]>1.1&&ratios[2]<1/1.1&&ratios[3]<ratios[2],JSON.stringify(v));
  console.log(JSON.stringify({engine,version:b.version(),result}));
 }finally{await b?.close();s.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
