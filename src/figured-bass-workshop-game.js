import {BRIEFS,GUIDE,RANGE,noteName,blank,change,check,playback} from './figured-bass-workshop-model.js';
import {makeBassTransport} from './figured-bass-workshop-audio.js';
import {mountBass} from './figured-bass-workshop-scene.js';
const $=id=>document.getElementById('fb-'+id);
const name={bass:'低音 B',tenor:'男高 T',alto:'女低 A',soprano:'高音 S'};
const order=['bass','tenor','alto','soprano'];
const modes={outer:'固定外声部',inner:'我写的内声部',all:'当前四条线',a:'保留的 A 稿',guide:'一个导练示例',slot:'当前格'};
const sessions=Object.fromEntries(Object.entries(BRIEFS).map(([id,b])=>[id,{draft:blank(b),saved:null,selected:0,lane:'tenor'}]));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let id='guide',version=0,raf=0,timer=0,active=-1,running=null;
const brief=()=>BRIEFS[id],state=()=>sessions[id];
const sound=makeBassTransport(),stage=mountBass($('canvas'),select,write);
if($('canvas').dataset.renderer==='unavailable'){$('canvas').hidden=true;$('fallback').hidden=false;}
const options=(lo,hi)=>[new Option('未写',''),...Array.from({length:hi-lo+1},(_,i)=>new Option(noteName(i+lo),String(i+lo)))];
const pressed=(button,on)=>button.setAttribute('aria-pressed',String(on));
const buttons=Array.from({length:Math.max(...Object.values(BRIEFS).map(b=>b.slots.length))},(_,i)=>{
 const b=document.createElement('button');b.type='button';b.textContent=String(i+1);b.dataset.slot=String(i);
 b.setAttribute('aria-label','定位第 '+(i+1)+' 格');b.addEventListener('click',()=>select(i,state().lane));$('jump').append(b);return b;
});
const markup=(tag,attrs,body='')=>'<'+tag+' '+attrs+'>'+body+'</'+tag+'>';
function notePos(p){
 const label=noteName(p);
 return (Math.floor(p/12)-1)*7+'CDEFGAB'.indexOf(label[0]);
}
function accident(p,b){
 const label=noteName(p),n=label[0],marked=label[1]==='♭'||label[1]==='♯'?label[1]:null,keyFlat=b.tonic===10&&['B','E'].includes(n);
 return marked==='♭'&&keyFlat?'':marked??(keyFlat?'♮':'');
}
function drawNote(p,b,x,i,upper,part){
 if(!Number.isInteger(p))return '';
 const note=notePos(p), top=upper?38:26, yTop=upper?29:121, y=yTop+(top-note)*4.5;
 const lo=yTop+36,hi=yTop, locked=part==='soprano'||part==='bass',c=locked?'#f2c790':'#a5dbd6';
 const isDotted=b.slots[i].length===3,dot=isDotted?markup('circle','cx="'+(x+11)+'" cy="'+(y-2)+'" r="1.7" fill="'+c+'"'):'';
 const accidental=accident(p,b), accent=accidental?markup('text','x="'+(x-15)+'" y="'+(y+4)+'" fill="'+c+'" font-size="14"',accidental):'';
 let aux='';
 if(y>lo+6)for(let j=lo+9;j<=y+.2;j+=9)aux+=markup('path','d="M'+(x-9)+' '+j+' H'+(x+9)+'" stroke="'+c+'" stroke-width="0.7"');
 if(y<hi-6)for(let j=hi-9;j>=y-.2;j-=9)aux+=markup('path','d="M'+(x-9)+' '+j+' H'+(x+9)+'" stroke="'+c+'" stroke-width="0.7"');
 const up=part==='soprano'||part==='tenor',stemX=x+(up?5.1:-5.1);
 return aux+accent+markup('ellipse','cx="'+x+'" cy="'+y+'" rx="5.7" ry="3.7" transform="rotate(-24 '+x+' '+y+')" fill="'+(isDotted?'#202e3a':c)+'" stroke="'+c+'" stroke-width="1.2"')+
  markup('path','d="M'+stemX+' '+y+' v'+(up?-19:19)+'" stroke="'+c+'" stroke-width="1"')+dot;
}
function svg(b,draft){
 const xb=t=>94+t/(b.bars.at(-1)) * 615, lines=[];
 for(const y0 of [29,121])for(let i=0;i<5;i++)lines.push(markup('path','d="M23 '+(y0+i*9)+' H710" stroke="#7a929e" stroke-width=".7"'));
 for(const t of b.bars.slice(1)){
  lines.push(markup('path','d="M'+xb(t)+' 29 V157" stroke="#acbbbc" stroke-width="1"'));
 }
 if(b.tonic===10){
  lines.push(markup('text','x="49" y="53" fill="#d6e3e7" font-size="15"','♭'));
  lines.push(markup('text','x="57" y="39" fill="#d6e3e7" font-size="15"','♭'));
  lines.push(markup('text','x="49" y="152" fill="#d6e3e7" font-size="15"','♭'));
  lines.push(markup('text','x="57" y="138" fill="#d6e3e7" font-size="15"','♭'));
 }
 for(const [y,glyph] of [[56,'𝄞'],[142,'𝄢']])lines.push(markup('text','x="28" y="'+y+'" fill="#eaf0ef" font-size="27"',glyph));
 for(const y of [29,121]){
  lines.push(markup('text','x="69" y="'+(y+15)+'" fill="#d6e3e7" font-size="13" font-weight="700"',b.meter[0]));
  lines.push(markup('text','x="69" y="'+(y+29)+'" fill="#d6e3e7" font-size="13" font-weight="700"','4'));
 }
 for(const [i,f] of b.slots.entries()){
  const x=xb(f.at)+9;
  lines.push(drawNote(f.soprano,b,x,i,true,'soprano'),drawNote(draft[i][1],b,x+5,i,true,'alto'),
  drawNote(draft[i][0],b,x+5,i,false,'tenor'),drawNote(f.bass,b,x,i,false,'bass'));
  lines.push(markup('text','x="'+x+'" y="194" fill="#f5d5a0" font-size="13" font-weight="720" text-anchor="middle"',f.figure));
 }
 return markup('svg','viewBox="0 0 725 202" role="img" aria-label="固定外声部、数字与当前内声部。完整文字谱紧随其后。"',lines.join(''));
}
function textFrames(b,draft){
 return b.slots.map((s,i)=>{
  const top=document.createElement('strong'),p=document.createElement('p'),inner=document.createElement('p'),f=document.createElement('article');
  const bar=b.bars.findIndex((a,j)=>j<b.bars.length-1&&a<=s.at&&b.bars[j+1]>s.at);
  top.textContent='格 '+(i+1)+' · 小节 '+(bar+1)+' 第 '+(s.at-b.bars[bar]+1)+' 拍';
  p.textContent='低 '+noteName(s.bass)+' · 高 '+noteName(s.soprano)+' · '+s.figure+' · '+s.length+' 拍';
  inner.textContent='T '+noteName(draft[i][0])+' · A '+noteName(draft[i][1]);
  f.append(top,p,inner);return f;
 });
}
function terrain(){
 stage.render({brief:brief(),draft:running?.draft??state().draft,selected:state().selected,lane:state().lane,active:reduced.matches?-1:active});
}
function render(updateOptions=false){
 const b=brief(),s=state(),p=s.draft[s.selected][s.lane==='tenor'?0:1];
 $('title').textContent=b.title;$('meter').textContent=b.key+' · '+b.meter+' · '+b.tempo+' BPM';$('coach').hidden=id!=='guide';$('hear-guide').hidden=id!=='guide';
 for(const key of Object.keys(BRIEFS))pressed($(key),id===key);
 for(const k of ['tenor','alto'])pressed($(k),s.lane===k);
 for(const [i,n] of buttons.entries()){n.hidden=i>=b.slots.length;pressed(n,i===s.selected);}
 $('selection').textContent='格 '+(s.selected+1)+' · '+name[s.lane]+' · '+noteName(p);
 if(updateOptions)$('pitch').replaceChildren(...options(...RANGE[s.lane]));
 $('pitch').value=p===null?'':String(p);
 $('hear-a').disabled=!s.saved;
 $('notation').innerHTML=svg(b,s.draft);$('frames').replaceChildren(...textFrames(b,s.draft));
 if(!running)terrain();
}
function select(slot,lane){
 const switched=state().lane!==lane;state().selected=slot;state().lane=lane;render(switched);
}
function clearResult(){
 delete $('result').dataset.passed;$('feedback').replaceChildren();$('result').textContent='';
}
function stop(text=null){
 ++version;sound.stop();cancelAnimationFrame(raf);clearTimeout(timer);raf=timer=0;running=null;active=-1;
 $('stop').setAttribute('aria-disabled','true');delete document.body.dataset.playing;if(text)$('audio').textContent=text;terrain();
}
function write(slot,lane,pitch){
 const s=state(),next=change(brief(),s.draft,slot,lane,pitch);
 if(next===s.draft)return;
 if(document.body.dataset.playing)stop('已修改草稿，旧试听停止。');
 s.draft=next;clearResult();render();
}
function nudge(by){
 const s=state(),current=s.draft[s.selected][s.lane==='tenor'?0:1]??(s.lane==='tenor'?55:63);
 const [lo,hi]=RANGE[s.lane];
 write(s.selected,s.lane,Math.max(lo,Math.min(hi,current+by)));
}
function describe(issue){
 const {tag,i,low,high,part,size}=issue,point='格 '+(i+1),step='格 '+i+' → '+(i+1);
 if(tag==='figures')return point+'：实际低音上的音级不齐、加入了其他音或重复导音。';
 if(tag==='shape')return point+' · '+name[order[low]]+'／'+name[order[high]]+'：重合、交叉或超过上方相邻声部的八度。';
 if(tag==='overlap')return step+' · '+name[order[low]]+'／'+name[order[high]]+'：一声部越过前一格相邻声部的位置。';
 if(tag==='motion')return step+' · '+name[order[part]]+'：跳过 7 半音。';
 if(tag==='parallel')return step+' · '+name[order[low]]+'／'+name[order[high]]+'：同向平行'+(size===7?'五度类。':'八度类。');
 return step+' · '+name[order[part]]+'：'+(tag==='leading'?'导音没有上行半音。':'七音没有下行半音。');
}
function submit(){
 const s=state(),g=check(brief(),s.draft);
 $('result').dataset.passed=String(g.pass);$('feedback').replaceChildren();
 if(!g.submitted){
  $('result').textContent='尚未写齐两条内声部。';
  for(const [i,pair] of s.draft.entries())for(const [j,v] of pair.entries())if(v===null){const li=document.createElement('li');li.textContent='格 '+(i+1)+' · '+name[j?'alto':'tenor']+' 未写。';$('feedback').append(li);}
  return;
 }
 if(g.pass){$('result').textContent='此稿通过：数字、两条内线及相邻声部都符合本厅约束。还有其他有效实现。';return;}
 $('result').textContent='此稿还未通过。以下指出实际冲突处，不填写替代音。';
 for(const issue of g.issues){const li=document.createElement('li');li.dataset.issue=issue.tag;li.textContent=describe(issue);$('feedback').append(li);}
}
async function listen(mode){
 stop();
 const b=brief(),s=state(),key=version,draft=mode==='guide'?GUIDE:mode==='a'?s.saved:s.draft;
 if(!draft)return;
 const take=playback(b,draft,{which:mode==='outer'||mode==='inner'?mode:'all',slot:mode==='slot'?s.selected:null});
 if(!take.events.length){$('audio').textContent='此轨道没有可播放的音。';return;}
 document.body.dataset.playing='true';$('stop').setAttribute('aria-disabled','false');$('audio').textContent='正在启用合成音…';
 try{
  const play=await sound.play(take);if(!play||key!==version)return;
  running={draft};$('audio').textContent='正在听：'+modes[mode]+'。';
  const tick=()=>{
   if(key!==version)return;
   const elapsed=sound.now()-play.started;
   if(elapsed>=take.duration){stop('已播放至末尾：'+modes[mode]+'。');return;}
   if(reduced.matches){timer=setTimeout(tick,Math.min(275,Math.max(55,(take.duration-elapsed)*1000)));return;}
   const current=take.events.findLast(n=>n.at<=elapsed);
   const i=current?.slot??-1;if(i!==active){active=i;terrain();}
   raf=requestAnimationFrame(tick);
  };
  terrain();tick();
 }catch{if(key===version)stop('音频不可用；仍可用谱面和文字格逐项核对。');}
}
for(const key of Object.keys(BRIEFS))$(key).addEventListener('click',()=>{if(key!==id){stop('未播放。');id=key;clearResult();render(true);}});
for(const key of ['tenor','alto'])$(key).addEventListener('click',()=>select(state().selected,key));
$('pitch').addEventListener('change',e=>write(state().selected,state().lane,e.target.value===''?null:Number(e.target.value)));
$('lower').addEventListener('click',()=>nudge(-1));$('raise').addEventListener('click',()=>nudge(1));
$('check').addEventListener('click',submit);
$('save').addEventListener('click',()=>{
 const s=state();
 if(!s.draft.some(row=>row.some(Number.isInteger))){$('result').textContent='草稿尚无可保留的内声部。';return;}
 s.saved=s.draft.map(p=>[...p]);$('result').textContent='已保留 A 稿在此委托，后续改写不会覆盖它。';render();
});
$('clear').addEventListener('click',()=>{stop('未播放。');state().draft=blank(brief());clearResult();$('result').textContent='当前草稿已清空；A 稿不变。';render();});
for(const key of Object.keys(modes))$('hear-'+key).addEventListener('click',()=>listen(key));
$('stop').addEventListener('click',()=>{if(document.body.dataset.playing)stop('已停止；草稿不变。');});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&document.body.dataset.playing&&!e.target.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"]),dialog[open]')){
 e.preventDefault();stop('已停止；草稿不变。');
}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&document.body.dataset.playing)stop('已切离页面；试听停止。');});
window.addEventListener('pagehide',()=>stop());
render(true);

