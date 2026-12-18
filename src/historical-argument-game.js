import { DOSSIERS, ROLES, pitchName, coordinate, isAudio, materialCell, renderRecording, waveform, review } from './historical-argument-model.js';
import { mountArgument } from './historical-argument-scene.js';

const $=(id)=>document.getElementById('ha-'+id);
const node=(tag,text)=>{
  const e=document.createElement(tag); if(text!==undefined)e.textContent=text;return e;
};
let item=DOSSIERS.guide, current={source:'score-a',index:0}, ledger={}, slot=ROLES[0].key, unlocked=false;
let audioContext, active=null, version=0;
const waveCache=new Map(), pcmCache=new Map(), sourceButtons=new Map(), cellButtons=[], roleButtons=new Map();
const canvas=$('canvas');
const scene=mountArgument(canvas,selectCell);
if(canvas.dataset.renderer==='unavailable'){canvas.hidden=true;$('fallback').hidden=false;}

const format=(cell)=>cell.kind==='note'?pitchName(cell.midi)+'（'+cell.midi+'）':cell.kind==='rest'?'标记休止':'截口以外';
const timeCaption=(cell)=>cell.time===null?'书面拍位':cell.kind==='crop'?'截口 '+cell.time+' ms':cell.time+' ms';
const keyFor=(source)=>item.id+'/'+source;
function getAudio(source,rate){
  const key=keyFor(source)+'/'+rate;
  if(!pcmCache.has(key))pcmCache.set(key,renderRecording(item,source,rate));
  return pcmCache.get(key);
}
const svgElement=(tag,attributes={})=>{
  const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,value] of Object.entries(attributes))e.setAttribute(key,String(value));
  return e;
};
function drawScore(cell){
  const svg=svgElement('svg',{viewBox:'0 0 400 106'}),ink='#273438';
  const add=(tag,attrs)=>{const child=svgElement(tag,attrs);svg.append(child);return child;};
  const line=(x1,y1,x2,y2,stroke=ink,sw=1)=>add('line',{x1,y1,x2,y2,stroke,'stroke-width':sw});
  const write=(label,x,y,size=11)=>{add('text',{x,y,fill:ink,'font-size':size,'text-anchor':'middle','font-family':'system-ui, sans-serif'}).textContent=label;};
  svg.setAttribute('aria-hidden','true');
  write('定位复绘 · 高音谱表 · 仅写本练习的音高与休止',200,16,11);
  for(let i=0;i<5;i++)line(15,32+i*9,385,32+i*9);
  let previous=null;
  for(const [index,[bar]] of item.notes.entries()){
    const reading=materialCell(item,cell.source,index),x=42+index*61;
    if(index===cell.index)add('rect',{x:x-22,y:22,width:44,height:62,rx:4,fill:'#b77b30','fill-opacity':.17});
    if(previous!==null&&bar!==previous)line(x-30,31,x-30,69,ink,1.5);
    previous=bar;
    if(reading.kind==='rest'){
      add('path',{d:'M '+(x-2)+' 42 l 5 6 -5 5 6 6 -3 4 -4 -3',fill:'none',stroke:ink,'stroke-width':2,'stroke-linecap':'round'});
    }else{
      const degree=[0,0,1,2,2,3,3,4,5,5,6,6][reading.midi%12]+(Math.floor(reading.midi/12)-5)*7;
      const y=77-degree*4.5;
      if(y>=77)line(x-9,77,x+9,77,ink,1.35);
      add('ellipse',{cx:x,cy:y,rx:5.8,ry:3.9,transform:'rotate(-15 '+x+' '+y+')',fill:ink});
      line(x+5,y,x+5,y-24,ink,1.4);
      const accidental=pitchName(reading.midi).match(/[♯♭]/)?.[0];
      if(accidental)write(accidental,x-15,y+4,15);
    }
    write(coordinate(item,index),x,99,11);
  }
  $('score').replaceChildren(svg);
}
function drawWave(cell){
  const id=keyFor(cell.source);
  if(!waveCache.has(id))waveCache.set(id,waveform(item,cell.source));
  const peaks=waveCache.get(id),cut=item.sources[cell.source].cutoff;
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 400 68');
  const line=(x,y1,y2,css)=>{
    const n=document.createElementNS(ns,'line');
    n.setAttribute('x1',String(x));n.setAttribute('x2',String(x));
    n.setAttribute('y1',String(y1));n.setAttribute('y2',String(y2));
    if(css)n.setAttribute('class',css);svg.append(n);
  };
  // The right portion of a truncated clip is never drawn as zero-amplitude samples.
  const fullSpan=4000,width=382*cut/fullSpan;
  for(let i=0;i<peaks.length;i++)line(8+i*width/(peaks.length-1),34-peaks[i]*86,34+peaks[i]*86);
  line(8+width,4,64,'ha-cut');
  if(cell.kind!=='crop')line(8+382*cell.time/fullSpan,5,63,'ha-cut');
  $('wave').replaceChildren(svg);
}

