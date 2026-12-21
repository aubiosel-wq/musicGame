import {
 createDiminishedDraft,getDiminishedCase,getDiminishedPlan,gradeDiminishedDraft,updateDiminishedDraft,
} from './diminished-voice-route-model.js';
import {createDiminishedTransport} from './diminished-voice-route-audio.js';
import {diminishedHit,diminishedStops,paintDiminished} from './diminished-voice-route-scene.js';

const $=name=>document.getElementById('dvr-'+name);
const make=(tag,text='')=>{const node=document.createElement(tag);node.textContent=text;return node;};
const set=(name,text)=>{if($(name).textContent!==text)$(name).textContent=text;};
const caseIds=['guide','transfer'], contextIds=['common','applied'];
const rounds=new Map(caseIds.flatMap(c=>contextIds.map(k=>[c+':'+k,{draft:createDiminishedDraft(c,k),grade:null}])));
const canvas=$('canvas'), forced=matchMedia('(forced-colors: active)');
let ctx=null, caseId='guide', contextId='common', voice='low', pendingPitch='',pendingJoin='';
try {ctx=canvas.getContext('2d');} catch {}
let epoch=0,audioState='idle',audioKind='',owner=null;
const audio=createDiminishedTransport(()=>stopAudio('声音时钟中断，未记为自然播完。'));
const meta=()=>getDiminishedCase(caseId);
const round=()=>rounds.get(caseId+':'+contextId);
const written=()=>round().draft;
const activeSpec=()=>meta().voices.find(v=>v.id===voice);
const state=()=>gradeDiminishedDraft(written());
const active=()=>audioState==='loading'||audioState==='playing';
const joinText=value=>value==='hold'?'持续':value==='attack'?'新起音':'未写';

function updateAudio(s,k,message){
 audioState=s;audioKind=k;
 const node=$('audio');node.dataset.state=s;node.dataset.kind=k;
 set('audio',message);
 $('reference').setAttribute('aria-pressed',String(active()&&k==='center'));
 $('draft').setAttribute('aria-pressed',String(active()&&k==='draft'));
 $('draft').disabled=!state().playable;
 $('stop').disabled=!active();
}
function stopAudio(message='试听已停止，未记为自然播完。',restore=false){
 const wasActive=active(), previous=owner;
 ++epoch; audio.stop();owner=null;
 if(restore&&document.activeElement===$('stop')&&previous?.isConnected&&!previous.disabled)
  previous.focus({preventScroll:true});
 if(wasActive)updateAudio('stopped',audioKind,message);
}
function invalidateAudio(){
 const wasActive=active();
 stopAudio('草稿或工单已切换，已停止旧试听。');
 if(!wasActive)updateAudio('idle','','主动按下试听才播放声音。');
}
async function play(kind,button){
 const plan=getDiminishedPlan(caseId,contextId,kind,written());
 if(!plan)return;
 const token=++epoch;
 audio.stop();owner=button;
 updateAudio('loading',kind,'正在准备合成试听…');
 try{
  const info=await audio.play(plan,()=>{
   if(token!==epoch)return;
   if(document.activeElement===$('stop')&&button.isConnected&&!button.disabled)button.focus({preventScroll:true});
   owner=null;updateAudio('complete',kind,kind==='center'
    ?'相同的中间和弦已自然播完，未播放任何终点。'
    :'这一版草稿已自然播完。试听不计作作答。');
  });
  if(token!==epoch||!info)return;
  updateAudio('playing',kind,kind==='center'
   ?'试听相同的中间和弦，尚无终点。'
   :'正在试听当前已写入的声部及接缝。');
 }catch{
  if(token!==epoch)return;
  audio.stop();owner=null;
  updateAudio('unavailable',kind,'此环境无法启用音频。可以继续用读谱表核对，不算试听。');
 }
}

