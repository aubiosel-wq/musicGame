const assert=require('node:assert/strict'),{chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs');
assert.ok(process.env.QA_GOLDBERG_BASE,'Provide the exact pre-fix archive via QA_GOLDBERG_BASE.');
const locations={base:resolve(process.env.QA_GOLDBERG_BASE),after:resolve(process.env.QA_SOURCE_ROOT||resolve(__dirname,'..'))};
const port=+(process.env.QA_PORT||4920),out=process.env.CAPTURE_DIR?resolve(process.env.CAPTURE_DIR):null;
if(out)fs.mkdirSync(out,{recursive:true});
const url=x=>pathToFileURL(resolve(locations.base,'src',x+'.js')).href;
(async()=>{
 const M=await import(url('goldberg-return-model')),S=await import(url('goldberg-return-scene'));
 const host=async(tag,p)=>{
  const child=spawn(process.execPath,['server.mjs','--port',String(p)],{cwd:locations[tag]});
  await once(child.stdout,'data');return {child,origin:'http://127.0.0.1:'+p,tag};
 };
 const baseline=await host('base',port),candidate=await host('after',port+1);
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  async function run({origin,tag},w,h){
   const mobile=w<700,p=await browser.newPage({viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:2,reducedMotion:'reduce'});
   const cdp=mobile?await p.context().newCDPSession(p):null,errors=[],seen=[],external=[];
   await p.route('**/*',r=>{
    const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.origin);return r.abort();}
    seen.push(u.pathname);return r.continue();
   });
   p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});
   await p.addInitScript(()=>{
    window.hitAudit={paints:0,clicks:[],scroll:[],doc:performance.timeOrigin};
    const ctx=CanvasRenderingContext2D.prototype,fill=ctx.fillRect;
    ctx.fillRect=function(...a){if(this.canvas.id==='gr-scene')hitAudit.paints++;return fill.apply(this,a);};
    document.addEventListener('click',e=>{if(e.target.id==='gr-scene')hitAudit.clicks.push([e.clientX,e.clientY,e.isTrusted]);},true);
    document.addEventListener('scroll',e=>{hitAudit.scroll.push([scrollX,scrollY,e.isTrusted]);},true);
   });
   try{
    await p.goto(origin+'/goldberg-return.html');const canvas=p.locator('#gr-scene[data-renderer=perspective]');await canvas.waitFor();
    const value=(id)=>p.locator('#'+id).getAttribute('data-state');
    const mark=(id,i)=>p.locator('[data-take='+id+'][data-mark="'+i+'"]');
    const fill=(id,i)=>mark(id,i).press('Enter');
    async function flag(i){await p.locator('input[name=gr-pin][value="'+i+'"]').check();}
    const sample=()=>p.evaluate(()=>{const e=document.querySelector('#gr-scene'),r=e.getBoundingClientRect();return {
     left:r.left,top:r.top,width:r.width,height:r.height,y:scrollY,paints:hitAudit.paints,scrollEvents:hitAudit.scroll.length,doc:hitAudit.doc,dpr:devicePixelRatio,
    };});
    const waitFrame=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    async function deliberateScroll(){
     if(mobile){
      const x=190,y=520;
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
      for(let i=1;i<=10;i++){
       await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-i*15,id:1}]});
       await p.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     }else{
      await p.mouse.move(40,520);await p.mouse.wheel(0,175);
     }
     await p.waitForTimeout(240);await waitFrame();
    }
    const paths=[];
    async function projected(round,i,label){
     await waitFrame();const before=await sample();
     await deliberateScroll();const scrolled=await sample();
     assert.ok(scrolled.y-before.y>=70,JSON.stringify([w,round,before,scrolled]));
     assert.equal(scrolled.doc,before.doc);assert.equal(scrolled.width,before.width);assert.equal(scrolled.height,before.height);
     assert.equal(scrolled.paints,before.paints,'scroll must not repaint scene');
     assert.ok(await p.evaluate(n=>hitAudit.scroll.slice(n).some(x=>x[2]),before.scrollEvents));
     const p0=S.markerPoints(scrolled.width,scrolled.height,M.ROUNDS[round]).find(t=>t.take==='open'&&t.i===i);
     const x=scrolled.left+p0.x,y=scrolled.top+p0.y;
     assert.ok(x>=0&&x<w&&y>=0&&y<h,JSON.stringify([w,round,x,y]));
     assert.ok(await canvas.evaluate((e,[x,y])=>document.elementFromPoint(x,y)===e,[x,y]));
     if(mobile)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
     await p.waitForTimeout(85);
     const click=await p.evaluate(()=>hitAudit.clicks.at(-1));assert.ok(click?.[2]);
     assert.ok(Math.abs(click[0]-x)<=1&&Math.abs(click[1]-y)<=1);
     const selected=await mark('open',i).getAttribute('aria-pressed')==='true';
     assert.equal(selected,tag==='after',JSON.stringify([tag,w,round,click,x,y]));
     const post=await sample();
     assert.equal(post.paints-scrolled.paints,selected?2:0,'paired fillRect count (two background fills per actual paint)');
     paths.push({label,round,scroll:[before.y,scrolled.y],geometry:[scrolled.width,scrolled.height],hit:[x,y],click,selected,noScrollRedraw:true});
     if(out)await p.screenshot({path:resolve(out,tag+'-'+w+'-'+round+'-scrolled-pick.png')});
    }
    assert.equal(seen.filter(x=>x.endsWith('.flac')).length,0);
    await projected('guide',0,'opening start');
    await flag(0);await fill('open',0);await fill('return',0);await flag(1);
    await fill('open',3);await fill('return',4);
    await p.locator('#gr-check').press('Enter');assert.equal(await value('gr-result'),'retry');assert.ok(await p.locator('#gr-cadence').isDisabled());
    await fill('open',4);await p.locator('#gr-check').press('Enter');assert.equal(await value('gr-result'),'pass');
    // Start the final-cadence case with an untouched Canvas at the top. Its own case switch does the authorized idle paint.
    await p.evaluate(()=>scrollTo(0,0));
    await p.locator('#gr-cadence').press('Enter');
    await p.waitForTimeout(90);await projected('cadence',2,'held-out start');
    await flag(0);await fill('open',2);await fill('return',2);
    await flag(1);await fill('open',4);await fill('return',4);
    await p.locator('#gr-check').press('Enter');assert.equal(await value('gr-result'),'pass');
    const held=await p.locator('#gr-summary').textContent();assert.match(held,/4.38.*4.80.*2.42.*2.20/);
    assert.equal(seen.filter(x=>x.endsWith('.flac')).length,0);
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    return {w,h,mobile,paths,held,requests:[...new Set(seen)].sort(),mediaRequests:0};
   }finally{await p.close();}
  }
  const rows=[];
  for(const [w,h] of [[320,640],[1440,900]]){
   const [a,b]=await Promise.all([run(baseline,w,h),run(candidate,w,h)]);
   assert.deepEqual(a.requests,b.requests);assert.equal(a.held,b.held);
   rows.push({base:a,after:b});
  }
  if(out)fs.writeFileSync(resolve(out,'goldberg-scroll-results.json'),JSON.stringify(rows,null,2));
  console.log(JSON.stringify({probe:'goldbergScrollHit',scenes:rows.map(({base,after})=>({w:base.w,base:base.paths,after:after.paths,media:after.mediaRequests}))}));
 }finally{await browser?.close();baseline.child.kill();candidate.child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
