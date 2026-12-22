import {BRIEFS,BLOCKS,CARRIERS,SUPPORT,DECISIONS,BAR,END,freshDraft,whole,excerpts,grade,seconds} from './large-form-rehearsal-model.js';
import {playScore} from './large-form-rehearsal-audio.js';
import {mountForm} from './large-form-rehearsal-scene.js';
import {largeFormDraftKey,encodeLargeFormDraft,decodeLargeFormDraft} from './large-form-draft-archive.js';

const $=id=>document.getElementById(id),audio=$('lf-audio'),clock=$('lf-clock'),clockText=document.createTextNode('');
clock.append(clockText);
let brief=BRIEFS.guide,draft=freshDraft(),selected={v:'a',block:0},heard=[false,false],answers=['',''],wholeMarks={a:false,b:false};
let unlocked=false,scene=null,ctx=null,active=null,raf=null,epoch=0,revision=0,loading=false,cursor='';
let cleanArchive=null,pendingArchive=null;
const pairs=[];
function msg(state,text){audio.dataset.state=state;audio.textContent=text;}
function setClock(s){if(clockText.data!==s)clockText.data=s;}
function proof(state,text){const t=$('lf-result');t.dataset.state=state;t.textContent=text;}
function redraw(play=active?.cursor??null){scene?.render({brief,draft,selected,active:play});}
function options(el,items){
 el.replaceChildren(...items.map(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;return o;}));
}
function choose(v,block){
 selected={v,block};$('lf-version').value=v;$('lf-block').value=String(block);
 for(const k of ['carrier','density','support','octave'])$('lf-'+k).value=String(draft[v][block][k]);
 $('lf-edit-label').textContent='当前编辑 '+v.toUpperCase()+' · '+(block*4+1)+'–'+(block*4+4)+' 小节。修改后需重新试听两个对照。';
 redraw();
}
function refresh(){
 pairs.forEach((x,i)=>{
  x.answer.disabled=!heard[i];x.answer.value=answers[i];
  x.status.textContent=heard[i]?'本版本的 A / B 对照已完整播放。':'尚未完成本版本的对照。';
 });
 $('lf-wholes').textContent='全曲试听：A '+(wholeMarks.a?'已听完':'可试听')+' / B '+(wholeMarks.b?'已听完':'可试听')+'。';
}
function dismiss(){
 revision++;heard=[false,false];answers=['',''];wholeMarks={a:false,b:false};
 $('lf-receipt').replaceChildren();proof('ready','');refresh();
}
function archiveStatus(state,text){
 const label=$('lf-draft-status');label.dataset.state=state;label.textContent=text;
}
function closeArchiveConfirmation(returnFocus=false){
 const box=$('lf-draft-confirmation');
 const wasOpen=!box.hidden;
 pendingArchive=null;
 box.hidden=true;
 if(wasOpen&&returnFocus)$('lf-draft-load').focus();
}
function saveArchive(){
 closeArchiveConfirmation();
 const payload=encodeLargeFormDraft(brief.id,draft);
 if(payload===null){archiveStatus('invalid','当前配器不是可保存的草稿。旧档未被改动。');return;}
 try{window.localStorage.setItem(largeFormDraftKey(brief.id),payload);}
 catch{archiveStatus('unavailable','这个浏览器无法写入本地草稿。当前配器仍在本页。');return;}
 cleanArchive=payload;
 archiveStatus('saved','已保存本题的 A/B 配器。试听、答案和回执未保存。');
}
function restoreArchive(confirm=false){
 let raw;
 try{raw=window.localStorage.getItem(largeFormDraftKey(brief.id));}
 catch{
  closeArchiveConfirmation(true);
  archiveStatus('unavailable','这个浏览器无法读取本地草稿。当前配器未改动。');return;
 }
 if(raw===null){
  closeArchiveConfirmation(true);
  archiveStatus('missing','本题还没有本地草稿。当前配器未改动。');return;
 }
 const stored=decodeLargeFormDraft(brief.id,raw);
 if(stored===null){
  closeArchiveConfirmation(true);
  archiveStatus('invalid','本地草稿内容不符或属于不同题目。当前配器未改动。');return;
 }
 if(confirm&&(!pendingArchive||pendingArchive.caseId!==brief.id||pendingArchive.raw!==raw||
             pendingArchive.live!==encodeLargeFormDraft(brief.id,draft))){
  closeArchiveConfirmation(true);
  archiveStatus('changed','待恢复的草稿或当前配器已变化。请重新发起恢复。');return;
 }
 const current=encodeLargeFormDraft(brief.id,draft),next=encodeLargeFormDraft(brief.id,stored);
 if(!confirm&&current!==cleanArchive&&current!==next){
  pendingArchive={caseId:brief.id,raw,live:current};
  $('lf-draft-confirmation').hidden=false;
  archiveStatus('confirm','当前配器有未保存修改，尚未恢复本地草稿。');
  $('lf-draft-cancel').focus();
  return;
 }
 closeArchiveConfirmation(true);
 stop('已恢复配器。请重新试听 A/B，再核验本次决定。');
 draft=stored;cleanArchive=next;
 dismiss();
 choose(selected.v,selected.block);
 archiveStatus('restored','已恢复本题的 A/B 配器。需要重新试听与作答，原回执未恢复。');
}
function cancelArchive(){
 closeArchiveConfirmation(true);
 archiveStatus('idle','已保留当前配器，没有载入本地草稿。');
}
function stop(reason='已停止，本次未完成的试听不留证据。',finish=false){
 epoch++;loading=false;
 if(raf!==null){cancelAnimationFrame(raf);raf=null;}
 const latest=active;active=null;
 if(latest){
  latest.player.stop();
  if(finish&&latest.revision===revision){
   if(latest.kind==='pair')heard[latest.i]=true;else wholeMarks[latest.v]=true;
  }
 }
 setClock(finish?'本次已完整播放。':'');redraw();refresh();
 msg(finish?'complete':'idle',reason);
}
function tick(token){
 if(token!==epoch||!active||document.hidden)return;
 const now=ctx.currentTime,a=active;
 if(now>=a.player.end){stop(a.kind==='pair'?'A 与 B 都已完整播放。':'全曲 '+a.v.toUpperCase()+' 已完整播放。',true);return;}
 const transportTick=Math.max(0,Math.floor((now-a.player.anchor)/seconds(brief,1)));
 const side=a.kind==='whole'?a.v:transportTick<BAR?'a':transportTick<BAR+2?null:'b';
 const bar=a.kind==='whole'?Math.floor(transportTick/BAR):brief.windows[a.i].bar;
 const key=[side,bar].join(':');
 if(cursor!==key){cursor=key;a.cursor=side?{v:side,bar}:null;redraw(a.cursor);setClock(side?side.toUpperCase()+' · 第 '+(bar+1)+' 小节':'A / B 间的静默标记');}
 raf=requestAnimationFrame(()=>tick(token));
}
async function listen(kind,index){
 stop();
 const token=epoch,stamp=revision,c=brief;
 if(kind==='pair'){heard[index]=false;answers[index]='';proof('ready','');$('lf-receipt').replaceChildren();refresh();}
 loading=true;msg('loading','正在启用本地试听。');
 try{
  const C=window.AudioContext||window.webkitAudioContext;
  if(!C)throw Error('Web Audio unavailable');
  ctx??=new C();
  await ctx.resume();
  if(token!==epoch||document.hidden||stamp!==revision||c!==brief)return;
  if(ctx.state!=='running')throw Error('audio blocked');
  const plan=kind==='pair'?excerpts(c,draft,index):whole(c,draft,index);
  const player=playScore(ctx,c,plan);
  active={kind,player,revision:stamp,...(kind==='pair'?{i:index}:{v:index})};
  loading=false;cursor='';msg('playing',kind==='pair'?'正在播放指定小节 A → B。':'正在正常速度播放全曲 '+index.toUpperCase()+'。');
  tick(token);
 }catch{if(token===epoch)stop('本地试听不可用，未登记听辨证据。');}
}
function makePairs(){
 pairs.length=0;
 $('lf-pairs').replaceChildren(...brief.windows.map((w,i)=>{
  const section=document.createElement('div');section.className='lf-pair';
  const title=document.createElement('h3');title.textContent=(i+1)+' · 第 '+(w.bar+1)+' 小节';
  const hint=document.createElement('p');hint.className='lf-small';hint.textContent=w.hint;
  const listenButton=document.createElement('button');listenButton.type='button';listenButton.dataset.pair=String(i);listenButton.textContent='听该小节 A → B';
  listenButton.addEventListener('click',()=>listen('pair',i));
  const label=document.createElement('label');label.textContent='这一次你实际听到什么？';
  const answer=document.createElement('select');answer.id='lf-answer-'+i;label.append(answer);
  options(answer,[['','请选择'],...DECISIONS[w.target==='density'?'density':'color']]);
  answer.addEventListener('change',()=>{if(heard[i]){answers[i]=answer.value;proof('ready','');$('lf-receipt').replaceChildren();}});
  const status=document.createElement('p');status.className='lf-small';status.id='lf-pair-status-'+i;
  pairs.push({answer,status});section.append(title,hint,listenButton,label,status);return section;
 }));
}
function enter(id){
 if(id==='transfer'&&!unlocked)return;
 stop();brief=BRIEFS[id];draft=freshDraft();selected={v:'a',block:0};
 $('lf-stage-title').textContent=brief.name;
 for(const b of document.querySelectorAll('[data-case]'))b.setAttribute('aria-pressed',String(b.dataset.case===id));
 $('lf-anchor').textContent='开头身份在第 '+(brief.returnBar+1)+' 小节重现；末两小节保持属→主的根音与全段长度。金色框标出其余固定位置。';
 $('lf-harmony').replaceChildren(...brief.harmony.map((h,i)=>{
  const li=document.createElement('li');li.textContent=(i+1)+' · '+h.key;if(brief.anchor.includes(i))li.dataset.anchor='true';return li;
 }));
 cleanArchive=encodeLargeFormDraft(brief.id,draft);
 closeArchiveConfirmation();
 archiveStatus('idle','草稿不会自动保存或恢复。');
 makePairs();dismiss();choose('a',0);msg('idle','等待试听。');
}
scene=mountForm($('lf-scene'),choose);if(!scene)$('lf-fallback').hidden=false;
options($('lf-block'),BLOCKS.map((b,i)=>[i,b+' · '+(i*4+1)+'–'+(i*4+4)]));
options($('lf-carrier'),Object.entries(CARRIERS).map(([id,v])=>[id,v.name]));
options($('lf-support'),Object.entries(SUPPORT).map(([id,v])=>[id,v.name]));
$('lf-version').addEventListener('change',()=>choose($('lf-version').value,selected.block));
$('lf-block').addEventListener('change',()=>choose(selected.v,Number($('lf-block').value)));
for(const k of ['carrier','density','support','octave'])$('lf-'+k).addEventListener('change',()=>{
 if(active||loading)stop('设置已改，旧试听停止。');
 draft[selected.v][selected.block][k]=k==='octave'?Number($('lf-'+k).value):$('lf-'+k).value;
 closeArchiveConfirmation();
 archiveStatus('idle','当前配器已编辑，除非点保存，否则不会写入草稿匣。');
 dismiss();redraw();
});
$('lf-draft-save').addEventListener('click',saveArchive);
$('lf-draft-load').addEventListener('click',()=>restoreArchive());
$('lf-draft-confirm').addEventListener('click',()=>{if(pendingArchive)restoreArchive(true);});
$('lf-draft-cancel').addEventListener('click',cancelArchive);
$('lf-draft-confirmation').addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();cancelArchive();}});
for(const b of document.querySelectorAll('[data-case]'))b.addEventListener('click',()=>enter(b.dataset.case));
for(const b of document.querySelectorAll('[data-whole]'))b.addEventListener('click',()=>listen('whole',b.dataset.whole));
$('lf-stop').addEventListener('click',()=>stop());
$('lf-check').addEventListener('click',()=>{
 const r=grade(brief,draft,heard,answers);
 proof(r.pass?'pass':'retry',r.pass?'通过：两部十六小节的旋律身份及锚点相同，两处对照关已核验。':'仍有不符条件。请先核验实音和声部，再复查具体小节的 A/B。');
 const details=[(r.identity?'通过':'重查')+'：A 与 B 的旋律实音、起音和时值相同。',
  (r.anchors?'通过':'重查')+'：16 个小节、固定根音和包络边界。',
  ...r.windows.map(w=>'第 '+(w.bar+1)+' 小节：'+(!w.contrast?'配器对照不符合工单。':!w.heard?'尚未完整听过当前版本。':!w.decision?'听辨判断与实际事件不符。':'实际配器、试听和判断一致。'))];
 $('lf-receipt').replaceChildren(...details.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
 if(r.pass&&brief.id==='guide'){
  unlocked=true;document.querySelector('[data-case=transfer]').disabled=false;
 }
});
function leave(){stop('离开页面，试听已取消。');if(ctx&&ctx.state!=='closed')void ctx.suspend().catch(()=>{});}
window.addEventListener('pagehide',leave);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
enter('guide');
