'use strict';
// Fixed M431–M434 vocabulary witnesses, not read from the alias model.
// Linux browser keyboard events are real; insertText is not a physical IME test.
const A=require('node:assert/strict'),pw=require('playwright');
const {createServer}=require('node:http'),{realpath,stat,readFile}=require('node:fs/promises'),path=require('node:path');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const root=path.resolve(process.env.QA_STATIC_DIR||process.env.QA_M435_ROOT||path.resolve(__dirname,'..'));
const baseline=process.env.QA_M435_EXPECT_MISSING==='1';
const P=[
 {id:'two-hand-lab',title:'双手读谱实验室',heading:'双手读谱实验室',elective:'多谱号键盘缩编台',
  district:'score',zone:'谱作廊',marker:'osk-entry',detail:'osk-room',tag:'osk',
  terms:['多谱号键盘缩编台','多谱号键盘缩编','多譜號鍵盤縮編','open score keyboard reduction',
   'mixed clef keyboard reduction','ＭＩＸＥＤ　ＣＬＥＦ　ＫＥＹＢＯＡＲＤ　ＲＥＤＵＣＴＩＯＮ']},
 {id:'bowing-rail-studio',title:'弓路工坊',heading:'弓段轨台',elective:'单音震音接力台',
  district:'stage',zone:'合奏台',marker:'btr-open',detail:'btr-room',tag:'btr',
  terms:['单音震音接力台','单音震音','單音震音','measured tremolo','unmeasured tremolo','ＭＥＡＳＵＲＥＤ　ＴＲＥＭＯＬＯ']},
 {id:'cadence-workshop',title:'终止辨听工坊',heading:'终止辨听工坊',elective:'乐句共享接点台',
  district:'score',zone:'谱作廊',marker:'phg-open',detail:'phg-room',tag:'phg',
  terms:['乐句共享接点台','乐句共享接点','樂句共享接點','phrase overlap','phrase elision','ＰＨＲＡＳＥ－ＥＬＩＳＩＯＮ']},
 {id:'listening-experiment',title:'听辨实验设计舱',heading:'听辨实验设计舱',elective:'同均值分布台',
  district:'field',zone:'新工作室',marker:'ld-open',detail:'ld-annex',tag:'ld',
  terms:['同均值分布台','同均值分布','相同均值不同分布','same mean different distribution',
   'onset error distribution','ＯＮＳＥＴ　ＥＲＲＯＲ　ＤＩＳＴＲＩＢＵＴＩＯＮ']},
];
const older=[
 ['phrase',['historical-phrase-observatory','historical-phrase-lab','phrase-gallery','noh-phrase-weave','italian-phrase-link-studio','sightsinging-phrase-studio']],
 ...['tremolo','onset error','keyboard reduction','缩编','震音','均值','phrase overlap extra','单音震音 讨论'].map(q=>[q,[]]),
 ['cor anglais',['reed-clef-rehearsal'],'双簧换管桥'],
 ['English diphthong',['lyric-prosody-stage'],'双元音尾滑音轨'],
 ...P.map(r=>[r.title,[r.id]]),
];
const atlas='/learning-atlas.html',school='/index.html#campaign',height=568;
const aq='#academy-study-filter-query',ar='#field-study-nav a[data-study-id]:not([hidden])';
const tq='#atlas-search',tr='#atlas-search-results a[data-open]';
const ad='#academy-study-filter-district', ata='#atlas-enter';
const open=r=>ar+'[data-study-id="'+r.id+'"]', preview=r=>'#atlas-search-results button[data-search-preview][data-preview="'+r.id+'"]';
const room=r=>'/'+r.id+'.html', summary=r=>'#'+r.marker, detail=r=>'#'+r.detail;
const attachment=r=>'#atlas-attached-list [data-atlas-attachment="'+r.marker+'"]';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
const port=Number(process.env.QA_PORT||0);
A.ok(Number.isInteger(port)&&port>=0&&port<=65535);
const frames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const active=(p,s)=>p.evaluate(s=>!!document.activeElement?.matches(s),s);
const go=(p,s)=>p.waitForURL(u=>u.pathname+u.hash===s);
async function serve(){
 const dir=await realpath(root);
 const srv=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(name==='/favicon.ico')return res.writeHead(204).end();
   const f=await realpath(path.resolve(dir,'.'+(name==='/'?'/index.html':name)));
   if(!f.startsWith(dir+path.sep)||!(await stat(f)).isFile())return res.writeHead(404).end();
   const bytes=await readFile(f);
   res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Content-Length':bytes.length,
     'Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>srv.once('error',no).listen(port,'127.0.0.1',yes));
 return {srv,origin:'http://127.0.0.1:'+srv.address().port};
}
function observe(){
 HTMLCanvasElement.prototype.getContext=()=>null;
 const q=window.__m435={id:crypto.randomUUID(),contexts:0,plays:0,inputs:[],pages:[],clicks:[],writes:[]};
 for(const method of ['setItem','removeItem','clear']){
  const original=Storage.prototype[method];
  Storage.prototype[method]=function(...args){
   q.writes.push([this===localStorage?'local':'session',method,args[0]??null]);
   return original.apply(this,args);
  };
 }
 const Native=window.AudioContext||window.webkitAudioContext;
 if(Native){
  class Audio extends Native{constructor(...args){super(...args);q.contexts++;}}
  if(window.AudioContext)window.AudioContext=Audio;
  if(window.webkitAudioContext)window.webkitAudioContext=Audio;
 }
 const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(...args){q.plays++;return play.apply(this,args);};
 addEventListener('pageshow',e=>q.pages.push([e.isTrusted,e.persisted,performance.getEntriesByType('navigation')[0]?.type]));
 addEventListener('input',e=>{
  if(e.target.matches?.('#atlas-search,#academy-study-filter-query')&&e.target.value)
   q.inputs.push([e.target.id,e.target.value,e.isTrusted]);
 },true);
 addEventListener('click',e=>{
  const target=e.target.closest?.('a,button,summary');
  if(!target)return;
  const row={id:target.id,open:target.dataset.open||null,study:target.dataset.studyId||null,
   preview:target.dataset.searchPreview?target.dataset.preview:null,attachment:target.dataset.atlasAttachment||null,
   trusted:e.isTrusted,detail:e.detail};
  q.clicks.push(row);
  if(row.id==='atlas-enter'||row.study||row.preview||row.attachment||target.localName==='summary')
   console.log('__m435_click__'+JSON.stringify(row));
 },true);
}
async function fresh(browser,origin,width){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 await ctx.addInitScript(observe);
 const p=await ctx.newPage();p.setDefaultTimeout(6500);
 const errors=[],docs=[],clicks=[],media=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 p.on('request',r=>{
  if(r.resourceType()==='media'||/\.(?:wav|mp3|flac|ogg|m4a|mp4|opus)(?:\?|$)/i.test(r.url()))media.push(r.url());
  if(r.isNavigationRequest()&&r.resourceType()==='document')docs.push(new URL(r.url()).pathname);});
 p.on('console',r=>{const t=r.text();if(t.startsWith('__m435_click__'))clicks.push(JSON.parse(t.slice(14)));});
 await p.route('**/*',r=>{
  if(new URL(r.request().url()).origin===origin&&['GET','HEAD'].includes(r.request().method()))return r.continue();
  errors.push(r.request().method()+' '+r.request().url());return r.abort();
 });
 return {ctx,p,errors,docs,clicks,media};
}
async function tabTo(p,s,{reverse=false,limit=70}={}){
 for(let i=0;i<=limit;i++){
  if(await active(p,s))return i;
  if(i<limit)await p.keyboard.press(reverse?'Shift+Tab':'Tab');
 }
 throw Error('native Tab did not reach '+s+' from '+await p.evaluate(()=>document.activeElement.outerHTML.slice(0,150)));
}
async function type(p,s,value){
 A.ok(await active(p,s),'search must already have keyboard focus');
 await p.keyboard.press('Control+a');await p.keyboard.press('Backspace');await p.keyboard.insertText(value);
 A.equal(await p.locator(s).inputValue(),value);
 A.deepEqual(await p.evaluate(()=>__m435.inputs.at(-1)),[s.slice(1),value,true]);
}
const viewport=p=>p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.documentElement.scrollLeft]);
const state=p=>p.evaluate(()=>({doc:__m435.id,count:history.length,href:location.href,pages:__m435.pages,
 audio:[__m435.contexts,__m435.plays],writes:__m435.writes,records:[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)]))}));
