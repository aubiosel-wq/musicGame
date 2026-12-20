import test from 'node:test';
import assert from 'node:assert/strict';
import {SAMPLE_RATE,BLOCK_MS,getStudy,emptyDraft,update,grade,auditionPlan,renderPCM} from '../src/sidechain-ducking-model.js';

const signed={
 guide:{duration:3600,cue:[[620,1020,76],[1760,2140,79]],shift:300,
  protect:[[780,980],[1920,2100]],recover:[[200,500],[1260,1500],[2460,2980]],
  fg:[64,61],alts:[[80,140,9],[120,200,7]]},
 transfer:{duration:4200,cue:[[460,740,73],[1540,1880,81],[2740,3040,77]],shift:260,
  protect:[[600,700],[1660,1840],[2860,3000]],recover:[[160,360],[920,1200],[2080,2400],[3260,3820]],
  fg:[61,66,65],alts:[[80,140,9],[80,200,7]]},
};
const spec={attacks:[40,80,120,220],releases:[80,140,200,280,520],limits:[4,7,9,12]};
const draft=(id,tuple=[80,140,9],source='cue',keyOutput='silent')=>
 Object.entries({source,keyOutput,attackMs:tuple[0],releaseMs:tuple[1],limitDb:tuple[2]})
 .reduce((d,[type,value])=>update(id,d,{type,value}),emptyDraft(id));
const at=(ms)=>Math.round(ms*48);
const close=(x,y,tolerance=1e-9)=>assert.ok(Math.abs(x-y)<=tolerance,`${x} ≠ ${y}`);
const dbAt=(windows,authority,ms,attack,release,limit)=>{
 for(const [a,b] of windows){
  const rise=a+authority,fall=b+authority;
  if(rise<=ms&&ms<fall)return limit*Math.min(1,(ms-rise)/attack);
  if(fall<=ms&&ms<=fall+release){
   const depthAtRelease=limit*Math.min(1,(fall-rise)/attack);
   return Math.max(0,depthAtRelease-limit*(ms-fall)/release);
  }
 }
 return 0;
};
const plateau=([a,b],windows,authority,attack,release,limit)=>{
 const d=ms=>dbAt(windows,authority,ms,attack,release,limit),values=[d(a),d(b)];
 for(let t=a+20;t<b;t+=20)values.push(d(t));
 return [Math.min(...values),Math.max(...values)];
};
const same=(a,b)=>{
 assert.equal(a.length,b.length);
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])assert.equal(a[i],b[i],`sample ${i}`);
};
function toneSample(ms,midi,[a,b],amp,edgeIn,edgeOut){
 const i=at(ms)-at(a),n=at(b)-at(a);
 if(i<0||i>=n)return 0;
 return Math.fround(amp*Math.sin(2*Math.PI*440*2**((midi-69)/12)*i/48000)
  *Math.min(1,i/(48*edgeIn),(n-1-i)/(48*edgeOut)));
}

test('immutable public clock and discrete committed pieces cannot inject routes, malformed settings or copied drafts',()=>{
 const s=getStudy('guide'),d=emptyDraft('guide');
 assert.equal(SAMPLE_RATE,48000);assert.equal(BLOCK_MS,20);
 assert.deepEqual(s.ports.map(p=>p.id),['cue','decoy','program','off']);
 assert.deepEqual(getStudy('transfer').ports.slice(0,2).map(({id,label})=>[id,label]),[['decoy','外部 A'],['cue','外部 B']]);
 for(const p of s.ports)assert.ok(!/错|正确/.test(p.label));
 assert.deepEqual(s.options.attackMs,spec.attacks);
 assert.deepEqual(s.options.releaseMs,spec.releases);
 assert.deepEqual(s.options.limitDb,spec.limits);
 assert.equal(getStudy('__proto__'),null);assert.equal(emptyDraft('invented'),null);
 assert.ok(Object.isFrozen(s.windows.protection[0]));assert.ok(Object.isFrozen(d));
 assert.deepEqual(Object.values(d),['guide',null,null,null,null,null]);
 assert.equal(update('guide',d,{type:'source',value:null}),d);
 for(const action of [
  {type:'source',value:'foreground'},{type:'source',value:'__proto__'},{type:['source'],value:'cue'},
  {type:'keyOutput',value:'aux'},{type:'attackMs',value:80.01},{type:'releaseMs',value:'140'},
  {type:'limitDb',value:Infinity},{type:'source',value:'cue',id:'injected'},{value:'cue'},
  {type:'source',value:'cue',[Symbol('extra')]:false},['source','cue'],null,
 ])assert.equal(update('guide',d,action),null);
 assert.equal(update('guide',{...d},{type:'source',value:'cue'}),null);
 assert.equal(grade('guide',emptyDraft('transfer')),null);
 assert.equal(auditionPlan('guide',emptyDraft('transfer')),null);
 assert.equal(renderPCM('guide',d,'autoplay'),null);
 assert.equal(grade('guide',d).passed,false);
 const p=auditionPlan('guide',d);
 assert.equal(p.foregroundAudible,true);assert.equal(p.programAudible,true);
 assert.equal(p.processed,false);assert.equal(p.audibleKey,null);
 assert.ok(Object.isFrozen(p.reduction[0]));
 assert.ok(p.reduction.every(r=>r.db===0&&r.gain===1));
});

