import {CASES,LOW,HIGH,DEMO,pitchName,locate,chordAt,assess,revise,copyDraft,compare,scorePlan} from './jazz-comping-stand-model.js';
import {compingAudio} from './jazz-comping-stand-audio.js';
import {mountStage} from './jazz-comping-stand-scene.js';
const $=n=>document.getElementById('jc-'+n);
const states=Object.fromEntries(Object.keys(CASES).map(k=>[k,{at:0,len:1,bank:0,pitches:[],draft:[],saved:null}]));
let current='guide',epoch=0,timer=0,playing=null,playTick=null,priorFocus=null;
const c=()=>CASES[current],s=()=>states[current],audio=compingAudio();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const stage=mountStage($('canvas'),(type,value)=>type==='time'?selectTick(value):togglePitch(value),sceneKey);
if($('canvas').dataset.renderer==='unavailable'){$('canvas').hidden=true;$('fallback').hidden=false;}
const el=(tag,text)=>{const x=document.createElement(tag);x.textContent=text;return x;};
const buttons=new Map();
const labels={'no-piano':'无钢琴',mix:'合奏 · 当前',piano:'当前草稿钢琴',a:'合奏 · 保留 A',example:'导练示范'};
const num=x=>Number(x.toFixed(2)).toString();
const range=(a,b)=>a+'–'+b;
const tickBar=(brief,t)=>Math.floor(t/(brief.beats*2));
const baseTick=(brief,t)=>tickBar(brief,t)*brief.beats*2;
function renderScene(){
 const brief=c(),st=s();
 // Native navigation/edit remains attached to its current bar during playback.
 const base=baseTick(brief,st.at);
 stage.render({brief,base,at:st.at,pitches:st.pitches,draft:playing?.draft??st.draft,bank:st.bank,play:reduced.matches?null:playTick});
}
function renderScore(){
 const brief=c(),list=el('ul','');
 for(const h of brief.chords)list.append(el('li',h.symbol+' · 格 '+range(h.at,h.end)+' · '+locate(brief,h.at)));
 const solo=el('p','只给独奏：'+brief.space.map(([a,b])=>'格 '+range(a,b)).join('、')+'。');
 solo.className='jc-break';$('sheet').replaceChildren(list,solo);
 const soloList=el('ul','');
 for(const [at,len,p] of brief.lead)soloList.append(el('li',pitchName(p)+' · 格 '+num(at)+'–'+num(at+len)));
 $('lead').replaceChildren(soloList);
}
function editing(){
 const brief=c(),st=s(),old=st.draft.find(e=>e.at===st.at),pb=baseTick(brief,st.at);
 $('bar').textContent='小节 '+(tickBar(brief,st.at)+1)+'/4 · 格 '+range(pb,pb+brief.beats*2);
 $('prev').setAttribute('aria-disabled',String(pb===0));
 $('next').setAttribute('aria-disabled',String(pb+brief.beats*2>=brief.end));
 $('selection').textContent='起音格 '+st.at+' · '+locate(brief,st.at)+' · '+chordAt(brief,st.at).symbol;
 $('tick').value=String(st.at);$('len').value=String(st.len);$('bank').value=String(st.bank);
 for(const [midi,k] of buttons)k.setAttribute('aria-pressed',String(st.pitches.includes(midi)));
 $('editor').textContent=st.pitches.length?st.pitches.map(pitchName).join('、')+' · 拟响至格 '+(st.at+st.len)+(old?'（这格已有已写稿）':''):'尚未选音。选好按“写入这格”。';
 $('remove').disabled=!old;$('write').disabled=st.pitches.length===0;
 renderScene();
}
function entries(){
 const st=s(),list=el('ol','');list.className='jc-entries';
 if(!st.draft.length){$('list').replaceChildren(el('p','还没有钢琴起音。'));return;}
 for(const e of st.draft){
  const item=el('li','格 '+range(e.at,e.at+e.len)+' · '+e.pitches.map(pitchName).join('、'));
  item.dataset.at=String(e.at);
  const picker=el('button','编辑');picker.type='button';picker.setAttribute('aria-label','编辑起音格 '+e.at);
  picker.addEventListener('click',()=>{selectTick(e.at);$('selection').scrollIntoView({block:'nearest'});$('tick').focus({preventScroll:true});});
  item.append(picker);list.append(item);
 }
 $('list').replaceChildren(list);
}
function redraw(){
 const st=s(),brief=c();
 $('title').textContent=brief.title;$('meter').textContent=brief.beats+'/4 · '+brief.tempo+' BPM';
 for(const id of Object.keys(CASES))$(id).setAttribute('aria-pressed',String(current===id));
 $('coach').hidden=$('example').hidden=current!=='guide';
 $('tick').replaceChildren(...Array.from({length:brief.end},(_,i)=>new Option('格 '+i+' · '+locate(brief,i),String(i))));
 refreshSaved();renderScore();entries();editing();
}
function refreshSaved(){
 $('a').disabled=!s().saved;$('compare').disabled=!s().saved;
}
function selectTick(at){
 const st=s();st.at=Math.max(0,Math.min(c().end-1,at));
 const row=st.draft.find(e=>e.at===st.at);
 st.pitches=row?[...row.pitches]:[];st.len=row?.len??1;
 editing();
}
function togglePitch(midi){
 const st=s();
 if(st.pitches.includes(midi)){st.pitches=st.pitches.filter(p=>p!==midi);}
 else if(st.pitches.length<3){st.pitches=[...st.pitches,midi].sort((a,b)=>a-b);}
 else{$('editor').textContent='每次最多三个音。先取消一个再加别的音。';return;}
 editing();
}
function sceneKey(key){
 const at=s().at,n=c().beats*2,base=baseTick(c(),at);
 selectTick({ArrowLeft:at-1,ArrowRight:at+1,Home:base,End:base+n-1,PageUp:Math.max(0,base-n),PageDown:Math.min(c().end-1,base+n)}[key]);
}
function stop(message,returnFocus=false){
 const ctl=$('stop'),focused=document.activeElement===ctl,was=!!playing;
 ++epoch;audio.stop();clearTimeout(timer);timer=0;playing=null;playTick=null;
 $('transport').hidden=true;
 if(message)$('audio').textContent=message;
 if(returnFocus&&was&&focused&&priorFocus?.isConnected&&!priorFocus.disabled)priorFocus.focus({preventScroll:true});
 priorFocus=null;
 renderScene();
}
function clearResult(message=''){
 const r=$('result');delete r.dataset.pass;delete r.dataset.compare;
 $('feedback').replaceChildren();r.textContent=message;
}
function commit(remove=false){
 if(playing)stop('已停止旧草稿回放。');
 const st=s(),{at,len,pitches}=st;
 if(!remove&&!pitches.length)return;
 st.draft=revise(st.draft,at,len,remove?[]:pitches);selectTick(at);entries();
 if(document.activeElement===$('remove')&&$('remove').disabled)$('tick').focus();
 clearResult(remove?'已清除此格。':'已写入钢琴起音格 '+at+'。');
}
const pitchClassLabel=p=>pitchName(p+60).replace(/\d+$/,'');
function issue(i){
 const pos=i.at===undefined?'':('格 '+i.at+' · ');
 if(i.code==='coverage')return pos+i.chord+' 写了 '+i.num+' 次起音；本段需要 1–2 次。';
 if(i.code==='count')return '钢琴全段共 '+i.num+' 次起音；需要 5–6 次。';
 if(i.code==='sync')return '离拍起音有 '+i.num+' 次；至少两次。';
 if(i.code==='space')return pos+'声音延留至格 '+i.end+'，压到独奏专用格 '+range(i.start,i.stop)+'。';
 if(i.code==='change')return pos+i.chord+' 要在格 '+i.limit+' 止音；草稿选了格 '+i.end+'。';
 if(i.code==='stack')return pos+'此和弦与格 '+i.other+' 的钢琴发声重叠。';
 if(i.code==='voicing'){
  const miss=i.missing.length?'缺 '+i.missing.map(pitchClassLabel).join('、')+'。':'';
  const extra=i.outside.length?'题设不含 '+i.outside.map(pitchClassLabel).join('、')+'。':'';
  return pos+i.chord+' 配置不符：'+(miss+extra||'核对不同音级与最大跨度。');
 }
 return '存在无法读取的起音。';
}
function grade(){
 clearResult();
 const r=assess(c(),s().draft);
 $('result').dataset.pass=String(r.pass);
 $('result').textContent=r.pass?'纸面检查通过：和声 '+r.count+' 次起音，'+r.sync+' 次离拍，独奏窗口不与钢琴重叠。':'还未通过：下方列出乐谱上的具体位置。';
 $('feedback').replaceChildren(...r.issues.map(i=>el('li',issue(i))));
}
function compareNow(){
 const st=s();if(!st.saved)return;
 const r=compare(c(),st.saved,st.draft);
 clearResult(r.pass?'A 与当前均符合约束，也不只是同一方案。可在同一独奏与节奏组上比较。':r.both?'这是同一套音高、起音和止音。试写一套不同的方案。':'需要 A 与当前各自都符合此场的要求。');
 $('result').dataset.compare=String(r.pass);
}
async function listen(kind){
 if(kind==='example'&&current!=='guide')return;
 const st=s(),brief=c(),trigger=document.activeElement;
 const draft=kind==='a'?st.saved:kind==='example'?DEMO:kind==='no-piano'?[]:st.draft;
 if(!draft)return;
 stop();const token=epoch;
 if(kind==='piano'&&!draft.length){$('audio').textContent='钢琴草稿尚为空，没有可播起音。';return;}
 const plan=scorePlan(brief,draft,kind);
 priorFocus=trigger;
 playing={draft:copyDraft(draft)};$('transport').hidden=false;$('audio').textContent='正在启用本地音频…';renderScene();
 try{
  const start=await audio.play(plan);
  if(epoch!==token||start===null)return;
  $('audio').textContent='正在播放：'+labels[kind]+'。舞台不自动翻页。';
  const update=()=>{
   if(token!==epoch)return;
   const t=audio.now()-start;
   if(t>=plan.duration){stop('已播放到结尾：'+labels[kind]+'。',true);return;}
   const next=t<0?null:Math.min(brief.end-1,Math.floor(t/brief.step));
   if(next!==playTick){playTick=next;if(!reduced.matches)renderScene();}
   timer=setTimeout(update,reduced.matches?190:35);
  };
  update();
 }catch{if(token===epoch)stop('声音不可用；可以继续编辑并检查结构，但这不是试听。',true);}
}
for(const id of Object.keys(CASES))$(id).addEventListener('click',()=>{
 if(id===current)return;
 stop('已换场；未播放。');current=id;clearResult();redraw();
});
for(const id of Object.keys(labels))$(id).addEventListener('click',()=>listen(id));
for(let p=LOW;p<=HIGH;p++){
 const k=el('button',pitchName(p));k.type='button';k.setAttribute('aria-label','音高 '+pitchName(p));k.dataset.midi=String(p);
 k.addEventListener('click',()=>togglePitch(p));buttons.set(p,k);$('keys').append(k);
}
$('tick').addEventListener('change',e=>selectTick(Number(e.target.value)));
$('len').addEventListener('change',e=>{s().len=Number(e.target.value);editing();});
$('bank').addEventListener('change',e=>{s().bank=Number(e.target.value);editing();});
for(const [id,key] of [['prev','PageUp'],['next','PageDown']]){
 const control=$(id);
 // Keep the same control focused at the edge; the aria-disabled action is inert.
 control.addEventListener('click',()=>{if(control.getAttribute('aria-disabled')==='false')sceneKey(key);});
}
$('write').addEventListener('click',()=>commit());$('remove').addEventListener('click',()=>commit(true));
$('load').addEventListener('click',()=>{
 if(current!=='guide')return;
 stop('未播放。');s().draft=copyDraft(DEMO);clearResult('导练示范已替换当前草稿。');selectTick(DEMO[0].at);entries();
});
$('reset').addEventListener('click',()=>{stop('未播放。');s().draft=[];selectTick(s().at);entries();clearResult('草稿已清空。');});
$('save').addEventListener('click',()=>{s().saved=copyDraft(s().draft);refreshSaved();clearResult('已独立保留 A；继续编辑不会改动它。');});
$('check').addEventListener('click',grade);$('compare').addEventListener('click',compareNow);
$('stop').addEventListener('click',()=>stop('已停止；草稿不变。',true));
window.addEventListener('pagehide',()=>stop());
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)stop('已切离页面，声音停止。');});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&playing&&!e.defaultPrevented&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing&&!e.target.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"]),dialog[open]')){
  e.preventDefault();stop('已停止；草稿不变。',true);
 }
});
redraw();
