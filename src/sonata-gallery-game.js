import {CELLS,ROOMS,CLIP_BEATS,SOURCE,STUDIES,clip,createDeck,compile,gradeSonata,keyName,midiHz,tonicReference} from './sonata-gallery-model.js';
import {mountGallery} from './sonata-gallery-scene.js';
const el=id=>document.getElementById('sg-'+id),media=window.matchMedia('(prefers-reduced-motion: reduce)');
const blank=()=>Array(CELLS.length).fill('');
let mode='guide',study=STUDIES[mode],deck=createDeck(study),board=blank(),selected=0,card=deck[0].label;
let heardSource=false,result=null,first=null,reduced=media.matches;
let ctx=null,main=null,waves=new Map(),nodes=new Set(),playing=null,token=0,finishTimer=0,raf=0;
const status=el('status'),audioInfo=el('audio-status'),ledger=el('result');
const slots=el('slots'),clips=el('clips'),chooseSlot=el('native-slot'),chooseClip=el('native-card');
const firstLabel=el('first-label'),lastLabel=el('last-label');
const option=(v,text)=>{const x=document.createElement('option');x.value=v;x.textContent=text;return x;};
const choice=()=>deck.find(x=>x.label===card);
const inCell=i=>deck.find(x=>x.label===board[i])?.clip.id;
const takeLabels=()=>({exposition:firstLabel.value,recapitulation:lastLabel.value});
for(const s of [firstLabel,lastLabel])s.append(option('','请选择调性关系'),option('I','I · 主调'),option('V','V · 属调'),option('other','其他调'));
for(const [i,b] of CELLS.entries())chooseSlot.append(option(String(i),'谱位 '+b.id+' · '+ROOMS[b.room].label));
function message(text,state=''){status.textContent=text;status.dataset.state=state;}
function rebuildDeck(){
 clips.replaceChildren();chooseClip.replaceChildren(option('','空白 · 不放卡片'));
 for(const entry of deck){
  const b=document.createElement('button');b.type='button';b.dataset.card=entry.label;b.draggable=true;b.textContent=entry.label;
  b.addEventListener('click',()=>{card=entry.label;drawCards();});
  b.addEventListener('dragstart',e=>{e.dataTransfer.setData('text/plain',entry.label);e.dataTransfer.effectAllowed='copy';});
  clips.append(b);chooseClip.append(option(entry.label,mode==='guide'?entry.label+' · '+entry.clip.label:entry.label+' · 音频片段'));
 }
 drawCards();
}
function drawCards(){
 for(const b of clips.children){
  const item=deck.find(e=>e.label===b.dataset.card);
  b.setAttribute('aria-pressed',String(item.label===card));
  b.setAttribute('aria-label',mode==='guide'?'片段 '+item.label+'，'+item.clip.label:'片段 '+item.label);
 }
 const x=choice();el('clip-info').textContent='已选 '+x.label+(mode==='guide'?' · '+x.clip.label+'。'+x.clip.tip:' · 试听片段，比较轮廓与终点。');
}
for(const [i,c] of CELLS.entries()){
 const b=document.createElement('button');b.type='button';b.dataset.cell=String(i);b.dataset.room=String(c.room);
 const number=document.createElement('span');number.textContent=c.id;
 const letter=document.createElement('strong');b.append(number,letter);
 b.addEventListener('click',()=>setSlot(i));
 slots.append(b);
}
function drawSlots(){
 for(const [i,b] of [...slots.children].entries()){
  const c=CELLS[i];b.querySelector('strong').textContent=board[i]||'·';
  b.setAttribute('aria-label','谱位 '+c.id+'，'+ROOMS[c.room].label+'，'+(board[i]?'片段 '+board[i]:'未放片段'));
  b.setAttribute('aria-pressed',String(i===selected));
 }
 const c=CELLS[selected];
 chooseSlot.value=String(selected);chooseClip.value=board[selected];
 el('current').textContent=ROOMS[c.room].label+' · 当前谱位 '+c.id;
 paint();
}
function drawFeedback(){
 const items=el('issues');items.replaceChildren();
 ledger.dataset.state=result?.pass?'pass':result?'retry':'';
 if(!result){
  ledger.textContent='尚未提交。主题身份与调性版本分别评分。'+(mode==='transfer'&&first?' 本次首次回执已记录；后续调整属于复盘。':'');
  return;
 }
 ledger.textContent=(result.pass?'通过。':'还不完全一致。')+'主题 '+result.themeScore+'/7；调性版本 '+result.harmonyScore+'/7；两处功能听辨 '+Object.values(result.labels).filter(Boolean).length+'/2。'+
  (mode==='transfer'?' '+(result===first?'这是首次迁移回执。':'这是复盘回执；首次为主题 '+first.themeScore+'/7、调性 '+first.harmonyScore+'/7。'):'');
 for(const c of result.cells){
  if(c.pass)continue;
  const li=document.createElement('li');li.textContent='谱位 '+CELLS[c.i].id+' · '+(!c.placed?'空白。':c.material?'主题身份对；调性版本需要核对。':c.harmony?'调性关系对；主题身份需要核对。':'请分别复查主题与调性版本。');
  if(mode==='guide'){const expected=clip(study,SOURCE[c.i]);li.textContent+=' 引导参考：'+expected.label+'。';}
  li.dataset.resultCell=String(c.i);items.append(li);
 }
 if(!result.labels.exposition||!result.labels.recapitulation){
  const li=document.createElement('li');li.textContent='再听'+(!result.labels.exposition&&!result.labels.recapitulation?'呈示和再现':!result.labels.exposition?'呈示':'再现')+'的收尾，把终点和主调参考对照。';li.dataset.tonal='true';items.append(li);
 }
}
function paint(){
 let index;
 if(playing&&!reduced&&ctx&&playing.visual){
  const beat=(ctx.currentTime-playing.time)*playing.bpm/60;
  index=beat<0?undefined:Math.floor(beat/CLIP_BEATS);
 }
 el('canvas').dataset.sgMotion=reduced?'reduced':'full';
 el('canvas').dataset.sgPlayback=playing?.label==='完整原稿'&&mode==='transfer'?'neutral':playing?.visual?'score':'idle';
 gallery.render({selected,board,playing:index,results:result?.cells});
}
function setSlot(i){
 if(!Number.isInteger(i)||i<0||i>=CELLS.length)return;
 selected=i;drawSlots();
}
function place(i,id){
 if(!Number.isInteger(i)||i<0||i>=CELLS.length||id!==''&&!deck.some(x=>x.label===id))return;
 if(playing?.label==='当前拼接'){stopSound();audioInfo.textContent='拼接已更改，旧版本试听已停止。';}
 selected=i;board[i]=id;if(id){card=id;drawCards();}
 result=null;message(id?'已把片段 '+id+' 放入谱位 '+CELLS[i].id+'。':'谱位 '+CELLS[i].id+' 已清空。');
 drawSlots();drawFeedback();
}
const gallery=mountGallery(el('canvas'),setSlot,place);
if(!gallery.available){el('canvas').hidden=true;el('fallback').hidden=false;}
function setup(){
 study=STUDIES[mode];deck=createDeck(study);board=blank();selected=0;card=deck[0].label;
 heardSource=false;result=null;first=null;firstLabel.value='';lastLabel.value='';
 for(const k of ['guide','transfer'])el(k).setAttribute('aria-pressed',String(k===mode));
 el('source-code').textContent=study.file+' / '+study.bpm+' BPM'+(mode==='guide'?' / '+keyName(study.tonic)+' 大调':'');
 el('source-title').textContent=study.name;
 el('case-text').textContent=mode==='guide'?'从主部、连接和副部入手。引导显示标题，并提供副部的两个调性版本供比较。':'这是新乐句与新主调。卡片已经重新打乱。先完整聆听，再对照主调参考、重建三个厅，并标记两处收尾。';
 el('guide-panel').hidden=mode!=='guide';el('example-model').hidden=mode!=='guide';
 const map=el('guide-map');map.replaceChildren();
 if(mode==='guide')for(const [i,id]of SOURCE.entries()){
  const li=document.createElement('li');li.textContent=CELLS[i].id+' · '+clip(study,id).label;map.append(li);
 }
 audioInfo.textContent=mode==='guide'?'使用同一组合成音色听旋律和低音。':'完整原稿不会显示分段提示。可反复听；第一次提交后仍可以复盘。';
 message(mode==='guide'?'选择片段与谱位，听后组装。':'迁移验收需要完整听过一次原稿。');
 rebuildDeck();drawSlots();drawFeedback();
}
for(const k of ['guide','transfer'])el(k).addEventListener('click',()=>{
 if(mode!==k){stopSound();mode=k;setup();}
});
chooseSlot.addEventListener('change',()=>setSlot(Number(chooseSlot.value)));
chooseClip.addEventListener('change',()=>place(selected,chooseClip.value));
el('place').addEventListener('click',()=>place(selected,card));
for(const s of [firstLabel,lastLabel])s.addEventListener('change',()=>{result=null;drawFeedback();paint();});
el('reset').addEventListener('click',()=>{
 stopSound();board=blank();selected=0;firstLabel.value='';lastLabel.value='';result=null;
 drawSlots();drawFeedback();message('已清空拼接。'+(first?'首次迁移回执不受影响。':''));
});
el('grade').addEventListener('click',()=>{
 if(mode==='transfer'&&!heardSource){message('先完整听完原稿；中途停止不算完成。','retry');return;}
 if(board.some(x=>!x)||!firstLabel.value||!lastLabel.value){message('请填满七个位置，以及两处收尾的调性。','retry');return;}
 result=gradeSonata(study,deck,board,takeLabels());
 if(mode==='transfer'&&!first)first=result;
 message(result.pass?'重建通过。现在听你的拼接，听副部怎样回到主调。':'已记录本次回执。重听有疑问的片段，再修改。',result.pass?'pass':'retry');
 drawFeedback();paint();
});

