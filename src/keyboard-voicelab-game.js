import{VOICES,PARTS,KEYS,SCORES,BEATS,COUNT_IN,HZ,noteName,midiNote,partForPitch,stemPlan,gradeTake}from'./keyboard-voicelab-model.js';
import{mountKeyboardRoom}from'./keyboard-voicelab-scene.js';import{drawNotation}from'./keyboard-voicelab-notation.js';
const get=k=>document.getElementById('kv-'+k),create=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
const status=(text,k='')=>{get('status').textContent=text;get('status').dataset.state=k;};
const opt=(v,t)=>{const e=create('option',t);e.value=v;return e;};
const held=new Map(),scheduled=new Set(),keyButtons=new Map();
let mode='guide',unlocked=false,ctx=null,bus=null,timer=0,clock=0,serial=0,demo=null,take=null,busy=false;
let access=null,input=null,midiSeq=0,selectedPort='';
const score=()=>SCORES[mode];
const scene=mountKeyboardRoom(get('canvas'),press,release);if(!scene.available){get('canvas').hidden=true;get('fallback').hidden=false;}
for(const voice of [...PARTS].reverse()){
 const row=create('div');row.className='kv-keyrow';row.append(create('span',VOICES[voice].label));
 for(const [p,k]of VOICES[voice].keys){
  const b=create('button',k+' · '+noteName(p));b.type='button';b.dataset.pitch=p;b.setAttribute('aria-label',VOICES[voice].label+' '+noteName(p)+'，电脑键 '+k);
  b.addEventListener('pointerdown',e=>{if(e.button===0){b.setPointerCapture?.(e.pointerId);press('touch:'+e.pointerId,p);}});
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,e=>release('touch:'+e.pointerId));
  b.addEventListener('keydown',e=>{if((e.code==='Space'||e.code==='Enter')&&!e.repeat){e.preventDefault();press('focus:'+p,p);}});
  b.addEventListener('keyup',e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();release('focus:'+p);}});
  b.addEventListener('blur',()=>release('focus:'+p));
  row.append(b);keyButtons.set(p,b);
 }
 get('keys').append(row);
}
function paint(){
 const active=[...held.values()].map(x=>x.pitch);
 for(const [p,b]of keyButtons)b.dataset.down=String(active.includes(p));
 scene.render({active,demo});
}
function buttons(){get('demo').disabled=busy;get('start').disabled=busy;get('stop').disabled=!busy;get('transfer').disabled=!unlocked;}
async function audio(){
 const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return false;
 try{if(!ctx){ctx=new Audio();bus=ctx.createGain();bus.gain.value=.22;bus.connect(ctx.destination);}if(ctx.state!=='running')await ctx.resume();return ctx.state==='running';}catch{return false;}
}
function oscillator(t,hz,v,seconds=null,click=false){
 const o=ctx.createOscillator(),g=ctx.createGain(),amp=click?.085:v==='high'?.13:.105;
 o.type=click?'sine':VOICES[v].wave;o.frequency.setValueAtTime(hz,t);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+.013);
 o.connect(g).connect(bus);scheduled.add(o);o.onended=()=>{scheduled.delete(o);o.disconnect();g.disconnect();};o.start(t);
 if(seconds!==null){g.gain.setValueAtTime(amp,t+seconds-.037);g.gain.linearRampToValueAtTime(0,t+seconds);o.stop(t+seconds);}
 return{o,g};
}
function releaseTone(tone){
 if(!tone||!ctx)return;
 const {g,o}=tone,t=ctx.currentTime;
 try{if(g.gain.cancelAndHoldAtTime)g.gain.cancelAndHoldAtTime(t);else{g.gain.cancelScheduledValues(t);g.gain.setValueAtTime(.09,t);}g.gain.linearRampToValueAtTime(0,t+.045);o.stop(t+.05);}catch{}
}
function stop(){
 ++serial;clearTimeout(timer);clearInterval(clock);
 busy=false;take=null;demo=null;
 for(const x of held.values())releaseTone(x.tone);
 held.clear();for(const o of scheduled)try{o.stop();}catch{}
 scheduled.clear();get('beat-text').textContent='未播放';buttons();paint();
}
function sampleTime(e){
 const now=performance.now(),t=e?.timeStamp;return Number.isFinite(t)&&t>0&&t<=now+25&&t>=now-2000?t:now;
}
function press(token,pitch,e){
 if(held.has(token)||!partForPitch(pitch))return;
 const now=sampleTime(e),gate=take;let entry=null;
 if(gate){const b=(now-gate.start)/gate.ms;if(b>=-.35&&b<=BEATS+.22){entry={pitch,down:b,up:null};gate.played.push(entry);}}
 const hit={pitch,entry,tone:null,take:gate};held.set(token,hit);paint();
 void audio().then(ok=>{if(ok&&held.get(token)===hit)hit.tone=oscillator(ctx.currentTime+.01,HZ(pitch),partForPitch(pitch));});
}
function release(token,e){
 const h=held.get(token);if(!h)return;
 if(take===h.take&&take&&h.entry)h.entry.up=(sampleTime(e)-take.start)/take.ms;
 held.delete(token);releaseTone(h.tone);paint();
}
const keyToken=e=>'key:'+(e.code||e.key.toLowerCase());
window.addEventListener('keydown',e=>{
 const k=e.key.toLowerCase(),pitch=KEYS[k];
 if(!pitch||e.ctrlKey||e.metaKey||e.altKey||e.repeat||e.target?.closest?.('select,input,textarea,[contenteditable=true]'))return;
 e.preventDefault();press(keyToken(e),pitch,e);
});
window.addEventListener('keyup',e=>release(keyToken(e),e));
window.addEventListener('blur',()=>{
 const down=[...held.keys()].filter(k=>k.startsWith('key:')||k.startsWith('focus:'));
 if(down.length&&take){stop();status('键盘失焦时仍有按键，本次实奏不计分。');}
 else for(const k of down)release(k);
});
function showScore(){
 const s=score();get('clock').textContent='♩ = '+s.bpm+' BPM · C 大调音高材料';get('title').textContent=s.title;
 get('brief').textContent=mode==='guide'?'先单听中声部，试着在上声部长音仍按住时重触中声部；低音按自己的时值结束。':'新的速度与三个声部的节奏、音序都已改变。照谱保持长音，不用踏板补足。';
 for(const k of Object.keys(SCORES))get(k).setAttribute('aria-pressed',String(mode===k));
 drawNotation(s,get('score'),get('score-data'));status('可先单听任一声部，或直接用琴键试音。');
 get('verdict').textContent='尚未完成本谱实奏。';get('verdict').dataset.state='';get('results').replaceChildren();buttons();
}
for(const k of Object.keys(SCORES))get(k).addEventListener('click',()=>{if(mode!==k&&(k!=='transfer'||unlocked)){stop();mode=k;showScore();}});
get('stop').addEventListener('click',()=>{stop();status('已停止；未完成的实奏不计分。');});
get('demo').addEventListener('click',async()=>{
 stop();const id=serial;demo=get('stem').value;busy=true;buttons();paint();
 if(!await audio()){if(id===serial){stop();status('无法播放本地合成音，请检查浏览器。');}return;}
 if(id!==serial)return;
 const p=stemPlan(score(),demo),t=ctx.currentTime+.11;
 for(const n of p.events)oscillator(t+n.seconds,HZ(n.pitch),n.voice,n.duration);
 status('试听 '+(demo==='all'?'合奏':VOICES[demo].label)+'。同时按键可听见自己的音。');
 timer=window.setTimeout(()=>{if(id===serial){stop();status('示范已结束。');}},(p.seconds+.17)*1000);
});
function result(graded){
 const box=get('results');box.replaceChildren();
 for(const v of [...PARTS].reverse()){
  const p=graded.parts[v],article=create('article'),heading=create('h3',VOICES[v].label);
  article.dataset.part=v;article.dataset.state=p.pass?'pass':'retry';article.append(heading,
   create('p','起音 '+p.onset+'/'+p.expected+' · 时值 '+p.held+'/'+p.expected+' · 漏音 '+p.omitted+' · 额外或错误音 '+p.extra),
   create('p','短按 '+p.short+' · 长按 '+p.long+' · 未松 '+p.unreleased));
  const faults=p.rows.filter(r=>!r.onset||!r.hold);
  if(faults.length){
   const list=create('ul');for(const n of faults.slice(0,4)){
    const label={missing:'漏音或偏离拍位',short:'过早松开',long:'过晚松开',unreleased:'未松开',offbeat:'起音偏拍'}[n.kind];
    list.append(create('li','第 '+(1+Math.floor(n.at/4))+' 小节 · 拍位 '+(1+n.at%4)+' · '+noteName(n.pitch)+'：'+label));
   }article.append(list);
  }
  box.append(article);
 }
 const v=get('verdict');v.dataset.state=graded.pass?'pass':'retry';
 if(graded.pass&&mode==='guide'){unlocked=true;buttons();}
 v.textContent=graded.pass?(mode==='guide'?'三声部起音、时值与额外音检查均通过。白铜室已开放。':'新谱三声部起音、时值与额外音检查均通过。'):'三声部未全部通过。请按下面的声部回执核查起音与松键。';
}
get('start').addEventListener('click',async()=>{
 stop();const id=serial;busy=true;buttons();
 get('verdict').dataset.state='';get('verdict').textContent='正在记录本次实奏，结束后给出回执。';get('results').replaceChildren();
 if(!await audio()){if(id===serial){stop();status('实奏需要本地节拍器。无法启动音频。');}return;}
 if(id!==serial)return;
 const q=60/score().bpm,lead=.16,ref=performance.now(),t=ctx.currentTime+lead;
 take={ms:q*1000,start:ref+(lead+COUNT_IN*q)*1000,played:[]};
 for(let i=0;i<BEATS+COUNT_IN;i++)oscillator(t+i*q,i===COUNT_IN||i===COUNT_IN+4?990:i<COUNT_IN?770:540,'bass',.077,true);
 status('等待两拍预备，然后按谱演奏。弹松时值，不用踏板。','running');
 const tick=()=>{
  if(id!==serial||!take)return;const b=(performance.now()-take.start)/take.ms;
  get('beat-text').textContent=b<0?'预备 · '+Math.max(1,Math.min(COUNT_IN,COUNT_IN+Math.floor(b)+1)):
   b<BEATS?'第 '+(1+Math.floor(b/4))+' 小节 · 第 '+(1+Math.floor(b%4))+' 拍':'收尾';
 };
 clock=window.setInterval(tick,90);tick();
 timer=window.setTimeout(()=>{if(id===serial&&take){const r=gradeTake(score(),take.played);stop();result(r);status('实奏已结束。查看分声部诊断。');}},(lead+(COUNT_IN+BEATS+.42)*q)*1000);
});
function midiStatus(t){get('midi-status').textContent=t;}
function receive(e){
 const m=midiNote(e.data);if(!m)return;
 const token='midi:'+m.channel+':'+m.pitch;if(m.kind==='down')press(token,m.pitch,e);else release(token,e);
}
function drop(){
 if(input){input.removeEventListener('midimessage',receive);input=null;}
 const sounding=[...held.keys()].filter(k=>k.startsWith('midi:'));
 if(sounding.length&&take){stop();status('MIDI 输入已切换或断开；本次实奏不计分。');}
 else for(const k of sounding)release(k);
}
function ports(){
 if(!access)return;
 const choices=[...access.inputs.values()].filter(x=>x.state!=='disconnected'),menu=get('port');
 if(input&&!choices.includes(input))drop();
 menu.replaceChildren(opt('','选择 MIDI 输入'),...choices.map((x,i)=>opt(x.id,x.name||'输入端口 '+(i+1))));
 menu.disabled=choices.length===0;menu.value=choices.some(x=>x.id===selectedPort)?selectedPort:'';
 if(!choices.length)midiStatus('未发现输入端口；电脑键和触屏仍可使用。');
}
get('port').addEventListener('change',e=>{
 drop();selectedPort=e.target.value;input=access?.inputs.get(selectedPort)||null;
 if(input&&input.state!=='disconnected'){input.addEventListener('midimessage',receive);void audio();midiStatus('已选定本地 MIDI 输入。仅接收本练习范围内音符。');}
 else midiStatus('未选用任何 MIDI 输入。');
});
get('connect').addEventListener('click',async()=>{
 if(typeof navigator.requestMIDIAccess!=='function'){midiStatus('此浏览器不提供 Web MIDI；可继续用电脑键盘和触屏。');return;}
 const id=++midiSeq;get('connect').disabled=true;get('disconnect').disabled=false;
 try{
  const a=await navigator.requestMIDIAccess({sysex:false,software:false});if(id!==midiSeq)return;
  access=a;access.addEventListener('statechange',ports);midiStatus('已请求只读练习范围；请在下方选择输入端口。');ports();
 }catch{if(id!==midiSeq)return;get('connect').disabled=false;get('disconnect').disabled=true;midiStatus('未获得 MIDI 输入许可；电脑键盘和触屏仍可使用。');}
});
function disconnect(){
 ++midiSeq;drop();access?.removeEventListener('statechange',ports);access=null;selectedPort='';
 get('connect').disabled=false;get('disconnect').disabled=true;get('port').disabled=true;get('port').replaceChildren();
 midiStatus('已结束此页面的 MIDI 监听；浏览器的权限设置未改动。');
}
get('disconnect').addEventListener('click',disconnect);
window.addEventListener('pagehide',()=>{stop();disconnect();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){const was=busy;stop();if(was)status('已离开练习页面，本次实奏不计分。');}});
showScore();
