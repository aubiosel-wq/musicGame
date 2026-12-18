const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url'),pw=require('playwright');
const root=resolve(__dirname,'..'),port=+(process.env.QA_PORT||4971),origin='http://127.0.0.1:'+port;
const id=(p,k)=>p.locator('#rb-'+k);
(async()=>{
 const name=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
 const M=await import(pathToFileURL(resolve(root,'src/reed-breath-bridge-model.js')).href);
 const G=await import(pathToFileURL(resolve(root,'src/reed-breath-bridge-scene.js')).href);
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let b;const errors=[],foreign=[],checked=[];
 try{
  await once(srv.stdout,'data');
  b=await pw[name].launch(name==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  async function scene(w,fallback=false){
   const p=await b.newPage({viewport:{width:w,height:w===320?640:900},hasTouch:w===320,isMobile:w===320&&name==='chromium',reducedMotion:'reduce'});
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>{
    if(new URL(r.request().url()).origin===origin)return r.continue();
    foreign.push(r.request().url());return r.abort();
   });
   await p.addInitScript(fb=>{
    window.rbAudit={notes:[],clicks:[],prevented:0};
    addEventListener('pointerup',e=>rbAudit.clicks.push([e.isTrusted,e.target.id]),true);
    if(fb){
     HTMLCanvasElement.prototype.getContext=()=>null;
     const block=()=>{rbAudit.prevented++;throw Error('No browser audio');};
     window.AudioContext=window.webkitAudioContext=block;
     return;
    }
    const start=OscillatorNode.prototype.start,st=OscillatorNode.prototype.stop,by=new WeakMap();
    OscillatorNode.prototype.start=function(t){
     const v={t,f:this.frequency.value,stop:null};by.set(this,v);rbAudit.notes.push(v);return start.apply(this,arguments);
    };
    OscillatorNode.prototype.stop=function(t){
     const v=by.get(this);if(v&&v.stop===null)v.stop=t;return st.apply(this,arguments);
    };
   },fallback);
   await p.goto(origin+'/');
   if(w===320)await p.getByRole('button',{name:'Open navigation'}).tap();
   await p.locator('a[href="./reed-breath-bridge.html"]').click();
   assert.equal(new URL(p.url()).pathname,'/reed-breath-bridge.html');
   await p.waitForFunction(()=>document.querySelector('#rb-title').textContent.includes('铜窗回廊'));
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   return p;
  }
  async function set(p,parts){
   for(const [i,entries] of parts.entries()){
    await id(p,'part').selectOption(String(i));
    for(const t of entries){await id(p,'tick').selectOption(String(t));await id(p,'place').press('Enter');}
   }
  }
  async function go(p,button,round,draft,solo){
   await id(p,'solo').selectOption(solo===null?'both':String(solo));
   await p.evaluate(()=>rbAudit.notes=[]);
   await id(p,button).press('Enter');
   await p.waitForFunction(()=>document.querySelector('#rb-status').textContent.startsWith('正在试听'));
   const want=M.schedule(round,draft,solo).segments;
   const actual=await p.evaluate(()=>rbAudit.notes);
   assert.equal(actual.length,want.length*5);
   const first=actual[0].t-want[0].when;
   for(const [i,s] of want.entries()){
    const f=440*2**((s.midi-69)/12);
    for(const [j,h] of [1,2,3,5,7].entries()){
     const v=actual[i*5+j];
     assert.ok(Math.abs(v.f-f*h)<.0015,[i,j,v,f]);
     assert.ok(Math.abs(v.t-first-s.when)<1e-6,[i,v,first,s]);
     assert.ok(Math.abs(v.stop-first-s.stop)<1e-6,[i,v,first,s]);
    }
   }
   await id(p,'stop').focus();await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>document.activeElement.id),'rb-'+button);
   return actual.length;
  }
  const g=M.ROUNDS.guide,t=M.ROUNDS.transfer;
  for(const w of [320,1440]){
   const p=await scene(w);
   try{
    const wrong=[[6,23],[6,23]],guide=[[6,23],[9,26]],held=[[3,14,32],[1,12,34]];
    await id(p,'exercise').press('Enter');
    await id(p,'grade').press('Enter');assert.equal(await id(p,'result').getAttribute('data-pass'),'false');
    assert.ok(await id(p,'details').locator('li').first().textContent().then(x=>x.includes('格 6')));
    assert.ok(await id(p,'transfer').isDisabled());
    await id(p,'save-a').press('Enter');
    const a=await go(p,'play-a',g,wrong,null);
    await id(p,'reset').press('Enter');
    const c=id(p,'canvas');await c.scrollIntoViewIfNeeded();
    const box=await c.boundingBox(),xy=G.markAt(box.width,box.height,0,6),x=box.x+xy[0],y=box.y+xy[1];
    if(w===320)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
    assert.deepEqual(await p.evaluate(()=>rbAudit.clicks.at(-1)),[true,'rb-canvas']);
    assert.equal(await id(p,'tick').inputValue(),'6');
    assert.match(await id(p,'draft').textContent(),/暂无/);
    await id(p,'place').press('Enter');
    await set(p,[[23],[9,26]]);
    await id(p,'grade').press('Enter');assert.equal(await id(p,'result').getAttribute('data-pass'),'true');
    const k=await go(p,'play',g,guide,0);
    assert.equal(await go(p,'play-a',g,wrong,null),a);
    await id(p,'transfer').press('Enter');
    assert.equal(await id(p,'result').textContent(),'');
    assert.ok(await id(p,'exercise').isHidden());
    await set(p,held);
    await id(p,'grade').press('Enter');assert.equal(await id(p,'result').getAttribute('data-pass'),'true');
    checked.push({w,a,k,held:await go(p,'play',t,held,null)});
   }finally{await p.close();}
  }
  const fb=await scene(320,true);
  try{
   await id(fb,'fallback').waitFor({state:'visible'});
   await id(fb,'muted').check();await id(fb,'play').press('Enter');
   assert.match(await id(fb,'status').textContent(),/没有启动音频/);
   await set(fb,[[9,25],[6,27]]);
   await id(fb,'grade').press('Enter');assert.equal(await id(fb,'result').getAttribute('data-pass'),'true');
   await id(fb,'transfer').press('Enter');await set(fb,[[10,21,34],[8,19,36]]);
   await id(fb,'grade').press('Enter');assert.equal(await id(fb,'result').getAttribute('data-pass'),'true');
   assert.equal(await fb.evaluate(()=>rbAudit.prevented),0);
  }finally{await fb.close();}
  assert.deepEqual(foreign,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({browser:name,checked,scoreOnlyKeyboardTwoAlternates:true,noOffsite:true}));
 }finally{await b?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
