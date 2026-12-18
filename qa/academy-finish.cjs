const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs'),zlib=require('node:zlib');
const root=require('node:path').resolve(__dirname,'..'),css=fs.readFileSync(root+'/src/academy-finish.css'),port=Number(process.env.QA_PORT||4745),host='http://127.0.0.1:'+port;
const wcag=(a,b)=>{
 const Y=x=>{const cells=x.match(/\w\w/g).map(s=>parseInt(s,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return cells[0]*.2126+cells[1]*.7152+cells[2]*.0722;};
 const v=[Y(a),Y(b)].sort((a,b)=>b-a);return (v[0]+.05)/(v[1]+.05);
};
const contrast={heroTitle:wcag('fff5e1','243338'),ctaWorst:wcag('202926','e5b777'),atlasButton:wcag('fff1db','304447'),placeholder:wcag('b9cbc6','1d3036')};
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});let browser;
 try{
  await once(server.stdout,'data');
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const errs=[],out=[];
  const make=async(width,finish,forced=false,noCanvas=false)=>{
   const p=await browser.newPage({viewport:{width,height:width<500?880:1000},hasTouch:width<500,isMobile:false,
      reducedMotion:'reduce',forcedColors:forced?'active':'none'});
   if(noCanvas)await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
   if(!finish)await p.route(r=>r.origin===host&&['/','/learning-atlas.html'].includes(r.pathname),async route=>{
    if(route.request().resourceType()!=='document')return route.continue();
    const response=await route.fetch(),html=await response.text();
    await route.fulfill({response,body:html.replace(/<link[^>]+academy-finish\.css[^>]*>/i,'')});
   });
   p.on('pageerror',e=>errs.push(e.message));return p;
  };
  async function hit(locator){
   await locator.scrollIntoViewIfNeeded();
   return locator.evaluate(el=>{
    const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return {h:r.height,w:r.width,hit:hit===el||el.contains(hit)};
   });
  }
  const heroFor='section.campaign-hero';
  for(const [name,path,ready] of [['top','/',heroFor],['atlas','/learning-atlas.html','.atlas-map-districts button']]){
   for(const width of [1440,390,320]){
    const pair={name,width,requests:{},charts:{}};
    for(const finish of [false,true]){
     const p=await make(width,finish),requests=[];
     p.on('request',r=>requests.push(r.url().slice(host.length)));
     await p.goto(host+path);await p.waitForLoadState('networkidle');await p.locator(ready).first().waitFor();
     assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
     const has=await p.evaluate(()=>[...document.styleSheets].some(s=>s.href?.endsWith('/src/academy-finish.css')));
     assert.equal(has,finish);
     const key=finish?'after':'before';
     const image=await p.screenshot();
     if(process.env.FINISH_CAPTURE_DIR)fs.writeFileSync(require('node:path').join(process.env.FINISH_CAPTURE_DIR,key+'-'+name+'-'+width+'.png'),image);
     pair.charts[key]=image;pair.requests[key]=[...new Set(requests)].sort();
     if(name==='top'){
      const h1=p.locator(heroFor+' h1');
      assert.match(await h1.textContent(),/Campaign/);
      const start=p.locator('.campaign-start');
      const node=await hit(start);assert.ok(node.hit&&node.w>=44&&node.h>=(finish?44:36));
      if(finish){
       assert.equal(await p.locator('.hero-art').evaluate(e=>getComputedStyle(e).filter),'none');
       assert.equal(await p.locator('.hero-art').evaluate(e=>getComputedStyle(e,'::before').animationName),'none');
       await p.keyboard.press('Tab');
       assert.equal(await p.evaluate(()=>document.activeElement.className),'skip-link');
      }
      await start.click();
      assert.match(p.url(),/#rhythm\//);
      await p.goBack();await p.locator(heroFor).first().waitFor();await p.evaluate(()=>window.scrollTo(0,0));
      if(width<740)await p.locator('[data-action="nav-toggle"]').click();
      const atlas=p.locator('.study-group a[href$="learning-atlas.html"]');
      assert.equal((await hit(atlas)).hit,true);
      if(finish)assert.ok((await hit(atlas)).h>=44);
      await atlas.click();await p.waitForURL('**/learning-atlas.html');
     }else{
      const dst=p.locator('.atlas-map-districts button').nth(1);
      const check=await hit(dst);assert.ok(check.hit&&check.h>=44);
      await dst.click();assert.equal(await dst.getAttribute('aria-pressed'),'true');
      const find=p.locator('#atlas-search');const findBox=await hit(find);assert.ok(findBox.hit&&findBox.h>=44);
      await find.fill('和声');await p.locator('.atlas-search-preview').first().waitFor();
      await p.locator('.atlas-search-preview').first().click();
      const bookmark=p.locator('#atlas-bookmark');assert.equal((await hit(bookmark)).hit,true);
      await bookmark.click();assert.equal(await bookmark.getAttribute('aria-pressed'),'true');
      const enter=p.locator('#atlas-enter'),target=await enter.getAttribute('href');
      const entryBox=await hit(enter);assert.ok(entryBox.hit&&entryBox.h>=44);
      await enter.click();await p.waitForURL(new RegExp(target.replace(/^\/?/,'/').replace(/\./g,'\\.')+'$'));
     }
     await p.close();
    }
    const added=pair.requests.after.filter(x=>!pair.requests.before.includes(x));
    const missing=pair.requests.before.filter(x=>!pair.requests.after.includes(x));
    assert.deepEqual(added,['/src/academy-finish.css']);
    assert.deepEqual(missing,name==='top'?['/assets/rhythm-wave.jpg']:[]);
    assert.ok(!pair.charts.before.equals(pair.charts.after));
    out.push({name,width,before:pair.requests.before.length,after:pair.requests.after.length,added,missing,overflow:false,controls:'PASS'});
   }
  }
  const forced=await make(320,true,true,true);
  await forced.goto(host+'/learning-atlas.html');await forced.locator('.atlas-fallback').waitFor();
  const checked=forced.locator('#atlas-map-districts [aria-pressed="true"]');
  assert.match(await checked.evaluate(e=>getComputedStyle(e).outlineStyle),/solid/);
  assert.equal(await forced.locator('.atlas-intro').evaluate(e=>getComputedStyle(e,'::before').display),'none');
  await forced.locator('#atlas-map-districts button').nth(1).press('Enter');
  const enter=forced.locator('#atlas-enter');
  await enter.press('Enter');await forced.waitForURL(u=>u.pathname.endsWith('.html')&&u.pathname!=='/learning-atlas.html');
  await forced.goto(host+'/');
  assert.equal(await forced.locator('.hero-art').evaluate(e=>getComputedStyle(e).display),'none');
  const cta=forced.locator('.campaign-start');await cta.focus();
  assert.match(await cta.evaluate(e=>getComputedStyle(e).outlineStyle),/solid/);
  await cta.press('Enter');assert.match(forced.url(),/#rhythm\//);
  assert.deepEqual(errs,[]);
  assert.ok(Object.values(contrast).every(r=>r>4.5));
  console.log(JSON.stringify({actualLinkedStyleControls:true,results:out,forcedColorsNoCanvas:'both native entrypoints passed',contrastRepresentative:contrast,stylesheetBytes:css.length,gzipBytes:zlib.gzipSync(css).length,pageErrors:errs},null,2));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
