import {CASES,DRUMS,DRUM_IDS,publicMeta,pitchOptions,nameOf,emptyDraft,grade,auditionPlan} from './timpani-change-deck-model.js';
import {mountTimpani} from './timpani-change-deck-scene.js';
import {timpaniAudio} from './timpani-change-deck-audio.js';
const idOf={'clear-assign':'unassign','marker-start':'mark-start','marker-end':'mark-end','add-change':'save-change','change-row':'change-id','source-text':'score-text',draft:'draft-audio',solo:'drum-audio'};
const $=id=>document.getElementById('tcd-'+(idOf[id]??id)),item=(tag,t)=>Object.assign(document.createElement(tag),{textContent:t});
const states=Object.fromEntries(['guide','transfer'].map(id=>[id,{draft:emptyDraft(),drum:'32',event:'',mark:'start',tick:0,edit:{from:0,to:0,midi:null,selected:''},next:0}]));
const audio=timpaniAudio(),canvas=$('canvas'),forced=matchMedia('(forced-colors: active)');
let mode='guide',passed=false,busy=false,revision=0,owner=null,outOfView=document.hidden,restoreFrame=0;
const c=()=>CASES[mode],s=()=>states[mode],meta=()=>publicMeta(c());
const score=()=>meta().score;
const loc=t=>'第 '+t+' 格';
const bowl=d=>DRUMS[d]?.label??d;
const what={strike:'击奏',roll:'持续滚奏'};
function selected(){return score().find(e=>e.id===s().event)??null;}
const stage=mountTimpani(canvas,{
 onPick(e){
  if(e.kind==='drum')chooseDrum(e.drum);
  else if(e.kind==='note')chooseNote(e.id);
  else if(e.kind==='tick')markTime(e.tick);
 },
 onStep(delta){markTime(s().tick+delta);},
});
const scope=document.createElement('details'),rules=document.createElement('ul'),links=item('p','技术资料：');
const references=[
 ['Yamaha · TP-4300R 系列与尺寸','https://usa.yamaha.com/products/musical_instruments/percussion/timpani/tp-4300r/lineup.html'],
 ['Yamaha · 厂方书写音域图','https://usa.yamaha.com/files/download/other_assets/6/797756/TP8300R_TP7300R_TP6300R_TP4300R_owners_manual_EN_B0.pdf#page=8'],
 ['ACTOR · 编配中的定音鼓','https://timbreandorchestration.org/isfee/extreme-orchestration/percussion/drums'],
];
for(const [n,h] of references){const a=item('a',n);a.href=h;links.append(a,'　');}
rules.append(...[
 '此处模拟四个型号各自的书写音域。相同的音落在重叠音域时，可能有多个正确的鼓位分配；同一个鼓不能同时承担两条任务。',
 '五秒是本室的练习约束，不是普遍可实现的演奏速度。只有一个调音操作者，并且不能改动同一鼓还要保留的真实滚奏。窗口以开始和结束两条边界表示；结束后才生效。',
 '参考只发原谱的中心声，不指示该放哪只鼓；草稿用空间分声道。试听与规则检查都使用合成声音，不评价真实定音鼓触感或演奏能力。',
].map(t=>item('li',t)));
scope.append(item('summary','读鼓位、定音窗与试听范围'),rules,links);$('brief').after(scope);
function draw(){
 if(!stage||canvas.hidden||outOfView)return;
 const q=s();stage.render({meta:meta(),selected:{drum:q.drum,event:q.event,mark:q.mark,tick:q.tick},
  changes:q.draft.changes.map(x=>({...x})),assignments:{...q.draft.assignments}});
}
function presentation(){
 const shown=!!stage&&!forced.matches;canvas.hidden=!shown;$('fallback').hidden=shown;
 if(!shown||outOfView)stage?.suspend();
 draw();if(shown&&!outOfView)stage.resume();
}
forced.addEventListener?.('change',presentation);
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional preference */}
function clearGrade(){
 $('result').textContent='';delete $('result').dataset.pass;
 $('errors').replaceChildren();
}
function option(list,id,value){
 $(id).replaceChildren(...list.map(([key,name])=>new Option(name,String(key))));
 $(id).value=value??'';
}
function pitches(){
 const q=s();
 option([
  ['','选择新的定音'],
  ...pitchOptions(q.drum).map(p=>[p.midi,p.note]),
 ],'pitch',q.edit.midi);
}
function currentText(){
 const q=s(),e=selected(),sref=meta(),list=q.draft.changes;
 $('location').textContent= e?(loc(e.start)+' 至 '+loc(e.end)+' · '+what[e.kind]+' '+e.note+'；现在选中 '+bowl(q.drum)+'。'):'从参考谱选一项，然后选鼓；当前 '+bowl(q.drum)+'。';
 $('source-text').textContent=score().map(x=>loc(x.start)+'–'+x.end+' '+x.note+' '+what[x.kind]).join('；')+'。';
 const placed=score().filter(x=>q.draft.assignments[x.id]).map(x=>x.note+' '+loc(x.start)+' → '+bowl(q.draft.assignments[x.id]));
 const selectedRange=DRUMS[q.drum].range;
 if($('range'))$('range').textContent=bowl(q.drum)+' 的厂方书写音域：'+nameOf(selectedRange[0])+' 至 '+nameOf(selectedRange[1])+'。';
 if($('changes'))$('changes').replaceChildren(...list.map(x=>item('li',bowl(x.drum)+' '+x.start+'–'+x.end+' 格，结束后改为 '+nameOf(x.midi)+'。')));
 const initial=DRUM_IDS.map(id=>bowl(id)+' '+nameOf(sref.initial[id])).join('；');
 $('draft-text').textContent='起始已定音：'+initial+'。 '+(placed.length?placed.join('；'):'还没有分配鼓位。')+
  (list.length?'。窗口：'+list.map(x=>bowl(x.drum)+' '+x.start+'–'+x.end+' 格 → '+nameOf(x.midi)).join('；'):'。尚无调音窗。');
}
function reflect(){
 const q=s(),e=q.edit;
 $('event').value=q.event;$('drum').value=q.drum;$('start').value=String(e.from);$('end').value=String(e.to);
 $('pitch').value=e.midi??'';$('change-row').value=e.selected;
 for(const id of ['start','end'])$('marker-'+id).setAttribute('aria-pressed',String(id===q.mark));
}
function update(){
 const q=s(),has=!!selected(),list=q.draft.changes;
 if(q.edit.selected&&!list.some(n=>n.id===q.edit.selected))q.edit.selected='';
 option([['','不选已写窗口'],...list.map(x=>[x.id,bowl(x.drum)+' '+x.start+'–'+x.end+' 格 '+nameOf(x.midi)])],'change-row',q.edit.selected);
 reflect();
 $('assign').disabled=!has;
 $('clear-assign').disabled=!has||!q.draft.assignments[q.event];
 $('add-change').disabled=q.edit.midi===null||q.edit.from>=q.edit.to||list.length>=meta().maxChanges;
 $('remove-change').disabled=q.edit.selected==='';
 const allocated=Object.values(q.draft.assignments).some(Boolean);
 $('draft').disabled=!allocated;$('solo').disabled=!allocated;
 currentText();draw();
}
function settings(){
 const q=s(),pub=meta();
 $('title').textContent=pub.title+' · '+(mode==='guide'?'导练':'独立换例');
 $('brief').textContent=pub.meter+' · '+pub.bpm+' BPM，每格 '+pub.tickSeconds.toFixed(2)+' 秒。'
  +'先把固定击奏与滚奏分给四只鼓，再安排至少 '+pub.minRetuneTicks+' 格的调音窗。参考谱不可移动；换例会改变每格时间。';
 for(const id of ['guide','transfer'])$(id).setAttribute('aria-pressed',String(mode===id));
 $('transfer').disabled=!passed;
 option([['','先选原谱事件'],...score().map(x=>[x.id,loc(x.start)+' '+x.note+' '+what[x.kind]])],'event',q.event);
 option(DRUM_IDS.map(id=>[id,bowl(id)]),'drum',q.drum);
 const ticks=Array.from({length:pub.ticks+1},(_,i)=>[i,loc(i)]);
 option(ticks.slice(0,-1),'start',q.edit.from);option(ticks,'end',q.edit.to);
 pitches();update();
}
function chooseDrum(d){
 if(!DRUM_IDS.includes(d))return;
 const q=s();if(q.drum===d)return;
 q.drum=d;q.edit.midi=null;pitches();update();
 $('state').textContent='已选 '+bowl(d)+'。尚未改写任何分配或调音窗。';
}
function chooseNote(id){
 const q=s();
 if(id!==''&&!score().some(x=>x.id===id))return;
 q.event=id;update();
}
function markTime(t,mark=s().mark){
 if(!Number.isInteger(t)||t<0||t>meta().ticks||t===meta().ticks&&mark==='start')return;
 const q=s();q.mark=mark;q.tick=t;
 q.edit[mark==='start'?'from':'to']=t;
 $('state').textContent='已选择窗口'+(mark==='start'?'开始':'结束')+' '+loc(t)+'。还未写入。';
 update();
}
function stop(notice='',returnFocus=false){
 ++revision;audio.stop();busy=false;
 if(returnFocus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;if(notice)$('audio').textContent=notice;
}
function changed(msg,give=null){
 if(busy)stop('已改变草稿，原试听停止。');
 clearGrade();$('state').textContent=msg;update();
 if(give&&!give.disabled)give.focus({preventScroll:true});
}
function assignment(clear=false){
 const q=s(),e=selected();if(!e)return;
 const give=clear&&document.activeElement===$('clear-assign')?$('event'):null;
 if(clear)delete q.draft.assignments[e.id];
 else q.draft.assignments[e.id]=q.drum;
 changed(clear?'已移除该事件的鼓位。':'已把 '+e.note+' '+what[e.kind]+' 放入 '+bowl(q.drum)+'。',give);
}
function addChange(){
 if($('add-change').disabled)return;
 const q=s(),edit=q.edit;
 const entry={id:'change-'+(++q.next),drum:q.drum,start:edit.from,end:edit.to,midi:edit.midi};
 q.draft.changes.push(entry);edit.selected=entry.id;
 changed('已写 '+bowl(entry.drum)+' 调音窗 '+loc(entry.start)+'–'+entry.end+' → '+nameOf(entry.midi)+'。');
}
function removeChange(){
 if($('remove-change').disabled)return;
 const q=s(),give=document.activeElement===$('remove-change')?$('change-row'):null;
 q.draft.changes=q.draft.changes.filter(x=>x.id!==q.edit.selected);q.edit.selected='';
 changed('已移除选中的调音窗。',give);
}
async function listen(kind,button){
 stop();
 if($('muted').checked){$('audio').textContent='已静音。仍可按谱安排鼓位和时窗。';return;}
 const q=s(),plan=auditionPlan(c(),q.draft,{mode:kind==='reference'?'reference':'draft',...(kind==='solo'?{drum:q.drum}:{})});
 if(!plan?.events?.length){$('audio').textContent='当前没有可发声的原谱分配。';return;}
 const label=kind==='reference'?'不标鼓位的原谱':kind==='solo'?bowl(q.drum)+' 独听':'我的完整草稿';
 const rev=revision;busy=true;owner=button;$('stop').disabled=false;$('audio').textContent='正在启动：'+label+'。';
 try{if(await audio.play(plan,()=>{if(rev===revision)stop(label+'播放结束。',true);})&&rev===revision)$('audio').textContent='正在试听：'+label+'。';}
 catch{if(rev===revision)stop('音频未能启动；仍可查看原谱并核对草稿。',true);}
}
for(const id of ['guide','transfer'])$(id).addEventListener('click',()=>{
 if(id===mode||id==='transfer'&&!passed)return;
 stop('已切换节拍与原谱，不自动播放。');mode=id;clearGrade();$('state').textContent='';settings();
});
$('drum').addEventListener('change',e=>chooseDrum(e.currentTarget.value));
$('event').addEventListener('change',e=>chooseNote(e.currentTarget.value));
for(const id of ['start','end']){
 $(id).addEventListener('change',e=>markTime(Number(e.currentTarget.value),id));
 $('marker-'+id).addEventListener('click',()=>{const q=s();q.mark=id;q.tick=q.edit[id==='start'?'from':'to'];update();});
}
$('pitch').addEventListener('change',e=>{s().edit.midi=e.currentTarget.value===''?null:Number(e.currentTarget.value);update();});
$('change-row').addEventListener('change',e=>{s().edit.selected=e.currentTarget.value;update();});
$('assign').addEventListener('click',()=>assignment());
$('clear-assign').addEventListener('click',()=>assignment(true));
$('add-change').addEventListener('click',addChange);
$('remove-change').addEventListener('click',removeChange);
$('reset').addEventListener('click',()=>{const q=s();q.draft=emptyDraft();q.edit={from:0,to:0,midi:null,selected:''};q.tick=0;changed('已清空此谱例的分配与调音窗。');});
for(const id of ['reference','draft','solo'])$(id).addEventListener('click',e=>listen(id,e.currentTarget));
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('muted').addEventListener('change',()=>{if(busy)stop('已停止。');});
const labels={input:'输入格式',pitches:'实音',positions:'拍位及鼓位',resources:'操作者与滚奏'};
function explainIssue(e){
 const event=score().find(x=>x.id===e.id),field=labels[e.section]??'这处操作',place=event?' '+event.note:e.drum?' '+bowl(e.drum):'',time=Number.isInteger(e.tick)?(' · '+loc(e.tick)):'';
 return field+place+time+'：'+(localIssues[e.code]??e.code);
}
const localIssues={
 'draft-invalid':'草稿格式无效。','assignments-invalid':'鼓位表格式无效。','assignment-unknown':'这不是当前原谱事件。',
 'changes-invalid':'调音窗列表无效。','changes-too-many':'超过本练习能记录的调音窗数。','retune-id':'调音窗未编号。',
 'retune-duplicate':'同一个调音窗重复编号。','retune-drum':'调音窗未选有效鼓位。',
 'retune-clock':'调音窗必须在本题范围内，并且结束在开始之后。','retune-too-short':'这段未达到本题的最短调音窗。',
 'retune-range':'新定音超出该型号范围。','retune-concurrency':'两个调音窗同时占用唯一的调音操作者。',
 'protected-retune':'调音窗穿过原谱中该只鼓还必须发声的区间。','attack-unready':'原谱起音早于这次调音完成。',
 'score-drum-unknown':'该原谱事件未分给有效的鼓。','score-drum-missing':'还没给这条原谱事件分配鼓。',
 'score-range':'原谱要求的音超出这只鼓的型号音域。','simultaneous-bowl':'同一只鼓空不出来，不能承载两项同时任务。',
 'meeting-pitch':'在原谱击奏时，安排的定音与要求实音不同。',
};
$('check').addEventListener('click',()=>{
 clearGrade();const a=grade(c(),s().draft);
 $('result').dataset.pass=String(a.pass);
 $('result').textContent=a.pass?'此稿满足本题四鼓、调音准备与谱面约束。不同有效分配也能通过。':'请分别核对鼓位、实际起音与不可占用的时段。';
 const hearing=a.notes.filter(n=>n.drum&&n.actualMidi!==n.requestedMidi).map(n=>item('li',
  '谱面 '+loc(score().find(x=>x.id===n.id).start)+' 需要 '+nameOf(n.requestedMidi)+'；草稿实际试听 '+(n.actualMidi===null?'该击不发声':nameOf(n.actualMidi))+'。'));
 $('errors').replaceChildren(...a.issues.map(e=>item('li',explainIssue(e))),...hearing);
 if(a.pass&&mode==='guide'){passed=true;$('transfer').disabled=false;}
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&busy){e.preventDefault();stop('已停止。',true);}});
function cancelRestore(){if(restoreFrame)cancelAnimationFrame(restoreFrame);restoreFrame=0;}
function leave(){cancelRestore();if(outOfView)return;const msg=busy?'离开画面，试听已停止。':'尚未试听。';outOfView=true;stage?.suspend();stop(msg);}
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else{outOfView=false;presentation();}});
addEventListener('pagehide',leave);
addEventListener('pageshow',()=>{
 outOfView=false;presentation();cancelRestore();
 restoreFrame=requestAnimationFrame(()=>{restoreFrame=0;if(!outOfView&&!document.hidden)reflect();});
});
presentation();settings();