// Optional second brief: keep the original exercise and retained A take in
// their own state. Switching annexes is not a write or an audio gesture.
const freeEntry=document.querySelector('#obf-open'),freeRoot=document.querySelector('#obf-root');
const oldBass=document.querySelector('#fb-base'),oldSkip=document.querySelector('.fb-skip');
let freeRoom=null,freeOpening=false,freeTicket=0;
if(freeEntry&&freeRoot&&oldBass&&oldSkip){
 function closeFree(restoreFocus=false){
  ++freeTicket;
  if(!freeRoom||freeRoot.hidden)return;
  freeRoom.hide();oldBass.hidden=false;
  freeEntry.setAttribute('aria-expanded','false');
  oldSkip.href='#fb-edit';oldSkip.textContent='跳到内声部编辑';
  terrain();
  if(restoreFocus)freeEntry.focus();
 }
 freeEntry.addEventListener('click',async()=>{
  if(freeOpening||!freeRoot.hidden)return;
  freeOpening=true;
  const ticket=++freeTicket;
  stop('旧练习已停止试听。');
  try{
   if(!freeRoom){
    const {mountOpenFiguredBass}=await import('./open-figured-bass-game.js');
    freeRoom=mountOpenFiguredBass(freeRoot,{back:()=>closeFree(true)});
   }
   if(ticket!==freeTicket||document.hidden)return;
   oldBass.hidden=true;freeEntry.setAttribute('aria-expanded','true');
   oldSkip.href='#obf-transport';oldSkip.textContent='跳到开放数字低音练习';
   freeRoom.show();
  }catch{
   if(ticket!==freeTicket||document.hidden)return;
   closeFree();oldBass.hidden=false;freeEntry.focus();
   $('audio').textContent='无法打开附室；原数字低音练习仍可继续。';
  }finally{freeOpening=false;}
 });
 function coldFree(){closeFree();freeRoom?.resetVisit();}
 addEventListener('pagehide',coldFree);
 addEventListener('pageshow',event=>{if(event.persisted)coldFree();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&freeOpening)++freeTicket;});
}