function stop(message){
  version++;
  if(active){const source=active;active=null;source.onended=null;try{source.stop();}catch{/* Already ended. */}source.disconnect();}
  if(message)$('media').textContent=message;
  $('stop').disabled=true;
}
async function listen(windowOnly){
  const cell=materialCell(item,current.source,current.index);
  if(!isAudio(current.source)||(windowOnly&&cell.kind==='crop'))return;
  stop();const ticket=version, sourceId=cell.source;
  try {
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)throw Error('Web Audio unavailable');
    audioContext??=new Context();
    if(audioContext.state!=='running')await audioContext.resume();
    if(ticket!==version||document.hidden)return;
    if(audioContext.state!=='running')throw Error('Audio not running');
    const rendered=getAudio(sourceId,audioContext.sampleRate);
    const buffer=audioContext.createBuffer(1,rendered.pcm.length,rendered.rate);
    buffer.copyToChannel(rendered.pcm,0);
    const source=audioContext.createBufferSource();source.buffer=buffer;source.connect(audioContext.destination);active=source;
    source.onended=()=>{if(active===source){active=null;source.disconnect();$('stop').disabled=true;$('media').textContent='录次窗口播放结束。';}};
    const offset=windowOnly?Math.max(0,cell.time/1000-.13):0;
    const length=windowOnly?Math.min(.76,rendered.duration-offset):rendered.duration;
    source.start(audioContext.currentTime+.025,offset,length);
    $('stop').disabled=false;
    $('media').textContent=windowOnly?'正在试听定位附近，读数以本件资料的起音坐标为准。':'正在播放模拟录次，橙色竖线标明真实文件截止。';
  } catch {if(ticket===version){stop('此浏览器未能发声。可用模拟波形和等效数值完成证据定位，不作听觉认证。');}}
}

function paint(){
  for(const [id,button] of sourceButtons)button.setAttribute('aria-pressed',String(id===current.source));
  for(const [i,button] of cellButtons.entries())button.setAttribute('aria-pressed',String(i===current.index));
  for(const [role,button] of roleButtons){
    const pin=ledger[role], label=button.querySelector('small');
    button.setAttribute('aria-pressed',String(role===slot));
    label.textContent=pin?pin.artifact+' · '+coordinate(item,pin.index)+' · '+(pin.kind==='note'?pitchName(pin.midi):pin.kind==='crop'?'截口':'休止'):'待定位';
  }
  const cell=materialCell(item,current.source,current.index);
  const timing=isAudio(cell.source),name=item.sources[cell.source].id;
  $('artifact').textContent=name+' · '+item.sources[cell.source].title;
  const location='第 '+cell.bar+' 小节第 '+cell.beat+' 拍';
  $('readable').textContent=timing
    ? cell.kind==='crop' ? location+' 的对齐窗口在 '+cell.positionTime+' ms，但此录次实际止于 '+cell.time+' ms。截口外没有样本，不是休止。'
      : location+' · '+(cell.kind==='rest'?'有覆盖的休止窗口':'起音')+' '+cell.time+' ms · '+format(cell)
    : location+' · '+format(cell)+'；这是谱位，不是录音时钟。';
  $('time-label').hidden=$('player').hidden=!timing;
  $('score').hidden=timing;
  if(!timing)drawScore(cell);
  if(timing){
    const cut=item.sources[cell.source].cutoff;
    $('window-note').textContent='文件样本窗：0–'+cut+' ms；波形绘到实际终点，右侧未录区域留白。';
    $('window').disabled=cell.kind==='crop';
    drawWave(cell);
  }
  scene.render({item,selected:current,ledger});
}
function clearReading(){
  for(const id of ['kind','midi','time'])$(id).value='';
  $('midi').disabled=true;
}
function selectCell(source,index){
  if(!materialCell(item,source,index))return;
  current={source,index};
  stop();
  $('media').textContent='';
  clearReading();
  paint();
}

function listControls(){
  sourceButtons.clear();cellButtons.length=0;roleButtons.clear();
  $('sources').replaceChildren();$('cells').replaceChildren();$('ledger').replaceChildren();
  for(const source of item.order){
    const b=node('button',item.sources[source].id);
    b.type='button';b.dataset.source=source;
    b.addEventListener('click',()=>selectCell(source,current.index));
    sourceButtons.set(source,b);$('sources').append(b);
  }
  for(let i=0;i<item.notes.length;i++){
    const b=node('button',coordinate(item,i));
    b.type='button';b.dataset.cell=String(i);
    b.setAttribute('aria-label','第 '+item.notes[i][0]+' 小节第 '+item.notes[i][1]+' 拍');
    b.addEventListener('click',()=>selectCell(current.source,i));
    cellButtons.push(b);$('cells').append(b);
  }
  for(const [heading,subset] of [['说法一 · 谱面定位',[...ROLES.slice(0,4)]],['说法二 · 录次范围',[...ROLES.slice(4)]]]){
    const box=node('div');box.className='ha-citation';$('ledger').append(node('h3',heading),box);
    for(const role of subset){
      const b=node('button',role.label),status=node('small','待定位');
      b.type='button';b.dataset.role=role.key;b.append(status);
      b.addEventListener('click',()=>{
        slot=role.key;paint();
        $('pin-status').textContent='当前证据格：'+role.label+'。请选择见证资料与对应谱位。';
      });
      roleButtons.set(role.key,b);box.append(b);
    }
  }
}
function configure(caseId){
  stop();item=DOSSIERS[caseId];current={source:item.order[0],index:0};ledger={};slot=ROLES[0].key;
  waveCache.clear();pcmCache.clear();clearReading();
  for(const id of ['notation','shift','audio','boundary'])$(id).value='';
  delete $('result').dataset.pass;$('feedback').replaceChildren();
  $('result').textContent='先分别填写两条说法的定位与反证。';
  $('pin-status').textContent='当前证据格：'+ROLES[0].label+'。';
  $('media').textContent='';
  $('case').textContent=item.title;
  $('task').textContent='目标谱位 '+coordinate(item,item.target)+'。反证任选 '+item.controls.map(i=>coordinate(item,i)).join(' 或 ')+'；同一对甲乙必须用同一位置。手录观察，再给出有边界的结论。';
  $('guide').setAttribute('aria-pressed',String(caseId==='guide'));
  $('transfer').setAttribute('aria-pressed',String(caseId==='transfer'));
  $('transfer').disabled=!unlocked;
  listControls();paint();
}

