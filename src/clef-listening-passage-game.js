import {ROUNDS,CLEFS,VOICES,STAFF_MIN,STAFF_MAX,convert,place,grade,measure,render} from './clef-listening-passage-model.js';
import {mountClefPassage} from './clef-listening-passage-scene.js';
import {clefListeningAudio} from './clef-listening-passage-audio.js';
const $=id=>document.getElementById('cl-'+id);
const node=(tag,s)=>Object.assign(document.createElement(tag),{textContent:s});
const labels={upper:'上声部',lower:'下声部'};
const empty=()=>({upper:[],lower:[]});
const state=Object.fromEntries(Object.keys(ROUNDS).map(id=>[id,{voice:'upper',at:0,step:0,alter:0,dur:1,draft:empty(),shown:false,completeOrigin:false,anchors:{dominant:'',tonic:''}}]));
let mode='guide',owner=null,token=0,busy=false;
const r=()=>ROUNDS[mode],s=()=>state[mode],audio=clefListeningAudio();
const canvas=$('canvas'),stage=mountClefPassage(canvas,(v,t,q)=>choose(v,t,q));
const native=matchMedia('(forced-colors: active)');
const changePresentation=()=>{
 const visual=!!stage&&!native.matches;
 canvas.hidden=!visual;$('fallback').hidden=visual;if(visual)stage.restore();
};
native.addEventListener?.('change',changePresentation);changePresentation();
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional */}
const keyText=s=>s<0?'底线以下 '+(-s)+' 格':s===0?'底线':s>8?'顶线以上 '+(s-8)+' 格':s%2===0?'第 '+(1+s/2)+' 线':'第 '+((s+1)/2)+' 间';
function update(){
 const a=r(),q=s(),v=measure(a,q.at),which=a.clefs[q.voice],tone=convert(which,q.step,q.alter);
 $('measure').textContent=(v.bar===0?'弱起':'第 '+v.bar+' 小节')+' · 格 '+v.from+'–'+(v.to-1);
 $('prev').setAttribute('aria-disabled',String(v.from<=0));
 $('next').setAttribute('aria-disabled',String(v.to>=a.end));
 $('selected').textContent=labels[q.voice]+' · '+CLEFS[which].zh+' · 格 '+q.at+' · '+keyText(q.step)+'。';
 $('part').value=q.voice;$('position').value=String(q.at);$('alter').value=String(q.alter);$('duration').value=String(q.dur);
 $('line').replaceChildren(...Array.from({length:STAFF_MAX-STAFF_MIN+1},(_,i)=>{
  const t=i+STAFF_MIN;
  return new Option(keyText(t)+' · '+convert(which,t,q.alter).text,String(t));
 }));
 $('line').value=String(q.step);
 $('note').textContent='当前输入：'+tone.text+'，从格 '+q.at+' 起，响 '+q.dur+' 格。几何与音高都随谱号转换。';
 $('drop').disabled=!q.draft[q.voice].some(n=>n.at===q.at);
 $('notes').replaceChildren(...VOICES.flatMap(v=>q.draft[v].length?q.draft[v].map(n=>node('li',labels[v]+' · 格 '+n.at+' · '+convert(a.clefs[v],n.step,n.alter).text+' · '+n.dur+' 格')):[node('li',labels[v]+'暂空。')]));
 stage?.render({round:a,view:v,voice:q.voice,at:q.at,step:q.step,draft:q.draft});
}
function read(){
 const a=r(),q=s();
 $('title').textContent=a.title;
 $('info').textContent=a.key+' · '+a.meter.join('/')+' · '+a.bpm+' BPM（'+(a.meter[1]===4?'四分音符':'附点四分音符')+'），其中特别写出 '+a.pickup+' 格弱起。上声部用'+CLEFS[a.clefs.upper].zh+'，下声部用'+CLEFS[a.clefs.lower].zh+'。';
 $('help').textContent=mode==='guide'?'这里可以独听，方便先找出每条线。完成后去新谱架，那里只开放合听。':'新节拍、新谱号、新唱句。独立场没有原谱的独听按钮；找出各声部各自的起音、音高与时值。';
 $('upper').hidden=$('lower').hidden=mode!=='guide';
 for(const id of Object.keys(ROUNDS))$(id).setAttribute('aria-pressed',String(id===mode));
 const newOptions=()=>Array.from({length:a.end},(_,i)=>new Option('格 '+i,String(i)));
 $('position').replaceChildren(...newOptions());
 for(const key of ['dominant','tonic']){
  $(key).replaceChildren(new Option('请选择起音格',''),...newOptions());
  $(key).value=q.anchors[key];
 }
 $('duration').replaceChildren(...Array.from({length:8},(_,i)=>new Option(String(i+1)+' 格',String(i+1))));
 update();
}
function choose(v,t,q=null){
 const x=s(),old=x.draft[v]?.find(n=>n.at===t);
 if(!VOICES.includes(v)||!Number.isInteger(t)||t<0||t>=r().end)return;
 x.voice=v;x.at=t;
 x.step=q??old?.step??x.step;x.alter=q==null?old?.alter??0:0;
 x.dur=old?.dur??1;
 update();
}
function clearResult(){
 $('result').textContent='';$('proof').textContent='';
 $('errors').replaceChildren();delete $('result').dataset.mode;delete $('result').dataset.pass;
}
function stop(text='',focus=false){
 ++token;audio.stop();busy=false;
 if(focus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;
 if(text)$('audio').textContent=text;
}
function switchTo(id){
 if(mode===id||id==='transfer'&&$('transfer').disabled)return;
 stop('已换谱架。只有再次明确试听才会发声。');
 $('reference').open=false;$('reference-content').replaceChildren();
 mode=id;clearResult();read();
}
const noteName=(r,m)=>{
 const names=['C','C♯','D','E♭','E','F','F♯','G','G♯','A',r.id==='guide'?'B♭':'A♯','B'];
 return names[m%12]+(Math.floor(m/12)-1);
};
$('reference').addEventListener('toggle',()=>{
 if(!$('reference').open){$('reference-content').replaceChildren();return;}
 const a=r();s().shown=true;clearResult();
 $('reference-content').replaceChildren(...VOICES.flatMap(v=>[
  node('h3',labels[v]+' · 实音原稿'),
  node('p',a.score[v].map(([t,m,d])=>'格 '+t+' '+noteName(a,m)+' '+d+'格').join('；'))]),
  node('p','结构提示：原例在格 '+a.anchors.dominant+' 有属功能支撑，格 '+a.anchors.tonic+' 确认回主。'));
});
async function listen(kind,trigger){
 stop();
 if($('muted').checked){$('audio').textContent='静音未启动。可展开谱面校对或取消静音。';return;}
 const a=r(),q=s(),which=(kind==='upper'||kind==='lower')?kind:'both';
 const plan=render(a,kind==='draft'?q.draft:null,which);
 if(!plan)return;
 if(!plan.events.length){$('audio').textContent='还没有可试听的音。';return;}
 const t=token,heard=kind==='draft'?'你的草稿':which==='both'?'整段原题':labels[which];
 busy=true;owner=trigger;$('stop').disabled=false;$('audio').textContent='正在启动 '+heard+'。';
 try{
  const started=await audio.play(plan,()=>{
   if(t!==token)return;
   if(kind==='hear')q.completeOrigin=true;
   stop(heard+' 播放结束。',true);
  });
  if(t!==token||!started)return;
  $('audio').textContent='正在试听 '+heard+'。';
 }catch{if(t===token)stop('本浏览器无法启动试听。可展开独立的谱面校对。',true);}
}
function commit(remove=false){
 const q=s(),next=place(r(),q.draft,q.voice,{at:q.at,dur:q.dur,step:q.step,alter:q.alter},remove);
 if(!next){$('edit-status').textContent='不能跨出本题或盖住同一谱架上的另一个音。请改时值或起音。';return;}
 if(busy)stop('编辑已改变，重新试听时使用新草稿。');
 q.draft=next;clearResult();
 if(remove&&document.activeElement===$('drop'))$('position').focus({preventScroll:true});
 $('edit-status').textContent=remove?'已删除这格的音。':'已写入'+labels[q.voice]+'格 '+q.at+'。';
 update();
}
$('prev').addEventListener('click',()=>{const i=measure(r(),s().at).from-1;if(i>=0)choose(s().voice,measure(r(),i).from);});
$('next').addEventListener('click',()=>{const i=measure(r(),s().at).to;if(i<r().end)choose(s().voice,i);});
$('part').addEventListener('change',()=>choose($('part').value,s().at));
$('position').addEventListener('change',()=>choose(s().voice,Number($('position').value)));
for(const [control,field] of [['line','step'],['alter','alter'],['duration','dur']])$(control).addEventListener('change',()=>{s()[field]=Number($(control).value);update();});
for(const id of Object.keys(ROUNDS))$(id).addEventListener('click',()=>switchTo(id));
for(const id of ['hear','upper','lower','draft'])$(id).addEventListener('click',e=>listen(id,e.currentTarget));
$('stop').addEventListener('click',()=>stop('已停止试听。',true));
$('muted').addEventListener('change',()=>{if(busy)stop('已停止试听。');});
$('place').addEventListener('click',()=>commit());
$('drop').addEventListener('click',()=>commit(true));
$('reset').addEventListener('click',()=>{
 if(busy)stop('已停止试听。');
 s().draft=empty();s().anchors={dominant:'',tonic:''};clearResult();read();
 $('edit-status').textContent='已清空当前场。已读过的原稿不会改记为听写。';
});
for(const key of ['dominant','tonic'])$(key).addEventListener('change',e=>{s().anchors[key]=e.currentTarget.value;clearResult();});
const faults={pitch:'谱位或音高',length:'时值',missing:'漏写',duplicate:'重复起音',range:'范围',extra:'多写',overlap:'同一声部重叠'};
$('grade').addEventListener('click',()=>{
 const q=s(),a=r();
 clearResult();
 if(Object.values(q.anchors).some(x=>x==='')){$('result').textContent='先提交属功能和回到主功能的两个起音格。';return;}
 const out=grade(a,q.draft,{dominant:Number(q.anchors.dominant),tonic:Number(q.anchors.tonic)});
 const check=q.shown?'notation':q.completeOrigin?'listening-input':'unheard-draft';
 $('result').dataset.mode=check;$('result').dataset.pass=String(out.pass);
 const text=check==='notation'?'谱面校对':check==='listening-input'?'完整播放原题后提交的数字谱面':'原题尚未完整播放的谱面';
 $('result').textContent=text+(out.pass?'通过。':'还需继续修订。');
 const detailed=v=>{
  const e=out.voices[v],missing=e.filter(x=>x.type==='missing').length;
  const results=e.filter(x=>x.type!=='missing'||q.shown).map(x=>node('li',labels[v]+' · 格 '+x.at+'：'+faults[x.type]));
  if(missing&&!q.shown)results.unshift(node('li',labels[v]+'还有 '+missing+' 个起音漏写；独立听写不展示缺失起音格。'));
  return results;
 };
 $('errors').replaceChildren(...VOICES.flatMap(detailed),
  ...(!out.anchors.dominant?[node('li','属功能位置不匹配，请核对低声部支撑和上方的导向。')]:[]),
  ...(!out.anchors.tonic?[node('li','找出属功能之后真正确立回主的位置，不要只数尾音。')]:[]));
 if(out.pass){
  $('proof').textContent='谱例中格 '+a.anchors.dominant+' 附近听到属功能支撑；格 '+a.anchors.tonic+' 开始向主音落稳。只核对这两个位置及两行音符，不判断你听到了什么或真实学习效果。';
  if(mode==='guide')$('transfer').disabled=false;
 }
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&busy){e.preventDefault();stop('已停止试听。',true);}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();stage?.cancel();}else stage?.restore();});
addEventListener('pagehide',()=>{stop();stage?.cancel();});
addEventListener('pageshow',()=>stage?.restore());
read();
