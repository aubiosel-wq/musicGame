'use strict';
const F=require('node:fs/promises'),P=require('node:path'),{createHash}=require('node:crypto'),{createServer}=require('node:http'),{once}=require('node:events'),PW=require('playwright'),A=require('node:assert/strict');
const root=P.resolve(process.env.QA_TREE||P.join(__dirname,'..')),browserName=process.env.QA_BROWSER||'chromium';
const names=['octave-exchange-atelier-model.js','octave-exchange-atelier-audio.js'];
// First-author signed miniature schedules independent of the product plan/output. Values are tick start/end and concert MIDI.
const spec={
 guide:{ms:250,len:16,frames:192000,b:[[0,4,64],[4,8,65],[8,12,64],[12,16,65]],
  a:[[0,1],[1,2],[2,4],[4,6],[6,8],[8,10],[10,12],[12,14],[14,16]],pit:[[55,57,55,57,62,60,55,57,62],[55,57,55,57,62,60,55,62,57]],
  tie:null,wit:1,kind:'weak-neighbor',foil:{from:0,i:4,repl:58,t:6},lens:[{t:0,base:64,above:67,d:3},{t:1,base:64,above:69,d:5},{t:2,base:64,above:67,d:3}]},
 transfer:{ms:300,len:12,frames:172800,b:[[0,2,64],[2,4,66],[4,6,59],[6,10,62],[10,12,64]],
  a:[[0,2],[2,4],[4,6],[6,7],[7,10],[10,12]],pit:[[55,57,55,55,54,55],[60,57,55,55,54,55]],
  tie:2,wit:6,kind:'tied-resolution',foil:{from:1,i:1,repl:59,t:2},lens:[{t:4,base:59,above:67,d:8},{t:6,base:62,above:67,d:5},{t:7,base:62,above:66,d:4}]},
};
(async()=>{
 const files=new Map(await Promise.all(names.map(async n=>[n,await F.readFile(P.join(root,'src',n))]))),bad=[],requests=[];
 const server=createServer((q,r)=>{
  if(q.method!=='GET')return r.writeHead(405).end();
  if(q.url==='/')return r.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Signed two-voice octave experiment</title>');
  const file=files.get(q.url.slice(1));return file?r.writeHead(200,{'content-type':'text/javascript'}).end(file):r.writeHead(404).end();
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;let b;
 try{
  const executablePath=process.env.BROWSER_EXECUTABLE||undefined;
  b=await PW[browserName].launch(browserName==='chromium'?{executablePath,args:['--disable-dev-shm-usage']}:{executablePath});
  const p=await b.newPage();
  p.on('request',r=>requests.push([r.method(),r.url()]));p.on('pageerror',e=>bad.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():(bad.push(r.request().url()),r.abort()));
  await p.goto(base+'/');
  const result=await p.evaluate(async spec=>{
   const M=await import('/octave-exchange-atelier-model.js'),{renderOctaveExchange}=await import('/octave-exchange-atelier-audio.js');
   const sr=48000,M2F=48, eps=1.2e-7, f0=m=>440*2**((m-69)/12);
   const ok=(x,tag,d)=>{if(!x)throw Error(tag+' '+JSON.stringify(d));}, near=(a,b,t,tag)=>ok(Math.abs(a-b)<=t,tag,[a,b,t]),
    same=(a,b,tag)=>ok(JSON.stringify(a)===JSON.stringify(b),tag,[a,b]);
   const key={a:{pan:-.20,parts:[.79,.16,.05],gain:.085},b:{pan:.20,parts:[.67,.25,.08],gain:.095}};
   function create(id,f,pitches,move,tie=f.tie){
    let d=M.newDraft(id);
    for(const [slot,midi] of pitches.entries())d=M.put(id,d,{kind:'pitch',slot,midi,at:991,len:99,role:'forged-shape'});
    if(tie!==null)d=M.put(id,d,{kind:'tie',slot:tie,tieOut:true});
    d=M.put(id,d,{kind:'placement',placement:move});
    return M.put(id,d,{kind:'witness',tick:f.wit});
   }
   function rows(f,pitches,move,part,tie=f.tie){
    const reverse=move==='lower-up'||move==='upper-down',shiftA=move==='lower-up'?12:move==='lower-down'?-12:0,shiftB=move==='upper-down'?-12:move==='upper-up'?12:0;
    const x=[];
    if(part!=='b')for(const [i,[at,e]] of f.a.entries()){
     const prev=x.at(-1);
     if(i-1===tie&&prev&&prev.end===at&&prev.midi===pitches[i]+shiftA){
      prev.end=e;prev.segments=[...prev.segments,'a'+i];
     }else x.push({id:'a'+i,line:'a',role:reverse?'upper':'lower',at,end:e,midi:pitches[i]+shiftA,segments:['a'+i]});
    }
    if(part!=='a')for(const [i,[at,end,midi]] of f.b.entries())x.push({id:'b'+i,line:'b',role:reverse?'lower':'upper',at,end,midi:midi+shiftB,segments:['b'+i]});
    return x.sort((a,b)=>a.at-b.at||a.line.localeCompare(b.line,'en'));
   }
   async function render(id,f,draft,edition,part,pitches,move,tie,tag){
    const p=M.auditionPlan(id,draft,{edition,part}),want=rows(f,pitches,edition==='original'?null:move,part,tie);
    const capture=new OfflineAudioContext(2,f.frames+96,sr), oscillator=capture.createOscillator.bind(capture), observed=[],pan=[];
    const panner=capture.createStereoPanner.bind(capture);capture.createStereoPanner=()=>{const q=panner();pan.push(q);return q;};
    capture.createOscillator=()=>{
     const n=oscillator(), f=n.frequency.setValueAtTime.bind(n.frequency), s=n.start.bind(n), t=n.stop.bind(n),o={};
     observed.push(o);n.frequency.setValueAtTime=(x,y)=>{o.hz=x;o.when=y;return f(x,y);};
     n.start=when=>{o.start=when;return s(when);};n.stop=when=>{o.end=when;return t(when);};return n;
    };
    same(p.events.map(n=>[n.id,n.line,n.role,n.at,n.endTick,n.midi,n.segments,n.gain]),want.map(n=>[n.id,n.line,n.role,n.at,n.end,n.midi,n.segments,key[n.line].gain]),
     tag+' exact role, stable line identity, signed grid, ties, pitch and level; no reinserted note');
    near(p.seconds,f.frames/sr,1e-10,tag+' unchanged transport');
    const g=renderOctaveExchange(capture,p,0),wav=await capture.startRendering();g.release();
    same([wav.length,wav.numberOfChannels,wav.sampleRate],[f.frames+96,2,sr],tag+' actual native stereo output');
    same(observed.length,want.length*3,tag+' three partials per physical note/one tie chain');
    same(pan.length,2,tag+' two real panners');
    for(const [i,line] of ['a','b'].entries())near(pan[i].pan.value,key[line].pan,1e-7,'identity-specific constant panner even after octave exchange');
    for(const [i,n] of want.entries())for(let h=1;h<=3;h++){
     const r=observed[3*i+h-1];near(r.hz,h*f0(n.midi),1e-9,tag+' real exact oscillator pitch');
     near(r.start,n.at*f.ms/1000,1e-9,tag+' native same exact onset');
     near(r.when,r.start,1e-9,tag+' frequency scheduled on native clock');
     near(r.end,n.end*f.ms/1000+.001,1e-9,tag+' original end kept');
    }
    const x=[wav.getChannelData(0),wav.getChannelData(1)];
    near(peak(x,[],f.frames),0,0,tag+' no tail beyond common transport');
    if(part!=='both'){
     const k=Math.tan((1+key[part].pan)*Math.PI/4);let p=0;
     for(let i=0;i<x[0].length;i++)p=Math.max(p,Math.abs(x[1][i]-k*x[0][i]));
     near(p,0,eps,tag+' physical stereo line balance preserved through changed register');
    }
    return {x,p,observed,want};
   }
   function peak(x,subtract=[],start=0,end=x[0].length){
    let m=0;for(let c=0;c<2;c++)for(let i=start;i<end;i++){let n=x[c][i];for(const q of subtract)n-=q[c][i];m=Math.max(m,Math.abs(n));}return m;
   }
   function dft(s,a,b,f){
    let re=0,im=0,sum=0;for(let i=a;i<b;i++){const n=i-a,w=.5-.5*Math.cos(2*Math.PI*n/(b-a-1)),x=2*Math.PI*f*n/sr;
     re+=w*s[i]*Math.cos(x);im+=w*s[i]*Math.sin(x);sum+=w;}
    return 2*Math.hypot(re,im)/sum;
   }
   function rms(x,b,e){let p=0;for(let i=b;i<e;i++)p+=x[0][i]*x[0][i];return Math.sqrt(p/(e-b));}
   function uniqueFrequency(x,f,t,part,midi){
    const mid=(t*f.ms+35)*M2F,end=((t+1)*f.ms-38)*M2F,freq=f0(midi);
    const main=dft(x[0],mid,end,freq),relative=dft(x[0],mid,end,freq/2),
     want=.75*key[part].gain*key[part].parts[0]*Math.cos((1+key[part].pan)*Math.PI/4);
    near(main,want,8e-4,'measured actual fundamental gain and line identity at signed grid coordinate');
    ok(relative<.0005,'no extra lower phantom pitches in isolated identified register',[main,relative]);
    return main;
   }
   function makeProofView(f,phase,pitches,mode,tie){
    const p=rows(f,pitches,mode,'both',tie),t=f.lens;
    return t.map(({t,base,above,d})=>{
     const a=p.find(n=>n.line==='a'&&n.at<=t&&t<n.end),b=p.find(n=>n.line==='b'&&n.at<=t&&t<n.end);
     same([a.midi,b.midi,a.midi-b.midi,a.role,b.role],[above-(mode==='upper-down'?12:0),base-(mode==='upper-down'?12:0),d,'upper','lower'],
      phase+' independently signed derived bass and prepared/local melodic event');
     return [t,a,b];
    });
   }
   const report=[];
   for(const [id,f] of Object.entries(spec)){
    const vals=f.pit[0],choice='lower-up',lower='upper-down';
    const up=create(id,f,vals,choice),down=create(id,f,vals,lower);
    for(const m of [up,down,create(id,f,f.pit[1],lower)]){
     const g=M.grade(id,m);
     ok(g.pass&&g.original.pass&&g.exchanged.pass&&g.witness.ok&&!g.hearingVerified&&!g.performanceMeasured,'two register solutions, alternate notes and local-only evidence',g);
     same([g.witness.tick,g.witness.kind],[f.wit,f.kind],'exact legitimate context witness from hand-authored measures');
    }
    const signedRoles=[];
    const shapes=new Map();
    for(const [ed,m,move] of [['original',up,null],['exchanged',up,choice],['exchanged',down,lower]]){
     const visual=M.draftScore(id,m,{edition:ed});
     const a=visual.a.map((q,i)=>[q.id,q.line,q.at,q.end,q.role]), b=visual.b.map(q=>[q.id,q.line,q.at,q.end,q.role]);
     const ra=ed==='original'?'lower':'upper',rb=ed==='original'?'upper':'lower';
     same(a,f.a.map(([t,e],i)=>['a'+i,'a',t,e,ra]),'paper/canvas unchanged A coordinates and correct role');
     same(b,f.b.map(([t,e],i)=>['b'+i,'b',t,e,rb]),'paper/canvas unchanged B coordinates and correct role');
     signedRoles.push([ed,move,ra,rb]);
     const mix=await render(id,f,m,ed,'both',vals,move,f.tie,id+ed+move+' combined'),
       soloA=await render(id,f,m,ed,'a',vals,move,f.tie,id+ed+move+' A'),
       soloB=await render(id,f,m,ed,'b',vals,move,f.tie,id+ed+move+' B');
     const nullSum=peak(mix.x,[soloA.x,soloB.x]);near(nullSum,0,eps,'original and derived are independently signed sum of their actual stems');
     shapes.set(move??'original',{mix,soloA,soloB,nullSum});
    }
    const o=shapes.get('original'),u=shapes.get(choice),d=shapes.get(lower);
    const fixedA=peak(o.soloA.x,[d.soloA.x]),fixedB=peak(o.soloB.x,[u.soloB.x]);
    near(fixedA,0,eps,'unchanged original A remains same audio for B-down');near(fixedB,0,eps,'unchanged original B remains same audio for A-up');
    const swapped=peak(u.mix.x,[d.mix.x]);ok(swapped>.06,'two valid registerings actually change combined PCM',swapped);
    same(u.mix.want.map(n=>[n.id,n.line,n.at,n.end,n.midi-12]),d.mix.want.map(n=>[n.id,n.line,n.at,n.end,n.midi]),
     'A-up and B-down form exact global octave equivalence, not two unrelated score edits');
    const events=[];
    for(const [mode,rendered] of [[choice,u],[lower,d]]){
     const vis=makeProofView(f,id,vals,mode,f.tie);
     for(const [t,a,b] of vis){
      const upper=uniqueFrequency(rendered.soloA.x,f,t,'a',a.midi),bass=uniqueFrequency(rendered.soloB.x,f,t,'b',b.midi);
      events.push({mode,t,upper:a.midi,bass:b.midi,gainUpper:upper,gainBass:bass});
     }
    }
    const altPitch=f.pit[f.foil.from], badPitches=altPitch.map((p,i)=>i===f.foil.i?f.foil.repl:p),fo=create(id,f,badPitches,choice);
    const goodForFoil=altPitch===vals?up:create(id,f,altPitch,choice), vr=M.grade(id,fo);
    ok(!vr.pass&&vr.original.pass&&!vr.exchanged.pass,'same-count untouched original exercise grade but exposed derived error',vr.checks);
    ok(vr.exchanged.issues.some(e=>e.code==='unhandled-fourth'&&e.tick===f.foil.t),'invalid strong same-count derived fourth located exactly',vr.exchanged.issues);
    const origBad=await render(id,f,fo,'original','both',badPitches,null,f.tie,id+' original-valid foil'),
     realBad=await render(id,f,fo,'exchanged','both',badPitches,choice,f.tie,id+' derived-invalid same-count');
    const look=t=>a=>a.want.filter(e=>e.at<=t&&t<e.end).sort((a,b)=>a.midi-b.midi).map(e=>e.midi);
    const [a,b]=look(f.foil.t)(origBad),[lo,hi]=look(f.foil.t)(realBad);
    same([b-a,hi-lo],[7,5],'actually performed original fifth becomes invalid derived fourth');
    same(realBad.want.length,u.mix.want.length,'same count in actual notation & running graph, not missing note');
    const badA=await render(id,f,fo,'exchanged','a',badPitches,choice,f.tie,id+' wrong derived exposed vocal line'),
     foilBase=altPitch===vals?u.soloA:await render(id,f,goodForFoil,'exchanged','a',altPitch,choice,f.tie,id+' valid corresponding alternate line');
    const [l,r]=f.a[f.foil.i].map(t=>t*f.ms*M2F),foilMax=peak(badA.x,[foilBase.x],l,r);
    ok(foilMax>.035,'same event count genuinely different stable signed note in changed span');
    near(Math.max(peak(badA.x,[foilBase.x],0,l),peak(badA.x,[foilBase.x],r)),0,eps,'single-note foil cannot rewrite another time window');
    let continuity=null;
    if(f.tie!==null){
     const untie=create(id,f,vals,choice,null),g=M.grade(id,untie);ok(!g.pass&&g.original.pass&&!g.exchanged.pass,'same-pitch detached strong fourth cannot masquerade as prepared tie',g.checks);
     const unjoined=await render(id,f,untie,'exchanged','a',vals,choice,null,'unjoined actual same-pitch comparison');
     const join=f.wit*f.ms;
     same(u.soloA.observed.filter(n=>Math.abs(n.start-join/1000)<1e-9).length,0,'no actual oscillator at tied native boundary');
     same(unjoined.observed.filter(n=>Math.abs(n.start-join/1000)<1e-9).length,3,'removing tie really reattacks all three same-pitch partials');
     same(unjoined.observed.length,u.soloA.observed.length+3,'same authored cells, physical attack count differs one note');
     const [u0,u1]=[join-8,join+8].map(n=>n*M2F);
     const tiedAt=rms(u.soloA.x,u0,u1),unAt=rms(unjoined.x,u0,u1);
     ok(tiedAt>.022&&unAt<tiedAt*.61,'native uninterrupted tie remains sustained while the reattack dips and rebuilds',{tiedAt,unAt});
     const want=rows(f,vals,choice,'a',f.tie);
     const hold=want.find(e=>e.segments.length===2);
     same([hold.at*f.ms,hold.end*f.ms,join,hold.midi],[1200,2100,1800,67],'signed exact half-open G4 interval through accented meter boundary');
     const phase=peak(u.soloA.x,[unjoined.x],u0,u1);
     ok(phase>.020,'native phase/envelope witness, not just grade switch',phase);
     const before=peak(u.soloA.x,[unjoined.x],0,(join-40)*M2F),after=peak(u.soloA.x,[unjoined.x],f.a[f.tie+1][1]*f.ms*M2F);
     near(Math.max(before,after),0,eps,'removing tie varies only physical split zone and restarted frames of same event');
     continuity={join,hold:[hold.at*f.ms,hold.end*f.ms],tiedAt,unAt,phase,noNewPartial:true};
    }
    report.push({id,frames:f.frames,signedRoles,identities:{fixedA,fixedB},swapped,nativeMixResiduals:[o.nullSum,u.nullSum,d.nullSum],
     playedIntervals:events,foil:{original:[a,b],exchanged:[lo,hi],sameCount:realBad.want.length,changedWindowFs:foilMax},continuity});
   }
   return report;
  },spec);
  A.deepEqual(bad,[]);A.equal(requests.length,3);A.ok(requests.every(([m,u])=>m==='GET'&&u.startsWith(base+'/')));
  console.log(JSON.stringify({engine:browserName,version:b.version(),source:Object.fromEntries([...files].map(([k,v])=>[k,createHash('sha256').update(v).digest('hex')])),
   scope:'Original two-line synthetic arrangements only, no tuning/listening/human performance claims.',result,requests:requests.length},null,2));
 }finally{await b?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
