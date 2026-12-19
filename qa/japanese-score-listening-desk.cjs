'use strict';
const pw=require('playwright'),A=require('assert/strict'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6591),base='http://127.0.0.1:'+port;
const {spawn}=require('node:child_process'),{once}=require('node:events');
const GUIDE={rScore:'r-wagaku',rAudio:'r-ndl-1925',eScore:'e-wagaku',eAudio:'e-geidai-sho',line:'left',bed:'right',witness:'w2'};
const XFER={rScore:'r-geidai-kinko-tozan',rAudio:'r-ndl-1949',eScore:'e-geidai-1922',eAudio:'e-geidai-percussion',line:'right',bed:'left',witness:'w3'};
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),env:{...process.env,PORT:String(port)},stdio:'ignore'});
 let b;
 try{
 for(let i=0;i<140;i++){
  if(await fetch(base+'/').then(r=>r.ok).catch(()=>false))break;
  if(i===139)throw Error('Local fixture server unavailable');
  await new Promise(r=>setTimeout(r,50));
 }
 b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
 async function run(kind){
  const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:kind==='main'?'no-preference':'reduce',forcedColors:kind==='forced'?'active':'none'});
  await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  const errs=[],net=[];p.on('pageerror',e=>errs.push(e.message));p.on('request',r=>net.push(r.url()));
  await p.addInitScript(kind=>{
   if(kind==='nocanvas')HTMLCanvasElement.prototype.getContext=()=>null;
   const q=window.jslTrace={starts:[],cuts:0,touches:0,pan:[],clocks:0};
   const Base=window.AudioContext??window.webkitAudioContext;
   const Probe=class extends Base{
    constructor(...a){super(...a);q.clocks++;}
    createBufferSource(){
     const n=super.createBufferSource(),a=n.start.bind(n),z=n.stop.bind(n);
     n.start=(at,...o)=>{q.starts.push({at,duration:n.buffer.duration});return a(at,...o);};
     n.stop=(...o)=>{if(!o.length)q.cuts++;return z(...o);};return n;
    }
    createStereoPanner(){const n=super.createStereoPanner();q.pan.push(n);return n;}
   };
   if(window.AudioContext)window.AudioContext=Probe;else window.webkitAudioContext=Probe;
   document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='jsl-canvas')q.touches++;},true);
  },kind);
  const trace=()=>p.evaluate(()=>{const q=jslTrace;return {starts:q.starts,cuts:q.cuts,touches:q.touches,pan:q.pan.map(n=>n.pan.value),clocks:q.clocks};});
  await p.goto(base+'/japanese-score-listening-desk.html');
  const $=k=>p.locator('#jsl-'+k),sel=(k,v)=>$(k).selectOption(String(v)),
   ata=(k,a,v)=>p.waitForFunction(([k,a,v])=>document.getElementById('jsl-'+k)?.getAttribute('data-'+a)===v,[k,a,v],{timeout:16000,polling:22});
  await $('field').locator('option').nth(1).waitFor({state:'attached'});
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);A.equal((await trace()).clocks,0);
  A.ok(net.every(u=>u.startsWith(base)));A.equal(await p.locator('iframe').count(),0);
  const row=k=>p.locator('#jsl-drafts [data-field="'+k+'"]');
  async function write(k,v){
   const a=['rScore','rAudio'].includes(k)?'a':'b';
   if(await $('board').inputValue()!==a)await sel('board',a);
   await sel('field',k);await sel('value',v);await $('commit').click();
  }
  const claim=async v=>{for(const [k,x] of Object.entries(v))await sel(k,x);await $('write-claim').click();};
  const play=async(k,proof)=>{await $('play-'+k).click();await ata('audio','active','true');await ata('play-proof',proof,'true');};
  if(kind!=='main'){
   A.equal(await $('canvas').isVisible(),false);A.equal(await $('fallback').isVisible(),true);
   await write('rScore','r-wagaku');
   A.equal(await row('rScore').getAttribute('data-value'),'r-wagaku');
   await $('return-controls').click();A.equal(await p.evaluate(()=>document.activeElement.id),'jsl-value');
   A.deepEqual(errs,[]);await p.close();return {kind,nativeOriginalEquivalence:true};
  }
  async function tap(k,v){
   await $('canvas').scrollIntoViewIfNeeded();
   const q=await p.evaluate(async ([k,v])=>{
    const {projectJapaneseScoreDesk}=await import('/src/japanese-score-listening-desk-scene.js');
    const e=k=>document.getElementById('jsl-'+k),c=e('canvas'),r=c.getBoundingClientRect(),
     fields=[...e('field').options].map(o=>o.value),values=[...e('value').options].map(o=>o.value).filter(Boolean),
     p=projectJapaneseScoreDesk(c.clientWidth,c.clientHeight,{fields,values,fieldBank:+e('field-bank').value,valueBank:+e('value-bank').value});
    const t=p.targets.find(t=>t.kind===k&&t.value===v);
    return {x:r.left+c.clientLeft+t.x,y:r.top+c.clientTop+t.y,w:t.w,h:t.h};
   },[k,v]);A.ok(q.w>=44&&q.h>=44&&q.y>=0&&q.y<568,JSON.stringify(q));await p.touchscreen.tap(q.x,q.y);
  }
  await tap('value','r-wagaku');A.equal(await $('value').inputValue(),'r-wagaku');
  A.equal(await row('rScore').getAttribute('data-value'),'');
  await $('canvas').focus();await p.keyboard.press('Enter');A.equal(await p.evaluate(()=>document.activeElement.id),'jsl-commit');
  await p.keyboard.press('Enter');A.equal(await row('rScore').getAttribute('data-value'),'r-wagaku');
  await tap('board','b');A.equal(await $('board').inputValue(),'b');
  await tap('field','line');A.equal(await $('field').inputValue(),'line');
  await tap('value','left');A.equal(await $('value').inputValue(),'left');await $('commit').click();
  for(const [k,v] of Object.entries({...GUIDE,rScore:'r-geidai-kinko-tozan'}))await write(k,v);
  await claim({date:'release-not-origin',performance:'only-sho',scope:'local-role-not-tradition'});
  await play('a','a-full');
  await $('play-b').click();await ata('audio','active','true');await write('bed','left');
  await ata('audio','active','false');A.equal(await $('play-proof').getAttribute('data-a-full'),'true');A.equal(await $('play-proof').getAttribute('data-b-full'),'false');
  await write('bed','right');await play('b','b-full');await play('b-without-bed','b-without-bed');
  await $('check').click();A.equal(await $('result').getAttribute('data-pass'),'false');A.equal(await $('result').getAttribute('data-heard'),'true');
  A.equal(await $('result').getAttribute('data-source'),'false');
  await write('rScore','r-wagaku');await $('check').click();A.equal(await $('result').getAttribute('data-pass'),'true');
  const guide=await trace();A.equal(guide.touches,4);A.ok(guide.cuts>0);
  const r=(v)=>Math.round(v*100)/100;
  A.ok(guide.pan.some(v=>r(v)===-.56)&&guide.pan.some(v=>r(v)===.56));
  await $('transfer').click();A.equal(await $('play-proof').getAttribute('data-a-full'),'false');
  for(const [k,v] of Object.entries(XFER))await write(k,v);
  await claim({date:'manuscript-not-origin',performance:'three-percussion-only',scope:'local-role-not-tradition'});
  for(const [k,s] of [['a','a-full'],['b','b-full'],['b-without-bed','b-without-bed']])await play(k,s);
  await $('check').click();A.equal(await $('result').getAttribute('data-pass'),'true');A.ok(net.every(u=>u.startsWith(base)));
  const final=await trace();A.deepEqual(errs,[]);
  A.equal(await p.locator('#jsl-program [data-scope="b-full"]').getAttribute('data-line-pan'),'0.56');
  A.equal(await p.locator('#jsl-program [data-scope="b-full"]').getAttribute('data-bed-pan'),'-0.56');
  await p.close();return {kind,trueTouches:guide.touches,originalNativeSources:final.starts.length,cutsAfterReseat:guide.cuts,correctAudioWrongArchiveRejected:true,externalRequests:0,controlScopeIndependent:true,transferOppositePan:true};
 }
 for(const k of ['main','nocanvas',...(engine==='chromium'?['forced']:[])])console.log(engine,JSON.stringify(await run(k)));
 }finally{if(b)await b.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
