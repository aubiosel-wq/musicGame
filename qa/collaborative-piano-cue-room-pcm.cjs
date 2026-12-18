const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',root=path.resolve(__dirname,'../src');
const permitted=['collaborative-piano-cue-room-model.js','collaborative-piano-cue-room-audio.js'];
const original={
 guide:{seconds:6.5,returnGrid:'grid:6',returnOffset:175,w:[[1675,2675,3275,4275,5425],[1450,2450,3175,4175,5250]],chords:[[57,60],[53,59],[52,55]]},
 transfer:{seconds:5.66,returnGrid:'grid:7',returnOffset:90,w:[[1630,2730,3480,4360,5120],[1460,2560,3110,3990,4740]],chords:[[50,53],[52,58],[57,60]]}
};
(async()=>{
 const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
 const observations=[];
 try{
  for(const [id,f] of Object.entries(original))for(const [i,take] of ['a','b'].entries()){
   const p=await browser.newPage();
   try{
    await p.route('http://cue-room.test/**',async r=>{
     const name=new URL(r.request().url()).pathname.slice(1);
     if(!name)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Fixed role timings</title>'});
     if(permitted.includes(name))return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(root,name),'utf8')});
     return r.abort();
    });
    await p.goto('http://cue-room.test/');
    const row=await p.evaluate(async ({id,f,i,take})=>{
     const {CASES,newDraft,put,grade,auditionPlan}=await import('/collaborative-piano-cue-room-model.js');
     const {renderCollaborativePiano}=await import('/collaborative-piano-cue-room-audio.js');
     const c=CASES[id],sr=48000,O=window.OfflineAudioContext||window.webkitOfflineAudioContext;
     const edge=(d,panel,edge,anchor,offsetMs)=>put(c,d,{kind:'edge',panel,edge,anchor,offsetMs});
     let a=newDraft(c);
     for(const e of [
      ['return','start','v3:on',0],['carry','start','v4:off',175],['carry','end','v5:on',225],
      ['close','start','v7:on',0],['close','end','v7:off',0]
     ])a=edge(a,...e);
     for(const [i,panel] of ['return','carry','close'].entries())for(const slot of [0,1])
      a=put(c,a,{kind:'pitch',panel,slot,midi:f.chords[i][slot]});
     const clock=edge(a,'return','start',f.returnGrid,f.returnOffset);
     const waiting=edge(a,'carry','start','v5:on',0);
     const play=(d,part)=>auditionPlan(c,d,{take,part});
     const V=play(a,'voice'),Vwrong=play(waiting,'voice'),G=play(a,'piano'),W=play(waiting,'piano');
     const role=G.events.filter(n=>n.role==='carry'),close=G.events.filter(n=>n.role==='close');
     const [land,release,pickup,closeOn,closeOff]=f.w[i];
     async function buffer(plan){
      const o=new O(1,Math.round(plan.seconds*sr)+192,sr);renderCollaborativePiano(o,plan,0);return (await o.startRendering()).getChannelData(0);
     }
     function peak(a,x,y){
      let result=0;for(let n=Math.ceil(x*sr/1000);n<Math.floor(y*sr/1000);n++)result=Math.max(result,Math.abs(a[n]));return result;
     }
     const v=await buffer(V),v2=await buffer(Vwrong),p=await buffer(G),p2=await buffer(W);
     let voiceResidual=0;for(let n=0;n<v.length;n++)voiceResidual=Math.max(voiceResidual,Math.abs(v[n]-v2[n]));
     const normal=grade(c,a),rough=grade(c,clock),wait=grade(c,waiting);
     return {id,take,duration:G.seconds,voiceCount:V.events.length,sourceSamePlan:JSON.stringify(V)===JSON.stringify(Vwrong),voiceResidual,
      exactRoles:G.events.filter(n=>n.role==='return').every(n=>n.startMs===land)&&
       role.length===3&&role.every(n=>n.startMs===release+175&&n.endMs===pickup+225)&&
       close.length===3&&close.every(n=>n.startMs===closeOn&&n.endMs===closeOff),
      prePickup:peak(p,pickup-120,pickup-38),waitingPrePickup:peak(p2,pickup-120,pickup-38),
      afterPickup:peak(p,pickup+42,pickup+104),afterSharedEnd:peak(p,closeOff+4,f.seconds*1000),
      accepted:normal.pass,absoluteA:rough.rows[0].checks.returnTogether,absoluteB:rough.rows[1].checks.returnTogether,
      rejectedWaiting:!wait.pass&&!wait.checks.carryThroughPickup,keptCount:G.events.length===W.events.length};
    },{id,f,i,take});
    assert.equal(row.duration,f.seconds);assert.equal(row.voiceCount,7);
    assert.ok(row.sourceSamePlan&&row.voiceResidual<8e-8&&row.exactRoles);
    assert.ok(row.prePickup>.015&&row.waitingPrePickup===0&&row.afterPickup>.015&&row.afterSharedEnd===0,JSON.stringify(row));
    assert.ok(row.accepted&&row.absoluteA&&!row.absoluteB&&row.rejectedWaiting&&row.keptCount);
    observations.push(row);
   }finally{await p.close();}
  }
  console.log(JSON.stringify({engine,version:browser.version(),observations}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
