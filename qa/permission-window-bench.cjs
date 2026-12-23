'use strict';

// Proof for two fictional work orders in a bundled room, not any authority,
// license determination, upload, or legal advice. All verdict witnesses below
// use locally authored integer slots, not the model's deck or own answers.
const A=require('node:assert/strict'),F=require('node:fs/promises');
const P=require('node:path'),PW=require('playwright');
const {createServer}=require('node:http'),{createHash}=require('node:crypto');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const room='/rights-routing-desk.html',prefix='/src/permission-window-bench';
const assets=[prefix+'-model.js',prefix+'.css',prefix+'.js'].sort();
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg',
 '.webp':'image/webp','.woff2':'font/woff2','.json':'application/json'};
const hash=b=>createHash('sha256').update(b).digest('hex');
const book={
 guide:{work:[2,13],master:[7,17],wide:[1,20],overlap:[7,13],start:7,decision:'book'},
 transfer:{work:[5,14],master:[9,18],wide:[3,22],overlap:[9,14],start:null,decision:'hold'},
};
const filesFrom=xs=>[...new Set(xs.filter(path=>path.startsWith(prefix)))].sort();

async function serve(){
 const root=await F.realpath(process.env.QA_STATIC_DIR||process.env.QA_APP_ROOT||P.resolve(__dirname,'..'));
 const bytes=await F.readFile(P.join(root,room));
 const raw=process.env.QA_PORT||'0';A.match(raw,/^\d{1,5}$/);
 const port=Number(raw);A.ok(port<=65535);
 const server=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(path==='/favicon.ico')return res.writeHead(204).end();
   if(path!==room&&path!=='/styles.css'&&!/^\/(?:src|assets)\//.test(path))return res.writeHead(404).end();
   const file=await F.realpath(P.resolve(root,'.'+path)),type=mime[P.extname(file)];
   if(!file.startsWith(root+P.sep)||!type)return res.writeHead(404).end();
   const content=await F.readFile(file);
   return res.writeHead(200,{'Content-Type':type,'Content-Length':content.length,'Cache-Control':'no-store'})
    .end(req.method==='HEAD'?undefined:content);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((ok,no)=>server.once('error',no).listen(port,'127.0.0.1',ok));
 return {server,origin:'http://127.0.0.1:'+server.address().port,roomSha256:hash(bytes)};
}

function instrument({noCanvas}) {
 const q=window.__pwbProbe={inputs:[],effects:[],contexts:0};
 if(noCanvas){
  const native=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args){
   return this.id==='pwb-canvas'?null:native.apply(this,args);
  };
 }
 for(const type of ['click','keydown','touchstart'])document.addEventListener(type,e=>{
  const el=e.target?.closest?.('button,summary,a,canvas,select');
  const id=el?.id||el?.dataset?.pwbCard||el?.dataset?.pwbSlot;
  if(el?.closest?.('#pwb-door')||id==='pwb-jump')q.inputs.push([type,id,e.isTrusted,e.key||'']);
 },{passive:true,capture:true});
 for(const key of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext','Audio']){
  const Original=window[key];
  if(typeof Original==='function')window[key]=new Proxy(Original,{
   construct(target,args,newTarget){q.contexts++;return Reflect.construct(target,args,newTarget);}
  });
 }
 const watch=(proto,names)=>{for(const name of names){
  const native=proto?.[name];if(typeof native==='function')proto[name]=function(...args){
   q.effects.push(name);return native.apply(this,args);
  };
 }};
 watch(Storage.prototype,['setItem','removeItem','clear']);
 watch(History.prototype,['pushState','replaceState']);
 watch(window.IDBFactory?.prototype,['open','deleteDatabase']);
 watch(HTMLMediaElement.prototype,['play']);
 watch(window.Navigator?.prototype,['sendBeacon']);
 watch(window.ServiceWorkerContainer?.prototype,['register']);
 watch(window.CacheStorage?.prototype,['open','delete']);
 watch(window.URL,['createObjectURL']);
}

