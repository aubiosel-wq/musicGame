'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'), originMs=100, port=Number(process.env.QA_PORT||44994);
const engine=process.env.QA_BROWSER||'chromium', base='http://127.0.0.1:'+port, frames=169440, size=8192;
const cases=['guide-ref','guide-normal','guide-unstable','guide-copy','transfer-normal','transfer-enh','transfer-tie'];
const at=ms=>(originMs+ms)*48;
function rms(buf,from,to){
 let sum=0;
 for(let i=at(from);i<at(to);i++)sum+=buf.readFloatLE(4*i)**2;
 return Math.sqrt(sum/(at(to)-at(from)));
}
function peakDiff(a,b,from,to){
 let m=0;
 for(let i=at(from);i<at(to);i++)m=Math.max(m,Math.abs(a.readFloatLE(i*4)-b.readFloatLE(i*4)));
 return m;
}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
 let browser;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage(), raw=new Map(), cursors=new Map();
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.goto(base+'/portable-save.html');
  await p.exposeBinding('tromboneSeamCopy',({page,frame},key,i,enc)=>{
   a.ok(page===p&&frame===p.mainFrame()&&cases.includes(key));a.equal(i,cursors.get(key)||0);
   a.ok(i>=0&&i<frames&&i%size===0);
   const b=Buffer.from(enc,'base64'), length=Math.min(size,frames-i);
   a.equal(b.length,length*4); for(let j=0;j<length;j++)a.ok(Number.isFinite(b.readFloatLE(j*4)));
   if(!raw.has(key))raw.set(key,Buffer.alloc(frames*4));
   b.copy(raw.get(key),i*4);cursors.set(key,i+length);
  });
  const report=await p.evaluate(async({originMs,frames,size})=>{
   const {emptyDraft,update,auditionPlan}=await import('/src/trombone-clef-seam-model.js');
   const {renderTromboneClefSeam}=await import('/src/trombone-clef-seam-audio.js');
   const AC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
   if(!AC)throw Error('Native offline missing');
   const a0=[[11,0],[7,0]], t0=[[6,0],[10,0]], gpipe=[[1,5],[1,5]], tpipe=[[6,6],[6,6]];
   const rows=[
    ['guide-ref','guide','reference',a0,gpipe,'tie'],
    ['guide-normal','guide','instrument',a0,gpipe,'tie'],
    ['guide-unstable','guide','instrument',a0,[[1,5],[4,6]],'tie'],
    ['guide-copy','guide','written',[[11,0],[11,0]],gpipe,'tie'],
    ['transfer-normal','transfer','written',t0,tpipe,'attack'],
    ['transfer-enh','transfer','written',[[6,0],[9,1]],tpipe,'attack'],
    ['transfer-tie','transfer','written',t0,tpipe,'tie'],
   ];
   const result={}, f=t=>Math.round(t*48000);
   for(const [key,id,scope,staff,pipe,join] of rows){
    let d=emptyDraft(id);
    for(let i=0;i<2;i++){
     d=update(id,d,{type:'staff',slot:i,staff:staff[i][0],alter:staff[i][1]});
     d=update(id,d,{type:'slide',slot:i,position:pipe[i][0],partial:pipe[i][1]});
    }
    d=update(id,d,{type:'join',value:join});
    const plan=auditionPlan(id,d,scope);
    const native=new AC(1,frames,48000),h=[],amps=[];
    const wrapper={
     get destination(){return native.destination;},
     createGain(){
      const n=native.createGain(),rows=[];
      for(const k of ['setValueAtTime','linearRampToValueAtTime']){
       const orig=n.gain[k].bind(n.gain);n.gain[k]=(value,when)=>{rows.push([k,value,f(when)]);return orig(value,when);};
      }
      amps.push(rows);return n;
     },
     createOscillator(){
      const n=native.createOscillator(),row=[],start=n.start.bind(n),stop=n.stop.bind(n),freq=n.frequency.setValueAtTime.bind(n.frequency);
      n.frequency.setValueAtTime=(v,t)=>{row.push(['freq',v,f(t)]);return freq(v,t);};
      n.start=t=>{row.push(['start',f(t)]);return start(t);};
      n.stop=t=>{row.push(['stop',f(t)]);return stop(t);};
      h.push(row);return n;
     },
    };
    renderTromboneClefSeam(wrapper,plan,originMs/1000);
    const pcm=await native.startRendering();
    if(pcm.sampleRate!==48000||pcm.length!==frames||pcm.numberOfChannels!==1)throw Error('Bad native buffer');
    for(let i=0;i<frames;i+=size){
     const sample=new Float32Array(Math.min(size,frames-i));sample.fill(NaN);
     pcm.copyFromChannel(sample,0,i);
     const bytes=new Uint8Array(sample.buffer);let out='';
     for(let k=0;k<bytes.length;k+=4096)out+=String.fromCharCode(...bytes.subarray(k,k+4096));
     await window.tromboneSeamCopy(key,i,btoa(out));
    }
    result[key]={h,amps,state:plan.state};
   }
   return result;
  },{originMs,frames,size});
  for(const key of cases)a.equal(cursors.get(key),frames);
  const exponent=m=>440*2**((m-69)/12);
  const grid={
   guide:[[0,480,50],[480,960,57],[2400,2880,65],[2880,3360,57]],
   transfer:[[0,550,64],[550,825,55],[2200,2750,55],[2750,3300,60]],
  };
  function exact(key, center) {
   const plan=report[key], side=key.startsWith('guide')?'guide':'transfer';
   const rows=[...grid[side],...center].sort((a,b)=>a[0]-b[0]);
   a.equal(plan.amps.length,rows.length+1);
   a.deepEqual(plan.h,rows.map(([s,e,m])=>[['freq',exponent(m),at(s)],['start',at(s)],['stop',at(e)]]));
   const seam=side==='guide'?1920:1650;
   for(let j=0;j<rows.length;j++){
    const [x,y]=rows[j];
    if(x<seam&&y>seam){
     a.ok(!plan.amps[j+1].some(z=>z[2]===at(seam)));
     a.equal(plan.amps[j+1].length,4);
    }
   }
  }
  exact('guide-ref',[[1440,2400,62]]); exact('guide-normal',[[1440,2400,62]]);
  exact('guide-unstable',[[1440,1920,62],[1920,2400,62]]);
  exact('guide-copy',[[1440,1920,62],[1920,2400,69]]);
  exact('transfer-normal',[[1100,1650,60],[1650,2200,60]]);
  exact('transfer-enh',[[1100,1650,60],[1650,2200,60]]);
  exact('transfer-tie',[[1100,2200,60]]);
  a.equal(report['guide-unstable'].state,'invalid-tie');
  a.equal(report['guide-copy'].state,'invalid-tie');
  const gFull=rms(raw.get('guide-normal'),1918,1922),gBroken=rms(raw.get('guide-unstable'),1918,1922);
  const tFresh=rms(raw.get('transfer-normal'),1648,1652),tForged=rms(raw.get('transfer-tie'),1648,1652);
  a.ok(gFull>.04 && gFull>4*gBroken,JSON.stringify({gFull,gBroken}));
  a.ok(tForged>.04 && tForged>4*tFresh,JSON.stringify({tForged,tFresh}));
  const delta=peakDiff(raw.get('transfer-normal'),raw.get('transfer-enh'),0,3300);
  a.ok(delta<=2**-22,'Same authored sound discrepancy '+delta);
  for(const key of cases){
   const g=key.startsWith('guide'), src=raw.get(key);
   a.ok(rms(src,20,60)>.02);
   a.equal(rms(src,g?1000:875,g?1100:975),0);
  }
  console.log(JSON.stringify({engine,raw48000:true,count:cases.length,actualGuideOneVsTwo:[gFull,gBroken],actualTransferTwoVsOne:[tFresh,tForged],enharmonicResidual:delta,unit:'normalized RMS',hardware:false}));
 }finally{if(browser)await browser.close();srv.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