const text=p=>p.evaluate(()=>({hasSound:__m435.contexts+__m435.plays,
 records:JSON.parse(localStorage.getItem('overtone-atlas-v1')||'null')}));
const native=c=>A.ok(c?.trusted&&c.detail===0,'trusted keyboard activation: '+JSON.stringify(c));
const onlyVisit=id=>({last:id,visits:[id],bookmarks:[],rehearsals:[]});
function measure(p,s){
 return p.locator(s).evaluate(n=>{
  const g=getComputedStyle(n),r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
  return {focus:n===document.activeElement,native:n.matches(':focus-visible'),ring:g.outlineStyle!=='none'?parseFloat(g.outlineWidth):0,
   offset:parseFloat(g.outlineOffset)||0,
   visible:n.contains(document.elementFromPoint(x,y)),box:[r.x,r.y,r.width,r.height]};
 });
}
function usable(f){
 A.ok(f.focus&&f.native&&f.visible&&f.ring>=2&&f.box[2]>=44&&f.box[3]>=44,JSON.stringify(f));
}
async function witness(p,{isAtlas,term,ids,name=null}){
 const s=isAtlas?tr:ar;
 const rows=await p.locator(s).evaluateAll((links,isAtlas)=>links.filter(n=>n.getClientRects().length).map(n=>{
  const tag=isAtlas?n.closest('li').querySelector('[data-atlas-elective]:not([hidden])')
   :n.querySelector('[data-study-elective]:not([hidden])');
  const label=tag?.getClientRects().length?tag.textContent.trim():null;
  const described=isAtlas&&tag?.id?n.closest('li').querySelector('button[data-search-preview]')
   .getAttribute('aria-describedby')===tag.id:null;
  return [n.dataset.open||n.dataset.studyId,n.getAttribute('href'),label,described];
 }),isAtlas);
 A.deepEqual(rows.map(r=>r.slice(0,2)),ids.map(id=>[id,(isAtlas?'/':'./')+id+'.html']),term);
 for(const [, ,label,described] of rows){
  if(name){A.ok(label?.includes(name),term+' missing visible elective label: '+label);
   if(isAtlas)A.equal(described,true,term+' preview does not describe the elective to AT');
  }else A.equal(label,null,term+' leaked elective title');
 }
 if(!ids.length)A.match(await p.locator(isAtlas?'#atlas-search-help':'#academy-study-filter-status').textContent(),isAtlas?/没有匹配/:/No field studies found/);
 return rows;
}
async function inRoom(p,r,located){
 await go(p,room(r)+(located?summary(r):''));await p.locator('main').waitFor();await frames(p);
 A.equal(await p.locator('h1').textContent(),r.heading);
 A.match(await p.locator(summary(r)).textContent(),new RegExp(r.elective));
 A.equal(await p.locator(detail(r)).evaluate(e=>e.open),false,'arrival must not open elective');
 const before=await state(p);
 A.deepEqual(before.audio,[0,0]);
 A.deepEqual(before.writes,[]);
 if(!located)return before;
 const ring=await measure(p,summary(r));
 usable(ring);
 A.ok(await p.locator(summary(r)).evaluate(n=>n.matches(':target')),'native fragment must land on a summary');
 A.ok(ring.box[1]>=ring.ring+Math.max(0,ring.offset)&&ring.box[1]+ring.box[3]+ring.ring+Math.max(0,ring.offset)<=height,JSON.stringify(ring));
 await p.keyboard.press('Enter');
 await p.locator('#'+r.tag+'-fallback').waitFor({state:'visible'});
 A.equal(await p.locator(detail(r)).evaluate(e=>e.open),true);
 await frames(p);
 const after=await state(p);
 A.deepEqual(after,before,'explicit opening changed history, audio or progress');
 native(await p.evaluate(()=>__m435.clicks.at(-1)));
 return {ring,target:r.marker,openedNative:true};
}
async function selectPreview(p,r){
 await tabTo(p,preview(r));await p.keyboard.press('Enter');
 A.ok(await active(p,'#atlas-room'),'preview focuses the existing room heading');
 A.equal(await p.locator('#atlas-jump').inputValue(),r.id);
 A.equal(await p.locator('#atlas-map-name').textContent(),r.zone);
 await p.locator(attachment(r)).waitFor();
 A.equal(await p.locator(attachment(r)).getAttribute('href'),room(r)+summary(r));
 A.equal(await p.locator(attachment(r)).getAttribute('data-open'),null);
 A.equal(await p.locator(attachment(r)).getAttribute('data-atlas-open-direct'),null);
 A.equal(await p.locator(attachment(r)).locator('..').locator('h4').textContent(),r.elective);
 native(await p.evaluate(()=>__m435.clicks.at(-1)));
}
async function queries(p,isAtlas){
 const field=isAtlas?tq:aq;
 const positives=[],controls=[];
 for(const r of P)for(const [i,term] of r.terms.entries()){
  if(!isAtlas)await p.locator(ad).selectOption('all');
  await type(p,field,term);
  await witness(p,{isAtlas,term,ids:baseline?[]:[r.id],name:baseline?null:r.elective});
  positives.push([term,'all',baseline?0:1]);
  if(!isAtlas&&i===0){
   await p.locator(ad).selectOption(r.district);
   await witness(p,{isAtlas,term,ids:baseline?[]:[r.id],name:baseline?null:r.elective});
   positives.push([term,r.district,baseline?0:1]);
   await p.locator(ad).selectOption('culture');
   await witness(p,{isAtlas,term,ids:[]});
   positives.push([term,'culture',0]);
  }
 }
 if(!isAtlas)await p.locator(ad).selectOption('all');
 for(const [term,ids,name=null] of older){
  await type(p,field,term);await witness(p,{isAtlas,term,ids,name});controls.push([term,ids]);
 }
 return {positives,controls};
}
const noErrors=(errors,media)=>{A.deepEqual(errors,[]);A.deepEqual(media,[]);};
async function academy(b,origin,width,pair){
 const {ctx,p,errors,docs,clicks,media}=await fresh(b,origin,width);
 try{
  A.equal((await p.goto(origin+school)).status(),200);await frames(p);
  const toggle='[data-action="nav-toggle"]';
  await tabTo(p,toggle);await p.keyboard.press('Enter');await tabTo(p,aq);
  const initial=await state(p),rooms=await p.locator(ar).count();
  A.ok(rooms>=217);
  const inventory=width===264?await queries(p,false):null;
  A.deepEqual(await state(p),initial,'Academy filtering wrote state or navigated');
  A.deepEqual(await viewport(p),[width,width,0]);
  if(baseline){noErrors(errors,media);return {width,rooms,...inventory};}
  const trips=[];
  for(const [i,r] of pair.entries()){
   await p.locator(ad).selectOption(r.district);
   const term=r.terms[i?1:5];
   await type(p,aq,term);await witness(p,{term,ids:[r.id],name:r.elective});
   await p.keyboard.press('Enter');
   await p.waitForFunction(s=>document.activeElement.matches(s),open(r));await frames(p);
   usable(await measure(p,open(r)));
   const before=await state(p);
   A.deepEqual(before.records,initial.records);A.deepEqual(before.writes,[]);
   await Promise.all([go(p,room(r)),p.keyboard.press('Enter')]);
   const entered=await inRoom(p,r,false);
   A.equal(entered.count,initial.count+1);
   A.deepEqual(entered.records,initial.records);
   native(clicks.find(c=>c.study===r.id));
   await p.goBack({waitUntil:'load'});await go(p,school);
   await p.waitForFunction(s=>document.activeElement.matches(s),open(r));await frames(p);
   const back=await state(p);
   A.equal(back.count,entered.count);
   A.ok(back.pages.at(-1)[0]&&(back.pages.at(-1)[1]||back.pages.at(-1)[2]==='back_forward'));
   A.equal(await p.locator(ad).inputValue(),r.district);
   A.equal(await p.locator(aq).inputValue(),term);
   await witness(p,{term,ids:[r.id],name:r.elective});usable(await measure(p,open(r)));
   A.deepEqual(back.records,initial.records);A.deepEqual(back.writes,[]);
   A.deepEqual(back.audio,initial.audio);A.deepEqual(await viewport(p),[width,width,0]);
   trips.push({id:r.id,term,restoredFocus:r.id,academyNoCredit:true});
   if(!i)await tabTo(p,aq,{reverse:true});
  }
  noErrors(errors,media);
  return {width,rooms,...inventory,trips,docs};
 }finally{await ctx.close();}
}
async function backToSearch(p,r,term,count){
 await p.goBack({waitUntil:'load'});await go(p,atlas+'#'+r.id);
 await p.waitForFunction(()=>document.activeElement.id==='atlas-enter');await frames(p);
 const back=await state(p);
 A.equal(back.count,count);
 A.ok(back.pages.at(-1)[0]&&(back.pages.at(-1)[1]||back.pages.at(-1)[2]==='back_forward'));
 A.equal(await p.locator(tq).inputValue(),term);
 usable(await measure(p,ata));
 A.equal(await p.locator(ata).getAttribute('data-open'),r.id);
 await witness(p,{isAtlas:true,term,ids:[r.id],name:r.elective});
 return back;
}
async function campus(b,origin,width,pair){
 const {ctx,p,errors,docs,clicks,media}=await fresh(b,origin,width);
 try{
  A.equal((await p.goto(origin+atlas)).status(),200);await p.locator('.atlas-fallback').waitFor();
  A.equal(await p.locator('.atlas-canvas').getAttribute('data-atlas-renderer'),'unavailable');
  await tabTo(p,tq);
  const initial=await state(p);
  const inventory=width===264?await queries(p,true):null;
  A.deepEqual(await state(p),initial,'Atlas search must not leave, play or write storage');
  A.deepEqual(await viewport(p),[width,width,0]);
  if(baseline){noErrors(errors,media);return {width,...inventory};}
  const visits=[],trips=[];
  for(const [i,r] of pair.entries()){
   const term=r.terms[width===264?3:5];
   const cycleStart=await state(p);
   await type(p,tq,term);await selectPreview(p,r);
   await tabTo(p,ata);await frames(p);usable(await measure(p,ata));
   const pre=await state(p);
   A.equal(pre.count,initial.count+i);
   A.deepEqual(pre.writes,cycleStart.writes);A.deepEqual(pre.records,cycleStart.records);
   await Promise.all([go(p,room(r)),p.keyboard.press('Enter')]);
   const entered=await inRoom(p,r,false);
   A.equal(entered.count,initial.count+1);
   visits.unshift(r.id);
   A.deepEqual(await text(p),{hasSound:0,records:{...onlyVisit(r.id),visits}});
   native(clicks.find(c=>c.id==='atlas-enter'&&c.open===r.id));
   const back=await backToSearch(p,r,term,entered.count);
   A.deepEqual(back.records,entered.records);A.deepEqual(back.audio,[0,0]);
   await tabTo(p,attachment(r));await frames(p);usable(await measure(p,attachment(r)));
   const preLocator=await state(p);
   A.equal(preLocator.count,back.count);A.deepEqual(preLocator.records,back.records);
   const departure={href:null,query:term,focus:await p.evaluate(()=>document.activeElement.dataset.atlasAttachment)};
   departure.href=new URL(preLocator.href).pathname+new URL(preLocator.href).hash;
   await Promise.all([go(p,room(r)+summary(r)),p.keyboard.press('Enter')]);
   const target=await inRoom(p,r,true),located=await state(p);
   A.equal(located.count,preLocator.count);
   A.deepEqual(located.records,back.records,'optional signpost credited a visit or edited learning storage');
   native(clicks.find(c=>c.attachment===r.marker));
   await p.goBack({waitUntil:'load'});await go(p,atlas+'#'+r.id);
   await p.locator(attachment(r)).waitFor();await frames(p);
   const locatorBack=await state(p);
   A.deepEqual(locatorBack.records,back.records);A.deepEqual(locatorBack.audio,[0,0]);
   A.deepEqual(await viewport(p),[width,width,0]);
   const witnessBack={url:new URL(p.url()).pathname+new URL(p.url()).hash,query:await p.locator(tq).inputValue(),
    focus:await p.evaluate(()=>document.activeElement?.dataset?.atlasAttachment||document.activeElement?.id||document.activeElement?.tagName),
    persisted:locatorBack.pages.at(-1)?.[1]??null,nav:locatorBack.pages.at(-1)?.[2]??null};
   trips.push({id:r.id,term,ctaReturn:{query:term,focus:ata},locator:{...target,credit:false,departure,back:witnessBack}});
   if(!i){
    // Bootstrap a new genuine Tab walk after leaving the currently focused link;
    // native Back may restore a focusable control or the document itself.
    if(!await active(p,tq)){
     const anchor=await active(p,'body');
     await tabTo(p,tq,{reverse:!anchor});
    }
   }
  }
  noErrors(errors,media);
  return {width,...inventory,trips,docs,lastVisits:visits};
 }finally{await ctx.close();}
}
(async()=>{
 A.ok(['chromium','webkit'].includes(engine));
 const {srv,origin}=await serve();let b;
 try{
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const receipt={engine,version:b.version(),serve:process.env.QA_STATIC_DIR?'static':'source',baseline,academy:[],atlas:[]};
  for(const [i,width] of (baseline?[264]:[264,320]).entries()){
   const pair=P.slice(i*2,i*2+2);
   receipt.academy.push(await academy(b,origin,width,pair));
   receipt.atlas.push(await campus(b,origin,width,pair));
  }
  console.log(JSON.stringify(receipt));
 }finally{try{await b?.close();}finally{await new Promise(r=>srv.close(r));}}
})().catch(e=>{console.error(e);process.exitCode=1;});
