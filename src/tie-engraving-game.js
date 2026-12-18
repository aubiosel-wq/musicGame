import {awardShowcase,restoreShowcase} from './showcase-journey-bridge.js';
import {CASES,assess,events,hz,validDraft,tiesTo} from './tie-engraving-model.js';
import {mountTie} from './tie-engraving-scene.js';
const $=id=>document.getElementById('te-'+id);
let index=0,c=CASES[index],rows=[],active=c.start,context,voices=[],epoch=0;
const scene=mountTie($('canvas'),setSlot);
$('fallback').hidden=$('canvas').dataset.teRenderer!=='unavailable';
function stave(){
  const slots=2*c.bar,range=560,px=at=>72+at*range/slots,y=c.pitch===62?75:67;
  const glyph=(x,row)=>{
    const hollow=row.length===4?'fill="#efeddd"':'fill="currentColor"';
    const dot=row.length===3?'<circle cx="'+(x+11)+'" cy="'+(y-1)+'" r="1.9"/>':'';
    const flag=row.length===1?'<path d="M'+(x+5)+' '+(y-26)+' q12 5 6 15" fill="none" stroke="currentColor" stroke-width="2"/>':'';
    const stem='<path d="M'+(x+5)+' '+y+' v-26" stroke="currentColor" stroke-width="1.4"/>';
    return '<ellipse cx="'+x+'" cy="'+y+'" rx="6" ry="4.15" transform="rotate(-23 '+x+' '+y+')" '+hollow+' stroke="currentColor" stroke-width="1.4"/>'+stem+flag+dot;
  };
  const lines=Array.from({length:5},(_,i)=>'<path d="M20 '+(39+i*8)+' H640" stroke="#7a7a68"/>').join('');
  const bars='<path d="M'+px(c.bar)+' 39 v32 M641 39 v32" stroke="currentColor" stroke-width="1.75"/>';
  const notes=rows.map((row,i)=>{
    const x=px(row.at)+(row.at===c.bar?10:0),next=rows[i+1];
    const tie=tiesTo(row,next)?'<path data-tie="true" d="M'+(x+4)+' '+(y+6)+' Q'+((x+px(next.at))*0.5)+' '+(y+19)+' '+(px(next.at)+(next.at===c.bar?7:-4))+' '+(y+6)+'" stroke="currentColor" stroke-width="1.8" fill="none"/>':'';
    return '<g data-slot="'+row.at+'" data-length="'+row.length+'">'+glyph(x,row)+tie+'</g>';
  }).join('');
  const [top,bottom]=c.meter.split('/');
  return '<svg viewBox="0 0 657 100" role="img" aria-label="'+c.meter+'拍，'+rows.length+'个记谱符号"><text x="25" y="61" font-size="29">𝄞</text>'+
    '<text x="50" y="55" font-family="serif" font-weight="700" font-size="14">'+top+'</text><text x="50" y="68" font-family="serif" font-weight="700" font-size="14">'+bottom+'</text>'+
    lines+bars+notes+'</svg>';
}
function draw(){scene.render({c,rows,active});$('score').innerHTML=stave();}
function setSlot(at){
  active=at;$('slot').value=String(active);
  const there=rows.find(x=>x.at===at);$('length').value=String(there?.length??1);$('tie').checked=Boolean(there?.tie);
  $('remove').disabled=!there;draw();
}
function changed(){
  $('result').removeAttribute('data-state');$('result').textContent='谱面已改变，尚未检查。';
  if(index===0)$('transfer').disabled=true;
}
function write(){
  const length=Number($('length').value);
  if(active+length>2*c.bar){$('result').textContent='符号超出这张谱面的两小节。';return;}
  const next=[...rows.filter(x=>x.at!==active),{at:active,length,tie:$('tie').checked}].sort((a,b)=>a.at-b.at);
  if(!validDraft(c,next)){$('result').textContent='这个符号会盖住另一音的起点；先删除或缩短已有音。';return;}
  rows=next;changed();setSlot(active);
}
function quiet(){
  epoch++;for(const voice of voices){try{voice.stop();}catch{/* finished */}}
  voices=[];
}
async function play(reference){
  quiet();const startEpoch=epoch;
  const notes=reference?[{at:c.start,length:c.length,midi:c.pitch}]:events(c,rows);
  if(!notes.length){$('audio').textContent='草稿没有可听音符。';return;}
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;context??=new Audio();
    if(context.state!=='running')await context.resume();
    if(epoch!==startEpoch)return;
    const now=context.currentTime+.07;
    for(const note of notes){
      const at=now+note.at*c.step,duration=note.length*c.step;
      const osc=context.createOscillator(),gate=context.createGain();
      osc.type='triangle';osc.frequency.value=hz(note.midi);
      gate.gain.setValueAtTime(0,at);gate.gain.linearRampToValueAtTime(.038,at+.011);
      gate.gain.setValueAtTime(.038,at+duration-.018);gate.gain.linearRampToValueAtTime(0,at+duration);
      osc.connect(gate).connect(context.destination);osc.start(at);osc.stop(at+duration);
      voices.push(osc);
    }
    $('audio').textContent=reference?'正在试听目标长音。':'正在试听草稿。';
  }catch{$('audio').textContent='无法播放声音；制谱和检查仍可使用。';}
}
function reset(){
  c=CASES[index];rows=[];quiet();$('title').textContent=c.title;$('dispatch').textContent=c.dispatch;
  $('slot').replaceChildren(...Array.from({length:c.bar*2},(_,i)=>new Option('第 '+(Math.floor(i/c.bar)+1)+' 小节 · 格 '+(i%c.bar+1),String(i))));
  $('audio').textContent='';$('result').textContent='';$('result').removeAttribute('data-state');$('transfer').disabled=true;$('transfer').hidden=index===1;
  setSlot(c.start);
}
$('slot').addEventListener('change',()=>setSlot(Number($('slot').value)));
$('write').addEventListener('click',write);
$('remove').addEventListener('click',()=>{rows=rows.filter(x=>x.at!==active);changed();setSlot(active);});
$('play').addEventListener('click',()=>play(false));
$('reference').addEventListener('click',()=>play(true));
$('stop').addEventListener('click',()=>{quiet();$('audio').textContent='已停止试听。';});
$('submit').addEventListener('click',()=>{
  const q=assess(c,rows);
  if(q.passed&&index>0)awardShowcase('tie-engraving');
  $('result').dataset.state=q.passed?'pass':'retry';
  $('result').textContent=(q.passed?'写谱通过':'需要复查')+' · 音长 '+(q.time?'正确':'不同')+
    ' · 拍组写法 '+(q.written?'正确':'未达要求')+' · 连线 '+(q.joined?'正确':'没有连成一个完整事件')+'。';
  $('transfer').disabled=index!==0||!q.passed;
});
$('transfer').addEventListener('click',()=>{index=1;reset();$('slot').focus();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)quiet();});
reset();

restoreShowcase('tie-engraving');
