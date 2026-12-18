import {mountRoomReceipt} from './practice-receipt-ui.js';
import {CASES,publicMeta,newDraft,put,grade,auditionPlan,notationEvidence} from './balinese-three-tone-interlock-model.js';
import {mountInterlock,printedInterlockDraft} from './balinese-three-tone-interlock-scene.js';
import {interlockAudio} from './balinese-three-tone-interlock-audio.js';

const $=id=>document.getElementById('bti-'+id),make=(tag,t)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;return e;};
const text=(id,t)=>{const a=$(id);if(a.textContent!==t)a.textContent=t;};
const forced=matchMedia('(forced-colors: active)'),audio=interlockAudio();
const partText={full:'合听',composite:'三音交织',lower:'固定下声',A:'我的 A 架',B:'我的 B 架'};
const receipt=mountRoomReceipt({room:'balinese-three-tone-interlock',button:$('receipt-save'),status:$('receipt-status')});
const heard=new Set(),notesShown=new Set();
try{for(const k of ['guide','transfer'])if(sessionStorage.getItem('bti-notation:'+k)==='yes')notesShown.add(k);}catch{/* local page evidence only */}
let id='guide',score,meta,draft,key={voice:'A',tick:0,pitch:null},route='full',tool='notes',showNotes=false,
 stage=null,away=false,restore=0,unlocked=false,active=false,owner=null,epoch=0,lastDraw=null;
