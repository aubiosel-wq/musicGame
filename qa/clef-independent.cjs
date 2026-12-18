'use strict';
// Local optional browser audit. Scripted construction only to unlock the next
// room; direct taps, note selection and playback controls use real native input.
const assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium,webkit}=require('playwright');
const root=resolve(process.env.QA_BUILT||resolve(__dirname,'../dist')),port=+(process.env.QA_PORT||5002);
const origin='http://127.0.0.1:'+port,url=origin+'/clef-listening-passage.html';
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',el=(p,k)=>p.locator('#cl-'+k),nap=ms=>new Promise(r=>setTimeout(r,ms));
function instrument(noCanvas){
 const q=window.clQA={frames:[],keys:[],events:[],notes:[],contexts:[],pending:0,writes:[],vis:[],edges:0};
 if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
 const connect=AudioNode.prototype.connect,disconnect=AudioNode.prototype.disconnect,seen=new WeakSet(),links=new WeakMap(),C=window.AudioContext||window.webkitAudioContext;
 const account=c=>{if(!seen.has(c)){seen.add(c);q.contexts.push(c);}};
 for(const k of ['AudioContext','webkitAudioContext'])if(typeof window[k]==='function')window[k]=new Proxy(window[k],{construct(f,args,k){const ctx=Reflect.construct(f,args,k);account(ctx);return ctx;}});
 AudioNode.prototype.connect=function(){const x=connect.apply(this,arguments);if(this.context instanceof C){account(this.context);links.set(this,(links.get(this)||0)+1);q.edges++;}return x;};
 AudioNode.prototype.disconnect=function(){const x=disconnect.apply(this,arguments);if(!arguments.length&&links.has(this)){q.edges-=links.get(this);links.set(this,0);}return x;};
 const starts=OscillatorNode.prototype.start,stops=OscillatorNode.prototype.stop,notes=new WeakMap();
 OscillatorNode.prototype.start=function(when){const x=starts.apply(this,arguments),m={when,f:this.frequency.value,ctxTime:this.context.currentTime,stops:[]};q.notes.push(m);notes.set(this,m);return x;};
 OscillatorNode.prototype.stop=function(when){const x=stops.apply(this,arguments);notes.get(this)?.stops.push([when,this.context.currentTime]);return x;};
 const patch=(name,side)=>{const f=CanvasRenderingContext2D.prototype[name];CanvasRenderingContext2D.prototype[name]=function(...args){
  if(this.canvas.id==='cl-canvas')side(this,args);return f.apply(this,args);
 };};
 let frame=null,path=null,seq=0;
 patch('setTransform',(c)=>{frame={calls:[],t:performance.now(),nodes:[],backs:[],clefTranslations:[],size:[c.canvas.getBoundingClientRect().width,c.canvas.getBoundingClientRect().height]};q.frames.push(frame);});
 patch('beginPath',()=>{path=[];});patch('moveTo',(c,v)=>path?.push(v));patch('lineTo',(c,v)=>path?.push(v));
 patch('fill',(c)=>{if(c.fillStyle instanceof CanvasGradient&&frame)frame.backs.push({order:++seq,path:path?.slice()});});
 patch('translate',(c,v)=>{if(frame)frame.clefTranslations.push(v);});
 patch('ellipse',(c,[x,y])=>{if(frame)frame.nodes.push([x,y]);});
 patch('fillText',(c,[text,x,y])=>{if(!frame)return;const b=c.measureText(text);frame.calls.push({order:++seq,text,x,y,ascent:b.actualBoundingBoxAscent,descent:b.actualBoundingBoxDescent});});
 for(const type of ['pointerup','pointerdown','pointercancel','click'])document.addEventListener(type,e=>{
  if(e.target.id==='cl-canvas'||(type==='click'&&e.target.id.startsWith('cl-')))q.events.push({type,trusted:e.isTrusted,id:e.target.id,pointer:e.pointerType,when:performance.now()});
 },true);
 const o=requestAnimationFrame,k=cancelAnimationFrame,pending=new Set();
 window.requestAnimationFrame=fn=>{if(fn.name!=='paint'||!location.pathname.endsWith('/clef-listening-passage.html'))return o.call(window,fn);
  const id=o.call(window,t=>{pending.delete(id);q.pending=pending.size;fn(t);});pending.add(id);q.pending=pending.size;return id;};
 window.cancelAnimationFrame=id=>{pending.delete(id);q.pending=pending.size;return k.call(window,id);};
 const set=Storage.prototype.setItem;
 Storage.prototype.setItem=function(k){if(k!=='__clQAExit')q.writes.push(k);return set.apply(this,arguments);};
 document.addEventListener('visibilitychange',e=>q.vis.push([e.isTrusted,document.visibilityState]));
}
(async()=>{
 const M=await import(pathToFileURL(resolve(root,'src/clef-listening-passage-model.js')).href);
 const S=await import(pathToFileURL(resolve(root,'src/clef-listening-passage-scene.js')).href);
 const srv=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});
 let b;
 try{
  let ok=false;for(let i=0;i<100&&!ok;i++){try{ok=(await fetch(url)).ok;}catch{}if(!ok)await nap(40);}
  assert.ok(ok);
  b=await(engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}));
  async function setup(w,{forced=false,noCanvas=false}={}){
   const c=await b.newContext({viewport:{width:w,height:w<700?655:900},hasTouch:w<700,isMobile:w<700&&engine==='chromium',forcedColors:forced?'active':'none',reducedMotion:'reduce'});
   const p=await c.newPage(),obs={foreign:[],err:[],media:[]};
   p.on('pageerror',e=>obs.err.push(e.message));
   p.on('request',r=>{if(/\.(wav|mp3|flac|ogg)$/i.test(r.url()))obs.media.push(r.url());});
   await p.route(/^https?:\/\//,r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();obs.foreign.push(r.request().url());return r.abort();});
   await p.addInitScript(instrument,noCanvas);
   await p.goto(url);await p.waitForFunction(()=>document.querySelector('#cl-line')?.options.length===16);
   return {p,c,obs};
  }
  const press=(p,key)=>el(p,key).press('Enter');
  const option=(p,key,v)=>el(p,key).selectOption(String(v));
  const selected=p=>p.evaluate(()=>{const $=k=>document.getElementById('cl-'+k);return [$('part').value,+$('position').value,+$('line').value,$('line').selectedOptions[0].text,$('notes').textContent];});
  const getNote=(clef,midi)=>{
   // Explicit independent letters/chromatic integer anchors, starting at staff bottom.
   const anchors={treble:[2,4],bass:[4,2],alto:[3,3],tenor:[1,3]},base=[0,2,4,5,7,9,11];
   const [letter,oct]=anchors[clef];
   for(const alt of [0,1,-1])for(let step=-3;step<=12;step++){
    const l=letter+step,n=(l%7+7)%7,s=12*(oct+1+Math.floor(l/7))+base[n]+alt;
    if(s===midi)return [step,alt];
   }
   throw Error('no staff position');
  };
  function expectedLabel(clef,step){
   const notes={treble:['E','F','G','A','B','C','D',4],bass:['G','A','B','C','D','E','F',2],
    alto:['F','G','A','B','C','D','E',3],tenor:['D','E','F','G','A','B','C',3]};
   const n=notes[clef],l=n[0].charCodeAt(0)-65;
   const letter='ABCDEFG'[((l+step)%7+7)%7];
   const scale='CDEFGAB',i=scale.indexOf(n[0]);
   return letter+(n[7]+Math.floor((i+step)/7));
  }
  async function score(p,r){
   const ops=Object.fromEntries(['upper','lower'].map(v=>[v,r.score[v].map(([t,m,d])=>[t,d,...getNote(r.clefs[v],m)])]));
   await p.evaluate(({ops,a})=>{
    const $=k=>document.getElementById('cl-'+k),change=(k,v)=>{
     $(k).value=String(v);$(k).dispatchEvent(new Event('change',{bubbles:true}));
    };
    for(const [v,entries] of Object.entries(ops)){
     change('part',v);for(const [t,d,s,a] of entries){change('position',t);change('line',s);change('alter',a);change('duration',d);$('place').click();}
    }
    change('dominant',a.dominant);change('tonic',a.tonic);
   },{ops,a:r.anchors});
  }
  async function caption(p){
   await p.waitForFunction(()=>clQA.frames.length&&clQA.frames.at(-1).backs.length===2,undefined,{timeout:3000});
   return p.evaluate(()=>{
    const {calls,backs,size,clefTranslations}=clQA.frames.at(-1),l=calls.find(c=>c.text.startsWith('上层')),top=Math.min(...backs[1].path.map(a=>a[1]));
    return {size,caption:l,clefTranslations,otherFillAfter:backs[1].order>l.order,lowerTop:top,
     intersectsLaterLowerBoard:backs[1].order>l.order&&l.y+l.descent>top};
   });
  }
  async function blind(p){
   const s=await p.evaluate(()=>({txt:document.querySelector('#cl-reference-content').textContent,open:document.querySelector('#cl-reference').open,
    notes:document.querySelector('#cl-notes').textContent,draw:clQA.frames.at(-1)?.nodes?.length,writes:clQA.writes,
    originalDOM:/实音原稿|结构提示：原例/.test(document.body.innerText)}));
   assert.equal(s.txt,'');assert.equal(s.open,false);assert.equal(s.originalDOM,false);assert.deepEqual(s.writes,[]);
   return s;
  }
  async function projected(p,round){
   const c=el(p,'canvas'),hits=[],captions=[];
   await c.scrollIntoViewIfNeeded();captions.push(await caption(p));
   assert.equal(captions[0].intersectsLaterLowerBoard,false,JSON.stringify(captions[0]));
   if(S.staffCaption){
    const {size:[w,h],clefTranslations}=captions[0],first=M.measure(round,0);
    if(process.env.QA_GLYPHS){
     assert.equal(clefTranslations.length,2);
     for(const [i,v] of ['upper','lower'].entries()){
      const expected=S.scoreSurface(w,h,first,v).point(0,{treble:2,bass:6,alto:4,tenor:6}[round.clefs[v]])[1];
      assert.ok(Math.abs(expected-clefTranslations[i][1])<1e-8);
      assert.ok(clefTranslations[i][0]>=15&&clefTranslations[i][0]<33);
     }
    }
   }
   const draft=(await selected(p))[4];
   for(const t of [0,round.pickup,round.end-1]){
    await option(p,'position',t);await c.scrollIntoViewIfNeeded();
    const view=M.measure(round,t),b=await c.boundingBox();
    for(const v of ['upper','lower']){
     const band=S.scoreSurface(b.width,b.height,view,v);
     for(const [slot,step] of [[view.from,-3],[view.from,0],[view.to-1,12],[view.to-1,({treble:2,bass:6,alto:4,tenor:6})[round.clefs[v]]]]){
      const [u,h]=band.point(slot,step),x=Math.round(b.x+u),y=Math.round(b.y+h);
      assert.equal(await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,[x,y]),'cl-canvas',[x,y,b,view,v,step]);
      if(p.viewportSize().width<700)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
      const actual=await selected(p);
      assert.deepEqual(actual.slice(0,3),[v,slot,step],[p.viewportSize(),round.id,view,actual]);
      assert.match(actual[3],new RegExp(expectedLabel(round.clefs[v],step)+'$'));
      assert.equal(actual[4],draft);
      assert.ok(await p.evaluate(()=>clQA.events.findLast(e=>e.type==='pointerup'&&e.id==='cl-canvas').trusted));
      hits.push({v,slot,step,label:actual[3],x:u,y:h,space:band.space});
     }
    }
   }
   return {id:round.id,captions,hits};
  }
  const progress=x=>{if(process.env.QA_VERBOSE)console.error(x);};
  const views=[];
  if(!process.env.QA_AUDIO_ONLY)for(const w of [320,390,1440]){
   progress('projection '+w);
   const q=await setup(w),{p,c,obs}=q;
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
   assert.equal((await blind(p)).notes,'上声部暂空。下声部暂空。');
   assert.equal(await p.evaluate(()=>clQA.contexts.length),0);
   const guide=await projected(p,M.ROUNDS.guide);
   await score(p,M.ROUNDS.guide);await press(p,'grade');
   const mode=await el(p,'result').getAttribute('data-mode');
   assert.equal(mode,'unheard-draft');assert.equal(await el(p,'result').getAttribute('data-pass'),'true');
   await press(p,'transfer');assert.equal(await el(p,'transfer').getAttribute('aria-pressed'),'true');
   const transfer=await projected(p,M.ROUNDS.transfer);
   await blind(p);assert.equal(await el(p,'upper').isHidden(),true);assert.equal(await el(p,'lower').isHidden(),true);
   assert.deepEqual(obs,{foreign:[],err:[],media:[]});
   views.push({w,guide,transfer});await c.close();
  }
  if(process.env.QA_LAYOUT_ONLY){console.log(JSON.stringify({engine,version:b.version(),views},null,2));return;}
  const forced=[];
  for(const opt of [{forced:true},{noCanvas:true}]){
   const {p,c}=await setup(320,opt);
   assert.ok(await el(p,'fallback').isVisible());assert.ok(await el(p,'canvas').isHidden());
   await p.keyboard.press('Tab');await p.keyboard.press('Enter');
   assert.equal(await p.evaluate(()=>document.activeElement.id),'cl-editor');
   const s=p.locator('#cl-reference summary');await s.press('Enter');
   await p.waitForFunction(()=>document.querySelector('#cl-reference-content').textContent.includes('结构提示：原例'));
   await score(p,M.ROUNDS.guide);await press(p,'grade');
   assert.equal(await el(p,'result').getAttribute('data-mode'),'notation');assert.equal(await el(p,'result').getAttribute('data-pass'),'true');
   await s.press('Enter');await p.waitForFunction(()=>!document.querySelector('#cl-reference-content').textContent);await blind(p);await press(p,'reset');
   await score(p,M.ROUNDS.guide);await press(p,'grade');assert.equal(await el(p,'result').getAttribute('data-mode'),'notation');
   assert.equal(await p.evaluate(()=>clQA.contexts.length),0);
   forced.push(opt);await c.close();
  }
  progress('natural/canceled/reference');
  const q=await setup(390),{p,c,obs}=q;
  await blind(p);
  const state=()=>p.evaluate(()=>({frame:{positions:clQA.frames.at(-1)?.nodes,captions:clQA.frames.at(-1)?.calls.map(({text,x,y})=>[text,x,y])},n:clQA.notes,ctx:clQA.contexts.length,edges:clQA.edges,pending:clQA.pending,writes:clQA.writes,paint:clQA.frames.length,data:document.querySelector('#cl-canvas').toDataURL(),
   now:clQA.contexts[0]?.currentTime??null,events:clQA.events.slice(-5)}));
  const blankStaff=()=>p.waitForFunction(()=>clQA.pending===0&&clQA.frames.at(-1)?.nodes.length===1,undefined,{timeout:6000});
  const noReveal=(a,b)=>{
   assert.deepEqual(a.frame,b.frame);
   assert.equal(b.frame.positions.length,1);
   return a.data===b.data;
  };
  async function play(key,r,d=null,v='both'){
   const before=await state(),want=M.render(r,d,v),length=want.clicks.length+2*want.events.length;
   await press(p,key);await p.waitForFunction(()=>document.querySelector('#cl-audio').textContent.includes('正在试听'));
   const b=await state(),n=b.n.slice(before.n.length),offset=n[0].when;
   assert.equal(n.length,length);assert.equal(b.ctx,1);assert.ok(b.edges>0);assert.ok(b.events.some(x=>x.id==='cl-'+key&&x.trusted));
   const panned=[...want.clicks.map(v=>[v.accent?880:660,v.when,v.when+.035]),...want.events.flatMap(v=>{
    const f=440*2**((v.midi-69)/12);return [[f,v.when,v.end],[2*f,v.when,v.end]];
   })];
   panned.forEach(([f,t,d],i)=>{
    assert.ok(Math.abs(n[i].f-f)<.001);
    assert.ok(Math.abs(n[i].when-offset-t)<1e-9);
    assert.ok(Math.abs(n[i].stops[0][0]-offset-d)<1e-9);
   });
   return {before,notes:n,end:offset+want.events[0].when,offset,n:length};
  }
  await blankStaff();
  const g=M.ROUNDS.guide,t=M.ROUNDS.transfer,early=await play('hear',g);
  await el(p,'stop').focus();await p.keyboard.press('Escape');
  const stop=await state();
  assert.equal(stop.edges,0);assert.equal(await p.evaluate(()=>document.activeElement.id),'cl-hear');
  assert.ok(stop.now<early.end,JSON.stringify({now:stop.now,firstMusic:early.end}));
  assert.ok(stop.n.every(a=>a.stops.length===2));
  const rawEarly=noReveal(early.before,stop);await blind(p);
  await score(p,g);await press(p,'grade');
  const fastStatus={mode:await el(p,'result').getAttribute('data-mode'),label:await el(p,'result').textContent(),stopSec:stop.now,firstMusicSec:early.end};
  assert.equal(await el(p,'result').getAttribute('data-pass'),'true');
  assert.equal(fastStatus.mode,'unheard-draft');
  await press(p,'reset');
  // No model/pixels from source appear during a full audible guide solo.
  await blankStaff();
  const solo=await play('upper',g,null,'upper');await nap(1900);
  const during=await state(),rawSolo=noReveal(solo.before,during);
  await blind(p);await press(p,'stop');assert.equal((await state()).edges,0);
  await score(p,g);await press(p,'grade');
  assert.equal(await el(p,'result').getAttribute('data-mode'),'unheard-draft');
  await press(p,'reset');await blankStaff();
  progress('waiting native full guide');
  const full=await play('hear',g);
  await p.waitForFunction(()=>document.querySelector('#cl-audio').textContent.includes('播放结束'),undefined,{timeout:13500});
  const natural=await state();assert.equal(natural.edges,0);
  const rawNatural=noReveal(full.before,natural);await blind(p);
  assert.ok(natural.n.slice(full.before.n.length).every(a=>a.stops.length===1));
  await score(p,g);await press(p,'grade');
  const fullStatus={mode:await el(p,'result').getAttribute('data-mode'),label:await el(p,'result').textContent()};
  assert.equal(fullStatus.mode,'listening-input');
  assert.match(fullStatus.label,/完整播放原题/);progress(JSON.stringify({fastStatus,fullStatus}));
  await press(p,'reset');
  const makeNote=async(v,t,step,alter,dur)=>{
   await option(p,'part',v);await option(p,'position',t);await option(p,'line',step);
   await option(p,'alter',alter);await option(p,'duration',dur);await press(p,'place');
  };
  await makeNote('upper',2,4,0,2);
  await makeNote('lower',2,6,0,2);
  await makeNote('upper',3,4,0,2);
  assert.match(await el(p,'edit-status').textContent(),/盖住同一谱架/);
  assert.match(await el(p,'notes').textContent(),/上声部 · 格 2 · C4 · 2 格下声部 · 格 2 · F3 · 2 格/);
  const d={upper:[{at:2,dur:2,step:4,alter:0}],lower:[{at:2,dur:2,step:6,alter:0}]};
  const originalDraft=await play('draft',g,d);
  await makeNote('upper',2,4,1,2);
  assert.equal((await state()).edges,0);
  assert.match(await el(p,'notes').textContent(),/上声部 · 格 2 · C♯4 · 2 格下声部 · 格 2 · F3 · 2 格/);
  const newDraft=await play('draft',g,{...d,upper:[{...d.upper[0],alter:1}]});
  await press(p,'stop');
  assert.equal((await state()).edges,0);
  const one=originalDraft.notes.slice(-4).map(a=>a.f),two=newDraft.notes.slice(-4).map(a=>a.f);
  assert.deepEqual(one.slice(0,2),two.slice(0,2));
  assert.notDeepEqual(one.slice(2),two.slice(2));
  await score(p,g);await press(p,'grade');assert.equal(await el(p,'result').getAttribute('data-pass'),'true');
  await press(p,'transfer');
  await option(p,'dominant',1);await option(p,'tonic',2);await press(p,'grade');
  const blankGrade=await el(p,'errors').locator('li').allTextContents();
  assert.ok(blankGrade.some(x=>x.includes('漏写'))&&!blankGrade.some(x=>/格\s+\d+[:：]/.test(x)));
  await press(p,'reset');
  const pset=M.render(t),tempoInfo=await el(p,'info').textContent();
  assert.match(tempoInfo,/116/);
  assert.ok(Math.abs(pset.step-20/116)<1e-12);
  const a=await play('hear',t);
  const compoundAccentInterval=a.notes[3].when-a.notes[0].when;
  assert.ok(Math.abs(compoundAccentInterval-60/116)<1e-9);
  assert.ok(Math.abs(a.notes[6].when-a.notes[0].when-120/116)<1e-9);
  await p.evaluate(activeCount=>addEventListener('pagehide',e=>sessionStorage.setItem('__clQAExit',JSON.stringify({trusted:e.isTrusted,persisted:e.persisted,edges:clQA.edges,frames:clQA.pending,
   stopped:clQA.notes.slice(-activeCount).every(n=>n.stops.length===2),writes:clQA.writes})),{once:true}),a.n);
  await p.locator('.cl-bar>a').click();await p.waitForURL(origin+'/index.html');
  const exit=await p.evaluate(()=>{const key='__clQAExit',x=JSON.parse(sessionStorage.getItem(key));sessionStorage.removeItem(key);return x;});
  assert.ok(exit?.trusted);assert.equal(exit.edges,0);assert.equal(exit.frames,0);assert.equal(exit.stopped,true);assert.deepEqual(exit.writes,[]);
  assert.deepEqual(obs,{foreign:[],err:[],media:[]});
  await c.close();
  console.log(JSON.stringify({engine,version:b.version(),views,forced,fastStatus,fullStatus,normalGuideStarts:early.n,soloStarts:solo.n,transferStarts:a.n,compoundAccentInterval,tempoInfo,
   exactDraftVoiceHzBefore:one,exactDraftVoiceHzAfter:two,blankMissingFeedback:blankGrade,pausedBeforeOriginalAppeared:true,blindCanvasCommandsIdentical:true,canvasPngIdentical:{early:rawEarly,solo:rawSolo,natural:rawNatural},roomRepaints:{early:stop.paint-early.before.paint,solo:during.paint-solo.before.paint,natural:natural.paint-full.before.paint},exit},null,2));
 }finally{await b?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
