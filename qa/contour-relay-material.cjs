// Optional Chromium visual regression; set CONTOUR_MATERIAL_BASELINE for matched before/after.
const assert=require('node:assert/strict'),{chromium}=require('playwright'),{once}=require('node:events');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto'),fs=require('node:fs');
const root=resolve(__dirname,'..'),before=process.env.CONTOUR_MATERIAL_BASELINE,capture=process.env.CAPTURE_DIR;
const port=+(process.env.QA_PORT||4667);
const sha=s=>createHash('sha256').update(s).digest('hex');
const project=(w,h,a)=>{
 const e=[1.2,7.6,-14.8],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const f=unit(e.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r),v=a.map((x,i)=>x-e[i]);
 const k=Math.min(w/15,h/8.15)*Math.hypot(...e)/dot(v,f);
 return {x:w*.5+k*dot(v,r),y:h*.54-k*dot(v,u)};
};
const intensity=col=>col.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((t,x,i)=>t+x*[.2126,.7152,.0722][i],0);
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const median=a=>a.slice().sort((a,b)=>a-b).slice(Math.floor((a.length-1)/2),Math.floor(a.length/2)+1).reduce((s,x,_,a)=>s+x/a.length,0);
async function server(path,p){
 const proc=spawn(process.execPath,['server.mjs','--port',String(p)],{cwd:path});
 const origin='http://127.0.0.1:'+p;
 assert.ok(await Promise.race([once(proc.stdout,'data').then(([line])=>String(line).includes(origin)),once(proc,'exit').then(()=>false)]));
 return {proc,origin};
}
const loc=(p,id)=>p.locator('#cr-'+id);
if(capture)fs.mkdirSync(capture,{recursive:true});
async function photo(p,name){if(capture)await p.screenshot({path:resolve(capture,name+'.png')});}
(async()=>{
 let a,b,browser;
 try{
  a=await server(root,port);
  if(before)b=await server(resolve(before),port+1);
  const M=await import(pathToFileURL(resolve(root,'src/contour-relay-model.js')).href);
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  async function playtest(origin,tag,w,h,forced=false,noCanvas=false,full=false){
   const p=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:2,hasTouch:w<700,reducedMotion:'reduce',forcedColors:forced?'active':'none'});
   const errors=[],requests=[];
   p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
   p.on('request',r=>requests.push(new URL(r.url()).pathname));
   await p.addInitScript(noCanvas=>{
    if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
    window.relayProbe={capture:false,paints:0,samples:[],audio:[]};
    const g=CanvasRenderingContext2D.prototype,blit=g.drawImage,text=g.fillText;
    g.drawImage=function(...args){
     if(this.canvas.id==='cr-canvas')relayProbe.paints++;
     return blit.apply(this,args);
    };
    g.fillText=function(t,x,y,...rest){
     if(this.canvas.id==='cr-canvas'&&relayProbe.capture&&/^[1-5]$/.test(t)){
      const k=this.getTransform(),X=k.a*x+k.c*y+k.e,Y=k.b*x+k.d*y+k.f;
      const pixel=this.getImageData(Math.floor(X),Math.floor(Y),1,1).data;
      relayProbe.samples.push({t,x,y,fg:this.fillStyle,bg:[...pixel]});
     }
     return text.call(this,t,x,y,...rest);
    };
    const n=OscillatorNode.prototype,start=n.start,stop=n.stop,raw=new WeakMap();
    n.start=function(t){const item={t,hz:this.frequency.value,shape:this.type};relayProbe.audio.push(item);raw.set(this,item);return start.call(this,t);};
    n.stop=function(t){const item=raw.get(this);if(item&&item.end===undefined)item.end=t;return stop.call(this,t);};
   },noCanvas);
   try{
    await p.goto(origin+'/showcase-journey.html');
    await p.locator('#sj-start').click();
    assert.match(await p.locator('#sj-progress').textContent(),/0 \/ 3/);
    await p.locator('#sj-enter').click();
    await p.waitForURL(u=>u.pathname==='/contour-relay.html'&&/^[0-9a-f]{24}$/.test(u.searchParams.get('showcase')));
    const canvas=loc(p,'canvas');
    await loc(p,'title').waitFor();
    const layout=await p.evaluate(()=>{
     const read=id=>{const e=document.querySelector(id),r=e.getBoundingClientRect();return [r.x+scrollX,r.y+scrollY,r.width,r.height]};
     return {documentWidth:document.documentElement.scrollWidth,canvas:read('#cr-canvas'),audition:read('#cr-group'),edit:read('#cr-desk')};
    });
    assert.equal(layout.documentWidth,w);
    const suffix=[tag,w+'x'+h,forced?'forced':noCanvas?'no-canvas':'normal'].join('-');
    await photo(p,suffix+'-arrival');
    let labels=[],picked=null,neutralHash=null,idlePaints=null;
    if(noCanvas){
     assert.equal(await canvas.isVisible(),false);assert.equal(await loc(p,'fallback').isVisible(),true);
    }else{
     await p.evaluate(()=>{relayProbe.capture=true;relayProbe.samples.length=0;});
     await loc(p,'lanes').locator('button').first().click();
     const sampled=await p.evaluate(()=>{relayProbe.capture=false;return relayProbe.samples;});
     assert.equal(sampled.length,15);
     labels=sampled.map(v=>{
      const x=intensity(rgb(v.fg)),y=intensity(v.bg);
      return {...v,ratio:+((Math.max(x,y)+.05)/(Math.min(x,y)+.05)).toFixed(2)};
     });
     await canvas.scrollIntoViewIfNeeded();
     if(capture)await canvas.screenshot({path:resolve(capture,suffix+'-stage.png')});
     const box=await canvas.boundingBox(),pos=project(box.width,box.height,[-5.1+2*2.04+1.02,.91*.57+.123,.44-.56]);
     const idleStart=await p.evaluate(()=>relayProbe.paints);await p.waitForTimeout(300);
     idlePaints=(await p.evaluate(()=>relayProbe.paints))-idleStart;assert.equal(idlePaints,0);
     await canvas[w<700?'tap':'click']({position:pos});
     assert.match(await loc(p,'active').textContent(),/A · 第 3/);
     picked={id:'A',edge:2,position:pos};
     if(w===320&&!forced){
      await p.mouse.move(box.x+pos.x,box.y+pos.y);await p.mouse.down();
      await p.mouse.move(box.x+pos.x,box.y+pos.y-26);await p.mouse.up();
      assert.match(await p.locator('[data-edge=\'2\']').getAttribute('aria-label'),/上行/);
      picked.drag='上行';
     }
    }
    const key=p.locator("[data-edge='2']");
    await key.focus();await p.keyboard.press('0');
    assert.match(await key.getAttribute('aria-label'),/同音/);
    const focus=await key.evaluate(e=>({active:document.activeElement===e,visible:e.matches(':focus-visible'),style:getComputedStyle(e).outlineStyle,width:parseFloat(getComputedStyle(e).outlineWidth)}));
    assert.ok(focus.active&&focus.visible&&focus.style==='solid'&&focus.width>=2);
    if(forced||noCanvas)await photo(p,suffix+'-native-focus');
    const clips=[];
    async function schedule(preset){
     let start=0;const expected=[];
     for(const id of M.IDS){
      const notes=M.audio(preset,id);
      expected.push(...notes.map(n=>({...n,at:start+n.at})));
      const last=notes.at(-1);start+=last.at+last.dur+.34;
     }
     if(!noCanvas)neutralHash=sha(await canvas.evaluate(c=>c.toDataURL()));
     await p.evaluate(()=>relayProbe.audio.length=0);
     await loc(p,'group').click();
     await p.waitForFunction(()=>relayProbe.audio.length===18);
     const got=await p.evaluate(()=>relayProbe.audio),zero=got[0].t;
     for(const [i,x] of got.entries()){
      assert.ok(Math.abs(x.t-zero-expected[i].at)<1e-6);
      assert.ok(Math.abs(x.end-x.t-expected[i].dur-.004)<1e-6);
      assert.ok(Math.abs(x.hz-expected[i].hz)<.001);assert.equal(x.shape,expected[i].timbre);
     }
     if(!noCanvas)assert.equal(sha(await canvas.evaluate(c=>c.toDataURL())),neutralHash);
     await p.waitForFunction(()=>document.querySelector('#cr-progress').textContent.includes('3/3 条'),null,{timeout:13000});
     if(!noCanvas)assert.equal(sha(await canvas.evaluate(c=>c.toDataURL())),neutralHash);
     clips.push(got.map(x=>[+(x.t-zero).toFixed(6),+(x.end-x.t).toFixed(6),x.hz,x.shape]));
    }
    async function draft(preset){
     const correct=M.IDS.map(id=>M.contour(preset.offsets[id]));
     await p.evaluate(({correct,match})=>{
      const button=(sel)=>document.querySelector(sel);
      correct.forEach((row,i)=>{document.querySelectorAll('#cr-lanes button')[i].click();row.forEach((dir,k)=>{
       button('[data-edge="'+k+'"]').click();button('[data-dir="'+dir+'"]').click();
      });});
      const result=button('#cr-match');result.value=match;result.dispatchEvent(new Event('change',{bubbles:true}));
     },{correct,match:preset.good});
     await loc(p,'submit').click();assert.match(await loc(p,'result').textContent(),/三轨方向与候选都配上了/);
    }
    let stage=null;
    if(full){
     await schedule(M.CASES[0]);await draft(M.CASES[0]);assert.equal(await p.locator('#showcase-return').count(),0);
     await loc(p,'transfer').click();assert.match(await loc(p,'title').textContent(),/低区回声/);
     await schedule(M.CASES[1]);await draft(M.CASES[1]);
     await p.locator('#showcase-return a').click();await p.waitForURL(u=>u.pathname==='/showcase-journey.html');
     stage=await p.locator('#sj-progress').textContent();assert.match(stage,/1 \/ 3/);
     assert.match(await p.locator('#sj-enter').getAttribute('href'),/tie-engraving\.html\?showcase=/);
     await photo(p,suffix+'-returned');
    }
    assert.deepEqual(errors,[]);
    const passive=labels.filter(v=>v.fg==='#edf1e4').map(x=>x.ratio);
    return {tag,w,h,forced,noCanvas,layout,focus,picked,idlePaints,labelMinimum:passive.length?Math.min(...passive):null,
      labelMedian:passive.length?median(passive):null,passiveCount:passive.length,labels,clips,neutralHash,stage,paths:[...new Set(requests)].sort()};
   }finally{await p.close();}
  }
  const rows=[];
  for(const [w,h,forced,fallback,full] of [[320,568,false,false,true],[1440,900,false,false,false],[320,568,true,false,false],[320,568,false,true,false]]){
   const x=b?await playtest(b.origin,'before',w,h,forced,fallback,full):null;
   const y=await playtest(a.origin,'after',w,h,forced,fallback,full);
   if(x){
    for(const k of ['layout','focus','picked','idlePaints','clips','stage','paths'])assert.deepEqual(x[k],y[k],k+' changed');
    assert.deepEqual(x.labels.map(({t,x,y,fg})=>({t,x,y,fg})),y.labels.map(({t,x,y,fg})=>({t,x,y,fg})));
    if(!fallback)assert.ok(y.labelMedian>x.labelMedian,'no measured increase under passive labels');
   }
   rows.push({before:x,after:y});
  }
  console.log(JSON.stringify({contourRelayCacheOnlyMaterial:true,exactDayOneAudioAndRouteCredit:true,rows},null,2));
 }finally{await browser?.close();a?.proc.kill();b?.proc.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
