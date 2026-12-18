const assert=require('node:assert/strict');
const {existsSync}=require('node:fs');
const {readFile}=require('node:fs/promises');
const {createServer}=require('node:http');
const {once}=require('node:events');
const {resolve,sep,extname}=require('node:path');
const playwright=require('playwright');

const root=resolve(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
const engine=process.env.QA_ENGINE||'chromium';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg'};
const guide={notation:'changed',shift:'1',audio:'refuted',boundary:'limited'};
const transfer={notation:'same',shift:'2',audio:'unknown',boundary:'limited'};
const click=(page,id)=>page.locator(id).press('Enter');
const select=(page,id,value)=>page.locator(id).selectOption(value);

async function pin(page,role,source,index,reading,{pointer=false,project,item}={}){
  await click(page,'[data-role="'+role+'"]');
  if(pointer){
    const canvas=page.locator('#ha-canvas'),box=await canvas.boundingBox();
    const hit=project(box.width,box.height,item).find(i=>i.source===source&&i.index===index);
    assert.ok(hit);
    await canvas.click({position:{x:hit.x,y:hit.y}});
  }else{
    await click(page,'[data-source="'+source+'"]');
    await click(page,'[data-cell="'+index+'"]');
  }
  assert.equal(await page.locator('[data-source="'+source+'"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('[data-cell="'+index+'"]').getAttribute('aria-pressed'),'true');
  await select(page,'#ha-kind',reading.kind);
  if(reading.kind==='note')await page.locator('#ha-midi').fill(String(reading.midi));
  if(reading.time!==null)await page.locator('#ha-time').fill(String(reading.time));
  await click(page,'#ha-pin');
  assert.ok((await page.locator('#ha-pin-status').textContent()).startsWith('已放入'));
}

async function fill(page,item,control,roles,material,options={}){
  for(const [i,role] of roles.entries()){
    const index=role.pair.endsWith('target')?item.target:control;
    await pin(page,role.key,role.source,index,material(item,role.source,index),{...options,item,pointer:options.pointer&&i===0});
  }
}
async function submit(page,answers,passed){
  await select(page,'#ha-notation',answers.notation);
  await page.locator('#ha-shift').fill(answers.shift);
  await select(page,'#ha-audio',answers.audio);
  await select(page,'#ha-boundary',answers.boundary);
  await click(page,'#ha-submit');
  assert.equal(await page.locator('#ha-result').getAttribute('data-pass'),String(passed));
}
function spectralBelow(clip,time,expected,other){
  assert.ok((clip.pitches.find(x=>x.time===time)?.[expected]??0)>(clip.pitches.find(x=>x.time===time)?.[other]??Infinity)*5);
}
(async()=>{
  assert.ok(['chromium','webkit'].includes(engine));
  for(const f of ['historical-argument.html','src/historical-argument-model.js'])assert.ok(existsSync(resolve(root,f)));
  const model=await import('../src/historical-argument-model.js'),{projectCells}=await import('../src/historical-argument-scene.js');
  const server=createServer(async(req,res)=>{
    try{
      const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname),file=resolve(root,'.'+pathname);
      if(!file.startsWith(root+sep)||req.method!=='GET')return res.writeHead(404).end();
      const data=await readFile(file);
      res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
    }catch{res.writeHead(404).end();}
  });
  server.listen(Number(process.env.QA_PORT||4855),'127.0.0.1');await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  let browser;
  try{
    browser=await playwright[engine].launch({
      executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{}),
    });
    const errors=[],external=[];
    const prep=async(width,fallback=false)=>{
      const page=await browser.newPage({viewport:{width,height:width===320?620:860},reducedMotion:'reduce',hasTouch:true});
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',r=>{if(new URL(r.url()).origin!==origin||r.method()!=='GET')external.push(r.url());});
      await page.addInitScript((fallback)=>{
        if(fallback)HTMLCanvasElement.prototype.getContext=()=>null;
        window.capturedClips=[];
        const start=AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start=function(...args){
          if(this.buffer){
            const rate=this.buffer.sampleRate,pcm=this.buffer.getChannelData(0);
            const pitch=(t,midi)=>{
              const hz=440*2**((midi-69)/12);
              let x=0,y=0;const k=Math.round(t*rate);
              for(let i=0;i<Math.round(.13*rate)&&k+i<pcm.length;i++){
                const a=2*Math.PI*hz*i/rate;x+=pcm[k+i]*Math.cos(a);y+=pcm[k+i]*Math.sin(a);
              }
              return Math.hypot(x,y);
            };
            window.capturedClips.push({length:pcm.length,rate,duration:this.buffer.duration,offset:args[1],
              playLength:args[2],restEnergy:pcm.slice(Math.round(1.39*rate),Math.round(1.55*rate)).reduce((a,b)=>a+b*b,0),
              pitches:[{time:.425,base:pitch(.425,69),shifted:pitch(.425,71)}]});
          }
          return start.apply(this,args);
        };
      },fallback);
      await page.goto(origin+'/historical-argument.html');
      await page.locator('[data-source]').first().waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      return page;
    };
    const page=await prep(1120);
    assert.equal(await page.locator('#ha-canvas').getAttribute('data-renderer'),'perspective');
    assert.equal(await page.locator('#ha-score svg').count(),1);
    assert.equal(await page.locator('#ha-transfer').isDisabled(),true);
    await fill(page,model.DOSSIERS.guide,5,model.ROLES,model.materialCell,{pointer:true,project:projectCells});
    await submit(page,{...guide,audio:'local-only'},false);
    await submit(page,guide,true);
    assert.equal(await page.locator('#ha-transfer').isEnabled(),true);
    await click(page,'#ha-transfer');
    await page.setViewportSize({width:320,height:620});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.match(await page.locator('#ha-case').textContent(),/云母卷/);
    await fill(page,model.DOSSIERS.transfer,4,model.ROLES,model.materialCell);
    // A rest at the cutoff cannot be substituted for the genuine missing segment.
    const cutoff=model.materialCell(model.DOSSIERS.transfer,'audio-b',4);
    await pin(page,'sound-control-b','audio-b',4,{...cutoff,kind:'rest',time:cutoff.positionTime});
    await submit(page,transfer,false);
    assert.match(await page.locator('#ha-feedback').textContent(),/观测类型.*录次时间/);
    await pin(page,'sound-control-b','audio-b',4,cutoff);
    await submit(page,{...transfer,audio:'local-only'},false);
    await submit(page,transfer,true);
    assert.match(await page.locator('#ha-window-note').textContent(),/0–2380 ms/);
    assert.equal(await page.locator('#ha-window').isDisabled(),true);
    assert.equal(await page.locator('#ha-score').isVisible(),false);
    assert.match(await page.locator('#ha-readable').textContent(),/2530 ms.*2380 ms/);
    await click(page,'#ha-listen');
    await page.waitForFunction(()=>window.capturedClips?.length===1);
    const b=await page.evaluate(()=>window.capturedClips[0]);
    assert.ok(Math.abs(b.duration-2.38)<1/b.rate+.000001);
    assert.equal(b.playLength,b.duration);
    assert.equal(b.restEnergy,0);
    spectralBelow(b,.425,'shifted','base');
    await click(page,'#ha-stop');
    await click(page,'[data-source="audio-a"]');
    await click(page,'#ha-listen');
    await page.waitForFunction(()=>window.capturedClips?.length===2);
    const a=await page.evaluate(()=>window.capturedClips[1]);
    assert.ok(Math.abs(a.duration-3.83)<1/a.rate+.000001);
    spectralBelow(a,.425,'base','shifted');
    await click(page,'#ha-stop');
    await page.close();

    const native=await prep(390,true);
    assert.equal(await native.locator('#ha-fallback').isVisible(),true);
    await fill(native,model.DOSSIERS.guide,4,model.ROLES,model.materialCell);
    await submit(native,guide,true);
    await native.close();
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log(JSON.stringify({engine,version:browser.version(),guided:true,threeDimensionPointer:true,nativeFallback:true,
      alternativeControls:[5,4],transfer:true,restAsCutoffRejected:true,overconfidentInferenceRejected:true,
      originalAudio:{earlier:{rate:a.rate,duration:a.duration},cropped:{rate:b.rate,duration:b.duration,coveredRestEnergy:b.restEnergy}},
      zeroExternalRequests:true,errors}));
  }finally{await browser?.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