test('literal signal peaks drive exactly the following clock block; matched decoy does not line up',()=>{
 for(const [id,c] of Object.entries(signed)){
  const study=getStudy(id);
  assert.equal(study.durationMs,c.duration);
  assert.deepEqual(study.windows.protection.map(x=>[x.startMs,x.endMs]),c.protect);
  assert.deepEqual(study.windows.recovery.map(x=>[x.startMs,x.endMs]),c.recover);
  for(const [source,shift] of [['cue',0],['decoy',c.shift]]){
   const d=draft(id,c.alts[0],source),p=auditionPlan(id,d),actual=renderPCM(id,null,source);
   assert.equal(actual.length,at(c.duration));assert.equal(p.detector.length,c.duration/20);
   assert.equal(p.detector[0].peak,0);assert.equal(p.detector[0].active,false);
   for(const k of p.detector){
    const i=at(k.atMs);let peak=0;
    for(let j=Math.max(0,i-960);j<i;j++)peak=Math.max(peak,Math.abs(actual[j]));
    assert.equal(k.peak,peak);
    assert.equal(k.active,c.cue.some(([a,b])=>a+shift+20<=k.atMs&&k.atMs<b+shift+20));
   }
   for(const [start,end,pitch] of c.cue){
    const [a,b]=[start+shift,end+shift];
    for(const ms of [a-1,a,a+1,a+61.354,b-17.02,b-1,b]){
     close(actual[at(ms)],toneSample(ms,pitch,[a,b],.12,10,12),2e-7);
    }
   }
   assert.equal(p.reduction[(c.cue[0][0]+shift)/20+1].db,0);
   assert.ok(p.reduction[(c.cue[0][0]+shift)/20+2].db>0);
  }
  const d=renderPCM(id,null,'cue'),e=renderPCM(id,null,'decoy'),shift=at(c.shift);
  for(let i=0;i<e.length;i++)assert.equal(e[i],i>=shift?d[i-shift]:0);
 }
});

test('closed-form causal gain and window grading, including many genuinely distinct solutions',()=>{
 for(const [id,c] of Object.entries(signed)){
  const valids=new Set();
  for(const attack of spec.attacks)for(const release of spec.releases)for(const limit of spec.limits){
   const tuple=[attack,release,limit];
   for(const [source,shift] of [['cue',0],['decoy',c.shift]]){
    const windows=c.cue.map(([a,b])=>[a+shift,b+shift]);
    const d=draft(id,tuple,source),p=auditionPlan(id,d),g=grade(id,d);
    for(const knot of p.reduction){
     const expected=dbAt(windows,20,knot.atMs,attack,release,limit);
     close(knot.db,expected);close(knot.gain,10**(-expected/20));
    }
    const p1=c.protect.map(span=>plateau(span,windows,20,attack,release,limit));
    const p2=c.recover.map(span=>plateau(span,windows,20,attack,release,limit));
    for(let i=0;i<p1.length;i++){
     close(g.metrics.protection[i].minDb,p1[i][0]);close(g.metrics.protection[i].maxDb,p1[i][1]);
    }
    for(let i=0;i<p2.length;i++)close(g.metrics.recovery[i].maxDb,p2[i][1]);
    const protection=p1.every(([min,max])=>min>=6-1e-9&&max<=10+1e-9);
    const recovery=p2.every(([,max])=>max<=1.5+1e-9);
    assert.equal(g.protection,protection);assert.equal(g.recovery,recovery);
    assert.equal(g.passed,source==='cue'&&protection&&recovery);
    if(g.passed)valids.add(tuple.join(','));
   }
  }
  assert.equal(valids.size,id==='guide'?21:12);
  for(const tuple of c.alts)assert.ok(valids.has(tuple.join(',')));
 }
});

