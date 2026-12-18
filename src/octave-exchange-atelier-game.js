import {CASES,publicMeta,newDraft,put,grade,auditionPlan} from './octave-exchange-atelier-model.js';
import {mountOctaveExchange,printedOctaveExchange} from './octave-exchange-atelier-scene.js';
import {octaveExchangeAudio} from './octave-exchange-atelier-audio.js';
const $=id=>document.getElementById('oea-'+id),make=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n;};
const text=(id,t)=>{const n=$(id);if(n.textContent!==t)n.textContent=t;};
const option=(v,t)=>{const n=make('option',t);n.value=v;return n;};
const forced=matchMedia('(forced-colors: active)'),audio=octaveExchangeAudio();
const editions={original:'原谱',exchanged:'八度摆位后'};
const parts={both:'双声部',a:'A 原低声部',b:'B 原高声部'};
const issueLabels={
 'broken-tie':'连线两端必须是同一音高，且都有写谱；否则会在下一时点重新起音。',
 'melodic-gap':'这条声部在相邻写谱点跨得过大。',
 'unwritten-span':'此处有未写音，无法核对两声部。',
 'not-open-octave-order':'此处声部相交、同度或超出本题可交换的音域。',
 'original-local-dissonance':'原谱此处的音程未满足本题原声部规则。',
 'unhandled-fourth':'新低音上方的四度既不是弱位级进往返，也没有依本题预备、保持并级进解决。',
 'exchanged-local-dissonance':'新低音上方的音程未满足本题在交换后的局部规则。',
 'parallel-fifths':'两个声部在此处形成平行五度。',
 'similar-into-fifth':'两声部同向进入五度，未满足本题的写法。',
};
const focusText={ink:'谱音与延音',placement:'寄存器交换',witness:'独立见证点'};
const name=m=>m==null?'未写':['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][m%12]+(Math.floor(m/12)-1);
let id='guide',score,meta,draft,edition='original',part='both',tool='ink',pick,stage,lastView,lastDraft,
 away=false,frame=0,unlocked=false,active=false,owner=null,rev=0;
const compared=new Set();
function measure(t){
 const barSize=meta.tickCount/meta.barCount,p=t%barSize;
 return '第 '+(1+Math.floor(t/barSize))+' 小节第 '+(1+Math.floor(p/2))+' 拍'+(p%2?'后半':'');
}
function pickAt(slot){
 const n=draft.lower[slot];
 return {...pick,slot,midi:n?.midi??null,tieOut:n?.tieOut??false};
}
function reflect(){
 const s=pick,local=meta.lowerSlots[s.slot];
 $('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));$('transfer').disabled=!unlocked;
 for(const e of Object.keys(editions))$(e).setAttribute('aria-pressed',String(edition===e));
 $('tool').value=tool;$('slot').value=String(s.slot);$('pitch').value=s.midi==null?'':String(s.midi);
 $('tie').value=String(s.tieOut);$('placement').value=s.placement??'';
 $('witness').value=s.witnessTick==null?'':String(s.witnessTick);$('part').value=part;
 for(const key of ['slot','pitch'])$(key).disabled=tool!=='ink';
 $('tie').disabled=tool!=='ink'||s.slot===meta.lowerSlots.length-1;
 $('placement').disabled=tool!=='placement';$('witness').disabled=tool!=='witness';
 const dest=meta.placements.find(p=>p.id===s.placement)?.label??'未选路线';
 const current=draft.lower[s.slot],next=draft.lower[s.slot+1],saved=current?.midi===s.midi&&current?.tieOut===s.tieOut;
 const join=s.tieOut?(s.midi!=null&&next?.midi===s.midi?'同音可持续':'选连线，未接住同音'):'不连';
 text('selection',tool==='ink'?'A · '+measure(local.at)+' · '+name(s.midi)+' · '+join+' · '+(saved?s.midi==null?'当前空白':'已在草稿':'未写入'):
  tool==='placement'?'交换路线 · '+dest+' · '+(draft.placement===s.placement?'草稿一致':'未写入'):
  '见证点 · '+(s.witnessTick==null?'未选':measure(s.witnessTick))+' · '+(draft.witnessTick===s.witnessTick?'草稿一致':'未写入'));
 if(lastView!==edition||lastDraft!==draft){
  const printed=printedOctaveExchange(meta,draft,edition);
  $('score').replaceChildren(printed.svg);
  $('score-text').replaceChildren(...printed.description.map(v=>make('li',v)));
  $('rows').replaceChildren(...meta.lowerSlots.map((slot,i)=>{
   const n=draft.lower[i],li=make('li',measure(slot.at)+' · A '+name(n.midi)+(n.tieOut?' · 连向下一音':''));
   li.dataset.slot=String(i);if(n.midi!=null)li.dataset.midi=String(n.midi);return li;
  }));
  lastView=edition;lastDraft=draft;
 }
 if(!away&&!$('canvas').hidden)stage?.render({meta,draft,view:edition,tool,selection:{...pick}});
}
function present(){
 const bypass=forced.matches||!stage?.available;
 $('canvas').hidden=bypass;
 $('fallback').hidden=!bypass;
 if(bypass)stage?.suspend?.();else if(!away)stage?.resume?.();
}
function clearResult(){text('result','');delete $('result').dataset.pass;$('errors').replaceChildren();}
function stop(message='',focus=false){
 rev++;audio.stop();active=false;
 if(focus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;if(message)text('audio',message);
}
function setup(){
 compared.clear();score=CASES[id];meta=publicMeta(score);draft=newDraft(score);edition='original';part='both';tool='ink';
 pick={slot:0,midi:null,tieOut:false,placement:null,witnessTick:null};lastDraft=null;
 $('tool').replaceChildren(...Object.entries(focusText).map(([v,t])=>option(v,t)));
 $('slot').replaceChildren(...meta.lowerSlots.map((x,i)=>option(String(i),measure(x.at))));
 $('pitch').replaceChildren(option('','未写音'),...meta.allowedPitches.map(m=>option(String(m),name(m))));
 $('placement').replaceChildren(option('','未选路线'),...meta.placements.map(x=>option(x.id,x.label)));
 $('witness').replaceChildren(option('','未选见证点'),...Array.from({length:meta.tickCount},(_,n)=>option(String(n),measure(n))));
 $('part').replaceChildren(...Object.entries({both:'双部',a:'A 线',b:'B 线'}).map(([v,t])=>option(v,t)));
 text('title',meta.title);
 text('brief',(id==='guide'?'写出 A 线后交换两个声部的实际相对位置。找出允许的弱位级进往返。':'新调、新拍号。写出跨小节的真实连线，在新低音上方找出预备、保持与级进解决。')+
  ' 这只核对本题两声部的局部规则；不是所有四度一律禁止。');
 clearResult();reflect();
}
function draftEdit(key,value){
 if(key==='slot'){if(meta.lowerSlots[value])pick=pickAt(value);}
 else pick={...pick,[key]:value};
 reflect();
}
$('slot').addEventListener('change',e=>draftEdit('slot',Number(e.currentTarget.value)));
$('pitch').addEventListener('change',e=>draftEdit('midi',e.currentTarget.value===''?null:Number(e.currentTarget.value)));
$('tie').addEventListener('change',e=>draftEdit('tieOut',e.currentTarget.value==='true'));
$('placement').addEventListener('change',e=>draftEdit('placement',e.currentTarget.value||null));
$('witness').addEventListener('change',e=>draftEdit('witnessTick',e.currentTarget.value===''?null:Number(e.currentTarget.value)));
$('tool').addEventListener('change',e=>{tool=e.currentTarget.value;reflect();});
$('commit').addEventListener('click',()=>{
 const p=pick,previous=draft;
 if(tool==='ink'){
  draft=put(score,draft,{kind:'pitch',slot:p.slot,midi:p.midi});
  draft=put(score,draft,{kind:'tie',slot:p.slot,tieOut:p.tieOut});
 }else if(tool==='placement'){
  draft=put(score,draft,{kind:'placement',placement:p.placement});
 }else{
  draft=put(score,draft,{kind:'witness',tick:p.witnessTick});
 }
 if(previous!==draft&&tool!=='witness'){compared.clear();if(active)stop('已修改草稿，旧试听停止。');}
 clearResult();reflect();
});
for(const k of Object.keys(editions))$(k).addEventListener('click',()=>{
 if(k===edition)return;
 if(active)stop('换了观看的版本，不自动播放。');
 edition=k;reflect();
});
$('part').addEventListener('change',e=>{if(active)stop('换独听，不自动播放。');part=e.currentTarget.value;reflect();});
for(const k of ['guide','transfer'])$(k).addEventListener('click',()=>{
 if(k===id||k==='transfer'&&!unlocked)return;stop('已经换谱，不自动播放。');id=k;setup();
});
$('reset').addEventListener('click',()=>{stop('已清空草稿。');setup();});
async function listen(version,button){
 stop();
 if($('muted').checked){text('audio','已静音。仍可核对两种写谱与实际数值，不验证听辨。');return;}
 if(version==='exchanged'&&!draft.placement){text('audio','请先写入八度摆位；目前只有原位，尚没有第二版可试听。');return;}
 const plan=auditionPlan(score,draft,{edition:version,part});
 if(!plan?.events.length){text('audio','当前路线没有可播放的谱音。');return;}
 const token=rev,label=editions[version]+' · '+parts[part],canCompare=part==='both'&&draft.lower.every(n=>n.midi!==null)&&(version==='original'||draft.placement!==null);
 active=true;owner=button;$('stop').disabled=false;text('audio','正在启动：'+label+'。');
 try{if(await audio.play(plan,({completed})=>{
  if(token!==rev)return;
  if(completed&&canCompare)compared.add(version);
  stop(completed?label+'播放结束。':'音频中断，已停止。',true);
 })&&token===rev)text('audio','正在试听：'+label+'。');}
 catch{if(token===rev)stop('不能启动本地试听；仍可核对乐谱。',true);}
}
for(const k of Object.keys(editions))$('play-'+k).addEventListener('click',e=>listen(k,e.currentTarget));
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('muted').addEventListener('change',()=>{if(active)stop('静音设置改变，已停止。');});
$('check').addEventListener('click',()=>{
 const g=grade(score,draft,{evidence:compared.size===2&&!$('muted').checked?'audio-comparison':'notated'});
 $('result').dataset.pass=String(g.pass);
 text('result',g.pass?'本题的原谱、交换后相对新低音的写法，以及见证点都符合。':
  '原谱符合不意味着调换到新低音后仍符合。请分别核对。');
 const base=[make('li','谱音：'+(g.checks.complete?'已写齐':'还有未写音')),
  make('li','交换路线：'+(g.checks.exchange?'形成相反的相对位置':'还没有形成相反的相对位置')),
  make('li','原谱：'+(g.original.pass?'符合':'需核对')),
  make('li','互换后：'+(!draft.placement?'先写入交换路线':g.exchanged.pass?'符合':'需核对')),
  make('li','见证点：'+(g.witness.ok?'符合':'需核对'))];
 for(const [id,edition] of [['original',g.original],['exchanged',g.exchanged]])for(const issue of (edition.issues??[]).slice(0,6)){
  const when=Number.isFinite(issue.tick)?measure(issue.tick)+' · ':'',w=edition.windows.find(window=>window.tick===issue.tick);
  const local=w?.bassMidi!=null&&w?.aboveMidi!=null?'低 '+name(w.bassMidi)+'／高 '+name(w.aboveMidi)+'（'+w.semitones+' 半音） · ':'';
  base.push(make('li',editions[id]+'：'+when+local+(issueLabels[issue.code]??'这个局部音程、方向或连线未满足本题。')));
 }
 $('errors').replaceChildren(...base);
 if(g.pass&&id==='guide'){unlocked=true;reflect();}
});
stage=mountOctaveExchange($('canvas'),{onPreview:v=>text('preview',v?.text||''),onPick:v=>{
 if(v.kind==='slot')draftEdit('slot',v.slot);
 else if(v.kind==='pitch')draftEdit('midi',v.midi);
 else if(v.kind==='tie')draftEdit('tieOut',v.tieOut);
 else if(v.kind==='placement')draftEdit('placement',v.placement);
 else if(v.kind==='witness')draftEdit('witnessTick',v.tick);
}});
function leave(){if(frame)cancelAnimationFrame(frame);frame=0;if(away)return;away=true;stage?.suspend?.();stop('离开场景，已停止。');}
function shown(){away=false;present();if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(!away&&!document.hidden)reflect();});}
addEventListener('pagehide',leave);addEventListener('pageshow',shown);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else shown();});
forced.addEventListener?.('change',()=>{present();if(!away)reflect();});
addEventListener('keydown',e=>{if(e.key==='Escape'&&active){e.preventDefault();stop('已停止。',true);}});
try{if(JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true)$('muted').checked=true;}catch{/* default remains local */}
present();setup();
