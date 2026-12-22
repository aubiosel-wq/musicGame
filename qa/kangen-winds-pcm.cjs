'use strict';
// Optional production audio check: node qa/kangen-winds-pcm.cjs
// Requires an existing Playwright browser; uses only loopback and in-memory PCM, writes no artifacts.
// QA_TREE can name an exact source/build root, QA_BROWSER=webkit, or BROWSER_EXECUTABLE for Chromium.
// Expected schedules are independent original classroom fixture values, not a historical source.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{createServer}=require('node:http'),{once}=require('node:events'),{createHash}=require('node:crypto');
const installed=require('playwright');
const entries=new Set(['kangen-winds-audio.js','kangen-winds-model.js']);
const browserName=process.env.QA_BROWSER||'chromium',base=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
assert.ok(['chromium','webkit'].includes(browserName),'QA_BROWSER must be chromium or webkit');
const folder=path.basename(base)==='src'?base:path.join(base,'src');
const SIGNED_CASES={
 guide:{sign:'guide',step:.44,ticks:18,use:['A','C','B'],join:[6,8],gap:[10.5,11.5],breath:11,sustain:3,tones:[188.6,278.2,421.3],
  flute:[[0,1.5,74],[1.5,3,76],[3,4.5,72],[4.5,6,74],[6,7.5,76],[7.5,8.5,77],[8.5,10,76],[10,11,74],[11,12.5,72],[12.5,14,74],[14,16,72],[16,18,71]],
  reed:[[6,7.5,64],[7.5,9,65],[9,10.5,64],[11.5,12.5,62],[12.5,14,64],[14,15,62],[15,16,60]]},
 transfer:{sign:'transfer',step:.39,ticks:20,use:['B','A','C'],join:[9,7],gap:[13,14.5],breath:14,sustain:4.5,tones:[211.5,304.6,498.7],
  flute:[[0,2,79],[2,3.5,77],[3.5,5,81],[5,6.5,77],[6.5,8,74],[8,9,76],[9,10,77],[10,11.5,76],[11.5,13.5,74],[13.5,14.5,76],[14.5,16,74],[16,17,72],[17,18.5,74],[18.5,20,72]],
  reed:[[9,10.5,65],[10.5,12,64],[12,13,62],[14.5,15.5,64],[15.5,16.5,62],[16.5,17.5,60],[17.5,18,62]]},
};
(async()=>{
 const s=createServer(async(q,r)=>{
  const url=new URL(q.url,'http://127.0.0.1'),p=url.pathname.slice(1);
  if(q.method!=='GET')return r.writeHead(405).end();
  if(!p)return r.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Independent native listening-room PCM</title>');
  if(!entries.has(p))return r.writeHead(404).end();
  try{const b=await fs.readFile(path.join(folder,p));r.writeHead(200,{'content-type':'text/javascript'}).end(b);}catch{r.writeHead(404).end();}
 });
 s.listen(0,'127.0.0.1');await once(s,'listening');let browser;
 try{
  browser=await installed[browserName].launch(browserName==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{executablePath:process.env.BROWSER_EXECUTABLE||undefined});
  const p=await browser.newPage(),root='http://127.0.0.1:'+s.address().port,blocked=[],requests=[];
  p.on('request',r=>requests.push(r.url()));
  await p.route(/^https?:\/\//,r=>{if(r.request().url().startsWith(root+'/'))return r.continue();blocked.push(r.request().url());return r.abort();});
  await p.goto(root+'/');
  const phases=await p.evaluate(async design=>{
   const {renderKangen}=await import('/kangen-winds-audio.js');
   const sr=48000, origin=.047, tail=.077, roles=['flute','reed','cluster'];
   const require=(yes,label,extra)=>{if(!yes)throw Error(label+(extra===undefined?'':': '+JSON.stringify(extra)));};
   const equal=(a,b,label)=>require(JSON.stringify(a)===JSON.stringify(b),label,[a,b]);
   const near=(a,b,t,label)=>require(Math.abs(a-b)<=t,label,[a,b,t]);
   const {ROUNDS,blindMeta,grade,referencePlan,comparisonPlan}=await import('/kangen-winds-model.js');
   const pitch=n=>440*2**((n-69)/12),strict=(yes,m)=>require(yes,m);
   const chosen=Object.values(design).map(d=>{
  const r=ROUNDS[d.sign],meta=blindMeta(r),[opening,joining,sustaining]=d.use;
  strict(Object.keys(meta).sort().join(',')==='seconds,stations,step,ticks','blind metadata exposes a source field');
  strict(meta.ticks===d.ticks&&meta.step===d.step&&meta.seconds===d.ticks*d.step&&meta.stations.join('')==='ABC','general metrical ruler mismatch');
  const pass={opening,joining,sustaining,entryTick:d.join[0],breathTick:d.breath};
  const foil={...pass,entryTick:d.join[1]};
  strict(grade(r,pass).pass&&!grade(r,foil).pass&&grade(r,foil).issues.join(',')==='entry-window','same-count authored foil must only fail entry timing');
  strict(!comparisonPlan(r,{entryTick:d.ticks-.5})&&!comparisonPlan(r,{entryTick:-.1}),'invalid foil must fail, not truncate');
  const expected={starts:d.join.map(t=>t*d.step),gap:d.gap.map(t=>t*d.step),motionIsTranslation:true,requireFocus:true,minimumSupport:3,
   fixed:{
    flute:d.flute.map(([a,b,m])=>[a*d.step,b*d.step,pitch(m),.13,opening]),
    reed:d.reed.map(([a,b,m])=>[a*d.step,b*d.step,pitch(m),.13,joining]),
    cluster:d.tones.map(f=>[d.sustain*d.step,d.ticks*d.step,f,.041,sustaining]),
   },
   focusFactors:{flute:.84,reed:1.38,cluster:.84},live:{at:d.join[0]*d.step+.15,station:joining, factors:{flute:.73,reed:1.17,cluster:.73}}};
  return {slug:d.sign,truth:referencePlan(r),wrong:comparisonPlan(r,foil),focus:referencePlan(r,{focus:joining}),expected};
 });
   const one=(p,k)=>({seconds:p.seconds,events:p.events.filter(e=>e.voice===k)}),n=(p,k)=>one(p,k).events.length,
    ids=p=>p.events.filter(e=>e.level>0).map(e=>[e.voice,e.station,e.start,e.end,e.hz,e.level]),
    muteSafe=p=>p.events.map(e=>[e.voice,e.start,e.end,e.hz]),
    onset=(p,v)=>Math.min(...one(p,v).events.filter(e=>e.level>0).map(e=>e.start));
   async function render(plan){
    const ctx=new OfflineAudioContext(2,Math.ceil(sr*(origin+plan.seconds+tail)),sr),graph=renderKangen(ctx,plan,origin);
    const b=await ctx.startRendering();graph.release();
    return [b.getChannelData(0),b.getChannelData(1)];
   }
   async function renderLiveFocus(plan,at,station){
    const ctx=new OfflineAudioContext(2,Math.ceil(sr*(origin+plan.seconds+tail)),sr);
    const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
    const native={starts:0,stops:0};let before,after,change,b;
    OscillatorNode.prototype.start=function(){if(this.context===ctx)native.starts++;return start.apply(this,arguments);};
    OscillatorNode.prototype.stop=function(){if(this.context===ctx)native.stops++;return stop.apply(this,arguments);};
    try{
     const graph=renderKangen(ctx,plan,origin),suspended=ctx.suspend(origin+at),rendering=ctx.startRendering();
     await suspended;before={...native};change=ctx.currentTime;graph.focus(station);after={...native};
     await ctx.resume();b=await rendering;graph.release();
    }finally{OscillatorNode.prototype.start=start;OscillatorNode.prototype.stop=stop;}
    return {pcm:[b.getChannelData(0),b.getChannelData(1)],change,before,after};
   }
   const ri=x=>Math.round((origin+x)*sr);
   const peak=(buf,l=0,r=buf[0].length)=>{
    let val=0;
    for(let k=0;k<2;k++)for(let i=Math.max(0,l);i<Math.min(buf[k].length,r);i++)val=Math.max(val,Math.abs(buf[k][i]));
    return val;
   };
   function delta(a,b){
    let max=0,s=0,n=0;
    for(let k=0;k<2;k++)for(let i=0;i<a[k].length;i++){const x=a[k][i]-b[k][i];max=Math.max(max,Math.abs(x));s+=x*x;n++;}
    return [max,Math.sqrt(s/n)];
   }
   function mixDifference(a,stems){
    let max=0,s=0,n=0;
    for(let k=0;k<2;k++)for(let i=0;i<a[k].length;i++){
     const diff=stems.reduce((x,b)=>x-b[k][i],a[k][i]);max=Math.max(max,Math.abs(diff));s+=diff*diff;n++;
    }
    return [max,Math.sqrt(s/n)];
   }
   function rms(a){
    let s=0;
    for(let k=0;k<2;k++)for(const x of a[k])s+=x*x;
    return Math.sqrt(s/(a.length*a[0].length));
   }
   function panningPair(a,k){
    const f=Math.tan((k+1)*Math.PI/4);let m=0;
    for(let i=0;i<a[0].length;i++)m=Math.max(m,Math.abs(a[1][i]-f*a[0][i]));
    return m;
   }
   const pans=new Map([['A',-.27],['B',0],['C',.27]]);
   function checkPlan(c){
    const {truth,wrong,focus,expected}=c;
    near(truth.seconds,wrong.seconds,1e-10,'same scene duration in truth and foil');
    for(const role of roles)require(n(truth,role)>0&&n(wrong,role)>0,'three nonempty isolated roles',role);
    for(const role of ['flute','cluster'])equal(ids(one(truth,role)),ids(one(wrong,role)),role+' remains unchanged');
    near(onset(truth,'reed'),expected.starts[0],1e-9,'signed true reed entrance');
    near(onset(wrong,'reed'),expected.starts[1],1e-9,'signed wrong reed entrance');
    require(Math.abs(onset(truth,'reed')-onset(wrong,'reed'))>.03,'foil audibly changes only time');
    require(onset(truth,'flute')<onset(truth,'reed'),'flute sounds before reed');
    if(expected.fixed)for(const role of roles){
     const picked=one(truth,role).events.map(e=>[e.start,e.end,e.hz,e.level,e.station]);
     equal(picked,expected.fixed[role],role+' signed note schedule');
    }
    const reedA=one(truth,'reed').events, reedB=one(wrong,'reed').events;
    require(reedA.length===reedB.length,'matched reed note counts');
    const d=onset(wrong,'reed')-onset(truth,'reed');
    for(let j=0;j<reedA.length;j++){
     const x=reedA[j],y=reedB[j];equal([x.hz,x.level,x.station],[y.hz,y.level,y.station],'foil keeps pitch/intensity/placement');
     near(x.end-x.start,y.end-y.start,1e-8,'foil preserves written sound duration per reed note');
     if(expected.motionIsTranslation){near(y.start-x.start,d,1e-8,'reed starts translated by signed constant');near(y.end-x.end,d,1e-8,'reed stops translated by same constant');}
    }
    const before=onset(truth,'reed')-.02,after=onset(truth,'reed')+.02,
     supportAcross=one(truth,'cluster').events.filter(e=>e.start<=before&&e.end>=after);
    require(new Set(supportAcross.map(e=>e.hz)).size>=expected.minimumSupport,'underlay is simultaneous diverse pitches at reed cue, not a single tone');
    if(focus){
     near(focus.seconds,truth.seconds,1e-10,'focus retains fixed window and clock');
     equal(muteSafe(focus),muteSafe(truth),'focus does not repitch, retime, reframe or substitute voice identities');
     require(JSON.stringify(ids(truth))!==JSON.stringify(ids(focus)),'focus changes actual station or nonzero gain');
    }else require(!expected.requireFocus,'required focus lens absent');
    return {reedCount:reedA.length,before,after,supportNotes:supportAcross.length};
   }
   const packets=[];
   for(const c of chosen){
    const model=checkPlan(c),{truth,wrong,focus,expected}=c,t=expected.starts[0],w=expected.starts[1];
    const truthOnly={}, wrongOnly={}, focusOnly={};
    for(const role of roles){truthOnly[role]=await render(one(truth,role));wrongOnly[role]=await render(one(wrong,role));}
    const fluteRepeat=await render(one(truth,'flute')),clusterRepeat=await render(one(truth,'cluster'));
    const directA=await render(truth),directB=await render(wrong);
    const rs=truthOnly.reed,xs=wrongOnly.reed;
    const guardTrue=peak(rs,0,ri(t)-2),guardWrong=peak(xs,0,ri(w)-2);
    near(guardTrue,0,0,'exact reed pre-entry silence');near(guardWrong,0,0,'exact foil reed pre-entry silence');
    require(peak(rs,ri(t)+3,ri(t+.08))>.010,'true reed post-entry sounds');
    require(peak(xs,ri(w)+3,ri(w+.08))>.010,'foil reed post-entry sounds');
    const reedDelta=delta(rs,xs), rms0=rms(rs),rms1=rms(xs);
    require(reedDelta[0]>.025&&reedDelta[1]>.003,'native reed foil is not a renamed or silent event',reedDelta);
    near(rms0,rms1,Math.max(rms0,rms1)*.01,'global reed RMS matched within 1%');
    const fixed={},repeat={},sum=[];
    for(const role of ['flute','cluster']){
     repeat[role]=delta(truthOnly[role],role==='flute'?fluteRepeat:clusterRepeat);
     fixed[role]=delta(truthOnly[role],wrongOnly[role]);
     near(fixed[role][0],0,Math.max(6e-8,repeat[role][0]+3e-8),role+' native sample invariance versus duplicate baseline');
    }
    sum.push(mixDifference(directA,roles.map(r=>truthOnly[r])),mixDifference(directB,roles.map(r=>wrongOnly[r])));
    for(const [e] of sum)near(e,0,2.5e-7,'actual native stereo room mix equals signed sum of its three role stems');
    const head=peak(directA,0,ri(0)-2),tailPeak=peak(directA,ri(truth.seconds)+2);
    near(head,0,0,'exact pre-roll guard');near(tailPeak,0,0,'exact post-roll guard');
    const mixPeak=peak(directA);require(mixPeak>.030&&mixPeak<.80,'audible unclipped mix',mixPeak);
    const panning={};
    for(const role of roles){
     const stations=new Set(one(truth,role).events.filter(e=>e.level>0).map(e=>e.station));
     if(stations.size===1){
      const [station]=stations;
      const error=panningPair(truthOnly[role],pans.get(station));
      near(error,0,1e-7,'native stereo station remains stable and directional '+role);
      panning[role]={station,pan:pans.get(station),maxError:error};
     }
    }
    let gap=null,live=null,focused=null;
    if(expected.gap){
     const [a,b]=expected.gap,range=[ri(a)+2,ri(b)-2], narrow=[ri(a+.06),ri(b-.06)];
     const quiet=peak(rs,...range), fluteDuring=peak(truthOnly.flute,...narrow), supportDuring=peak(truthOnly.cluster,...narrow),
      soundBefore=peak(rs,ri(a-.12),ri(a-.04)),soundAfter=peak(rs,ri(b+.04),ri(b+.12));
     near(quiet,0,0,'entire written native reed-only gap exactly zero');
     require(Math.min(fluteDuring,supportDuring,soundBefore,soundAfter)>.02,'gap is bounded by reed and preserves two other sounding stems',{fluteDuring,supportDuring,soundBefore,soundAfter});
     gap={start:a,end:b,reed:quiet,fluteDuring,supportDuring,soundBefore,soundAfter};
    }
    if(expected.live){
     const records={};
     for(const role of roles){
      const beforePCM=truthOnly[role],out=await renderLiveFocus(one(truth,role),expected.live.at,expected.live.station);
      equal(out.before,out.after,'station focus must schedule zero oscillator starts/stops during a running take');
      near(out.change,origin+expected.live.at,129/sr,'native focus starts within the scheduled rendering quantum');
      const factor=expected.live.factors[role], min=out.change+.48;
      let pre=0,post=0,plateau=0;
      for(let k=0;k<2;k++)for(let i=0;i<beforePCM[k].length;i++){
       if(i<out.change*sr-2)pre=Math.max(pre,Math.abs(out.pcm[k][i]-beforePCM[k][i]));
       if(i>min*sr){
        post=Math.max(post,Math.abs(out.pcm[k][i]-factor*beforePCM[k][i]));
        plateau=Math.max(plateau,Math.abs(beforePCM[k][i]));
       }
      }
      near(pre,0,1e-7,role+' live focus preserves every previous sample');
      near(post,0,2.5e-6,role+' live focus applies only expected steady gain; sample phase unchanged');
      require(plateau>.024,'live focus plateau has actual audible nonzero signal');
      records[role]={factor,pre,maxGainPredictionError:post,preexistingOscillators:out.before.starts,newOscillators:out.after.starts-out.before.starts,phaseUnchanged:true,actualChange:out.change};
     }
     live=records;
    }

    if(focus){
     const actual=await render(focus);
     for(const role of roles)focusOnly[role]=await render(one(focus,role));
     const res=mixDifference(actual,roles.map(r=>focusOnly[r]));near(res[0],0,2.5e-7,'focused stereo component sum');
     const bd=delta(actual,directA);require(bd[0]>.01,'actual focus changes sound, not just a label',bd);
     const balances=Object.fromEntries(roles.map(r=>[r,[rms(truthOnly[r]),rms(focusOnly[r])]]));
     for(const role of roles)if(expected.focusFactors?.[role]!==undefined){
      near(balances[role][1]/balances[role][0],expected.focusFactors[role],1e-5,role+' applied native RMS focus factor');
     }
     focused={sum:res,actualDelta:bd,balances};
    }
    packets.push({slug:c.slug,sampleRate:sr,channels:2,frames:directA[0].length,starts:[t,w],reconstructedNoteCounts:Object.fromEntries(roles.map(r=>[r,n(truth,r)])),
     ...model,guardTrue,guardWrong,reedDelta,reedRms:[rms0,rms1],fixed,repeat,nativeStereoSum:sum,head,tailPeak,mixPeak,panning,focused,gap,live});
   }
   return packets;
  },SIGNED_CASES);
  assert.deepEqual(blocked,[]);
  assert.ok(requests.every(u=>u.startsWith(root+'/')&&!/\.(flac|mp3|wav|ogg)(?:[?#]|$)/.test(u)));
  const hashes={};
  for(const f of entries)hashes[f]=createHash('sha256').update(await fs.readFile(path.join(folder,f))).digest('hex');
  console.log(JSON.stringify({engine:browserName,version:browser.version(),hashes,phases,external:blocked.length,media:0},null,2));
 }finally{if(browser)await browser.close();s.close();}
})().catch(e=>{console.error(e);process.exit(1);});
