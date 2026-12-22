const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5185),base='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#brs-'+id);
const guide={
 good:[[0,4,2,6,'D'],[4,6,6,4,'U'],[6,10,4,8,'D'],[14,18,1,5,'D'],[18,22,5,2,'U'],[22,24,2,4,'D']],
 lift:[12,14,8,1],
};
const transfer={
 good:[[0,3,10,4,'U'],[3,6,4,8,'D'],[6,9,8,2,'U'],[12,17,10,4,'U'],[17,20,4,9,'D'],[20,24,9,4,'U']],
 lift:[9,11,2,10],
};
async function pageReady(p){
 const bad=[],outside=[];
 p.on('pageerror',e=>bad.push(e.message));
 await p.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
 assert.equal((await p.goto(base+'/bowing-rail-studio.html')).status(),200);await $(p)('direction').locator('option').nth(2).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(bad,[]);assert.deepEqual(outside,[]);};
}
async function contains(p,id,frag){await p.waitForFunction(([id,f])=>document.getElementById('brs-'+id).textContent.includes(f),[id,frag],{timeout:12000});}
async function put(p,kind,row){
 const loc=$(p),[a,b,c,d,dir]=row;
 await loc('mode').selectOption(kind);
 for(const [id,n] of [['start-tick',a],['end-tick',b],['start-pos',c],['end-pos',d]])await loc(id).selectOption(String(n));
 if(dir)await loc('direction').selectOption(dir);
 await loc('commit').press('Enter');
}
async function program(p,data,firstSplit=false,lift=data.lift){
 const strokes=firstSplit?[[0,2,2,6,'D'],[2,6,6,4,'U'],...data.good.slice(2)]:data.good;
 for(const row of strokes)await put(p,'sound',row);
 if(lift)await put(p,'retake',lift);
}
async function check(p,ok){
 const loc=$(p);await loc('check').press('Enter');assert.equal(await loc('result').getAttribute('data-pass'),String(ok),await loc('errors').innerText());
}
async function live(p){
 const loc=$(p),done=await pageReady(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.equal(await loc('transfer').isDisabled(),true);
 await loc('canvas').scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>document.getElementById('brs-canvas').height>230);
 const xy=await p.evaluate(async()=>{
  const c=document.getElementById('brs-canvas'),b=c.getBoundingClientRect(),{CASES,publicMeta}=await import('/src/bowing-rail-studio-model.js');
  const {projectBowingControls}=await import('/src/bowing-rail-studio-scene.js');
  const v=id=>document.getElementById('brs-'+id).value,meta=publicMeta(CASES.guide);
  const g=projectBowingControls(b.width-c.clientLeft*2,b.height-c.clientTop*2,{
    meta,draft:{strokes:[],retake:null},selection:{which:'start',start:Number(v('start-tick')),end:Number(v('end-tick')),
    from:Number(v('start-pos')),to:Number(v('end-pos')),mode:'sound',dir:null}});
  const w=g.controls.find(a=>a.kind==='endpoint'&&a.position>0);
  return {x:b.x+c.clientLeft+w.x,y:b.y+c.clientTop+w.y,w:w.right-w.left,h:w.bottom-w.top,pos:w.position};
 });
 assert.ok(xy.w>=44-1e-7&&xy.h>=44-1e-7);
 await p.touchscreen.tap(xy.x,xy.y);assert.equal(await loc('start-pos').inputValue(),String(xy.pos));
 assert.match(await loc('strokes').innerText(),/还没有写入/);assert.equal(await loc('result').getAttribute('data-pass'),null);
 await program(p,guide,true);
 await check(p,false);await contains(p,'errors','指定连弓的内部提前重起');
 await loc('voice').selectOption('bow');await loc('play').press('Enter');await contains(p,'audio','已写弓轨');
 await loc('stop').press('Escape');assert.equal(await loc('play').evaluate(e=>e===document.activeElement),true);
 await loc('reset').press('Enter');await program(p,guide);await check(p,true);
 await loc('transfer').press('Enter');assert.match(await loc('title').textContent(),/F大调/);
 await program(p,transfer,false,[8,10,2,10]);await check(p,false);await contains(p,'errors','印刷休止以内');
 await put(p,'retake',transfer.lift);await check(p,true);
 await loc('plain').press('Enter');await contains(p,'audio','原谱中性示意');
 await loc('stop').press('Escape');await contains(p,'audio','已停止');
 done();return {realProjectedEndpointOnlyStages:true,earlyEqualCountContactSplitRejected:true,validIndependentUpBowRetake:true,wrongRetakeInSoundRejected:true};
}
async function fallback(p){
 const loc=$(p);
 await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const done=await pageReady(p);await loc('fallback').waitFor({state:'visible'});
 assert.equal(await loc('canvas').isHidden(),true);
 await loc('muted').check();
 await program(p,guide);
 await check(p,true);
 await loc('plain').press('Enter');await contains(p,'audio','已静音');
 assert.equal(await loc('stop').isDisabled(),true);
 assert.ok((await loc('check').boundingBox()).height>=44);
 await loc('undo').press('Enter');await check(p,false);await contains(p,'errors','静默复位');
 done();return {noCanvasNoAudioLegalNative:true,withdrawnSilentRetakeRejected:true};
}
(async()=>{
 const cwd=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd});let b;
 try{
  await once(host.stdout,'data');
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  const trials=[{w:320,fn:live},{w:1440,fn:fallback}];
  const results=await Promise.all(trials.map(async({w,fn})=>{
   const p=await b.newPage({viewport:{width:w,height:855},hasTouch:w===320,reducedMotion:'reduce'});
   try{return await fn(p);}finally{await p.close();}
  }));
  console.log(JSON.stringify({engine,version:b.version(),results}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
