import {CASES,GENRES,TAGS,VOICES,STEMS,initial,moveBand,toggle,read,audioPlan} from './japanese-genre-cue-archive-model.js';
import {player} from './japanese-genre-cue-archive-audio.js';
import {mount} from './japanese-genre-cue-archive-scene.js';
const $=key=>document.getElementById('jg-'+key),states=Object.fromEntries(Object.entries(CASES).map(([id,c])=>[id,{draft:initial(c),genre:'g',proof:c.exhibits[0].id,
 scopes:{g:'all',j:'all'}}]));
let current='guide',active=false,version=0,timer=0,before=null;
const c=()=>CASES[current],s=()=>states[current],audio=player(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const stage=mount($('canvas'),(action,value)=>{
 if(action==='proof'){chooseProof(value);return;}
 if(action==='pulse')changeMark(value);else edge(action,value);
});
if($('canvas').dataset.renderer==='unavailable'){$('canvas').hidden=true;$('fallback').hidden=false;}
const el=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};
const range=(a,b)=>'格 '+a+'–'+b;
const fmt=v=>String(Number(v.toFixed(2)));
const press=(node,on)=>node.setAttribute('aria-pressed',String(on));
const last=()=>c()[s().genre];
function draw(){
 const st=s();
 stage.render({genre:st.genre,section:last(),draft:st.draft[st.genre],selected:st.proof,
  tags:st.draft.tags,exhibits:c().exhibits.filter(x=>x.genre===st.genre),active:active&&!reduced.matches});
}
function result(text=''){
 const r=$('result');delete r.dataset.pass;r.textContent=text;$('errors').replaceChildren();
}
function proof(){
 const st=s(),item=c().exhibits.find(x=>x.id===st.proof);
 for(const node of $('cards').children)press(node,node.dataset.id===item.id);
 $('card').textContent=GENRES[item.genre]+' · '+item.lane+' · 格 '+item.at+'。'+item.text;
 $('tag').value=st.draft.tags[item.id]??'';
 const nodes=c().exhibits.map(x=>{
  const tag=st.draft.tags[x.id];
  return el('li',x.id.toUpperCase()+' · '+GENRES[x.genre]+' · 格 '+x.at+' · '+(tag?TAGS[tag]:'未归类')+'。');
 });
 $('ledger').replaceChildren(...nodes);
 draw();
}
function chooseProof(id){
 if(!c().exhibits.some(x=>x.id===id))return;
 s().proof=id;proof();
}
function written(){
 const st=s(),g=st.genre,M=last(),plan=audioPlan(c(),g,st.draft);
 const items=Object.keys(VOICES).filter(k=>STEMS[g].includes(k)&&k!=='inference').map(id=>{
  const rows=plan.events.filter(r=>r.voice===id);
  return el('li',VOICES[id]+'：'+(rows.length?rows.map(r=>fmt(r.on/M.unit)+'–'+fmt(r.off/M.unit)).join('，'):'草稿此层没有事件')+'。');
 });
 for(const a of c().exhibits.filter(x=>x.genre===g)){
  const t=st.draft.tags[a.id];
  items.push(el('li','证物 '+a.id.toUpperCase()+' · 当前归类 '+(t?TAGS[t]:'待归类')+'。'));
 }
 $('readout').replaceChildren(...items);
}
function draftUI(){
 const st=s(),v=st.draft[st.genre],[a,b]=v.band;
 $('begin').value=String(a);$('end').value=String(b);
 if(st.genre==='g')for(const btn of $('pulses').children)press(btn,v.marks.includes(Number(btn.dataset.tick)));
 $('draft-summary').textContent=st.genre==='g'?'目前笙模拟层 '+range(a,b)+'；短拨起点 '+(v.marks.join('、')||'尚未放置')+'。':
 '目前 '+range(a,b)+' 把歌声示意关闭；拨弦不受歌幕控制。';
 written();draw();
}
function renderGenre(){
 const st=s(),b=c(),v=last(),g=st.genre==='g';
 $('title').textContent=v.title;
 for(const key of Object.keys(CASES))press($(key),key===current);
 for(const key of Object.keys(GENRES))press($(key),key===st.genre);
 $('action-title').textContent=g?'笙声并响，短拨另记':'只关歌幕，弦声继续';
 $('prompt').textContent=g?'把持续层铺到应当包围原旋律的地方。短拨拍点是另一条声音，不能拿来代替笙层。':
  '关掉有明确器乐时段内的歌声示意，再在后歌开端开启。不要把三絃和箏一起剪静音。';
 $('local-score').replaceChildren(...(g?[
  '本地连续并响目标：'+range(...v.need)+'。',
  '输入起点 '+range(...v.start)+'、止点 '+range(...v.end)+'；边界恰好可以拼接。',
  '本地短拨标记已印在谱上：'+v.pulses.join('、')+'。',
 ]:[
  '原创提示：前歌格 0–'+v.span[0]+'，只有器乐的手事切片 '+range(...v.span)+'，后歌从格 '+v.span[1]+' 开始。',
  '开／关都按边界判；格号不是历史节拍，也不是对真实手事长短的判断。',
 ]).map(t=>el('li',t)));
 $('scene-caption').textContent=g?'拖青、金两个端点铺持续层；在下层点短拨。最前排小圆是本卷的出处证物。':
  '拖歌幕始、止端；幕落时只撤下歌词位置的合成音，上方固定两条拨弦仍演奏。';
 $('coach').hidden=current!=='guide';
 $('coach').textContent=g?'导练：让笙模拟层包住旋律中段，不等于它必须每个拍点重新起音。':
 '导练：先独听歌，再只听三絃。把两个声层分开，才不会把“手事”误听成整组休止。';
 $('begin-label').textContent=g?'笙持续层起点':'关歌幕 · 起点';
 $('end-label').textContent=g?'笙持续层止点':'开歌幕 · 止点';
 for(const k of ['begin','end'])$(k).replaceChildren(...Array.from({length:v.size+1},(_,t)=>new Option('格 '+t,String(t))));
 $('pulse-wrap').hidden=!g;$('pulses').replaceChildren();
 if(g)for(let t=0;t<v.size;t++){
  const k=el('button',String(t));k.type='button';k.dataset.tick=String(t);k.setAttribute('aria-label','格 '+t+' 的短拨拍点');
  k.addEventListener('click',()=>changeMark(t));$('pulses').append(k);
 }
 $('stem').replaceChildren(new Option('合听','all'),...STEMS[st.genre].map(x=>new Option(VOICES[x],x)));
 $('stem').value=st.scopes[st.genre];
 draftUI();proof();
}
function cards(){
 $('cards').replaceChildren(...c().exhibits.map(x=>{
  const btn=el('button','证物 '+x.id.toUpperCase());btn.dataset.id=x.id;btn.type='button';btn.addEventListener('click',()=>chooseProof(x.id));return btn;
 }));
 proof();
}
function stop(text='',back=false){
 const restore=back&&document.activeElement===$('stop'),returnTo=before;before=null;
 ++version;audio.stop();clearTimeout(timer);timer=0;active=false;$('transport').hidden=true;
 if(restore&&returnTo?.isConnected)returnTo.focus({preventScroll:true});
 if(text)$('audio').textContent=text;
 draw();
}
function edge(which,value){
 const st=s();
 if(active)stop('先停止旧稿。再次播放会使用新端点。');
 st.draft[st.genre].band=moveBand(st.draft[st.genre].band,which,value,last().size);
 result();draftUI();
}
function changeMark(t){
 if(s().genre!=='g')return;
 const old=s().draft.g.marks,next=toggle(old,t,last().size);
 if(next.length===old.length)return;
 if(active)stop('旧稿已停止。');
 s().draft.g.marks=next;result();draftUI();
}
function check(){
 const r=read(c(),s().draft);result();
 $('result').dataset.pass=String(r.pass);
 $('result').textContent=r.pass?'两种手法和三份证物已对齐。连续伴随旋律，并不等于让歌停下而器乐继续；史料留白也不等于休止。':
  '还有未对齐的声层、时间点或出处。请具体复查。';
 const errs=[];
 if(!r.overlap)errs.push('管絃 · 笙模拟层尚未完整包住要求的中段，或边界越过这个练习允许的位置。');
 if(!r.pulse)errs.push('管絃 · 短拨的起音不是这份原创谱所写的拍点。');
 if(!r.curtain)errs.push('地歌 · 歌幕还没有与器乐专用切片的边界一致。过早撤声或过晚恢复也不通过。');
 for(const x of r.proof)if(!x.pass)errs.push('证物 '+x.id.toUpperCase()+' · 请区分写明的休止、缺页和本地推定。');
 $('errors').replaceChildren(...errs.map(x=>el('li',x)));
}
const titles={ref:'原创参照',draft:'当前已知版',hyp:'本地推定版'};
async function listen(kind){
 const st=s(),b=c(),genre=st.genre,scope=st.scopes[genre],origin=document.activeElement;
 if(kind==='hyp'&&!b.exhibits.some(a=>a.genre===genre&&a.tag==='infer'&&st.draft.tags[a.id]==='infer')){
  stop('当前台没有已归类的本地推定。缺损与明确休止不会作为推定来播放。');return;
 }
 const p=audioPlan(b,genre,st.draft,{mode:kind==='ref'?'reference':'draft',scope,hypothesis:kind==='hyp'});
 if(!p.events.length){
  stop('当前监听层没有排入可听事件；未启动音频。这不是缺页内容的证明。');return;
 }
 stop();const epoch=version;before=origin;active=true;$('transport').hidden=false;
 $('audio').textContent='正在启用本地合成声…';draw();
 try{
  const start=await audio.play(p);if(start===null||epoch!==version)return;
  $('audio').textContent='正在播放：'+titles[kind]+'。缺损处不填音。';
  const watch=()=>{
   if(epoch!==version)return;
   const left=p.duration-(audio.now()-start);
   if(left<=0){stop('已播完 '+titles[kind]+'。',true);return;}
   timer=setTimeout(watch,Math.min(180,Math.max(38,left*1000)));
  };
  watch();
 }catch{if(epoch===version)stop('声音无法启用。可以使用等价书面记录，但不把它称为试听。',true);}
}
$('tag').replaceChildren(new Option('尚未归类',''),...Object.entries(TAGS).map(([k,t])=>new Option(t,k)));
$('pin').addEventListener('click',()=>{
 const st=s(),v=$('tag').value;
 if(active)stop('重新归档了来源；已停止试听。');
 if(v)st.draft.tags[st.proof]=v;else delete st.draft.tags[st.proof];
 result('已更新证物 '+st.proof.toUpperCase()+'。');proof();written();
});
for(const k of Object.keys(CASES))$(k).addEventListener('click',()=>{
 if(current===k)return;
 stop('打开新卷；未播放。');current=k;$('written').open=false;result();renderGenre();cards();
});
for(const k of Object.keys(GENRES))$(k).addEventListener('click',()=>{
 if(s().genre===k)return;
 stop('已换台架；未播放。');s().genre=k;renderGenre();
});
$('begin').addEventListener('change',e=>edge('a',+e.target.value));$('end').addEventListener('change',e=>edge('b',+e.target.value));
$('stem').addEventListener('change',e=>{if(active)stop('已换监听层；未播放。');s().scopes[s().genre]=e.target.value;});
$('reset').addEventListener('click',()=>{stop('未播放。');s().draft=initial(c());result('已还原本卷未完成的工单。');renderGenre();});
$('check').addEventListener('click',check);
$('reference').addEventListener('click',()=>listen('ref'));$('play').addEventListener('click',()=>listen('draft'));$('hyp').addEventListener('click',()=>listen('hyp'));
$('stop').addEventListener('click',()=>stop('已停止；谱、端点与证物不变。',true));
document.addEventListener('keydown',e=>{
 if(active&&e.key==='Escape'&&!e.defaultPrevented&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing&&!e.target.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"]),dialog[open]')){
  e.preventDefault();stop('已停止；谱、端点与证物不变。',true);
 }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)stop('已切离页面，试听停止。');});
window.addEventListener('pagehide',()=>stop());
reduced.addEventListener?.('change',draw);
renderGenre();cards();
