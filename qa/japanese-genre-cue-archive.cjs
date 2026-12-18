const assert=require('node:assert/strict'),path=require('node:path');
const {spawn}=require('node:child_process'),{createServer}=require('node:http'),{once}=require('node:events');
const {createReadStream}=require('node:fs'),{stat}=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),slug='japanese-genre-cue-archive',port=Number(process.env.QA_PORT||4714);
const base='http://127.0.0.1:'+port,url=base+'/'+slug+'.html';
let host;
async function launch(){
 if(!process.env.QA_STATIC){host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});return;}
 host=createServer(async(req,res)=>{
  const p=new URL(req.url,base).pathname;
  if(![slug+'.html','assets/overtone.svg'].includes(p.slice(1))&&!p.startsWith('/src/'+slug+'-')&&p!=='/src/'+slug+'.css')return void res.writeHead(404).end();
  const abs=path.resolve(root,'.'+p);try{if(!abs.startsWith(root+'/')||!(await stat(abs)).isFile())throw Error();}catch{return void res.writeHead(404).end();}
  res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml'})[path.extname(abs)]);
  createReadStream(abs).pipe(res);
 });
 host.listen(port,'127.0.0.1');await once(host,'listening');
}
async function ready(){for(let i=0;i<72;i++){try{if((await fetch(url)).ok)return;}catch{}await new Promise(r=>setTimeout(r,56));}throw Error('not served');}
const $=(p,id)=>p.locator('#jg-'+id);
const close=(a,b,tol=.00001)=>assert.ok(Math.abs(a-b)<=tol,a+' != '+b);
const watchOsc=()=>{
 const op=OscillatorNode.prototype,start=op.start,stop=op.stop,ap=AudioParam.prototype,connect=AudioNode.prototype.connect;
 const records=new WeakMap(),where=new WeakMap(),params=new WeakMap();window.nodesPlayed=[];
 for(const nm of ['linearRampToValueAtTime','setValueAtTime']){
  const fn=ap[nm];
  ap[nm]=function(amp,at){const list=params.get(this)??[];list.push([amp,at]);params.set(this,list);return fn.call(this,amp,at);};
 }
 AudioNode.prototype.connect=function(dst,...xs){if(this instanceof OscillatorNode&&dst instanceof GainNode)where.set(this,dst.gain);return connect.call(this,dst,...xs);};
 op.start=function(on){const p={on,hz:this.frequency.value,gain:params.get(where.get(this))};records.set(this,p);nodesPlayed.push(p);return start.call(this,on);};
 op.stop=function(off){const p=records.get(this);if(p&&typeof off==='number'&&p.off===undefined)p.off=off;return stop.call(this,off);};
};
const A={g:{band:[1,7],marks:[0,4,8]},j:{band:[4,10]},tags:{g1:'rest',g2:'unknown',j3:'infer'}};
const B={g:{band:[4,11],marks:[1,6,11]},j:{band:[6,12]},tags:{g3:'infer',j2:'unknown',j1:'rest'}};
async function pin(p,id,kind){
 await $(p,'cards').locator('[data-id="'+id+'"]').tap();await $(p,'tag').selectOption(kind);await $(p,'pin').tap();
}
async function check(p,result){await $(p,'check').tap();assert.equal(await $(p,'result').getAttribute('data-pass'),String(result),await $(p,'errors').innerText());}
async function live(p,caseId,genre,draft,kind,scope='all'){
 await $(p,'stem').selectOption(scope);
 const expected=await p.evaluate(async({caseId,genre,draft,kind,scope})=>{
  const {CASES,audioPlan,hz}=await import('/src/japanese-genre-cue-archive-model.js');
  const plan=audioPlan(CASES[caseId],genre,draft,{mode:kind==='reference'?'reference':'draft',hypothesis:kind==='hyp',scope});
  return plan.events.flatMap(x=>[1,({frame:3,sangen:3})[x.voice]??2].map(r=>({on:x.on,off:x.off,hz:hz(x.pitch)*r})));
 },{caseId,genre,draft,kind,scope});
 assert.ok(expected.length>0);
 await p.evaluate(()=>nodesPlayed.length=0);await $(p,kind).tap();
 await p.waitForFunction(n=>nodesPlayed.length>=n,expected.length);
 const observed=await p.evaluate(()=>nodesPlayed),first=observed[0].on-expected[0].on;
 assert.equal(observed.length,expected.length);
 for(const [i,e] of observed.entries()){
  const w=expected[i];close(e.hz,w.hz,.00026);close(e.on-first,w.on);close(e.off-first,w.off);
  close(e.gain.at(-1)[0],0);close(e.gain.at(-1)[1],e.off);
 }
 await $(p,'stop').tap();assert.match(await $(p,'audio').innerText(),/已停止/);
 return observed.length;
}
async function pcm(p){
 return p.evaluate(async({A,B})=>{
  const {CASES,audioPlan}=await import('/src/japanese-genre-cue-archive-model.js');
  const {schedule}=await import('/src/japanese-genre-cue-archive-audio.js');
  const sr=48000,out={};
  const opts=(scope,extra={})=>({scope,...extra});
  async function render(c,g,d,o={}){
   const plan=audioPlan(c,g,d,o),ctx=new OfflineAudioContext(1,Math.ceil(plan.duration*sr),sr);
   schedule(ctx,ctx.destination,plan,0);return (await ctx.startRendering()).getChannelData(0);
  }
  function stats(a,b,t1,t2){
   let sum=0,pk=0,N=0;
   for(let i=Math.ceil(t1*sr);i<Math.ceil(t2*sr);i++){
    const x=Math.abs(a[i]-(b?.[i]??0));
    sum+=x*x;pk=Math.max(pk,x);N++;
   }
   return {rms:Math.sqrt(sum/N),pk};
  }
  for(const [id,d] of [['guide',A],['transfer',B]]){
   const c=CASES[id],U=c.g.unit,V=c.j.unit,[lo,hi]=c.j.span,local=c.exhibits.find(x=>x.tag==='infer');
   const bad={...d,j:{band:[lo+1,hi]}},badTag={...d,tags:{...d.tags,[local.id]:'unknown'}};
   const [song,leak,pluck,koto,reed,sho,frame,hyp,plain,missing]=await Promise.all([
    render(c,'j',d,opts('song')),render(c,'j',bad,opts('song')),render(c,'j',d,opts('sangen')),render(c,'j',d,opts('koto')),
    render(c,'g',d,opts('reed')),render(c,'g',d,opts('wrap')),render(c,'g',d,opts('frame')),
    render(c,local.genre,d,{hypothesis:true}),render(c,local.genre,d),render(c,local.genre,badTag,{hypothesis:true}),
   ]);
   const [start,end]=c.g.need,[on,len]=local.clip,step=c[local.genre].unit,pulse=c.g.pulses[1];
   out[id]={
    voiceRest:stats(song,null,lo*V,hi*V),voiceBefore:stats(song,null,.2*V,(lo-.1)*V),voiceAfter:stats(song,null,(hi+.1)*V,(c.j.size-.1)*V),
    leakingVoice:stats(leak,song,lo*V,(lo+1)*V),sangenContinues:stats(pluck,null,lo*V,hi*V),kotoContinues:stats(koto,null,lo*V,hi*V),
    reedOverlap:stats(reed,null,(start+.15)*U,(end-.15)*U),shoOverlap:stats(sho,null,(start+.15)*U,(end-.15)*U),
    behindPulse:stats(frame,null,(pulse+.51)*U,(pulse+1.21)*U),atPulse:stats(frame,null,(pulse+.07)*U,(pulse+.38)*U),
    optionalOnly:stats(hyp,plain,(on+.02)*step,(on+len-.02)*step),
    optionalOutside:stats(hyp,plain,0,(on-.04)*step),noHypothesisSound:stats(missing,plain,0,c[local.genre].size*step),
   };
  }
  return out;
 },{A,B});
}
(async()=>{
 let browser;
 try{
  await launch();await ready();browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:320,height:720},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.addInitScript(watchOsc);await p.goto(url);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await $(p,'canvas').getAttribute('data-renderer'),'genre-perspective');
  await check(p,false);
  await $(p,'end').selectOption('7');await $(p,'begin').selectOption('1');
  // A 320px touch in the actual projected short-pluck rail, not the native control row.
  const cv=$(p,'canvas');await cv.scrollIntoViewIfNeeded();
  const point=await p.evaluate(async()=>{
   const node=document.getElementById('jg-canvas'),{geometry}=await import('/src/japanese-genre-cue-archive-scene.js');
   return geometry(node.clientWidth,node.clientHeight,12).line(.52,'pulse');
  });
  await cv.tap({position:{x:point[0],y:point[1]}});
  assert.equal(await $(p,'pulses').locator('[data-tick="0"]').getAttribute('aria-pressed'),'true');
  for(const t of [1,8])await $(p,'pulses').locator('[data-tick="'+t+'"]').tap();
  assert.match(await $(p,'draft-summary').innerText(),/短拨起点 0、4、8/);
  const count={};
  count.gGuide=await live(p,'guide','g',A,'play');
  await $(p,'j').tap();assert.ok(await $(p,'pulse-wrap').isHidden());
  await $(p,'end').selectOption('10');
  // Actual CDP touch drag of the different Jiuta curtain control from tick 2 to tick 4.
  await cv.scrollIntoViewIfNeeded();const r=await cv.boundingBox(),cp=await p.evaluate(async()=>{
   const node=document.getElementById('jg-canvas'),{geometry}=await import('/src/japanese-genre-cue-archive-scene.js');
   const g=geometry(node.clientWidth,node.clientHeight,14);return [g.line(2,'a'),g.line(4,'a')];
  });
  const conn=await p.context().newCDPSession(p),pt=([x,y])=>({x:Math.round(r.x+x),y:Math.round(r.y+y)});
  await conn.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt(cp[0])]});
  await conn.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[pt(cp[1])]});
  await conn.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await $(p,'begin').inputValue(),'4');
  await pin(p,'g1','rest');await pin(p,'g2','rest');await pin(p,'j3','infer');
  await check(p,false);assert.match(await $(p,'errors').innerText(),/G2/);
  await pin(p,'g2','unknown');await check(p,true);
  count.jGuide=await live(p,'guide','j',A,'play');
  count.jGuideHyp=await live(p,'guide','j',A,'hyp');
  count.jGuideSong=await live(p,'guide','j',A,'play','song');
  await $(p,'transfer').tap();assert.ok(await $(p,'coach').isHidden());
  assert.equal(await $(p,'written').getAttribute('open'),null);
  await $(p,'end').selectOption('11');await $(p,'begin').selectOption('4');
  for(const t of [0,5,10,1,6,11])await $(p,'pulses').locator('[data-tick="'+t+'"]').tap();
  await pin(p,'g3','infer');await pin(p,'j2','unknown');await pin(p,'j1','rest');
  await check(p,false);
  count.gHeld=await live(p,'transfer','g',B,'play');
  count.gHeldHyp=await live(p,'transfer','g',B,'hyp');
  await $(p,'j').tap();await $(p,'end').selectOption('12');await $(p,'begin').selectOption('5');
  await check(p,false);assert.match(await $(p,'errors').innerText(),/过早撤声/);
  await $(p,'begin').selectOption('6');await check(p,true);
  count.jHeld=await live(p,'transfer','j',B,'play');
  await p.evaluate(()=>nodesPlayed.length=0);await $(p,'hyp').tap();
  assert.match(await $(p,'audio').innerText(),/没有已归类/);assert.equal(await p.evaluate(()=>nodesPlayed.length),0);
  const waves=await pcm(p);
  for(const x of Object.values(waves)){
   for(const k of ['voiceRest','behindPulse','optionalOutside','noHypothesisSound'])assert.ok(x[k].pk<.000002,JSON.stringify(x));
   for(const k of ['voiceBefore','voiceAfter','sangenContinues','kotoContinues','reedOverlap','shoOverlap','atPulse','optionalOnly','leakingVoice'])
    assert.ok(x[k].rms>.01,JSON.stringify(x));
  }
  const no=await browser.newPage({viewport:{width:320,height:720},reducedMotion:'reduce'});
  no.on('pageerror',e=>errors.push(String(e)));
  await no.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
  await no.goto(url);assert.ok(await $(no,'fallback').isVisible());
  await no.keyboard.press('Tab');assert.equal(await no.evaluate(()=>document.activeElement.className),'jg-skip');await no.keyboard.press('Enter');
  assert.equal(await no.evaluate(()=>document.activeElement.id),'jg-native');
  await $(no,'begin').focus();await no.keyboard.press('Home');await no.keyboard.press('ArrowDown');await no.keyboard.press('Enter');
  assert.match(await $(no,'draft-summary').innerText(),/格 1–5/);
  await $(no,'play').focus();await no.keyboard.press('Enter');
  assert.match(await $(no,'audio').innerText(),/声音无法启用.*不把它称为试听/);
  await $(no,'written').locator('summary').focus();await no.keyboard.press('Enter');
  assert.match(await $(no,'readout').innerText(),/篳篥.*旋律角色/);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({count,pcm:waves,touchPulseAndCurtain320:true,unseenCaseChanged:true,mislabeledUnknownRejected:true,noCanvasNoAudioKeyboard:true,errors}));
 }finally{await browser?.close();if(host?.close)host.close();else host?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
