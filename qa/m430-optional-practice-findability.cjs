'use strict';
// Fixed M427/M429 vocabulary witnesses, not read from the alias model.
// Linux browser keyboard events are real; insertText is not a physical IME test.
const A=require('node:assert/strict'),pw=require('playwright');
const {createServer}=require('node:http'),{realpath,stat,readFile}=require('node:fs/promises'),path=require('node:path');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const root=path.resolve(process.env.QA_STATIC_DIR||process.env.QA_M430_ROOT||path.resolve(__dirname,'..'));
const baseline=process.env.QA_M430_EXPECT_MISSING==='1';
const P=[
 {id:'lyric-prosody-stage',title:'唱词焦点排练场',elective:'双元音尾滑音轨',tag:'edt',audio:'#lp-audio',
  terms:['双元音尾滑音轨','双元音','英语双元音','雙元音','英語雙元音','diphthong','diphthongs',
   'english diphthong','english diphthongs','ＥＮＧＬＩＳＨ　ＤＩＰＨＴＨＯＮＧＳ']},
 {id:'reed-clef-rehearsal',title:'三簧分谱校台',elective:'双簧换管桥',tag:'rhh',audio:'#rc-audio',
  terms:['双簧换管桥','英国管','英國管','英国管换管','双簧管换英国管','english horn',
   'english horn doubling','cor anglais','ＥＮＧＬＩＳＨ　ＨＯＲＮ']},
];
const older=[
 ['元音',['vowel-resonance-bridge','german-lyric-bridge','italian-stop-diction-studio','aria-prosody-studio','spanish-rhotic']],
 ['双簧管',['reed-clef-rehearsal']],['horn',['horn-stop-studio']],['换管',[]],
 ['melisma',['lyric-prosody-stage']],['english',['english-source-counterclaim']],
 ['终止四六',['six-four-fork']],['双元音 nonsense',[]],['horn diphthong',[]],
 ...P.map(r=>[r.title,[r.id]]),
];
const atlas='/learning-atlas.html',school='/index.html#campaign',height=568;
const aq='#academy-study-filter-query',ar='#field-study-nav a[data-study-id]:not([hidden])';
const tq='#atlas-search',tr='#atlas-search-results a[data-open]';
const ad='#academy-study-filter-district', ata='#atlas-enter';
const open=r=>ar+'[data-study-id="'+r.id+'"]', preview=r=>'#atlas-search-results button[data-search-preview][data-preview="'+r.id+'"]';
const room=r=>'/'+r.id+'.html', summary=r=>'#'+r.tag+'-entry', detail=r=>'#'+r.tag+'-room';
const attachment=r=>'#atlas-attached-list [data-atlas-attachment="'+r.tag+'-entry"]';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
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
 await new Promise((yes,no)=>srv.once('error',no).listen(0,'127.0.0.1',yes));
 return {srv,origin:'http://127.0.0.1:'+srv.address().port};
}
function observe(){
 HTMLCanvasElement.prototype.getContext=()=>null;
 const q=window.__m430={id:crypto.randomUUID(),contexts:0,plays:0,inputs:[],pages:[],clicks:[]};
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
   console.log('__m430_click__'+JSON.stringify(row));
 },true);
}
async function fresh(browser,origin,width){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 await ctx.addInitScript(observe);
 const p=await ctx.newPage();p.setDefaultTimeout(6500);
 const errors=[],docs=[],clicks=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 p.on('request',r=>{if(r.isNavigationRequest()&&r.resourceType()==='document')docs.push(new URL(r.url()).pathname);});
 p.on('console',r=>{const t=r.text();if(t.startsWith('__m430_click__'))clicks.push(JSON.parse(t.slice(14)));});
 await p.route('**/*',r=>{
  if(new URL(r.request().url()).origin===origin&&['GET','HEAD'].includes(r.request().method()))return r.continue();
  errors.push(r.request().method()+' '+r.request().url());return r.abort();
 });
 return {ctx,p,errors,docs,clicks};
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
 A.deepEqual(await p.evaluate(()=>__m430.inputs.at(-1)),[s.slice(1),value,true]);
}
const viewport=p=>p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.documentElement.scrollLeft]);
const state=p=>p.evaluate(()=>({doc:__m430.id,count:history.length,href:location.href,pages:__m430.pages,
 audio:[__m430.contexts,__m430.plays],records:[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)]))}));
