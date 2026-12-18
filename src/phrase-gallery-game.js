import { PIECES, initials, plan, example, assess, beatText, pitchName } from './phrase-gallery-model.js';
import { scoreMarkup, printedDescription } from './phrase-gallery-notation.js';
import { mountGallery } from './phrase-gallery-scene.js';
const by=id=>document.querySelector('#pg-'+id);
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const status=by('audio-status'),canvas=by('canvas'),scene=mountGallery(canvas,action);
const playerButtons=[...document.querySelectorAll('[data-play]')];
const sounds={line:[['triangle',1,.63],['sine',2,.20],['sine',3,.095],['sine',5,.035]],sustain:[['sine',1,.82],['triangle',2,.12]],low:[['triangle',1,.84]],reply:[['sine',1,.79],['sine',2,.12]]};
const media=matchMedia('(prefers-reduced-motion: reduce)');
let key='guide',piece=PIECES[key],draft=initials(piece),selected=0,context,live=null,token=0;
canvas.hidden=!scene;by('fallback').hidden=!!scene;
function invalidate(){by('result').hidden=true;by('result').removeAttribute('data-pass');}
function choose(i){if(i<0||i>=piece.phrases.length)return;selected=i;editor(true);}
function action(kind,id){
  if(kind==='phrase')return choose(id);
  update('peak',piece.phrases[selected].first+id);
}
function update(f,v){
  if(draft[selected][f]===v)return;
  draft[selected]={...draft[selected],[f]:v};
  if(live)stop('编辑已改变，播放停止。可重新试听新计划。');
  invalidate();editor(false);
}
function editor(newOptions){
  const p=piece.phrases[selected],s=piece.score[p.first],n=piece.score[p.last],d=draft[selected],chosen=plan(piece,draft);
  by('edit-label').textContent='第 '+(selected+1)+' 乐句';
  [...by('phrases').children].forEach((button,i)=>button.setAttribute('aria-pressed',String(i===selected)));
  if(newOptions){
    by('score').innerHTML=scoreMarkup(piece,selected); // wholly authored numeric/symbolic score, not user HTML
    by('cue').textContent='此句写定的合奏回应：'+beatText(p.reply[0],piece)+'起，长度 '+(p.reply[1]-p.reply[0])/2+' 拍。谱上的 p → mf → p 表示力度方向，括线圈出中段。';
    const empty=el('option','未设置重心');empty.value='-1';
    by('peak').replaceChildren(empty,...piece.score.slice(p.first,p.last+1).map((note,i)=>{
      const opt=el('option',(i+1)+' · '+printedDescription(note,piece));opt.value=String(p.first+i);return opt;
    }));
    by('note-list').replaceChildren(...piece.score.slice(p.first,p.last+1).map((note,i)=>el('li',printedDescription(note,piece)+(p.peaks.includes(p.first+i)?' · mf 区间':i===0||i===p.last-p.first?' · p':'') )));
  }
  for(const f of ['entry','release','peak','level'])by(f).value=String(d[f]);
  const start=chosen.line[p.first],end=chosen.line[p.last],lead=start.begin>=0?beatText(start.begin,piece):'乐曲开始前';
  by('bounds').textContent='本句实际计划：'+pitchName(s.midi)+' 在 '+lead+' 入；'+pitchName(n.midi)+' 在 '+beatText(end.end,piece)+' 收（首末起音之间的记谱不移动）。'+
    (start.end<=start.begin||end.end<=end.begin?' 边缘一音已无长度，试听会省去它。':'');
  scene?.update({piece,draft,selected});
}
function setPiece(id){
  key=id;piece=PIECES[key];draft=initials(piece);selected=0;stop('静音也可以完成排练。合成的“啊”只是中性音色示意。');invalidate();
  by('stage-title').textContent=piece.title;
  by('meter').textContent=piece.key+' · '+piece.meter+'/4 · ♩ '+piece.bpm;
  by('overview').textContent=piece.overview;
  by('coach').textContent=id==='guide'
    ? '示范 A 留出较明晰的空隙；示范 B 保留完整书面收尾。两者都不改合奏。试着自己排一份，比较同一句如何显出不同方向。'
    : '新的曲谱无示范答案。起拍与回应都在谱和提示里；请自己为每句选重心、入口与音尾。';
  by('demos').hidden=id!=='guide';
  for(const id of Object.keys(PIECES))by(id).setAttribute('aria-pressed',String(id===key));
  by('phrases').replaceChildren(...piece.phrases.map((_,i)=>{const b=el('button','乐句 '+(i+1));b.type='button';b.dataset.phrase=String(i);b.addEventListener('click',()=>choose(i));return b;}));
  editor(true);
}
function stop(text){
  token++;
  if(live){clearTimeout(live.timer);for(const o of live.sources)try{o.stop();}catch{}live=null;}
  for(const b of playerButtons)b.setAttribute('aria-pressed','false');
  by('progress').hidden=true;status.textContent=text;
}
async function play(mode){
  stop('正在准备完整曲段…');const request=token;
  try{
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Audio)throw Error('No AudioContext');
    context??=new Audio();if(context.state!=='running')await context.resume();
    if(request!==token)return;
    const use=mode==='reference'?initials(piece):mode==='clear'||mode==='flow'?example(piece,mode):draft;
    if(!use){stop('本曲没有此示范。');return;}
    const model=plan(piece,use,['line','ensemble'].includes(mode)?mode:'combined'),begin=context.currentTime+.05;
    live={sources:[],timer:null};
    for(const e of model.events){
      for(const [wave,multiple,volume] of sounds[e.part]){
        const osc=context.createOscillator(),gain=context.createGain(),at=begin+e.at,end=at+e.dur;
        osc.type=wave;osc.frequency.value=440*2**((e.midi-69)/12)*multiple;
        gain.gain.setValueAtTime(.0001,at);
        gain.gain.exponentialRampToValueAtTime(Math.max(.0002,e.level*volume),at+Math.min(.04,e.dur*.15));
        gain.gain.exponentialRampToValueAtTime(Math.max(.0002,e.level*volume*.80),end-Math.min(.050,e.dur*.2));
        gain.gain.exponentialRampToValueAtTime(.0001,end);
        osc.connect(gain);gain.connect(context.destination);
        osc.onended=()=>{gain.disconnect();osc.disconnect();};live.sources.push(osc);osc.start(at);osc.stop(end+.01);
      }
    }
    const b=playerButtons.find(b=>b.dataset.play===mode);b.setAttribute('aria-pressed','true');
    status.textContent='正在播放：'+b.textContent+'。原谱合奏一直使用同一时钟。';
    const progress=by('progress');progress.hidden=media.matches;progress.value=0;
    const update=()=>{
      if(request!==token)return;
      const elapsed=context.currentTime-begin;
      if(elapsed>=model.duration){stop('全曲已播放完成。可更换声部或编辑后再比。');return;}
      if(!media.matches)progress.value=Math.max(0,100*elapsed/model.duration);
      live.timer=setTimeout(update,media.matches?120:65);
    };update();
  }catch{if(request===token)stop('试听不可用。仍可用谱面、位置和文字完成排练。');}
}
for(const f of ['entry','release','peak','level'])by(f).addEventListener('change',()=>update(f,Number(by(f).value)));
for(const id of Object.keys(PIECES))by(id).addEventListener('click',()=>{if(id!==key)setPiece(id);});
for(const b of playerButtons)b.addEventListener('click',()=>play(b.dataset.play));
by('stop').addEventListener('click',()=>stop('试听已停止。'));
by('reset').addEventListener('click',()=>setPiece(key));
by('form').addEventListener('submit',e=>{
  e.preventDefault();
  const r=assess(piece,draft),out=by('result'),list=el('ul');
  for(const rule of r.rules){
    const bad=r.rows.flatMap((row,i)=>row[rule.id]?[]:[i+1]);
    const item=el('li',(rule.pass?'通过 · ':'待复核 · ')+rule.title+(bad.length?'（乐句 '+bad.join('、')+'） · '+rule.detail:''));
    item.dataset.rule=rule.id;item.dataset.pass=String(rule.pass);list.append(item);
  }
  out.dataset.pass=String(r.pass);out.replaceChildren(el('h3',r.pass?'通过：安排可进入模拟合奏排练':'请核对这些乐句'),list);out.hidden=false;
});
setPiece('guide');