$('kind').addEventListener('change',()=>{const note=$('kind').value==='note';$('midi').disabled=!note;if(!note)$('midi').value='';});
$('pin').addEventListener('click',()=>{
  const role=ROLES.find(row=>row.key===slot),cell=materialCell(item,current.source,current.index);
  const kind=$('kind').value, needsTime=isAudio(current.source);
  const midi=kind==='note'&&$('midi').value!==''?Number($('midi').value):null;
  const time=needsTime&&$('time').value!==''?Number($('time').value):null;
  if(!role||!kind||kind==='note'&&(!Number.isInteger(midi)||midi<0||midi>127)||needsTime&&(!Number.isInteger(time)||time<0||time>6000)){
    $('pin-status').textContent='写下实际观察。音符要填 MIDI 音高；录次要填起音、休止窗起点或实际截口的毫秒数。';return;
  }
  ledger[slot]={artifact:cell.artifact,source:current.source,index:current.index,kind,midi,time};
  $('pin-status').textContent='已放入 '+role.label+'：'+cell.artifact+' · 第 '+cell.bar+' 小节第 '+cell.beat+' 拍。可随时替换。';
  $('feedback').replaceChildren();delete $('result').dataset.pass;
  $('result').textContent='证据已更新，重新提交后核对。';paint();
});
$('submit').addEventListener('click',()=>{
  const outcome=review(item,ledger,{
    document:$('notation').value, shift:$('shift').value===''?null:Number($('shift').value),
    recording:$('audio').value, boundary:$('boundary').value,
  });
  $('result').dataset.pass=String(outcome.passed);
  $('result').textContent=outcome.passed?'证据链成立。保留两个说法各自的定位与边界。':'还不能发表这份判断。请核对下方各证据维度。';
  const explain={artifact:'来源',coordinate:'对应谱位',reading:'观测类型',pitch:'音高',time:'录次时间/截口'};
  const verdicts=ROLES.flatMap(role=>{
    const missing=Object.entries(outcome.checks[role.key]).filter(([,pass])=>!pass).map(([key])=>explain[key]);
    return missing.length?[node('li',role.label+'：复查 '+missing.join('、')+'。')]:[];
  });
  const labels={document:'说法一的谱面结论',shift:'目标处半音差',recording:'说法二的可推论范围',boundary:'结论边界'};
  for(const [key,pass] of Object.entries(outcome.conclusions))if(!pass)verdicts.push(node('li','复查 '+labels[key]+'。'));
  if(outcome.passed){
    for(const role of ROLES){
      const pin=ledger[role.key],cell=materialCell(item,pin.source,pin.index);
      verdicts.push(node('li',role.label+'：'+pin.artifact+' · '+coordinate(item,cell.index)+' · '+format(cell)+' · '+timeCaption(cell)));
    }
    if(item===DOSSIERS.guide)unlocked=true;
    $('transfer').disabled=!unlocked;
  }
  $('feedback').replaceChildren(...verdicts);
});
for(const id of ['notation','shift','audio','boundary'])$(id).addEventListener('change',()=>{
  if($('result').dataset.pass!==undefined){delete $('result').dataset.pass;$('feedback').replaceChildren();$('result').textContent='结论已更新，需重新核对。';}
});
$('listen').addEventListener('click',()=>listen(false));$('window').addEventListener('click',()=>listen(true));
$('stop').addEventListener('click',()=>stop('已手动停止录次。'));
$('guide').addEventListener('click',()=>{if(item!==DOSSIERS.guide)configure('guide');});
$('transfer').addEventListener('click',()=>{if(unlocked&&item!==DOSSIERS.transfer)configure('transfer');});
$('reset').addEventListener('click',()=>configure(item===DOSSIERS.guide?'guide':'transfer'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('离开页面时停止录次。');});
window.addEventListener('pagehide',()=>stop());
configure('guide');
