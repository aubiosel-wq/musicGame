const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const {chromium,webkit}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4788),base='http://127.0.0.1:'+port;
const sel=(p,x)=>p.locator('#cr-'+x);
(async()=>{
 const server=process.env.CR_STATIC
  ?spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root})
  :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let browser;
 try{
  await once(server.stdout,'data');
  browser=process.env.QA_ENGINE==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:320,height:760},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  const err=[];p.on('pageerror',e=>err.push(e.message));
  await p.addInitScript(()=>{
    const proto=OscillatorNode.prototype,start=proto.start,stop=proto.stop;
    window.realSchedule=[];window.realLive=new Set();
    proto.start=function(at){this.__cr={at,hz:this.frequency.value};realSchedule.push(this.__cr);realLive.add(this);this.addEventListener('ended',()=>realLive.delete(this),{once:true});return start.call(this,at);};
    proto.stop=function(at){if(!Number.isFinite(at))realLive.delete(this);else if(this.__cr)this.__cr.off=at;return stop.call(this,at);};
  });
  await p.goto(base+'/community-rehearsal.html');await sel(p,'barrier').getByText('一位合作者',{exact:false}).waitFor();
  const ca=sel(p,'desk');
  assert.equal(await ca.getAttribute('data-renderer'),'community-perspective');
  const point=await p.evaluate(async()=>{
    const {CASES}=await import('/src/community-rehearsal-model.js'),{deskGeometry}=await import('/src/community-rehearsal-scene.js');
    const t=document.querySelector('canvas');const g=deskGeometry(t.clientWidth,t.clientHeight,CASES.library);
    const v=g.events.find(x=>x.tick===5);
    return {x:v.x,y:v.y-1.05*v.r};
  });
  await ca.tap({position:point});assert.equal(await sel(p,'mark').inputValue(),'5');
  const before=await ca.evaluate(el=>el.toDataURL());
  await sel(p,'watch').click();
  await p.waitForFunction(before=>document.querySelector('#cr-playing').dataset.tick==='1'&&document.querySelector('#cr-desk').toDataURL()!==before,before);
  assert.equal(await p.evaluate(()=>realSchedule.length),0);
  await sel(p,'stop').click();
  await sel(p,'hear').click();
  await p.waitForFunction(()=>realSchedule.length===4);
  const req=await p.evaluate(()=>realSchedule);
  for(const [i,tick,f,gate] of [[0,1,440,.075],[1,5,660,.12],[2,8,330,.075],[3,11,660,.12]]){
    assert.ok(Math.abs(req[i].at-req[0].at-(tick-1)*60/104)<1e-8);
    assert.equal(req[i].hz,f);
    assert.ok(Math.abs(req[i].off-req[i].at-gate)<1e-8);
  }
  await sel(p,'stop').click();assert.equal(await p.evaluate(()=>realLive.size),0);
  const set=async(q,values)=>{for(const [k,v] of Object.entries(values))await sel(q,k).selectOption(v);};
  const submit=async(q,success)=>{
    await q.locator('#cr-form button').click();assert.equal(await sel(q,'result').getAttribute('data-accepted'),String(success));
  };
  await set(p,{bridge:'entry-board',voice:'co-leads',consent:'publish'});await submit(p,false);
  assert.match(await sel(p,'result').innerText(),/不能自行假定/);
  await set(p,{consent:'no-record'});await submit(p,true);
  await sel(p,'atrium').click();
  assert.equal(await sel(p,'mark').inputValue(),'');assert.equal(await sel(p,'result').getAttribute('data-accepted'),null);
  await set(p,{mark:'6',bridge:'cue-lamp',voice:'participants',consent:'hold'});await submit(p,false);
  await set(p,{mark:'7',voice:'staff'});await submit(p,false);
  await set(p,{voice:'participants',consent:'no-record'});await submit(p,false);
  await set(p,{consent:'hold'});await submit(p,true);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const fall=await browser.newPage({viewport:{width:320,height:800}});
  fall.on('pageerror',e=>err.push(e.message));await fall.addInitScript(()=>{
   HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;
  });
  await fall.goto(base+'/community-rehearsal.html');await sel(fall,'desk').waitFor({state:'hidden'});
  await sel(fall,'atrium').press('Enter');
  await sel(fall,'hear').press('Enter');assert.match(await sel(fall,'playing').innerText(),/音频不可用/);
  await set(fall,{mark:'10',bridge:'cue-lamp',voice:'participants',consent:'hold'});
  await fall.locator('#cr-form button').press('Enter');assert.equal(await sel(fall,'result').getAttribute('data-accepted'),'true');
  await sel(fall,'watch').press('Enter');
  await fall.waitForFunction(()=>document.querySelector('#cr-playing').dataset.tick==='1');
  await sel(fall,'stop').press('Enter');
  assert.equal(await fall.evaluate(()=>document.documentElement.scrollWidth),320);
  assert.deepEqual(err,[]);
  console.log(JSON.stringify({communityScenario:2,alternativeGoodEntry:2,syntheticCues:req.length,visualCueOscillators:0,touchWidth:320,nativeKeyboard:true,playbackTeardown:'stop',publishWithoutConsent:false,pageErrors:err.length}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