test('command route, protection, release and output isolation reject independent physically distinct foils',()=>{
 for(const [id,c] of Object.entries(signed)){
  const check=(tuple,source,out)=>grade(id,draft(id,tuple,source,out));
  const good=check(c.alts[0],'cue','silent');
  assert.ok(good.passed);
  const wrongRoute=check(c.alts[0],'decoy','silent');
  assert.equal(wrongRoute.routing,false);assert.equal(wrongRoute.protection,false);
  close(good.metrics.areaMsDb,wrongRoute.metrics.areaMsDb);
  const self=check(c.alts[0],'program','silent');
  assert.equal(self.routing,false);assert.equal(self.recovery,false);
  const slowAttack=check([220,140,9],'cue','silent');
  assert.deepEqual([slowAttack.routing,slowAttack.protection,slowAttack.recovery],[true,false,true]);
  const longRelease=check([80,520,9],'cue','silent');
  assert.deepEqual([longRelease.routing,longRelease.protection,longRelease.recovery],[true,true,false]);
  const over=check([80,140,12],'cue','silent');
  assert.deepEqual([over.routing,over.protection,over.recovery],[true,false,true]);
  const leaked=check(c.alts[0],'cue','mix');
  assert.deepEqual([leaked.routing,leaked.protection,leaked.recovery,leaked.isolation,leaked.passed],
   [true,true,true,false,false]);
  assert.deepEqual(leaked.metrics,good.metrics);
  const indifferent=check(c.alts[0],'off','mix');
  assert.equal(indifferent.routing,false);assert.equal(indifferent.passed,false);
  assert.equal(auditionPlan(id,draft(id,c.alts[0],'off','mix')).audibleKey,null);
 }
});

test('actual PCM tracks signal path, finite dB slew and exact independent audible foreground',()=>{
 for(const [id,c] of Object.entries(signed)){
  const d=draft(id),leak=draft(id,[80,140,9],'cue','mix'),off=draft(id,[80,140,9],'off','mix');
  const dry=renderPCM(id,d,'dry'),wet=renderPCM(id,d,'wet'),mix=renderPCM(id,d,'mix');
  const leaked=renderPCM(id,leak,'mix'),foreground=renderPCM(id,d,'foreground'),cue=renderPCM(id,d,'cue');
  assert.equal(dry.length,at(c.duration));
  same(wet,renderPCM(id,leak,'wet'));
  same(cue,renderPCM(id,leak,'detector'));
  same(foreground,renderPCM(id,draft(id,[220,520,4],'program','mix'),'foreground'));
  same(dry,renderPCM(id,off,'wet'));
  const offMix=renderPCM(id,off,'mix');
  for(let i=0;i<dry.length;i+=17){
   const ms=i/48,a=dbAt(c.cue,20,ms,80,140,9),exact=dry[i]*10**(-a/20);
   const j=c.protect.findIndex(([start,end])=>start<=ms&&ms<end);
   const fg=j<0?0:toneSample(ms,c.fg[j],c.protect[j],.065,8,20);
   close(foreground[i],fg,2e-7);
   close(wet[i],Math.fround(exact),1e-9);
   close(mix[i],Math.fround(exact+foreground[i]),1e-9);
   close(leaked[i],Math.fround(exact+foreground[i]+.28*cue[i]),1e-9);
   close(offMix[i],Math.fround(dry[i]+foreground[i]),1e-9);
  }
  const start=c.cue[0][0]+20;
  assert.equal(wet[at(start)],dry[at(start)]);
  assert.notEqual(wet[at(start)+1],dry[at(start)+1]);
  const keySilent=auditionPlan(id,d,'mix'),keyOn=auditionPlan(id,leak,'mix');
  assert.equal(keySilent.audibleKey,null);assert.equal(keySilent.keyGain,0);
  assert.equal(keyOn.audibleKey,'cue');assert.equal(keyOn.keyGain,.28);
  dry.fill(42);cue.fill(42);
  assert.notEqual(renderPCM(id,d,'dry')[2048],42);
  assert.notEqual(renderPCM(id,leak,'detector')[2048],42);
 }
});

test('physical output and control graph stay meaningful for incomplete, self and wrong paths',()=>{
 for(const id of Object.keys(signed)){
  const raw=renderPCM(id,null,'dry'),blank=emptyDraft(id);
  const self=draft(id,[80,140,9],'program','mix'),late=draft(id,[80,140,9],'decoy','silent');
  const d=draft(id),p=auditionPlan(id,d),q=auditionPlan(id,late);
  same(raw,renderPCM(id,blank,'wet'));
  same(raw,renderPCM(id,self,'detector'));
  const detector=auditionPlan(id,self);
  assert.ok(detector.detector.filter(d=>d.active).length>3);
  assert.ok(detector.reduction.some(d=>d.db===9));
  assert.deepEqual(auditionPlan(id,blank).audibleKey,null);
  assert.equal(auditionPlan(id,blank).complete,false);
  assert.ok(renderPCM(id,blank,'detector').every(x=>x===0));
  assert.equal(q.reduction[0].db,0);
  const shift=signed[id].shift/20;
  for(let i=0;i<q.reduction.length;i++)
   close(q.reduction[i].db,i>=shift?p.reduction[i-shift].db:0);
 }
});
