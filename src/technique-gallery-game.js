import {MOVES,FEATURES,LESSONS,beatName,pitchName,assess,events} from './technique-gallery-model.js';
import {mountTechnique} from './technique-gallery-scene.js';
const $=id=>document.getElementById('tg-'+id);
const e=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n;};
const link=(t,url)=>{const a=e('a',t);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
let index=0,answers={},forms={},unlocked=false,ac,frame=0,token=0,oscillators=[];
const l=()=>LESSONS[index];
const room=mountTechnique($('canvas'),$('fallback'),(id,beat)=>{answers[id].beat=beat;forms[id].beat.value=String(beat);clear();draw();forms[id].feature.focus({preventScroll:true});});
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* settings unavailable */}
function stop(s){
  token++;cancelAnimationFrame(frame);for(const o of oscillators)try{o.stop(ac?.currentTime||0);}catch{/* finished */}
  oscillators=[];$('stop').disabled=true;if(s)$('audio').textContent=s;
}
async function play(j){
  stop();if($('mute').checked){$('audio').textContent='本厅已静音，图形和核对仍可用。';return;}
  const version=token,id=l().moves[j],v=$('voice').value;
  try{
    const A=window.AudioContext||window.webkitAudioContext;ac??=new A();if(ac.state!=='running')await ac.resume();
    if(version!==token)return;
    const t0=ac.currentTime+.077,take=events(id,v);
    for(const n of take){
      const at=t0+n.when,o=ac.createOscillator(),g=ac.createGain(),peak=n.voice==='high' ? .115 : .083;
      o.type='triangle';o.frequency.value=n.hz;
      g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(peak,at+.011);g.gain.exponentialRampToValueAtTime(.0001,at+n.length);
      o.connect(g);g.connect(ac.destination);o.addEventListener('ended',()=>{o.disconnect();g.disconnect();},{once:true});
      oscillators.push(o);o.start(at);o.stop(at+n.length+.004);
    }
    $('stop').disabled=false;$('audio').textContent='正在试听 '+(j===0?'A':'B')+' · '+(v==='both'?'两条线':v==='high'?'上声部':'下声部')+'。拍格不跟着播放。';
    const end=t0+Math.max(...take.map(n=>n.when+n.length),.5);
    function tick(){if(version!==token)return;if(ac.currentTime>=end+.024){stop('试听结束。');return;}frame=requestAnimationFrame(tick);}
    frame=requestAnimationFrame(tick);
  }catch{if(version===token)stop('无法启动合成音频；仍可看谱并标记。');}
}
function figure(m,picked){
  const total=m.beats??8,span=495/total,x=n=>91+n*span;
  const ink={high:'#6a4879',low:'#1b605c'};
  const track=(v,b)=>{
    const all=m[v],mid=(Math.max(...all.map(n=>n.midi))+Math.min(...all.map(n=>n.midi)))/2;
    return '<text x="14" y="'+(b-11)+'" fill="#563e54" font-size="11">'+(v==='high'?'上声部':'下声部')+'</text>'+
      Array.from({length:5},(_,i)=>'<path d="M88 '+(b-27+i*6)+'H590" stroke="#ad9ca9" stroke-width=".65"/>').join('')+
      all.map(n=>{
        const y=b-14-(n.midi-mid)*2.12;
        return '<g><title>'+pitchName(n.midi)+'，'+n.at+' 拍起，'+n.dur+' 拍</title><path d="M'+x(n.at)+' '+y+'H'+(x(n.at+n.dur)-2)+'" stroke="'+ink[v]+'" stroke-width="2.4"/><ellipse cx="'+x(n.at)+'" cy="'+y+'" rx="3.5" ry="2.4" fill="'+ink[v]+'"/></g>';
      }).join('');
  };
  const div=Array.from({length:total},(_,i)=>'<path d="M'+x(i)+' 10V118" stroke="'+(i%4===0?'#75616b':'#b8a6a6')+'" stroke-width=".75"/><text fill="#524350" x="'+(x(i)+3)+'" y="130" font-size="9">'+(i%4+1)+'</text>').join('');
  return '<svg aria-hidden="true" viewBox="0 0 600 138">'+div+(picked==null?'':'<rect x="'+x(picked)+'" y="7" width="'+span+'" height="115" fill="#c58e6f25" stroke="#99644e"/>')+track('high',45)+track('low',102)+'</svg>';
}
function draw(){
  for(const id of l().moves)forms[id].figure.innerHTML=figure(MOVES[id],answers[id].beat);
  room.paint({ids:l().moves,selection:answers});
  const count=l().moves.reduce((n,id)=>n+Number(answers[id].beat!=null&&!!answers[id].feature),0);
  $('progress').textContent='已记录 '+count+'/2 条（每条均须填技法与位置）。';
  $('submit').disabled=count!==2;
}
function clear(){$('feedback').hidden=true;}
function reset(i){
  stop('选择 A 或 B，可将上下声部分开试听。');index=i;answers={};forms={};clear();const lesson=l();
  $('case').textContent=lesson.title;
  $('task').textContent=i===0?'A：听较高线条何时第一次应答。B：找下方分解型首次出现的一拍。每段绑定具体技法和它开始所在拍。':
    'A：找下方第一次停住而上方仍运动的一拍。B：找低声部首次复述开头的一拍；不要照搬上一组结论。';
  $('coach').setAttribute('aria-pressed',String(i===0));$('transfer').setAttribute('aria-pressed',String(i>0));$('transfer').disabled=!unlocked;
  $('plates').replaceChildren(...lesson.moves.map((id,j)=>{
    const m=MOVES[id],article=e('article'),f=e('div'),details=e('details'),list=e('ul'),sym=j===0?'A':'B';
    article.className='tg-plate';
    article.append(e('h3',sym+' · '+m.title),e('p',m.date),f,e('p',m.scope),e('p',m.source),link('原件／出版社页',m.url),e('span',' · '),link('馆藏或出版目录',m.record));
    details.append(e('summary','音高＋起音＋时值文字'),list);
    list.replaceChildren(...['high','low'].map(v=>e('li',(v==='high'?'上：':'下：')+m[v].map(n=>pitchName(n.midi)+'（'+n.at+' / '+n.dur+' 拍）').join('；'))));
    article.append(details);forms[id]={figure:f};return article;
  }));
  $('answers').replaceChildren(...lesson.moves.map((id,j)=>{
    const m=MOVES[id],fieldset=e('fieldset'),legend=e('legend',(j===0?'A':'B')+' · 可核对的证据'),feature=e('select'),beat=e('select');
    answers[id]={feature:'',beat:null};Object.assign(forms[id],{feature,beat});
    feature.replaceChildren(new Option('选择技法',''),...Object.entries(FEATURES).map(([k,v])=>new Option(v,k)));
    beat.replaceChildren(new Option('选择位置',''),...Array.from({length:m.beats??8},(_,n)=>new Option(beatName(n),String(n))));
    feature.id='tg-feature-'+j;beat.id='tg-beat-'+j;
    const a=e('label','具体技法'),b=e('label','首次证据所在拍');a.htmlFor=feature.id;b.htmlFor=beat.id;a.append(feature);b.append(beat);fieldset.append(legend,a,b);
    feature.addEventListener('change',()=>{answers[id].feature=feature.value;clear();draw();});
    beat.addEventListener('change',()=>{answers[id].beat=beat.value===''?null:Number(beat.value);clear();draw();});
    return fieldset;
  }));
  draw();
}
$('play-a').addEventListener('click',()=>play(0));$('play-b').addEventListener('click',()=>play(1));
$('stop').addEventListener('click',()=>stop('已停止。'));$('voice').addEventListener('change',()=>stop('已切换试听声部。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消静音。'));
$('coach').addEventListener('click',()=>{if(index)reset(0);});$('transfer').addEventListener('click',()=>{if(!index&&unlocked)reset(1);});
$('submit').addEventListener('click',()=>{
  if($('submit').disabled)return;
  const score=assess(l(),answers);
  $('result').textContent=score.passed?'两条证据都成立':'核对具体技法和所在拍';
  $('proof').replaceChildren(...score.results.map((q,j)=>e('li',(j===0?'A':'B')+'：技法'+(q.feature?'正确':'不正确')+'；位置'+(q.beat?'正确':'不正确')+'。'+MOVES[q.id].proof)));
  if(!index&&score.passed){unlocked=true;$('transfer').disabled=false;}
  $('feedback').hidden=false;$('result').focus({preventScroll:true});
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',()=>stop());
reset(0);
