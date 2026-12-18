import {CASES,STRINGS,DETENTS,publicMeta,newDraft,put,clear,grade,auditionPlan} from './string-harmonic-luthier-model.js';
import {mountStringHarmonics,printedHarmonicScore} from './string-harmonic-luthier-scene.js';
import {harmonicLuthierAudio} from './string-harmonic-luthier-audio.js';

const $=id=>document.getElementById('shl-'+id);
const make=(type,text)=>{const e=document.createElement(type);if(text!=null)e.textContent=text;return e;};
const choice=(value,label)=>{const e=make('option',label);e.value=value;return e;};
const forced=matchMedia('(forced-colors: active)'), audio=harmonicLuthierAudio();
const label={touch:'轻触节点',stop:'按实琴弦'};
const symbols={reference:'原谱音高',draft:'我的实际音高',one:'当前选中的音符'};
let edition='guide',permitted=false,tool='string',stage=null,away=false,restore=0,active=false,serial=0,owner=null;
let score,meta,draft,selection;
const write=(id,message)=>{const e=$(id);if(e.textContent!==message)e.textContent=message;};
function optionList(id,entries,first){
 const e=$(id);e.replaceChildren(choice('',first),...entries.map(([v,t])=>choice(v,t)));
}
function targetRows(){return meta.slots;}
function selectedRow(){return targetRows().find(n=>n.id===selection.slot);}
function listStrings(){
 const items=meta.strings??STRINGS[meta.instrument];
 return Array.isArray(items)?items:Object.entries(items||{}).map(([id,p])=>typeof p==='object'?{id,...p}:{id,note:p});
}
function assignment(slot){return draft.rows.find(n=>n.slot===slot)??null;}
function stopped(message='',restoreFocus=false){
 serial++;audio.stop();active=false;
 if(restoreFocus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;if(message)write('audio',message);
}
function clearGrade(){
 $('result').textContent='';delete $('result').dataset.pass;$('errors').replaceChildren();
}
function RowLabel(row){return '第 '+row.bar+' 小节 · 第 '+row.beat+' 拍 · '+row.note;}
function paint(){
 $('guide').setAttribute('aria-pressed',String(edition==='guide'));
 $('transfer').setAttribute('aria-pressed',String(edition==='transfer'));$('transfer').disabled=!permitted;
 for(const t of ['string','node'])$('tool-'+t).setAttribute('aria-pressed',String(tool===t));
 for(const k of ['slot','string','detent','method'])$(k).value=selection[k]??'';
 $('commit').disabled=!selectedRow()||!selection.string||!selection.detent||!selection.method;
 $('remove').disabled=!assignment(selection.slot);
 $('play-one').disabled=!assignment(selection.slot);
 const text=[selectedRow()?RowLabel(selectedRow()):'未选原谱音',selection.string?selection.string+' 弦':'未选琴弦',
  selection.detent?selection.detent+' 处':'未选触点',selection.method?label[selection.method]:'未选奏法'];
 write('selection',text.join(' · ')+'。只选位置不等于已写入。');
 $('rows').replaceChildren(...targetRows().map(row=>{
  const n=assignment(row.id), e=make('li');
  e.dataset.slot=row.id;
  e.append(make('strong',RowLabel(row)),make('span',n?n.string+' 弦 · '+n.detent+' · '+label[n.method]:'尚未写入'));
  return e;
 }));
 if(!away)stage?.render({meta,draft,tool,selection:{...selection}});
}
function build(){
 score=CASES[edition];meta=publicMeta(score);draft=newDraft(score);
 selection={slot:targetRows()[0]?.id??null,string:null,detent:null,method:null};
 tool='string';
 const printed=printedHarmonicScore(meta);
 $('score').replaceChildren(printed.svg);
 $('score-text').replaceChildren(...printed.description.map(line=>make('li',line)));
 write('title',meta.title);write('brief',edition==='guide'?'小提琴：按每个原谱时点选择空弦来源、物理接触点和真实奏法。原谱不改。':'新谱换成中提琴，弦高、节拍和音序已变；不能照搬小提琴指法。');
 optionList('slot',targetRows().map(n=>[n.id,RowLabel(n)]),'选择原谱音');
 optionList('string',listStrings().map(x=>[x.id,x.id+' · '+x.note]),'选择空弦');
 optionList('detent',DETENTS.map(x=>[x.id,x.label]),'选择从弦枕量的比例');
 optionList('method',Object.entries(label),'区分轻触或按实');clearGrade();paint();
}
function choose(k,v){
 if(active)stopped('更改了所选音，不自动播放。');
 if(k==='slot'){
  const n=assignment(v);
  selection={slot:v||null,string:n?.string??null,detent:n?.detent??null,method:n?.method??null};
 }else selection={...selection,[k]:v||null};
 paint();
}
function updateDraft(next,msg){
 if(active)stopped('已改草稿，旧试听停止。');
 draft=next;clearGrade();write('state',msg);paint();
}
for(const k of ['slot','string','detent','method'])$(k).addEventListener('change',e=>choose(k,e.currentTarget.value));
for(const t of ['string','node'])$('tool-'+t).addEventListener('click',()=>{tool=t;paint();});
for(const k of ['guide','transfer'])$(k).addEventListener('click',()=>{
 if(k===edition||k==='transfer'&&!permitted)return;
 stopped('已换谱，不自动播放。');edition=k;write('state','');build();
});
$('commit').addEventListener('click',()=>{
 const applied=put(score,draft,selection);
 if(applied===draft){write('state','不能把这个组合写成本室可用的一行。核对音符、琴弦和接触点。');return;}
 updateDraft(applied,'只写入当前音符的弦、点位和奏法；原谱音高和时点未改。');
});
$('remove').addEventListener('click',()=>{
 if(assignment(selection.slot))updateDraft(clear(score,draft,selection.slot),'已移除当前音符的指法。');
});
$('reset').addEventListener('click',()=>{
 stopped('已清空试听，未自动播放。');build();write('state','已清空这份谱的指法。');
});
function monitor(id){
 if(id!=='one')return auditionPlan(score,draft,{mode:id,stem:'both'});
 const p=auditionPlan(score,draft,{mode:'draft',stem:'lead'});
 const n=p.events.find(n=>n.id===selection.slot);
 if(!n)return null;
 return {...p,seconds:n.end-n.start,events:[{...n,start:0,end:n.end-n.start}]};
}
async function listen(id,button){
 stopped();
 if($('muted').checked){write('audio','已静音。仍可检查数字化音高和奏法，不能据此证明听辨。');return;}
 let p;
 try{p=monitor(id);}catch{/* invalid plan */}
 if(!p?.events.length){write('audio','这次没有可安全试听的音符。');return;}
 const token=serial;active=true;owner=button;$('stop').disabled=false;write('audio','正在启动：'+symbols[id]+'。');
 try{if(await audio.play(p,()=>{if(token===serial)stopped(symbols[id]+'播放结束。',true);})&&token===serial)
  write('audio','正在试听：'+symbols[id]+'。');}
 catch{if(token===serial)stopped('无法启动本地合成音。',true);}
}
for(const [id,name] of [['play-target','reference'],['play-draft','draft'],['play-one','one']])
 $(id).addEventListener('click',e=>listen(name,e.currentTarget));
$('stop').addEventListener('click',()=>stopped('已停止。',true));
$('muted').addEventListener('change',()=>{if(active)stopped('已停止。');});
const causes={'missing-slot':'尚未写入','wrong-pitch':'实际频率与原谱目标不符','wrong-method':'即使音高正确，也要使用轻触泛音，而不是按实琴弦',
 'not-an-interior-node':'弦枕处不是本练习的内部轻触节点','invalid-draft':'这份草稿不属于当前原谱',
 'invalid-row':'有无效的指法记录','duplicate-slot':'同一音符有重复记录'};
$('check').addEventListener('click',()=>{
 const result=grade(score,draft);
 $('result').dataset.pass=String(result.pass);
 write('result',result.pass?'本谱音高和所要求的轻触泛音奏法均通过。':'未全部通过。音高对和奏法对是两个不同条件。');
 const issueList=result.issues.map(i=>{
  const row=targetRows().find(r=>r.id===i.slot);
  return make('li',(row?RowLabel(row)+'：':'')+(causes[i.code]??'请核查所写接触方式和原谱目标。'));
 });
 const evidence=result.results.filter(x=>x.tone?.ok).map(x=>{
  const row=targetRows().find(r=>r.id===x.slot),t=x.tone,delta=x.deltaCents;
  const text=RowLabel(row)+'：实际 '+t.hz.toFixed(2)+' Hz，偏差 '+(delta>=0?'+':'')+delta.toFixed(2)+
   ' 音分。音高 '+(x.pitch?'符合':'不符')+'；奏法 '+(x.method?'符合':'不符')+
   (t.partial?'（第 '+t.partial+' 分音）':'')+'。';
  const li=make('li',text);li.dataset.pitch=String(x.pitch);li.dataset.method=String(x.method);return li;
 });
 $('errors').replaceChildren(...issueList,...evidence);
 if(result.pass&&edition==='guide'){permitted=true;paint();}
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&active){e.preventDefault();stopped('已停止。',true);}});
stage=mountStringHarmonics($('canvas'),{onPick:v=>{
 if(v.kind==='string')choose('string',v.string);
 else if(v.kind==='detent')choose('detent',v.detent);
}});
function presentation(){
 const native=stage?.available===false||forced.matches;
 $('canvas').hidden=native;$('fallback').hidden=!native;
 if(native)stage?.suspend?.();else if(!away)stage?.resume?.();
}
function leave(){
 if(restore)cancelAnimationFrame(restore);restore=0;
 if(away)return;away=true;
 stage?.suspend?.();stopped('已离开琴弦台，不自动播放。');
}
function returnToRoom(){
 away=false;presentation();if(restore)cancelAnimationFrame(restore);
 restore=requestAnimationFrame(()=>{restore=0;if(!away&&!document.hidden)paint();});
}
forced.addEventListener?.('change',presentation);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else returnToRoom();});
addEventListener('pagehide',leave);
addEventListener('pageshow',returnToRoom);
try{if(JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true)$('muted').checked=true;}catch{/* preference unavailable */}
presentation();build();
