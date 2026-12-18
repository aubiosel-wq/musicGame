// Optional local Chromium regression. BROWSER_EXECUTABLE can select a local Chromium.
// ATLAS_RETURN_BASELINE may point to a pinned pre-link checkout. CAPTURE_DIR is optional.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const fs=require('node:fs');
const ROOT=path.resolve(__dirname,'..');
const baseline=process.env.ATLAS_RETURN_BASELINE;
const capture=process.env.CAPTURE_DIR;
const selector={
  'concert-hall':'.hall-header',
  'spotting-room':'.sr-top',
  'release-handoff':'.rh-nav',
};
const rooms=Object.keys(selector);
const options=[[320,568],[390,650]];
if(capture)fs.mkdirSync(capture,{recursive:true});
async function server(root,port){
  const proc=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  const url='http://127.0.0.1:'+port;
  const ready=await Promise.race([
    once(proc.stdout,'data').then(([line])=>String(line).includes(url)),once(proc,'exit').then(()=>false),
  ]);
  assert.ok(ready,'could not start '+url);
  return {proc,url};
}
function monitor(page){
  const errors=[],requests=[];
  page.on('request',r=>requests.push(new URL(r.url()).pathname));
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  return {errors,requests};
}
async function shot(p,name){
  if(capture)await p.screenshot({path:path.join(capture,name+'.png')});
}
const atlas='/learning-atlas.html';
const goURL=(page,slug)=>page.waitForURL(u=>u.pathname==='/'+slug+'.html');
async function read(page){
  return page.evaluate(async()=>{
    const {ATLAS_STORAGE}=await import('/src/learning-atlas-model.js');
    const $=x=>document.getElementById('atlas-'+x);
    return {
      raw:localStorage.getItem(ATLAS_STORAGE),selected:$('jump').value,
      title:$('room').textContent,record:$('record').textContent,
      resume:$('resume').hidden?null:$('resume').getAttribute('href'),
      continue:$('enter').getAttribute('href'),
      count:$('jump').options.length,
      bookmark:$('bookmark').getAttribute('aria-pressed'),rehearsal:$('rehearsal').getAttribute('aria-pressed'),
    };
  });
}
const rect=(p,locator)=>locator.evaluate((e)=>{
  const b=e.getBoundingClientRect(),h=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
  return {x:b.x,y:b.y,width:b.width,height:b.height,hit:e===h||e.contains(h),pageWidth:document.documentElement.scrollWidth};
});
async function arrive(p,url,slug){
  await p.goto(url+atlas+'#'+slug);
  await p.waitForFunction(id=>document.querySelector('#atlas-jump')?.value===id,slug);
}
async function actualEnter(p,slug){
  await p.locator('#atlas-enter').tap();
  await goURL(p,slug);
  await p.locator(selector[slug]).waitFor();
}
async function tabTo(p,target){
  for(let i=0;i<5;i++){
    await p.keyboard.press('Tab');
    if(await target.evaluate(e=>e===document.activeElement)){
      const style=await target.evaluate(e=>({focus:e.matches(':focus-visible'),outline:getComputedStyle(e).outlineStyle,width:parseFloat(getComputedStyle(e).outlineWidth)}));
      assert.ok(style.focus&&style.outline==='solid'&&style.width>=2,JSON.stringify(style));
      return i+1;
    }
  }
  assert.fail('return not in first five native tab stops');
}
async function assess(browser,url,{slug,w,h,hasReturn,noCanvas=false,forced=false,direct=false}){
  const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:true,reducedMotion:'reduce',forcedColors:forced?'active':'none'});
  const {errors,requests}=monitor(p);
  try{
    if(noCanvas)await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    let before=null, token='';
    if(direct){
      token='?showcase=m116-local-token&score=m116-preserve-anchor#instrument';
      await p.goto(url+'/'+slug+'.html'+token);
      assert.equal(new URL(p.url()).search+new URL(p.url()).hash,token);
    }else{
      await arrive(p,url,slug);
      before=await read(p);
      assert.equal(before.selected,slug);assert.equal(before.resume,null);
      assert.match(before.record,/未从图谱打开/);
      if(hasReturn){
        await p.locator('#atlas-bookmark').tap();
        assert.equal((await read(p)).bookmark,'true');
      }
      requests.length=0;
      await actualEnter(p,slug);
    }
    await p.waitForLoadState('load');
    const header=p.locator(selector[slug]);
    const home=header.locator('a[href="/"],a[href="./"]');
    const link=header.getByRole('link',{name:'返回学院图谱',exact:true});
    assert.equal(await home.count(),1);
    const roomPaths=[...new Set(requests)].sort();
    const key=[hasReturn?'after':'before',slug,w+'x'+h,noCanvas?'no-canvas':forced?'forced':direct?'direct':'normal'].join('-');
    await shot(p,key+'-room');
    if(!hasReturn){
      assert.equal(await link.count(),0);
      assert.deepEqual(await header.locator('a').evaluateAll(xs=>xs.map(x=>x.pathname)),['/']);
      await home.tap();await p.waitForURL(u=>u.pathname==='/');
      await p.locator('.campaign-hero').waitFor();
      assert.deepEqual(errors,[]);
      return {slug,w,h,roomPaths,baselineOnlyHome:true};
    }
    assert.equal(await link.getAttribute('href'),atlas+'#'+slug);
    assert.equal(await link.getAttribute('target'),null);
    const hit=await rect(p,link);
    assert.ok(hit.hit&&hit.width>=44&&hit.height>=44&&hit.y>=0&&hit.y+hit.height<=h,JSON.stringify(hit));
    assert.equal(hit.pageWidth,w);
    if(noCanvas){
      const instance=await p.evaluate(()=>document.createElement('canvas').getContext('2d'));
      assert.equal(instance,null);
    }
    let tabCount=null;
    if(noCanvas||forced){
      tabCount=await tabTo(p,link);
      await shot(p,key+'-focus');
      await p.keyboard.press('Enter');
    }else await link.tap();
    await p.waitForURL(u=>u.pathname===atlas&&u.hash==='#'+slug);
    await p.waitForFunction(id=>document.querySelector('#atlas-jump')?.value===id,slug);
    const after=await read(p);
    const menu=await rect(p,p.locator('#atlas-jump'));
    assert.equal(menu.pageWidth,w);
    assert.ok(menu.hit&&menu.y>=0&&menu.y+menu.height<=h,'short viewport must show restored room selector '+JSON.stringify(menu));
    assert.ok(after.count>=50);
    assert.equal(after.selected,slug);
    assert.equal(after.continue,'/'+slug+'.html');
    assert.equal(after.rehearsal,'false');
    assert.equal(after.bookmark,direct?'false':'true');
    let otherPriorVisit=null;
    if(direct){
      assert.equal(after.raw,null);assert.equal(after.resume,null);assert.match(after.record,/未从图谱打开/);
      assert.ok(!await p.evaluate(()=>[...Object.values(localStorage),...Object.values(sessionStorage)].some(s=>s.includes('m116-local-token')||s.includes('m116-preserve-anchor'))));
      await p.goBack();
      assert.equal(new URL(p.url()).search+new URL(p.url()).hash,token,'standard browser Back must restore the exact prior room URL');
    }else{
      assert.equal(after.resume,'/'+slug+'.html');assert.doesNotMatch(after.record,/未从图谱打开/);assert.match(after.record,/从图谱打开过/);
      assert.deepEqual(JSON.parse(after.raw),{visits:[slug],last:slug,bookmarks:[slug],rehearsals:[]});
      await shot(p,key+'-atlas');
      if(slug==='release-handoff'&&w===390){
        await p.goto(url+'/concert-hall.html?showcase=m116-not-a-visit#instrument');
        await p.locator('.hall-header .room-atlas-return').tap();
        await p.waitForURL(u=>u.pathname===atlas&&u.hash==='#concert-hall');
        await p.waitForFunction(()=>document.querySelector('#atlas-jump')?.value==='concert-hall');
        const distinct=await read(p);
        assert.equal(distinct.selected,'concert-hall');
        assert.equal(distinct.resume,'/release-handoff.html');
        assert.equal(distinct.raw,after.raw,'direct room return must not overwrite prior visit state');
        assert.match(distinct.record,/未从图谱打开/);
        otherPriorVisit={selected:distinct.selected,resume:distinct.resume,untouched:true};
      }
    }
    assert.deepEqual(errors,[]);
    return {slug,w,h,noCanvas,forced,direct,roomPaths,link:hit,roomMenu:menu,tabCount,selected:after.selected,roomTitle:after.title,realVisit:!direct,resume:after.resume,normalBackPreserved:direct?true:null,otherPriorVisit,errors};
  }finally{await p.close();}
}
(async()=>{
  let a,b,browser;
  const rows=[];
  try{
    const port=+(process.env.QA_PORT||4634);
    a=await server(ROOT,port);
    if(baseline)b=await server(path.resolve(baseline),port+1);
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    for(const slug of rooms){
      for(const [w,h] of options){
        const before=b?await assess(browser,b.url,{slug,w,h,hasReturn:false}):null;
        const after=await assess(browser,a.url,{slug,w,h,hasReturn:true});
        if(before)assert.deepEqual(after.roomPaths,before.roomPaths,'native link must add no load requests');
        rows.push({before,after});
      }
      rows.push({after:await assess(browser,a.url,{slug,w:320,h:568,hasReturn:true,noCanvas:true,direct:true})});
    }
    rows.push({after:await assess(browser,a.url,{slug:'concert-hall',w:390,h:650,hasReturn:true,forced:true,direct:true})});
    console.log(JSON.stringify({atlasRoomReturnIsNative:true,sameInitialRequestPathsInBaselineMatrix:!!baseline,rows},null,2));
  }finally{
    await browser?.close();a?.proc.kill();b?.proc.kill();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
