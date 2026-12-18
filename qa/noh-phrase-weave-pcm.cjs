'use strict';
// Independent stereo sample test for piecewise local timing dependency; creates no recordings.
const {createServer}=require('node:http'),{once}=require('node:events'),{resolve,basename,join}=require('node:path'),{readFile}=require('node:fs/promises'),{createHash}=require('node:crypto'),PW=require('playwright');
const engine=process.env.QA_BROWSER||'chromium',root=resolve(process.env.QA_TREE||join(__dirname,'..')), src=basename(root)==='src'?root:join(root,'src');
const files=['noh-phrase-weave-model.js','noh-phrase-weave-audio.js'];
// Independent signed fixture constants. Interior anchors use absolute seconds, and pulse IDs count only actual synthetic knocks.
const signed={
 guide:{seconds:6.4,following:'A',held:'B',
  before:[.8,2,2.39,3.13,3.99,4.375,5.59], after:[.8,2.275,2.75,3.15,3.72,4.085,5.59],
  pulse0:[0,1.61,2.39,3.99,5.59],pulse1:[0,1.80,2.75,3.72,5.59],knockHz:[136,148,132,154,140],
  tokenHz:[247,277,263,233,247,220,233],dur:[.18,.15,.21,.16,.14,.19,.15],expected:{2:2,3:3,5:4,6:4}},
 transfer:{seconds:6.25,following:'B',held:'A',
  before:[.72,1.865,2.4475,3.04,3.87,4.265,5.46],after:[.72,1.605,2.215,3.07,4.18,4.58,5.46],
  pulse0:[0,.72,2.25,3.87,5.46],pulse1:[0,.72,1.93,4.18,5.46],knockHz:[152,129,162,135,150],
  tokenHz:[293,270,254,281,244,259,227],dur:[.17,.20,.16,.18,.16,.17,.19],expected:{2:3,3:3,5:4,6:4}},
};
(async()=>{
 const server=createServer(async(q,r)=>{
  const key=new URL(q.url,'http://127.0.0.1').pathname.slice(1);
  if(q.method!=='GET')return r.writeHead(405).end();
  if(!key)return r.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Local exact timing fixture</title>');
  if(!files.includes(key))return r.writeHead(404).end();
  try{const b=await readFile(join(src,key));r.writeHead(200,{'content-type':'text/javascript'}).end(b);}catch{r.writeHead(404).end();}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;let b;
 try{
  b=await PW[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  const p=await b.newPage(),blocked=[],requests=[];
  p.on('request',r=>requests.push(r.url()));
  await p.route(/^https?:\/\//,r=>{if(r.request().url().startsWith(base+'/'))return r.continue();blocked.push(r.request().url());return r.abort();});
  await p.goto(base+'/');
  const phases=await p.evaluate(async cases=>{
   const {ROUNDS,publicMeta,baselinePlan,changedPlan,grade,reviewEvidence}=await import('/noh-phrase-weave-model.js'),
    {renderNoh,localPlan}=await import('/noh-phrase-weave-audio.js');
   const sr=48000,origin=.047, guard=.073,roles=['pulse','token'];
   const ok=(yes,label,more)=>{if(!yes)throw Error(label+(more!==undefined?': '+JSON.stringify(more):''));};
   const eq=(x,y,l)=>ok(JSON.stringify(x)===JSON.stringify(y),l,[x,y]);
   const near=(x,y,t,l)=>ok(Math.abs(x-y)<=t,l,[x,y,t]);
   const voice=(p,v)=>p.events.filter(e=>e.voice===v);
   async function render(plan){
    const ctx=new OfflineAudioContext(2,Math.ceil(sr*(origin+plan.seconds+guard)),sr);
    const g=renderNoh(ctx,plan,origin),o=await ctx.startRendering();g.release();
    return [o.getChannelData(0),o.getChannelData(1)];
   }
   function diff(t,others,window=[0,t[0].length]){
    let m=0,sum=0,count=0;
    for(let ch=0;ch<2;ch++)for(let i=window[0];i<window[1];i++){
     let z=t[ch][i];for(const p of others)z-=p[ch][i];
     m=Math.max(m,Math.abs(z));sum+=z*z;count++;
    }
    return [m,Math.sqrt(sum/Math.max(1,count))];
   }
   function peak(t,a,b){
    let m=0;
    for(let ch=0;ch<2;ch++)for(let i=Math.max(0,a);i<Math.min(t[0].length,b);i++)m=Math.max(m,Math.abs(t[ch][i]));
    return m;
   }
   function rms(t){
    let sum=0,n=0;for(const ch of t)for(const y of ch){sum+=y*y;n++;}
    return Math.sqrt(sum/n);
   }
   function reanchored(t,stable,events,prior){
    let m=0,rows=[];
    for(const [j,e] of events.entries()){
     const x=prior[j],i0=Math.round((origin+x.start)*sr),n=Math.round(x.duration*sr),d=(e.start-x.start)*sr,shift=Math.round(d);near(shift,d,1e-7,'synthetic delay integer sample fixture');
     let err=0;
     for(let c=0;c<2;c++)for(let i=i0+3;i<i0+n-3;i++)err=Math.max(err,Math.abs(t[c][i+shift]-stable[c][i]));
     m=Math.max(m,err);rows.push([e.id,shift,err]);
    }
    return {max:m,rows};
   }
   const out=[];
   for(const [id,c] of Object.entries(cases)){
    const r=ROUNDS[id],p0=baselinePlan(r,{take:c.following}),q0=baselinePlan(r,{take:c.held}),p1=changedPlan(r,{take:c.following}),q1=changedPlan(r,{take:c.held});
    const pub=publicMeta(r);eq(pub,{seconds:c.seconds,takes:['A','B'],phases:['before','probe'],tokenCount:7},'only anonymous public metadata');
    eq(p0,q0,'baseline A/B completely identical');
    for(const p of [p0,q0,p1,q1])near(p.seconds,c.seconds,1e-10,'fixed transport duration');
    const token=v=>voice(v,'token'),pulse=v=>voice(v,'pulse');
    const n0=token(p0),n1=token(p1),nFixed=token(q1),k0=pulse(p0),k1=pulse(p1);
    eq(n0,nFixed,'independent take retained authored note schedule');
    eq(k1,pulse(q1),'both trainees hear same perturbed percussion');
    const pulseDelta=[];
    for(let j=0;j<5;j++){
     const x=k0[j],y=k1[j];
     near(x.start,c.pulse0[j],1e-9,'expected original audible knock');near(y.start,c.pulse1[j],1e-9,'expected moved audible knock');
     eq([x.id,x.kind,x.voice,x.duration,x.hz,x.level],[j+1,'knock','pulse',.11,c.knockHz[j],.12],'signed knock event identity');
     eq([y.id,y.kind,y.voice,y.duration,y.hz,y.level],[x.id,x.kind,x.voice,x.duration,x.hz,x.level],'actual knock dimensions unchanged');
     pulseDelta.push(y.start-x.start);
    }
    const moves=[];
    for(let j=0;j<7;j++){
     const x=n0[j],y=n1[j];
     eq([x.id,x.kind,x.voice,x.duration,x.hz,x.level],[j+1,'token','token',c.dur[j],c.tokenHz[j],.14],'fixed token payload');
     eq([y.id,y.kind,y.voice,y.duration,y.hz,y.level],[x.id,x.kind,x.voice,x.duration,x.hz,x.level],'followed token exact pitch/length/intensity');
     near(x.start,c.before[j],1e-9,'expected original vocal onset');
     near(y.start,c.after[j],1e-9,'expected shifted or anchored vocal onset');
     moves.push(y.start-x.start);
    }
    ok(moves.slice(1,-1).some(v=>v>.27)&&moves.slice(1,-1).some(v=>v<-.23),'genuine opposite local shifts, cannot stand in for global faster/slower',moves);
    const edges=[moves[0],moves.at(-1)], official=reviewEvidence(r);
    eq(edges,[0,0],'true vocal first and final audible onsets stay anchored');
    eq([n0[0],n0.at(-1)],[n1[0],n1.at(-1)],'entire start and final sounding token (attack, release, level, pitch) identical');
    eq(official.witnesses.map(w=>w.token),[2,3,5,6],'signed eligible witnesses, not quiet or gently displaced anchors');
    for(const w of official.witnesses){
     ok(w.audiblePulses.some(p=>p.pulse===c.expected[w.token]&&Math.abs(p.before-p.after)>=.18),'actual independently chosen audible neighboring knock shifts',w);
    }
    const observed=x=>Math.round(x*20)/20, rec=(take,token,t)=>({take,token,observedAt:observed(t)});
    let accepted=0;
    for(const i of [2,3,5,6])for(const j of [2,3,5,6]){
     const draft={followingTake:c.following,moved:rec(c.following,i,n1[i-1].start),held:rec(c.held,j,n0[j-1].start)};
     ok(grade(r,draft).pass,'alternative actual evidence pair should be accepted',[i,j]);
     ok(!grade(r,{...draft,held:rec(c.held,j,n1[j-1].start)}).checks.held,'reject saw follow time while claiming held');
     ok(!grade(r,{...draft,moved:rec(c.following,i,n0[i-1].start)}).checks.moved,'reject original-time marker while claiming moved');
     ok(!grade(r,{...draft,moved:rec(c.following,4,n1[3].start)}).checks.moved,'small move is not a true witness');
     ok(!grade(r,{...draft,held:rec(c.following,j,n0[j-1].start)}).checks.held,'single clip cannot satisfy both roles');
     ok(!grade(r,{...draft,followingTake:c.held}).checks.claim,'wrong A/B finding rejected independent of timing fields');
     accepted++;
    }
    const aud={
      baseF:await render(p0),baseH:await render(q0),baseRep:await render(p0),follow:await render(p1),held:await render(q1),
      baseToken:await render(baselinePlan(r,{take:c.following,voice:'token'})),
      keepToken:await render(changedPlan(r,{take:c.held,voice:'token'})),
      followToken:await render(changedPlan(r,{take:c.following,voice:'token'})),
      signPulseF:await render(changedPlan(r,{take:c.following,voice:'pulse'})),
      signPulseH:await render(changedPlan(r,{take:c.held,voice:'pulse'})),
      basePulse:await render(baselinePlan(r,{take:c.held,voice:'pulse'})),
    };
    const baseNoise=diff(aud.baseF,[aud.baseRep]),baseSame=diff(aud.baseF,[aud.baseH]);near(baseSame[0],0,Math.max(8e-8,baseNoise[0]+2.5e-8),'actual baseline A and B native stereo identical to roundoff');
    const holdErr=diff(aud.baseToken,[aud.keepToken]),pulseErr=diff(aud.signPulseF,[aud.signPulseH]);
    near(holdErr[0],0,8e-8,'actual no clock shift in independent voice');
    near(pulseErr[0],0,8e-8,'actual probe pulse stereo same for A/B');
    const changedAudio=[diff(aud.followToken,[aud.baseToken]),diff(aud.signPulseF,[aud.basePulse])];
    for(const [max,l2] of changedAudio)ok(max>.045&&l2>.005,'audibly different rendered native schedules',[max,l2]);
    const atom={vocal:reanchored(aud.followToken,aud.baseToken,n1,n0),pulse:reanchored(aud.signPulseF,aud.basePulse,k1,k0)};
    near(atom.vocal.max,0,4e-7,'native moved vocal equals same locally reanchored template samples');
    near(atom.pulse.max,0,4e-7,'native moved knock equals same locally reanchored template samples');
    near(rms(aud.followToken),rms(aud.baseToken),4e-8,'whole vocal energy not a proxy for timing');
    const clipPeaks=Object.fromEntries(['baseF','baseH','follow','held'].map(k=>[k,peak(aud[k],0,aud[k][0].length)]));
    for(const v of Object.values(clipPeaks))ok(v>.045&&v<.80,'real release peak clears silence and preserves fullscale headroom',v);
    const lateDelta=(pcm,events)=>events.map(e=>{
     const cut=Math.round((origin+e.start+e.duration-Math.min(.043,e.duration*.25))*sr);
     let max=0;for(let ch=0;ch<2;ch++)for(let i=cut-3;i<=cut+3;i++)max=Math.max(max,Math.abs(pcm[ch][i]-pcm[ch][i-1]));
     return [e.id,max];
    });
    const lateKnot={before:lateDelta(aud.basePulse,k0),probe:lateDelta(aud.signPulseF,k1)};
    for(const row of [...lateKnot.before,...lateKnot.probe])ok(row[1]<.006,'no one-sample transient at former artificial knock envelope step',row);
    // Compare through the entire common audible prefix/tail, including the anchored outer vocals.
    const voicesWithMoves=n0.flatMap((x,i)=>x.start===n1[i].start?[]:[x,n1[i]]);
    const allWithMoves=voicesWithMoves.concat(k0.flatMap((x,i)=>x.start===k1[i].start?[]:[x,k1[i]]));
    const windows=(items)=>{
     const early=Math.min(...items.map(e=>e.start)),late=Math.max(...items.map(e=>e.end));
     return [[0,Math.round((origin+early)*sr)-2],[Math.round((origin+late)*sr)+2,aud.follow[0].length]];
    };
    const edgeWindows={};
    for(const [label,ref,edges] of [
     ['sameProbe',aud.held,windows(voicesWithMoves)],['versusBaseline',aud.baseF,windows(allWithMoves)],
    ]){
     edgeWindows[label]=edges.map(w=>diff(aud.follow,[ref],w));
     for(const record of edgeWindows[label])near(record[0],0,8e-8,'A/B full mix audible retained prefix/tail cannot identify dependency');
    }
    const residual=[diff(aud.follow,[aud.followToken,aud.signPulseF]),diff(aud.held,[aud.keepToken,aud.signPulseH])];
    for(const v of residual)near(v[0],0,1.5e-7,'production mix equals actual independent layer sum');
    const s=Math.round(origin*sr), end=Math.round((origin+c.seconds)*sr);
    near(peak(aud.follow,0,s-2),0,0,'head guard');near(peak(aud.follow,end+2,aud.follow[0].length),0,0,'tail guard');
    const listenAt=observed(n1[4].start), probe=localPlan(p1,listenAt);
    ok(probe&&probe.events.length>2,'separately invoked neighborhood audition');
    const mark=voice(probe,'marker'),reg=probe.events.filter(e=>e.voice!=='marker');
    eq(mark.length,1,'exactly one optional UI marker, outside original full score');
    ok(p1.events.every(e=>e.voice!=='marker')&&q1.events.every(e=>e.voice!=='marker'),'full A/B blind loops contain no cue or answer ping');
    const left=Math.max(0,listenAt-.40),right=Math.min(p1.seconds,listenAt+.49);
    const within=p1.events.filter(e=>e.start>=left&&e.start<right);
    eq(reg.length,within.length,'local focus only includes local onsets');
    reg.forEach((e,i)=>{
     const x=within[i];
     eq([e.id,e.voice,e.hz,e.level],[x.id,x.voice,x.hz,x.level],'local focus reuses original selected events only');
     near(e.start,x.start-left+.12,1e-9,'focus local clock');
    });
    near(mark[0].start,listenAt-left+.12,1e-9,'player comparison ping is only own choice');
    eq(localPlan(p1, p1.seconds),null,'exclusive endpoint cannot generate a ping');
    const lp=await render({seconds:probe.seconds,events:mark});
    const start=Math.round((origin+mark[0].start)*sr),finish=Math.round((origin+mark[0].end)*sr);
    near(peak(lp,0,start-2),0,0,'marker silent before requested location');
    near(peak(lp,finish+2,lp[0].length),0,0,'marker silent after bounded ping');
    ok(peak(lp,start,finish)>.009,'actually rendered optional marker');
    out.push({id,types:roles,which:c.following,seconds:c.seconds,rate:sr,moves,edges,pulseDelta,baseNoise,baseSame,holdErr,pulseErr,actualChange:changedAudio,atom,residual,acceptedAlternatives:accepted,clipPeaks,lateKnot,edgeWindows,listenAt,localOnsets:within.length});
   }
   return out;
  },signed);
  const hashes={};for(const f of files)hashes[f]=createHash('sha256').update(await readFile(join(src,f))).digest('hex');
  if(blocked.length||requests.some(q=>!q.startsWith(base+'/')||/\.(wav|mp3|flac|ogg)(?:[?#]|$)/.test(q)))throw Error('Unexpected offsite or media request');
  console.log(JSON.stringify({engine,version:b.version(),hashes,phases,external:0,media:0},null,2));
 }finally{if(b)await b.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);})