function option(select,choices,blank,signature){
 if(select.dataset.signature===signature)return;
 select.dataset.signature=signature;
 select.replaceChildren(...[{id:'',label:blank},...choices].map(({id,label})=>{
  const item=make('option',label);item.value=id;return item;
 }));
}
function targets(){
 const values=written().route;
 return Object.fromEntries(meta().voices.map(v=>[v.id,v.choices.find(p=>p.id===values[v.id])??null]));
}
function draw(){
 if(!ctx||canvas.hidden)return;
 const width=canvas.clientWidth,height=canvas.clientHeight;
 if(!(width>0&&height>0))return;
 const ratio=Math.max(1,Math.min(2,globalThis.devicePixelRatio||1)),w=Math.round(width*ratio),h=Math.round(height*ratio);
 if(canvas.width!==w)canvas.width=w;
 if(canvas.height!==h)canvas.height=h;
 paintDiminished(ctx,w,h,{voices:meta().voices,voice,targets:targets(),continuity:written().continuity});
}
function present(){
 const fallback=!ctx||forced.matches;
 canvas.hidden=fallback;$('fallback').hidden=!fallback;
 if(!fallback)draw();
}
function renderRows(){
 const d=written(),t=targets();
 $('rows').replaceChildren(...meta().voices.map(spec=>{
  const item=make('li'),target=t[spec.id];
  item.dataset.voice=spec.id;item.dataset.pitch=target?.id??'';
  if(spec.id===voice)item.setAttribute('aria-current','true');
  const name=make('strong',spec.label+' · '+spec.center.name+' → '+(target?.name??'未写'));
  const delta=target?target.midi-spec.center.midi:null;
  let motion=delta===null?'尚未写入目标音':delta===0?'保持同一实音':(delta>0?'上行 ':'下行 ')+Math.abs(delta)+' 半音';
  if(spec.id==='high')motion+='；接缝：'+joinText(d.continuity);
  item.append(name,make('span',motion));return item;
 }));
}
function renderGrade(){
 const g=round().grade,node=$('result'),feedback=$('feedback');
 if(!g){
  delete node.dataset.state;delete node.dataset.pass;
  set('result','');feedback.hidden=true;feedback.replaceChildren();return;
 }
 node.dataset.state=g.pass?'pass':g.complete?'revise':'incomplete';
 node.dataset.pass=String(g.pass);
 set('result',g.pass?'通过：四个声部的去向和最高声部的接缝均符合这张工单。'
  :g.complete?'还需要修订：分别核对目标音和最高声部的接缝。'
  :'先明确写下四个目标音和最高声部的接缝。');
 feedback.hidden=!g.complete;
 feedback.replaceChildren(...(g.complete?[
  ...meta().voices.map(s=>make('li',s.label+'去向：'+(g.pitches[s.id]?'符合工单。':'请核对目标和弦与本声部的音区。'))),
  make('li','最高声部接缝：'+(g.continuity?'符合。':g.playable?
   '实音是否相同与是否重新起音，需要分别核对。':'目标音改变，无法把上一个实音持续到新音。')),
 ]:[]));
}
function screen({caseChanged=false}={}){
 const model=meta(),spec=activeSpec(),d=written(),m=$('main'),g=state();
 m.dataset.case=caseId;m.dataset.context=contextId;m.dataset.voice=voice;m.dataset.continuity=d.continuity??'';
 canvas.dataset.voice=voice;
 for(const c of caseIds)$(c).setAttribute('aria-pressed',String(c===caseId));
 if(caseChanged){
  set('case-note',model.title+' · '+model.bpm+' BPM');
  $('guide-note').hidden=caseId!=='guide';
  $('contexts').replaceChildren(...model.contexts.map(c=>{
   const b=make('button',c.label);b.type='button';b.id='dvr-'+c.id;
   b.addEventListener('click',()=>chooseContext(c.id));return b;
  }));
  $('voices').replaceChildren(...model.voices.map(v=>{
   const b=make('button',v.label),p=diminishedStops.find(s=>s.voice===v.id);
   b.type='button';b.id='dvr-voice-'+v.id;b.dataset.voice=v.id;b.dataset.x=String(p.x);b.dataset.y=String(p.y);
   b.addEventListener('click',()=>chooseVoice(v.id));return b;
  }));
  option($('join'),model.continuities,'选择最高声部的接缝','join:'+caseId);
 }
 for(const c of contextIds)$(c).setAttribute('aria-pressed',String(c===contextId));
 set('brief',model.contexts.find(c=>c.id===contextId).brief);
 for(const v of model.voices)$('voice-'+v.id).setAttribute('aria-pressed',String(v.id===voice));
 option($('destination'),spec.choices.map(p=>({id:p.id,label:p.name})),'选择目标实音',caseId+':'+voice);
 $('destination').value=pendingPitch;$('join').value=pendingJoin;
 $('assign').disabled=!pendingPitch;$('join-assign').disabled=!pendingJoin;
 $('draft').disabled=!g.playable;
 $('draft').title=g.complete&&!g.playable?'最高实音已改变，不能跨接。':'';
 const reason=$('draft-reason');
 reason.textContent=g.complete&&!g.playable?'草稿无法持续播放：最高实音已改变，不能用持续连接两个不同的音。':'';
 reason.hidden=!reason.textContent;
 renderRows();renderGrade();draw();
}
function chooseVoice(next){
 if(next===voice)return;
 voice=next;pendingPitch=written().route[voice]??'';
 set('action','已预选'+activeSpec().label+'；没有写音或开始播放。');
 screen();
}
function loadRound(){
 voice='low';pendingPitch=written().route[voice]??'';pendingJoin=written().continuity??'';
}
function chooseCase(next){
 if(next===caseId)return;
 invalidateAudio();caseId=next;contextId=meta().contexts[0].id;loadRound();
 set('action','切换练习卷。各卷各工单的草稿互不写入。');
 screen({caseChanged:true});
}
function chooseContext(next){
 if(next===contextId)return;
 invalidateAudio();contextId=next;loadRound();
 set('action','切换工单。中间的实音不变，不会自动播放。');
 screen();
}
for(const id of caseIds)$(id).addEventListener('click',()=>chooseCase(id));
canvas.addEventListener('click',event=>{
 const box=canvas.getBoundingClientRect();
 const pick=diminishedHit((event.clientX-box.left)/box.width,(event.clientY-box.top)/box.height,box.width,box.height);
 if(pick)chooseVoice(pick);
});
$('destination').addEventListener('change',()=>{
 pendingPitch=$('destination').value;set('action','已经预选目标音。按「写入此声部」才改动草稿。');screen();
});
$('join').addEventListener('change',()=>{
 pendingJoin=$('join').value;set('action','已经预选接缝。按「写入接缝方式」才改动草稿。');screen();
});
function write(action,message){
 const old=written(),next=updateDiminishedDraft(old,action);
 if(!next)return;
 if(next!==old){invalidateAudio();round().draft=next;round().grade=null;}
 set('action',message);screen();
}
$('assign').addEventListener('click',()=>{
 const selected=activeSpec().choices.find(p=>p.id===pendingPitch);
 if(selected)write({field:'pitch',voice,value:selected.id},'已写入'+activeSpec().label+' → '+selected.name+'。');
});
$('join-assign').addEventListener('click',()=>{
 if(pendingJoin)write({field:'continuity',value:pendingJoin},'已写入最高声部接缝：'+joinText(pendingJoin)+'。');
});
$('check').addEventListener('click',()=>{
 // Test only written draft. No audio status is used to approve a solution.
 const changed=['pitch','join'].some(k=>k==='pitch'?!!pendingPitch&&pendingPitch!==written().route[voice]:
  !!pendingJoin&&pendingJoin!==written().continuity);
 if(changed){
  set('action','预选尚未写入。核对只读取已经写在轨道上的草稿。');
 }
 round().grade=state();renderGrade();
});
$('reset').addEventListener('click',()=>{
 invalidateAudio();rounds.set(caseId+':'+contextId,{draft:createDiminishedDraft(caseId,contextId),grade:null});
 loadRound();set('action','已清空当前工单，其他工单不变。');screen();
});
$('reference').addEventListener('click',e=>void play('center',e.currentTarget));
$('draft').addEventListener('click',e=>void play('draft',e.currentTarget));
$('stop').addEventListener('click',()=>stopAudio(undefined,true));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active())stopAudio(undefined,true);});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAudio('离开前台，试听中止。');});
globalThis.addEventListener('pagehide',()=>stopAudio('已离开教室，试听中止。'));
forced.addEventListener?.('change',present);
screen({caseChanged:true});
present();
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(draw).observe(canvas);