const text=p=>p.evaluate(()=>({hasSound:__m430.contexts+__m430.plays,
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
async function inRoom(p,r,suffix,{openIt=false,hasMarker=false}={}){
 await go(p,room(r)+suffix);await p.locator('main').waitFor();await frames(p);
 A.equal(await p.locator('h1').textContent(),r.title);
 const marker=hasMarker?summary(r):detail(r)+' > summary';
 A.match(await p.locator(marker).textContent(),new RegExp(r.elective));
 A.equal(await p.locator(detail(r)).evaluate(e=>e.open),false,'locator or room entry must not open elective');
 A.match(await p.locator(r.audio).textContent(),/未播放/);
 A.deepEqual((await state(p)).audio,[0,0]);
 if(!openIt)return;
 const hit=await p.locator(marker).evaluate(n=>{
  const r=n.getBoundingClientRect();
  return {target:n.matches(':target'),focus:document.activeElement===n,
   hit:n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),size:[r.width,r.height]};
 });
 A.ok(hit.target&&hit.hit&&hit.focus&&hit.size.every(n=>n>=44),JSON.stringify(hit));
 const ring=await measure(p,marker);
 usable(ring);
 A.ok(ring.box[1]>=ring.ring+Math.max(0,ring.offset),'fragment clipped the top of the focus ring');
 const before=await state(p);
 await p.keyboard.press('Enter');
 await p.locator('#'+r.tag+'-fallback').waitFor({state:'visible'});
 A.equal(await p.locator(detail(r)).evaluate(e=>e.open),true);
 await frames(p);
 const after=await state(p);
 A.deepEqual(after,before,'opting into exercise changed history, audio or progress');
 native(await p.evaluate(()=>__m430.clicks.at(-1)));
 return {focusReached:true,openedNativeDetails:true,ring};
}
async function academy(b,origin,width,play){
 const {ctx,p,errors,docs,clicks}=await fresh(b,origin,width);
 try{
  A.equal((await p.goto(origin+school)).status(),200);await frames(p);
  const toggle='[data-action="nav-toggle"]';
  await tabTo(p,toggle);await p.keyboard.press('Enter');
  await tabTo(p,aq);
  const initial=await state(p);const all=await p.locator(ar).count();
  A.ok(all>=217);
  const positives=[], controls=[];
  for(const r of P)for(const term of r.terms){
   for(const district of ['all','field','score']){
    await p.locator(ad).selectOption(district);
    await type(p,aq,term);
    const expected=!baseline&&district!=='score'?[r.id]:[];
    await witness(p,{term,ids:expected,name:expected.length?r.elective:null});
    positives.push([term,district,expected.length]);
   }
  }
  await p.locator(ad).selectOption('all');
  for(const [term,ids] of older){await type(p,aq,term);await witness(p,{term,ids});controls.push(term);}
  await p.locator(ad).selectOption('field');const term=width===264?play.terms[1]:play.terms.at(-1);
  await type(p,aq,term);
  A.deepEqual(await state(p),initial,'sidebar filtering wrote state or navigated');
  A.deepEqual(await viewport(p),[width,width,0]);
  if(baseline){A.deepEqual(errors,[]);return {width,positives,controls,rooms:all};}
  await p.keyboard.press('Enter');
  await p.waitForFunction(s=>document.activeElement.matches(s),open(play));await frames(p);
  usable(await measure(p,open(play)));
  A.deepEqual(await state(p),initial,'first Enter must only focus existing room link');
  await Promise.all([go(p,room(play)),p.keyboard.press('Enter')]);
  await inRoom(p,play,'',{hasMarker:true});
  const entered=await state(p);A.equal(entered.count,initial.count+1);
  native(clicks.find(c=>c.study===play.id));
  await p.goBack({waitUntil:'load'});await go(p,school);
  await p.waitForFunction(s=>document.activeElement.matches(s),open(play));await frames(p);
  const back=await state(p);
  A.equal(back.count,entered.count);
  A.ok(back.pages.at(-1)[0]&&(back.pages.at(-1)[1]||back.pages.at(-1)[2]==='back_forward'));
  A.equal(await p.locator(ad).inputValue(),'field');
  A.equal(await p.locator(aq).inputValue(),term);
  await witness(p,{term,ids:[play.id],name:play.elective});usable(await measure(p,open(play)));
  A.deepEqual(back.records,initial.records);A.deepEqual(back.audio,initial.audio);
  A.deepEqual(await viewport(p),[width,width,0]);A.deepEqual(errors,[]);
  return {width,positives,controls,rooms:all,activated:play.id,returned:{query:term,focus:play.id},docs};
 }finally{await ctx.close();}
}
async function selectPreview(p,r){
 await tabTo(p,preview(r));await p.keyboard.press('Enter');
 A.ok(await active(p,'#atlas-room'),'preview focuses room heading');
 A.equal(await p.locator('#atlas-jump').inputValue(),r.id);
 A.equal(await p.locator('#atlas-map-name').textContent(),'新工作室');
 await p.locator(attachment(r)).waitFor();
 A.equal(await p.locator(attachment(r)).getAttribute('href'),room(r)+summary(r));
 A.equal(await p.locator(attachment(r)).getAttribute('data-open'),null);
 A.equal(await p.locator(attachment(r)).getAttribute('data-atlas-open-direct'),null);
 A.equal(await p.locator(attachment(r)).locator('..').locator('h4').textContent(),r.elective);
 native(await p.evaluate(()=>__m430.clicks.at(-1)));
}
async function campus(b,origin,width,play,locate){
 const {ctx,p,errors,docs,clicks}=await fresh(b,origin,width);
 try{
  A.equal((await p.goto(origin+atlas)).status(),200);await p.locator('.atlas-fallback').waitFor();
  A.equal(await p.locator('.atlas-canvas').getAttribute('data-atlas-renderer'),'unavailable');
  await tabTo(p,tq);
  const initial=await state(p);
  const positives=[],controls=[];
  for(const r of P)for(const term of r.terms){
   await type(p,tq,term);
   await witness(p,{isAtlas:true,term,ids:baseline?[]:[r.id],name:baseline?null:r.elective});
   positives.push([term,baseline?0:1]);
  }
  for(const [term,ids] of older){await type(p,tq,term);await witness(p,{isAtlas:true,term,ids});controls.push(term);}
  A.deepEqual(await state(p),initial,'search must not leave, play or write storage');
  A.deepEqual(await viewport(p),[width,width,0]);
  if(baseline){A.deepEqual(errors,[]);return {width,positives,controls};}
  const term=width===264?play.terms[1]:play.terms.at(-1);
  await type(p,tq,term);await selectPreview(p,play);
  await tabTo(p,ata);await frames(p);
  usable(await measure(p,ata));
  const pre=await state(p);
  A.equal(pre.count,initial.count);
  A.deepEqual(pre.records,initial.records);A.deepEqual(pre.audio,[0,0]);
  await Promise.all([go(p,room(play)),p.keyboard.press('Enter')]);
  await inRoom(p,play,'',{hasMarker:true});
  const entered=await state(p);A.equal(entered.count,initial.count+1);
  A.deepEqual(await text(p),{hasSound:0,records:onlyVisit(play.id)});
  native(clicks.find(c=>c.id==='atlas-enter'&&c.open===play.id));
  await p.goBack({waitUntil:'load'});await go(p,atlas+'#'+play.id);
  await p.locator('.atlas-fallback').waitFor();await frames(p);
  const back=await state(p);A.equal(back.count,entered.count);
  A.ok(back.pages.at(-1)[0]&&(back.pages.at(-1)[1]||back.pages.at(-1)[2]==='back_forward'));
  A.equal(await p.locator(tq).inputValue(),term);
  usable(await measure(p,ata));await witness(p,{isAtlas:true,term,ids:[play.id],name:play.elective});
  A.deepEqual(await text(p),{hasSound:0,records:onlyVisit(play.id)});
  await tabTo(p,tq,{reverse:true});
  const locateTerm=locate===P[0]?'english diphthong':'cor anglais';
  await type(p,tq,locateTerm);await selectPreview(p,locate);
  await tabTo(p,attachment(locate));await frames(p);
  usable(await measure(p,attachment(locate)));
  const preLocator=await state(p);
  A.equal(preLocator.count,back.count);A.deepEqual(preLocator.records,back.records);
  await Promise.all([go(p,room(locate)+summary(locate)),p.keyboard.press('Enter')]);
  const target=await inRoom(p,locate,summary(locate),{hasMarker:true,openIt:true});
  const located=await state(p);
  A.deepEqual(located.records,back.records,'optional signpost credited a visit or edited learning storage');
  native(clicks.find(c=>c.attachment===locate.tag+'-entry'));
  await p.goBack({waitUntil:'load'});await go(p,atlas+'#'+locate.id);
  await p.locator(attachment(locate)).waitFor();
  A.deepEqual((await state(p)).records,back.records);
  A.deepEqual(await viewport(p),[width,width,0]);A.deepEqual(errors,[]);
  return {width,positives,controls,activated:play.id,returned:{query:term,focus:ata},
   locator:{id:locate.id,term:locateTerm,credit:false,...target},docs};
 }finally{await ctx.close();}
}
(async()=>{
 A.ok(['chromium','webkit'].includes(engine));
 const {srv,origin}=await serve();let b;
 try{
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const receipt={engine,version:b.version(),built:!!process.env.QA_STATIC_DIR,baseline,academy:[],atlas:[]};
  for(const [i,width] of [264,320].entries()){
   receipt.academy.push(await academy(b,origin,width,P[i]));
   receipt.atlas.push(await campus(b,origin,width,P[i],P[1-i]));
  }
  console.log(JSON.stringify(receipt));
 }finally{try{await b?.close();}finally{await new Promise(r=>srv.close(r));}}
})().catch(e=>{console.error(e);process.exitCode=1;});
