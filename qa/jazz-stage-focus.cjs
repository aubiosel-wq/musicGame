const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const port=Number(process.env.QA_PORT||41975),origin='http://127.0.0.1:'+port;
const baseline=process.argv.includes('--expect-baseline');
const id=(p,n)=>p.locator('#jc-'+n);
const read=p=>p.evaluate(()=>({
 sel:document.querySelector('#jc-selection').textContent,bar:document.querySelector('#jc-bar').textContent,
 draft:document.querySelector('#jc-list').textContent,grade:document.querySelector('#jc-result').dataset.pass,
 result:document.querySelector('#jc-result').textContent,feedback:document.querySelector('#jc-feedback').textContent
}));
const focus=p=>p.evaluate(()=>{
 const e=document.activeElement,s=getComputedStyle(e),r=e.getBoundingClientRect();
 return {id:e.id,tag:e.tagName,href:e.getAttribute('href'),
   disabled:e.getAttribute('aria-disabled'),outline:s.outlineStyle,outlineWidth:s.outlineWidth,
   y:Math.round(scrollY),top:Math.round(r.top),bottom:Math.round(r.bottom),hash:location.hash,length:history.length};
});
const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function make(b,w,native=false){
 const p=await b.newPage({viewport:{width:w,height:w===320?640:900},isMobile:w===320,hasTouch:w===320,forcedColors:native?'active':'none',reducedMotion:'reduce'});
 const bad=[];p.on('pageerror',e=>bad.push(e.message));p.on('request',r=>{if(!r.url().startsWith(origin+'/'))bad.push('outside '+r.url());});
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 await p.addInitScript(({native})=>{
  if(native)HTMLCanvasElement.prototype.getContext=()=>null;
  window.navClicks=[];
  document.addEventListener('click',e=>{
   if(e.isTrusted){const a=e.target.closest('a,button');if(a)navClicks.push({id:a.id,href:a.getAttribute('href'),how:e.pointerType});}
  });
  const oldStart=OscillatorNode.prototype.start,oldStop=OscillatorNode.prototype.stop,ids=new WeakMap();
  window.events=[];
  OscillatorNode.prototype.start=function(at){
   const e={hz:this.frequency.value,on:at};ids.set(this,e);events.push(e);return oldStart.call(this,at);
  };
  OscillatorNode.prototype.stop=function(at){
   const e=ids.get(this);if(e&&typeof at==='number'&&e.off===undefined)e.off=at;return oldStop.call(this,at);
  };
 },{native});
 const response=await p.goto(origin+'/jazz-comping-stand.html');assert.ok(response.ok());
 return {p,bad};
}
async function activate(p,loc,w){
 await loc.scrollIntoViewIfNeeded();
 const r=await loc.boundingBox(),v=p.viewportSize();
 assert.ok(r.x+r.width/2>=0&&r.x+r.width/2<v.width&&r.y+r.height/2>=0&&r.y+r.height/2<v.height,JSON.stringify({r,v}));
 const x=r.x+r.width/2,y=r.y+r.height/2;
 assert.ok(await loc.evaluate((e,[x,y])=>e.contains(document.elementFromPoint(x,y)),[x,y]));
 if(w===320)await p.touchscreen.tap(x,y);
 else await p.mouse.click(x,y);
 await settle(p);
}
async function repeat(p,key,count){for(let i=0;i<count;i++)await p.keyboard.press(key);await settle(p);}
function goodOutline(e){assert.equal(e.outline,'solid');assert.ok(parseFloat(e.outlineWidth)>=2);assert.ok(e.top>=0);}
async function bounds(b,w,native){
 const {p,bad}=await make(b,w,native);
 const result={w,native};
 assert.equal(await id(p,'canvas').isHidden(),native);
 await id(p,'next').focus();
 await settle(p);
 result.before=await focus(p);
 assert.equal(result.before.id,'jc-next');
 await repeat(p,'Enter',3);
 result.end=await focus(p);
 assert.match((await read(p)).bar,/小节 4\/4/);
 assert.equal(result.before.y,result.end.y,'ordinary bar actions must not scroll the document');
 if(baseline)assert.equal(result.end.tag,'BODY');
 else{assert.equal(result.end.id,'jc-next');assert.equal(result.end.disabled,'true');goodOutline(result.end);}
 // A repeat at the endpoint cannot alter the draft, selected cell, history or viewport.
 const endState=await read(p);
 if(!baseline){await repeat(p,'Space',2);assert.deepEqual(await focus(p),result.end);}
 assert.deepEqual(await read(p),endState);
 await p.keyboard.press('Tab');result.afterEndTab=await focus(p);
 assert.equal(result.afterEndTab.id,native?'': 'jc-canvas');
 if(!baseline&&native)assert.equal(result.afterEndTab.href,'#jc-edit');
 await id(p,'prev').focus();const oldY=(await focus(p)).y;
 await repeat(p,'Space',3);result.start=await focus(p);
 assert.match((await read(p)).bar,/小节 1\/4/);
 assert.equal(result.start.y,oldY);
 if(baseline)assert.equal(result.start.tag,'BODY');
 else{assert.equal(result.start.id,'jc-prev');assert.equal(result.start.disabled,'true');goodOutline(result.start);}
 await p.keyboard.press('Tab');result.restoreTab=await focus(p);assert.equal(result.restoreTab.id,'jc-next');
 // Independent actual touch/mouse: the adjacent enabled button reverses away from the endpoint.
 await activate(p,id(p,'next'),w);
 assert.match((await read(p)).bar,/小节 2\/4/);
 if(!baseline){
  const disabledStyle=await id(p,'prev').evaluate(e=>{const c=getComputedStyle(e);return {fg:c.color,bg:c.backgroundColor,opacity:c.opacity}});
  assert.equal(disabledStyle.opacity,'1');
 }
 assert.deepEqual(bad,[]);await p.close();return result;
}
async function links(b,w,native){
 const {p,bad}=await make(b,w,native),out={w,native};
 const down=p.locator('.jc-stage a[href="#jc-edit"]'),up=p.locator('#jc-edit a[href="#jc-stage"]');
 if(baseline){
  assert.equal(await down.count(),0); assert.equal(await up.count(),0);
  const mark=await id(p,'selection').evaluate(e=>Math.round(e.getBoundingClientRect().top));
  out.preSelectionY=mark;await p.close();return out;
 }
 assert.equal(await down.count(),1);assert.equal(await up.count(),1);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 // Enter one real chord and its incomplete check, then audition the selected draft.
 await id(p,'tick').selectOption('1');
 for(const n of [53,60])await activate(p,p.locator('#jc-keys [data-midi="'+n+'"]'),w);
 await activate(p,id(p,'write'),w);
 await activate(p,id(p,'check'),w);
 const assigned=await read(p);assert.equal(assigned.grade,'false');assert.match(assigned.draft,/格 1–2 · F3、C4/);
 await activate(p,id(p,'piano'),w);
 await p.waitForFunction(()=>events.length===4&&document.querySelector('#jc-audio').textContent.includes('正在播放'));
 const turn=await p.evaluate(()=>events);
 out.expectedAudio=turn.map(({hz,on,off})=>[hz,on-turn[0].on,off-on]);
 assert.ok(turn.every(e=>e.off>e.on));
 assert.deepEqual(turn.map(e=>Math.round(e.hz)),[175,349,262,523]);
 const target=(loc)=>loc.evaluate(e=>{const r=e.getBoundingClientRect();return Math.round(r.top+scrollY);});
 out.documentGap=await target(id(p,'edit'))-await target(down);
 assert.ok(out.documentGap>300);
 // Return from controls via a native keyboard link, not a scripted focus redirect.
 await id(p,'reset').focus();await p.keyboard.press('Tab');await settle(p);out.beforeUp=await focus(p);assert.equal(out.beforeUp.href,'#jc-stage');goodOutline(out.beforeUp);
 await p.keyboard.press('Enter');await settle(p);
 out.afterUp=await focus(p);
 assert.equal(out.afterUp.hash,'#jc-stage');assert.equal(out.afterUp.id,'jc-stage');goodOutline(out.afterUp);
 await p.keyboard.press('Tab');out.stageTab=await focus(p);assert.equal(out.stageTab.id,'jc-prev');
 // The stage link is an ordinary mouse/touch target and still preserves the authored chord.
 await activate(p,down,w);out.afterDown=await focus(p);
 assert.equal(out.afterDown.id,'jc-edit');assert.equal(out.afterDown.hash,'#jc-edit');
 assert.ok(out.afterDown.top>=0&&out.afterDown.top<24);
 await p.keyboard.press('Tab');out.editorTab=await focus(p);assert.equal(out.editorTab.id,'jc-tick');goodOutline(out.editorTab);
 assert.deepEqual(await read(p),assigned);
 assert.deepEqual(await p.evaluate(()=>events),turn);
 assert.match(await id(p,'audio').textContent(),/正在播放/);
 out.trustedLinks=await p.evaluate(()=>navClicks.filter(e=>e.href==='#jc-edit'||e.href==='#jc-stage'));
 assert.deepEqual(out.trustedLinks.map(e=>e.href),['#jc-stage','#jc-edit']);
 assert.equal(out.trustedLinks[1].how,w===320?'touch':'mouse');
 assert.ok(await p.locator('#jc-tick').evaluate(e=>e.getBoundingClientRect().height>=42));
 await id(p,'stop').focus();await p.keyboard.press('Escape');
 assert.match(await id(p,'audio').textContent(),/已停止/);
 assert.deepEqual(bad,[]);await p.close();return out;
}
(async()=>{
 let b,host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});
 try{
  await once(host.stdout,'data');
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage','--mute-audio']});
  const result={browser:b.version(),baseline,bounds:[],links:[]};
  for(const [w,n] of [[320,false],[1440,false],[320,true]]){
   result.bounds.push(await bounds(b,w,n));result.links.push(await links(b,w,n));
  }
  console.log(JSON.stringify(result,null,2));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
