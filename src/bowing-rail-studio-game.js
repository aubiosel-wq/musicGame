import {CASES,DIRECTIONS,publicMeta,emptyDraft,appendStroke,removeStroke,setRetake,grade,auditionPlan} from './bowing-rail-studio-model.js';
import {mountBowingRail,printedBowingScore} from './bowing-rail-studio-scene.js';
import {bowingAudio} from './bowing-rail-studio-audio.js';
const $=id=>document.getElementById('brs-'+id),create=(tag,t)=>Object.assign(document.createElement(tag),{textContent:t});
const audio=bowingAudio(),forced=matchMedia('(forced-colors: active)'),canvas=$('canvas');
const cases=Object.fromEntries(['guide','transfer'].map(id=>[id,{draft:emptyDraft(),undo:[],draftId:0,selected:'',mode:'sound',
 edits:{sound:null,retake:null},part:'both',which:'start'}]));
const upwards={'D':'下弓（向弓尖）','U':'上弓（向弓根）'};
const names={both:'两条声部',bow:'弓轨声部',support:'支撑声部'};
let mode='guide',unlocked=false,outOfView=document.hidden,restoreFrame=0,busy=false,owner=null,revision=0;
const c=()=>CASES[mode],meta=()=>publicMeta(c()),q=()=>cases[mode];
function windows(kind=q().mode){const m=meta();return kind==='retake'?{starts:m.retakeTicks,ends:m.retakeTicks}:{starts:m.strokeStarts,ends:m.strokeEnds};}
function editor(){
 const view=q(),state=view.edits[view.mode];
 if(state)return state;
 const w=windows();
 return view.edits[view.mode]={start:w.starts[0],end:w.ends.find(t=>t>w.starts[0])??w.ends.at(-1),from:meta().rail[0],to:meta().rail[0],dir:null};
}
const stage=mountBowingRail(canvas,{onPick(a){
 if(a.kind!=='endpoint'||!['start','end'].includes(a.which))return;
 if(a.which!=='start'&&a.which!=='end')return;
 const e=editor(),w=windows(),pool=a.which==='start'?w.starts:w.ends,[lo,hi]=meta().rail;
 if(!pool.includes(a.tick)||!Number.isInteger(a.position)||a.position<lo||a.position>hi)return;
 q().which=a.which;
 if(a.which==='start'){e.start=a.tick;e.from=a.position;}
 else{e.end=a.tick;e.to=a.position;}
 $('state').textContent='只移动候选端点，还没有写入新的弓段。';update();
}});
function draw(){
 if(!stage||outOfView||canvas.hidden)return;
 const s=q(),e=editor();
 stage.render({meta:meta(),draft:s.draft,selection:{which:s.which,start:e.start,end:e.end,from:e.from,to:e.to,mode:s.mode,dir:e.dir},selectedStroke:s.selected});
}
function presentation(){
 const shown=!!stage&&!forced.matches;canvas.hidden=!shown;$('fallback').hidden=shown;
 if(!shown||outOfView)stage?.suspend();
 draw();if(shown&&!outOfView)stage.resume();
}
forced.addEventListener?.('change',presentation);
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional preference */}
const steps=t=>'第 '+t+' 格';
const rail=n=>n===meta().rail[0]?'0 · 弓根':n===meta().rail[1]?n+' · 弓尖':String(n);
function opts(id,values,value){
 $(id).replaceChildren(...values.map(([v,t])=>new Option(t,String(v))));$(id).value=value??'';
}
const scope=document.createElement('details'),bullets=document.createElement('ul'),credit=create('p','课程与写谱参考：');
for(const text of [
 '这两份原创练习中，指定连弓组用一次连续接触；接触中音高可以改变，不能把每个新音都等同于重起弓。',
 '按本室标准，下弓从弓根方向走向弓尖，上弓相反。弓尖／弓根位置是模拟坐标，字符 D/U 也必须与轨迹相符；单凭合成声音不能判断弓向。',
 '若相邻两个开始标记要求同向，用既有休止作静默复位，真正连回下一次接触的位置。练习中的位置、距离、速度边界不是身体动作或演奏健康建议。',
 '原谱试听仅用中性的连续接触示意，不送出正确弓段；听改稿可以听见过早重起，但不能把方向当作音色答案。',
])bullets.append(create('li',text));
for(const [name,url] of [['Berklee · 配器','https://college.berklee.edu/courses/cm-231'],['Philharmonia · 小提琴','https://philharmonia.co.uk/resources/instruments/violin/'],['MusicXML · 下弓／上弓','https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/down-bow/']]){
 const a=create('a',name);a.href=url;credit.append(a,'　');
}
scope.append(create('summary','读谱面界限与声音的区别'),bullets,credit);$('brief').after(scope);
function loadScore(){
 const p=printedBowingScore(meta()),box=$('score');
 box.replaceChildren();if(p?.svg&&typeof p.svg==='object'&&typeof p.svg.nodeType==='number')box.append(p.svg);
 const desc=Array.isArray(p?.description)?p.description:[p?.description??'原谱信息见谱面。'];
 $('score-text').replaceChildren(...desc.map(t=>create('li',t)));
}
function controls(){
 const s=q(),e=editor(),w=windows(),[lo,hi]=meta().rail,
 p=Array.from({length:hi-lo+1},(_,i)=>[i+lo,rail(i+lo)]);
 opts('start-tick',w.starts.map(t=>[t,steps(t)]),e.start);opts('end-tick',w.ends.map(t=>[t,steps(t)]),e.end);
 opts('start-pos',p,e.from);opts('end-pos',p,e.to);
 const choices=Array.isArray(DIRECTIONS)?DIRECTIONS:['D','U'];
 opts('direction',[['','选择标记的弓向'],...choices.map(k=>[k,upwards[k]??k])],e.dir);
}
function clearGrade(){
 $('result').textContent='';delete $('result').dataset.pass;$('errors').replaceChildren();
}
function reflect(){
 const s=q(),e=editor();
 $('mode').value=s.mode;
 $('start-tick').value=String(e.start);$('end-tick').value=String(e.end);$('start-pos').value=String(e.from);$('end-pos').value=String(e.to);
 $('voice').value=s.part;$('direction').value=e.dir??'';$('selected-stroke').value=s.selected;
 $('edit-start').setAttribute('aria-pressed',String(s.which==='start'));$('edit-end').setAttribute('aria-pressed',String(s.which==='end'));
 for(const id of ['guide','transfer'])$(id).setAttribute('aria-pressed',String(id===mode));
 $('transfer').disabled=!unlocked;
}
function detail(){
 const s=q(),e=editor(),d=s.draft;
 $('location').textContent=(s.mode==='sound'?'接触弓段':'静默复位')+' · '+steps(e.start)+'–'+e.end+' · 位置 '+e.from+' → '+e.to+'。';
 const moves=d.strokes.map(n=>create('li',steps(n.start)+'–'+n.end+' · '+(upwards[n.dir]??n.dir)+' · '+n.from+' → '+n.to));
 if(d.retake){const x=d.retake;moves.push(create('li','静默复位 · '+steps(x.start)+'–'+x.end+' · '+x.from+' → '+x.to));}
 if(!moves.length)moves.push(create('li','还没有写入弓段或静默复位。'));
 $('strokes').replaceChildren(...moves);
}
function update(){
 const s=q(),e=editor(),d=s.draft;
 opts('selected-stroke',[['','新弓段（不替换）'],...d.strokes.map(n=>[n.id,steps(n.start)+'–'+n.end+' · '+(upwards[n.dir]??n.dir)])],s.selected);
 reflect();
 $('direction').disabled=s.mode==='retake';
 $('selected-stroke').disabled=s.mode==='retake';
 $('commit').disabled=e.end<=e.start||e.from===e.to||s.mode==='sound'&&!(e.dir==='D'||e.dir==='U');
 $('remove').disabled=s.mode==='retake'?!d.retake:s.selected==='';
 $('undo').disabled=s.undo.length===0;
 $('play').disabled=d.strokes.length===0&&s.part==='bow';
 detail();draw();
}
function settings(){
 const m=meta();
 const localKey={'D major':'D大调','F major':'F大调'}[m.key]??m.key;
 $('title').textContent=m.title+' · '+localKey+' · '+m.meter;
 $('brief').textContent='依谱写声部：先摆两个时间／弓位置端点，再明确写入。更换端点只改候选；复位只在休止内操作。是否合格看实际路径，不靠猜音色。';
 $('mode').value=q().mode;
 controls();loadScore();update();
}
function stop(text='',returnFocus=false){
 ++revision;audio.stop();busy=false;
 if(returnFocus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;
 if(text)$('audio').textContent=text;
}
function mutation(next,text,focus=null){
 const s=q();if(busy)stop('已改动弓轨，原试听已停止。');
 s.undo.push(s.draft);if(s.undo.length>40)s.undo.shift();
 s.draft=next;clearGrade();$('state').textContent=text;update();if(focus)focus.focus({preventScroll:true});
}
function setPart(key){
 if(!Object.hasOwn(names,key))return;
 if(busy)stop('已更换试听声部，原试听停止。');q().part=key;update();
}
function commit(){
 if($('commit').disabled)return;
 const s=q(),e=editor();
 if(s.mode==='retake'){
  const a=setRetake(c(),s.draft,{start:e.start,end:e.end,from:e.from,to:e.to});
  if(!a.ok){$('state').textContent='这组复位端点没有写入，请核对字段。';return;}
  mutation(a.draft,'已写静默复位。它不在录音里发出音。');return;
 }
 const id=s.selected||('stroke-'+(++s.draftId));
 const a=appendStroke(c(),s.draft,{id,start:e.start,end:e.end,from:e.from,to:e.to,dir:e.dir});
 if(!a.ok){$('state').textContent='这组弓段端点没有写入，请核对字段与弓段上限。';return;}
 s.selected='';mutation(a.draft,'已写入弓段。要修改旧弓段，可从列表选回那一条。');
}
function remove(){
 const s=q(),give=$('commit');
 if($('remove').disabled)return;
 if(s.mode==='retake'){
  const a=setRetake(c(),s.draft,null);if(a.ok)mutation(a.draft,'已撤下静默复位。',give);
 }else{
  const next=removeStroke(s.draft,s.selected);s.selected='';mutation(next,'已撤下所选弓段。',$('selected-stroke'));
 }
}
function kind(which){
 const s=q();if(!['sound','retake'].includes(which)||s.mode===which)return;
 s.mode=which;s.which='start';controls();update();$('state').textContent='已切换编辑工具，草稿没有改动。';
}
async function listen(isPlain,button){
 stop();
 if($('muted').checked){$('audio').textContent='已静音，可读谱和核对轨迹。';return;}
 const p=auditionPlan(c(),q().draft,{mode:isPlain?'plain':'draft',part:q().part});
 if(!p?.segments?.length&&!p?.support?.length){$('audio').textContent='这条声部目前没有可发声的草稿接触。';return;}
 document.dispatchEvent(new Event('brs-start-audio'));
 const rev=revision,label=(isPlain?'原谱中性示意':'已写弓轨')+' · '+names[q().part];
 busy=true;owner=button;$('stop').disabled=false;$('audio').textContent='正在启动：'+label+'。';
 try{if(await audio.play(p,()=>{if(rev===revision)stop(label+'播放结束。',true);})&&rev===revision)$('audio').textContent='正在试听：'+label+'。';}
 catch{if(rev===revision)stop('音频不能启动；仍可读谱及检查。',true);}
}
for(const id of ['guide','transfer'])$(id).addEventListener('click',()=>{
 if(id===mode||id==='transfer'&&!unlocked)return;
 stop('已换谱，不自动播放。');mode=id;clearGrade();$('state').textContent='';settings();
});
$('mode').addEventListener('change',e=>kind(e.currentTarget.value));
$('direction').addEventListener('change',e=>{editor().dir=e.currentTarget.value||null;update();});
for(const [id,key] of [['start-tick','start'],['end-tick','end'],['start-pos','from'],['end-pos','to']])
 $(id).addEventListener('change',e=>{editor()[key]=Number(e.currentTarget.value);update();});
for(const id of ['start','end'])$('edit-'+id).addEventListener('click',()=>{q().which=id;update();});
$('selected-stroke').addEventListener('change',e=>{
 const s=q();s.selected=e.currentTarget.value;
 const n=s.draft.strokes.find(x=>x.id===s.selected);
 if(n){s.edits.sound={start:n.start,end:n.end,from:n.from,to:n.to,dir:n.dir};$('state').textContent='已载入这条弓段。再次写入才会替换原记录。';}
 else $('state').textContent='已选择写入新弓段，原轨迹没有被替换。';
 update();
});
$('commit').addEventListener('click',commit);
$('remove').addEventListener('click',remove);
$('undo').addEventListener('click',()=>{
 const s=q();if(!s.undo.length)return;
 if(busy)stop('已撤回改动，旧试听停止。');
 s.draft=s.undo.pop();s.selected='';clearGrade();$('state').textContent='已撤回一次实际写入。';update();
});
$('reset').addEventListener('click',()=>{
 const s=q();s.selected='';mutation(emptyDraft(),'已清空弓轨草稿；原谱音符没有改变。');
});
$('plain').addEventListener('click',e=>listen(true,e.currentTarget));
$('play').addEventListener('click',e=>listen(false,e.currentTarget));
$('voice').addEventListener('change',e=>setPart(e.currentTarget.value));
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('muted').addEventListener('change',()=>{if(busy)stop('已停止。');});
// Only explicit, unmuted auditions transfer ownership; an annex edit does not.
document.addEventListener('btr-start-audio',()=>{if(busy)stop('已切换到单音震音接力台的试听。',true);});
const sections={input:'输入',coverage:'原谱时段',notation:'连弓谱面',direction:'弓向',rail:'位置和距离',retake:'静默复位'};
const problems={
 'draft-input':'草稿字段不完整。','stroke-limit':'弓段数量超过本练习限制。','stroke-input':'这条弓段端点或方向缺失。',
 'stroke-id-duplicate':'此弓段编号重复。','retake-input':'静默复位的字段不完整。',
 'stroke-start':'弓段须从原谱的起音边界开始。','stroke-end':'弓段须结束在原谱音符的末端。',
 'stroke-crosses-rest':'接触弓段不能穿过已有的印刷休止。','motion-sign':'弓向标记与实际位置移动方向相反。',
 'stroke-travel':'这条弓段行程短到无法覆盖此段练习时值，或超过本题轨迹长度限制。',
 'score-note-uncovered':'原谱这个音还没有落进一条完整接触轨迹。','score-note-overlap':'同一原谱音被两个拟写弓段覆盖。',
 'new-bow-boundary':'本次标明的独立起音需要从这里开始一弓。','protected-slur':'不能在这条指定连弓的内部提前重起。',
 'printed-direction':'实际选的弓向与此处标记不同。','initial-position':'第一弓须从本谱给定的起始位置开始。',
 'stroke-overlap':'两个接触弓段占用了重叠的时间。','rail-discontinuity':'相邻两弓之间跳过了真实的上一端位置。',
 'adjacent-alternation':'继续接触时，相邻两条弓段不能同方向换起而未安排复位。',
 'retake-rest':'静默复位必须完全在印刷休止以内。','retake-duration':'这个复位窗太短，未满足本练习的两格条件。',
 'retake-position':'复位应把上一弓末位连接到下一弓起位。','retake-direction':'复位必须沿下一弓的相反方向移动。',
 'retake-required':'本处两个起弓要求同向，需要在已有休止静默复位。','rest-teleport':'休止两侧的位置改变了，但没有真实的复位轨迹。',
};
$('check').addEventListener('click',()=>{
 clearGrade();const a=grade(c(),q().draft);$('result').dataset.pass=String(a.pass);
 $('result').textContent=a.pass?'这条弓路在本题保持了规定连弓、方向、轨迹及静默复位。并不据此判断实际演奏。':'先核对下面涉及的谱面与位置。听起来一样也不代表弓向标记正确。';
 $('errors').replaceChildren(...a.issues.map(x=>create('li',(sections[x.section]??'当前弓段')+
  (Number.isInteger(x.tick)?' · '+steps(x.tick):'')+'：'+(problems[x.code]??'这一处与本题的轨迹或时值判据不相符。'))));
 if(a.pass&&mode==='guide'){unlocked=true;$('transfer').disabled=false;}
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&busy){e.preventDefault();stop('已停止。',true);}});
function cancelRestore(){if(restoreFrame)cancelAnimationFrame(restoreFrame);restoreFrame=0;}
const leave=()=>{cancelRestore();if(outOfView)return;const msg=busy?'离开画面，试听已停止。':'尚未试听。';outOfView=true;stage?.suspend();stop(msg);};
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else{outOfView=false;presentation();}});
addEventListener('pagehide',leave);
addEventListener('pageshow',()=>{
 outOfView=false;presentation();cancelRestore();
 restoreFrame=requestAnimationFrame(()=>{restoreFrame=0;if(!outOfView&&!document.hidden)reflect();});
});
presentation();settings();
