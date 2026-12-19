import {getStudy,emptyDraft,update,grade,auditionPlan,localStringOptions} from './violin-divisi-studio-model.js';
import {createViolinDivisiAudio} from './violin-divisi-studio-audio.js';
import {projectViolinDivisi,hitViolinDivisi,drawViolinDivisi} from './violin-divisi-studio-scene.js';
import {createViolinDivisiStageDepth} from './violin-divisi-stage-depth.js';
import {CHAIR_HANDOFF_KEY,createSourceCheck,sourceHandoffRoles,createHandoffTicket,handoffHash} from './violin-chair-handoff-model.js';

const $=id=>document.getElementById('vdi-'+id),canvas=$('canvas'),audio=createViolinDivisiAudio();
const forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const draftByStudy={guide:emptyDraft('guide'),transfer:emptyDraft('transfer')};
const takeLabel={a:'A 双音尝试',b:'B 分奏方案',fixed:'固定谱面'};
const cause={
 'declared-blocked':'该槽已写本手位不奏双音',
 'same-string':'两个实音在限定手位只能落同一根弦，不能由同一人同时拉',
 'not-adjacent':'两个音未落在允许的相邻两根弦',
 'outside-window':'有音高超出限定手位',
};
let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{}
let id='guide',study=getStudy(id),draft=draftByStudy[id],take='a',slot=0,player='p1',pendingAssignment=null,pendingMethod=null;
let focus=null,fit=null,pointer=null,playing=null,version=0,unlocked=false,playProofText='';
const table={a:[],b:[]};
let sourceCheck=null,passageOpen=false,passageIssue='',passageSending=false,shownRoles='',portalTap=null;
let depth=null,depthSnapshot=null,depthKey='',depthIssue='',depthEpoch=0,simpleStage=false,stageInPage=true;
const put=(n,k,v)=>{const s=String(v??'');if(n.dataset[k]!==s)n.dataset[k]=s;};
const say=(n,v)=>{if(n.textContent!==v)n.textContent=v;};
const current=()=>draft.takes[take==='a'?0:1].slots[slot];
const person=()=>study.players.find(p=>p.id===player);
const labelItem=(list,id)=>list.find(x=>x.id===id)?.label??'未写入';
function disposeDepth(){
 depthEpoch++;
 const old=depth;depth=null;depthSnapshot=null;depthKey='';
 try{old?.dispose();}catch{/* keep the original painting path usable */}
}
function stagePresentation(mode){
 const quality=$('stage-quality'),native=mode==='native',retry=mode!=='webgl2';
 put(canvas,'stageRenderer',mode);put($('stage'),'stageRenderer',mode);
 quality.hidden=native;quality.disabled=native||reduced.matches;
 put(quality,'action',retry?'retry':'simplify');
 say(quality,retry?(simpleStage?'启用立体布景':'重试立体布景'):'简化舞台画面');
 const copy=native?'使用原生控制；分工、试听与核对均保留。':
  reduced.matches?'已按减少动态效果偏好使用简化画面。':
  !retry?'立体布景已开启；只改变画面，不改变分工或声音。':
  simpleStage?'舞台画面已简化；本页可重新启用立体布景。':
  depthIssue==='lost'?'立体布景已中断，已切换到简化画面。可重试。':
  depthIssue==='size'?'当前窗口使用简化画面；更改尺寸后可恢复立体布景。':
  '当前使用简化画面。可重试；分工、试听和谱面不受影响。';
 say($('stage-presentation'),copy);
}
function stageBackdrop(w,h,dpr){
 if(!stageInPage||simpleStage||forced.matches||reduced.matches||depthIssue==='lost'||depthIssue==='unavailable')return null;
 if(document.hidden)return depthSnapshot;
 if(depth?.status==='lost'){depthIssue='lost';disposeDepth();return null;}
 const density=Math.min(1.5,dpr),key=[w,h,density].join('/');
 if(key===depthKey)return depthSnapshot;
 if(!depth){
  const epoch=++depthEpoch;
  try{
   depth=createViolinDivisiStageDepth({onInvalidate:()=>{
    if(epoch!==depthEpoch||!stageInPage)return;
    depthIssue='lost';disposeDepth();draw();
   }});
  }catch{depthIssue='unavailable';return null;}
 }
 const owner=depth;depthKey=key;
 try{
  const frame=owner.frame(w,h,density);
  if(depth!==owner)return null; // a loss notification may have disposed the old instance
  depthSnapshot=frame;
 }catch{depthIssue='unavailable';disposeDepth();return null;}
 if(depthSnapshot)depthIssue='';
 else if(owner.status==='unavailable'||owner.status==='lost'){
  depthIssue=owner.status;disposeDepth();
 }else depthIssue='size'; // cache the failed size, but a later valid resize can restore
 return depthSnapshot;
}

