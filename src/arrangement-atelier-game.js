import {awardShowcase,readShowcaseRoom,restoreShowcase} from './showcase-journey-bridge.js';
import {SCENARIOS,PHRASES,HARMONY,ORIGINAL,SUPPORT_SLOTS,SUPPORT_RANGE,noteName,writtenPitch,blankArrangement,assessArrangement,arrangementPlan} from './arrangement-atelier-model.js';
import {atelierAudio} from './arrangement-atelier-audio.js';
import {mountArrangement} from './arrangement-atelier-scene.js';
import {ARRANGEMENT_HANDOFF_KEY,createArrangementHandoff,encodeArrangementHandoff} from './showcase-arrangement-handoff-model.js';

const $=(key)=>document.getElementById('aa-'+key);
const canvas=$('canvas'),stage=mountArrangement(canvas,{owner:toggle,slot:pick});
if(canvas.dataset.renderer==='unavailable'){canvas.hidden=true;$('fallback').hidden=false;}
const transport=atelierAudio(),status=$('audio'),result=$('result'),feedback=$('feedback');
const pitch=$('pitch'),piano=$('player'),written=$('transpose'),playButtons=[...document.querySelectorAll('[data-play]')];
const drafts={guided:blankArrangement(),transfer:blankArrangement()},activeCell={guided:0,transfer:0};
let mode='guided',active=null,token=0,raf,showSpan=null,ownerButtons=[],octaves=[],cells=[];
const ROOM='arrangement-atelier';
let grantToken=null,checkedHandoff=null;
const ensemble=()=>SCENARIOS[mode],draft=()=>drafts[mode],slot=()=>activeCell[mode];
const partById=(id)=>ensemble().players.find(part=>part.id===id);
const descriptions={
  reference:'固定原旋律（中性合成音色）',melody:'你分配的旋律；未分配段会留空',support:'你写的支撑声部',
  together:'你分配的旋律和独立支撑声部',
};
function makeOption(value,text){
  const o=document.createElement('option');o.value=value;o.textContent=text;return o;
}
function makeEditor(){
  const container=$('owners'),board=$('slots'),current=ensemble();
  ownerButtons=[];octaves=[];cells=[];container.replaceChildren();board.replaceChildren();piano.replaceChildren(makeOption('','未选演奏员'));
  for(const [span,phrase] of PHRASES.entries()){
    const group=document.createElement('fieldset'),title=document.createElement('legend'),actions=document.createElement('div');
    group.className='aa-span';title.textContent=phrase.name+' · 第 '+(span*2+1)+'–'+(span*2+2)+' 小节';actions.className='aa-actions';
    ownerButtons[span]=current.players.map(part=>{
      const button=document.createElement('button');
      button.type='button';button.textContent=part.name;button.dataset.span=String(span);button.dataset.owner=part.id;
      button.addEventListener('click',()=>toggle(span,part.id));actions.append(button);return button;
    });
    const label=document.createElement('label'),select=document.createElement('select');
    label.append(document.createTextNode('实音音区'));select.dataset.register=String(span);
    for(const [value,text] of [[-1,'下移八度'],[0,'原实音'],[1,'上移八度']])select.append(makeOption(String(value),text));
    select.addEventListener('change',()=>{mutate();draft().spans[span].octaves=Number(select.value);render();});
    label.append(select);group.append(title,actions,label);container.append(group);octaves.push(select);
  }
  for(const part of current.players)piano.append(makeOption(part.id,part.name));
  for(let bar=0;bar<4;bar++){
    const group=document.createElement('fieldset'),label=document.createElement('legend'),wrap=document.createElement('div');
    group.className='aa-slot-row';label.textContent='第 '+(bar+1)+' 小节 · '+HARMONY[bar].label;group.append(label,wrap);board.append(group);
    for(const point of SUPPORT_SLOTS.filter(s=>s.bar===bar)){
      const button=document.createElement('button'),pulse=document.createElement('span'),composition=document.createElement('span');
      button.type='button';button.dataset.slot=String(point.i);pulse.textContent='第 '+point.beat+' 拍';
      button.append(pulse,composition);wrap.append(button);cells.push({button,composition});button.addEventListener('click',()=>pick(point.i));
    }
  }
}
function buildScore(){
  const score=$('score');score.replaceChildren();
  for(let bar=0;bar<4;bar++){
    const box=document.createElement('div'),title=document.createElement('strong'),list=document.createElement('ul');
    title.textContent='第 '+(bar+1)+' 小节 · '+HARMONY[bar].label;
    for(const note of ORIGINAL.filter(n=>n.at>=bar*4&&n.at<bar*4+4)){
      const li=document.createElement('li');
      li.textContent=(note.at-bar*4+1)+' / '+noteName(note.pitch)+' / '+note.len;
      list.append(li);
    }
    box.append(title,list);score.append(box);
  }
  pitch.replaceChildren(makeOption('','未写实音'));
  for(let n=SUPPORT_RANGE[0];n<=SUPPORT_RANGE[1];n++)pitch.append(makeOption(String(n),noteName(n)));
}
function buildStage(){
  const current=ensemble(),guided=mode==='guided',players=$('players');
  $('show').textContent=current.title+' · 四小节 / C 大调';
  $('mode').textContent=guided?'01 / GUIDED COMMISSION':'02 / NEW ENSEMBLE';
  $('brief').textContent=guided?'为长笛、B♭ 单簧管和大提琴改编。两句分别交给不同演奏员；可以先让低声部承担支撑，再比较其它安排。':'现在改用双簧管、中提琴和大管，原旋律不换。至少一个第 1 拍支撑音由大管奏出；至少一个支撑音采用当小节和弦的三音。其余分工由你决定。';
  $('guided').setAttribute('aria-pressed',String(guided));$('transfer').setAttribute('aria-pressed',String(!guided));
  $('transpose-block').hidden=!guided;written.checked=false;$('written').hidden=true;
  players.replaceChildren();
  for(const part of current.players){
    const row=document.createElement('div'),label=document.createElement('strong'),range=document.createElement('span');
    label.textContent=part.name;label.style.color=part.color;
    range.textContent='实音 '+part.range.map(noteName).join('–');row.append(label,range);players.append(row);
  }
  makeEditor();
}
function render(){
  const current=ensemble(),writing=draft(),selected=slot(),setting=writing.support[selected];
  for(const [i,group] of ownerButtons.entries()){
    for(const button of group)button.setAttribute('aria-pressed',String(writing.spans[i].owners.includes(button.dataset.owner)));
    octaves[i].value=String(writing.spans[i].octaves);
  }
  for(const [i,{button,composition}] of cells.entries()){
    const here=SUPPORT_SLOTS[i],tone=writing.support[i],part=partById(tone.player);
    composition.textContent=(part?part.abbr+' ': '')+noteName(tone.pitch);
    button.setAttribute('aria-pressed',String(i===selected));
    button.setAttribute('aria-label','第 '+(here.bar+1)+' 小节，第 '+here.beat+' 拍，'+(part?part.name+'，':'')+noteName(tone.pitch));
  }
  const source=SUPPORT_SLOTS[selected];
  $('focus').textContent='当前：第 '+(source.bar+1)+' 小节，第 '+source.beat+' 拍 · '+HARMONY[source.bar].label;
  piano.value=setting.player;pitch.value=String(setting.pitch??'');
  stage.render({ensemble:current,draft:writing,selected,span:showSpan});
}
function halt(message=null){
  token++;transport.stop();cancelAnimationFrame(raf);
  active=null;showSpan=null;
  for(const button of playButtons)button.setAttribute('aria-pressed','false');
  if(message)status.textContent=message;
}
function refreshHandoff(){
  const scope=readShowcaseRoom(ROOM);
  if(scope?.phase!=='completed'||scope.token!==grantToken)checkedHandoff=null;
  const show=Boolean(checkedHandoff&&mode==='transfer');
  $('handoff-panel').hidden=!show;
  $('handoff').disabled=!show;
}
function resetHandoff(){
  checkedHandoff=null;
  refreshHandoff();
  $('handoff-status').textContent='只带走此刻已核对的配器手稿。不会计为另一站完成；校音台的固定修复题也不改变。';
}
function assessedHandoff(){
  const scope=readShowcaseRoom(ROOM);
  if(scope?.phase!=='completed'||scope.token!==grantToken||mode!=='transfer')return null;
  const record=createArrangementHandoff(scope.state,scope.token,draft());
  const encoded=record&&encodeArrangementHandoff(record,scope.state,scope.token);
  return encoded?{scope,encoded}:null;
}
function bringToSoundcheck(){
  const now=assessedHandoff();
  if(!checkedHandoff||!now||now.encoded!==checkedHandoff){
    resetHandoff();return;
  }
  try{
    sessionStorage.setItem(ARRANGEMENT_HANDOFF_KEY,now.encoded);
    if(sessionStorage.getItem(ARRANGEMENT_HANDOFF_KEY)!==now.encoded)throw new Error('handoff not saved');
  }catch{
    $('handoff-status').textContent='本浏览器未能保存这版手稿。可以照常返回登台路线，固定修复题仍可使用。';
    return;
  }
  halt('声音已停止。');
  location.assign('/showcase-soundcheck.html?showcase='+encodeURIComponent(now.scope.token));
}
function mutate(){
  resetHandoff();
  halt(active?'已修改手稿，停止了旧版本试听。':null);
  feedback.replaceChildren();delete result.dataset.passed;
  result.textContent='核对会区分实音事件、交接、音域与支撑的可奏性。';
}
function pick(i){
  if(!SUPPORT_SLOTS[i])return;
  activeCell[mode]=i;render();
}
function toggle(i,player){
  if(!PHRASES[i]||!partById(player))return;
  mutate();const value=draft().spans[i];
  value.owners=value.owners.includes(player)?value.owners.filter(x=>x!==player):[...value.owners,player];
  render();
}
function drawProgress(){
  if(!active)return;
  const elapsed=transport.now()-active.begin;
  if(elapsed>=active.duration){halt('试听结束。');render();return;}
  const next=elapsed<0?null:elapsed<8*ensemble().beat?0:1;
  if(showSpan!==next){showSpan=next;render();}
  raf=requestAnimationFrame(drawProgress);
}
async function listen(modeTag){
  if(active?.modeTag===modeTag){halt('声音已停止。');render();return;}
  halt();render();const stamp=token,scenario=ensemble(),plan=arrangementPlan(scenario,draft(),modeTag);
  if(!plan.events.length){status.textContent='这个声部还没有可试听的音。';return;}
  try{
    const session=await transport.start(plan,scenario);
    if(!session||stamp!==token)return;
    active={...session,modeTag};
    for(const button of playButtons)button.setAttribute('aria-pressed',String(button.dataset.play===modeTag));
    status.textContent='正在试听：'+descriptions[modeTag]+'。';drawProgress();
  }catch{if(stamp===token)status.textContent='当前浏览器无法发声，仍可写手稿和核对符号规则。';}
}
function setup(next){
  if(mode===next)return;
  halt();mode=next;buildStage();mutate();render();status.textContent='已换编制；两份手稿分别保留。';
}
function bullet(text){
  const li=document.createElement('li');li.textContent=text;feedback.append(li);
}
const slotLabel=(i)=>'第 '+(SUPPORT_SLOTS[i].bar+1)+' 小节第 '+SUPPORT_SLOTS[i].beat+' 拍';
function check(){
  const report=assessArrangement(ensemble(),draft()),{contour}=report;
  resetHandoff();
  if(report.passed&&mode==='transfer'){
    const before=readShowcaseRoom(ROOM);
    const awarded=awardShowcase(ROOM),after=readShowcaseRoom(ROOM);
    if(after?.phase==='completed'&&after.token===before?.token&&(awarded||before.phase==='completed')){
      grantToken=after.token;
      checkedHandoff=assessedHandoff()?.encoded??null;
    }
    refreshHandoff();
  }
  feedback.replaceChildren();
  result.dataset.passed=String(report.passed);
  result.textContent=(report.passed?'改编核对通过。':'改编待修改。')+' 原旋律精确匹配 '+contour.matched+' / '+ORIGINAL.length+
    ' · 缺失 '+contour.missing.length+' · 重复 '+contour.duplicates.reduce((a,b)=>a+b.count,0)+' · 更改 '+contour.altered.length+
    ' · 第 1 拍支撑 '+report.anchor+' / 4 · 第 3 拍支撑 '+report.inner+'。';
  if(!report.handoff)bullet('前句与后句各需一位演奏员，而且要在句界交接给另一位。');
  for(const [i,value] of draft().spans.entries())if(value.octaves!==0)bullet(PHRASES[i].name+'已被移八度；返回原实音才保留原旋律。');
  for(const note of report.outOfRange)bullet(partById(note.player).name+'的 '+noteName(note.pitch)+' 超出本关'+(note.kind==='support'?'支撑或乐器':'乐器')+'音域。');
  for(const row of report.rows){
    if(row.issue)bullet(slotLabel(row.slot)+'：需要同时指定演奏员和实音，或者完整清除。');
    if(row.busy)bullet(slotLabel(row.slot)+'：'+partById(row.note.player).name+'正在奏旋律，不能同时奏支撑。');
    if(row.note&&!row.harmony)bullet(slotLabel(row.slot)+'：支撑不是该小节的三和弦音。');
    if(row.note&&!row.below)bullet(slotLabel(row.slot)+'：支撑要至少比同响旋律低三个半音。');
  }
  if(report.leaps.length)bullet('同一演奏员在相邻两拍的支撑音跳过八度。');
  if(!report.meetsThird)bullet('暮色三重奏：至少一处可奏的支撑是当小节和弦的三音。');
  if(!report.meetsBassoon)bullet('暮色三重奏：至少一个第 1 拍支撑音由大管承担。');
  if(report.anchor<4||report.inner<2)bullet('写满四个第 1 拍，再至少写两个第 3 拍。');
}
for(const button of playButtons)button.addEventListener('click',()=>listen(button.dataset.play));
$('stop').addEventListener('click',()=>{halt('声音已停止。');render();});
$('guided').addEventListener('click',()=>setup('guided'));$('transfer').addEventListener('click',()=>setup('transfer'));
$('clear').addEventListener('click',()=>{mutate();draft().support[slot()]={player:'',pitch:null};render();});
$('reset').addEventListener('click',()=>{mutate();drafts[mode]=blankArrangement();activeCell[mode]=0;render();});
piano.addEventListener('change',()=>{mutate();draft().support[slot()].player=piano.value;render();});
pitch.addEventListener('change',()=>{mutate();draft().support[slot()].pitch=pitch.value===''?null:Number(pitch.value);render();});
$('submit').addEventListener('click',check);
$('handoff').addEventListener('click',bringToSoundcheck);
$('slots').addEventListener('keydown',(event)=>{
  const i=Number(event.target.dataset.slot),which=event.key;
  if(!Number.isInteger(i)||!['ArrowLeft','ArrowRight'].includes(which)||event.altKey||event.ctrlKey||event.metaKey)return;
  const next=(i+8+(which==='ArrowLeft'?-1:1))%8;
  event.preventDefault();pick(next);cells[next].button.focus();
});
written.addEventListener('change',()=>{
  const display=$('written');display.hidden=!written.checked;
  if(!written.checked)return;
  const clarinet=partById('clarinet');
  display.textContent=ORIGINAL.map(note=>noteName(note.pitch)+' → '+noteName(writtenPitch(clarinet,note.pitch))).join(' · ')+'。左边是实音，右边是 B♭ 单簧管记谱音。';
});
buildScore();buildStage();render();

const leaveRoute=()=>{halt('声音已停止。');render();};
document.addEventListener('visibilitychange',()=>{if(document.hidden)leaveRoute();});
window.addEventListener('pagehide',leaveRoute);
restoreShowcase(ROOM,{beforeLeaving:leaveRoute});
window.addEventListener('pageshow',refreshHandoff);
refreshHandoff();
