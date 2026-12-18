// Optional Chromium A/B. TIE_CONTINUITY_BASELINE must be the same source without the scene change.
const assert=require('node:assert/strict'),{chromium}=require('playwright'),{once}=require('node:events');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto'),fs=require('node:fs');
const root=resolve(__dirname,'..'),before=process.env.TIE_CONTINUITY_BASELINE,capture=process.env.CAPTURE_DIR;
const port=+(process.env.QA_PORT||4710);
const sha=s=>createHash('sha256').update(s).digest('hex');
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const intensity=col=>col.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((t,x,i)=>t+x*[.2126,.7152,.0722][i],0);
const round=x=>+x.toFixed(6);
const loc=(p,id)=>p.locator('#te-'+id);
function median(xs){const x=xs.toSorted((a,b)=>a-b),i=Math.floor(x.length/2);return x.length%2?x[i]:(x[i-1]+x[i])/2;}
function overlap(a,b){if(!a||!b)return 0;return Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t));}
async function load(where,m){return import(pathToFileURL(resolve(where,'src/tie-engraving-'+m+'.js')).href);}
async function serve(where,p){
 const h=spawn(process.execPath,['server.mjs','--port',String(p)],{cwd:where});
 const origin='http://127.0.0.1:'+p;
 assert.ok(await Promise.race([once(h.stdout,'data').then(([line])=>String(line).includes(origin)),once(h,'exit').then(()=>false)]));
 return {h,origin};
}
if(capture)fs.mkdirSync(capture,{recursive:true});
(async()=>{
 let a,b,browser;
 try{
  a=await serve(root,port);if(before)b=await serve(resolve(before),port+1);
  const M=await load(root,'model'),S=await load(root,'scene'),[guide,transfer]=M.CASES;
  if(before){
   const old=await load(resolve(before),'scene');
   for(const c of M.CASES)for(const wh of [[278,166],[764,382]])assert.deepEqual(S.tieTargets(...wh,c),old.tieTargets(...wh,c));
  }
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  async function run({origin},tag,w,h,forced=false,noCanvas=false){
   const p=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:2,hasTouch:w<700,reducedMotion:'reduce',forcedColors:forced?'active':'none'});
   const errors=[],requests=[],clips=[],marks={},hits=[],score=[];
   p.on('pageerror',e=>errors.push(String(e)));
   p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
   p.on('request',r=>requests.push(new URL(r.url()).pathname));
   const suffix=[tag,w+'x'+h,forced?'forced':noCanvas?'no-canvas':'normal'].join('-');
   if(noCanvas)await p.addInitScript(()=>HTMLCanvasElement.prototype.getContext=()=>null);
   await p.addInitScript(()=>{
    window.tieProbe={audio:[],clock:null,labels:[],paints:0};
    const C=CanvasRenderingContext2D.prototype,text=C.fillText,rect=C.fillRect;
    C.fillRect=function(...args){if(this.canvas.id==='te-canvas'){tieProbe.paints++;tieProbe.labels=[];}return rect.apply(this,args);};
    C.fillText=function(t,x,y,...args){
      if(this.canvas.id==='te-canvas'&&/^(?:[1-9][0-9]?|BAR [12])$/.test(t)){
       const h=this.getTransform(),m=this.measureText(t);
       const bg=[...this.getImageData(Math.floor(x*h.a),Math.floor(y*h.d),1,1).data].slice(0,3);
       tieProbe.labels.push({t,x,y,fg:this.fillStyle,bg,l:x-m.actualBoundingBoxLeft,r:x+m.actualBoundingBoxRight,t0:y-m.actualBoundingBoxAscent,b0:y+m.actualBoundingBoxDescent});
      }
      return text.call(this,t,x,y,...args);
    };
    const clock=Object.getOwnPropertyDescriptor(BaseAudioContext.prototype,'currentTime');
    Object.defineProperty(BaseAudioContext.prototype,'currentTime',{...clock,get(){return tieProbe.clock=clock.get.call(this);}});
    const n=OscillatorNode.prototype,start=n.start,stop=n.stop,raw=new WeakMap();
    n.start=function(at){const event={at,clock:tieProbe.clock,hz:this.frequency.value,shape:this.type};tieProbe.audio.push(event);raw.set(this,event);return start.call(this,at);};
    n.stop=function(at){const event=raw.get(this);if(event&&event.end===undefined)event.end=at;return stop.call(this,at);};
   });
   try{
    await p.goto(origin+'/tie-engraving.html');
    const can=loc(p,'canvas'),b=id=>loc(p,id);
    await b('title').waitFor();assert.match(await b('title').textContent(),/四四拍/);
    async function photo(name,stage=false){if(capture)await (stage?can:p).screenshot({path:resolve(capture,suffix+'-'+name+'.png')});}
    const layout=await p.evaluate(()=>{
     const get=id=>{const el=document.querySelector(id),r=el.getBoundingClientRect();return[r.x+scrollX,r.y+scrollY,r.width,r.height]};
     return {document:document.documentElement.scrollWidth,canvas:get('canvas'),body:get('.te-layout'),score:get('#te-score'),controls:get('#te-controls')};
    });
    assert.equal(layout.document,w);
    await photo('arrival');
    async function snapshot(name){
     if(noCanvas)return;
     if(capture)await photo(name,true);
     const m=await can.evaluate(c=>{
      const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      const wanted={old:[231,244,211],mint:[189,235,217],gold:[255,218,160],pending:[204,216,209]};
      const stats=Object.fromEntries(Object.keys(wanted).map(k=>[k,{pixels:0,middle:0,left:0,right:0}]));
      for(let y=44*devicePixelRatio;y<c.height;y++)for(let x=0;x<c.width;x++){
       const i=(y*c.width+x)*4;
       for(const [k,rgb] of Object.entries(wanted)){
        if(rgb.every((n,j)=>n===d[i+j])){const s=stats[k];s.pixels++;if(x/c.width>.33&&x/c.width<.67)s.middle++;
         if(x/c.width<=.33)s.left++;if(x/c.width>=.67)s.right++;
        }
       }
      }
      return {stats,labels:tieProbe.labels,url:c.toDataURL()};
     });
     marks[name]={stats:m.stats,hash:sha(m.url)};
     return m.labels;
    }
    assert.equal(await can.getAttribute('aria-hidden'),'true');
    assert.equal(await can.isVisible(),!noCanvas);
    assert.equal(await b('fallback').isVisible(),noCanvas);
    const labels=(await snapshot('blank')??[]).map(({x,y,t,t0,b0,...k})=>{
     const a=intensity(rgb(k.fg)),bb=intensity(k.bg);
     return {x,y,text:t,t:t0,b:b0,...k,contrast:+((Math.max(a,bb)+.05)/(Math.min(a,bb)+.05)).toFixed(2)};
    });
    const bar2=labels.find(l=>l.text==='BAR 2'),first=labels.find(l=>l.text==='1');
    const barCollision=overlap(bar2,first),passive=labels.filter(l=>/^\d+$/.test(l.text)&&l.text!=='4');
    let idle=null;
    if(!noCanvas){
     const initial=await p.evaluate(()=>tieProbe.paints);await p.waitForTimeout(220);
     idle=await p.evaluate(()=>tieProbe.paints)-initial;assert.equal(idle,0);
    }
    async function pick(at,c){
     if(noCanvas){await b('slot').selectOption(String(at));}
     else{
      await can.scrollIntoViewIfNeeded();
      const {width,height}=await can.boundingBox(),target=S.tieTargets(Math.round(width),Math.round(height),c)[at];
      const position={x:target.px,y:target.py};await can[w<700?'tap':'click']({position});
      hits.push([c.id,at,round(position.x),round(position.y)]);
     }
     assert.equal(await b('slot').inputValue(),String(at));
    }
    async function place(at,length,tie,c){
     await pick(at,c);await b('length').selectOption(String(length));await b('tie').setChecked(tie);await b('write').click();
    }
    async function sound(button,c,events){
     await p.evaluate(()=>{tieProbe.audio.length=0;});await b(button).click();
     await p.waitForFunction(n=>tieProbe.audio.length===n&&tieProbe.audio.every(x=>Number.isFinite(x.end)),events.length);
     const got=(await p.evaluate(()=>tieProbe.audio)).map(x=>[round(x.at-x.clock),round(x.end-x.at),round(x.hz),x.shape]);
     assert.deepEqual(got,events.map(([at,len])=>[round(.07+at*c.step),round(len*c.step),round(Math.fround(M.hz(c.pitch))),'triangle']));
     clips.push(got);await b('stop').click();
    }
    async function printed(name,slots,joins){
     const svg=b('score').locator('svg');assert.equal(await svg.locator('[data-tie="true"]').count(),joins);
     const marks=await svg.locator('[data-slot]').evaluateAll(xs=>xs.map(x=>[+x.dataset.slot,+x.dataset.length]));assert.deepEqual(marks,slots);
     const semantic=await svg.getAttribute('aria-label');
     score.push({name,slots,joins,semantic,hash:sha(await svg.evaluate(e=>e.outerHTML))});
    }
    await sound('reference',guide,[[3,3]]);
    await place(3,1,true,guide);await printed('pending',[[3,1]],0);await snapshot('pending');await sound('play',guide,[[3,1]]);
    await place(3,1,false,guide);await place(4,2,false,guide);
    await printed('two-attacks',[[3,1],[4,2]],0);await snapshot('two-attacks');await sound('play',guide,[[3,1],[4,2]]);
    await place(3,1,true,guide);await printed('held',[[3,1],[4,2]],1);await snapshot('held');await sound('play',guide,[[3,3]]);
    await b('submit').click();assert.equal(await b('result').getAttribute('data-state'),'pass');
    await b('transfer').click();await printed('new-transfer',[],0);assert.equal(await b('slot').evaluate(e=>document.activeElement===e),true);
    await place(5,1,true,transfer);await printed('wrap-pending',[[5,1]],0);await snapshot('wrap-pending');
    await place(6,3,false,transfer);await printed('wrap-held',[[5,1],[6,3]],1);await snapshot('wrap-held');await sound('play',transfer,[[5,4]]);
    await b('submit').click();assert.equal(await b('result').getAttribute('data-state'),'pass');
    await b('slot').focus();await p.keyboard.press('End');await p.keyboard.press('Enter');
    assert.equal(await b('slot').inputValue(),'11');await b('slot').scrollIntoViewIfNeeded();
    const focus=await b('slot').evaluate(e=>({active:document.activeElement===e,visible:e.matches(':focus-visible'),style:getComputedStyle(e).outlineStyle,width:parseFloat(getComputedStyle(e).outlineWidth),label:e.labels[0].textContent.trim(),height:e.getBoundingClientRect().height}));
    assert.ok(focus.active&&focus.visible&&focus.width>=2&&focus.height>=44);
    await photo('native-focus');
    const fallbackHash=noCanvas&&capture?sha(fs.readFileSync(resolve(capture,suffix+'-native-focus.png'))):null;
    assert.deepEqual(errors,[]);
    return {w,h,forced,noCanvas,layout,score,focus,clips,hits,idle,marks,fallbackHash,barCollision,
      passiveMedian:passive.length?median(passive.map(l=>l.contrast)):null,passiveMin:passive.length?Math.min(...passive.map(l=>l.contrast)):null,
      paths:[...new Set(requests)].sort()};
   }finally{await p.close();}
  }
  const results=[];
  for(const args of [[320,568],[1440,900],[320,568,true],[320,568,false,true]]){
   const x=b?await run(b,'before',...args):null,y=await run(a,'after',...args);
   if(x){
    for(const k of ['layout','score','focus','clips','hits','idle','paths','fallbackHash'])assert.deepEqual(x[k],y[k],k+' changed');
    if(!y.noCanvas){
     assert.ok(y.passiveMedian>x.passiveMedian*1.5,'passive digits did not improve');
     if(y.w===320){assert.ok(x.barCollision>0);assert.equal(y.barCollision,0);}
     assert.ok(x.marks.pending.stats.old.pixels>0,'baseline orphan visual was not reproduced');
     assert.ok(x.marks['wrap-held'].stats.old.middle>0,'baseline over-middle link was not reproduced');
    }
   }
   if(!y.noCanvas){
    assert.equal(y.marks.pending.stats.mint.pixels,0);
    assert.ok(y.marks.pending.stats.pending.pixels>2);
    assert.equal(y.marks['two-attacks'].stats.mint.pixels,0);
    assert.ok(y.marks.held.stats.mint.pixels>12);
    const wrap=y.marks['wrap-held'].stats.mint;
    assert.ok(wrap.left>15&&wrap.right>15);assert.equal(wrap.middle,0);
   }
   results.push({before:x,after:y});
  }
  if(capture)fs.writeFileSync(resolve(capture,'continuity-results.json'),JSON.stringify(results,null,2));
  console.log(JSON.stringify({probe:'tieContinuityMaterial',sameSourcePair:!!b,passes:results.map(({before:x,after:y})=>({
   viewport:[y.w,y.h],forced:y.forced,noCanvas:y.noCanvas,oldDigits:x?.passiveMedian,digits:y.passiveMedian,oldBarOverlap:x?.barCollision,barOverlap:y.barCollision,
   oldOrphanBridge:x?.marks.pending?.stats.old.pixels,orphanPending:y.marks.pending?.stats.pending.pixels,
   oldWrapCrossing:x?.marks['wrap-held']?.stats.old.middle,wrapMiddle:y.marks['wrap-held']?.stats.mint.middle,scheduled:y.clips,projectedHits:y.hits.length,idle:y.idle}))}));
 }finally{await browser?.close();a?.h.kill();b?.h.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