const opt=(v,t)=>{const a=make('option',t);a.value=v;return a;};
function picked(){return draft.rows.find(n=>n.voice===key.voice&&n.tick===key.tick);}
function say(message){text('state',message);}
function reflect(){
 for(const t of ['notes','cue','landing'])$('tool-'+t).setAttribute('aria-pressed',String(tool===t));
 $('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));$('transfer').disabled=!unlocked;
 $('voice').value=key.voice;$('tick').value=String(key.tick);$('pitch').value=key.pitch??'';$('part').value=route;
 $('cue').value=draft.witness.cue==null?'':String(draft.witness.cue);
 $('landing').value=draft.witness.landing==null?'':String(draft.witness.landing);
 $('commit').disabled=!key.pitch;$('remove').disabled=!picked();
 $('notation-toggle').setAttribute('aria-expanded',String(showNotes));$('notation-panel').hidden=!showNotes;
 $('play-reference').disabled=route==='A'||route==='B';
 text('selection','第 '+(key.tick+1)+' 格 · '+key.voice+' 架 · '+(key.pitch??'尚未选音')+'。浏览不会写入。');
 if(lastDraw!==draft){
  const f=printedInterlockDraft(meta,draft);
  $('draft-score').replaceChildren(f.svg);
  $('draft-text').replaceChildren(...f.description.map(t=>make('li',t)));
  const summary=['A','B'].map(v=>make('li',v+' 架已写 '+draft.rows.filter(n=>n.voice===v).length+' 次实际击音。'));
  $('rows').replaceChildren(...summary);
  lastDraw=draft;
 }
 if(!away)stage?.render({meta,draft,selection:{...key},tool});
}
function clearGrade(){receipt.reset();text('result','');delete $('result').dataset.pass;$('errors').replaceChildren();}
function stop(message='',focus=false){
 epoch++;audio.stop();active=false;
 if(focus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;if(message)text('audio',message);
}
function build(){
 score=CASES[id];meta=publicMeta(score);draft=newDraft(score);key={voice:'A',tick:0,pitch:null};route='full';tool='notes';showNotes=false;heard.clear();
 text('title',meta.title);text('brief',id==='guide'?'对照这段原创交织与固定下声，写出两个真实的演奏声部。两架都可接中音；哪些时间格留空由这份练习决定。':'整体网格、三个练习音与下声入口均已改变。不把上一轮的音符或所有实音都硬塞进两架。');
 for(const n of ['tick','cue','landing']){
  const e=$(n);e.replaceChildren(...(n==='tick'?[]:[opt('','尚未选择')]),...Array.from({length:meta.tickCount},(_,i)=>opt(String(i),'第 '+(i+1)+' 格')));
 }
 $('pitch').replaceChildren(opt('','选择练习音'),...meta.pitches.map(n=>opt(n.id,n.label)));
 $('notation-data').replaceChildren();clearGrade();reflect();
}
function change(k,v){
 if(active)stop('改变了当前选择，不自动播放。');
 key={...key,[k]:v};
 if(k==='voice'||k==='tick')key.pitch=picked()?.pitch??null;
 reflect();
}
function updated(next,notice,musical=true){
 if(musical&&active)stop('修改了草稿，停止旧试听。');
 draft=next;
 if(musical){heard.delete('draft:composite');heard.delete('draft:full');}
 clearGrade();say(notice);reflect();
}
function witness(point,tick){
 updated(put(score,draft,{kind:'witness',point,tick}),'记录时间格，不会移动或写入任何音。',false);
}
$('voice').addEventListener('change',e=>change('voice',e.currentTarget.value));
$('tick').addEventListener('change',e=>change('tick',Number(e.currentTarget.value)));
$('pitch').addEventListener('change',e=>change('pitch',e.currentTarget.value||null));
$('commit').addEventListener('click',()=>{if(key.pitch)updated(put(score,draft,{kind:'note',...key}),'写入了实际播放的单架节拍格。');});
$('remove').addEventListener('click',()=>{
 if(!picked())return;updated(put(score,draft,{kind:'note',...key,pitch:null}),'只清除了所选单架的这一格。');key.pitch=null;reflect();
});
for(const point of ['cue','landing'])$(point).addEventListener('change',e=>{
 const value=e.currentTarget.value;
 witness(point,value===''?null:Number(value));
});
for(const t of ['notes','cue','landing'])$('tool-'+t).addEventListener('click',()=>{tool=t;reflect();});
$('part').addEventListener('change',e=>{if(active)stop('切换独听，不自动播放。');route=e.currentTarget.value;reflect();});
for(const mode of ['guide','transfer'])$(mode).addEventListener('click',()=>{
 if(mode===id||mode==='transfer'&&!unlocked)return;stop('已经换例，不自动播放。');id=mode;build();
});
$('reset').addEventListener('click',()=>{stop('已清空草稿，不自动播放。');build();say('两个架子和见证点均已清空。');});
async function listen(mode,button){
 stop();
 if($('muted').checked){text('audio','已静音；可明确选择按谱核对。不记为完整试听。');return;}
 let p;const selected=route;
 try{p=auditionPlan(score,draft,{mode,part:selected});}catch{/* unavailable solo reference */}
 if(!p?.events.length){text('audio','这个路由没有实际可听内容。');return;}
 const token=epoch,label=(mode==='reference'?'原练习':'我的安排')+' · '+partText[selected];
 active=true;owner=button;$('stop').disabled=false;text('audio','正在启动：'+label+'。');
 try{if(await audio.play(p,({completed})=>{
  if(token!==epoch)return;
  if(completed)heard.add(mode+':'+selected);
  stop(completed?label+'播放完毕。':'声音中断，未记为完整试听。',true);
 })&&token===epoch)text('audio','正在试听：'+label+'。');}
 catch{if(token===epoch)stop('不能启动本地试听；可选择按谱核对。',true);}
}
$('play-reference').addEventListener('click',e=>listen('reference',e.currentTarget));
$('play-draft').addEventListener('click',e=>listen('draft',e.currentTarget));
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('muted').addEventListener('change',()=>{if(active)stop('已停止。');});
$('notation-toggle').addEventListener('click',()=>{
 showNotes=!showNotes;
 if(showNotes){
  const n=notationEvidence(score);
  const line=(label,rows)=>make('li',label+'：'+rows.map(x=>'第 '+(x.tick+1)+' 格 '+x.pitch).join('；'));
  $('notation-data').replaceChildren(line('合成交织',n.composite),line('固定下声',n.lower),
   make('li','这份原创谱中的静默格：'+n.quiet.map(k=>k+1).join('、')+'。乐架分配依然由你选择。'));
  notesShown.add(id);try{sessionStorage.setItem('bti-notation:'+id,'yes');}catch{/* page fallback */}
  clearGrade();
 }else $('notation-data').replaceChildren();
 reflect();
});
const reasons={'wrong-attack-count':'实际总起音数不符','protected-quiet-cell':'放入了本应留空的格子',
 'missed-attack':'缺少必要击音','simultaneous-attacks':'两个架同时打击','wrong-composite-tone':'这一格实际音高不符',
 'wrong-owner-band':'这个外侧音交给了不符合本题局部规则的架','middle-not-shared':'共享中音没有被两个架实际使用',
 'wrong-witness':'这一格不是所要求的第一次或最后一次真实相合','missing-witness':'还未指定相合点'};
const rubric={integrity:'输入完整',count:'起音总数',coverage:'必要的格子',overlap:'同时多打',pitch:'合成交织音高',silence:'原谱留空',roles:'两架的本题局部角色',sharedMiddle:'两架都用共享中音',cue:'第一次同类相合',landing:'最后一次同类相合'};
$('check').addEventListener('click',()=>{
 const notated=notesShown.has(id);
 if(!notated&&!(heard.has('reference:full')&&heard.has('reference:lower')&&(heard.has('draft:composite')||heard.has('draft:full')))){
  receipt.reset();
  text('result','先完整试听原练习合听、原练习固定下声以及自己的交织；或主动展开按谱核对。');return;
 }
 const g=grade(score,draft,{evidence:notated?'notated':'audio-comparison'});
 receipt.offer(id,g,draft.rows.length>0);
 $('result').dataset.pass=String(g.pass);
 text('result',(g.pass?'这是一种符合本题局部规则的交织。':'当前安排尚未符合本题局部规则。')+
  (notated?' 本例按谱核对。':' 本例已有完整播放，不推断你辨认了哪种听觉特征。'));
 const checks=Object.entries(g.checks).map(([k,v])=>make('li',(rubric[k]??k)+'：'+(v?'符合':'请再核对')));
 const notes=g.issues.map(n=>{
  const where=Number.isInteger(n.tick)?'第 '+(n.tick+1)+' 格 · ':'';
  return make('li',where+(reasons[n.code]??'请核对你的乐架记录。'));
 });
 $('errors').replaceChildren(...checks,...notes);
 if(g.pass&&id==='guide'){unlocked=true;reflect();}
});
function preview(v){
 const e=$('preview');if(!e)return;
 const hint='键盘预览：聚焦空间台后选择控制组，再用方向键。';
 if(!v||v.kind==='clear'||typeof v.text==='string'){const label=v?.text||hint;if(e.textContent!==label)e.textContent=label;return;}
 let label='';
 if(v.kind==='cell')label='预选：'+v.voice+' 架，第 '+(v.tick+1)+' 格。回车选择，不写音。';
 else if(v.kind==='pitch')label='预选：练习音 '+v.pitch+'。回车选择，不写音。';
 else if(v.kind==='witness')label='预选：第 '+(v.tick+1)+' 格，回车记录'+(v.point==='cue'?'首次相合':'末次相合')+'。';
 else if(v.kind==='page')label='预选：第 '+(v.page+1)+' 页。回车翻页。';
 if(e.textContent!==label)e.textContent=label;
}
stage=mountInterlock($('canvas'),{onPreview:preview,onPick:v=>{
 if(v.kind==='cell'){
  if(active)stop('已换选节拍格，不自动播放。');
  key={...key,voice:v.voice,tick:v.tick};key.pitch=picked()?.pitch??null;reflect();
 }else if(v.kind==='pitch')change('pitch',v.pitch);
 else if(v.kind==='witness'&&['cue','landing'].includes(v.point))witness(v.point,v.tick);
 preview({kind:'clear',text:''});
}});
function present(){
 const native=forced.matches||stage?.available===false;
 $('canvas').hidden=native;$('fallback').hidden=!native;if(native)stage?.suspend?.();else if(!away)stage?.resume?.();
}
function leave(){receipt.reset();if(restore)cancelAnimationFrame(restore);restore=0;if(away)return;away=true;stage?.suspend?.();stop('离开了练习，不自动播放。');}
function shown(){away=false;present();if(restore)cancelAnimationFrame(restore);restore=requestAnimationFrame(()=>{restore=0;if(!away&&!document.hidden)reflect();});}
addEventListener('pagehide',leave);addEventListener('pageshow',shown);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else shown();});
addEventListener('keydown',e=>{if(e.key==='Escape'&&active){e.preventDefault();stop('已停止。',true);}});
forced.addEventListener?.('change',present);
try{if(JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true)$('muted').checked=true;}catch{/* preference unavailable */}
present();build();
