const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url'),pw=require('playwright');
const root=resolve(__dirname,'..'),port=+(process.env.QA_PORT||4983),origin='http://127.0.0.1:'+port;
const $=(p,k)=>p.locator('#cl-'+k);
(async()=>{
 const name=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
 const M=await import(pathToFileURL(resolve(root,'src/clef-listening-passage-model.js')).href);
 const G=await import(pathToFileURL(resolve(root,'src/clef-listening-passage-scene.js')).href);
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let br;const errors=[],remote=[],checked=[];
 try{
  await once(srv.stdout,'data');
  br=await pw[name].launch(name==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  async function open(w,native=false){
   const p=await br.newPage({viewport:{width:w,height:w===320?640:900},isMobile:w===320&&name==='chromium',hasTouch:w===320,reducedMotion:'reduce'});
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',route=>{
    const u=route.request().url();
    if(!u.startsWith(origin+'/')){remote.push(u);return route.abort();}
    return route.continue();
   });
   await p.addInitScript(native=>{
    window.cleftest={n:[],taps:[],invalid:0};
    addEventListener('pointerup',e=>cleftest.taps.push([e.isTrusted,e.target.id]),true);
    if(native){
     HTMLCanvasElement.prototype.getContext=()=>null;
     const no=()=>{cleftest.invalid++;throw Error('QA audio disabled');};
     window.AudioContext=window.webkitAudioContext=no;return;
    }
    const st=OscillatorNode.prototype.start,off=OscillatorNode.prototype.stop,ids=new WeakMap();
    OscillatorNode.prototype.start=function(when){
     const a={hz:this.frequency.value,when,stop:null};cleftest.ctx=this.context;ids.set(this,a);cleftest.n.push(a);return st.apply(this,arguments);
    };
    OscillatorNode.prototype.stop=function(when){
     const a=ids.get(this);if(a&&a.stop===null)a.stop=when;return off.apply(this,arguments);
    };
   },native);
   await p.goto(origin+'/');if(w===320)await p.getByRole('button',{name:'Open navigation'}).tap();
   await p.locator('a[href="./clef-listening-passage.html"]').click();
   await p.waitForFunction(()=>document.querySelector('#cl-title').textContent.includes('冬窗'));
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   return p;
  }
  function solve(r,v,note){
   const [t,midi,dur]=note;
   for(const alter of [0,1,-1])for(let step=M.STAFF_MIN;step<=M.STAFF_MAX;step++){
    if(M.convert(r.clefs[v],step,alter).midi===midi)return {t,step,alter,dur};
   }
   throw Error('missing representable pitch');
  }
  async function enter(p,v,x){
   await $(p,'part').selectOption(v);
   await $(p,'position').selectOption(String(x.t));
   await $(p,'alter').selectOption(String(x.alter));
   await $(p,'line').selectOption(String(x.step));
   await $(p,'duration').selectOption(String(x.dur));
   await $(p,'place').press('Enter');
  }
  async function score(p,a,b){
   await $(p,'dominant').selectOption(String(a));await $(p,'tonic').selectOption(String(b));
   await $(p,'grade').press('Enter');
   return {result:await $(p,'result').getAttribute('data-pass'),mode:await $(p,'result').getAttribute('data-mode')};
  }
  async function play(p,r,key='hear',which='both',complete=false){
   await p.evaluate(()=>cleftest.n=[]);
   const c=$(p,'canvas');await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const before=await c.evaluate(n=>n.toDataURL());
   const plan=M.render(r,null,which);
   await $(p,key).press('Enter');await p.waitForFunction(()=>document.querySelector('#cl-audio').textContent.startsWith('正在试听'));
   const osc=await p.evaluate(()=>cleftest.n);
   assert.equal(osc.length,plan.clicks.length+2*plan.events.length);
   const anchor=osc[0].when;
   plan.clicks.forEach((e,i)=>{
    assert.equal(osc[i].hz,e.accent?880:660);
    assert.ok(Math.abs(osc[i].when-anchor-e.when)<1e-6);
   });
   for(const [i,e] of plan.events.entries())for(const x of [0,1]){
    const n=osc[plan.clicks.length+i*2+x],f=440*2**((e.midi-69)/12)*(x+1);
    assert.ok(Math.abs(n.hz-f)<.0003,[n.hz,f]);
    assert.ok(Math.abs(n.when-anchor-e.when)<1e-6);
    assert.ok(Math.abs(n.stop-anchor-e.end)<1e-6);
   }
   assert.equal(await c.evaluate(n=>n.toDataURL()),before);
   assert.equal(await $(p,'reference-content').textContent(),'');
   if(complete){
    await p.waitForFunction(()=>document.querySelector('#cl-audio').textContent.includes('播放结束。'));
    assert.ok(await $(p,'stop').isDisabled());
   }else{
    assert.ok(await p.evaluate((i)=>cleftest.ctx.currentTime<cleftest.n[i].when,plan.clicks.length));
    await $(p,'stop').focus();await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(()=>document.activeElement.id),'cl-'+key);
   }
   return osc.length;
  }
  const g=M.ROUNDS.guide,t=M.ROUNDS.transfer;
  for(const w of [320,1440]){
   const p=await open(w);
   try{
    const before=await play(p,g);
    await play(p,g,'lower','lower');
    const c=$(p,'canvas');
    await $(p,'next').press('Enter');await c.scrollIntoViewIfNeeded();
    const a=solve(g,'upper',g.score.upper[1]),box=await c.boundingBox(),view=M.measure(g,a.t);
    const [x,y]=G.scoreSurface(box.width,box.height,view,'upper').point(a.t,a.step);
    if(w===320)await p.touchscreen.tap(box.x+x,box.y+y);else await p.mouse.click(box.x+x,box.y+y);
    assert.deepEqual(await p.evaluate(()=>cleftest.taps.at(-1)),[true,'cl-canvas']);
    assert.equal(await $(p,'position').inputValue(),String(a.t));assert.equal(await $(p,'line').inputValue(),String(a.step));
    assert.equal(await $(p,'duration').inputValue(),'1');await $(p,'duration').selectOption(String(a.dur));await $(p,'place').press('Enter');
    for(const v of M.VOICES)for(const n of g.score[v])await enter(p,v,solve(g,v,n));
    assert.deepEqual(await score(p,g.anchors.tonic,g.anchors.dominant),{result:'false',mode:'unheard-draft'});
    assert.equal(await $(p,'transfer').isDisabled(),true);
    assert.deepEqual(await score(p,g.anchors.dominant,g.anchors.tonic),{result:'true',mode:'unheard-draft'});
    if(w===320){
     await play(p,g,'hear','both',true);
     assert.deepEqual(await score(p,g.anchors.dominant,g.anchors.tonic),{result:'true',mode:'listening-input'});
    }
    await $(p,'transfer').press('Enter');assert.match(await $(p,'title').textContent(),/雨夜/);
    assert.equal(await $(p,'reference-content').textContent(),'');assert.ok(await $(p,'upper').isHidden());
    const transfer=await play(p,t,'hear','both',w===320);
    const transferMode=w===320?'listening-input':'unheard-draft';
    for(const v of M.VOICES)for(const n of t.score[v])await enter(p,v,solve(t,v,n));
    const one=solve(t,'lower',t.score.lower[0]);
    await enter(p,'lower',{...one,step:one.step+1});
    assert.deepEqual(await score(p,t.anchors.dominant,t.anchors.tonic),{result:'false',mode:transferMode});
    assert.ok((await $(p,'errors').textContent()).includes('下声部'));
    await enter(p,'lower',one);assert.deepEqual(await score(p,t.anchors.dominant,t.anchors.tonic),{result:'true',mode:transferMode});
    await p.locator('.cl-bar>a').click();assert.ok(['/', '/index.html'].includes(new URL(p.url()).pathname));
    checked.push({w,before,transfer});
   }finally{await p.close();}
  }
  const p=await open(320,true);
  try{
   await $(p,'fallback').waitFor({state:'visible'});
   await $(p,'muted').check();await $(p,'hear').press('Enter');
   assert.match(await $(p,'audio').textContent(),/静音未启动/);
   assert.equal(await $(p,'reference-content').textContent(),'');
   await $(p,'reference').locator('summary').press('Enter');await $(p,'reference-content').locator('h3').first().waitFor();
   assert.match(await $(p,'reference-content').textContent(),/实音原稿/);
   await $(p,'reference').locator('summary').press('Enter');await p.waitForFunction(()=>!document.querySelector('#cl-reference-content').textContent);
   for(const v of M.VOICES)for(const n of g.score[v])await enter(p,v,solve(g,v,n));
   assert.deepEqual(await score(p,g.anchors.dominant,g.anchors.tonic),{result:'true',mode:'notation'});
   assert.equal(await p.evaluate(()=>cleftest.invalid),0);
  }finally{await p.close();}
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  console.log(JSON.stringify({browser:name,checked,blindUnchangedPixels:true,notationFallbackSeparatelyQualified:true}));
 }finally{await br?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
