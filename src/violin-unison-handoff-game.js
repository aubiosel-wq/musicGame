import {getStudy,emptyDraft,update,grade,auditionPlan,cuePlan} from './violin-unison-handoff-model.js';
import {CHAIR_HANDOFF_KEY,parseHandoffToken,readHandoffTicket,canApplyHandoffRoles,applyHandoffRoles} from './violin-chair-handoff-model.js';
import {createViolinUnisonHandoffAudio} from './violin-unison-handoff-audio.js';
import {drawViolinUnisonHandoff,hitViolinUnisonHandoff} from './violin-unison-handoff-scene.js';
import {createViolinDivisiStageDepth} from './violin-divisi-stage-depth.js';
import {deriveViolinUnisonStageEvidence} from './violin-unison-stage-evidence.js';
import {makeViolinUnisonReplay} from './violin-unison-replay-model.js';

const $=id=>document.getElementById('vuh-'+id),canvas=$('canvas'),audio=createViolinUnisonHandoffAudio();
const forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const takeName={a:'A · 自选对照',b:'B · 核对草稿',fixed:'固定总谱'};
const blank=()=>({a:emptyDraft('guide'),b:emptyDraft('guide'),revisionB:0,heardB:null});
const cases={guide:blank(),transfer:{a:emptyDraft('transfer'),b:emptyDraft('transfer'),revisionB:0,heardB:null}};
let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{}
let id='guide',study=getStudy(id),take='b',player='p1',rail='entry',pending={},queuedCue=null,unlocked=false;
let fit=null,playback=null,version=0,frame=0,pointer=null,proof=null,visual=null;
let rows={};
let depth=null,depthSnapshot=null,depthKey='',depthIssue='',depthEpoch=0,simpleStage=false,stageInPage=true;
const state=()=>cases[id],draft=()=>state()[take];
const person=()=>study.players.find(p=>p.id===player);
const data=(n,k,v)=>{const s=String(v??'');if(n.dataset[k]!==s)n.dataset[k]=s;};
const text=(n,v)=>{if(n.textContent!==v)n.textContent=v;};
const time=t=>'t'+t+' · '+t*study.tickMs+' ms';
const label=(list,k)=>list.find(a=>a.id===k)?.label??'未写';
const chair=(d,p)=>({split:d.split[p.index],mode:d.entries[p.index].mode,tick:d.entries[p.index].tick});
const cueDescription=t=>t===null?'未写准备提示':time(t)+' 准备（不发声）';
const bHeard=()=>state().heardB===state().revisionB;
let handoff=null,handoffState='',handoffTimer=0,handoffMessage='';
const handoffTip='上一站的高／低声部分工只可带入尚未写入的导练 A。不会移动音符、写入 B 或代替核对。';
function closeHandoff(state='',message=''){
 if(handoffTimer)clearTimeout(handoffTimer);
 handoffTimer=0;handoff=null;handoffState=state;handoffMessage=message;
 $('handoff-roles').replaceChildren();
}
function pendingInGuideA(){
 if(id!=='guide'||take!=='a')return false;
 const a=cases.guide.a;
 return queuedCue!==a.cueTick||JSON.stringify(pending)!==JSON.stringify(chair(a,person()));
}
function renderHandoff(){
 const box=$('handoff'),status=$('handoff-status'),guideA=cases.guide.a;
 if(handoff&&!readHandoffTicket(handoff.raw,handoff.token,Date.now()))
  closeHandoff('unavailable','准备单已过期，没有写入。仍可直接练习。');
 if(handoff&&!canApplyHandoffRoles('guide','a',guideA))
  closeHandoff('blocked','导练 A 已有写入内容，没有带入，也不会覆盖原草稿。');
 const offered=!!handoff&&id==='guide'&&!pendingInGuideA();
 box.hidden=!handoffState||id!=='guide';
 data(box,'state',handoff&&!offered?'blocked':handoffState);
 $('handoff-roles').hidden=!offered;
 $('handoff-conflict').hidden=!offered||!handoff?.conflict;
 $('handoff-apply').hidden=!offered;$('handoff-apply').disabled=!offered;
 $('handoff-dismiss').hidden=!handoff;
 text(status,offered?handoffTip:handoff?'先处理导练 A 未写入的预选；不会替换你正在编辑的内容。':handoffMessage);
}
function receiveHandoff(){
 const hash=location.hash;
 if(!/^#chair-handoff(?:=|$)/.test(hash))return;
 const onFailure='没有可带入的分工。这份准备单可能已失效或无法读取，仍可直接练习。';
 const token=parseHandoffToken(hash);
 let raw=null,record=null,roles=null,consumed=false;
 if(token)try{
  const store=sessionStorage;
  raw=store.getItem(CHAIR_HANDOFF_KEY);
  try{if(typeof raw==='string'&&raw.length<=2048)record=JSON.parse(raw);}catch{}
  if(record?.token===token){
   roles=readHandoffTicket(raw,token,Date.now());
   store.removeItem(CHAIR_HANDOFF_KEY);
   consumed=store.getItem(CHAIR_HANDOFF_KEY)===null;
  }
 }catch{}
 try{history.replaceState(history.state,'',location.pathname+location.search);}
 catch{closeHandoff('unavailable',onFailure);return;}
 if(!consumed||!roles){closeHandoff('unavailable',onFailure);return;}
 if(!canApplyHandoffRoles('guide','a',cases.guide.a)){
  closeHandoff('blocked','导练 A 已有写入内容，没有带入，也不会覆盖原草稿。');return;
 }
 const g=getStudy('guide'),carrier=g.players.find(p=>p.id===g.carryPlayer);
 handoff={raw,token,conflict:roles[carrier.index]!==g.carryRole};handoffState='ready';
 $('handoff-roles').replaceChildren(...g.players.map((p,i)=>{
  const li=document.createElement('li');
  data(li,'player',p.id);data(li,'split',roles[i]);
  text(li,p.label+' · '+(roles[i]==='low'?'低声部':'高声部'));return li;
 }));
 handoffTimer=setTimeout(()=>{
  if(!handoff)return;
  closeHandoff('unavailable','准备单已过期，没有写入。仍可直接练习。');renderHandoff();
 },Math.max(0,record.expiresAt-Date.now()+1));
}
function writeHandoff(e){
 if(!e.isTrusted||!handoff||id!=='guide'||pendingInGuideA())return;
 const roles=readHandoffTicket(handoff.raw,handoff.token,Date.now());
 if(!roles){closeHandoff('unavailable','准备单已过期，没有写入。仍可直接练习。');renderHandoff();return;}
 const next=applyHandoffRoles('guide','a',cases.guide.a,roles);
 if(!next){closeHandoff('blocked','导练 A 已有写入内容，没有带入，也不会覆盖原草稿。');renderHandoff();return;}
 cases.guide.a=next;clearReplay();
 if(take==='a')pending={...pending,split:chair(next,person()).split};
 closeHandoff('applied','已将四个座位的高／低声部分工写入导练 A；固定总谱、起音、准备提示、B 和已有核对均不变。');
 reflect();$('handoff-status').focus({preventScroll:true});
}

const replayColors={p1:'#9bd5e1',p2:'#77b7d2',p3:'#ecc188',p4:'#d99a78'};
const replayKeys=['mode','scope','study','player','desk','seamMs','eventCount'];
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitchLabel=m=>names[m%12]+(Math.floor(m/12)-1);
const signedMs=n=>(n>0?'+':n<0?'−':'')+Math.abs(n)+' ms';
function clearReplay(){
 const box=$('replay');
 if(box.dataset.state==='empty')return;
 box.hidden=true;box.open=false;data(box,'state','empty');
 for(const key of replayKeys)delete box.dataset[key];
 $('replay-timeline').replaceChildren();$('replay-rows').replaceChildren();text($('replay-meta'),'');
}
function replayChart(review){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),height=review.rows.length*23+49;
 svg.setAttribute('viewBox','0 0 430 '+height);svg.setAttribute('focusable','false');
 const add=(name,attrs,copy)=>{
  const n=document.createElementNS(ns,name);
  for(const [key,value] of Object.entries(attrs))n.setAttribute(key,value);
  if(copy!==undefined)n.textContent=copy;svg.append(n);return n;
 };
 const x=t=>38+369*t/review.durationMs,seam=x(review.seamMs);
 const line=(x1,y1,x2,y2,stroke,width=1,dash='')=>add('line',{x1,y1,x2,y2,stroke,'stroke-width':width,'stroke-dasharray':dash});
 const mark=(text,x,y,align='start',color='#dce3d6')=>add('text',{x,y,'text-anchor':align,fill:color,'font-size':12,'font-weight':650},text);
 line(seam,23,seam,height-18,'#f0cc8f',1.5,'4 3');
 mark('接缝 '+review.seamMs+' ms',seam,17,'middle','#ffe1ad');
 for(const [i,r] of review.rows.entries()){
  const y=33+i*23,color=replayColors[r.player];
  mark(r.player.toUpperCase(),8,y+4,'start',color);line(x(0),y,x(review.durationMs),y,'#66838c');
  for(const ev of r.spans){
   const focused=ev.eventId===r.eventId,ink=focused?'#ffe7aa':color;
   line(x(ev.startMs),y,x(ev.endMs),y,ink,focused?6:4);
   add('circle',{cx:x(ev.startMs),cy:y,r:focused?3.8:2.8,fill:ink});
   if(ev.tiedAcross)add('path',{d:'M '+(seam-7)+' '+(y-5)+' Q '+seam+' '+(y-13)+' '+(seam+7)+' '+(y-5),stroke:'#b2e6cf',fill:'none','stroke-width':1.5});
  }
 }
 mark('0 ms',x(0),height-6);mark(review.durationMs+' ms',x(review.durationMs),height-6,'end');
 return svg;
}
function renderReplay(review){
 if(!review)return;
 const box=$('replay'),scopeLabel=review.scope==='player'?study.players.find(p=>p.id===review.player).label:
  review.scope==='desk'?'第 '+review.desk+' 谱桌':'全部座位';
 for(const key of replayKeys)data(box,key,key==='eventCount'?review.rows.reduce((n,r)=>n+r.spans.length,0):review[key]);
 text($('replay-meta'),takeName[review.mode]+' / '+scopeLabel+' · 固定归齐接缝 '+review.seamMs+' ms。括号内的起音偏移以接缝为零，音段时间从本遍开头计。');
 $('replay-timeline').replaceChildren(replayChart(review));
 $('replay-rows').replaceChildren(...review.rows.map(r=>{
  const li=document.createElement('li'),heading=document.createElement('p'),spans=document.createElement('p');
  for(const key of ['player','desk','kind','eventId','startMs','endMs','offsetMs'])data(li,key,r[key]);
  const detail=r.kind==='held'?'跨接缝持续，未重新起音（原起音 '+signedMs(r.offsetMs)+'）':
   r.kind==='omitted'?'无归齐起音或跨接缝持续':
   r.kind==='exact'?'在接缝起音（0 ms）':(r.kind==='early'?'提前':'拖后')+'起音（'+signedMs(r.offsetMs)+'）';
  heading.className='vuh-replay-row-title';text(heading,study.players.find(p=>p.id===r.player).label+'：'+detail+'。');
  spans.className='vuh-replay-spans';
  if(!r.spans.length)text(spans,'本遍该席未发声。');
  else{
   text(spans,'实际音段：');
   r.spans.forEach((ev,i)=>{
    const mark=document.createElement('span');
    for(const key of ['eventId','phase','part','midi','startMs','endMs','tiedAcross'])data(mark,key,ev[key]);
    text(mark,pitchLabel(ev.midi)+' '+ev.startMs+'–'+ev.endMs+' ms'+(ev.tiedAcross?'（持续过接缝）':''));
    if(i)spans.append('、');spans.append(mark);
   });
  }
  li.append(heading,spans);return li;
 }));
 data(box,'state','complete');box.hidden=false;
}
function describe(r){
 return label(study.splitRoles,r.split)+' / '+label(study.entryModes,r.mode)+(r.mode==='fresh'&&r.tick!==null?' '+time(r.tick):'');
}
function clearResult(){const n=$('result');for(const k of ['pass','a','b','reason'])delete n.dataset[k];text(n,'');$('feedback').replaceChildren();}
function discardDepth(){
 depthEpoch++;
 const previous=depth;depth=null;depthKey='';depthSnapshot=null;
 try{previous?.dispose();}catch{/* original 2D remains */ }
}
function stagePresentation(mode){
 const control=$('stage-quality'),full=mode==='webgl2',native=mode==='native';
 data(canvas,'stageRenderer',mode);data($('stage'),'stageRenderer',mode);
 control.hidden=native;control.disabled=native||reduced.matches;
 data(control,'action',full?'simplify':'retry');
 text(control,full?'简化舞台画面':simpleStage?'启用立体布景':'重试立体布景');
 text($('stage-presentation'),native?'使用原生控制；可在试听时读取座位活动。':
  reduced.matches?'按减少动态效果偏好使用静态画面；可主动读取座位。':
  full?'立体布景已开启，不改变音符、座位或声音。':
  simpleStage?'舞台画面已简化，本页可重新启用立体布景。':
  depthIssue==='lost'?'立体布景已中断；继续用简化画面，可重试。':
  depthIssue==='size'?'当前窗口使用简化画面；合适的尺寸可恢复立体布景。':
  '当前使用简化画面。可重试；谱面与试听不受影响。');
}
function stageBackdrop(w,h,dpr){
 if(!stageInPage||simpleStage||forced.matches||reduced.matches||depthIssue==='lost'||depthIssue==='unavailable')return null;
 if(document.hidden)return depthSnapshot;
 if(depth?.status==='lost'){depthIssue='lost';discardDepth();return null;}
 const density=Math.min(1.5,dpr),key=[w,h,density].join('/');
 if(key===depthKey)return depthSnapshot;
 if(!depth){
  const epoch=++depthEpoch;
  try{
   depth=createViolinDivisiStageDepth({onInvalidate:()=>{
    if(epoch!==depthEpoch||!stageInPage)return;
    depthIssue='lost';discardDepth();doDraw();
   }});
  }catch{depthIssue='unavailable';return null;}
 }
 const owner=depth;depthKey=key;
 try{
  const snapshot=owner.frame(w,h,density);
  if(owner!==depth)return null;
  depthSnapshot=snapshot;
 }catch{depthIssue='unavailable';discardDepth();return null;}
 if(depthSnapshot)depthIssue='';
 else if(owner.status==='unavailable'||owner.status==='lost'){depthIssue=owner.status;discardDepth();}
 else depthIssue='size';
 return depthSnapshot;
}
function currentStageTime(){
 if(!stageInPage||document.hidden)return null;
 const now=playback?.run?.now();
 return Number.isFinite(now)&&now>=0?now:null;
}
const seamMs=()=>study.seamTick*study.tickMs;
function stageLamps(ms){
 return Number.isFinite(ms)&&playback?.run?deriveViolinUnisonStageEvidence(playback.plan.events,ms,seamMs()):[];
}
function evidenceData(node,lamps,running){
 data(node,'running',running);
 for(const [key,flag] of [['activeChairs','active'],['attackChairs','attack'],['heldChairs','heldAcross']])
  data(node,key,lamps.filter(item=>item[flag]).map(item=>item.player).join(' '));
}
function reflectEvidenceControl(){
 const ready=Boolean(playback?.run)&&stageInPage&&!document.hidden;
 $('read-stage').disabled=!ready;
 if(!ready){
  evidenceData($('stage-readout'),[],false);text($('stage-readout'),'');
  evidenceData($('stage-evidence'),[],false);
 }
}
function readStage(event){
 if(!event.isTrusted||$('read-stage').disabled)return;
 const t=currentStageTime(),lamps=stageLamps(t),node=$('stage-readout');
 evidenceData(node,lamps,t!==null);
 const active=lamps.filter(l=>l.active);
 const descriptions={attack:'正在起音',sustain:'持续发声',held:'跨接缝持续，没有新的起音'};
 const heard=active.map(l=>study.players.find(p=>p.id===l.player).label+'：'+descriptions[l.state]);
 text(node,t===null?'声音尚未开始。':heard.length?'读取时刻：'+heard.join('；')+'。':'读取时刻没有发声的座位。');
}
function doDraw(){
 if(!ctx||canvas.hidden||forced.matches)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const dpr=Math.min(2,Math.max(1,devicePixelRatio||1)),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 ctx.setTransform(bw/w,0,0,bh/h,0,0);
 const t=reduced.matches?null:currentStageTime(),lamps=stageLamps(t);
 const backplate=stageBackdrop(w,Math.ceil(Math.max(187,h*.405)),dpr);
 stagePresentation(backplate?'webgl2':'canvas2d');
 evidenceData($('stage-evidence'),lamps,t!==null);
 const panel=playback?.whole??visual;
 fit=drawViolinUnisonHandoff(ctx,w,h,{study,player,take:playback?.mode??take,rail,
  selectedTick:pending.tick,selectedCue:queuedCue,cueTick:playback?playback.cueTick:draft().cueTick,
  playMs:t,events:panel?.events??[],lamps,backplate});
}
function stopFrames(){if(frame)cancelAnimationFrame(frame);frame=0;}
function pulse(loop){
 if(playback!==loop)return;
 frame=0;doDraw();
 if(playback===loop&&!canvas.hidden&&!reduced.matches&&!document.hidden)
  frame=requestAnimationFrame(()=>pulse(loop));
}
function enableCanvas(){
 const yes=Boolean(ctx&&!forced.matches),focusLost=(!yes&&document.activeElement===canvas)||
  ((!yes||reduced.matches)&&document.activeElement===$('stage-quality'));
 canvas.hidden=!yes;$('fallback').hidden=yes;$('stage-keys').hidden=!yes;
 pointer=null;stopFrames();
 if(!yes||reduced.matches){discardDepth();evidenceData($('stage-evidence'),[],false);}
 if(yes){doDraw();if(stageInPage&&playback?.run&&!reduced.matches&&!document.hidden)pulse(playback);}
 else stagePresentation('native');
 if(focusLost)$('player').focus({preventScroll:true});
}
function scorePreview(){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),list=document.createElement('ul');
 svg.setAttribute('viewBox','0 0 468 117');svg.setAttribute('aria-hidden','true');
 const add=(tag,props,value)=>{
  const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(props))e.setAttribute(k,v);
  if(value!==undefined)e.textContent=value;svg.append(e);return e;
 };
 const x=t=>66+377*t/study.totalTicks;
 const s=study.seamTick,groupNames={low:'下声部',high:'上声部',unison:'齐奏'};
 const line=(x1,y1,x2,y2,stroke,w=1)=>add('line',{x1,y1,x2,y2,stroke,'stroke-width':w});
 line(x(s),14,x(s),98,'#f9c997',2);
 add('text',{x:x(s),y:12,'text-anchor':'middle',fill:'#fee1a8','font-size':10},'归齐 t'+s);
 for(const [part,yy,events] of [['high',20,study.pre.high],['low',46,study.pre.low],['unison',73,[study.unison,...study.post]]]){
  add('text',{x:11,y:yy+13,fill:'#ecf0e6','font-size':11},groupNames[part]);
  line(x(0),yy+15,x(study.totalTicks),yy+15,'#658089');
  for(const ev of events){
   const at=x(ev.startTick),end=x(ev.endTick);
   const bar=add('rect',{x:at,y:yy,width:end-at,height:18,rx:4,fill:part==='low'?'#9acecd':part==='high'?'#ecc790':'#e6dbc5'});
   for(const [k,v] of Object.entries({part,midi:ev.midi,startTick:ev.startTick,endTick:ev.endTick}))data(bar,k,v);
   add('text',{x:(at+end)/2,y:yy+12,'text-anchor':'middle',fill:'#253642','font-size':11},ev.pitch);
  }
  const li=document.createElement('li');data(li,'part',part);
  text(li,groupNames[part]+'：'+events.map(ev=>ev.pitch+'（t'+ev.startTick+'–'+ev.endTick+'）').join('、'));list.append(li);
 }
 const prev=study.pre[study.carryRole].find(e=>e.endTick===s&&e.midi===study.commonMidi),p=study.players.find(p=>p.id===study.carryPlayer);
 if(prev){
  const yy=study.carryRole==='low'?62:36;
  add('path',{d:'M '+(x(s)-13)+' '+yy+' Q '+(x(s)+9)+' '+(yy+4)+' '+(x(s)+15)+' 73',fill:'none',stroke:'#fee0ab','stroke-width':1.4});
 }
 add('text',{x:x(0),y:108,fill:'#d9e7e3','font-size':10},'t0');
 add('text',{x:x(study.totalTicks),y:108,'text-anchor':'end',fill:'#d9e7e3','font-size':10},'t'+study.totalTicks);
 const tie=document.createElement('li');data(tie,'carrier',study.carryPlayer);
 text(tie,p.label+'的 '+study.commonPitch+' 按总谱从 t'+(prev?.startTick??s)+' 连到 t'+study.unisonEndTick+'，归齐处没有新的写定起音。');list.append(tie);
 $('score').replaceChildren(svg,list);
}
function setupRows(){
 rows={};
 $('rows').replaceChildren(...['a','b'].map(t=>{
  const sec=document.createElement('section'),h=document.createElement('h3'),list=document.createElement('ol'),cue=document.createElement('p');
  text(h,takeName[t]);sec.append(h,list,cue);data(cue,'cueTake',t);
  rows[t]={cue,players:study.players.map(p=>{
   const li=document.createElement('li');data(li,'take',t);data(li,'player',p.id);data(li,'desk',p.desk);list.append(li);return li;
  })};return sec;
 }));
}
function chooseOption(list){return [new Option('未写',''),...list.map(x=>new Option(x.label,x.id))];}
function loadSelection(){
 pending=chair(draft(),person());queuedCue=draft().cueTick;
}
function caseInputs(){
 $('take').replaceChildren(...['a','b'].map(t=>new Option(takeName[t],t)));
 $('player').replaceChildren(...study.players.map(p=>new Option(p.label+' / 第'+p.desk+'桌',p.id)));
 $('split').replaceChildren(...chooseOption(study.splitRoles));$('action').replaceChildren(...chooseOption(study.entryModes));
 for(const [key,slots] of [['tick',study.onsetSlots],['cue',study.cueSlots]])
  $(key).replaceChildren(new Option('未写',''),...slots.map(t=>new Option(time(t),t)));
 setupRows();scorePreview();loadSelection();
 text($('brief'),study.title+' · '+study.meter+'，每个八分格 '+study.tickMs+' ms。先保持两把下声部、两把上声部；齐奏实音 '+study.commonPitch+'。本练习的指挥准备放在归齐前一至两个八分格；它不发声、不移动音符。');
}
function reflect(){
 const p=person(),written=chair(draft(),p);
 for(const [key,value] of Object.entries({take,player,rail,split:pending.split,action:pending.mode,tick:pending.tick,cue:queuedCue}))
  $(key).value=value??'';
 $('tick').disabled=pending.mode!=='fresh';
 $('commit').disabled=JSON.stringify(pending)===JSON.stringify(written);
 $('clear').disabled=!written.split&&!written.mode;
 $('commit-cue').disabled=queuedCue===draft().cueTick;
 const mute=$('mute').checked;
 for(const key of ['reference','play-a','play-b','play-player','play-desk'])$(key).disabled=mute;
 $('stop').disabled=!playback;
 $('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));$('transfer').disabled=!unlocked;
 const status=$('audio');data(status,'active',Boolean(playback));data(status,'mode',playback?.mode);
 data(status,'scope',playback?.scope);data(status,'player',playback?.who);data(status,'desk',playback?.desk);data(status,'cueTick',playback?.cueTick);
 text($('selection'),takeName[take]+' · '+p.label+'：'+describe(pending)+(JSON.stringify(pending)!==JSON.stringify(written)?'（预选尚未写入）':''));
 text($('preview'),queuedCue===draft().cueTick?'当前版：'+cueDescription(draft().cueTick)+'。':'准备预选：'+cueDescription(queuedCue)+'（未写入）。');
 for(const t of ['a','b']){
  const d=state()[t];for(const p of study.players){
   const li=rows[t].players[p.index],r=chair(d,p);
   data(li,'split',r.split);data(li,'mode',r.mode);data(li,'tick',r.tick);text(li,p.label+'：'+describe(r));
  }
  data(rows[t].cue,'tick',d.cueTick);text(rows[t].cue,cueDescription(d.cueTick)+'。');
 }
 const n=$('play-proof');data(n,'bComplete',bHeard());
 for(const k of ['mode','scope','eventCount','tieCount','completed'])data(n,k,proof?.[k]);
 text(n,proof?.text??(bHeard()?'已完成当前 B 草稿的完整试听。':'核对前请完整试听当前 B 草稿。'));
 renderHandoff();reflectEvidenceControl();visual=auditionPlan(id,'draft',draft());doDraw();
}
function stop(message){
 version++;audio.stop();playback=null;stopFrames();
 if(message)text($('audio'),message);reflect();
}
function selectPlayer(next){
 if(!study.players.some(p=>p.id===next)||player===next)return;
 const desk=study.players.find(p=>p.id===next).desk;
 if(playback&&(playback.scope==='player'||playback.scope==='desk'&&playback.desk!==desk))stop('已停止上一座位的试听。');
 player=next;pending=chair(draft(),person());reflect();
}
function selectTake(next){
 if(!['a','b'].includes(next)||take===next)return;
 if(playback&&playback.mode!=='fixed')stop('已停止上一个草稿的试听。');
 take=next;loadSelection();reflect();
}
function selectCase(next){
 if(next===id||next==='transfer'&&!unlocked)return;
 if(handoff)closeHandoff();
 clearReplay();stop('已换谱。重新选择试听才会播放。');
 id=next;study=getStudy(id);player='p1';take='b';rail='entry';proof=null;
 caseInputs();clearResult();reflect();
}
function selectTick(next){
 const t=next===null?null:Number(next);
 if(rail==='cue'){
  if(t===null||study.cueSlots.includes(t))queuedCue=t;
 }else if(t===null||study.onsetSlots.includes(t)){
  if(t!==null&&pending.mode!=='fresh')pending.mode='fresh';
  pending.tick=t;
 }
 reflect();
}
function changed(newDraft,affectsAudio){
 if(JSON.stringify(newDraft)===JSON.stringify(draft()))return;
 if(playback?.mode===take){
  if(affectsAudio)stop('草稿已修改；没有自动重新播放。');
  else playback.cueTick=newDraft.cueTick; // a silent prep mark changes only the visual trace
 }
 state()[take]=newDraft;
 if(affectsAudio)clearReplay();
 if(affectsAudio&&take==='b'){
  state().revisionB++;state().heardB=null;
  if(proof?.mode==='b')proof=null;
 }
 loadSelection();clearResult();reflect();
}
function editChair(values){
 let d=draft();
 const edit=(kind,value)=>{d=update(id,d,{kind,player,value});};
 for(const [kind,value] of [['split',values.split],['entry',values.mode],...(values.mode==='fresh'?[['onset',values.tick]]:[])])edit(kind,value);
 changed(d,true);
}
function selectAnchor(){
 const n=$('commit'),target=n.disabled?$('action'):n;
 target.focus({preventScroll:true});$('controls').scrollIntoView({block:'nearest'});
}
async function play(mode,scope='all'){
 if($('mute').checked||document.hidden)return;
 stop();
 const whole=auditionPlan(id,mode==='fixed'?'fixed':'draft',mode==='fixed'?undefined:state()[mode]),p=person();
 const events=whole.events.filter(e=>scope==='all'||(scope==='player'?e.player===p.id:e.desk===p.desk));
 // Sparse or empty drafts still have the authored closing cue notes, but not a
 // draft we should label as an audition of the seam when it has no chair writes.
 if((mode!=='fixed'&&!state()[mode].split.some(Boolean)&&!state()[mode].entries.some(e=>e.mode))||!events.length){
  text($('audio'),'这份选区还没有可试听的分奏／归齐写入。');return;
 }
 const token=++version,here=id,rev=state().revisionB;
 const audiblePlan=Object.freeze({...whole,events:Object.freeze(events.map(e=>Object.freeze({...e})))});
 const run={whole,plan:audiblePlan,mode,scope,seamMs:seamMs(),who:scope==='player'?p.id:null,desk:scope==='desk'?p.desk:null,
  cueTick:mode==='fixed'?null:cuePlan(id,state()[mode]).cueTick,run:null};
 playback=run;proof=null;text($('audio'),'正在准备合成试听…');reflect();
 try{
  const started=await audio.play(run.plan,({completed})=>{
   if(version!==token||playback!==run)return;
   playback=null;stopFrames();
   if(completed&&!(document.hidden||$('mute').checked)&&mode==='b'&&scope==='all'&&id===here&&state().revisionB===rev)
    state().heardB=rev;
   if(proof)proof.completed=completed;
   const review=completed&&run.run&&stageInPage&&id===here&&!document.hidden&&!$('mute').checked?
    makeViolinUnisonReplay({completed:true,plan:run.plan,mode:run.mode,scope:run.scope,player:run.who,desk:run.desk,seamMs:run.seamMs}):null;
   if(review)renderReplay(review);
   text($('audio'),review?'试听已完整结束，可展开刚听完的发声记录。':completed?'试听已完整结束。':'音频中断；本次试听未完整结束。');reflect();
  });
  if(version!==token||playback!==run)return;
  if(!started){stop('未启动试听。');return;}
  run.run=started;clearReplay();
  const labelScope=scope==='player'?p.label:scope==='desk'?'第 '+p.desk+' 谱桌':'全部四张椅子';
  const tieCount=events.filter(e=>e.tiedAcross).length;
  proof={mode,scope,eventCount:events.length,tieCount,completed:false,
   text:labelScope+' · '+events.length+' 段合成音。跨接缝的持续段不添加第二个起音；准备提示没有额外音符。'};
  text($('audio'),'正在试听 '+takeName[mode]+' / '+labelScope+'。');
  reflect();if(!reduced.matches&&!canvas.hidden)pulse(run);
 }catch{if(version===token)stop('无法启动浏览器音频；可继续查看草稿与谱面。');}
}
function check(){
 clearResult();const out=$('result'),a=state().a,b=grade(id,state().b);
 const before=(reason,msg)=>{data(out,'pass',false);data(out,'reason',reason);text(out,msg);};
 if(!bHeard()){before('listen','请先完整听完当前 B 草稿。固定参考、A、独奏或谱桌试听不替代它。');return;}
 if(!b.complete){before('incomplete','B 的四个座位与准备提示还未写全；写全后再完整试听并核对。');return;}
 const aStarted=a.split.some(Boolean)||a.entries.some(e=>e.mode)||a.cueTick!==null;
 data(out,'pass',b.pass);data(out,'a',aStarted?grade(id,a).pass:null);data(out,'b',b.pass);data(out,'reason',b.pass?'pass':'review');
 if(b.pass&&id==='guide')unlocked=true;
 text(out,b.pass?(id==='guide'?'B 的分奏、持续、三个新起音和准备均已核对。现在可切换独立换谱。':'B 通过此谱面的四项核对。'):'B 的部分证据没有对齐；按下面四类逐项复查。');
 const notes=[
  [b.splitPass&&b.carrierPass,'归齐前的上下声部分工与总谱指定的持续座位'],
  [b.tiePass,'接缝持续同音且不再起音'],
  [b.onsetPass,'另外三个座位在合谱时点真正起音'],
  [b.cuePass,'独立的无声准备提示'],
 ];
 $('feedback').replaceChildren(...notes.map(([ok,n])=>{const li=document.createElement('li');text(li,(ok?'已对齐：':'复查：')+n+'。');return li;}));reflect();
}
$('handoff-apply').addEventListener('click',writeHandoff);
$('handoff-dismiss').addEventListener('click',()=>{if(!handoff)return;closeHandoff('dismissed','没有带入分工，原草稿不变。');renderHandoff();$('handoff-status').focus({preventScroll:true});});
$('take').addEventListener('change',e=>selectTake(e.target.value));
$('player').addEventListener('change',e=>selectPlayer(e.target.value));
$('split').addEventListener('change',e=>{pending.split=e.target.value||null;reflect();});
$('action').addEventListener('change',e=>{pending.mode=e.target.value||null;if(pending.mode!=='fresh')pending.tick=null;reflect();});
$('tick').addEventListener('change',e=>{pending.tick=e.target.value===''?null:Number(e.target.value);reflect();});
$('rail').addEventListener('change',e=>{rail=e.target.value;reflect();});
$('cue').addEventListener('change',e=>{queuedCue=e.target.value===''?null:Number(e.target.value);reflect();});
$('commit').addEventListener('click',()=>editChair(pending));$('clear').addEventListener('click',()=>editChair({split:null,mode:null,tick:null}));
$('commit-cue').addEventListener('click',()=>changed(update(id,draft(),{kind:'cue',value:queuedCue}),false));
$('guide').addEventListener('click',()=>selectCase('guide'));$('transfer').addEventListener('click',()=>selectCase('transfer'));
$('reference').addEventListener('click',()=>play('fixed'));$('play-a').addEventListener('click',()=>play('a'));$('play-b').addEventListener('click',()=>play('b'));
$('play-player').addEventListener('click',()=>play(take,'player'));$('play-desk').addEventListener('click',()=>play(take,'desk'));
$('stop').addEventListener('click',()=>stop('已停止；未听完的试听不计。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已退出静音；没有自动恢复播放。'));
$('check').addEventListener('click',check);
$('reset').addEventListener('click',()=>{
 if(handoffState)closeHandoff();
 clearReplay();stop('已清空本题的 A 与 B 草稿。');const s=state();s.a=emptyDraft(id);s.b=emptyDraft(id);s.revisionB++;s.heardB=null;proof=null;loadSelection();clearResult();reflect();
});
$('return-controls').addEventListener('click',e=>{e.preventDefault();selectAnchor();});
function canvasHit(e){
 const rect=canvas.getBoundingClientRect();
 return fit&&hitViolinUnisonHandoff(fit,e.clientX-rect.left-canvas.clientLeft,e.clientY-rect.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 if(!e.isTrusted||!e.isPrimary||e.button!==0)return;
 const hit=canvasHit(e);pointer=hit?{id:e.pointerId,kind:hit.kind,value:hit.value,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 const old=pointer;pointer=null;if(!e.isTrusted||!e.isPrimary||!old||old.id!==e.pointerId||Math.hypot(e.clientX-old.x,e.clientY-old.y)>11)return;
 const hit=canvasHit(e);if(!hit||hit.kind!==old.kind||hit.value!==old.value)return;
 if(hit.kind==='player')selectPlayer(hit.value);else selectTick(hit.value);
});
for(const event of ['pointerleave','pointercancel','blur'])canvas.addEventListener(event,()=>{pointer=null;});
canvas.addEventListener('keydown',e=>{
 if(!e.isTrusted||e.shiftKey||e.metaKey||e.ctrlKey||e.altKey)return;
 const i=person().index,current=rail==='cue'?queuedCue:pending.tick,slots=rail==='cue'?study.cueSlots:study.onsetSlots;
 const index=slots.indexOf(current),clamp=(x,n)=>Math.max(0,Math.min(n-1,x));
 if(e.key==='ArrowDown'||e.key==='ArrowUp')selectPlayer(study.players[clamp(i+(e.key==='ArrowDown'?1:-1),4)].id);
 else if(e.key==='ArrowLeft'||e.key==='ArrowRight')selectTick(slots[clamp(index+(e.key==='ArrowRight'?1:-1),slots.length)]);
 else if(e.key==='Home'||e.key==='End')selectTick(slots[e.key==='Home'?0:slots.length-1]);
 else if(e.key==='Enter')selectAnchor();else return;
 e.preventDefault();
});
forced.addEventListener('change',enableCanvas);reduced.addEventListener('change',enableCanvas);
$('read-stage').addEventListener('click',readStage);
$('stage-quality').addEventListener('click',event=>{
 if(!event.isTrusted||!stageInPage||!ctx||forced.matches||reduced.matches)return;
 simpleStage=canvas.dataset.stageRenderer==='webgl2';depthIssue='';discardDepth();doDraw();
});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){pointer=null;stop('页面已隐藏，试听停止。');}
 else if(stageInPage)enableCanvas();
});
window.addEventListener('pagehide',()=>{
 stageInPage=false;discardDepth();clearReplay();pointer=null;if(handoff)closeHandoff();stop('已离开，试听停止。');
});
window.addEventListener('pageshow',()=>{if(!stageInPage){stageInPage=true;enableCanvas();}});
if(typeof ResizeObserver==='function')new ResizeObserver(doDraw).observe(canvas);else window.addEventListener('resize',doDraw);
caseInputs();receiveHandoff();reflect();enableCanvas();