const at=(p,k)=>p.locator('#pwb-'+k);
const click=(l,touch=false)=>touch?l.tap():l.press('Enter');
const wait=(p,f,a)=>p.waitForFunction(f,a,{timeout:9000});
const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const rawDraft=p=>at(p,'draft').evaluate(e=>{
 const {work,master,intersectionStart,intersectionEnd,decision,start}=e.dataset;
 return {work,master,intersectionStart,intersectionEnd,decision,start};
});
const grade=p=>at(p,'result').getAttribute('data-passed');
const absent=v=>v!=='true'&&v!=='false';
const card=(which,layer,foil=false)=>which[0]+'-'+layer+(foil?'-foil':'');
const legacy=p=>p.evaluate(()=>['rr-guide','rr-transfer','rr-next','rr-title','rr-request-data','rr-drawers',
 'rr-work-doc','rr-master-doc','rr-route','rr-proof','rr-audio','rr-stop'].map(id=>{
 const e=document.getElementById(id);
 return [id,e?.getAttribute('aria-pressed'),e?.disabled??null,e?.hidden??null,e?.value??null,
  e?.textContent??null,id==='rr-route'?[...e.querySelectorAll('input')].map(n=>n.checked):null];
}));

async function open(p,touch){
 await click(at(p,'open'),touch);
 await at(p,'case-guide').waitFor({state:'visible'});
}
async function projected(p,match){
 const canvas=at(p,'canvas');
 await canvas.scrollIntoViewIfNeeded();
 await settle(p);
 const zones=await canvas.evaluate(c=>JSON.parse(c.dataset.hitZones));
 const hit=zones.find(match);
 A.ok(hit&&hit.w>=43.99&&hit.h>=43.99,'Missing compliant projected target '+JSON.stringify({hit,zones}));
 await canvas.tap({position:{x:hit.x+hit.w/2,y:hit.y+hit.h/2}});
}
async function adopt(p,which,layer,foil,touch){
 const id=card(which,layer,foil);
 if(touch)await projected(p,z=>z.kind==='card'&&z.id===id&&z.layer===layer);
 else await click(p.locator('button[data-pwb-card="'+id+'"]'));
 A.equal((await rawDraft(p))[layer],id,'Card selection failed for '+id);
 A.equal(await p.locator('button[data-pwb-card="'+id+'"]').getAttribute('aria-pressed'),'true');
}
async function stageSlot(p,n,touch){
 const idx=Math.floor(n/4);
 let page=Number(await at(p,'slots').getAttribute('data-page'));
 for(let i=0;page!==idx&&i<7;i++){
  await click(at(p,page<idx?'slot-next':'slot-prev'),touch);
  const next=Number(await at(p,'slots').getAttribute('data-page'));
  A.equal(next,page+(page<idx?1:-1),'Slot pagination missed adjacent page');
  page=next;
 }
 A.equal(page,idx);
 if(touch)await projected(p,z=>z.kind==='slot'&&Number(z.value)===n);
 else await click(p.locator('button[data-pwb-slot="'+n+'"]'));
}
async function writeField(p,field,n,touch,forge=false){
 await click(at(p,'field-'+field),touch);
 const old=await rawDraft(p);
 await stageSlot(p,n,touch);
 A.equal(await at(p,'selection').getAttribute('data-field'),field);
 A.equal(await at(p,'selection').getAttribute('data-value'),String(n));
 A.deepEqual(await rawDraft(p),old,'Stage alone changed written receipt for '+field);
 if(forge){
  await at(p,'write').evaluate(el=>el.click());
  A.deepEqual(await rawDraft(p),old,'Synthetic write altered the draft');
 }
 await click(at(p,'write'),touch);
 const final=await rawDraft(p),key={start:'intersectionStart',end:'intersectionEnd',proposal:'start'}[field];
 A.equal(final[key],String(n),'Written slot differs from selected slot');
 if(field==='proposal')A.equal(final.decision,'book');
}
async function assess(p,touch,expected,forge=false){
 if(forge){
  A.ok(absent(await grade(p)));
  await at(p,'check').evaluate(el=>el.click());
  A.ok(absent(await grade(p)),'Synthetic check created result receipt');
 }
 await click(at(p,'check'),touch);
 const r=at(p,'result');
 A.equal(await r.isVisible(),true);
 A.equal(await r.getAttribute('data-modality'),'simulation');
 A.equal(await grade(p),String(expected.passed));
 for(const key of ['work','master','intersection','decision'])
  A.equal(await r.locator('[data-pwb-criterion="'+key+'"]').getAttribute('data-pass'),String(expected[key]),key+' not independently evaluated');
}
async function testLayout(p,o){
 await settle(p);
 const state=await p.evaluate(()=>{
  const box=n=>{const r=n.getBoundingClientRect();return [r.x,r.width,r.height];};
  const c=document.querySelector('#pwb-canvas'),f=document.querySelector('#pwb-fallback');
  const visible=n=>!!n.getClientRects().length;
  return {viewport:innerWidth,page:document.documentElement.scrollWidth,
   canvas:visible(c),fallback:visible(f),scene:box(c),
   zones:c.dataset.hitZones?JSON.parse(c.dataset.hitZones):[],
   controls:[...document.querySelectorAll('#pwb-door :is(button,summary,select,a[href])')]
    .filter(visible).map(n=>[n.id||n.dataset.pwbCard||n.dataset.pwbSlot,...box(n)])};
 });
 A.equal(state.viewport,o.width);A.equal(state.page,o.width,'Horizontal overflow '+JSON.stringify(state));
 A.equal(state.canvas,!(o.noCanvas||o.forced));A.equal(state.fallback,!!(o.noCanvas||o.forced));
 A.ok(state.controls.length>=12);
 for(const [id,x,w,h] of state.controls)
  A.ok(x>=-.1&&x+w<=o.width+.25&&w>=43.99&&h>=43.99,id+' misses visible 44px bound: '+[x,w,h]);
 if(state.canvas){
  A.deepEqual(state.zones.filter(z=>z.kind==='card').map(z=>z.id).sort(),['g-master','g-master-foil','g-work','g-work-foil']);
  A.deepEqual(state.zones.filter(z=>z.kind==='slot').map(z=>z.value).sort((a,b)=>a-b),[4,5,6,7]);
  for(const z of state.zones){
   A.ok(z.w>=43.99&&z.h>=43.99&&z.x>=-.1&&z.x+z.w<=state.scene[1]+.3&&z.y>=-.1&&z.y+z.h<=state.scene[2]+.3,
    'Projected target out of geometry '+JSON.stringify(z));
   for(const other of state.zones)if(other!==z)
    A.ok(Math.min(other.x+other.w,z.x+z.w)-Math.max(other.x,z.x)<=.11||
     Math.min(other.y+other.h,z.y+z.h)-Math.max(other.y,z.y)<=.11,
     'Projected hit zones overlap '+JSON.stringify([z,other]));
  }
 }
 return {min:Math.min(...state.controls.flatMap(([,x,w,h])=>[w,h])),
  minZone:state.canvas?Math.min(...state.zones.flatMap(z=>[z.w,z.h])):null};
}
async function exhaustive(p){
 const counts=await p.evaluate(async()=>{
  const M=await import('/src/permission-window-bench-model.js');
  let drafts=0,passes=0;const perCase={};
  for(const [which,left,right,decision,expected] of [['guide',7,13,'book',7],['transfer',9,14,'hold',null]]){
   const choose=which[0];
   let hits=0;
   for(const work of [choose+'-work',choose+'-work-foil'])for(const master of [choose+'-master',choose+'-master-foil'])
    for(let intersectionStart=0;intersectionStart<=24;intersectionStart++)for(let intersectionEnd=0;intersectionEnd<=24;intersectionEnd++)
     for(const start of [null,...Array.from({length:19},(_,i)=>i)]){
      const mode=start===null?'hold':'book';
      const d={work,master,intersectionStart,intersectionEnd,decision:mode,start};
      const isExpected=work===choose+'-work'&&master===choose+'-master'&&intersectionStart===left&&intersectionEnd===right&&
       mode===decision&&start===expected;
      const verdict=M.evaluateDraft(which,d);
      if(verdict.passed!==isExpected)throw Error('wrong exhaustive verdict '+JSON.stringify({which,d,verdict,isExpected}));
      if(verdict.passed)hits++;
      drafts++;
     }
   perCase[which]=hits;passes+=hits;
  }
  return {drafts,passes,perCase};
 });
 A.deepEqual(counts,{drafts:100000,passes:2,perCase:{guide:1,transfer:1}});
 return counts;
}

