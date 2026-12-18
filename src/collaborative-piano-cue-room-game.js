import {CASES,publicMeta,newDraft,put,grade,auditionPlan,takeEvidence} from './collaborative-piano-cue-room-model.js';
import {mountCollaborativePiano,printedCollaborativePiano} from './collaborative-piano-cue-room-scene.js';
import {collaborativePianoAudio} from './collaborative-piano-cue-room-audio.js';
const $=id=>document.getElementById('cpc-'+id),make=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n;};
const say=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t;};
const forced=matchMedia('(forced-colors: active)'),audio=collaborativePianoAudio();
const edgeLabel={start:'起点',end:'松开',pitch:'和弦音'};
const parts={mix:'歌声与钢琴',voice:'固定声部',piano:'草稿钢琴'};
const compactParts={mix:'合听',voice:'唱线',piano:'钢琴'};
const heard=new Set(),exposure=new Set();
try{for(const k of ['guide','transfer'])if(sessionStorage.getItem('cpc-evidence:'+k)==='yes')exposure.add(k);}catch{/* local page fallback */}
let id='guide',score,meta,draft,selection,take='a',part='mix',evidenceShown=false,unlocked=false,
 stage=null,away=false,frame=0,playing=false,owner=null,rev=0;
const opt=(v,t)=>{const n=make('option',t);n.value=v;return n;};
const signed=n=>n<0?String(n):'+'+n;
const panel=k=>meta.panels.find(x=>x.id===k);
const anchor=k=>meta.anchors.find(x=>x.id===k);
const shortAnchor=k=>{
 const a=anchor(k);if(!a)return '未选锚点';
 if(a.kind==='grid')return '匀速格 '+a.tick;
 return a.id.split(':')[0].toUpperCase()+(a.kind==='on'?' 起':' 收');
};
const keyText=m=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][m%12]+(Math.floor(m/12)-1);
const setOptions=(id,next)=>{
 const n=$(id),key=JSON.stringify(next);
 if(n.dataset.options===key)return;
 n.dataset.options=key;n.replaceChildren(...next.map(([v,label])=>opt(v,label)));
};
function present(){
 const native=stage?.available===false||forced.matches;
 $('canvas').hidden=native;$('fallback').hidden=!native;
 if(native)stage?.suspend?.();else if(!away)stage?.resume?.();
}
function selectedFrom(panelId,edge,pitchSlot=0){
 const current=draft.panels[panelId];
 const timing=edge==='pitch'?null:current[edge];
 return {panel:panelId,edge,anchor:timing?.anchor??null,offsetMs:timing?.offsetMs??null,pitchSlot,midi:current.pitches[pitchSlot]??null};
}
function describe(panelId){
 const s=draft.panels[panelId],p=panel(panelId);
 const fmt=e=>e?anchor(e.anchor)?.label+' '+signed(e.offsetMs)+' ms':'尚未写入';
 const p0=s.pitches.map(x=>x==null?'未写':keyText(x)).join('、');
 return p.title+'：'+fmt(s.start)+(panelId==='return'?' · 固定持续 '+p.gateMs+' ms':' → '+fmt(s.end))+' · 上声部 '+p0;
}
function reflect(){
 const s=selection,p=panel(s.panel),pitch=s.edge==='pitch';
 $('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));$('transfer').disabled=!unlocked;
 $('panel').value=s.panel;
 setOptions('edge',Object.entries(edgeLabel).filter(([k])=>s.panel!=='return'||k!=='end'));
 $('edge').value=s.edge;
 const offsets=s.edge==='end'?meta.endOffsets:meta.startOffsets;
 setOptions('offset',[['','选择相对毫秒'],...offsets.map(n=>[String(n),signed(n)+' ms'])]);
 $('anchor').disabled=pitch;$('offset').disabled=pitch;
 $('anchor').value=s.anchor??'';$('offset').value=s.offsetMs==null?'':String(s.offsetMs);
 $('pitch-slot').disabled=!pitch;$('pitch').disabled=!pitch;
 $('pitch-slot').value=String(s.pitchSlot);$('pitch').value=s.midi==null?'':String(s.midi);
 const old=draft.panels[s.panel];
 const removing=pitch?s.midi==null&&old.pitches[s.pitchSlot]!=null:!s.anchor&&old[s.edge]!=null;
 $('commit').disabled=pitch?s.midi==null&&!removing:(!s.anchor||s.offsetMs==null)&&!removing;
 say('commit',removing?'清除此项':'提交钢琴');
 $('take').value=take;$('part').value=part;
 $('evidence-toggle').setAttribute('aria-expanded',String(evidenceShown));$('evidence-panel').hidden=!evidenceShown;
 say('selection',p.title+' · '+edgeLabel[s.edge]+' · '+
  (pitch?'音槽 '+(s.pitchSlot+1)+'：'+(s.midi==null?'未选音':keyText(s.midi)):
   shortAnchor(s.anchor)+' '+(s.offsetMs==null?'未选偏移':signed(s.offsetMs)+' ms')));
 $('panels').replaceChildren(...meta.panels.map(p=>{
  const row=make('li');row.append(make('strong',p.title+'。'),make('p',p.brief),make('p',p.harmonyText),make('p',describe(p.id)));return row;
 }));
 if(!away)stage?.render({meta,draft,take,selection:{...s}});
}
function clearGrade(){say('result','');delete $('result').dataset.pass;$('errors').replaceChildren();}
function stop(message='',focus=false){
 rev++;audio.stop();playing=false;
 if(focus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;if(message)say('audio',message);
}
function setup(){
 score=CASES[id];meta=publicMeta(score);draft=newDraft(score);selection=selectedFrom('return','start');take='a';part='mix';
 evidenceShown=false;heard.clear();
 setOptions('panel',meta.panels.map(p=>[p.id,p.title]));
 setOptions('anchor',[['','选纸面锚点'],...meta.anchors.map(a=>[a.id,a.label])]);
 setOptions('pitch-slot',[['0','上声部 1'],['1','上声部 2']]);
 setOptions('pitch',[['','选择一个音'],...meta.upperPitches.map(n=>[String(n),keyText(n)])]);
 setOptions('take',[['a','A 版'],['b','B 版']]);setOptions('part',Object.entries(compactParts));
 const printed=printedCollaborativePiano(meta);
 $('score').replaceChildren(printed.svg);$('score-text').replaceChildren(...printed.description.map(x=>make('li',x)));
 $('evidence-data').replaceChildren();
 say('title',meta.title);
 say('brief','在两条固定的原创合成声部中使用同一套钢琴安排。按原谱事件锚定时点，不改歌声，也不会模拟真人对你的反应。'+
  (id==='guide'?'第一个入口跟随声部；之后钢琴独自接起，并持续跨过下一次声部起音。':'新拍号与节奏分组。贴住一次固定时钟不足以在两条演示中成立。'));
 clearGrade();reflect();
}
function choose(field,value){
 const s=selection;
 if(field==='panel'){
  const next=panel(value);if(!next)return;
  selection=selectedFrom(next.id,next.id==='return'&&s.edge==='end'?'start':s.edge,s.pitchSlot);
 }else if(field==='edge'){
  if(!Object.hasOwn(edgeLabel,value)||s.panel==='return'&&value==='end')return;
  selection=selectedFrom(s.panel,value,s.pitchSlot);
 }else if(field==='pitchSlot'){
  if(value!==0&&value!==1)return;
  selection=selectedFrom(s.panel,'pitch',value);
 }else selection={...s,[field]:value};
 reflect();
}
for(const k of ['panel','edge','anchor'])$(k).addEventListener('change',e=>choose(k,e.currentTarget.value||null));
$('offset').addEventListener('change',e=>choose('offsetMs',e.currentTarget.value===''?null:Number(e.currentTarget.value)));
$('pitch-slot').addEventListener('change',e=>choose('pitchSlot',Number(e.currentTarget.value)));
$('pitch').addEventListener('change',e=>choose('midi',e.currentTarget.value===''?null:Number(e.currentTarget.value)));
$('commit').addEventListener('click',()=>{
 const s=selection;
 if(s.edge==='pitch'){
  if(s.midi==null&&draft.panels[s.panel].pitches[s.pitchSlot]==null)return;
  draft=put(score,draft,{kind:'pitch',panel:s.panel,slot:s.pitchSlot,midi:s.midi});
 }else{
  if(s.anchor&&s.offsetMs==null||!s.anchor&&draft.panels[s.panel][s.edge]==null)return;
  draft=put(score,draft,{kind:'edge',panel:s.panel,edge:s.edge,anchor:s.anchor,offsetMs:s.offsetMs});
 }
 if(playing)stop('修改钢琴草稿，已停止旧试听。');
 heard.clear();clearGrade();reflect();
});
$('reset').addEventListener('click',()=>{stop('清空钢琴草稿。');setup();});
for(const k of ['guide','transfer'])$(k).addEventListener('click',()=>{
 if(k===id||k==='transfer'&&!unlocked)return;stop('换成新谱，不自动播放。');id=k;setup();
});
$('take').addEventListener('change',e=>{
 if(playing)stop('换演示，不会自动播放。');take=e.currentTarget.value;
 if(evidenceShown)evidence();reflect();
});
$('part').addEventListener('change',e=>{
 if(playing)stop('换独听声部，不会自动播放。');part=e.currentTarget.value;reflect();
});
$('play').addEventListener('click',async e=>{
 stop();if($('muted').checked){say('audio','已静音。可按谱面时点核对，不会记录为完整试听。');return;}
 const which=take,mode=part,p=auditionPlan(score,draft,{take:which,part:mode});
 if(!p?.events.length){say('audio','这一演示与独听选择没有可播放音符。');return;}
 const mark=rev,label='演示 '+which.toUpperCase()+' · '+parts[mode];playing=true;owner=e.currentTarget;$('stop').disabled=false;
 say('audio','正在启动：'+label+'。');
 try{if(await audio.play(p,({completed})=>{
  if(rev!==mark)return;
  if(completed&&mode==='mix')heard.add(which);
  stop(completed?label+'播放完毕。':'声音中断。未记为完整试听。',true);
 })&&rev===mark)say('audio','正在试听：'+label+'。');}
 catch{if(rev===mark)stop('本地试听无法启动；可以打开谱面时点。',true);}
});
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('muted').addEventListener('change',()=>{if(playing)stop('已停止。');});
function evidence(){
 const e=takeEvidence(score,take),rows=e.source;
 $('evidence-data').replaceChildren(...rows.map(n=>make('li',
  (n.id??n.note??'音符')+' · '+(n.startMs??n.onsetMs??n.on)+'–'+(n.endMs??n.offMs??n.off)+' ms')));
}
$('evidence-toggle').addEventListener('click',()=>{
 evidenceShown=!evidenceShown;
 if(evidenceShown){exposure.add(id);try{sessionStorage.setItem('cpc-evidence:'+id,'yes');}catch{/* page only */}evidence();clearGrade();}
 else $('evidence-data').replaceChildren();
 reflect();
});
$('check').addEventListener('click',()=>{
 const noted=exposure.has(id);
 if(!noted&&(!heard.has('a')||!heard.has('b'))){say('result','请完整比较演示 A 与 B 的合听，或主动开启谱面时点。');return;}
 const r=grade(score,draft,{evidence:noted?'notated':'audio-comparison'});
 $('result').dataset.pass=String(r.pass);
 say('result',(r.pass?'同一钢琴安排在两条演示均符合本题。':'同一草稿还不能适用于两条演示。')+
  (noted?' 已看过谱面时点。':' 已完成两条合听，不等于通过真人合奏或听力验收。'));
 const faults={integrity:'草稿记录不完整',complete:'有未写完的钢琴段',harmony:'钢琴和声不符合本题条件',
  safeIntervals:'钢琴画线有反向或不安全地互盖',returnTogether:'随唱接入没有与真实入口相合',
  leadAfterRelease:'领入没有在上一次收音后按本题范围发生',carryThroughPickup:'同一个钢琴音没有连续跨过下一个声部起音',
  closeTogether:'尾句没有一起进入',sharedCutoff:'钢琴与尾句没有在同一时点收音'};
 $('errors').replaceChildren(...r.issues.map(x=>make('li',(x.take?'演示 '+x.take.toUpperCase()+'：':'')+(faults[x.code]??'请重新核对该段。'))));
 if(r.pass&&id==='guide'){unlocked=true;reflect();}
});
stage=mountCollaborativePiano($('canvas'),{onPreview:v=>say('preview',v?.kind==='clear'?'':(v?.text||'')),onPick:v=>{
 if(v.kind==='panel')choose('panel',v.panel);
 else if(v.kind==='edge')choose('edge',v.edge);
 else if(v.kind==='anchor')choose('anchor',v.anchor);
 else if(v.kind==='pitch-slot')choose('pitchSlot',v.pitchSlot);
}});
function leave(){if(frame)cancelAnimationFrame(frame);frame=0;if(away)return;away=true;stage?.suspend?.();stop('离开后不再播放。');}
function shown(){away=false;present();if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(!away&&!document.hidden)reflect();});}
addEventListener('pagehide',leave);addEventListener('pageshow',shown);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else shown();});
forced.addEventListener?.('change',present);
addEventListener('keydown',e=>{if(e.key==='Escape'&&playing){e.preventDefault();stop('已停止。',true);}});
try{if(JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true)$('muted').checked=true;}catch{/* unavailable preference */}
present();setup();
