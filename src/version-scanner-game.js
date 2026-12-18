import {CASES,SOURCES,WORKS,OBS,classify,sonify} from './version-scanner-model.js';
import {mountScanner} from './version-scanner-scene.js';
const $=id=>document.getElementById('vs-'+id),e=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n;};
const link=(text,url)=>{const a=e('a',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
let index=0,slot=null,checked=null,unlocked=false,ac,serial=0,frame=0,notes=[];
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* settings unavailable */}
const c=()=>CASES[index],scanner=mountScanner($('canvas'),$('fallback'),select);
$('work').replaceChildren(new Option('请选择',''),...Object.entries(WORKS).map(([k,v])=>new Option(v,k)));
$('observation').replaceChildren(new Option('请选择',''),...Object.entries(OBS).map(([k,v])=>new Option(v,k)));
function stop(s){
  serial++;cancelAnimationFrame(frame);for(const o of notes){try{o.stop(ac?.currentTime||0);}catch{/* ended */}}notes=[];$('stop').disabled=true;
  if(s)$('audio').textContent=s;
}
async function listen(j){
  const take=sonify(c(),c().sources[j]);if(!take.length)return;
  stop();if($('mute').checked){$('audio').textContent='已静音，仍可对读文献。';return;}const token=serial;
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    ac??=new Audio();if(ac.state!=='running')await ac.resume();
    if(token!==serial)return;
    const start=ac.currentTime+.074;
    for(const n of take){
      const o=ac.createOscillator(),g=ac.createGain(),at=start+n.at;o.frequency.value=n.hz;o.type='triangle';
      g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(.115,at+.019);g.gain.exponentialRampToValueAtTime(.0001,at+n.dur);
      o.connect(g);g.connect(ac.destination);o.addEventListener('ended',()=>{o.disconnect();g.disconnect();},{once:true});
      notes.push(o);o.start(at);o.stop(at+n.dur+.009);
    }
    $('audio').textContent='听证本 '+(j===0?'A':'B')+' 每小节的首个低音。这是等时、合成的降维示例。';$('stop').disabled=false;
    const end=start+take.at(-1).at+take.at(-1).dur;
    function tick(){if(token!==serial)return;if(ac.currentTime>=end+.035){stop('试听结束。');return;}frame=requestAnimationFrame(tick);}
    frame=requestAnimationFrame(tick);
  }catch{if(token===serial)stop('此浏览器无法播放合成低音；仍可对读图形和文字。');}
}
function equivalent(v){
  return v==null?'对齐留空；原件没有新增小节':('第 '+v.bar+' 小节 · '+(v.name??(v.form==='arp'?'逐音展开':'和弦音组简记')));
}
function fragment(v,x,y,color){
  if(!v)return '<text x="'+x+'" y="'+(y+27)+'" fill="#665d54" text-anchor="middle">—</text>';
  if(v.name){
    const yy=y+[[41,28],[42,28],[43,24],[44,21]].find(q=>q[0]===v.midi)[1];
    return '<ellipse cx="'+x+'" cy="'+yy+'" rx="8" ry="4.7" fill="'+color+'"/><text x="'+x+'" y="'+(y+51)+'" text-anchor="middle" fill="#342927">'+v.name+'</text>';
  }
  return Array.from({length:5},(_,i)=>{
    const xx=v.form==='stack'?x+(i<3?-9:13):x-25+i*12, yy=y+38-i*6;
    return '<ellipse cx="'+xx+'" cy="'+yy+'" rx="4.7" ry="3.1" transform="rotate(-13 '+xx+' '+yy+')" fill="'+(v.form==='stack'?'#f5ead9':color)+'" stroke="'+color+'"/>'+
      '<path d="M'+(xx+4)+' '+yy+'v-10" stroke="'+color+'"/>';
  }).join('');
}
function draw(){
  const t=c(),width=580,total=t.rows[t.sources[0]].length,unit=width/total,overlay=$('overlay').checked;
  for(const b of $('pads').children)b.setAttribute('aria-pressed',String(Number(b.dataset.slot)===slot));
  const rows=t.sources.map((id,j)=>t.rows[id].map((v,i)=>{
    const center=unit*(i+.5)+(overlay?(j===0?-12:12):0),top=overlay?20:11+j*66;
    const lines=j===0||!overlay?Array.from({length:5},(_,k)=>'<path d="M'+(unit*i+7)+' '+(top+9+k*7)+'H'+(unit*(i+1)-7)+'" stroke="#af9d88" stroke-width=".7"/>').join(''):'';
    return lines+fragment(v,center,top,j===0?'#665052':'#21675b')+
      (j===1?'<text x="'+(unit*(i+.5))+'" y="'+(overlay?95:141)+'" text-anchor="middle" fill="#574944" font-size="8">'+String(i+1).padStart(2,'0')+'</text>':'');
  }).join('')).join('');
  const border=slot===null?'':'<rect x="'+(slot*unit+3)+'" y="5" width="'+(unit-6)+'" height="'+(overlay?83:131)+'" rx="5" fill="none" stroke="#956132" stroke-width="1.6"/>';
  $('reduction').innerHTML='<svg aria-hidden="true" viewBox="0 0 '+width+' '+(overlay?103:150)+'">'+rows+border+'</svg>';
  $('submit').disabled=slot==null||!$('work').value||!$('source').value||!$('observation').value;
  $('status').textContent=slot==null?'先对准一格，然后填写其余三项。':'当前对准第 '+(slot+1)+' 格。';
  scanner.paint({c:t,slot,review:checked});
}
function clear(){
  checked=null;$('result').hidden=true;
}
function select(i){
  slot=i;$('slot').value=String(i);clear();draw();
}
function reset(i){
  stop();index=i;slot=null;clear();const t=c();
  $('title').textContent=(i===0?'校对印本':'独立对读')+' · '+t.title;
  $('task').textContent=t.task;$('scope').textContent=t.scope;
  $('audio').textContent=i===0?'可试听两个证本的低音提取。A/B 的乐句长度按各自文献。':'本段不配音频：记谱展开程度不是一段音频就能证明的。';
  $('a').disabled=$('b').disabled=i>0;
  $('coach').setAttribute('aria-pressed',String(i===0));$('transfer').setAttribute('aria-pressed',String(i>0));$('transfer').disabled=!unlocked;
  $('work').value=$('observation').value='';$('overlay').checked=false;
  $('source').replaceChildren(new Option('请选择',''),...['berlin','zurich','yale'].map(id=>new Option(SOURCES[id].name,id)));
  const count=t.rows[t.sources[0]].length;
  $('slot').replaceChildren(new Option('请选择',''),...Array.from({length:count},(_,n)=>new Option('第 '+(n+1)+' 格',String(n))));
  $('pads').replaceChildren(...Array.from({length:count},(_,n)=>{
    const b=e('button','扫描 '+String(n+1).padStart(2,'0'));b.dataset.slot=String(n);b.addEventListener('click',()=>select(n));return b;
  }));
  $('equivalent').replaceChildren(...Array.from({length:count},(_,i)=>e('li','第 '+(i+1)+' 格：A '+equivalent(t.rows[t.sources[0]][i])+'；B '+equivalent(t.rows[t.sources[1]][i])+'。')));
  $('sources').replaceChildren(...t.sources.map((id,j)=>{
    const s=SOURCES[id],d=e('article'),p=s.pages[t.id];
    d.append(e('h3',(j===0?'A · ':'B · ')+s.name),e('p',s.holder+'；'+s.date+'。'),e('p',p.label),
      link('查阅原件定位',p.url),e('span',' / '),link('馆藏记录',s.site),e('p',s.rights+'。'),link('馆方权利政策',s.policy));
    return d;
  }));
  draw();
}
$('slot').addEventListener('change',()=>{slot=$('slot').value===''?null:Number($('slot').value);clear();draw();});
for(const id of ['work','source','observation'])$(id).addEventListener('change',()=>{clear();draw();});
$('overlay').addEventListener('change',draw);
$('a').addEventListener('click',()=>listen(0));$('b').addEventListener('click',()=>listen(1));$('stop').addEventListener('click',()=>stop('已停止。'));$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消静音。'));
$('coach').addEventListener('click',()=>{if(index)reset(0);});
$('transfer').addEventListener('click',()=>{if(!index&&unlocked)reset(1);});
$('submit').addEventListener('click',()=>{
  if($('submit').disabled)return;
  checked=classify(c(),{work:$('work').value,source:$('source').value,slot,observation:$('observation').value});
  if(checked.passed&&!index){unlocked=true;$('transfer').disabled=false;}
  const missing=[['work','作品'],['source','证本'],['slot','位置'],['observation','观察']].filter(([id])=>!checked[id]).map(([,t])=>t);
  $('result-title').textContent=checked.passed?'证据链完整':'需更正：'+missing.join('、');
  $('proof').textContent=c().proof;$('result').hidden=false;draw();$('result-title').focus({preventScroll:true});
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',()=>stop());
reset(0);
