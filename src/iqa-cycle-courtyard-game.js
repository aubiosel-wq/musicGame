import {COUNT,PATTERNS,FORMS,EMPTY,skeleton,projected,setMark,grade,transport,orderTrials} from './iqa-cycle-courtyard-model.js';
import {mountCourt} from './iqa-cycle-courtyard-scene.js';
import {courtyardAudio} from './iqa-cycle-courtyard-audio.js';
const $=id=>document.getElementById('iq-'+id);
const mk=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const names={dum:'dum',tak:'tak',ornament:'轻击','':'空'};
const q=()=>({draft:EMPTY(),at:0,choice:'',visibleRef:false,completeRef:false});
const states={guide:q(),transfer:q()},order=orderTrials();
const stage=mountCourt($('canvas'),p=>p.kind==='slot'?select(p.i):write(p.kind));
const visual=matchMedia('(forced-colors: active)'),audio=courtyardAudio();
let mode='guide',round=0,token=0,opener=null,busy=false;
const s=()=>states[mode],form=()=>mode==='guide'?FORMS[0]:FORMS[order[round%order.length]],p=()=>PATTERNS[form().p];
function presentation(){
 const can=stage&&!visual.matches;
 $('canvas').hidden=!can;$('fallback').hidden=!!can;
 if(can){stage.update({draft:s().draft,at:s().at});stage.restore();}else stage?.cancel();
}
visual.addEventListener?.('change',presentation);presentation();
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional */}
$('slot').replaceChildren(...Array.from({length:COUNT},(_,i)=>new Option('第 '+(i+1)+' 格'+(i%2===0?'（四分拍起点）':''),String(i))));
function show(){
 const x=s();
 $('slot').value=String(x.at);$('choice').value=x.choice;
 $('position').textContent='当前第 '+(x.at+1)+' 格 · '+names[x.draft[x.at]]+'。敲击鼓心或鼓边只修改当前格。';
 $('text').textContent=x.draft.map((n,i)=>(i+1)+' '+names[n]).join(' · ');
 if(!$('canvas').hidden)stage?.update({draft:x.draft,at:x.at});
}
function screen(){
 for(const id of Object.keys(states))$(id).setAttribute('aria-pressed',String(mode===id));
 $('title').textContent=mode==='guide'?'中庭鼓面 · '+p().title:'中庭鼓面 · 独立试奏 '+(round%order.length+1);
 $('info').textContent=mode==='guide'?
  '导练是 '+p().name+'（'+p().title+'）。先听没有装饰的骨架；再把低声与边击放回八拍环。':
  '这一份试奏仍为 8/4（四分音符 '+form().tempo+' BPM），音乐中会有少量轻击。名称不显示，试听时也不会亮起参考击点。';
 $('reference').textContent=mode==='guide'?'听这一版骨架':'听这份独立试奏';
 $('next').hidden=mode==='guide';show();
}
function clear(){
 $('result').textContent='';delete $('result').dataset.mode;delete $('result').dataset.pass;
 $('errors').replaceChildren();
}
function select(i){if(Number.isInteger(i)&&i>=0&&i<COUNT){s().at=i;show();}}
function stop(msg='',focus=false){
 ++token;audio.stop();busy=false;
 if(focus&&document.activeElement===$('stop')&&opener?.isConnected&&!opener.disabled)opener.focus({preventScroll:true});
 opener=null;$('stop').disabled=true;
 if(msg)$('audio').textContent=msg;
}
function write(mark){
 if(busy)stop('草稿改变，旧试听已停止。');
 const x=s(),draft=setMark(x.draft,x.at,mark);if(!draft)return;
 x.draft=draft;clear();show();$('state').textContent='已把第 '+(x.at+1)+' 格写为 '+names[mark]+'。';
}
function change(id,advance=false){
 if(id==='transfer'&&$('transfer').disabled||!advance&&mode===id)return;
 stop('已换排练，不会自动发声。');
 $('study').open=false;$('study-text').replaceChildren();
 mode=id;
 if(advance){round++;states.transfer=q();}
 clear();$('state').textContent='';screen();
}
function study(){
 const env=$('study-text');env.replaceChildren();
 if(!$('study').open)return;
 s().visibleRef=true;clear();
 const data=skeleton(p());
 env.append(mk('p',p().title+'（'+p().arabic+'） · 这一教育版本：'+data.map((v,i)=>v?(i+1)+' '+names[v]:'').filter(Boolean).join('、')+'；其他格留空，试奏中的轻击不属于骨架。'));
}
function planFor(kind){
 const f=form(),a=p();
 if(kind==='reference')return transport(mode==='guide'?skeleton(a):projected(a,f.add),f.tempo,mode==='guide'?2:f.cycles);
 if(kind==='draft')return transport(s().draft,f.tempo,2);
 return {duration:.48,events:[{mark:kind,when:0}]};
}
async function listen(kind,button){
 stop();
 if($('muted').checked){$('audio').textContent='静音，未启用声音；可单独打开结构校对。';return;}
 const x=s(),plan=planFor(kind);
 if(!plan||!plan.events.some(e=>e.mark!=='click')){$('audio').textContent='草稿还没有任何敲击。';return;}
 const label=kind==='reference'?(mode==='guide'?'骨架':'独立试奏'):kind==='draft'?'当前草稿':names[kind];
 const id=token;opener=button;busy=true;$('stop').disabled=false;$('audio').textContent='正在开启 '+label+'。';
 try{
  const started=await audio.play(plan,()=>{
   if(id!==token)return;
   if(kind==='reference')x.completeRef=true;
   stop(label+' 播放结束。',true);
  });
  if(started&&id===token)$('audio').textContent='正在试听 '+label+'。参考击点不显示。';
 }catch{if(id===token)stop('声音不可用。可试着重启，也可以打开结构校对。',true);}
}
for(const mode of Object.keys(states))$(mode).addEventListener('click',()=>change(mode));
$('next').addEventListener('click',()=>change('transfer',true));
$('study').addEventListener('toggle',study);
$('slot').addEventListener('change',e=>select(Number(e.currentTarget.value)));
for(const kind of ['dum','tak','ornament'])$('place-'+kind).addEventListener('click',()=>write(kind));
$('clear-slot').addEventListener('click',()=>write(''));
$('reset').addEventListener('click',()=>{
 if(busy)stop('原试听已停止。');
 s().draft=EMPTY();s().choice='';clear();show();$('state').textContent='草稿已清空。';
});
$('choice').addEventListener('change',e=>{s().choice=e.currentTarget.value;clear();});
$('reference').addEventListener('click',e=>listen('reference',e.currentTarget));
$('draft-audio').addEventListener('click',e=>listen('draft',e.currentTarget));
$('low').addEventListener('click',e=>listen('dum',e.currentTarget));
$('high').addEventListener('click',e=>listen('tak',e.currentTarget));
$('stop').addEventListener('click',()=>stop('已停止试听。',true));
$('muted').addEventListener('change',()=>{if(busy)stop('已停止试听。');});
$('grade').addEventListener('click',()=>{
 clear();
 const x=s(),a=p();
 if(!x.choice){$('result').textContent='先选择骨架名称。';return;}
 const evaluated=grade(a,x.draft,x.choice,true);
 const kind=x.visibleRef?'notation':x.completeRef?'played-reference':'draft-input';
 $('result').dataset.pass=String(evaluated.pass);$('result').dataset.mode=kind;
 const route=x.visibleRef?'结构校对':x.completeRef?'完整播放后的草稿':'未完整播放原题的草稿';
 $('result').textContent=route+(evaluated.pass?'：骨架和名称通过。':'：找出识别或时间格上的差别。');
 if(evaluated.pass){
  if(mode==='guide')$('transfer').disabled=false;
  $('errors').append(mk('li','同为 8/4 不能保证鼓心重击与边击出现的位置相同。软件只验这份教学骨架的写法。'));
  return;
 }
 const details=[];
 if(evaluated.issues.some(e=>e.type==='identity'))details.push('名称未匹配这一份课堂骨架。');
 const critical=evaluated.issues.filter(e=>e.type==='wrong-anchor'||e.type==='new-anchor');
 if(critical.length){
  if(mode==='guide'||x.visibleRef)details.push(...critical.map(e=>'第 '+(e.i+1)+' 格：'+(e.type==='wrong-anchor'?'原型需要另一种主击。':'这里不应新增主击。')));
  else details.push('有 '+critical.length+' 个主击或留白的位置不一致；独立试听不显示原始击点。');
 }
 if(evaluated.issues.some(e=>e.type==='ornaments'))details.push('轻装饰最多保留三处，且不能代替骨架。');
 $('errors').replaceChildren(...details.map(t=>mk('li',t)));
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&busy){e.preventDefault();stop('已停止试听。',true);}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();stage?.cancel();}else stage?.restore();});
addEventListener('pagehide',()=>{stop();stage?.cancel();});
addEventListener('pageshow',()=>stage?.restore());
screen();
