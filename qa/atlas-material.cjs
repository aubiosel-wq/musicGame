// Optional Chromium check; ATLAS_MATERIAL_BASELINE points to pre-shadow source.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {once}=require('node:events');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const root=resolve(__dirname,'..'), baseline=process.env.ATLAS_MATERIAL_BASELINE;
const captures=process.env.CAPTURE_DIR;
const port=Number(process.env.QA_PORT||4646);
const sha=data=>createHash('sha256').update(data).digest('hex');
if(captures)fs.mkdirSync(captures,{recursive:true});
async function server(path,port){
  const proc=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:path});
  const url='http://127.0.0.1:'+port;
  assert.ok(await Promise.race([once(proc.stdout,'data').then(([line])=>String(line).includes(url)),once(proc,'exit').then(()=>false)]));
  return {proc,url};
}
function nearPortal(p,targets,dpr){
  const x=p[0]/dpr,y=p[1]/dpr;
  return targets.some(o=>Math.abs(o.x-x)<o.width*1.39&&Math.abs(o.y-y)<o.height*1.23);
}
function imageDiff(a,b){
  assert.deepEqual([a.W,a.H],[b.W,b.H]);
  const dpr=a.W/a.cssW, before=a.raw,after=b.raw;
  let changing=0,delta=0,near=0,plaques=0,plaqueDelta=0,tapTone=0,tapDelta=0,brightened=0;
  const areas=a.targets.map(t=>{
    const size=Math.round(Math.max(13,Math.min(19,t.width*.31)));
    return [Math.ceil((t.x-size*.90)*dpr),Math.ceil((t.y-size*.65)*dpr),Math.floor((t.x+size*.90)*dpr),Math.floor((t.y+size*.65)*dpr)];
  });
  for(let i=0;i<before.length;i+=4){
    const r=before[i],g=before[i+1],bl=before[i+2],x=(i/4)%a.W,y=Math.floor(i/4/a.W);
    const pr=after[i],pg=after[i+1],pb=after[i+2],changed=r!==pr||g!==pg||bl!==pb;
    if(areas.some(([x0,y0,x1,y1])=>x>=x0&&y>=y0&&x<=x1&&y<=y1)){plaques++;if(changed)plaqueDelta++;}
    if(r===245&&g===217&&bl===157){tapTone++;if(changed)tapDelta++;}
    if(!changed)continue;
    changing++;
    if(nearPortal([x,y],a.targets,dpr))near++;
    const d=.2126*(r-pr)+.7152*(g-pg)+.0722*(bl-pb);
    delta+=d;
    if(d<0)brightened++;
  }
  return {changedPixels:changing,coverage:+(changing/(a.W*a.H)*100).toFixed(2),ofChangesNearPortal:changing?+(near/changing*100).toFixed(1):null,
    meanDarkening:changing?+(delta/changing).toFixed(2):0,brightened,plaquePixels:plaques,plaqueDiff:plaqueDelta,goldPathCorePixels:tapTone,goldPathCoreDiff:tapDelta};
}
async function viewport(b,url,tag,size,forced=false,noCanvas=false){
  const [w,h]=size,p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:2,hasTouch:w<700,reducedMotion:'reduce',forcedColors:forced?'active':'none'});
  const assets=[],errors=[];
  p.on('request',r=>assets.push(new URL(r.url()).pathname));
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(noCanvas=>{
    if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
    const raf=window.requestAnimationFrame,d=CanvasRenderingContext2D.prototype.drawImage,f=CanvasRenderingContext2D.prototype.fillRect;
    window.atlasPaint={raf:0,blit:0,fill:0,shadow:0};
    window.requestAnimationFrame=function(callback){atlasPaint.raf++;return raf.call(window,callback);};
    CanvasRenderingContext2D.prototype.drawImage=function(...args){
      if(this.canvas.classList.contains('atlas-canvas'))atlasPaint.blit++;
      return d.apply(this,args);
    };
    CanvasRenderingContext2D.prototype.fillRect=function(...args){
      if(this.canvas.classList.contains('atlas-canvas')){
        atlasPaint.fill++; if(args[0]===-1&&args[1]===-1&&args[2]===2&&args[3]===2)atlasPaint.shadow++;
      }
      return f.apply(this,args);
    };
  },noCanvas);
  try{
    await p.goto(url+'/learning-atlas.html');
    await p.locator('#atlas-map-districts button').first().waitFor();
    await p.locator('#atlas-search').fill('rhythm-crossroads');
    await p.locator('#atlas-search-results [data-preview="rhythm-crossroads"]').click();
    await p.waitForFunction(()=>document.querySelector('#atlas-jump').value==='rhythm-crossroads');
    const atlas=await p.evaluate(async()=>{
      const m=await import('/src/learning-atlas-model.js');
      return localStorage.getItem(m.ATLAS_STORAGE);
    });
    assert.equal(atlas,null,'search preview must not mutate the visit record');
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
    const canvas=p.locator('.atlas-canvas');
    let shot=null, picks=[], beforeKey,focusData;
    if(noCanvas){
      assert.equal(await canvas.getAttribute('data-atlas-renderer'),'unavailable');
      assert.equal(await p.locator('.atlas-fallback').isVisible(),true);
    }else{
      await canvas.scrollIntoViewIfNeeded();await p.waitForTimeout(130);
      const scene=await p.evaluate(async()=>{
        const c=document.querySelector('.atlas-canvas'), r=c.getBoundingClientRect(), cssW=Math.round(r.width),cssH=Math.round(r.height);
        const [f,m,s]=await Promise.all([import('/src/field-studies.js'),import('/src/learning-atlas-model.js'),import('/src/learning-atlas-scene.js')]);
        const map=m.makeAtlasDistricts(m.atlasRooms(f.FIELD_STUDIES));
        const id=document.querySelector('#atlas-jump').value, spread=map.flatMap(x=>x.pages).find(x=>x.some(o=>o.id===id));
        const targets=s.atlasPortalTargets(cssW,cssH,spread);
        const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        let b='';for(let i=0;i<data.length;i+=16384)b+=String.fromCharCode(...data.subarray(i,i+16384));
        return {W:c.width,H:c.height,cssW,cssH,bounds:{width:r.width,height:r.height},targets,rgba:btoa(b)};
      });
      shot={...scene,raw:Buffer.from(scene.rgba,'base64')};delete shot.rgba;
      assert.ok(shot.targets.length>=3);
      if(captures){
        const name=tag+'-'+w+'x'+h+(forced?'-forced':'');
        await p.screenshot({path:resolve(captures,name+'-viewport.png')});
        await canvas.screenshot({path:resolve(captures,name+'-court.png')});
      }
      if(tag==='after'&&w===390&&!forced){
        const normal=await canvas.evaluate(c=>c.toDataURL());
        await p.emulateMedia({forcedColors:'active'});
        await p.waitForFunction(hash=>document.querySelector('.atlas-canvas').toDataURL()!==hash,normal);
        const high=await canvas.evaluate(c=>c.toDataURL());
        await p.emulateMedia({forcedColors:'none'});
        await p.waitForFunction(hash=>document.querySelector('.atlas-canvas').toDataURL()!==hash,high);
        assert.equal(await canvas.evaluate(c=>c.toDataURL()),normal,'normal grounding returns without changing the item');
      }
      const paint=await p.evaluate(()=>({...window.atlasPaint}));
      await p.waitForTimeout(310);
      assert.deepEqual(await p.evaluate(()=>({...window.atlasPaint})),paint,'map repainted while idle');
      const target=scene.targets.find(x=>x.id!== 'rhythm-crossroads');
      assert.ok(target.width>=44&&target.height>=44);
      const position={x:target.x*scene.bounds.width/scene.cssW,y:target.y*scene.bounds.height/scene.cssH};
      const before=await p.evaluate(()=>({...window.atlasPaint}));
      await canvas[w<700?'tap':'click']({position});
      await p.waitForFunction(id=>document.querySelector('#atlas-jump').value===id,target.id);
      const after=await p.evaluate(()=>({...window.atlasPaint}));
      const writes=Object.fromEntries(Object.keys(after).map(k=>[k,after[k]-before[k]]));
      picks.push({id:target.id,width:target.width,height:target.height,writes});
    }
    beforeKey=await p.locator('#atlas-jump').inputValue();
    await p.locator('#atlas-next').press('ArrowRight');
    await p.waitForFunction(id=>document.querySelector('#atlas-jump').value!==id,beforeKey);
    focusData=await p.locator('#atlas-next').evaluate(e=>({outline:getComputedStyle(e).outlineStyle,width:parseFloat(getComputedStyle(e).outlineWidth),
      focused:document.activeElement===e,visible:e.matches(':focus-visible')}));
    assert.ok(focusData.outline==='solid'&&focusData.width>=2&&focusData.focused&&focusData.visible);
    const entry=await p.locator('#atlas-enter').getAttribute('href');
    await p.locator('#atlas-enter').press('Enter');
    await p.waitForURL(u=>u.pathname===entry);
    await p.goto(url+'/learning-atlas.html');
    await p.waitForFunction(wanted=>document.querySelector('#atlas-resume')?.getAttribute('href')===wanted,entry);
    const visits=await p.evaluate(async()=>{
      const m=await import('/src/learning-atlas-model.js');return JSON.parse(localStorage.getItem(m.ATLAS_STORAGE));
    });
    assert.equal(visits.visits.length,1);
    assert.equal(visits.rehearsals.length,0);
    assert.deepEqual(errors,[]);
    return {w,h,forced,noCanvas,shot,picks,focusData,entry,visits,assets:[...new Set(assets)].sort()};
  }finally{await p.close();}
}
(async()=>{
  let a,b,browser;
  try{
    a=await server(root,port);
    if(baseline)b=await server(resolve(baseline),port+1);
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const out=[];
    for(const [wh,forced,noCanvas] of [[[320,568],false,false],[[390,650],false,false],[[1440,900],false,false],[[390,650],true,false],[[320,568],false,true]]){
      const before=b?await viewport(browser,b.url,'before',wh,forced,noCanvas):null,after=await viewport(browser,a.url,'after',wh,forced,noCanvas);
      if(before){
        assert.deepEqual(before.assets,after.assets);assert.deepEqual(before.visits,after.visits);
        assert.deepEqual(before.focusData,after.focusData);
        assert.equal(before.entry,after.entry);
      }
      let changed=null;
      if(before?.shot&&after.shot){
        assert.deepEqual(before.shot.targets,after.shot.targets);
        assert.deepEqual(before.picks.map(({writes,...rest})=>rest),after.picks.map(({writes,...rest})=>rest));
        changed=imageDiff(before.shot,after.shot);
        assert.equal(changed.plaqueDiff,0);
        assert.equal(changed.goldPathCoreDiff,0);
        assert.equal(before.picks[0].writes.blit,after.picks[0].writes.blit);
        if(forced)assert.equal(changed.changedPixels,0);
        else {assert.ok(changed.changedPixels>0);assert.equal(changed.brightened,0);assert.ok(changed.ofChangesNearPortal>99);}
      }
      out.push({w:after.w,h:after.h,forced,noCanvas,changed,markers:after.shot?.targets.length??0,pixelHash:after.shot?sha(after.shot.raw):null,
        draws:{before:before?.picks[0]?.writes??null,after:after.picks[0]?.writes??null},entry:after.entry,visits:after.visits,assets:after.assets.length});
    }
    console.log(JSON.stringify({atlasGroundContactPreservesInteraction:true,zeroIdlePaint:true,rows:out},null,2));
  }finally{await browser?.close();a?.proc.kill();b?.proc.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
