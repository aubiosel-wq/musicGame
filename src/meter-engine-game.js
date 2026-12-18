import { BAR,SIZE,GUIDE,TRANSFERS,METERS,pulsePositions,notatedBars,audioPlan,evaluateMeter } from './meter-engine-model.js';
import { meterAudio } from './meter-engine-audio.js';
import { mountMeterScene } from './meter-engine-scene.js';

const $=(id)=>document.getElementById('meter-'+id);
const canvas=$('canvas'),choose=$('choice'),hints=$('hints'),result=$('result'),native=$('native'),audioStatus=$('audio-status');
const player=meterAudio(),buttons=[],sets={beats:new Set(),marks:new Set()};
let phrase=GUIDE,layer='beats',transfer=-1,activePlay=null,sequence=0,stopTimer,referencePlayback,heardReference=false;
const guides=[...document.querySelectorAll('.meter-guided')];
const scene=mountMeterScene(canvas,toggle);
if(canvas.dataset.renderer==='unavailable'){$('fallback').hidden=false;canvas.hidden=true;}

function svgNode(name,attrs={}){
  const node=document.createElementNS('http://www.w3.org/2000/svg',name);
  for(const [key,val] of Object.entries(attrs))node.setAttribute(key,val);
  return node;
}
function engraving(){
  const bars=$('score-bars');bars.replaceChildren();
  for(const [bar,pieces] of notatedBars(phrase).entries()){
    const picture=svgNode('svg',{class:'meter-svg',viewBox:'0 0 300 82',role:'img','aria-label':(
      '第 '+(bar+1)+' 小节：'+pieces.map(({at,len,kind,tieIn,tieOut})=>'第 '+(at+1)+' 格 '+(
        kind==='rest'?'八分休止':tieIn?'从前小节延续':'起音，'+(len===2?'四分':'八分'))+(tieOut?'，连至后一小节':'')).join('；'))});
    const lines=svgNode('g',{stroke:'#293840','stroke-width':'1.55',fill:'none'});
    lines.append(svgNode('path',{d:'M 12 47 H 288 M 12 28 V 60 M 288 28 V 60'}));
    picture.append(lines);
    for(let i=0;i<BAR;i++){
      const label=svgNode('text',{x:34+i*46,y:73,'text-anchor':'middle','font-size':'11','font-family':'system-ui',fill:'#394853'});
      label.textContent=String(bar*BAR+i+1);picture.append(label);
    }
    for(const piece of pieces){
      const x=34+(piece.at%BAR)*46;
      if(piece.kind==='rest'){
        picture.append(svgNode('path',{d:`M ${x+3} 37 q 1 6 -5 13 m -2 -9 q 3 -5 6 -2`,stroke:'#293840','stroke-width':'1.75',fill:'none'}));
        picture.append(svgNode('circle',{cx:x-2,cy:39,r:1.8,fill:'#293840'}));
        continue;
      }
      picture.append(svgNode('ellipse',{cx:x,cy:47,rx:5.7,ry:4.0,fill:'#24363d',transform:`rotate(-19 ${x} 47)`}));
      lines.append(svgNode('path',{d:`M ${x+5} 47 v -24`}));
      if(piece.len===1)lines.append(svgNode('path',{d:`M ${x+5} 23 q 11 7 7 14`,'stroke-width':'2.1'}));
      if(piece.tieOut)lines.append(svgNode('path',{d:`M ${x+2} 54 Q ${x+17} 64 288 55`}));
      if(piece.tieIn)lines.append(svgNode('path',{d:`M 12 55 Q 19 64 ${x-2} 54`}));
    }
    bars.append(picture);
  }
}
function makeBoard(){
  for(let bar=0;bar<SIZE/BAR;bar++){
    const row=document.createElement('div');
    row.setAttribute('role','group');row.setAttribute('aria-label','第 '+(bar+1)+' 小节');
    for(let i=bar*BAR;i<(bar+1)*BAR;i++){
      const button=document.createElement('button');button.type='button';button.dataset.tick=String(i);
      const no=document.createElement('span'),kind=document.createElement('span');
      no.textContent=String(i+1);button.append(no,kind);buttons.push({button,kind});
      button.addEventListener('click',()=>toggle(i));row.append(button);
    }
    native.append(row);
  }
}
function toggle(i){
  if(layer==='marks'&&!phrase.notes.some(({at})=>at===i)){
    clearResult('第 '+(i+1)+' 格没有新起音，不能从这里标记持续切分。');
    return;
  }
  const current=sets[layer];
  if(current.has(i))current.delete(i);else current.add(i);
  clearResult();draw();
}
function draw(){
  const notes=new Map(phrase.notes.map((n)=>[n.at,n]));
  const hintSet=new Set(transfer<0&&hints.checked?pulsePositions(choose.value):[]);
  for(const [i,{button,kind}] of buttons.entries()){
    const note=notes.get(i),active=sets[layer].has(i),beat=sets.beats.has(i),mark=sets.marks.has(i);
    button.disabled=layer==='marks'&&!note;button.setAttribute('aria-pressed',String(active));
    button.dataset.beat=beat?'1':'0';button.dataset.mark=mark?'1':'0';button.dataset.suggest=hintSet.has(i)?'1':'0';
    kind.textContent=note?note.len===2?'长音':'短音':'无起音';
    button.setAttribute('aria-label','第 '+(i+1)+' 格，'+(note?note.len+' 格时值':'无新起音')+(beat?'，已标拍点':'')+(mark?'，已标持续切分':'')+(hintSet.has(i)?'，导练拍点':''));
    if(note)button.title=note.len+' 格时值';else button.removeAttribute('title');
  }
  scene.render({notes:phrase.notes,beats:sets.beats,marks:sets.marks,guide:hintSet});
}
function clearResult(message=''){result.textContent=message;delete result.dataset.pass;}
function showPlay(key){for(const button of document.querySelectorAll('[data-play]'))button.setAttribute('aria-pressed',String(button.dataset.play===key));}
function checkReference(){
  if(referencePlayback?.reached(SIZE*phrase.tick))heardReference=true;
}
function cancel(message){
  checkReference();referencePlayback=null;
  sequence++;clearTimeout(stopTimer);player.stop();activePlay=null;showPlay(null);
  if(message)audioStatus.textContent=message;
}
function setPhrase(index){
  cancel('合成旋律、等距细分和参照拍点为独立声部。');
  transfer=index;phrase=index<0?GUIDE:TRANSFERS[index];heardReference=false;
  const unseen=index>=0;
  choose.value=unseen?'':'triple';hints.checked=false;sets.beats.clear();sets.marks.clear();
  $('badge').textContent=unseen?'02 / HELD-OUT AUDITION':'01 / GUIDED AUDITION';
  $('task-title').textContent=unseen?'为新动机重建拍组':'对照听两种分组';
  $('phrase').textContent=phrase.title;
  $('instructions').textContent=unseen?'听拍组参照，在全部 12 格中标出拍点；只圈出从弱处起音、持续越过下一拍的音，再选择听到的拍号。不提供先验标记。':'在 3/4 和 6/8 之间试听：旋律不变，低声构成拍组参照，轻声始终是等距细分。任选一套分组，标出拍点并判断持续切分。';
  $('choice-label').textContent=unseen?'你听到的拍号':'本轮要核对的分组';
  $('hint-option').hidden=$('guide-tip').hidden=unseen;
  $('hidden-audio').hidden=$('other').hidden=!unseen;
  $('guide').setAttribute('aria-pressed',String(!unseen));$('transfer').setAttribute('aria-pressed',String(unseen));
  for(const button of guides)button.hidden=unseen;
  clearResult();engraving();draw();
}
async function listen(key){
  if(key===activePlay){cancel('已停止试听。');return;}
  cancel();const request=++sequence;
  const observed=key==='hidden'?phrase.reference:key;
  const isRef=['triple','duple','hidden'].includes(key);
  const mode=isRef?'reference':key;
  const plan=audioPlan(phrase,{mode,meter:observed,beats:[...sets.beats]});
  try{
    const played=await player.play(plan);
    if(!played||request!==sequence)return;
    activePlay=key;showPlay(key);
    const captions={dry:'原动机，两轮。',subdivision:'原动机和均匀细分，两轮。',triple:'3/4 的三拍分组，两轮。',
      duple:'6/8 的两拍分组，两轮。',accent:'原动机和额外短重音，两轮。',hidden:'本题参照，两轮。',draft:'原动机与你的拍点，两轮。'};
    audioStatus.textContent=captions[key];
    if(key==='hidden')referencePlayback=played;
    stopTimer=setTimeout(()=>{if(request===sequence){activePlay=null;showPlay(null);audioStatus.textContent='试听结束。';}},1000*(plan.duration+.07));
  }catch{if(request===sequence)audioStatus.textContent='此浏览器无法播放音频。导练可继续看抄本；盲听不会伪造听辨结果。';}
}
document.querySelectorAll('[data-play]').forEach((button)=>button.addEventListener('click',()=>listen(button.dataset.play)));
$('stop').addEventListener('click',()=>cancel('已停止试听。'));
$('guide').addEventListener('click',()=>{if(transfer>=0)setPhrase(-1);});
$('transfer').addEventListener('click',()=>{if(transfer<0)setPhrase(0);});
$('other').addEventListener('click',()=>setPhrase((transfer+1)%TRANSFERS.length));
$('clear').addEventListener('click',()=>{sets.beats.clear();sets.marks.clear();clearResult('已清空拍点与切分标记。');draw();});
for(const control of document.querySelectorAll('input[name="layer"]'))control.addEventListener('change',()=>{layer=control.value;draw();});
choose.addEventListener('change',()=>{clearResult();draw();});
hints.addEventListener('change',()=>draw());
native.addEventListener('keydown',(event)=>{
  const step=Number(event.target.dataset.tick);
  if(!Number.isInteger(step)||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)||event.altKey||event.metaKey||event.ctrlKey)return;
  const sign=event.key==='ArrowLeft'||event.key==='ArrowUp'?-1:1;
  const stride=event.key==='ArrowUp'||event.key==='ArrowDown'?BAR:1;
  for(let i=step+sign*stride;i>=0&&i<SIZE;i+=sign*stride){
    if(!buttons[i].button.disabled){event.preventDefault();buttons[i].button.focus();break;}
  }
});
$('submit').addEventListener('click',()=>{
  checkReference();
  if(transfer>=0&&!heardReference){clearResult('请先完整播放本题参照至少一轮，再核对。');return;}
  const guessed=choose.value;
  if(!guessed){clearResult('请先选择拍号，再核对拍点和跨拍的音。');return;}
  const target=transfer<0?guessed:phrase.reference;
  const scored=evaluateMeter(phrase,target,[...sets.beats],[...sets.marks]);
  const goodMeter=guessed===target;
  const lines=['拍点：正确 '+scored.group.correct.length+'，漏标 '+scored.group.missing.length+'，多标 '+scored.group.extra.length+'。',
    '持续切分：正确 '+scored.sync.correct.length+'，漏标 '+scored.sync.missing.length+'，多标 '+scored.sync.extra.length+'。'];
  if(transfer>=0)lines.unshift(goodMeter?'拍号与参照相符。':'拍号与参照不同。请再听低声的拍点。');
  if(scored.passed&&goodMeter)lines.push('核对通过：'+METERS[target].label+'。');
  else if(transfer<0)lines.push('比较两种参照中的落脚点，再检查音是否真的持续越过下一拍。');
  else lines.push('未通过，未揭示位置。');
  result.textContent=lines.join(' ');
  result.dataset.pass=String(scored.passed&&goodMeter);
});

makeBoard();setPhrase(-1);
