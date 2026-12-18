import {CASES,PARTS,KEYS,CLEFS,STEP_MIN,STEP_MAX,partOf,draftFor,copy,inspect,playPlan,name,generic,staffLabel,ledgerCount,GAP} from './reed-clef-rehearsal-model.js';
import {session} from './reed-clef-rehearsal-audio.js';
import {mountStaff} from './reed-clef-rehearsal-scene.js';
const $=id=>document.getElementById('rc-'+id);
const states=Object.fromEntries(Object.entries(CASES).map(([k,c])=>{const original=draftFor(c);return [k,{original,draft:copy(original),part:'bassoon',i:0,stem:'all'}];}));
const playTitles={reference:'指挥总谱',incoming:'收到的 A',draft:'当前 B'};
let current='guide',playing=false,epoch=0,clock=0,fromFocus=null;
const c=()=>CASES[current],s=()=>states[current],audio=session(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const stage=mountStaff($('canvas'),(action,i,value)=>{
 if(action==='select')select(i);
 else if(s().i===i)update('step',value);
});
if($('canvas').dataset.renderer==='unavailable'){$('canvas').hidden=true;$('fallback').hidden=false;}
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
const press=(obj,on)=>obj.setAttribute('aria-pressed',String(on));
const pos=(c,i)=>'第 '+(Math.floor(i/c.beats)+1)+' 小节 · 第 '+(i%c.beats+1)+' 拍';
const lenText=n=>n===1?'四分音符':'八分音符（后半拍休止）';
const bar=()=>Math.floor(s().i/c().beats);
function stageView(){
 const brief=c(),st=s(),start=bar()*brief.beats;
 const rows=Array.from({length:brief.beats},(_,i)=>partOf(brief,st.draft,st.part,start+i));
 stage.render({brief,start,rows,part:st.part,selected:st.i,clef:rows[0].clef,playing:playing&&!reduced.matches});
}
function ownText(r){
 const w=name(r.written),sound=r.playable?generic(r.sound):'超出/缺少当前可播示意音';
 return pos(c(),r.i)+' · '+w+' → '+sound+(r.part==='bassoon'?' · 加线 '+(r.glyph?ledgerCount(r.glyph.step):'—'):'');
}
function renderPart(){
 const st=s(),brief=c(),r=partOf(brief,st.draft,st.part,st.i);
 for(const key of KEYS)press($(key),key===st.part);
 $('bar').textContent='当前 '+(bar()+1)+' / '+brief.bars+' 小节';
 $('prev').disabled=bar()===0;$('next').disabled=bar()===brief.bars-1;
 $('cell').value=String(st.i);
 const cl=$('clef');
 const choices=st.part==='bassoon'?['bass','tenor']:['treble'];
 if(cl.dataset.part!==st.part){
  cl.replaceChildren(...choices.map(c=>new Option(CLEFS[c].name,c)));
  cl.dataset.part=st.part;
 }
 cl.value=r.clef;cl.disabled=st.part!=='bassoon'||bar()===0;
 $('clef-tip').textContent='本谱号锚点：'+CLEFS[r.clef].anchor+'。'+(st.part==='bassoon'?(bar()===0?'第一小节固定低音谱号。':'更换此小节谱号不会自动移动音头。'):'两种高音谱都用高音谱号。');
 $('step').value=String(r.glyph.step);$('acc').value=String(r.glyph.acc);
 $('target').textContent=PARTS[st.part].label+' · '+pos(brief,st.i)+' · 总谱实音 '+name(r.ref)+'，'+lenText(r.len)+'。';
 $('current').textContent=ownText(r);
 $('parts').replaceChildren(...brief.score[st.part].map((_,i)=>{
  const row=partOf(brief,st.draft,st.part,i);return el('li',CLEFS[row.clef].name+' · '+ownText(row));
 }));
 stageView();
}
function render(){
 const brief=c(),st=s();
 $('title').textContent=brief.title;$('brief').textContent=brief.beats+'/4 · '+brief.bpm+' BPM · '+brief.bars+' 小节 · 主线是'+PARTS[brief.lead].label+'。收到的分谱里可能有抄错的音。';
 $('coach').hidden=current==='transfer';
 for(const k of Object.keys(CASES))press($(k),k===current);
 $('stem').value=st.stem;
 $('cell').replaceChildren(...brief.score.bassoon.map((_,i)=>new Option(pos(brief,i),String(i))));
 $('score').replaceChildren(...KEYS.map(k=>{
  const div=el('div',''),list=el('ol','');
  for(const row of brief.score[k])list.append(el('li',name(row.p)+' · '+lenText(row.len)));
  div.append(el('h3',PARTS[k].label+(k===brief.lead?' · 主线':'')),list);
  return div;
 }));
 renderPart();
}
function clear(text=''){
 for(const k of ['pass','sound','written','reading'])delete $('result').dataset[k];
 $('result').textContent=text;$('errors').replaceChildren();
}
function stop(status='',restore=false){
 const focus=document.activeElement===$('stop'),orig=fromFocus;
 ++epoch;audio.stop();playing=false;clearTimeout(clock);clock=0;fromFocus=null;
 $('transport').hidden=true;
 if(restore&&focus&&orig?.isConnected)orig.focus({preventScroll:true});
 if(status)$('audio').textContent=status;
 stageView();
}
function select(i){
 if(!Number.isInteger(i)||i<0||i>=c().count)return;
 s().i=i;renderPart();
}
function update(key,value){
 const row=s().draft.notes[s().part][s().i];
 if(row[key]===value)return;
 if(playing)stop('编辑后停止旧分谱的试听。');
 row[key]=value;clear();renderPart();
}
function grade(){
 const r=inspect(c(),s().draft);clear();
 for(const k of ['pass','sound','written','reading'])$('result').dataset[k]=String(r[k]);
 $('result').textContent='实音 '+(r.sound?'一致':'待修')+' · 记法 '+(r.written?'符合':'待修')+' · 可读性 '+(r.reading?'符合':'待修')+'。'+(r.pass?'这份分谱保留了指挥的三条声音。':'这三个检查互不代替。');
 const items=[];
 for(const x of r.issues){
  const tag=x.part?PARTS[x.part].label+' · '+pos(c(),x.i)+'：':'';
  const text={
   'layout-clefs':'请以低音谱号开头，只在小节线换号一次。',
   'layout-ledger':tag+'大管委托最多一条加线，目前 '+x.ledger+' 条。',
   sound:x.type==='sound'?tag+'发声 '+generic(x.sound)+'，应保持总谱 '+generic(x.concert)+(x.playable?'。':'；该值不在可播示意窗口。'):'',
   written:x.type==='written'?tag+'分谱所写 '+name(x.actual)+'，与要求的 '+name(x.expected)+' 不符。':'',
  }[x.type];items.push(el('li',text));
 }
 if(r.crossings.length)items.push(el('li','还出现了声部重合或倒置：'+r.crossings.map(i=>pos(c(),i)).join('、')+'。'));
 $('errors').replaceChildren(...items);
}
async function listen(seq){
 const origin=document.activeElement,st=s(),b=c(),plan=playPlan(b,st.draft,st.original,st.stem,seq);
 if(!plan.events.length){stop('这个试听范围没有可播事件。');return;}
 stop();const token=epoch;
 fromFocus=origin;playing=true;$('transport').hidden=false;$('audio').textContent='正在启用试听…';stageView();
 try{
  const start=await audio.play(plan);if(start===null||token!==epoch)return;
  const label=seq.map(k=>playTitles[k]).join(' → '),stem=st.stem==='all'?'三重奏':PARTS[st.stem].label;
  $('audio').textContent='播放 '+label+' · '+stem+'。';
  let p=-1;
  const tick=()=>{
   if(token!==epoch)return;
   const t=audio.now()-start;
   if(t>=plan.duration){stop('已播放到结尾：'+label+' · '+stem+'。',true);return;}
   if(seq.length===2&&t>=0){
    const end=t<plan.span?0:t<plan.span+GAP?1:2;
    if(end!==p){p=end;$('audio').textContent='A → B · '+stem+' · '+['目前 A','短暂停顿','目前 B'][end]+'。';}
   }
   clock=setTimeout(tick,Math.min(140,Math.max(37,(plan.duration-t)*1000)));
  };
  tick();
 }catch{if(token===epoch)stop('声音不可用。仍可核对纸面实音和谱号，但这不是试听。',true);}
}
for(const id of Object.keys(CASES))$(id).addEventListener('click',()=>{
 if(id!==current){stop('换案后未播放。');current=id;clear();render();}
});
for(const k of KEYS)$(k).addEventListener('click',()=>{s().part=k;renderPart();});
for(let k=STEP_MIN;k<=STEP_MAX;k++)$('step').append(new Option(staffLabel(k),String(k)));
$('cell').addEventListener('change',e=>select(+e.target.value));
$('step').addEventListener('change',e=>update('step',+e.target.value));
$('acc').addEventListener('change',e=>update('acc',+e.target.value));
$('prev').addEventListener('click',()=>select((bar()-1)*c().beats));$('next').addEventListener('click',()=>select((bar()+1)*c().beats));
$('clef').addEventListener('change',e=>{
 if(s().part!=='bassoon'||bar()===0||!['bass','tenor'].includes(e.target.value))return;
 if(playing)stop('更换谱号后停止旧试听。');
 s().draft.clefs[bar()]=e.target.value;clear('只换了谱号，原音头未移动。');renderPart();
});
$('stem').addEventListener('change',e=>{if(playing)stop('已换监听编制，试听停止。');s().stem=e.target.value;});
for(const k of Object.keys(playTitles))$(k).addEventListener('click',()=>listen([k]));
$('ab').addEventListener('click',()=>listen(['incoming','draft']));
$('reset').addEventListener('click',()=>{stop('未播放。');s().draft=copy(s().original);clear('已还原收到的分谱。');renderPart();});
$('check').addEventListener('click',grade);
$('stop').addEventListener('click',()=>stop('已停止。分谱不变。',true));
document.addEventListener('keydown',e=>{
 if(playing&&e.key==='Escape'&&!e.defaultPrevented&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing&&!e.target.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"]),dialog[open]')){
  e.preventDefault();stop('已停止。分谱不变。',true);
 }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)stop('已切离页面，试听停止。');});
window.addEventListener('pagehide',()=>stop());
reduced.addEventListener?.('change',stageView);
render();