async function exercise(browser,origin,roomSha256,o){
 const p=await browser.newPage({viewport:{width:o.width,height:720},hasTouch:!!o.touch,
  forcedColors:o.forced?'active':'none',reducedMotion:o.touch?'no-preference':'reduce'});
 const requests=[],errors=[],external=[],unexpectedMethods=[],downloads=[];
 p.setDefaultTimeout(9000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname);});
 p.on('request',r=>{requests.push(new URL(r.url()).pathname);if(!['GET','HEAD'].includes(r.method()))unexpectedMethods.push(r.method());});
 p.on('download',d=>downloads.push(d.suggestedFilename()));
 try{
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();external.push(u.href);return r.abort();});
  await p.addInitScript(instrument,{noCanvas:!!o.noCanvas});
  const nav=await p.goto(origin+room);
  A.equal(nav?.status(),200);A.equal(hash(await nav.body()),roomSha256);
  const ua=await p.evaluate(()=>navigator.userAgent);
  A.ok(engine==='chromium'?/\b(?:Headless)?Chrome\//.test(ua):/\bVersion\/[\d.]+.*\bSafari\//.test(ua)&&!/\b(?:Headless)?Chrome\//.test(ua));
  if(o.forced)A.equal(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches),true);
  await wait(p,()=>document.querySelector('#rr-drawers button'));
  const before=await legacy(p);
  const sideBefore=await p.evaluate(()=>({effects:window.__pwbProbe.effects.length,contexts:window.__pwbProbe.contexts}));
  A.equal(sideBefore.contexts,0,'Legacy page made audio before any action');
  A.equal(await at(p,'door').getAttribute('open'),null);A.deepEqual(filesFrom(requests),[]);
  await p.evaluate(()=>{document.querySelector('#pwb-open').click();document.querySelector('#pwb-door').open=true;});
  await settle(p);A.deepEqual(filesFrom(requests),[],'Synthetic action loaded optional room');
  A.equal(await at(p,'canvas').count(),0);
  await p.evaluate(()=>{document.querySelector('#pwb-door').open=false;});
  await click(at(p,'jump'),o.touch);
  A.equal(await at(p,'door').getAttribute('open'),null);A.deepEqual(filesFrom(requests),[]);
  await open(p,o.touch);A.deepEqual(filesFrom(requests),assets);
  A.equal(await at(p,'case-guide').getAttribute('aria-pressed'),'true');
  const blank={work:'',master:'',intersectionStart:'',intersectionEnd:'',decision:'',start:''};
  A.deepEqual(await rawDraft(p),blank);
  A.equal(await at(p,'check').isDisabled(),true);A.ok(absent(await grade(p)));
  const metrics=await testLayout(p,o);
  const direct=worked=>({passed:worked,work:true,master:true,intersection:true,decision:worked});
  const pickBoth=async(which,fw=false,fm=false)=>{
   await adopt(p,which,'work',fw,o.touch);await adopt(p,which,'master',fm,o.touch);
  };
  await p.locator('button[data-pwb-card="g-work"]').evaluate(n=>n.click());
  A.deepEqual(await rawDraft(p),blank,'Synthetic card adopted evidence');
  await pickBoth('guide');
  await assertVisibleBands(p,book.guide.work,book.guide.master,'g-work','g-master');
  A.equal(await at(p,'check').isDisabled(),true);
  await writeField(p,'start',7,o.touch,true);
  await writeField(p,'end',13,o.touch);
  // Right endpoint is excluded; the proposed start must leave all six slots.
  await writeField(p,'proposal',6,o.touch);
  await assess(p,o.touch,direct(false),true);
  A.match(await at(p,'result').innerText(),/\[6[，,]12\).*作品层覆盖全窗.*录音层未覆盖全窗/);
  await writeField(p,'proposal',8,o.touch);A.ok(absent(await grade(p)),'New proposal kept old verdict');
  await assess(p,o.touch,direct(false));
  A.match(await at(p,'result').innerText(),/\[8[，,]14\).*作品层未覆盖全窗.*录音层覆盖全窗/);
  await writeField(p,'proposal',7,o.touch);A.ok(absent(await grade(p)));
  await assess(p,o.touch,direct(true));
  A.match(await at(p,'result').innerText(),/\[7[，,]13\).*作品层覆盖全窗.*录音层覆盖全窗/);
  await writeField(p,'end',14,o.touch);
  await assess(p,o.touch,{passed:false,work:true,master:true,intersection:false,decision:true});

  await click(at(p,'case-transfer'),o.touch);
  A.deepEqual(await rawDraft(p),blank,'Other case inherited partial rights or receipt');
  A.ok(absent(await grade(p)));
  await pickBoth('transfer');
  await assertVisibleBands(p,book.transfer.work,book.transfer.master,'t-work','t-master');
  await writeField(p,'start',9,o.touch);
  await writeField(p,'end',14,o.touch);
  for(const candidate of o.touch?[8,9,10]:[9]){
   await writeField(p,'proposal',candidate,o.touch);
   await assess(p,o.touch,direct(false));
  }
  await click(at(p,'decision-hold'),o.touch);
  A.equal((await rawDraft(p)).start,'','Holding kept an active scheduled start');
  A.equal((await rawDraft(p)).decision,'hold');
  A.ok(absent(await grade(p)),'Hold kept prior rejected proposal receipt');
  await assess(p,o.touch,direct(true));

  // Both foils are explicitly wider. Do not let scope be inferred from dates.
  await adopt(p,'transfer','work',true,o.touch);
  A.ok(absent(await grade(p)),'Changing the work evidence preserved a stale pass');
  await assertVisibleBands(p,book.transfer.wide,book.transfer.master,'t-work-foil','t-master');
  await assess(p,o.touch,{passed:false,work:false,master:true,intersection:true,decision:true});
  await adopt(p,'transfer','work',false,o.touch);
  await adopt(p,'transfer','master',true,o.touch);
  A.ok(absent(await grade(p)),'Changing the recording evidence preserved a stale receipt');
  await assertVisibleBands(p,book.transfer.work,book.transfer.wide,'t-work','t-master-foil');
  await assess(p,o.touch,{passed:false,work:true,master:false,intersection:true,decision:true});
  await adopt(p,'transfer','work',true,o.touch);
  await writeField(p,'start',3,o.touch);
  await writeField(p,'end',22,o.touch);
  await writeField(p,'proposal',9,o.touch);
  await assess(p,o.touch,{passed:false,work:false,master:false,intersection:false,decision:false});
  await pickBoth('transfer');
  await writeField(p,'start',9,o.touch);
  await writeField(p,'end',14,o.touch);
  await click(at(p,'decision-hold'),o.touch);
  await assess(p,o.touch,direct(true));
  const coverage=o.touch?await exhaustive(p):null;

  if(o.touch)await click(at(p,'close'),true);else await click(at(p,'open'));
  await wait(p,()=>document.activeElement?.id==='pwb-open');
  A.equal(await at(p,'door').getAttribute('open'),null);
  await open(p,o.touch);
  A.deepEqual(await rawDraft(p),blank);
  A.ok(absent(await grade(p)));A.equal(await at(p,'case-guide').getAttribute('aria-pressed'),'true');
  const evidence=await p.evaluate(()=>window.__pwbProbe);
  if(o.touch)A.ok(evidence.inputs.filter(r=>r[0]==='touchstart'&&r[1]==='pwb-canvas'&&r[2]).length>=20,
   'Expected genuine touch hits on the projected canvas');
  else A.ok(evidence.inputs.some(r=>r[0]==='keydown'&&r[1]==='pwb-check'&&r[2]&&r[3]==='Enter'),
   'No genuine native keyboard grade');
  A.deepEqual(await legacy(p),before,'Annex mutated legacy rights desk');
  A.equal(evidence.contexts,0,'Silent exercise initialized media or audio');
  A.equal(evidence.effects.length,sideBefore.effects,'Unexpected write or external side effect');
  A.deepEqual(errors,[]);A.deepEqual(external,[]);A.deepEqual(unexpectedMethods,[]);A.deepEqual(downloads,[]);
  return {engine,version:browser.version(),package:process.env.QA_STATIC_DIR?'static':'source',roomSha256,width:o.width,
   touch:!!o.touch,noCanvas:!!o.noCanvas,forced:!!o.forced,...metrics,privateColdOpen:true,
   legacyUnchanged:true,zeroSideEffects:true,boundaryVectors:3,heldAfterWrongStarts:true,evidenceScopeFoils:3,forgedIgnored:true,
   drafts:coverage?.drafts??0,passes:coverage?.passes??0};
 }finally{await p.close();}
}

