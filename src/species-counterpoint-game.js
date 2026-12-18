import {RULES,SOURCES,ROUNDS,emptyDraft,scoreSlots,pitchOptions,grade,auditionPlan} from './species-counterpoint-model.js';
import {mountSpecies} from './species-counterpoint-scene.js';
import {speciesTone} from './species-counterpoint-audio.js';
const $=id=>document.getElementById('sc-'+id);
const text=(tag,s)=>Object.assign(document.createElement(tag),{textContent:s});
const quality=['纯一度','小二度','大二度','小三度','大三度','纯四度','三全音','纯五度','小六度','大六度','小七度','大七度'];
const state=Object.fromEntries(Object.entries(ROUNDS).map(([id,r])=>[id,{draft:emptyDraft(r),place:0,pitch:''}]));
const clearedGuides=new Set(),forced=matchMedia('(forced-colors: active)'),audio=speciesTone();
const canvas=$('canvas');
let mode='guide',species='First',busy=false,token=0,owner=null,outOfView=document.hidden;
const currentId=()=>mode+species,r=()=>ROUNDS[currentId()],q=()=>state[currentId()],slots=()=>scoreSlots(r());
const worksheet=document.createElement('details'),ruleList=document.createElement('ul'),ruleCredit= text('p','规则背景：');
worksheet.append(text('summary','读本练习的具体判据'),ruleList,ruleCredit);
for(const [i,[label,href]] of [['第一种对位',SOURCES.first],['第三种对位',SOURCES.third]].entries()){
 if(i)ruleCredit.append('、');
 const link=text('a',label);link.href=href;ruleCredit.append(link);
}
ruleCredit.append('。这里另有明确的课堂范围，不把一个判据当成所有历史风格。');
$('brief').after(worksheet);

