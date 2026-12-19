'use strict';
// Independent signed source clock, pitches and original-draft/foil PCM evidence.
// Scope: Linux Chromium/WebKit OfflineAudioContext; not acoustic or human testing.
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {once}=require('node:events'),{createHash}=require('node:crypto'),{createServer}=require('node:http');
const playwright=require('playwright');
const tree=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
const engine=process.env.QA_BROWSER||'chromium',binary=process.env.BROWSER_EXECUTABLE||undefined;
const files=['root-bass-transcription-model.js','root-bass-transcription-audio.js'];
const source={
 guide:{a:[[55,60,64],[55,59,62],[57,60,65],[48,53,57]],b:[[43,52,60],[43,50,59],[45,53,60],[60,69,77]]},
 transfer:{a:[[50,55,58],[46,50,55],[57,62,65],[57,61,64]],b:[[62,70,79],[58,67,74],[45,53,62],[45,52,61]]}
};
(async()=>{
 assert.ok(['chromium','webkit'].includes(engine),engine);
 const bytes=new Map(await Promise.all(files.map(async f=>[f,await fs.readFile(path.join(tree,'src',f))])));
 const server=createServer((req,res)=>{
  if(req.method!=='GET')return res.writeHead(405).end();
  if(req.url==='/')return res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>M207 independent signed PCM fixture</title>');
  const file=bytes.get(req.url.slice(1));
  return file?res.writeHead(200,{'content-type':'text/javascript'}).end(file):res.writeHead(404).end();
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');const url='http://127.0.0.1:'+server.address().port+'/';
 let browser;
 try{
  browser=await playwright[engine].launch({...(binary?{executablePath:binary}:{}),...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
  const page=await browser.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push([r.method(),r.url()]));
  await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():(errors.push('outside '+r.request().url()),r.abort()));
  await page.goto(url);
  const result=await page.evaluate(async source=>{
   const M=await import('/root-bass-transcription-model.js'),{renderRootBass}=await import('/root-bass-transcription-audio.js');
   const S=48000,F=48,opens=[280,1050,2150,2920],gate=620,total=3800,lead=150,clipTotal=920,epsilon=1.5e-7;
   const modelWeights=[.76,.19,.05],bus=.75,center=1/Math.sqrt(2),gain=.065;
   const bass={guide:{a:[55,55,57,48],b:[43,43,45,60]},transfer:{a:[50,46,57,57],b:[62,58,45,45]}};
   const root={guide:{a:[60,67,65,53],b:[48,55,53,65]},transfer:{a:[55,67,62,57],b:[67,55,50,69]}};
   const names={guide:{bass:['G','G','A','C'],root:['C','G','F','F']},transfer:{bass:['D','B♭','A','A'],root:['G','G','D','A']}};
   const relations={guide:{bass:['same','moves'],root:['moves','same']},transfer:{bass:['moves','same'],root:['same','moves']}};
   function ok(b,label,data){if(!b)throw Error(label+' '+JSON.stringify(data));}
   function near(a,b,t,label){ok(Number.isFinite(a)&&Math.abs(a-b)<=t,label,[a,b,t]);}
   const same=(a,b,t)=>ok(JSON.stringify(a)===JSON.stringify(b),t,[a,b]);
   const hz=m=>440*2**((m-69)/12);
   const bands=notes=>notes.flatMap(m=>modelWeights.map((v,i)=>({freq:hz(m)*(i+1),magnitude:v*gain*bus*center})));
   const frames=n=>Math.round(n*F);
   const event=(role,midi,slot,score,ns=score,spelling=null)=>({role,midi,slot,score,scoreEnd:score+gate,ns,ne:ns+gate,spelling});
   function makeDraft(id,take){
    let d=M.newDraft(id,take);
    for(const role of ['bass','root']){
     const vals=(role==='bass'?bass:root)[id][take];
     for(const [slot,midi] of vals.entries())d=M.put(id,d,{kind:'pin',slot,role,midi,spelling:names[id][role][slot]});
     for(const [pair,relation] of relations[id][role].entries())d=M.put(id,d,{kind:'relation',pair,role,relation});
    }
    return d;
   }
   function score(id,take,mode,part,slot,edits={}){
    if(mode==='reference')return [event('reference',id==='guide'?60:62,null,160,160,id==='guide'?'C':'D')];
    const out=[];for(const [i,t] of opens.entries()){
     if(slot!==null&&slot!==i)continue;
     const when=slot===null?t:lead;
     if(mode==='source'){
      for(const midi of source[id][take][i])out.push(event('source',midi,i,t,when));
     }else for(const role of ['bass','root']){
      if(part!=='all'&&part!==role)continue;
      const v=edits[role]?.[i],midi=v?.midi??(role==='bass'?bass:root)[id][take][i];
      out.push(event(role,midi,i,t,when,v?.spelling??names[id][role][i]));
     }
    }return out;
   }
   function peak(chans,exclude=[],from=0,to=chans[0].length){
    let p=0;for(let c=0;c<chans.length;c++)for(let i=from;i<to;i++){
     let v=chans[c][i];for(const out of exclude)v-=out[c][i];
     p=Math.max(p,Math.abs(v));
    }return p;
   }
   function edges(x,l,r){
    let a=l,z=r-1;
    while(a<r&&x[0][a]===0&&x[1][a]===0)a++;
    while(z>=l&&x[0][z]===0&&x[1][z]===0)z--;
    ok(a<r&&z>=a,'window contains real audio',{a,z,l,r});
    near(a,l,3,'bounded leading native sine/envelope samples');
    near(z,r-1,3,'bounded trailing native envelope samples');
    return [a-l,r-1-z];
   }
   // Solve all signed partials simultaneously. Single-bin DFT cannot distinguish
   // near-coincident EDO fifth partials (e.g. 3×lower and 2×upper).
   function regress(samples,t0,t1,partial){
    const dim=2*partial.length,gram=Array.from({length:dim},()=>Array(dim+1).fill(0)),n=t1-t0;
    const basis=partial.map(({freq})=>{
     const phi=2*Math.PI*freq/S;return {s:Math.sin(phi),c:Math.cos(phi),phaseS:0,phaseC:1};
    });
    const x=Array(dim);
    function reset(){for(const v of basis){v.phaseS=0;v.phaseC=1;}}
    function row(){
     for(let j=0;j<basis.length;j++){
      const p=basis[j];x[2*j]=p.phaseS;x[2*j+1]=p.phaseC;
      const a=p.phaseS*p.c+p.phaseC*p.s;p.phaseC=p.phaseC*p.c-p.phaseS*p.s;p.phaseS=a;
     }
    }
    for(let i=t0;i<t1;i++){
     row();const y=samples[i];
     for(let a=0;a<dim;a++){
      const q=gram[a],v=x[a];for(let b=a;b<dim;b++)q[b]+=v*x[b];q[dim]+=v*y;
     }
    }
    for(let a=0;a<dim;a++)for(let b=0;b<a;b++)gram[a][b]=gram[b][a];
    for(let i=0;i<dim;i++){
     let pivot=i;for(let j=i+1;j<dim;j++)if(Math.abs(gram[j][i])>Math.abs(gram[pivot][i]))pivot=j;
     ok(Math.abs(gram[pivot][i])>n*1e-7,'signed spectrum must be identifiable',[i,gram[pivot][i],partial]);
     [gram[i],gram[pivot]]=[gram[pivot],gram[i]];
     const row=gram[i],scale=row[i];for(let j=i;j<=dim;j++)row[j]/=scale;
     for(let k=0;k<dim;k++)if(k!==i){const other=gram[k],factor=other[i];for(let j=i;j<=dim;j++)other[j]-=factor*row[j];}
    }
    const fit=gram.map(v=>v[dim]),r=[];
    for(let j=0;j<partial.length;j++)r.push(Math.hypot(fit[2*j],fit[2*j+1]));
    let max=0;reset();
    for(let i=t0;i<t1;i++){row();let y=0;for(let j=0;j<dim;j++)y+=x[j]*fit[j];max=Math.max(max,Math.abs(samples[i]-y));}
    near(max,0,1.5e-5,'PCM fits only signed partials, regardless of waveform phase');
    for(const [i,a] of r.entries())near(a,partial[i].magnitude,.000042,'native signed partial level at '+partial[i].freq+' Hz');
    return {r,max};
   }
   async function render(id,take,draft,{mode,part='all',slot=null},tag,edits={}){
    const plan=M.auditionPlan(id,draft,{take,mode,part,slot});
    const expected=score(id,take,mode,part,slot,edits),ms=mode==='reference'?940:slot===null?total:clipTotal;
    same([plan.caseId,plan.take,plan.mode,plan.part,plan.slot,plan.timeOriginMs,plan.durationMs,plan.seconds],
     [id,take,mode,part,slot,slot===null?0:opens[slot]-lead,ms,ms/1000],tag+' independent signed clock and scope');
    same(plan.events.map(e=>[e.role,e.midi,e.slot,e.scoreStartMs,e.scoreEndMs,e.startMs,e.endMs,e.start,e.end,e.gain,e.spelling]),
     expected.map(x=>[x.role,x.midi,x.slot,x.score,x.scoreEnd,x.ns,x.ne,x.ns/1000,x.ne/1000,gain,x.spelling]),
     tag+' signed fixed pitch, identity, native time and original score coordinate');
    for(let i=0;i<expected.length;i++)near(plan.events[i].hz,hz(expected[i].midi),1e-9,'MIDI frequency');
    const ctx=new OfflineAudioContext(2,frames(ms)+64,S),observed=[];
    const original=ctx.createOscillator.bind(ctx);
    ctx.createOscillator=()=>{
     const o=original(),freq=o.frequency.setValueAtTime.bind(o.frequency),start=o.start.bind(o),stop=o.stop.bind(o),live={};
     observed.push(live);
     o.frequency.setValueAtTime=(v,t)=>{live.f=v;live.t=t;return freq(v,t);};
     o.start=t=>{live.on=t;return start(t);};o.stop=t=>{live.off=t;return stop(t);};
     return o;
    };
    const graph=renderRootBass(ctx,plan,0);
    const wav=await ctx.startRendering();graph.release();
    same([wav.sampleRate,wav.numberOfChannels,wav.length],[S,2,frames(ms)+64],tag+' native stereo length');
    same(observed.length,expected.length*3,tag+' native oscillator count');
    for(const [i,m] of expected.entries())for(let h=1;h<=3;h++){
     const native=observed[3*i+h-1];
     near(native.f,h*hz(m.midi),1e-8,tag+' native partial frequency');
     near(native.on,m.ns/1000,1e-9,tag+' native scheduled gate starts');
     near(native.t,native.on,1e-9,tag+' pitch is scheduled at real onset');
     near(native.off,m.ne/1000+.001,1e-9,tag+' oscillator teardown guard is not PCM gate');
    }
    const x=[wav.getChannelData(0),wav.getChannelData(1)],windows=[];
    const centred=peak([x[0]],[[x[1]]]);near(centred,0,epsilon,tag+' neutral source/draft/reference channels equal');
    let cursor=0;
    for(const ns of [...new Set(expected.map(v=>v.ns))]){
     const e=expected.filter(v=>v.ns===ns),l=frames(ns),r=frames(ns+gate);
     near(peak(x,[],cursor,l),0,0,tag+' exact silence before the next real note (not held pedal)');
     const edge=edges(x,l,r);cursor=r;
     windows.push({l,r,edge,e});
    }
    near(peak(x,[],cursor),0,0,tag+' exact trailing silence, no guard tail');
    ok(peak(x)<.17,tag+' neutral amplitude safety',peak(x));
    return {x,plan,windows,expected};
   }
   const measurements=[];
   for(const [id,variants] of Object.entries(source)){
    for(const take of Object.keys(variants)){
     const d=makeDraft(id,take),g=M.grade(id,d,{evidence:'notated'});
     ok(g.pass&&!g.hearingVerified&&!g.performanceMeasured,'four independent exact drafts allowed without claiming human results',{id,take,checks:g.checks});
     const full=await render(id,take,d,{mode:'source'},id+take+' full source'),clips=[];
     for(let slot=0;slot<4;slot++){
      const original=full.windows[slot],clip=await render(id,take,d,{mode:'source',slot},id+take+' source clip '+slot),w=clip.windows[0],
       tones=bands(source[id][take][slot]);
      const one=regress(full.x[0],original.l+frames(60),original.r-frames(80),tones),
       two=regress(clip.x[0],w.l+frames(60),w.r-frames(80),tones);
      const magnitudeDiff=Math.max(...one.r.map((x,i)=>Math.abs(x-two.r[i])));
      near(magnitudeDiff,0,.000025,'rebased clip retains independent signed pitch and neutral spectrum');
      near(original.edge[0],w.edge[0],2,'source vs clip leading PCM sample offset');
      near(original.edge[1],w.edge[1],2,'source vs clip trailing PCM sample offset');
      let rawPhaseDiff=0;
      for(let i=0;i<rspan(original);i++)rawPhaseDiff=Math.max(rawPhaseDiff,Math.abs(full.x[0][original.l+i]-clip.x[0][w.l+i]));
      clips.push({slot,originalStart:original.l,originalEnd:original.r,rebasedStart:w.l,rebasedEnd:w.r,
       nativeEdge:[original.edge,w.edge],midi:source[id][take][slot],maxSpectralDiff:magnitudeDiff,maxFitResidual:Math.max(one.max,two.max),rawPhaseDiff});
     }
     measurements.push({id,take,sourceFrames:frames(total),sourceNotes:full.expected.length,clips});
    }
    const d=makeDraft(id,'a'),reference=await render(id,'a',d,{mode:'reference'},id+' named C4/D4'),
     sol=regress(reference.x[0],frames(220),frames(700),bands([id==='guide'?60:62]));
    const review=measurements.find(x=>x.id===id&&x.take==='a');
    review.reference={midi:id==='guide'?60:62,hz:hz(id==='guide'?60:62),partialAmplitudes:sol.r};
    const draft=await render(id,'a',d,{mode:'draft'},id+' own full pins'),
     low=await render(id,'a',d,{mode:'draft',part:'bass'},id+' own bass solo'),
     top=await render(id,'a',d,{mode:'draft',part:'root'},id+' own root solo');
    review.draftMixResidual=peak(draft.x,[low.x,top.x]);
    near(review.draftMixResidual,0,epsilon,'draft physically equals the two independent solos');
    const sourceOnly=await render(id,'a',d,{mode:'source'},id+' independent source');
    for(const role of ['bass','root']){
     let denied=false;try{M.auditionPlan(id,d,{take:'a',mode:'source',part:role});}catch{denied=true;}
     ok(denied,'fixed source answer cannot be soloed',role);
    }
    const disclosure=M.symbolicEvidence(id,'a');
    same(disclosure.rows.map(r=>r.notes.map(n=>n.midi)),source[id].a,'explicit notation raw pitches only');
    ok(disclosure.rows.every(r=>!('root' in r)&&!('relation' in r)&&!('expected' in r)), 'no notation answer metadata',disclosure);
    if(id==='guide'){
     const copyEdit={root:{0:{midi:55,spelling:'G'}}};
     const copied=M.put(id,d,{kind:'pin',slot:0,role:'root',...copyEdit.root[0]}),cg=M.grade(id,copied,{evidence:'notated'});
     ok(!cg.pass&&cg.rows[0].bassMidi&&!cg.rows[0].rootClass,'same correct bass used as root stays musically wrong',cg.rows[0]);
     const wrongRoot=await render(id,'a',copied,{mode:'draft',part:'root'},'copied bass as root',copyEdit),
      sameBass=await render(id,'a',copied,{mode:'draft',part:'bass'},'retained actual bass under root foil'),
      sameSource=await render(id,'a',copied,{mode:'source'},'unaltered original under root foil');
     const wrong=peak(wrongRoot.x,[top.x],frames(opens[0]),frames(opens[0]+gate));
     ok(wrong>.025,'same gate/root-as-bass foil sounds actually different',wrong);
     near(peak(wrongRoot.x,[top.x],frames(opens[0]+gate)),0,epsilon,'root edit touches only its own slot');
     near(peak(sameBass.x,[low.x]),0,epsilon,'wrong root cannot change own bass audio');
     near(peak(sameSource.x,[sourceOnly.x]),0,epsilon,'wrong root cannot change source audio');
     const alternateRoot=M.put(id,d,{kind:'pin',slot:0,role:'root',midi:48,spelling:'C'});
     ok(M.grade(id,alternateRoot,{evidence:'notated'}).pass,'actual written root may change representative octave without changing class');
     const alt=await render(id,'a',alternateRoot,{mode:'draft',part:'root'},'allowed alternate root octave',{root:{0:{midi:48,spelling:'C'}}});
     ok(peak(alt.x,[top.x],frames(opens[0]),frames(opens[0]+gate))>.025,'valid octave-equivalent root is genuinely replayed in its authored octave');
     review.foil={copyRootDelta:wrong,retainedBass:peak(sameBass.x,[low.x]),retainedSource:peak(sameSource.x,[sourceOnly.x]),
      realRepeatG3SilenceFrames:frames(opens[1]-opens[0]-gate)};
    }else{
     // B-flat2 and A-sharp2 are written differently at the same MIDI/frequency.
     const changed={bass:{1:{midi:46,spelling:'A♯'}}};
     const spell=M.put(id,d,{kind:'pin',slot:1,role:'bass',...changed.bass[1]}),sg=M.grade(id,spell,{evidence:'notated'});
     ok(!sg.pass&&sg.rows[1].bassMidi&&sg.rows[1].bassClass&&sg.rows[1].rootClass&&!sg.rows[1].bassSpelling,'same sounding pin fails only its spelling',sg.rows[1]);
     const respell=await render(id,'a',spell,{mode:'draft',part:'bass'},'same MIDI spelling foil',changed);
     near(peak(respell.x,[low.x]),0,epsilon,'same MIDI different spelling produces same waveform at same native gate');
     const oct={bass:{1:{midi:58,spelling:'B♭'}}};
     const shifted=M.put(id,d,{kind:'pin',slot:1,role:'bass',...oct.bass[1]}),og=M.grade(id,shifted,{evidence:'notated'});
     ok(!og.pass&&!og.rows[1].bassMidi&&og.rows[1].bassClass&&og.rows[1].rootClass&&og.rows[1].bassSpelling,'wrong bass octave distinct from class/spelling/root',og.rows[1]);
     const other=await render(id,'a',shifted,{mode:'draft',part:'bass'},'wrong bass octave',oct),
      unchangedTop=await render(id,'a',shifted,{mode:'draft',part:'root'},'other stem under low octave foil'),
      unchangedSource=await render(id,'a',shifted,{mode:'source'},'source under low octave foil');
     const l=frames(opens[1]),r=frames(opens[1]+gate),diff=peak(other.x,[low.x],l,r);
     ok(diff>.025,'actual lower pitch octave differs',diff);
     near(Math.max(peak(other.x,[low.x],0,l),peak(other.x,[low.x],r)),0,epsilon,'wrong octave cannot rewrite other source windows');
     near(peak(unchangedTop.x,[top.x]),0,epsilon,'wrong bass leaves root draft unchanged');
     near(peak(unchangedSource.x,[sourceOnly.x]),0,epsilon,'wrong bass leaves source unchanged');
     const first=regress(sourceOnly.x[0],frames(opens[0]+60),frames(opens[0]+gate-80),bands(source.transfer.a[0])),
      second=regress(sourceOnly.x[0],frames(opens[1]+60),frames(opens[1]+gate-80),bands(source.transfer.a[1]));
     // B-flat3 in first chord is a fundamental; in second chord it's only the second partial of B-flat2.
     near(first.r[6],gain*bus*center*.76,.000042,'first equal-tempered B-flat3 fundamental');
     near(second.r[1],gain*bus*center*.19,.000042,'same frequency now second partial of B-flat2, not disappearance');
     review.foil={writtenOnlyResidual:peak(respell.x,[low.x]),wrongOctaveDelta:diff,retainedRoot:peak(unchangedTop.x,[top.x]),
      retainedSource:peak(unchangedSource.x,[sourceOnly.x]),firstBb3Fundamental:first.r[6],secondBb2Partial:second.r[1]};
    }
   }
   function rspan(w){return w.r-w.l;}
   return {sampleRate:S,clips:measurements.flatMap(r=>r.clips).length,measurements};
  },source);
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests.map(([m,u])=>[m,u.slice(url.length)]).sort(),['',...files].map(f=>['GET',f]).sort());
  console.log(JSON.stringify({engine,version:browser.version(),
   sourceHashes:Object.fromEntries([...bytes].map(([name,buf])=>[name,createHash('sha256').update(buf).digest('hex')])),
   scope:'Independent software PCM; synthesized originals only; phase of rebased independent oscillator graphs is reported, not claimed bit-identical; no claims about physical playback or hearing.',result,requests:requests.length},null,2));
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
