import {ROUNDS,RULES,SOURCES,emptyDraft,pitchOptions,scoreSheet,grade,auditionPlan} from './florid-counterpoint-loom-model.js';
import {mountFlorid} from './florid-counterpoint-scene.js';
import {speciesTone} from './species-counterpoint-audio.js';
const $=id=>document.getElementById('fc-'+id);
const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const state=Object.fromEntries(Object.keys(ROUNDS).map(id=>[id,{draft:emptyDraft(),at:0,pitch:'',length:1}]));
const forced=matchMedia('(forced-colors: active)'),audio=speciesTone(),canvas=$('canvas');
let mode='guide',guidePassed=false,witness=null,busy=false,revision=0,owner=null,outOfView=document.hidden;
const r=()=>ROUNDS[mode],s=()=>state[mode],max=()=>r().bars*4,end=n=>n.at+n.length,bar=t=>Math.floor(t/4),pulse=t=>t%4,at=t=>s().draft.notes.find(n=>n.at===t);
const pitch=n=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][n%12]+(Math.floor(n/12)-1);
const beat=t=>'第 '+(bar(t)+1)+' 小节 · 第 '+(pulse(t)+1)+' 拍';
const link=n=>n?.tie&&n.length===2&&pulse(n.at)===2&&at(end(n))?.length===2&&at(end(n)).midi===n.midi;
const ruleBook=document.createElement('details'),ruleList=document.createElement('ul'),credit=el('p','规则背景：');
ruleBook.append(el('summary','读本练习的具体判据'),ruleList,credit);
ruleList.append(...RULES.map(x=>el('li',x)));
for(const [label,path] of [['Open Music Theory','omt'],['卡内基梅隆大学课堂讲义','ito']]){
 const anchor=el('a',label);anchor.href=SOURCES[path];credit.append(anchor,'　');
}
$('brief').after(ruleBook);
const foil=el('button','听同音改为重新起音');foil.type='button';foil.id='fc-compare-audio';foil.disabled=true;
$('mix-audio').after(foil);
const stage=mountFlorid(canvas,{onPick(a){pick(a.kind==='bar'?a.bar*4:a.tick);},onStep(delta){pick(s().at+delta);}});
function draw(){
 const q=s();if(!stage||outOfView||canvas.hidden)return;
 stage.render({cantus:r().cantus,written:q.draft.notes,range:r().range,focusTick:q.at,witnessTick:q.draft.anchor});
}
function presentation(){
 const visual=!!stage&&!forced.matches;canvas.hidden=!visual;$('fallback').hidden=visual;
 if(!visual||outOfView)stage?.suspend();
 draw();if(visual&&!outOfView)stage.resume();
}
forced.addEventListener?.('change',presentation);
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional local preference */}
function clearGrade(){
 witness=null;foil.disabled=true;
 $('result').textContent='';delete $('result').dataset.pass;
 $('errors').replaceChildren();
}
function editor(){
 const q=s(),t=q.at,n=at(t),prev=q.draft.notes.find(k=>end(k)===t&&link(k)),sounding=q.draft.notes.find(k=>k.at<=t&&t<end(k));
 const root=r().cantus[bar(t)];
 $('bar').value=String(bar(t));$('slot').value=String(pulse(t));$('pitch').value=q.pitch;$('length').value=String(q.length);
 $('location').textContent=beat(t)+'，低声部 '+pitch(root)+'。';
 $('prev-bar').setAttribute('aria-disabled',String(bar(t)===0));
 $('next-bar').setAttribute('aria-disabled',String(bar(t)===r().bars-1));
 $('write').disabled=q.pitch==='';
 $('clear').disabled=!n;
 $('tie').disabled=!n||n.tie||n.length!==2||pulse(t)!==2||at(end(n))?.length!==2||at(end(n)).midi!==n.midi;
 $('untie').disabled=!n?.tie;
 $('mark').disabled=pulse(t)!==0||t===0||t===max()-4||q.draft.anchor===t;
 $('unmark').disabled=q.draft.anchor==null;
 $('upper-audio').disabled=q.draft.notes.length===0;
 $('interval').textContent=(sounding?(sounding.at!==t||prev?'上声部继续发音：':'上声部重新起音：')+pitch(sounding.midi)+'，实际跨度 '+(sounding.midi-root)+' 半音。':'当前拍没有上声部音。')+
  (q.draft.anchor===null?' 未标证据。':' 证据旗：'+beat(q.draft.anchor)+'。')+' 读数不是评分。';
 $('draft-text').textContent=q.draft.notes.map(k=>beat(k.at)+' '+pitch(k.midi)+' '+k.length+' 拍'+(link(k)?' 接续同音':'')).join('；')||'未写上声部。';
 draw();
}
function pick(t){
 if(!Number.isInteger(t)||t<0||t>=max())return;
 const q=s(),n=at(t);q.at=t;q.pitch=n?String(n.midi):'';q.length=n?.length??1;editor();
}
function settings(){
 const a=r();
 for(const id of ['guide','transfer'])$(id).setAttribute('aria-pressed',String(mode===id));
 $('transfer').disabled=!guidePassed;
 $('brief').textContent=a.key+' · '+a.tempo+' BPM · '+a.bars+' 小节。写出不同长度的上声部音片，听同一个音是延续还是重起，并标出先协和、后不协和、再下行解决的实际下拍。'+(a.guideMarker!==null?' 导练请检查'+beat(a.guideMarker)+'。':' 独立换例不提示小节。');
 $('bar').replaceChildren(...a.cantus.map((_,i)=>new Option('第 '+(i+1)+' 小节',String(i))));
 $('slot').replaceChildren(...[0,1,2,3].map(i=>new Option('第 '+(i+1)+' 拍',String(i))));
 $('pitch').replaceChildren(new Option('先选音高',''),...pitchOptions(a).map(n=>new Option(n.name,String(n.midi))));
 $('cantus-text').textContent=scoreSheet(a).map(n=>beat(n.at)+' '+pitch(n.midi)+'（4 拍）').join('；');
 editor();
}
function stop(notice='',returnFocus=false){
 ++revision;audio.stop();busy=false;
 if(returnFocus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;if(notice)$('audio').textContent=notice;
}
function changed(message,focus){
 if(busy)stop('草稿已改，旧试听已停止。');
 clearGrade();$('state').textContent=message;
 editor();
 if(focus&&!focus.disabled)focus.focus({preventScroll:true});
}
function setNote(remove=false){
 const q=s(),t=q.at,current=at(t),rows=q.draft.notes;
 if(remove){
  if(!current)return;
  q.draft.notes=rows.filter(k=>k.at!==t).map(k=>end(k)===t&&k.tie?{...k,tie:false}:k);
  q.pitch='';changed('已撤下上声部音片；原定旋律未改。',document.activeElement===$('clear')?$('pitch'):null);return;
 }
 if(q.pitch==='')return;
 const length=q.length,midi=Number(q.pitch);
 if(pulse(t)+length>4||(length===2&&pulse(t)%2!==0)){
  $('state').textContent='这个时值不能从当前拍开始。二分音符从第 1 或 3 拍开始；延音需写成两段再加弧。';return;
 }
 if(rows.some(k=>k.at!==t&&k.at<t+length&&t<end(k))){
  $('state').textContent='这个音片与已写音片重叠。先移除另一片或选更短的时值。';return;
 }
 const preserve=!!current&&current.length===length&&current.midi===midi;
 q.draft.notes=[...rows.filter(k=>k.at!==t).map(k=>!preserve&&end(k)===t&&k.tie?{...k,tie:false}:k),
  {at:t,length,midi,tie:preserve&&current.tie}].sort((a,b)=>a.at-b.at);
 changed('已写 '+beat(t)+' 的 '+pitch(midi)+'，'+length+' 拍。');
}
function tie(value){
 const q=s(),n=at(q.at);
 if(!n||(value?$('tie').disabled:!n.tie))return;
 q.draft.notes=q.draft.notes.map(k=>k===n?{...k,tie:value}:k);
 changed(value?'已接续同音，跨小节只起音一次。':'已取消接续，两段同音各自起音。',$(value?'untie':'tie'));
}
async function listen(kind,button){
 stop();
 if($('muted').checked){$('audio').textContent='已静音，可编辑和检查，不启动音频。';return;}
 const both=kind==='both'||kind==='foil',key={voices:both?['cantus','counterpoint']:[kind],reattackAt:kind==='foil'?witness:null};
 const plan=auditionPlan(r(),s().draft,key);
 if(!plan.events.length){$('audio').textContent='这份上声部还没有可播放的音。';return;}
 const name={cantus:'固定定旋律',counterpoint:'我的上声部',both:'两条声部',foil:'相同音高、指定下拍重新起音的对照'}[kind];
 const rev=revision;busy=true;owner=button;$('stop').disabled=false;$('audio').textContent='正在启动：'+name+'。';
 try{if(await audio.play(plan,()=>{if(rev===revision)stop(name+'播放结束。',true);})&&rev===revision)$('audio').textContent='正在试听：'+name+'。';}
 catch{if(rev===revision)stop('音频未能启动。仍可编辑和检查。',true);}
}
const explanations={
 'draft-shape':'草稿格式不正确。','note-window':'音片超出小节。','duration-off-grid':'请从时值允许的拍开始。','tie-flag':'弧线格式不正确。','overlap':'两个音片重叠。','empty-span':'请填齐这一段上声部。',
 'bar-rhythm':'这个小节没有采用本题允许的四拍组合。','weak-half-must-continue':'该弱位二分音依照此组合必须真正接到下一小节同音二分。','opening-perfect':'开头要在上方成纯五度或纯八度。',
 'ending-octave-whole':'最后一小节用全音符，与定旋律成纯八度。','ending-contrary-step':'两声部应反向级进到末音。','tie-destination':'弧线须接向下一小节同音二分。','outside-key-or-range':'音高不在本题的调或音域内。',
 'voice-order-or-span':'上声部必须在低声部上方，跨度不超过纯十二度。','unprepared-accented-dissonance':'重拍不协和缺少先前协和、真正连音，或正确下行解决。',
 'unlicensed-weak-dissonance':'这里的弱拍不协和没有按本题允许的方式经过。','voice-overlap':'两个声部交错越过了对方此前的音高。',
 'consecutive-perfects':'相邻结构点连续出现同类纯音程。','similar-into-perfect':'避免两条声部同向进入纯音程。','too-many-reattacks':'本题至多允许一次同音重起。','unsupported-leap':'该跳进不在本题允许范围。',
 'leap-recovery':'纯四或纯五跳进后，反向级进恢复。','interior-whole-needed':'除结尾外，再写一个完整全音。','untied-half-needed':'至少写一个两端都不接延音弧的二分音。',
 'weak-quarter-passing-needed':'加入一个正确使用的弱拍四分经过音。','genuine-suspension-needed':'需要一次先协和、持续过不协和下拍、再向下解决的延宕。','choose-structural-downbeat':'在内部小节下拍标出一次延宕证据。',
 'guide-target-downbeat':'导练请核对题面指定的下拍。','not-that-suspension':'旗子不在一个真正的延宕下拍。',
};
for(const id of ['guide','transfer'])$(id).addEventListener('click',()=>{
 if(id===mode||(id==='transfer'&&!guidePassed))return;
 stop('已换例，不自动试听。');mode=id;clearGrade();$('state').textContent='';settings();
});
$('bar').addEventListener('change',e=>pick(Number(e.currentTarget.value)*4));
$('slot').addEventListener('change',e=>pick(bar(s().at)*4+Number(e.currentTarget.value)));
$('pitch').addEventListener('change',e=>{s().pitch=e.currentTarget.value;editor();});
$('length').addEventListener('change',e=>{s().length=Number(e.currentTarget.value);editor();});
$('prev-bar').addEventListener('click',()=>pick((bar(s().at)-1)*4));
$('next-bar').addEventListener('click',()=>pick((bar(s().at)+1)*4));
$('write').addEventListener('click',()=>setNote());
$('clear').addEventListener('click',()=>setNote(true));
$('tie').addEventListener('click',()=>tie(true));
$('untie').addEventListener('click',()=>tie(false));
$('mark').addEventListener('click',()=>{
 if($('mark').disabled)return;
 s().draft.anchor=s().at;changed('已记录候选证据 '+beat(s().at)+'；这不是答案。',$('unmark'));
});
$('unmark').addEventListener('click',()=>{
 if(s().draft.anchor===null)return;
 s().draft.anchor=null;changed('已撤下标旗。',$('slot'));
});
$('reset').addEventListener('click',()=>{const q=s();q.draft=emptyDraft();q.pitch='';changed('已清空本草稿；原定旋律未改。');});
$('check').addEventListener('click',()=>{
 clearGrade();
 const a=grade(r(),s().draft);
 if(s().draft.anchor===null&&mode==='guide'){
  a.pass=false;a.issues.push({code:'choose-structural-downbeat',at:null});
 }
 $('result').dataset.pass=String(a.pass);
 if(!a.pass){
  $('result').textContent='请核对下面的不合规则之处，再试听或修改。';
  $('errors').replaceChildren(...a.issues.map(e=>el('li',(e.at==null?'':beat(e.at)+'：')+(explanations[e.code]??'这一处不符合本练习。'))));return;
 }
 const e=a.evidence.suspensions.find(x=>x.at===s().draft.anchor);
 witness=e.at;foil.disabled=false;
 $('result').textContent='规则检查通过。标旗处是 '+e.kind+' 延宕：'+beat(e.prepAt)+' 准备，跨线持续，'+beat(e.resolveAt)+' 向下解决。现在可比较同音重起。';
 if(mode==='guide'){guidePassed=true;$('transfer').disabled=false;}
});
for(const [id,voice] of [['cantus-audio','cantus'],['upper-audio','counterpoint'],['mix-audio','both'],['compare-audio','foil']])
 $(id).addEventListener('click',e=>listen(voice,e.currentTarget));
$('muted').addEventListener('change',()=>{if(busy)stop('已停止。');});
$('stop').addEventListener('click',()=>stop('已停止。',true));
addEventListener('keydown',e=>{if(e.key==='Escape'&&busy){e.preventDefault();stop('已停止。',true);}});
const leave=()=>{if(outOfView)return;const notice=busy?'离开画面，试听已停止。':'尚未试听。';outOfView=true;stage?.suspend();stop(notice);};
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else{outOfView=false;presentation();}});
addEventListener('pagehide',leave);
addEventListener('pageshow',()=>{outOfView=false;presentation();});
presentation();settings();
