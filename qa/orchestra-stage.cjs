// Optional Chromium orchestra playthrough; see smoke-field-studies.cjs for dependencies.
const { chromium }=require('playwright');const{spawn}=require('node:child_process');const{once}=require('node:events');const assert=require('node:assert/strict');
(async()=>{
 const port=Number(process.env.QA_PORT||4269);
 const origin='http://127.0.0.1:'+port;
 const root=require('node:path').resolve(__dirname,'..');
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let b;
 try{
  await once(server.stdout,'data');b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
  const p=await b.newPage({viewport:{width:1440,height:980},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await p.addInitScript(()=>{
    const start=OscillatorNode.prototype.start,create=AudioContext.prototype.createStereoPanner;
    OscillatorNode.prototype.start=function(at){(window.orchAudio||=[]).push([this.frequency.value,at]);return start.call(this,at);};
    AudioContext.prototype.createStereoPanner=function(){const node=create.call(this);(window.orchPans||=[]).push(node);return node;};
  });
  const url=origin+'/orchestra-stage.html';await p.goto(url);
  const canvas=p.locator('canvas[data-orch-renderer=perspective]');await canvas.waitFor();
  assert.equal(await p.locator('[data-brief=transfer]').isDisabled(),true);
  await p.locator('#orch-submit').click();assert.match(await p.locator('#orch-result').textContent(),/继续调整/);
  await p.locator('[data-play=original]').click();
  await p.waitForFunction(()=>window.orchAudio?.length>90&&window.orchPans?.length===4);
  const before=await p.evaluate(()=>window.orchPans.slice(-4).map((n)=>n.pan.value));
  assert.ok(before[0]<0&&before[1]<0&&before[2]>0&&before[3]>0);
  await p.locator('[data-section="0"]').click();
  const box=await canvas.boundingBox(),f=Math.min(box.width*1.53,box.height*3.47),c=Math.cos(.3),s=Math.sin(.3);
  const a=.58-9.35,z=6+18.8,d=z*c-a*s;
  await canvas.click({position:{x:box.width/2+1.8*f/d,y:box.height*.62-(a*c+z*s)*f/d}});
  assert.match(await p.locator('#orch-range').textContent(),/右内 \/ 前排/);
  const set=async (i,seat,row,level,shift)=>{
    await p.locator('[data-section="'+i+'"]').click();
    await p.locator('#orch-level').fill(String(level));
    await p.locator('#orch-shift').selectOption(String(shift));
    await p.locator('[data-seat="'+seat+'"][data-row="'+row+'"]').click();
  };
  const guide=[[1,0,-8,0],[3,1,-15,0],[0,1,-14,0],[2,1,-14,0]];
  for(const [i,entry] of guide.entries())await set(i,...entry);
  await p.locator('#orch-submit').click();assert.match(await p.locator('#orch-result').textContent(),/通过/);

  await p.locator('[data-play=solo]').click();await p.waitForFunction(()=>window.orchPans?.length===5);
  assert.ok(await p.evaluate(()=>window.orchPans.at(-1).pan.value>0));
  await p.locator('[data-play=draft]').click();await p.waitForFunction(()=>window.orchPans?.length===9);
  const after=await p.evaluate(()=>window.orchPans.slice(-4).map(n=>n.pan.value));
  assert.ok(after[0]<0&&after[1]>.7&&after[2]<-.7&&after[3]>0);
  await p.setViewportSize({width:390,height:875});
  await p.locator('[data-brief=transfer]').click();
  assert.equal(await p.locator('#orch-example').isVisible(),false);
  assert.equal(await p.locator('#orch-hint').isVisible(),false);
  const transfer=[[0,2,-14,-12],[2,0,-7,0],[3,1,-15,0],[1,2,-13,0]];
  for(const [i,entry] of transfer.entries())await set(i,...entry);
  await p.locator('#orch-submit').click();assert.match(await p.locator('#orch-result').textContent(),/通过/);

  for(const w of [1440,390,320]){
    await p.setViewportSize({width:w,height:900});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
  }
  const fpage=await b.newPage();
  await fpage.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null});
  await fpage.goto(url);await fpage.locator('.orch-fallback').waitFor();assert.equal(await fpage.locator('#orch-submit').isEnabled(),true);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({before,after,soloPans:1,originalFailure:true,guidePassed:true,transferPassed:true,
    transferNoReference:true,canvasSeat:true,canvasFallback:true,viewport:[1440,390,320],reducedMotion:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exit(1);});