async function assertVisibleBands(p,w,m,work,master){
 for(const [id,range,identity] of [['work',w,work],['master',m,master]]){
  const e=at(p,'rails').locator('[data-pwb-rail="'+id+'"]');
  A.ok(await e.isVisible(),'Selected evidence not displayed');
  A.deepEqual(await e.evaluate(n=>[n.dataset.card,Number(n.dataset.start),Number(n.dataset.end)]),[identity,...range]);
  A.equal((await rawDraft(p))[id],identity);
  const text=await e.innerText();
  A.match(text,new RegExp('\\[\\s*'+range[0]+'\\s*[,，]\\s*'+range[1]+'\\s*\\)'),'Visible individual evidence interval differs');
 }
}

(async()=>{
 A.ok(['chromium','webkit'].includes(engine));
 const {server,origin,roomSha256}=await serve();let browser;
 try{
  browser=await PW[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   ...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
  A.equal(browser.browserType().name(),engine);
  for(const o of [{width:320,touch:true},{width:264,noCanvas:true},{width:264,forced:true}]){
   const row=await exercise(browser,origin,roomSha256,o);
   console.log(JSON.stringify({suite:'M450 permission window bench',...row}));
  }
 }finally{try{await browser?.close();}finally{await new Promise((ok,no)=>server.close(e=>e?no(e):ok()));}}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
