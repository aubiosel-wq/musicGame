// Chromium verification. QA_STATIC=1 before registry registration.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{spawn,spawnSync}=require('node:child_process'),{resolve}=require('node:path');
(async()=>{
 const root=resolve(__dirname,'..'),M=await import(root+'/src/quartet-expression-room-model.js'),R=await import(root+'/src/quartet-expression-room-scene.js');
 const port=Number(process.env.QA_PORT||4383),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
 const host=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let browser;
 try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert.ok(ready);
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:390,height:940},hasTouch:true,reducedMotion:'reduce',acceptDownloads:true}),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(()=>{
   const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
   OscillatorNode.prototype.start=function(t=0){const e={t,f:this.frequency.value,type:this.type};this.qe=e;(window.qeAudio||=[]).push(e);return start.call(this,t);};
   OscillatorNode.prototype.stop=function(t=0){if(this.qe&&this.qe.end==null)this.qe.end=t;return stop.call(this,t);};
  });
  await p.goto(origin+'/');
  if(direct)await p.goto(origin+'/quartet-expression-room.html');
  else{await p.getByRole('button',{name:'Open navigation'}).tap();await p.locator('a[href="./quartet-expression-room.html"]').click();await p.waitForURL('**/quartet-expression-room.html');}
  const q=id=>p.locator('#qe-'+id),select=(a,b)=>p.locator('[data-part="'+a+'"][data-phrase="'+b+'"]'),d=M.blank();
  const hit=async point=>{
   const canvas=q('canvas');await canvas.scrollIntoViewIfNeeded();const b=await canvas.boundingBox(),[x,y]=R.project(b.width,b.height,point);
   await p.touchscreen.tap(b.x+x,b.y+y);
  };
  async function tune(a,b,art,scene=false){
   if(scene){
    await hit(R.deskPoint(a,b));assert.equal(await select(a,b).getAttribute('aria-pressed'),'true');
    await hit(R.leverPoint(art));assert.equal(await q('art').inputValue(),art);
   }else{
    await select(a,b).tap();await q('art').selectOption(art);
   }
   d[a][b].art=art;
  }
  async function aud(btn,i,only=null){
   const take=M.renderAudio(M.PIECES[i],d,btn==='neutral'?'neutral':'arranged',only);
   await p.evaluate(()=>window.qeAudio=[]);await q(btn).tap();
   await p.waitForFunction(n=>window.qeAudio.length===n&&window.qeAudio.every(x=>x.end>0),take.events.length*2);
   const a=await p.evaluate(()=>window.qeAudio),t=a[0].t-take.events[0].when;
   for(const [i,n] of take.events.entries())for(const k of [0,1]){
    const e=a[i*2+k];
    assert.ok(Math.abs(e.f-(k+1)*n.hz)<.003);
    assert.ok(Math.abs(e.t-t-n.when)<1e-6);
    assert.ok(Math.abs(e.end-t-n.when-n.duration)<1e-6);
   }
   await q('stop').tap();return a;
  }
  await q('brief').selectOption('airy');
  const neutral=await aud('neutral',0);
  await tune(0,0,'short',true);await tune(1,0,'slur',true);
  await q('shape').selectOption('arch');d[1][0].shape='arch';
  await tune(2,1,'short',true);
  await q('check').tap();assert.match(await q('result').textContent(),/继续核对/);assert.ok(await q('transfer').isDisabled());
  await tune(3,1,'full',true);
  await q('check').tap();assert.match(await q('result').textContent(),/两句都满足/);
  const active=await aud('arranged',0);
  assert.equal(neutral.length,active.length);
  assert.ok(active.some((e,i)=>Math.abs((e.end-e.t)-(neutral[i].end-neutral[i].t))>.12));
  assert.ok(active.every((e,i)=>e.f===neutral[i].f&&Math.abs(e.t-active[0].t-(neutral[i].t-neutral[0].t))<1e-6));
  await aud('solo',0,3);
  await q('score').locator('summary').tap();assert.ok(await q('staff').locator('svg').isVisible());
  assert.match(await q('score-text').textContent(),/小节 4/);
  async function exportScore(i,draft,meter,key){
   const dlFuture=p.waitForEvent('download');await q('export').tap();const dl=await dlFuture;
   assert.equal(dl.suggestedFilename(),'overtone-'+M.PIECES[i].id+'-quartet.musicxml');
   assert.match(await q('audio').textContent(),/一个 MusicXML 总谱，内含四个声部/);
   const stream=await dl.createReadStream(),chunks=[];for await(const v of stream)chunks.push(v);
   const bytes=Buffer.concat(chunks),xml=bytes.toString();
   assert.equal(xml,M.musicXML(M.PIECES[i],draft));
   const proof=await p.evaluate(txt=>{
    const doc=new DOMParser().parseFromString(txt,'application/xml');
    return {error:!!doc.querySelector('parsererror'),root:doc.documentElement.localName,names:[...doc.querySelectorAll('part-name')].map(n=>n.textContent),
     clefs:[...doc.querySelectorAll('clef sign')].map(n=>n.textContent),keys:[...doc.querySelectorAll('fifths')].map(n=>Number(n.textContent)),
     meters:[...doc.querySelectorAll('time > beats')].map(n=>Number(n.textContent)),
     budgets:[...doc.querySelectorAll('measure')].map(m=>[...m.querySelectorAll('note > duration')].reduce((a,b)=>a+Number(b.textContent),0)),
     marks:[...doc.querySelectorAll('staccato,tenuto,slur')].length,rests:doc.querySelectorAll('rest').length,dynamics:doc.querySelectorAll('dynamics,wedge').length};
   },xml);
   assert.equal(proof.error,false);assert.equal(proof.root,'score-partwise');
   assert.deepEqual(proof.names,['Violin I','Violin II','Viola','Cello']);
   assert.deepEqual(proof.clefs,['G','G','C','F']);
   assert.deepEqual(proof.keys,Array(4).fill(key));assert.deepEqual(proof.meters,Array(4).fill(meter));
   assert.deepEqual(proof.budgets,Array(16).fill(meter*2));
   assert.ok(proof.marks>4);assert.ok(proof.rests>0);assert.equal(proof.dynamics,0);
   if(process.env.QA_MUSICXML_XSD){
    const check=spawnSync('python3',['-c',`
import sys
from pathlib import Path
from lxml import etree
source=Path(sys.argv[1]).resolve()
assert source.name=='musicxml.xsd'
class LocalImports(etree.Resolver):
    def resolve(self,url,public_id,context):
        name=url.rsplit('/',1)[-1]
        if name in {'xlink.xsd','xml.xsd'}:
            return self.resolve_filename(str(source.with_name(name)),context)
        return None
parser=etree.XMLParser(resolve_entities=False,no_network=True)
parser.resolvers.add(LocalImports())
validator=etree.XMLSchema(etree.parse(str(source),parser))
doc=etree.fromstring(sys.stdin.buffer.read(),parser)
validator.assertValid(doc)
print('official MusicXML 4.0 XSD: valid')
`,process.env.QA_MUSICXML_XSD],{input:bytes,encoding:'utf8'});
    assert.equal(check.status,0,check.stderr||check.error?.message);assert.match(check.stdout,/XSD: valid/);
   }
   return {meter,key,marks:proof.marks,rests:proof.rests,validatedWithXSD:Boolean(process.env.QA_MUSICXML_XSD)};
  }
  const deposits=[await exportScore(0,d,4,2)];
  await q('transfer').tap();assert.match(await q('title').textContent(),/G 大调 3\/4/);assert.match(await q('theme').textContent(),/A 句 大提琴；B 句 第二小提琴/);assert.equal(await q('brief').inputValue(),'');
  await q('brief').selectOption('singing');
  await select(3,0).focus();await p.keyboard.press('Enter');
  assert.equal(await select(3,0).getAttribute('aria-pressed'),'true');await q('art').selectOption('slur');await select(0,0).tap();await q('art').selectOption('short');
  await select(1,1).tap();await q('art').selectOption('full');await select(2,1).tap();await q('art').selectOption('short');
  await q('check').tap();assert.match(await q('result').textContent(),/两句都满足/);assert.deepEqual(errors,[]);
  const transfer=M.blank();
  for(const [a,b,art] of [[3,0,'slur'],[0,0,'short'],[1,1,'full'],[2,1,'short']])transfer[a][b].art=art;
  deposits.push(await exportScore(1,transfer,3,1));console.log(JSON.stringify({quartetDownloads:deposits}));
  const fb=await browser.newPage({viewport:{width:320,height:820},hasTouch:true,reducedMotion:'reduce'});
  await fb.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;localStorage.setItem('overtone-academy-v1','{"muted":true}');});
  await fb.goto(origin+'/quartet-expression-room.html');assert.ok(await fb.locator('#qe-fallback').isVisible());
  assert.equal(await fb.evaluate(()=>document.documentElement.scrollWidth),320);
  await fb.locator('#qe-art').selectOption('slur');assert.match(await fb.locator('#qe-edit').textContent(),/乐句连线/);
  await fb.locator('#qe-arranged').tap();assert.match(await fb.locator('#qe-audio').textContent(),/已静音/);
  console.log('M83 QA passed: actual projected chair and lever, two audio mixes with identical pitches/onsets and different gates, solo, playable local MusicXML octaves/clefs/bar counts, new handoff and brief, keyboard and 320px no Canvas.');
 }finally{await browser?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
