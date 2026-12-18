const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
function project(w,h,phase){
  const eye=[1.4,7.8,-13.9],v=[-5.63+2.77*phase,.95,1.82];
  const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),unit=v=>v.map(x=>x/Math.hypot(...v));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const f=unit(eye.map(x=>-x)),r=unit(cross([0,1,0],f)),u=cross(f,r),delta=v.map((x,i)=>x-eye[i]);
  const gain=Math.min(w/15,h/8.24)*Math.hypot(...eye)/Math.max(2,dot(delta,f));
  return [w*.5+gain*dot(delta,r),h*.54-gain*dot(delta,u)];
}
(async()=>{
  const root=resolve(__dirname,'..'),M=await import(pathToFileURL(resolve(root,'src/swing-studio-model.js')));
  const port=Number(process.env.QA_PORT||4372),url='http://127.0.0.1:'+port+'/swing-studio.html';
  const host=process.env.SW_STATIC?spawn('python3',['-u','-m','http.server','--bind','127.0.0.1',String(port)],{cwd:root}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;const errors=[];
  try{
    await once(host.stdout,'data');browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:390,height:900},hasTouch:true,reducedMotion:'reduce'});
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.swStarts=[];window.swGains=[];
      const a=OscillatorNode.prototype.start,g=AudioParam.prototype.linearRampToValueAtTime;
      OscillatorNode.prototype.start=function(at){swStarts.push({at,hz:this.frequency.value,shape:this.type});return a.call(this,at);};
      AudioParam.prototype.linearRampToValueAtTime=function(v,at){swGains.push({at,v});return g.call(this,v,at);};
    });
    await p.goto(url);const b=id=>p.locator('#sw-'+id),c=b('canvas');await c.waitFor();
    async function capture(id,testCase,mode,wait=false){
      await p.evaluate(()=>{swStarts=[];swGains=[];});await b(id).tap();
      const exp=M.take(testCase,mode,Array(8).fill(2/3));await p.waitForFunction(n=>swStarts.length===n,exp.length);
      const actual=await p.evaluate(()=>({starts:swStarts,gains:swGains})),t0=actual.starts[0].at;
      exp.forEach((e,i)=>{
        assert.equal(actual.starts[i].hz,e.hz);assert.equal(actual.starts[i].shape,e.shape);
        assert.ok(Math.abs(actual.starts[i].at-t0-e.at)<1e-6);assert.ok(Math.abs(actual.gains[i].v-e.amp)<1e-6);
      });
      if(wait)await p.waitForFunction(()=>document.querySelector('#sw-audio').textContent.includes('播放结束'),{},{timeout:10000});
      else await b('stop').tap();
      return actual.starts.length;
    }
    const [guide,held]=M.CASES;
    assert.equal(await capture('straight',guide,'straight'),17);
    await c.scrollIntoViewIfNeeded();const box=await c.boundingBox(),from=project(box.width,box.height,.51),to=project(box.width,box.height,.69);
    await p.touchscreen.tap(box.x+from[0],box.y+from[1]);assert.match(await b('value').textContent(),/5[01](\.5)?%/);
    await p.mouse.move(box.x+from[0],box.y+from[1]);await p.mouse.down();await p.mouse.move(box.x+to[0],box.y+to[1],{steps:5});await p.mouse.up();
    assert.match(await b('value').textContent(),/6[89](\.5)?%/);
    async function enter(values){
      for(const [index,phase] of values.entries()){
        await p.locator('#sw-beats [data-beat="'+index+'"]').tap();
        await b('position').evaluate((s,x)=>{s.value=String(x);s.dispatchEvent(new Event('input',{bubbles:true}));},Math.round(phase*200)/2);
      }
    }
    await enter(guide.target);assert.ok(await b('submit').isDisabled());
    await capture('target',guide,'target',true);
    await b('submit').tap();assert.match(await b('result').textContent(),/都在容差内/);
    await b('transfer').tap();assert.match(await b('case').textContent(),/74 BPM/);
    await enter(guide.target);const neutral=await c.evaluate(x=>x.toDataURL());
    await capture('target',held,'target',true);assert.equal(await c.evaluate(x=>x.toDataURL()),neutral);
    await b('submit').tap();assert.match(await b('result').textContent(),/目标匹配/);
    await enter(held.target);await b('submit').tap();assert.match(await b('result').textContent(),/都在容差内/);
    await b('next').tap();assert.match(await b('case').textContent(),/122 BPM/);
    const q=await browser.newPage({viewport:{width:320,height:800},hasTouch:true,reducedMotion:'reduce'});
    q.on('pageerror',e=>errors.push(e.message));await q.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await q.goto(url);await q.locator('#sw-fallback').waitFor();
    await q.locator('#sw-position').focus();await q.keyboard.press('ArrowRight');
    assert.match(await q.locator('#sw-value').textContent(),/50\.5%/);
    assert.equal(await q.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({actualFixedPulseAndAmplitude:true,projectedTrolleyTapAndDrag:true,transferRejectsFlatApproximation:true,neutralTargetCanvas:true,actualTransferAccepted:true,nativeNoCanvas:true,errors}));
  }finally{await browser?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