const explanations={
 'slot-count':'上声部格数不合当前谱例。',
 'missing-note':'没有写全音符。',
 'out-of-key-or-range':'音不在本谱使用的调或音域。',
 'voice-order-or-span':'上声部必须保持在下声部之上，跨度不超过本练习允许范围。',
 'downbeat-dissonance':'该下拍必须协和。',
 'opening-perfect':'开头用纯五度或纯八度。',
 'closing-octave':'最后与定旋律组成八度。',
 'contrary-final-step':'按本题的终止式，让上声部与定旋律反向级进到结尾。',
 'double-neighbor-next-downbeat':'双辅助音后的最后一步还须同向级进到下一小节的下拍。',
 'unlicensed-weak-dissonance':'这个弱位的不协和没有得到本题允许的经过或辅助处理。',
 'adjacent-rearticulated-pitch':'本例不允许这样重新起同一个音。',
 'unsupported-leap':'这个跳进不在本例允许的形态内。',
 'large-leap-needs-recovery':'大跳后要向反方向级进恢复。',
 'voice-overlap':'两个声部发生了越过对方原位置的交叠。',
 'consecutive-perfects':'跨界连续同类纯音程改变了两声部的独立性。',
 'similar-into-perfect':'两条声部同向进到纯音程，不符合这个练习。',
 'upper-climax-not-unique':'上声部最高音应只出现一次。',
 'coincident-climaxes':'不要让上声部和定旋律在同一小节到达最高点。',
 'structural-dissonant-leap':'连续下拍上的上声部之间不能这样跳进。',
 'structural-perfects-across-bar':'新增的中间音没有消除跨小节连续的同类纯音程。',
 'four-same-imperfect-supports':'不要连续四个下拍都用同一类不完全协和。',
 'write-a-double-neighbor':'四对一还需要至少一个符合本题的双辅助型。',
 'write-a-single-ornament':'四对一还需要至少一个符合本题的单个不协和经过或辅助音。',
};
const upper=(a,b)=>a-b;
let stage=mountSpecies(canvas,{
 onPick(action){
  if(action?.kind==='bar')chooseBar(action.bar);
  else if(action?.kind==='slot')choosePlace(action.bar,action.slot);
 },
 onStep(delta){pickPosition(q().place+delta);},
});
function presentation(){
 const visual=!!stage&&!forced.matches;
 canvas.hidden=!visual;$('fallback').hidden=visual;
 if(!visual||outOfView)stage?.suspend();
 draw();
 if(visual&&!outOfView)stage.resume();
}
forced.addEventListener?.('change',presentation);
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional preference */}
function draw(){
 if(!stage||canvas.hidden||outOfView)return;
 const a=r(),d=q(),s=slots(),chosen=s[d.place];
 const upperRail=a.cantus.map((_,i)=>s.filter(x=>x.bar===i).map(x=>d.draft[x.i]));
 const u=pitchOptions(a).map(n=>n.midi);
 stage.render({cantus:[...a.cantus],upper:upperRail,species:species==='First'?1:4,subdivisions:upperRail.map(e=>e.length),
  focus:{bar:chosen.bar,slot:chosen.beat},
  range:{min:Math.min(...a.cantus,...u)-1,max:Math.max(...a.cantus,...u)+1}});
}
function stepText(slot){return '第 '+(slot.bar+1)+' 小节 · 第 '+(slot.beat+1)+' 处';}
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const midiName=(m)=>names[m%12]+(Math.floor(m/12)-1);
function fmt(n){
 if(!Number.isInteger(n))return '未写';
 const kind=n===12?'纯八度':quality[Math.abs(n)%12];
 return (n<0?'声部交叉 · ':Math.abs(n)>12?'复音程 · ':'')+kind;
}
function clearGrade(){
 $('result').textContent='';delete $('result').dataset.pass;
 $('errors').replaceChildren();
}
function editor(){
 const a=r(),d=q(),s=slots(),slot=s[d.place];
 $('bar').value=String(slot.bar);
 $('slot').replaceChildren(...s.filter(x=>x.bar===slot.bar).map(x=>new Option('位置 '+(x.beat+1),String(x.beat))));
 $('slot').value=String(slot.beat);
 $('pitch').value=d.pitch;
 $('prev-bar').setAttribute('aria-disabled',String(slot.bar===0));
 $('next-bar').setAttribute('aria-disabled',String(slot.bar===a.cantus.length-1));
 $('clear').disabled=d.draft[slot.i]==null;
 $('write').disabled=d.pitch==='';
 $('upper-audio').disabled=!d.draft.some(Number.isInteger);
 const u=d.draft[slot.i],n=u==null?null:upper(u,slot.cantusMidi);
 $('location').textContent=stepText(slot)+'，定旋律 '+midiName(slot.cantusMidi)+'，上声部 '+(u==null?'未写':midiName(u))+'。';
 $('interval').textContent=u==null?'当前格未写，不显示音程。':'当前实际纵向距离 '+n+' 半音 · '+fmt(n)+'。测量值不是评分结果。';
 $('cantus-text').textContent=a.cantus.map((m,i)=>(i+1)+' 小节 '+midiName(m)).join('；');
 $('draft-text').textContent=s.filter(x=>d.draft[x.i]!=null).map(x=>stepText(x)+' '+midiName(d.draft[x.i])).join('；')||'上声部尚未写入。';
 draw();
}
function settings(){
 const a=r();
 $('title').textContent=(species==='First'?'一对一':'四对一')+' · '+(mode==='guide'?'导练':'独立换例');
 $('brief').textContent=a.key+' · '+a.tempo+' BPM · '+a.cantus.length+' 小节。'+(species==='First'?'每小节写一个持续音，逐一核对两个声部的协和与走向。':'每小节写四个相邻起音，最后一小节保持同一音。按本题规则安置双邻音与有准备／解决的单个经过或邻音。');
 for(const id of ['guide','transfer'])$(id).setAttribute('aria-pressed',String(mode===id));
 $('species-one').setAttribute('aria-pressed',String(species==='First'));
 $('species-four').setAttribute('aria-pressed',String(species==='Third'));
 $('transfer').disabled=!clearedGuides.has(species);
 ruleList.replaceChildren(...[...RULES.common,...RULES[species==='First'?'first':'third']].map(t=>text('li',t)));
 $('bar').replaceChildren(...a.cantus.map((_,i)=>new Option('第 '+(i+1)+' 小节',String(i))));
 $('pitch').replaceChildren(new Option('先选上声部音高',''),...pitchOptions(a).map(t=>new Option(t.name,String(t.midi))));
 editor();
}
function pickPosition(i){
 const s=slots(),d=q();
 if(!Number.isInteger(i)||i<0||i>=s.length)return;
 d.place=i;d.pitch=d.draft[i]==null?'':String(d.draft[i]);editor();
}
function choosePlace(bar,beat){
 const target=slots().find(v=>v.bar===bar&&v.beat===beat);
 if(target)pickPosition(target.i);
}
function chooseBar(bar){choosePlace(bar,0);}
function stop(msg='',returnFocus=false){
 ++token;audio.stop();busy=false;
 if(returnFocus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;
 if(msg)$('audio').textContent=msg;
}
function change(m,t){
 if(m==='transfer'&&!clearedGuides.has(t))m='guide';
 if(m===mode&&t===species)return;
 stop('已换一套固定旋律，不会自动试听。');
 mode=m;species=t;clearGrade();$('state').textContent='';settings();
}
function write(remove=false){
 const d=q();
 if(!remove&&d.pitch==='')return;
 if(busy)stop('上声部已更改；重新试听可听修订后的草稿。');
 d.draft=[...d.draft];d.draft[d.place]=remove?null:Number(d.pitch);
 if(remove&&document.activeElement===$('clear'))$('pitch').focus({preventScroll:true});
 $('state').textContent=remove?'已移除当前位置的上声部音。':'已写入 '+stepText(slots()[d.place])+' 的上声部音。';
 clearGrade();editor();
}
async function listen(kind,button){
 stop();
 if($('muted').checked){$('audio').textContent='已静音，可继续改谱和检查，不启动音频。';return;}
 const options={voices:kind==='both'?['cantus','counterpoint']:[kind]};
 const plan=auditionPlan(r(),q().draft,options);
 if(!plan.events.length){$('audio').textContent='这个版本没有可试听的音。';return;}
 const label=kind==='cantus'?'固定定旋律':kind==='counterpoint'?'你写的上声部':'两条声部';
 const t=token;busy=true;owner=button;$('stop').disabled=false;$('audio').textContent='正在启动 '+label+'。';
 try{
  const starts=await audio.play(plan,()=>{if(t===token)stop(label+'播放结束。',true);});
  if(starts&&t===token)$('audio').textContent='正在试听 '+label+'。';
 }catch{if(t===token)stop('不能启用音频。仍可编辑与检查。',true);}
}
for(const m of ['guide','transfer'])$(m).addEventListener('click',()=>change(m,species));
$('species-one').addEventListener('click',()=>change(mode,'First'));
$('species-four').addEventListener('click',()=>change(mode,'Third'));
$('bar').addEventListener('change',e=>chooseBar(Number(e.currentTarget.value)));
$('slot').addEventListener('change',e=>choosePlace(slots()[q().place].bar,Number(e.currentTarget.value)));
$('pitch').addEventListener('change',e=>{q().pitch=e.currentTarget.value;editor();});
$('prev-bar').addEventListener('click',()=>chooseBar(slots()[q().place].bar-1));
$('next-bar').addEventListener('click',()=>chooseBar(slots()[q().place].bar+1));
$('write').addEventListener('click',()=>write());
$('clear').addEventListener('click',()=>write(true));
$('reset').addEventListener('click',()=>{
 if(busy)stop('草稿已清空，旧试听已停止。');q().draft=emptyDraft(r());q().pitch='';clearGrade();editor();
 $('state').textContent='已清空上声部。定旋律未改。';
});
for(const [k,voice] of [['cantus-audio','cantus'],['upper-audio','counterpoint'],['mix-audio','both']])
 $(k).addEventListener('click',e=>listen(voice,e.currentTarget));
$('muted').addEventListener('change',()=>{if(busy)stop('已停止。');});
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('check').addEventListener('click',()=>{
 clearGrade();
 const a=grade(r(),q().draft);
 $('result').dataset.pass=String(a.pass);
 $('result').textContent=a.pass?'这份对位符合本练习的约束。通过不代表所有风格或艺术判断。':'仍有音程、走向、终止或装饰型没有达到本课要求。';
 $('errors').replaceChildren(...a.issues.map(e=>{
  const names=e.indices?.map(i=>slots()[i]).filter(Boolean).map(stepText)??[];
  return text('li',(names.length?names.join(' · ')+'：':'')+(explanations[e.code]??'这一处不符合本练习规则。'));
 }));
 if(a.pass&&mode==='guide'){clearedGuides.add(species);$('transfer').disabled=false;}
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&busy){e.preventDefault();stop('已停止。',true);}});
const leave=()=>{if(outOfView)return;const notice=busy?'离开画面，试听已停止。':'尚未试听。';outOfView=true;stage?.suspend();stop(notice);};
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else{outOfView=false;presentation();}});
addEventListener('pagehide',leave);
addEventListener('pageshow',()=>{outOfView=false;presentation();});
presentation();settings();
