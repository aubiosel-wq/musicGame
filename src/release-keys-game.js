import {CASES,KEYS,publicMeta,beginTake,recordInput,interruptTake,finishTake,gradeTake} from './release-keys-model.js';
import {mountReleaseKeys,printedReleaseKeysScore} from './release-keys-scene.js';
import {createReleaseKeysAudio} from './release-keys-audio.js';
import {eventPerformanceMs} from './timing-calibration-model.js';

const $=id=>document.getElementById('rk-'+id);
const make=(name,text)=>{const e=document.createElement(name);if(text!=null)e.textContent=text;return e;};
const keys=new Map(KEYS.map(k=>[k.id,k])), byCode=new Map(KEYS.map(k=>[k.code,k]));
const held=new Map(),buttons=new Map();
const forced=matchMedia('(forced-colors: active)');
const side={left:'左手',right:'右手'}, dom={left:'lower',right:'upper'};
let edition='guide',unlocked=false,selected='right',gate=null,pending=false,epoch=0,timer=0,frame=0,receipt=null,stage=null;
let score=CASES[edition],meta=publicMeta(score),away=false;
const audio=createReleaseKeysAudio({onInterruption:()=>abort('audio-state','音频时钟中断；本次不计分。')});
const put=(id,text)=>{const e=$(id);if(e.textContent!==text)e.textContent=text;};
const say=text=>put('state',text);
const mode=()=>$('key-mode').value==='sticky'?'sticky':'held';
const time=e=>eventPerformanceMs(e,performance.now())/1000;
const state=()=>({meta,held:{left:[...held.values()].filter(k=>k.hand==='left').map(k=>k.midi),right:[...held.values()].filter(k=>k.hand==='right').map(k=>k.midi)},selectedHand:selected,inputMode:mode()});
function draw() {
 const v=state();
 for(const h of ['left','right']){
  const values=v.held[h];
  $(dom[h]+'-held').textContent=values.length?side[h]+' 按住 '+KEYS.filter(k=>k.hand===h&&values.includes(k.midi)).map(k=>k.note).join('、') : side[h]+' 没有按键';
  $(dom[h]).setAttribute('aria-pressed',String(selected===h));
 }
 for(const [id,b] of buttons){
  const active=[...held.values()].some(k=>k.id===id);
  b.dataset.down=String(active);
  if(mode()==='sticky')b.setAttribute('aria-pressed',String(active));else b.removeAttribute('aria-pressed');
 }
 if(!away)stage?.render(v);
}
function controls(){
 const active=Boolean(gate)||pending;
 $('guide').setAttribute('aria-pressed',String(edition==='guide'));
 $('transfer').setAttribute('aria-pressed',String(edition==='transfer'));
 $('guide').disabled=active;$('transfer').disabled=active||!unlocked;
 $('start').disabled=active;$('stop').disabled=!active&&!held.size;$('key-mode').disabled=active;
 $('check').disabled=!receipt||active;
}
function clearReceipt() {
 receipt=null;
 $('result').textContent='尚未完成本次实奏。';delete $('result').dataset.state;
 for(const h of ['left','right'])$(dom[h]+'-result').replaceChildren();
 $('errors').replaceChildren();
}
function silent(){return $('muted').checked;}
function at(e){
 if(!gate)return 0;
 return (gate.clock==='audio'?audio.read(e).seconds:time(e))-gate.origin;
}
function cancelTimers(){if(timer)clearTimeout(timer);if(frame)cancelAnimationFrame(frame);timer=0;frame=0;}
function reset(){
 epoch++;cancelTimers();audio.stop();held.clear();gate=null;pending=false;draw();controls();
 put('beat','尚未计时');put('phase','待机');
}
function abort(reason,notice) {
 if(gate)gate.take=interruptTake(gate.take,reason);
 reset();clearReceipt();controls();
 $('result').textContent='本次不计分。';$('result').dataset.state='unscored';say(notice);
}
function localGesture(key,token,event) {
 if(!key||!token||held.has(token)||(!gate&&[...held.values()].some(n=>n.id===key.id))||
  pending||away||document.hidden)return;
 selected=key.hand;
 if(gate){
  const r=recordInput(score,gate.take,{type:'down',keyId:key.id,token,at:at(event),repeat:event?.repeat===true});
  gate.take=r.take;
  if(r.action==='interrupt'){abort('invalid-input','输入计时断开；本次不计分。');return;}
  if(r.action!=='start')return;
 }
 held.set(token,key);draw();controls();
 if(silent())return;
 const id=epoch;
 if(gate)audio.press(token,key.hand,key.midi);
 else void audio.unlock().then(ok=>{if(ok&&id===epoch&&!silent()&&held.get(token)===key)audio.press(token,key.hand,key.midi);});
}
function localRelease(token,event,cancelled=false){
 if(!held.has(token))return;
 if(cancelled&&gate){abort('contact-lost','按键接触中断；没有把失去接触当成正确松键，本次不计分。');return;}
 if(gate){
  const r=recordInput(score,gate.take,{type:'up',token,at:at(event)});
  gate.take=r.take;
  if(r.action==='interrupt'){abort('invalid-input','输入计时断开；本次不计分。');return;}
 }
 held.delete(token);audio.release(token);draw();controls();
}
const locate=(hand,midi)=>keys.get(hand+'-'+midi);
function toggle(key,e){
 if(!key||mode()!=='sticky')return;
 const token='sticky:'+key.id;
 if(held.has(token))localRelease(token,e);else localGesture(key,token,e);
}
function changeHand(hand){if(['left','right'].includes(hand)){selected=hand;draw();}}
function wire(key) {
 const b=make('button',key.note+' · '+key.key);b.type='button';b.dataset.key=key.id;
 b.setAttribute('aria-label',side[key.hand]+' '+key.note+'，电脑键 '+key.key);
 b.setAttribute('aria-keyshortcuts',key.key);
 b.addEventListener('pointerdown',e=>{
  if(mode()==='sticky'||e.button!==0)return;
  e.preventDefault();
  try{b.setPointerCapture(e.pointerId);}catch{/* browsers with no pointer capture */}
  localGesture(key,'native:'+e.pointerId,e);
 });
 b.addEventListener('pointerup',e=>localRelease('native:'+e.pointerId,e));
 for(const ev of ['pointercancel','lostpointercapture'])b.addEventListener(ev,e=>localRelease('native:'+e.pointerId,e,true));
 b.addEventListener('click',e=>toggle(key,e));
 b.addEventListener('keydown',e=>{
  if(!['Enter','Space'].includes(e.code))return;
  if(e.repeat){e.preventDefault();return;}
  if(mode()==='sticky')return;
  e.preventDefault();localGesture(key,'focus:'+key.id+':'+e.code,e);
 });
 b.addEventListener('keyup',e=>{
  if(mode()==='sticky'||!['Enter','Space'].includes(e.code))return;
  e.preventDefault();localRelease('focus:'+key.id+':'+e.code,e);
 });
 b.addEventListener('blur',e=>{
  for(const code of ['Enter','Space'])localRelease('focus:'+key.id+':'+code,e,true);
 });
 buttons.set(key.id,b);$(dom[key.hand]+'-keys').append(b);
}
for(const k of KEYS)wire(k);
$('key-mode').addEventListener('change',()=>{
 if(held.size)reset();
 draw();say(mode()==='sticky'?'逐次操作：一次激活按下，再激活同一键才松开；时值仍照实计。':'持续操作：按下保持，抬起松开。');
});
for(const h of ['left','right'])$(dom[h]).addEventListener('click',()=>changeHand(h));
const acceptedKey=e=>byCode.get(e.code);
function ignoreKey(e){return e.ctrlKey||e.metaKey||e.altKey||e.target?.closest('select,input,textarea,[contenteditable=true]');}
addEventListener('keydown',e=>{
 const key=acceptedKey(e);
 if(!key||ignoreKey(e)||e.repeat)return;
 e.preventDefault();
 if(mode()==='sticky')toggle(key,e);else localGesture(key,'keyboard:'+e.code,e);
});
addEventListener('keyup',e=>localRelease('keyboard:'+e.code,e));
addEventListener('blur',()=>{if(gate||pending)abort('focus','失去本页焦点；本次不计分。');else if(held.size)reset();});
function showScore(){
 score=CASES[edition];meta=publicMeta(score);
 const notation=printedReleaseKeysScore(meta);
 $('score').replaceChildren(notation.svg);
 $('score-text').replaceChildren(...notation.description.map(line=>make('li',line)));
 $('title').textContent=meta.title;
 $('audio').textContent=silent()?'已选择无声视觉拍点；记录按键时值，不验证听辨。':'只有主动开始或按键时才有声音。';
 $('brief').textContent=edition==='guide'?'右手的连线是同一音，跨过小节线而不再触键。左手相同音高若没有连线，松开再击；看各手自己的休止。':'换新谱、拍号和保持长音的手。只按印刷谱，听不到答案示范。';
 $('reference').textContent=meta.key+' · '+(Array.isArray(meta.meter)?meta.meter.join('/'):meta.meter)+' · ♩ = '+meta.bpm+'，只用中性节拍。';
 clearReceipt();draw();controls();
}
function gradeView(result,record){
 receipt=result;
 const verdict=$('result');
 verdict.dataset.state=!result.scored?'unscored':result.pass?'pass':'retry';
 const method=record.method==='sticky'?'逐次按下／松开':'持续按住／松开';
 const reference=record.clock==='audio'?'有声拍点':'无声视觉拍点';
 verdict.textContent=!result.scored?'本次不计分。':(result.pass?'两手的起音、松键、连线与休止均符合本室规则。':'还有需要核对的独立条件。')+' '+method+'；'+reference+'。';
 const label={onset:'起音',pitch:'音高',release:'松键',duration:'时值',rests:'写明的休止',ties:'连续连线',
  reattacks:'未连线的同音再触',ensemble:'双手拍点',overlap:'重叠',integrity:'输入完整性',phase:'整体相对拍点'};
 const causes={'offbeat':'偏离拍位','missing-attack':'未击键','wrong-pitch':'按错音','missing-pitch':'缺少目标音',
  'release-time':'松手时点偏离','unreleased':'没有真正松手','no-measured-duration':'没有测到完整时值',
  'duration-length':'实际时值偏离','extra-attack':'额外击键','rest-occupied':'在该手的休止里仍按着琴键',
  'tie-continuity':'没有持续越过小节线','tie-extra-attack':'连线中间再次击键',
  'untied-repeat-needs-release':'同音未连线，须先松手再击','same-hand-overlap':'同一手的两音重叠',
  'hand-entry-separation':'两次应同时的动作未对齐','common-offset':'整体离拍超过本题允许的移量',
  'press-outside-window':'在计时范围外按下','release-outside-window':'在计时范围外松开','same-key-occupied':'试图重复按下尚未松开的同一键'};
 for(const h of ['left','right']){
  const r=result.hands?.[h],el=$(dom[h]+'-result');
  if(!r){el.replaceChildren();continue;}
  const ratio=(a,k)=>a.filter(n=>n[k]===true).length+'/'+a.length;
  el.replaceChildren(make('p',
   '起音 '+ratio(r.notes,'onset')+' · 音高 '+ratio(r.notes,'pitch')+' · 松键 '+ratio(r.notes,'release')+
   ' · 时值 '+ratio(r.notes,'duration')+' · 休止 '+ratio(r.rests,'ok')+
   (r.ties.length?' · 连线 '+ratio(r.ties,'ok'):'')+
   (r.reattacks.length?' · 再触 '+ratio(r.reattacks,'ok'):'')+
   ' · 额外 '+r.extras.length));
 }
 $('errors').replaceChildren(...(result.issues??[]).slice(0,30).map(i=>{
  const h=i.hand&&side[i.hand]?side[i.hand]+' · ':'';
  const where=Number.isFinite(i.tick)?'第 '+(1+Math.floor(i.tick/meta.barTicks))+' 小节，第 '+(1+i.tick%meta.barTicks/2)+' 拍 · ':'';
  return make('li',h+where+(label[i.section]??'检查')+'：'+(causes[i.code]??'请对照实际按键'));
 }));
 if(result.scored&&result.pass&&edition==='guide')unlocked=true;
 controls();
}
function end(id){
 if(id!==epoch||!gate)return;
 const elapsed=at();
 if(elapsed<meta.finish-.002){timer=setTimeout(()=>end(id),Math.max(10,(meta.finish-elapsed)*1000+5));return;}
 const old=gate;
 const finished=finishTake(score,old.take,Math.max(elapsed,meta.finish));
 const result=gradeTake(score,finished);
 reset();gradeView(result,old);say('已结束。起音和松键分别核对；按住未松不会自动补写松键。');
}
function showBeat(id){
 if(id!==epoch||!gate)return;
 const elapsed=at();
 const b=Math.floor(elapsed/meta.beat), bars=meta.barTicks/2;
 if(b<0){
  put('phase','预备');
  put('beat','预备 · '+Math.max(1,meta.countIn+b+1));
 }else if(elapsed>=meta.duration){
  put('phase','收尾');
  put('beat','收尾 · 照谱松键');
 }else{
  put('phase','演奏');
  put('beat','第 '+(1+Math.floor(b/bars))+' 小节 · 第 '+(1+b%bars)+' 拍');
 }
 frame=requestAnimationFrame(()=>showBeat(id));
}
for(const id of ['guide','transfer'])$(id).addEventListener('click',()=>{
 if(id===edition||id==='transfer'&&!unlocked)return;
 reset();edition=id;showScore();say('已换谱，尚未计时或播放。');
});
$('start').addEventListener('click',async()=>{
 if(held.size){say('请先松开全部按键再开始。');return;}
 reset();clearReceipt();const id=epoch;
 const method=mode(), quiet=silent();pending=true;controls();
 if(!quiet){
  const ok=await audio.unlock();
  if(id!==epoch)return;
  if(!ok){abort('audio','无法启动节拍器；本次不计分。可主动选择无声视觉拍点后重试。');return;}
 }
 if(document.hidden||id!==epoch)return;
 const origin=quiet?time()+.19+meta.countIn*meta.beat:
  audio.arm({pulseSeconds:meta.beat,countIn:meta.countIn,beats:meta.ticks/2,perBar:meta.barTicks/2});
 if(origin===null){abort('audio','未启动节拍器；本次不计分。');return;}
 gate={origin,method,clock:quiet?'visual':'audio',take:beginTake(score,{inputMode:method,clockMode:quiet?'visual':'audio',audioMode:quiet?'silent':'audible'})};
 pending=false;controls();say(quiet?'等待无声视觉预备拍；只记录实际按下和松开。':'等待预备拍。只有中性拍点和你自己的琴键能发声。');
 showBeat(id);timer=setTimeout(()=>end(id),(meta.finish+meta.countIn*meta.beat+.22)*1000);
});
$('stop').addEventListener('click',()=>abort('stop','已停止；中断的实奏不计分。'));
$('muted').addEventListener('change',()=>{
 if(gate||pending){abort('audio-mode','更改声音模式中断计时；本次不计分。');return;}
 if(held.size)reset();
 $('audio').textContent=silent()?'已选择无声视觉拍点；记录按键时值，不验证听辨。':'只有主动开始或按键时才有声音。';
});
$('check').addEventListener('click',()=>$('result').focus({preventScroll:true}));
stage=mountReleaseKeys($('canvas'),{
 onPress:v=>{const k=locate(v.hand,v.midi);if(mode()==='sticky')toggle(k,v.event??v);else localGesture(k,'projected:'+v.token,v.event??v);},
 onRelease:v=>localRelease('projected:'+v.token,v.event??v,v.cancelled===true),
 onToggle:v=>toggle(locate(v.hand,v.midi),v.event??v),
 onChoose:v=>changeHand(typeof v==='string'?v:v.hand),
});
function leave(){
 if(away)return;away=true;
 if(gate||pending)abort('visibility','离开练习，本次不计分。');else if(held.size)reset();
 stage?.suspend?.();
}
addEventListener('pagehide',leave);
function presentation(){
 const native=stage?.available===false||forced.matches;
 $('canvas').hidden=native;$('fallback').hidden=!native;
 if(native)stage?.suspend?.();else if(!away)stage?.resume?.();
}
forced.addEventListener?.('change',presentation);
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)leave();else{away=false;presentation();draw();}
});
addEventListener('pageshow',()=>{away=false;presentation();draw();});
$('result').tabIndex=-1;
try{if(JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true)$('muted').checked=true;}catch{/* local preference unavailable */}
presentation();
showScore();
