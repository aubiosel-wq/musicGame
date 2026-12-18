import {PARTS,ARTS,SHAPES,BRIEFS,PIECES,blank,renderAudio,evaluate,musicXML,section} from './quartet-expression-room-model.js';
import {drawPart,partRows} from './quartet-expression-room-notation.js';
import {mountQuartet} from './quartet-expression-room-scene.js';
const $=id=>document.getElementById('qe-'+id),mk=(tag,t)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;return e;};
const banks=PIECES.map(blank),briefs=['',''];
let idx=0,part=0,phrase=0,unlocked=false,report=null,ctx,master,token=0,timer,nodes=[];
const c=()=>PIECES[idx],draft=()=>banks[idx],edit=()=>draft()[part][phrase],matrix=[];
const scene=mountQuartet($('canvas'),$('fallback'),(kind,a,b)=>{
 if(kind==='desk')select(a,b);
 else change('art',a);
});
function entries(o,label){return Object.entries(o).map(([k,v])=>new Option(label(v),k));}
$('brief').replaceChildren(new Option('请选择一份委托',''),...entries(BRIEFS,o=>o.name));
$('art').replaceChildren(...entries(ARTS,o=>o.name+' '+o.mark));$('shape').replaceChildren(...entries(SHAPES,s=>s));
for(let p=0;p<PARTS.length;p++)for(let z=0;z<2;z++){
 const b=mk('button');b.type='button';b.dataset.part=String(p);b.dataset.phrase=String(z);
 b.addEventListener('click',()=>select(p,z));$('selectors').append(b);matrix.push({b,p,z});
}
function select(p,z){part=p;phrase=z;paint();}
function update(){report=null;$('feedback').hidden=true;}
function change(k,v){edit()[k]=v;update();stop('已更新草稿。比较两种合奏，听起音位置不变而收音改变。');paint();}
function paint(){
 const e=edit(),c0=c();
 $('brief').value=briefs[idx];$('art').value=e.art;$('shape').value=e.shape;
 $('commission').textContent=BRIEFS[briefs[idx]]?.text??'两份委托都可选；主题声部在 A、B 两句之间交接。';
 $('theme').textContent='主题：A 句 '+PARTS[c0.leads[0]].name+'；B 句 '+PARTS[c0.leads[1]].name+'。每句约定由两小节组成。';
 for(const {b,p,z} of matrix){
  const a=section(draft(),p,z);
  b.textContent=(z?'B':'A')+' · '+PARTS[p].name+' '+ARTS[a.art].mark;
  b.setAttribute('aria-label',(z?'B':'A')+' 句 '+PARTS[p].name+'，'+ARTS[a.art].name);
  b.setAttribute('aria-pressed',String(p===part&&z===phrase));
 }
 $('edit').textContent='正在编辑 '+PARTS[part].name+' · '+(phrase?'B':'A')+' 句：'+ARTS[e.art].name+'，强弱 '+SHAPES[e.shape]+'。';
 $('staff').innerHTML=drawPart(c0,part,draft());
 $('score-text').replaceChildren(...partRows(c0,part,draft()).map(t=>mk('li',t)));
 $('transfer').disabled=!unlocked;
 scene.paint(c0,draft(),part,phrase);
}
function reset(i){
 idx=i;part=0;phrase=0;update();stop('先试听无标记版本，再给两个乐句分配记号。');
 $('title').textContent=(i?'独立配法':'引导配法')+' · '+c().title+'（'+c().key+' '+c().meter+'/4 · '+c().bpm+' BPM）';
 $('guide').setAttribute('aria-pressed',String(!i));$('transfer').setAttribute('aria-pressed',String(Boolean(i)));
 paint();
}
$('brief').addEventListener('change',()=>{briefs[idx]=$('brief').value;update();paint();});
for(const k of ['art','shape'])$(k).addEventListener('change',()=>change(k,$(k).value));
$('guide').addEventListener('click',()=>{if(idx){reset(0);$('title').focus();}});
$('transfer').addEventListener('click',()=>{if(!idx&&unlocked){reset(1);$('title').focus();}});
$('reset').addEventListener('click',()=>{banks[idx]=blank();update();stop('四份分谱已恢复无标记。');paint();});
$('check').addEventListener('click',()=>{
 if(!briefs[idx]){
  $('result').textContent='先选一份演奏委托';$('proof').replaceChildren();
 }else{
  report=evaluate(c(),draft(),briefs[idx]);if(report.pass&&!idx)unlocked=true;
  $('result').textContent=report.pass?'两句都满足所选的发音对比':'继续核对主题与伴奏的发音对比';
  $('proof').replaceChildren(...report.phases.map(({lead,leadOk,support,ratios},z)=>{
   const measured=ratios.map((v,p)=>PARTS[p].name+' '+(v==null?'未发声':Math.round(v*100)+'%')).join('，');
   return mk('li',(z?'B':'A')+' 句：主题 '+PARTS[lead].name+' '+(leadOk?'符合':'未符合')+'；'+(support.length?'有反差的伴奏：'+support.map(p=>PARTS[p].name).join('、'):'尚无相反发音的伴奏')+'。实际合成时长占谱面时值：'+measured+'。');
  }));
 }
 $('feedback').hidden=false;paint();$('result').focus({preventScroll:true});
});
$('export').addEventListener('click',()=>{
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([musicXML(c(),draft())],{type:'application/vnd.recordare.musicxml+xml'}));
 a.href=url;a.download='overtone-'+c().id+'-quartet.musicxml';document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),2500);
 $('audio').textContent='已请求在本地下载一个 MusicXML 总谱，内含四个声部。';
});
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional storage */}
function stop(msg){
 token++;clearTimeout(timer);
 for(const {o,g} of nodes){try{o.stop(ctx.currentTime);o.disconnect();g.disconnect();}catch{/* ended */}}
 nodes=[];$('stop').disabled=true;if(msg)$('audio').textContent=msg;
}
function synth(n,start,ratio,type,amp){
 const t=start+n.when,end=t+n.duration,o=ctx.createOscillator(),g=ctx.createGain(),a=g.gain;
 o.type=type;o.frequency.value=n.hz*ratio;
 const l=n.duration,attack=n.art==='slur'?.034:.013;
 a.setValueAtTime(.0001,t);a.linearRampToValueAtTime(amp,t+Math.min(attack,l*.2));
 a.setValueAtTime(amp*(n.blend?.83:.91),end-Math.min(.038,l*.3));
 a.exponentialRampToValueAtTime(.0001,end);
 o.connect(g);g.connect(master);nodes.push({o,g});o.start(t);o.stop(end);
}
async function play(mode){
 stop();if($('mute').checked){$('audio').textContent='已静音。';return;}
 const ticket=token;
 try{
  if(!ctx||ctx.state==='closed'){
   const Audio=window.AudioContext||window.webkitAudioContext;ctx=new Audio();
   master=ctx.createGain();master.gain.value=.68;master.connect(ctx.destination);
  }
  if(ctx.state!=='running')await ctx.resume();if(ticket!==token)return;
  const a=renderAudio(c(),draft(),mode==='neutral'?'neutral':'arranged',mode==='solo'?part:null),t=ctx.currentTime+.078;
  for(const n of a.events){synth(n,t,1,n.part<2?'triangle':'sine',n.amp);synth(n,t,2,'sine',n.amp*[.28,.21,.24,.18][n.part]);}
  $('audio').textContent=mode==='solo'?'独听 '+PARTS[part].name+' 的两句草稿。':mode==='neutral'?'原谱的无标记示意；四份谱的起音位置固定。':'播放你的四重奏：声音长度与力度变化，起音、音高及谱面时值不变。';
  $('stop').disabled=false;timer=setTimeout(()=>{if(ticket===token)stop('试听结束。');},(a.duration+.12)*1000);
 }catch{if(ticket===token)stop('浏览器无法播放音频；仍可读分谱、调记号并导出。');}
}
for(const kind of ['neutral','arranged','solo'])$(kind).addEventListener('click',()=>play(kind));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消静音。'));
$('stop').addEventListener('click',()=>stop('已停止。'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('离开后试听停止。');});
window.addEventListener('pagehide',()=>stop());
reset(0);