function draw(){
 if(!ctx||canvas.hidden||forced.matches)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const dpr=Math.min(2,Math.max(1,devicePixelRatio||1)),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 ctx.setTransform(bw/w,0,0,bh/h,0,0);
 const backplate=stageBackdrop(w,h,dpr);
 stagePresentation(backplate?'webgl2':'canvas2d');
 const view={take,slot,player,pendingAssignment,focus,passageStatus:$('passage').dataset.state,backplate};
 fit=projectViolinDivisi(w,h,view);drawViolinDivisi(ctx,fit,study,draft,view);
}
function useCanvas(){
 const visible=Boolean(ctx&&!forced.matches),focusLost=(!visible&&document.activeElement===canvas)||
  ((!visible||reduced.matches)&&document.activeElement===$('stage-quality'));
 canvas.hidden=!visible;$('fallback').hidden=visible;$('stage-keys').hidden=!visible;
 if(!visible||reduced.matches)disposeDepth();
 if(visible)draw();else stagePresentation('native');
 if(focusLost)$('player').focus({preventScroll:true});
}
function clearGrade(){
 sourceCheck=null;passageOpen=false;passageIssue='';
 const n=$('result');for(const k of ['pass','a','b'])delete n.dataset[k];n.textContent='';$('feedback').replaceChildren();
}
function showScore(){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 485 114');svg.setAttribute('aria-hidden','true');
 const add=(tag,attrs,t)=>{
  const e=document.createElementNS(ns,tag);for(const [name,val] of Object.entries(attrs))e.setAttribute(name,val);
  if(t!==undefined)e.textContent=t;svg.append(e);return e;
 };
 const x=t=>72+387*t/study.durationMs;
 const list=document.createElement('ul');
 for(const [i,s] of study.slots.entries()){
  for(const n of s.notes){
   const at=x(s.atMs),end=x(s.atMs+s.durationMs),y=n.role==='low'?60:28;
   const note=add('rect',{x:at,y,width:end-at,height:20,rx:5,fill:n.role==='low'?'#96c9c5':'#e9c99d'});
   put(note,'slot',i);put(note,'role',n.role);put(note,'midi',n.midi);put(note,'at',s.atMs);put(note,'duration',s.durationMs);
   add('text',{x:at+8,y:y+14,fill:'#344451','font-size':12},n.pitch);
  }
  const li=document.createElement('li');put(li,'slot',i);
  li.textContent='谱槽 '+(i+1)+' · '+s.notes.map(n=>n.pitch).join(' ＋ ')+' · '+s.atMs+' ms 起音；持续 '+s.durationMs+' ms';
  list.append(li);
 }
 add('text',{x:14,y:43,fill:'#d2e2dc','font-size':12},'上声部');
 add('text',{x:14,y:75,fill:'#d2e2dc','font-size':12},'下声部');
 add('text',{x:72,y:103,fill:'#d2e2dc','font-size':11},'0 ms');
 add('text',{x:402,y:103,fill:'#d2e2dc','font-size':11},study.durationMs+' ms');
 $('score').replaceChildren(svg,list);
}
function fillTables(){
 const sections=['a','b'].map(t=>{
  const wrap=document.createElement('section'),h=document.createElement('h3');h.textContent=takeLabel[t];wrap.append(h);
  table[t]=study.slots.map((s,i)=>{
   const line=document.createElement('p');line.textContent='谱槽 '+(i+1);wrap.append(line);
   const list=document.createElement('ol');wrap.append(list);
   return study.players.map(p=>{
    const li=document.createElement('li');put(li,'take',t);put(li,'slot',i);put(li,'player',p.id);put(li,'desk',p.desk);list.append(li);return li;
   });
  });
  return wrap;
 });
 $('rows').replaceChildren(...sections);
}
function refresh(){
 const row=current(),actor=person(),written=row.players[actor.index];
 $('take').value=take;$('slot').value=slot;$('player').value=player;$('assignment').value=pendingAssignment??written??'';
 $('method').value=pendingMethod??row.method??'';
 $('assignment').disabled=row.method==='blocked';$('commit-player').disabled=pendingAssignment===null||row.method==='blocked';
 $('clear-player').disabled=written===null;$('commit-method').disabled=pendingMethod===null;
 for(const key of ['reference','play-a','play-b','play-player','play-desk'])$(key).disabled=$('mute').checked;
 $('stop').disabled=playing===null;
 $('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));$('transfer').disabled=!unlocked;
 const has=playing!==null,mode=playing?.mode??'',scope=playing?.scope??'';
 put($('audio'),'active',has);put($('audio'),'mode',mode);put($('audio'),'scope',scope);
 put($('audio'),'player',playing?.player);put($('audio'),'desk',playing?.desk);
 const description=takeLabel[take]+' · 谱槽 '+(slot+1)+' · '+actor.label+'（第 '+actor.desk+' 桌）：'+
  (row.method==='blocked'?'此槽不安排双音。':labelItem(study.assignments,pendingAssignment??written)+'。');
 say($('selection'),description+(pendingAssignment?' 分工预选尚未写入。':''));
 say($('preview'),description);
 const method=labelItem(study.methods,row.method);
 put($('written-method'),'value',row.method);say($('written-method'),row.method?'此谱槽已写：'+method+'。':'尚未写入方式。');
 say($('brief'),study.title+'。标准调弦从低到高：'+study.strings.map(s=>s.label).join('、')+'。本题每根弦仅用空弦起算的 '+study.localPosition.minOffset+'–'+study.localPosition.maxOffset+' 个半音，双音须落在相邻两弦。B 让两人奏下、两人奏上。');
 for(const item of draft.takes)for(const [i,t] of item.slots.entries())for(const [j,role] of t.players.entries()){
  const n=table[item.id][i][j],p=study.players[j];put(n,'assignment',role);
  say(n,p.label+' · '+(t.method==='blocked'?'此槽不奏双音':labelItem(study.assignments,role))+'。');
 }
 const proof=$('play-proof');
 if(!playProofText)for(const k of ['mode','scope','carrierCount','omitted'])delete proof.dataset[k];
 say(proof,playProofText);reflectPassage();draw();
}
function readInputs(){
 take='a';slot=0;player='p1';pendingAssignment=null;pendingMethod=null;focus=null;playProofText='';
 $('slot').replaceChildren(...study.slots.map((s,i)=>new Option('谱槽 '+(i+1)+' · '+s.atMs+' ms',i)));
 $('player').replaceChildren(...study.players.map(p=>new Option(p.label+' · 第 '+p.desk+' 桌',p.id)));
 $('assignment').replaceChildren(new Option('未选',''),...study.assignments.map(a=>new Option(a.label,a.id)));
 $('method').replaceChildren(new Option('未选',''),...study.methods.map(a=>new Option(a.label,a.id)));
 fillTables();showScore();
}
function stop(message){
 version++;audio.stop();playing=null;if(message)say($('audio'),message);refresh();
}
function chooseTake(next){
 if(next===take)return;
 if(playing&&playing.mode!=='fixed')stop('已停止旧方案；可主动试听当前方案。');
 take=next;pendingAssignment=null;pendingMethod=null;focus=null;refresh();
}
function chooseSlot(next){
 slot=next;pendingAssignment=null;pendingMethod=null;focus=null;refresh();
}
function choosePlayer(next){
 if(next===player)return;
 const target=study.players.find(p=>p.id===next);
 if(playing?.scope==='player'||playing?.scope==='desk'&&playing.desk!==target.desk)
  stop('已停止旧座位的试听。可主动试听新的座位。');
 player=next;pendingAssignment=null;focus=null;refresh();
}
function chooseAssignment(next){
 if(current().method==='blocked')return;
 pendingAssignment=next;refresh();
}
function nextCase(next){
 if(next===id)return;stop();id=next;study=getStudy(id);draft=draftByStudy[id];
 readInputs();clearGrade();refresh();say($('audio'),'换谱后未播放，两份草稿分别保留。');
}
function choose(h){
 if(h.kind==='portal'){openPassage();return;}
 if(h.kind==='player')choosePlayer(h.value);
 else if(h.kind==='slot')chooseSlot(h.value);
 else chooseAssignment(h.value);
}
function modify(kind,value){
 if(playing?.mode===take)stop('旧方案已停止；写入后可主动试听。');
 draft=draftByStudy[id]=update(id,draft,{kind,take,slot,player,value});playProofText='';
 if(kind==='method'){pendingMethod=null;if(value==='blocked')pendingAssignment=null;}
 else pendingAssignment=null;
 clearGrade();refresh();
}
function phraseSummary(events,omitted){
 const pieces=study.slots.map(s=>{
  const here=events.filter(e=>e.slot===s.index),low=here.filter(e=>e.role==='low').length,high=here.filter(e=>e.role==='high').length;
  const absent=omitted.filter(o=>o.slot===s.index),lo=localStringOptions(s.notes[0].midi),hi=localStringOptions(s.notes[1].midi);
  const forcedSame=lo.length===1&&hi.length===1&&lo[0].string===hi[0].string?lo[0].string:null;
  const why=o=>(o.reason==='declared-blocked'||o.reason==='same-string')&&forcedSame?
    '本手位两个音都需要 '+forcedSame+' 弦，单人不能同时拉这对音':cause[o.reason]??'超出本题可试听范围';
  const note=absent.length?'；'+[...new Set(absent.map(why))].join('；'):'';
  return '槽 '+(s.index+1)+'：下 '+low+' 个发声位、上 '+high+' 个发声位'+note;
 });
 return pieces.join('。')+'。';
}
function play(mode,scope){
 if($('mute').checked||document.hidden)return;
 stop();
 const original=auditionPlan(id,mode,draft),actor=person(),token=version;
 const matches=e=>scope==='player'?e.player===actor.id:scope==='desk'?e.desk===actor.desk:true;
 const events=original.events.filter(matches),omitted=original.omitted.filter(e=>e.reason==='declared-blocked'||matches(e));
 const plan={...original,events,omitted};
 const caption=takeLabel[mode]+(scope==='player'?' · '+actor.label:scope==='desk'?' · 第 '+actor.desk+' 桌':'');
 playProofText=caption+'：'+phraseSummary(plan.events,plan.omitted);const proof=$('play-proof');
 put(proof,'mode',mode);put(proof,'scope',scope);put(proof,'carrierCount',events.length);put(proof,'omitted',omitted.length);
 if(!events.length){
  refresh();say($('audio'),'这一范围没有可试听的已写声部；不会模拟不可奏的双音。');return;
 }
 playing={mode,scope,player:scope==='player'?actor.id:null,desk:scope==='desk'?actor.desk:null};
 say($('audio'),'准备试听：'+caption+'。');refresh();
 audio.play(plan,({completed})=>{
  if(token!==version)return;
  playing=null;refresh();say($('audio'),completed?'试听结束：'+caption+'。不代替核对。':'试听中断，没有自动继续。');
 }).then(ok=>{if(ok&&token===version&&playing)say($('audio'),'正在播放：'+caption+'。');})
 .catch(()=>{if(token===version){playing=null;refresh();say($('audio'),'声音不可用，仍可用固定谱面和分配表核对。');}});
}
function check(e){
 const g=grade(id,draft),n=$('result');put(n,'pass',g.pass);put(n,'a',g.takes[0].pass);put(n,'b',g.takes[1].pass);
 if(g.pass&&id==='guide'){
  unlocked=true;
  if(e?.isTrusted)sourceCheck=createSourceCheck(id,draft);
 }else{sourceCheck=null;passageOpen=false;passageIssue='';}
 say(n,g.pass?'A 与 B 的写法、发声位和谱面都通过本题。':g.complete?'检查到未满足的分配或手位条件。':'还有谱槽的方式或四名演奏员分工未写完。');
 const lines=g.takes.flatMap(t=>t.slots.flatMap(s=>{
  const base=takeLabel[t.id]+' 槽 '+(s.index+1)+'：';
  if(s.pass)return [base+(s.method==='blocked'?'本手位不写双音；不会编造实际声音。':'上、下声部的真实分工都符合要求。')];
  const bad=s.players.filter(p=>p.physical===false);
  const problem=bad.length?bad.map(p=>p.label+'：'+cause[p.reason]).join('；'):s.method==='blocked'&&!s.blockedPass?
    '检查这对音在限定手位能否实际分到相邻两根弦。':s.method==='divisi'&&!s.balancePass?
    '检查是否真正形成两人上、两人下。':!s.methodPass?'再按谱槽要求比较双音尝试和分奏。':'检查每名演奏员的分工、是否覆盖两行和合理的发声数量。';
  return [base+problem+'。'];
 }));
 $('feedback').replaceChildren(...lines.map(line=>{const li=document.createElement('li');li.textContent=line;return li;}));refresh();
}
function reflectPassage(){
 const roles=sourceCheck?sourceHandoffRoles(id,draft,sourceCheck):null;
 if(!roles)passageOpen=false;
 const staged=Boolean(roles&&passageOpen),section=$('passage'),list=$('passage-roles');
 put(section,'state',passageSending?'sending':passageIssue?'unavailable':staged?'staged':roles?'ready':'locked');
 $('passage-preview').setAttribute('aria-expanded',String(staged));list.hidden=!staged;
 $('passage-send').hidden=!staged;$('passage-send').disabled=passageSending;$('passage-cancel').hidden=!staged;
 const key=staged?roles.join(' '):'';
 if(key!==shownRoles){
  shownRoles=key;list.replaceChildren(...(staged?roles:[]).map((role,i)=>{
   const p=study.players[i],n=document.createElement('li');put(n,'player',p.id);put(n,'role',role);
   say(n,p.label+'：'+(role==='low'?'下声部':'上声部'));return n;
  }));
 }
 const msg=passageIssue||(passageSending?'正在通过本标签页交接，请稍候。':
  staged?'这是已写入的 B 第一谱槽分工。按下方按钮才离开；下一室还须明确选择应用。':
  roles?'当前导练已核对通过。可查看四把椅子的交接预览。':
  '请先核对并通过当前导练；不带草稿的普通入口随时可用。');
 say($('passage-status'),msg);
}
function focusPassage(){
 const status=$('passage-status');status.focus({preventScroll:true});status.scrollIntoView({block:'nearest'});
}
function openPassage(){
 passageIssue='';passageOpen=Boolean(sourceHandoffRoles(id,draft,sourceCheck));
 reflectPassage();draw();focusPassage();
}
function sendPassage(event){
 if(!event.isTrusted||passageSending||!passageOpen||!sourceCheck)return;
 if(!sourceHandoffRoles(id,draft,sourceCheck)){passageOpen=false;refresh();focusPassage();return;}
 let raw,stored=false;
 try{
  const bytes=globalThis.crypto.getRandomValues(new Uint8Array(16));
  const token=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join(''),hash=handoffHash(token);
  raw=createHandoffTicket(id,draft,sourceCheck,token,Date.now());
  if(!raw||!hash)throw new Error('Invalid chair handoff');
  const storage=window.sessionStorage;
  storage.setItem(CHAIR_HANDOFF_KEY,raw);stored=true;
  if(storage.getItem(CHAIR_HANDOFF_KEY)!==raw)throw new Error('Chair handoff write was not observed');
  passageIssue='';passageSending=true;
  stop('试听已停止；带座位分工去归齐排练台。');
  window.location.assign(new URL('./violin-unison-handoff.html'+hash,window.location.href).href);
 }catch{
  if(stored)try{
   // Do not remove a different record if the current document lost ownership.
   if(sessionStorage.getItem(CHAIR_HANDOFF_KEY)===raw)sessionStorage.removeItem(CHAIR_HANDOFF_KEY);
  }catch{}
  passageSending=false;passageIssue='无法在本标签页交接。原草稿仍在；可重试，或使用不带草稿的普通入口。';refresh();focusPassage();
 }
}
$('passage-preview').addEventListener('click',e=>{if(e.isTrusted)openPassage();});
$('passage-send').addEventListener('click',sendPassage);
$('passage-direct').addEventListener('click',e=>{
 if(e.isTrusted&&!e.defaultPrevented&&e.button===0&&!(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey))
  stop('试听已停止；不带草稿去归齐排练台。');
});
$('passage-cancel').addEventListener('click',()=>{
 passageOpen=false;passageIssue='';reflectPassage();draw();$('passage-preview').focus({preventScroll:true});
});
// BFCache may restore the room, but never an already-confirmed outbound preview.
window.addEventListener('pageshow',()=>{
 if(!passageSending)return;
 passageSending=false;passageOpen=false;passageIssue='';reflectPassage();draw();
});
function returnControls(){
 ($('commit-player').disabled?$('player'):$('commit-player')).focus({preventScroll:true});$('controls').scrollIntoView({block:'nearest'});
}
$('take').addEventListener('change',e=>chooseTake(e.currentTarget.value));
$('slot').addEventListener('change',e=>chooseSlot(Number(e.currentTarget.value)));
$('player').addEventListener('change',e=>choosePlayer(e.currentTarget.value));$('assignment').addEventListener('change',e=>chooseAssignment(e.currentTarget.value||null));
$('method').addEventListener('change',e=>{pendingMethod=e.currentTarget.value||null;refresh();});
$('commit-player').addEventListener('click',()=>{if(pendingAssignment&&!$('commit-player').disabled)modify('assign',pendingAssignment);});
$('clear-player').addEventListener('click',()=>modify('assign',null));$('commit-method').addEventListener('click',()=>{if(pendingMethod)modify('method',pendingMethod);});
$('guide').addEventListener('click',()=>nextCase('guide'));$('transfer').addEventListener('click',()=>{if(unlocked)nextCase('transfer');});
$('reference').addEventListener('click',()=>play('fixed','reference'));
$('play-a').addEventListener('click',()=>play('a','whole'));$('play-b').addEventListener('click',()=>play('b','whole'));
$('play-player').addEventListener('click',()=>play(take,'player'));$('play-desk').addEventListener('click',()=>play(take,'desk'));
$('stop').addEventListener('click',()=>stop('已停止试听。不会自动重新播放。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已解除静音，需主动试听。'));
$('reset').addEventListener('click',()=>{stop();draft=draftByStudy[id]=emptyDraft(id);readInputs();clearGrade();refresh();say($('audio'),'本题草稿已清空。');});
$('check').addEventListener('click',check);$('return-controls').addEventListener('click',e=>{e.preventDefault();returnControls();});
function under(e){
 if(!fit)return null;
 const r=canvas.getBoundingClientRect();return hitViolinDivisi(fit,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 portalTap=null;
 const t=e.isPrimary&&e.button===0?under(e):null;
 pointer=t?{id:e.pointerId,t,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 const a=pointer,t=under(e);pointer=null;
 if(!a||a.id!==e.pointerId||t?.kind!==a.t.kind||t.value!==a.t.value||Math.hypot(e.clientX-a.x,e.clientY-a.y)>=13)return;
 if(t.kind!=='portal'){choose(t);return;}
 // Wait for the real compatibility click to target the canvas before scrolling.
 // Changing page position on touch pointerup can retarget the following click to
 // unrelated controls (including Play) at the old viewport coordinates.
 if(e.isTrusted)portalTap={x:e.clientX,y:e.clientY,at:performance.now()};
});
canvas.addEventListener('click',e=>{
 const tap=portalTap;portalTap=null;
 if(!tap||!e.isTrusted||e.detail<1||performance.now()-tap.at>900||
    Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>=13||under(e)?.kind!=='portal')return;
 e.preventDefault();openPassage();
});
canvas.addEventListener('pointercancel',()=>{portalTap=null;});
for(const ev of ['pointercancel','pointerleave','blur'])canvas.addEventListener(ev,()=>{pointer=null;});
canvas.addEventListener('keydown',e=>{
 if(!fit)return;
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
  e.preventDefault();const opts=e.key==='ArrowDown'||e.key==='ArrowUp'?fit.players:fit.roles;
  const offset=e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1,i=opts.findIndex(t=>t.kind===focus?.kind&&t.value===focus?.value);
  focus=opts[i<0?(offset>0?0:opts.length-1):(i+offset+opts.length)%opts.length];draw();
 }else if(e.key==='PageUp'||e.key==='PageDown'){
  e.preventDefault();chooseSlot(e.key==='PageUp'?0:1);
 }else if(e.key==='Home'&&e.isTrusted){
  e.preventDefault();focus=fit.portal;draw();
 }else if(e.key==='Enter'){
  e.preventDefault();
  if(focus?.kind==='portal'){if(e.isTrusted)choose(focus);return;}
  if(focus)choose(focus);returnControls();
 }
});
window.addEventListener('resize',draw,{passive:true});if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(canvas);
forced.addEventListener?.('change',useCanvas);reduced.addEventListener?.('change',useCanvas);
$('stage-quality').addEventListener('click',event=>{
 if(!event.isTrusted||!stageInPage||!ctx||forced.matches||reduced.matches)return;
 simpleStage=canvas.dataset.stageRenderer==='webgl2';
 depthIssue='';disposeDepth();draw();
});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){if(playing!==null)stop('切到后台，试听停止。');}
 else if(stageInPage)useCanvas();
});
window.addEventListener('pagehide',()=>{stageInPage=false;disposeDepth();stop();});
window.addEventListener('pageshow',()=>{if(!stageInPage){stageInPage=true;useCanvas();}});
for(const a of document.querySelectorAll('.vdi-nav a'))a.addEventListener('click',()=>stop());
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&playing&&!e.defaultPrevented&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.isComposing)stop('已停止试听。');});
readInputs();useCanvas();refresh();
