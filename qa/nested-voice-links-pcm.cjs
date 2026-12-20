'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||45006);
const base='http://127.0.0.1:'+port,frames=318720,chunk=8192,preroll=100;
const keys=['g-all','g-upper','g-bass','g-foil','t-all','t-upper','t-bass','t-foil'];
const frame=ms=>Math.round((preroll+ms)*48);
const models={
 g:{tick:240,upper:[[0,3,69],[3,8,67],[8,10,65],[10,11,67],[11,12,65],[12,16,64],[16,22,62]],
  bass:[[0,2,50],[2,3,50],[3,5,52],[5,8,50],[8,11,50],[11,13,53],[13,16,50],[16,22,50]]},
 t:{tick:270,upper:[[1,4,57],[4,7,59],[7,9,59],[9,12,61],[12,13,59],[13,15,61],[15,18,62],[18,22,64]],
  bass:[[0,3,45],[3,5,42],[5,9,45],[9,13,45],[13,16,44],[16,18,45],[18,22,45]]},
};
const value=(b,i)=>b.readFloatLE(i*4);
function rms(b,s,z){
 let sum=0;for(let i=frame(s);i<frame(z);i++)sum+=value(b,i)**2;
 return Math.sqrt(sum/(frame(z)-frame(s)));
}
function differences(all,upper,bass,foil,ms){
 let mix=0, wrong=0;
 for(let i=frame(0);i<frame(ms);i++){
  mix=Math.max(mix,Math.abs(value(all,i)-value(upper,i)-value(bass,i)));
  wrong=Math.max(wrong,Math.abs(value(all,i)-value(foil,i)));
 }
 return {mix,wrong};
}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage(),data=new Map(),sizes=new Map();
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.goto(base+'/portable-save.html');
  await p.exposeBinding('copyNestedAudio',({page,frame:caller},key,at,b64)=>{
   a.ok(page===p&&caller===p.mainFrame()&&keys.includes(key));a.ok(at>=0&&at<frames&&at%chunk===0);
   a.equal(at,sizes.get(key)||0);
   const n=Math.min(chunk,frames-at),b=Buffer.from(b64,'base64');a.equal(b.length,n*4);
   for(let i=0;i<n;i++)a.ok(Number.isFinite(b.readFloatLE(i*4)));
   if(!data.has(key))data.set(key,Buffer.alloc(frames*4));b.copy(data.get(key),at*4);sizes.set(key,at+n);
  });
  const result=await p.evaluate(async({frames,chunk,preroll})=>{
   const {emptyDraft,update,auditionPlan,grade}=await import('/src/nested-voice-links-model.js');
   const {renderNestedVoiceLinks}=await import('/src/nested-voice-links-audio.js');
   const Native=window.OfflineAudioContext||window.webkitOfflineAudioContext;
   if(!Native)throw Error('No native offline audio');
   const result={},f=t=>Math.round(t*48000);
   for(const [short,id,pins,upper,bass,direction,bassBranch] of [
    ['g','guide',['u0','u2','u6'],['u0','u1','u2'],['b0','b2','b3'],'fall','first'],
    ['t','transfer',['u0','u3','u7'],['u0','u1','u3'],['b3','b4','b5'],'rise','second'],
   ]){
    const add=(d,type,parts)=>update(id,d,{type,...parts});
    let d=add(emptyDraft(id),'direction',{value:direction});
    for(let i=0;i<3;i++){
     d=add(d,'parent',{index:i,value:pins[i]});
     d=add(d,'pin',{lane:'upper',index:i,value:upper[i]});
     d=add(d,'pin',{lane:'bass',index:i,value:bass[i]});
    }
    d=add(d,'branch',{lane:'upper',value:'first'});d=add(d,'branch',{lane:'bass',value:bassBranch});
    const wrong=add(d,'branch',{lane:'bass',value:bassBranch==='first'?'second':'first'});
    if(!grade(id,d)?.passed||grade(id,wrong)?.passed||!grade(id,wrong)?.links?.bass?.motion)throw Error('Invalid positive/negative plans');
    for(const mode of ['all','upper','bass','foil']){
     const key=short+'-'+mode, scope=mode==='foil'?'all':mode, plan=auditionPlan(id,mode==='foil'?wrong:d,scope);
     const ctx=new Native(1,frames,48000),ledger=[];
     const adapter={destination:ctx.destination,createGain:()=>ctx.createGain(),createOscillator(){
      const n=ctx.createOscillator(),on=n.start.bind(n),off=n.stop.bind(n),pitch=n.frequency.setValueAtTime.bind(n.frequency), l={on:[],off:[],frequency:[]};
      ledger.push(l);
      n.frequency.setValueAtTime=(hz,when)=>{const actual=pitch(hz,when);l.frequency.push([hz,f(when)]);return actual;};
      n.start=when=>{on(when);l.on.push(f(when));l.wave=n.type;};
      n.stop=when=>{off(when);l.off.push(f(when));};return n;
     }};
     renderNestedVoiceLinks(adapter,plan,preroll/1000);
     const buffer=await ctx.startRendering();
     if(buffer.sampleRate!==48000||buffer.length!==frames||buffer.numberOfChannels!==1)throw Error('Invalid native output');
     for(let at=0;at<frames;at+=chunk){
      const samples=new Float32Array(Math.min(chunk,frames-at));samples.fill(NaN);buffer.copyFromChannel(samples,0,at);
      const bytes=new Uint8Array(samples.buffer);let out='';
      for(let i=0;i<bytes.length;i+=4096)out+=String.fromCharCode(...bytes.subarray(i,i+4096));
      await window.copyNestedAudio(key,at,btoa(out));
     }
     result[key]={ledger,scope};
    }
   }
   return result;
  },{frames,chunk,preroll});
  for(const key of keys){
   a.equal(sizes.get(key),frames);
   const [id]=key.split('-'),m=models[id], row=result[key];
   const voices=row.scope==='all'?['upper','bass']:[row.scope];
   const expected=voices.flatMap(q=>m[q].map(([s,e,n])=>
    [frame(s*m.tick),frame(e*m.tick),440*2**((n-69)/12),q==='upper'?'triangle':'sine'])).sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
   const actual=row.ledger.map(o=>{
    a.equal(o.on.length,1);a.equal(o.off.length,1);a.equal(o.frequency.length,1);
    a.equal(o.on[0],o.frequency[0][1]);
    return [o.on[0],o.off[0],o.frequency[0][0],o.wave];
   }).sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
   a.deepEqual(actual,expected);
  }
  a.equal(rms(data.get('t-upper'),20,240),0);
  a.ok(rms(data.get('t-bass'),20,240)>.01);
  a.ok(rms(data.get('g-upper'),780,900)>.02);
  a.ok(rms(data.get('t-upper'),360,440)>.02);
  a.equal(rms(data.get('g-all'),5290,5700),0);
  a.equal(rms(data.get('t-all'),5960,6440),0);
  const diffs=['g','t'].map(id=>differences(...['all','upper','bass','foil'].map(k=>data.get(id+'-'+k)),24*models[id].tick));
  for(const x of diffs){a.ok(x.mix<=2**-21);a.ok(x.wrong<=2**-22);}
  console.log(JSON.stringify({engine,actual48000:true,schedules:8,sourceNotesPerCase:15,exactOscillatorClocks:true,unchangedBranchFoil:diffs,hardware:false}));
 }finally{if(browser)await browser.close();srv.kill();}
})().catch(err=>{console.error(err);process.exitCode=1;});
