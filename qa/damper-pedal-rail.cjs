const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createServer}=require('node:http'),{once}=require('node:events');
const {createReadStream}=require('node:fs');const {stat}=require('node:fs/promises');
const path=require('node:path');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),slug='damper-pedal-rail',port=Number(process.env.QA_PORT||4636),base='http://127.0.0.1:'+port,url=base+'/'+slug+'.html';
let host;
async function launch(){
 if(!process.env.QA_STATIC){host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});return;}
 host=createServer(async(req,res)=>{
  const p=new URL(req.url,base).pathname;
  if(![slug+'.html','styles.css','assets/overtone.svg'].includes(p.slice(1))&&!p.startsWith('/src/'+slug+'-')&&p!=='/src/'+slug+'.css')return void res.writeHead(404).end();
  const abs=path.resolve(root,'.'+p);
  try{if(!abs.startsWith(root+'/')||!(await stat(abs)).isFile())throw Error();}catch{return void res.writeHead(404).end();}
  res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml'})[path.extname(abs)]);
  createReadStream(abs).pipe(res);
 });
 host.listen(port,'127.0.0.1');await once(host,'listening');
}
async function ready(){for(let i=0;i<70;i++){try{if((await fetch(url)).ok)return;}catch{}await new Promise(r=>setTimeout(r,52));}throw Error('not served');}
const $=(p,k)=>p.locator('#dp-'+k);
const e=(p,id)=>p.locator('[data-note="'+id+'"] [data-kind=end]');
const guide=[['c',48,0,2],['e',64,0,3],['g',67,1,3],['bridge',72,5,13],['f',53,12,14],['a',69,12,15],['c2',60,13,16],['a2',69,18,19]];
const hold=[['d',50,0,2],['f',65,1,3],['a',57,1,3],['bridge',69,6,11],['low-a',45,9,11],['cis',61,9,12],['g',67,10,13],['e',64,14,17],
 ['bridge2',57,16,21],['d2',50,19,22],['f2',65,19,23],['a2',69,20,23],['f3',65,24,26],['d3',62,26,28]];
