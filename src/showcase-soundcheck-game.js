import {SCENES,makeDraft,originalDraft,applyRepair,takeEvents,assessRepair,makePlan,noteName} from './showcase-soundcheck-model.js';
import {mountSoundcheck} from './showcase-soundcheck-scene.js';
import {makeTransport} from './showcase-soundcheck-audio.js';
const $=id=>document.getElementById('sc-'+id);
const sound=makeTransport();
const meta=Object.fromEntries(Object.entries(SCENES).map(([id,scene])=>[id,{draft:makeDraft(scene),fixed:makeDraft(scene),selected:0,played:new Set(),scoreUsed:false}]));
const caption={reference:'原句',broken:'固定故障版',draft:'目前修复版','near-reference':'原句 · 近邻','near-draft':'修复版 · 近邻'};
let id='guide',opened=false,epoch=0,timer=0,handoff=null;
const state=()=>meta[id],score=()=>SCENES[id];
const stage=mountSoundcheck($('canvas'),select);
if($('canvas').dataset.renderer==='unavailable'){$('canvas').hidden=true;$('fallback').hidden=false;}
const positions=score().source.map((_,i)=>{
  const btn=document.createElement('button');btn.type='button';btn.dataset.cue=String(i);
  const title=document.createElement('strong'),sub=document.createElement('span');title.textContent='音位 '+(i+1);btn.append(title,sub);
  btn.addEventListener('click',()=>select(i));$('positions').append(btn);return {btn,sub};
});
function select(i){state().selected=i;render();}
const changeMap=()=>state().draft.map((n,i)=>{
  const before=state().fixed[i];return {delta:n.pitch-before.pitch,attack:n.split!==before.split};
});
const earnedAudio=()=>state().played.has('reference')&&state().played.has('broken');
function status(){
  const s=state(),items=[];
  if(earnedAudio())items.push('原句与故障版均播放至末尾（不检测实际听见）');
  else if(s.played.size)items.push('完整试听 '+s.played.size+' / 2');
  if(s.scoreUsed)items.push('已打开事件谱核对');
  $('receipt').textContent=items.length?items.join('；')+'。':'可先做完整音频对照，或展开事件谱。';
}
function makeTable(title,rows){
  const table=document.createElement('table'),caption=document.createElement('caption');
  caption.textContent=title;table.append(caption);
  const head=table.createTHead(),hr=head.insertRow();
  for(const label of ['音位','实音','起拍','时值']){const h=document.createElement('th');h.scope='col';h.textContent=label;hr.append(h);}
  const tbody=table.createTBody();
  for(const row of rows){
    const r=tbody.insertRow();for(const part of [row.index+1,noteName(row.pitch),row.at+1,row.length])r.insertCell().textContent=String(part);
  }
  return table;
}
function render(){
  const scene=score(),s=state(),changes=changeMap();
  $('clock').textContent=scene.tempo+' BPM · 六个原句音位';$('phrase').textContent=scene.label;$('hint').hidden=id!=='guide';
  $('selected').textContent='当前音位 '+(s.selected+1);
  for(const key of Object.keys(SCENES))$(key).setAttribute('aria-pressed',String(id===key));
  stage.render({selected:s.selected,changed:changes.map(c=>c.delta!==0||c.attack)});
  for(const [i,{btn,sub}] of positions.entries()){
    const c=changes[i],labels=[];
    if(c.delta)labels.push((c.delta>0?'+':'')+c.delta+' 半音');
    if(c.attack)labels.push('已切换起音');
    sub.textContent=labels.length?labels.join(' · '):'未改动';
    btn.setAttribute('aria-label','音位 '+(i+1)+'，'+sub.textContent);btn.setAttribute('aria-pressed',String(s.selected===i));
  }
  $('score-toggle').setAttribute('aria-expanded',String(opened));$('score-toggle').textContent=opened?'收起事件谱':'展开事件谱';$('score-panels').hidden=!opened;
  if(opened)$('score-panels').replaceChildren(makeTable('原句事件谱（从摘录第 1 拍起）',takeEvents(scene,originalDraft(scene))),makeTable('当前手稿事件谱（从摘录第 1 拍起）',takeEvents(scene,s.draft)));
  else $('score-panels').replaceChildren();
  status();
}
function stop(message=null){
  ++epoch;clearTimeout(timer);sound.stop();timer=0;delete document.body.dataset.playing;$('stop').setAttribute('aria-disabled','true');
  if(message)$('audio').textContent=message;
}
function invalidate(){delete $('result').dataset.passed;$('result').textContent='';}
function switchScene(key){
  if(key===id)return;
  stop('未播放。');opened=false;id=key;invalidate();render();
}
function alter(which){
  const s=state();
  if(document.body.dataset.playing)stop('已停止试听；正在修改手稿。');
  s.draft=applyRepair(score(),s.draft,s.selected,which);invalidate();render();
}
function submit(){
  if(!earnedAudio()&&!state().scoreUsed){$('result').textContent='先比较原句和固定故障版的完整音频，或打开事件谱核对。';return;}
  const grade=assessRepair(score(),state().draft);
  $('result').dataset.passed=String(grade.pass);
  $('result').textContent=grade.pass?'修复通过。六个实音与原句一致，且每个音位只起音一次；音色可以不同。':'修复尚未通过。继续核对确切实音和是否重新起音；不标错处，也不填写正确设置。';
}
async function listen(kind){
  handoff?.stopIfPlaying('配器试听已停止；正在播放固定修复题的素材。');
  stop();const token=epoch,s=state(),scene=score(),ref=kind==='reference'||kind==='near-reference';
  const data=ref?originalDraft(scene):kind==='broken'?s.fixed:s.draft;
  const plan=makePlan(scene,data,{reference:ref,near:kind.startsWith('near')?s.selected:null});
  $('stop').setAttribute('aria-disabled','false');document.body.dataset.playing='true';$('audio').textContent='正在建立音频时钟…';
  try{
    const active=await sound.play(plan);if(token!==epoch||!active)return;
    $('audio').textContent='正在播放：'+caption[kind]+'。';
    function poll(){
      if(token!==epoch)return;
      const left=plan.duration-(sound.now()-active.begin);
      if(left<=0){
        if(kind==='reference'||kind==='broken'){s.played.add(kind);status();}
        stop('已播放至末尾：'+caption[kind]+'。');return;
      }
      timer=setTimeout(poll,Math.min(250,Math.max(40,left*1000)));
    }
    poll();
  }catch{if(token===epoch)stop('音频不可用，未计入播放。可以展开下方事件谱进行核对。');}
}
for(const key of Object.keys(SCENES))$(key).addEventListener('click',()=>switchScene(key));
for(const k of ['reference','broken','draft'])$('hear-'+k).addEventListener('click',()=>listen(k));
for(const k of ['near-reference','near-draft'])$(k).addEventListener('click',()=>listen(k));
for(const k of ['lower','raise','attack'])$(k).addEventListener('click',()=>alter(k));
$('score-toggle').addEventListener('click',()=>{opened=!opened;if(opened)state().scoreUsed=true;render();});
$('submit').addEventListener('click',submit);
$('reset').addEventListener('click',()=>{stop('未播放。');state().draft=makeDraft(score());invalidate();render();});
$('stop').addEventListener('click',()=>{if(document.body.dataset.playing)stop('已停止；未播完的版本不计入完整播放。');});
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||!document.body.dataset.playing||
    e.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),dialog[open]'))return;
  e.preventDefault();stop('已停止；未播完的版本不计入完整播放。');
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&document.body.dataset.playing)stop('已切离页面；试听停止。');});
window.addEventListener('pagehide',()=>stop());
render();
// The independent fixed exercise does not import or inspect arrangement data.
const routeTokens=new URLSearchParams(location.search).getAll('showcase');
if(location.pathname==='/showcase-soundcheck.html'&&routeTokens.length===1&&/^[a-f0-9]{24}$/.test(routeTokens[0])){
  import('./showcase-soundcheck-handoff.js').then(({mountArrangementHandoff})=>{
    handoff=mountArrangementHandoff({beforePlay:()=>{
      if(document.body.dataset.playing)stop('固定修复题的试听已停止；未播完的版本不计入完整播放。');
    }});
  }).catch(()=>{/* The fixed exercise remains available without the optional listening wing. */});
}