function stopSound(){
 ++token;clearTimeout(finishTimer);cancelAnimationFrame(raf);
 if(ctx)for(const o of nodes){try{o.stop(ctx.currentTime);}catch{}}
 nodes.clear();playing=null;
}
const waveProfiles={melody:[0,1,.40,.16,.085,.033],harmony:[0,1,.16,.05],bass:[0,1,.28,.08,.03]};
const layers={melody:[.175,.018,-.07],harmony:[.044,.032,.12],bass:[.093,.036,0]};
function oscillator(e,start,bpm){
 const [peak,attack,pan]=layers[e.layer],length=e.length*60/bpm,at=start+e.beat*60/bpm;
 const o=ctx.createOscillator(),g=ctx.createGain(),p=ctx.createStereoPanner?.();
 if(!waves.has(e.layer)){
  const a=new Float32Array(waveProfiles[e.layer]);
  waves.set(e.layer,ctx.createPeriodicWave(new Float32Array(a.length),a));
 }
 o.setPeriodicWave(waves.get(e.layer));o.frequency.setValueAtTime(midiHz(e.pitch),at);
 const sustain=Math.max(attack+.008,length-(e.layer==='melody'?.046:.033)),end=Math.max(sustain+.02,length-.003);
 g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(peak,at+attack);g.gain.linearRampToValueAtTime(peak*.66,at+sustain);g.gain.linearRampToValueAtTime(0,at+end);
 o.connect(g);
 if(p){p.pan.value=pan;g.connect(p).connect(main);}else g.connect(main);
 o.onended=()=>nodes.delete(o);nodes.add(o);o.start(at);o.stop(at+end+.005);
}
async function play(piece,label,{reference=false,visual=false}={}){
 stopSound();const mine=token,session=mode;
 if(!piece.notes.length){paint();audioInfo.textContent='先在工作谱放入片段。';return;}
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Web Audio unsupported');
  if(!ctx){ctx=new Audio();main=ctx.createGain();main.gain.value=.88;main.connect(ctx.destination);}
  if(ctx.state!=='running')await ctx.resume();if(token!==mine)return;
  const time=ctx.currentTime+.10,bpm=piece.bpm,end=time+piece.beats*60/bpm;
  for(const e of piece.notes)oscillator(e,time,bpm);
  playing={time,bpm,visual,label};paint();
  audioInfo.textContent='正在试听：'+label+'。'+(reference&&mode==='transfer'?'未显示分段定位。':'');
  const completion=()=>{
   if(token!==mine)return;
   const remain=end-ctx.currentTime;
   if(remain>.035){finishTimer=window.setTimeout(completion,Math.max(42,remain*1000));return;}
   playing=null;cancelAnimationFrame(raf);paint();
   if(reference&&session===mode){heardSource=true;audioInfo.textContent='完整原稿已听完；可继续对照与验收。';}
   else audioInfo.textContent=label+' · 试听结束。';
  };
  finishTimer=window.setTimeout(completion,Math.max(0,(end-ctx.currentTime+.035)*1000));
  const frame=()=>{if(token===mine&&playing&&visual&&!reduced){paint();raf=requestAnimationFrame(frame);}};
  if(visual&&!reduced)raf=requestAnimationFrame(frame);
 }catch{
  if(token!==mine)return;
  stopSound();paint();audioInfo.textContent='无法播放合成音频，请检查浏览器声音权限。';
 }
}
el('anchor').addEventListener('click',()=>void play(tonicReference(study),'主调参考'));
el('source').addEventListener('click',()=>void play(compile(study,SOURCE),'完整原稿',{reference:true,visual:mode==='guide'}));
el('board').addEventListener('click',()=>void play(compile(study,board.map((_,i)=>inCell(i))),'当前拼接',{visual:true}));
el('audition').addEventListener('click',()=>void play(compile(study,[choice().clip.id]),'片段 '+card));
el('guide-away').addEventListener('click',()=>{if(mode==='guide')void play(compile(study,['sV'],{melodyOnly:el('melody-only').checked}),'副部 S · 属调');});
el('guide-home').addEventListener('click',()=>{if(mode==='guide')void play(compile(study,['sI'],{melodyOnly:el('melody-only').checked}),'副部 S · 主调');});
el('stop').addEventListener('click',()=>{stopSound();paint();audioInfo.textContent='试听已停止。';});
media.addEventListener?.('change',e=>{reduced=e.matches;paint();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing){stopSound();paint();audioInfo.textContent='页面已隐藏，试听停止。';}});
window.addEventListener('pagehide',()=>stopSound());
setup();
