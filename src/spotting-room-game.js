import { ROOMS, PALETTES, draftFor, guidedVersion, evaluate, renderPlan, shotAt, stamp } from './spotting-room-model.js';
import { scheduleMix, exportWav } from './spotting-room-audio.js';
import { mountSpottingScene } from './spotting-room-scene.js';
const by=k=>document.querySelector('#sr-'+k);
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const prefs=matchMedia('(prefers-reduced-motion: reduce)');
const canvas=by('canvas'),form=by('form'),chooseButtons=[...document.querySelectorAll('[data-cue]')],playButtons=[...document.querySelectorAll('[data-play]')];
const renderer=mountSpottingScene(canvas,(track,tick)=>{
  if(track>=0){
    choose(track);
    edit('hit',tick);
  }
  if(live)stop('已停在新预览位置。');
  position(tick);
});
canvas.hidden=!renderer;by('fallback').hidden=!!renderer;
let key='guide',room=ROOMS[key],draft=draftFor(room),active=0,head=0,context,live=null,token=0,generation=0;
function rowText(e){
  return e.tick+' 格 / '+stamp(room,e.tick)+' · '+e.title;
}
function illuminate(d=draft,filmTick=head){
  renderer?.update({room,draft:d,tick:filmTick,marker:head,active,safe:prefs.matches});
}
function position(tick,display=draft,filmTick=tick){
  head=Math.min(room.ticks,Math.max(0,tick));
  by('playhead').value=String(head);
  by('playhead').setAttribute('aria-valuetext',stamp(room,head));
  by('position').value=stamp(room,head)+' / '+stamp(room,room.ticks);
  const shot=shotAt(room,filmTick);
  const caption=shot===0?'安静的开场镜头':shot===1?room.events[0].caption:shot===3?'动作将继续，等待下一处画面标记':shot===4?room.events[1].caption:
    room.dialogue.lines[filmTick<(room.dialogue.start+room.dialogue.end)/2?0:1];
  if(by('caption').textContent!==caption)by('caption').textContent=caption;
  illuminate(display,filmTick);
}
function choose(i){active=i;editor();illuminate(live?.display??draft);}
function option(v,t){const o=node('option',t);o.value=String(v);return o;}
function editor(){
  const d=draft[active],symbol=active?'B':'A';
  by('edit-label').textContent='段落 '+symbol;
  for(const [i,b] of chooseButtons.entries())b.setAttribute('aria-pressed',String(i===active));
  for(const f of ['start','end','hit','fade','palette'])by(f).value=String(d[f]);
  by('active-status').textContent=symbol+'：音乐 '+stamp(room,d.start)+' → '+stamp(room,d.end)+'；标记 '+stamp(room,d.hit)+'。'+(d.end<=d.start?' 起止相反，本段不会播放。':'');
}
function invalidate(){
  by('result').hidden=true;by('result').removeAttribute('data-pass');
}
function edit(field,value){
  if(draft[active][field]===value)return;
  generation++;
  draft[active]={...draft[active],[field]:value};
  if(live)stop('已停止试听。播放会使用新的剪辑快照。');
  editor();invalidate();position(head);
}
function changeRoom(next){
  key=next;room=ROOMS[key];draft=draftFor(room);active=0;generation++;
  stop('画面原创，只有视觉对白。配乐是播放器中唯一的音轨。');
  by('export-status').textContent='';invalidate();
  by('place').textContent=room.place;by('scene-title').textContent=room.title;
  by('clock').textContent=room.meter+'/4 · ♩ '+room.tempo+' · '+stamp(room,room.ticks);
  by('brief').textContent=room.brief;
  by('grid-note').textContent='半拍刻度。音乐边界：'+room.beats.join('、')+' 格。段内的声音标记不必是小节线；对白窗必须完全空出来。';
  by('demos').hidden=key!=='guide';
  for(const id of Object.keys(ROOMS))by(id).setAttribute('aria-pressed',String(id===key));
  by('script-items').replaceChildren(node('li',rowText(room.events[0])),
    node('li','对话窗 '+room.dialogue.start+'–'+room.dialogue.end+' 格 / '+stamp(room,room.dialogue.start)+'–'+stamp(room,room.dialogue.end)+'：'+room.dialogue.lines.join(' ')),
    node('li',rowText(room.events[1])));
  for(const field of ['start','end','hit'])by(field).replaceChildren(...Array.from({length:room.ticks+1},(_,i)=>option(i,i+' 格 · '+stamp(room,i)+(room.beats.includes(i)&&field!=='hit'?' / 音乐边界':''))));
  by('palette').replaceChildren(...Object.entries(PALETTES).map(([k,p])=>option(k,p.name)));
  by('playhead').max=room.ticks;
  editor();position(0);
}
function stop(message){
  token++;
  if(live){clearTimeout(live.timer);live.sound?.stop();live=null;}
  for(const b of playButtons)b.setAttribute('aria-pressed','false');
  by('player-status').textContent=message;
}
async function playback(kind){
  stop('正在准备片头…');const call=token;
  try{
    const silent=kind==='picture',s=(['wide','tight'].includes(kind)?guidedVersion(room,kind):draft).map(d=>({...d})),plan=renderPlan(room,s);
    if(!silent){
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!Audio)throw Error('No audio');
      context??=new Audio();if(context.state!=='running')await context.resume();
    }
    if(call!==token)return;
    const clock=silent?()=>performance.now()/1000:()=>context.currentTime,begin=clock()+(silent?0:.045);
    live={timer:null,sound:silent?null:scheduleMix(context,plan,begin),display:s};
    const button=playButtons.find(b=>b.dataset.play===kind);button.setAttribute('aria-pressed','true');
    by('player-status').textContent='正在播放：'+button.textContent+'。画面和声音标记使用同一相对时基。';
    let last=-1,lastShot=-1,lastCaption=-1;
    const tick=()=>{
      if(call!==token)return;
      const next=Math.max(0,clock()-begin)/plan.tickSeconds;
      if(next>=room.ticks){stop('完整片段已播放。可继续调段落或导出。');position(room.ticks);return;}
      const adjusted=prefs.matches?Math.floor(next*4)/4:next;
      const shot=shotAt(room,next),caption=next<(room.dialogue.start+room.dialogue.end)/2?0:1;
      if(adjusted!==last||lastShot!==shot||lastCaption!==caption)position(adjusted,s,next);
      last=adjusted;lastShot=shot;lastCaption=caption;live.timer=setTimeout(tick,41);
    };tick();
  }catch{if(call===token)stop('声音不可用。可播放无配乐画面，或用分镜文字和时间完成剪辑。');}
}
by('playhead').addEventListener('input',()=>{if(live)stop('已停在新预览位置。');position(Number(by('playhead').value));});
for(const id of Object.keys(ROOMS))by(id).addEventListener('click',()=>{if(key!==id)changeRoom(id);});
for(const [i,b] of chooseButtons.entries())b.addEventListener('click',()=>choose(i));
for(const f of ['start','end','hit','fade','palette'])by(f).addEventListener('change',()=>edit(f,f==='palette'?by(f).value:Number(by(f).value)));
for(const b of playButtons)b.addEventListener('click',()=>playback(b.dataset.play));
by('stop').addEventListener('click',()=>{stop('播放已停止。');illuminate();});
by('reset').addEventListener('click',()=>changeRoom(key));
by('export').addEventListener('click',async()=>{
  const id=key,stampOfDraft=generation,button=by('export'),s=by('export-status');
  const mix=renderPlan(room,draft);
  button.disabled=true;s.textContent='正在生成 32 kHz 立体声 PCM…';
  try{
    const bytes=await exportWav(mix);
    if(stampOfDraft!==generation){s.textContent='剪辑已改变。请用当前方案重新导出。';return;}
    const href=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'})),a=node('a');
    a.href=href;a.download='overtone-score-'+id+'.wav';document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(href),1000);
    s.textContent='已生成 WAV：仅有配乐干声，不含对白或画面。';
  }catch{s.textContent='此浏览器不能离线渲染 WAV；仍可继续编辑并复核。';}
  finally{button.disabled=false;}
});
form.addEventListener('submit',e=>{
  e.preventDefault();const r=evaluate(room,draft),out=by('result'),list=node('ul');
  for(const rule of r.rules){
    const li=node('li',(rule.pass?'通过 · ':'检查 · ')+rule.name+'：'+rule.detail);
    li.dataset.rule=rule.id;li.dataset.pass=String(rule.pass);list.append(li);
  }
  out.dataset.pass=String(r.pass);out.replaceChildren(node('h3',r.pass?'通过：可交付独立配乐干声':'还有条件未满足'),list);out.hidden=false;
});
changeRoom('guide');
