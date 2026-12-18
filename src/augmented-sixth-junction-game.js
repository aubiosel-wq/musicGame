import {CASES,FAMILIES,ROUTES,VOICES,publicMeta,pitchOptions,draft,grade,auditionPlan} from './augmented-sixth-junction-model.js';
import {mountAugmentedSixth} from './augmented-sixth-junction-scene.js';
import {augmentedAudio} from './augmented-sixth-junction-audio.js';
const $=id=>document.getElementById('asj-'+id),label=(t,s)=>Object.assign(document.createElement(t),{textContent:s});
const displays={italian:'意大利增六',french:'法国增六',german:'德国增六',direct:'实际直达',cad64:'经终止六四',source:'起点增六',middle:'中间织点',end:'最后属和弦',
 bass:'低音',tenor:'次低声部',alto:'次高声部',soprano:'高音'};
const issue={
 'choose-family':'选择你要写的增六类型。','choose-route':'标出你实际采用的解决路径。',
 'missing-note':'这一列或声部还缺音符。','invalid-note':'这个音无法解析为本题的记谱。',
 'enharmonic-spelling':'同一实音可以不同拼写。请按本调的功能拼写，不按琴键位置代替。',
 'voice-range':'音符越出这个声部的课堂范围。','voice-crossing':'实际声部交叉。','upper-spacing':'相邻的上三声部离得太远。',
 'wrong-family':'和弦内部音与所选增六类型不符。','outer-source':'在正确声部写本调的 ♭6 与 ♯4，而不是同音异名。',
 'outer-resolution':'两侧的变化音分别向外半音解决到第 5 级。','classroom-route':'本题的德国增六要求经过终止六四，避免指定声部间连续的纯五度；这不是历史风格禁令。',
 'cadential-structure':'终止六四在属低音上保留主音和小三度音，不能当成另一个低音上的主和弦。',
 'inside-resolution':'核对内声部实际走向；只匹配同一组终点音高不够。','parallel-fifths':'检测到同样两个实际声部保留了纯五度关系并同向移动。'
};
const ws=Object.fromEntries(['guide','transfer'].map(id=>[id,{draft:draft(),chord:'source',voice:0,pair:[0,1],compare:'routed',pitch:''}]));
const col={source:'aug',middle:'bridge',end:'dominant'},formal={aug:'起点增六',bridge:'中间织点',dominant:'最后属和弦'};
const eng=augmentedAudio(),canvas=$('canvas'),forced=matchMedia('(forced-colors: active)');
let mode='guide',passed=false,outOfView=document.hidden,busy=false,owner=null,revision=0,restoreFrame=0;
const r=()=>CASES[mode],pub=()=>publicMeta(r()),s=()=>ws[mode],stops=['source','middle','end'];
const inventory=new Map();
const stock=v=>{
 const k=mode+':'+v;if(!inventory.has(k)){const points=pitchOptions(r(),v);inventory.set(k,{points,byNote:new Map(points.map(p=>[p.note,p]))});}
 return inventory.get(k);
};
const note=(v,n)=>typeof n==='string'?stock(v).byNote.get(n)??null:null;
const currentQ=()=>s().draft[col[s().chord]],slotIndex=()=>stops.indexOf(s().chord);
const fullChord=c=>VOICES.every(v=>s().draft[c]?.[v]!=null);
const rules=document.createElement('details'),bullets=document.createElement('ul');
rules.append(label('summary','读本练习的功能与声部判据'),bullets);
for(const text of [
 '在小调里让 ♭6 与 ♯4 分别向外半音到同一个第 5 级的不同八度。标注实际八度和功能拼写；绝对距离可比一个增六度多一个八度。',
 '意大利型内部为第 1 级且按本练习加倍；法国型内部加第 2 级，德国型内部含小三度的第 3 级。',
 '严格版德国型先经过属低音上的终止六四，再到属和弦。真实历史风格并不统一；这里只有指定准则，别把孤立和弦的声音当作拼写或功能证据。',
 '比较时，直达参照复用你自己写的末属和弦并延长到同样结束位置；它不会替你填任何新音，也不作为成绩。',
])bullets.append(label('li',text));
const credits=label('p','参考：');
for(const [name,href] of [
 ['Open Music Theory', 'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_(Gotham_et_al.)/05:_Chromaticism/5.03:_Augmented_Sixth_Chords'],
 ['MIT · Harmony and Counterpoint II', 'https://ocw.mit.edu/courses/21m-302-harmony-and-counterpoint-ii-spring-2005/7ed29de4b4bf5b28f449b041f83e83b9_overofelechrharm.pdf#page=2'],
]){
 const a=label('a',name);a.href=href;credits.append(a,'　');
}
rules.append(credits);$('brief').after(rules);
const stage=mountAugmentedSixth(canvas,{onPick(action){
 if(action.kind==='chord')pick(action.chord,s().voice);
 else if(action.kind==='voice')pick(s().chord,action.voice);
},onStep(delta){const ch=stops[slotIndex()+delta];if(ch)pick(ch,s().voice);}});
function draw(){
 if(!stage||canvas.hidden||outOfView)return;
 const q=s(),layers=Object.values(pub().ranges).flat();
 function read(c){return VOICES.map(v=>{const n=note(v,q.draft[col[c]][v]);return n?{midi:n.midi,spelling:n.note}:null;});}
 stage.render({source:read('source'),draft:{middle:read('middle'),end:read('end')},
  focus:{chord:q.chord,voice:q.voice},route:q.draft.route,compare:q.compare,pair:q.pair,
  range:[Math.min(...layers)-1,Math.max(...layers)+1]});
}
function presentation(){
 const on=!!stage&&!forced.matches;canvas.hidden=!on;$('fallback').hidden=on;
 if(!on||outOfView)stage?.suspend();
 draw();if(on&&!outOfView)stage.resume();
}
forced.addEventListener?.('change',presentation);
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional preference */}
function clearGrade(){
 $('result').textContent='';delete $('result').dataset.pass;
 $('errors').replaceChildren();
}
function options(){
 const q=s();$('pitch').replaceChildren(new Option('先选音高与拼写',''),...stock(VOICES[q.voice]).points.map(n=>new Option(n.note,n.note)));
 $('pitch').value=q.pitch;
}
function readout(){
 const q=s(),map=currentQ(),[a,b]=q.pair.map(i=>VOICES[i]);
 const describe=(id)=>formal[id]+'：'+VOICES.map(v=>displays[v]+' '+(q.draft[id][v]??'未写')).join('；');
 $('source-text').textContent=describe('aug')+'。';
 $('draft-text').textContent=describe('bridge')+'。 '+describe('dominant')+'。';
 const aNow=note(a,map[a]),bNow=note(b,map[b]);
 const ch=slotIndex();
 const basePair=[note(a,q.draft.aug[a]),note(b,q.draft.aug[b])];
 const same=a===b;
 $('interval').textContent=same?'请选择两个不同的声部。':(
  !aNow||!bNow?'当前列还没写齐所选两条声部。':
  displays[a]+' '+aNow.note+' 与 '+displays[b]+' '+bNow.note+'，相距 '+Math.abs(bNow.midi-aNow.midi)+' 半音。'+
  (ch>0&&basePair.every(Boolean)?'从起点移动 '+(aNow.midi-basePair[0].midi)+'／'+(bNow.midi-basePair[1].midi)+' 半音。':''));
}
function update(){
 const q=s(),d=q.draft;
 $('location').textContent=displays[q.chord]+' · '+displays[VOICES[q.voice]]+'：'+(currentQ()[VOICES[q.voice]]??'未写')+'。';
 $('kind').value=d.family??'';$('route').value=d.route??'';$('chord').value=q.chord;
 $('voice').value=String(q.voice);$('pair-a').value=String(q.pair[0]);$('pair-b').value=String(q.pair[1]);
 $('previous').setAttribute('aria-disabled',String(slotIndex()===0));$('next').setAttribute('aria-disabled',String(slotIndex()===2));
 $('write').disabled=q.pitch==='';$('clear').disabled=currentQ()[VOICES[q.voice]]===null;
 const canDirect=d.family==='german'&&fullChord('aug')&&fullChord('dominant');
 $('direct').disabled=!canDirect;
 for(const id of ['direct','routed'])$(id).setAttribute('aria-pressed',String(q.compare===id));
 const some=Object.values(col).some(id=>VOICES.some(v=>d[id][v]!=null));
 $('full').disabled=!some;$('outer').disabled=!some;$('listen-pair').disabled=!some||q.pair[0]===q.pair[1];
 readout();draw();
}
function settings(){
 $('title').textContent=pub().key+' · '+(mode==='guide'?'导练':'独立换例');
 $('brief').textContent='先选择一种增六并写明各声部，再写解决。可独听两条外声部，或自己选择内声部和低音作比较；声音不会判断拼写。只有这间课堂采用严格规避连续纯五度。';
 for(const id of ['guide','transfer'])$(id).setAttribute('aria-pressed',String(mode===id));
 $('transfer').disabled=!passed;
 $('kind').replaceChildren(new Option('选择增六类型',''),...FAMILIES.map(x=>new Option(displays[x],x)));
 $('route').replaceChildren(new Option('选我的解决线路',''),...ROUTES.map(x=>new Option(displays[x],x)));
 $('chord').replaceChildren(...stops.map(x=>new Option(displays[x],x)));
 for(const id of ['voice','pair-a','pair-b'])$(id).replaceChildren(...VOICES.map((v,i)=>new Option(displays[v],i)));
 options();update();
}
function pick(c,index){
 if(!stops.includes(c)||!Number.isInteger(index)||index<0||index>3)return;
 const q=s();q.chord=c;q.voice=index;q.pitch=currentQ()[VOICES[index]]??'';
 options();update();
}
function stop(notice='',returnFocus=false){
 ++revision;eng.stop();busy=false;
 if(returnFocus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;
 if(notice)$('audio').textContent=notice;
}
function changed(text){
 if(busy)stop('已改变草稿，旧试听停止。');
 clearGrade();$('state').textContent=text;
 const q=s();if(q.compare==='direct'&&!(q.draft.family==='german'&&fullChord('aug')&&fullChord('dominant')))q.compare='routed';
 update();
}
function edit(remove=false){
 const q=s(),v=VOICES[q.voice];
 if(!remove&&!note(v,q.pitch))return;
 const give=remove&&document.activeElement===$('clear');
 currentQ()[v]=remove?null:q.pitch;
 if(remove){q.pitch='';$('pitch').value='';}
 changed(remove?'已清除此声部音。':'写入 '+displays[q.chord]+' · '+displays[v]+' '+q.pitch+'。');
 if(give)$('pitch').focus({preventScroll:true});
}
async function listen(id,button){
 stop();
 if($('muted').checked){$('audio').textContent='已静音。可用音高、拼写与实际间隔检查自己的稿。';return;}
 const q=s(),voices=id==='outer'?['bass','soprano']:id==='listen-pair'?q.pair.map(i=>VOICES[i]):undefined;
 const p=auditionPlan(r(),q.draft,{mode:q.compare==='direct'?'direct-compare':'written',...(voices?{voices}:{})});
 if(!p?.events?.length){$('audio').textContent='当前选择没有可发声的已写音。';return;}
 const rev=revision,name=(q.compare==='direct'?'等长直达对照':'我的稿')+' · '+(voices?voices.map(v=>displays[v]).join('与'):'四声部');
 busy=true;owner=button;$('stop').disabled=false;$('audio').textContent='正在启动：'+name+'。';
 try{
  const ok=await eng.play(p,()=>{if(rev===revision)stop(name+'播放结束。',true);});
  if(ok&&rev===revision)$('audio').textContent='正在试听：'+name+'。';
 }catch{if(rev===revision)stop('音频不能启动，音程和记谱照常可查。',true);}
}
for(const id of ['guide','transfer'])$(id).addEventListener('click',()=>{
 if(id===mode||(id==='transfer'&&!passed))return;
 stop('已切换谱例，不自动播放。');mode=id;clearGrade();$('state').textContent='';settings();
});
$('kind').addEventListener('change',e=>{s().draft.family=e.currentTarget.value||null;changed('选择了起点和弦类型。');});
$('route').addEventListener('change',e=>{s().draft.route=e.currentTarget.value||null;changed('已记录我的实际线路。');});
$('chord').addEventListener('change',e=>pick(e.currentTarget.value,s().voice));
$('voice').addEventListener('change',e=>pick(s().chord,Number(e.currentTarget.value)));
$('pitch').addEventListener('change',e=>{s().pitch=e.currentTarget.value;update();});
$('previous').addEventListener('click',()=>{const t=stops[slotIndex()-1];if(t)pick(t,s().voice);});
$('next').addEventListener('click',()=>{const t=stops[slotIndex()+1];if(t)pick(t,s().voice);});
for(const [i,id] of ['pair-a','pair-b'].entries())$(id).addEventListener('change',e=>{s().pair[i]=Number(e.currentTarget.value);update();});
for(const id of ['direct','routed'])$(id).addEventListener('click',()=>{
 if($(id).disabled||s().compare===id)return;
 stop('已切换对照方式，不自动播放。');s().compare=id;update();
});
for(const id of ['full','outer','listen-pair'])$(id).addEventListener('click',e=>listen(id,e.currentTarget));
$('write').addEventListener('click',()=>edit());
$('clear').addEventListener('click',()=>edit(true));
$('reset').addEventListener('click',()=>{s().draft=draft();s().pitch='';$('pitch').value='';changed('已清空此谱例。');});
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('muted').addEventListener('change',()=>{if(busy)stop('已停止。');});
$('check').addEventListener('click',()=>{
 clearGrade();const result=grade(r(),s().draft);
 $('result').dataset.pass=String(result.pass);
 if(!result.pass){
  $('result').textContent='请先核对自己实际写出的音和线路。';
  $('errors').replaceChildren(...result.issues.map(x=>label('li',[formal[x.column],displays[x.voice]].filter(Boolean).join(' · ')+(x.column||x.voice?'：':'')+(issue[x.code]??'本课堂条件尚未达到。'))));
  return;
 }
 const fifth=result.analysis?.directFifths?.[0];
 $('result').textContent='此写法满足本课堂条件。外声部向相反方向各解一个半音。'+
  (fifth&&s().draft.family==='german'?' 同一末属和弦若直达，'+fifth.pair.map(v=>displays[v]).join('与')+'的距离会从 '+fifth.intervalBefore+' 到 '+fifth.intervalAfter+' 半音并同向移动。':'');
 if(mode==='guide'){passed=true;$('transfer').disabled=false;}
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&busy){e.preventDefault();stop('已停止。',true);}});
function cancelRestore(){
 if(restoreFrame)cancelAnimationFrame(restoreFrame);
 restoreFrame=0;
}
const leave=()=>{
 cancelRestore();if(outOfView)return;
 const notice=busy?'离开画面，试听已停止。':'尚未试听。';
 outOfView=true;stage?.suspend();stop(notice);
};
function show(){
 outOfView=false;presentation();cancelRestore();
 // History can restore native controls after the new module initialized. Reflect only this document's real draft.
 restoreFrame=requestAnimationFrame(()=>{
  restoreFrame=0;if(outOfView||document.hidden)return;
  $('pitch').value=s().pitch;update();
 });
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else{outOfView=false;presentation();}});
addEventListener('pagehide',leave);
addEventListener('pageshow',show);
presentation();settings();