const q=(x,y,d=.000001)=>assert.ok(Math.abs(x-y)<d,x+' != '+y);
async function contact(p,at,down){await $(p,'tick').selectOption(String(at));await $(p,down?'down':'up').tap();}
async function pair(p,a,b){await contact(p,a,true);await contact(p,b,false);}
async function grade(p,pass){await $(p,'check').tap();assert.equal(await $(p,'result').getAttribute('data-passed'),String(pass));}
async function listen(p,button,score,ends,bpm){
 await p.evaluate(()=>voices.length=0);await $(p,button).tap();
 await p.waitForFunction(n=>voices.length===n,score.length*2);
 const nodes=await p.evaluate(()=>voices),clock=nodes[0].on,step=60/bpm/4;
 for(const [i,[id,midi,on,up]] of score.entries()){
  for(const h of [0,1]){
   const node=nodes[i*2+h];
   q(node.on-clock,on*step);q(node.off-clock,ends[i]*step);
   q(node.freq,440*2**((midi-69)/12)*(h?3:1),.00026);
   q(node.ramps.at(-1)[0],.0001);q(node.ramps.at(-1)[1],node.off);
  }
 }
 await p.keyboard.press('Escape');assert.match(await $(p,'audio').innerText(),/已停止/);
 return nodes;
}
const inject=()=>{
 const op=OscillatorNode.prototype,start=op.start,stop=op.stop;
 const ap=AudioParam.prototype,ramp=ap.exponentialRampToValueAtTime;
 const np=AudioNode.prototype,connect=np.connect;
 const envelopes=new WeakMap(),schedules=new WeakMap(),records=new WeakMap();window.voices=[];
 ap.exponentialRampToValueAtTime=function(x,t){const list=schedules.get(this)??[];list.push([x,t]);schedules.set(this,list);return ramp.call(this,x,t);};
 np.connect=function(dst,...rest){if(this instanceof OscillatorNode&&dst instanceof GainNode)envelopes.set(this,dst.gain);return connect.call(this,dst,...rest);};
 op.start=function(on){const k={on,freq:this.frequency.value,ramps:schedules.get(envelopes.get(this))};records.set(this,k);voices.push(k);return start.call(this,on);};
 op.stop=function(off){const k=records.get(this);if(k&&typeof off==='number'&&k.off===undefined)k.off=off;return stop.call(this,off);};
};
(async()=>{let browser;
try{
 await launch();await ready();browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
 const p=await browser.newPage({viewport:{width:320,height:710},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.addInitScript(inject);
 await p.goto(url);const cv=$(p,'canvas');assert.equal(await cv.getAttribute('data-renderer'),'perspective');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await grade(p,false);
 assert.equal(await listen(p,'dry',guide,guide.map(n=>n[3]),92).then(r=>r.length),16);
 await $(p,'tool-down').tap();await cv.scrollIntoViewIfNeeded();
 const at=await p.evaluate(async()=>{
  const r=document.getElementById('dp-canvas').getBoundingClientRect();
  const {railPoint}=await import('/src/damper-pedal-rail-scene.js');
  return railPoint(Math.round(r.width),Math.round(r.height),0,1);
 });
 await cv.tap({position:{x:at[0],y:at[1]}});
 assert.match(await $(p,'selection').innerText(),/格 1.*下踏/);
 await contact(p,11,false);await pair(p,13,22);await grade(p,true);await $(p,'save').tap();
 await $(p,'reset').tap();await pair(p,0,12);await pair(p,14,24);await grade(p,true);
 await $(p,'compare').tap();assert.equal(await $(p,'result').getAttribute('data-compared'),'true');
 await listen(p,'a',guide,[11,11,11,22,22,18,22,22],92);
 await listen(p,'draft',guide,[12,12,12,13,24,18,24,24],92);
 await $(p,'reset').tap();await pair(p,1,13);await grade(p,false);
 assert.equal(await e(p,'bridge').innerText(),'13');assert.equal(await e(p,'f').innerText(),'14');
 await listen(p,'draft',guide,[13,13,13,13,14,15,16,19],92);
 await $(p,'reset').tap();await pair(p,0,28);await grade(p,false);
 assert.match(await $(p,'feedback').innerText(),/原谱留白|应静默的留白/);

 await $(p,'transfer').tap();assert.ok(await $(p,'example').isHidden());assert.ok(await $(p,'coach').isHidden());
 assert.equal(await e(p,'f2').innerText(),'23');
 for(const [a,b] of [[1,8],[10,18],[20,29]])await pair(p,a,b);
 await grade(p,true);await $(p,'save').tap();
 const nodes=await listen(p,'a',hold,[8,8,8,18,18,18,18,18,29,29,24,29,29,29],108);
 q(nodes[20].off,nodes[24].on);q(nodes[20].freq,nodes[24].freq);
 await $(p,'reset').tap();
 for(const [a,b] of [[0,9],[11,19],[22,31]])await pair(p,a,b);
 await grade(p,true);await $(p,'compare').tap();assert.equal(await $(p,'result').getAttribute('data-compared'),'true');
 await listen(p,'draft',hold,[9,9,9,19,19,19,19,19,21,31,24,31,31,31],108);

 const fallback=await browser.newPage({viewport:{width:320,height:710},reducedMotion:'reduce'});
 await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
 await fallback.goto(url);assert.ok(await $(fallback,'fallback').isVisible());
 await fallback.keyboard.press('Tab');assert.equal(await fallback.evaluate(()=>document.activeElement.className),'dp-skip');
 await fallback.keyboard.press('Enter');assert.equal(await fallback.evaluate(()=>document.activeElement.id),'dp-edit');
 await $(fallback,'tick').focus();await fallback.keyboard.press('Home');await fallback.keyboard.press('ArrowDown');await fallback.keyboard.press('Enter');
 await $(fallback,'down').focus();await fallback.keyboard.press('Enter');assert.match(await $(fallback,'marks').innerText(),/格 1 下踏/);
 await $(fallback,'dry').focus();await fallback.keyboard.press('Enter');assert.match(await $(fallback,'audio').innerText(),/声音不可用/);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({projectedDownContact320:true,dryVsTwoPassingGuidedAndHeldOut:true,
  simultaneouslyReleasedKeyNoTailButOtherHandStillSounds:true,actualFullStopAndGainEndVerified:true,heldOutSamePitchNoLayer:true,
  washesPastClearanceRejected:true,noCanvasNoAudioKeyboard:true,errors}));
}finally{await browser?.close();if(host?.close)host.close();else host?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
