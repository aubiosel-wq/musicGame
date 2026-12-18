const {chromium}=require('playwright'),a=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const root=resolve(__dirname,'..'),m=await import(pathToFileURL(resolve(root,'src/syncopation-workshop-model.js'))),
    port=Number(process.env.QA_PORT||4574),url='http://127.0.0.1:'+port+'/syncopation-workshop.html';
  const srv=process.env.SYNC_STATIC?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(srv.stdout,'data');browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:390,height:900},hasTouch:true,reducedMotion:'reduce'}),errors=[];
    p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>{
      window.swTone=[];const on=OscillatorNode.prototype.start,off=OscillatorNode.prototype.stop;
      OscillatorNode.prototype.start=function(t,...r){this.__tone={wave:this.type,hz:this.frequency.value,t};window.swTone.push(this.__tone);return on.call(this,t,...r);};
      OscillatorNode.prototype.stop=function(t){if(this.__tone&&Number.isFinite(t))this.__tone.end=t;return off.call(this,t);};
    });
    await p.goto(url);const canvas=p.locator('canvas[data-renderer=perspective]');await canvas.waitFor();
    const b=await canvas.boundingBox(),w=Math.round(b.width),h=Math.round(b.height),f=Math.min(w*1.34,h*2.04),c=Math.cos(.55),s=Math.sin(.55),depth=28.4*c+9.63*s;
    await canvas.tap({position:{x:w*.5+(-4.9)*f/depth,y:h*.79-(-9.63*c+28.4*s)*f/depth}});
    a.match(await p.locator('#sw-pick').textContent(),/第 2 八分格/);
    const trace=async(key,room,notes,{settle=false}={})=>{
      await p.evaluate(()=>window.swTone.length=0);await p.locator('[data-play='+key+']').click();await p.waitForFunction(()=>window.swTone.length>0);
      const voices=await p.evaluate(()=>window.swTone.slice()),ref=m.audioPlan(room,notes),t0=voices[0].t;
      a.equal(voices.length,ref.events.length);for(const [i,e] of ref.events.entries()){
        const v=voices[i];a.equal(v.hz,e.hz);a.ok(Math.abs(v.t-t0-e.when)<1e-8);a.ok(Math.abs(v.end-v.t-e.length-.004)<1e-8);a.equal(v.wave,e.kind==='phrase'?'triangle':'sine');
      }
      if(settle)await p.waitForFunction(()=>document.querySelector('#sw-audio').textContent==='试听结束。');else await p.locator('#sw-stop').click();
      return voices;
    };
    const guide=await trace('ref',m.GUIDE,m.GUIDE.notes),bare=await trace('draft',m.GUIDE,[]);
    const tree=guide.filter(t=>t.wave==='triangle'),t0=guide[0].t,d=30/m.GUIDE.bpm;
    a.ok(tree.some(t=>Math.abs(t.t-t0-7*d)<1e-8&&Math.abs(t.end-t.t-2*d-.004)<1e-8));
    a.ok(tree.every(t=>Math.abs(t.t-t0-8*d)>1e-8));
    a.deepEqual(guide.filter(t=>t.wave==='sine').map(t=>Math.round((t.t-guide[0].t)*1e6)),bare.map(t=>Math.round((t.t-bare[0].t)*1e6)));
    await p.locator('#sw-transfer').click();a.equal(await p.locator('#sw-hint-label').isVisible(),false);a.equal(await p.locator('[data-hint="1"]').count(),0);
    const neutral=await canvas.evaluate(n=>n.toDataURL());await trace('ref',m.TRANSFER,m.TRANSFER.notes,{settle:true});
    a.equal(await canvas.evaluate(n=>n.toDataURL()),neutral);
    for(const n of m.TRANSFER.notes){await p.locator('[data-step="'+n.at+'"]').click();await p.locator('#sw-len').selectOption(String(n.len));await p.locator('#sw-add').click();}
    await p.locator('#sw-check').click();a.equal(await p.locator('#sw-result').getAttribute('data-passed'),'true');
    await trace('draft',m.TRANSFER,m.TRANSFER.notes);await p.locator('[data-step="1"]').click();await p.locator('#sw-len').selectOption('1');
    await p.locator('#sw-add').click();await p.locator('#sw-check').click();a.equal(await p.locator('#sw-result').getAttribute('data-passed'),'false');
    a.match(await p.locator('#sw-detail').textContent(),/离拍起音：缺 0 · 多 0.*跨拍持续：缺 1/);
    for(const width of [1440,390,320]){await p.setViewportSize({width,height:900});a.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);}
    const fp=await browser.newPage({viewport:{width:320,height:900},reducedMotion:'reduce'});
    fp.on('pageerror',e=>errors.push(e.message));await fp.addInitScript(()=>HTMLCanvasElement.prototype.getContext=()=>null);
    await fp.goto(url);await fp.locator('#sw-fallback').waitFor();await fp.locator('[data-step="0"]').focus();await fp.keyboard.press('ArrowRight');
    a.equal(await fp.evaluate(()=>document.activeElement.dataset.step),'1');await fp.locator('#sw-add').click();a.match(await fp.locator('[data-step="1"]').textContent(),/起 1/);
    a.deepEqual(errors,[]);
    console.log(JSON.stringify({fixedPulseExact:true,heldAttackNotRepeated:true,transferAudibleAndExact:true,shortenedTieRejected:true,
      projectedTouch:true,nativeNoCanvas:true,widths:[1440,390,320],errors}));
  }finally{await browser?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
