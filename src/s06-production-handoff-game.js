import {FPS,FRAME_LIMIT,REELS,DESKS,REASONS,fresh,shots,targets,sec,check,makePacket} from './s06-production-handoff-model.js';
import {mountHandoff} from './s06-production-handoff-scene.js';
const $=id=>document.getElementById('hf-'+id);
const deskText={
 sync:'先看两个独立留验与当前版是否一致；漂亮的首尾或 0 帧残差不能替代来源。',
 spot:'对照同一锁画，写下三个动作的起点，以及必须完整留白的区间。',
 delivery:'只交接元数据。核查正确的暂停不会开放发片，也不会替另一间课室拿分。',
};
let reel=REELS.r07,draft=fresh(),desk='sync',frame=0,audited=false;
const mesh=mountHandoff($('canvas'),showDesk);
$('canvas').hidden=!mesh.available;$('fallback').hidden=mesh.available;
const opt=(value,label)=>new Option(label,String(value));
const showPress=(e,on)=>e.setAttribute('aria-pressed',String(on));
const item=(i,t)=>{const n=document.createElement(i);n.textContent=t;return n;};
const asNum=n=>n===''?null:Number(n);
function resetReview(message='工单已变更，重新核对后才知道能否交接。'){
 audited=false;$('issue').disabled=true;$('packet-box').hidden=true;$('packet').value='';
 $('result').textContent=message;delete $('result').dataset.passed;delete $('result').dataset.disposition;
 $('proof').hidden=true;$('proof').replaceChildren();
}
function updateFrame(){
 const active=shots(reel).find(x=>frame>=x.start&&frame<x.end);
 $('now').value='f'+frame+' · '+sec(frame);
 $('shot').textContent=active?'镜头「'+active.name+'」 · f'+active.start+' 至 f'+active.end+'（出帧不含）':
   frame<reel.frames[0]?'片头预备，尚未进入锁画段。':'已到锁画出帧。';
 mesh.draw(reel,desk,frame);
}
function showDesk(id){
 if(!DESKS.includes(id))return;
 desk=id;
 for(const b of $('desks').querySelectorAll('button'))showPress(b,b.dataset.desk===id);
 for(const d of DESKS)$(d).hidden=d!==id;
 $('desk-note').textContent=deskText[id];
 updateFrame();
}
function populate(){
 $('reel').textContent=reel.title;$('revision').textContent=reel.version+' · '+FPS+' fps · 帧源 f0';
 for(const id of Object.keys(REELS))showPress($(id),id===reel.id);
 $('frame').max=String(reel.frames.at(-1));$('frame').value='0';
 $('anchors').replaceChildren(...shots(reel).map(s=>item('li',s.name+'：f'+s.start+' → f'+s.end+'（出帧不含）')));
 for(const marker of ['B','C']){
  $(marker).replaceChildren(opt('','选择一项证据'),...reel.witnesses.filter(x=>x.marker===marker)
   .map(x=>opt(x.id,x.version+' · f'+x.frame+' · '+(x.delta>0?'+':'')+x.delta+' 帧 · '+x.role)));
 }
 $('witnesses').replaceChildren(...reel.witnesses.map(x=>item('li',x.marker+' · '+x.version+' · f'+x.frame+' · 残差 '+x.delta+' 帧 · '+x.role)));
 $('events').replaceChildren(...reel.events.map(x=>item('li','f'+x.frame+' · '+sec(x.frame)+' · '+x.label)));
 const quiet=item('li','交给配乐的约束：'+reel.quietLabel+'；留白 f'+reel.quiet[0]+' → f'+reel.quiet[1]+'（出帧不含）。');
 $('events').append(quiet);
 const options=[...new Set([...reel.frames,...reel.events.map(e=>e.frame)])].sort((a,b)=>a-b);
 const fillSelect=(s,hint)=>s.replaceChildren(opt('',hint),...options.map(k=>opt(k,'f'+k+' · '+sec(k))));
 const labels=targets(reel).map(x=>{
  const label=item('label',x.label),s=document.createElement('select');s.dataset.cue=x.id;fillSelect(s,'选择动作命中帧');
  s.addEventListener('change',()=>{draft.cues[x.id]=asNum(s.value);resetReview();summary();});label.append(s);return label;
 });
 $('cues').replaceChildren(...labels);
 fillSelect($('quiet-in'),'留白开始帧');fillSelect($('quiet-out'),'留白结束帧');
 $('verdict').value='';$('reason').value='';summary();
 showDesk('sync');
}
function summary(){
 const count=Object.values(draft.cues).filter(Number.isInteger).length;
 const witness=Object.values(draft.review).filter(Boolean).length;
 const silence=draft.silence.every(Number.isInteger);
 $('summary').textContent='本单已填：'+witness+'/2 项留验，'+count+'/3 项命中，'+(silence?'1/1':'0/1')+' 个留白窗。';
}
for(const id of Object.keys(REELS))$(id).addEventListener('click',()=>{
 if(reel.id===id)return;
 reel=REELS[id];draft=fresh();frame=0;resetReview('已换卷。前案与示例单都没有带入。');populate();
});
for(const b of $('desks').querySelectorAll('button'))b.addEventListener('click',()=>showDesk(b.dataset.desk));
$('frame').addEventListener('input',()=>{frame=Number($('frame').value);updateFrame();});
for(const marker of ['B','C'])$(marker).addEventListener('change',()=>{draft.review[marker]=$(marker).value;resetReview();summary();});
for(const [i,field] of ['quiet-in','quiet-out'].entries())$(field).addEventListener('change',()=>{draft.silence[i]=asNum($(field).value);resetReview();summary();});
for(const field of ['verdict','reason'])$(field).addEventListener('change',()=>{draft[field]=$(field).value;resetReview();summary();});
$('check').addEventListener('click',()=>{
 resetReview();
 const g=check(reel,draft);audited=true;
 $('result').dataset.passed=String(g.pass);
 $('result').dataset.disposition=g.disposition??'unverified';
 $('result').textContent=g.pass?(g.disposition==='ready'
  ?'核查通过：READY。只可生成此版的试点元数据，不发送音轨。'
  :'核查通过：HOLD。当前版证据不足，不产生下游工单。')
  :'暂未通过核查：帧号、证据或交班决定仍需修正。';
 const rows=[
  ['witnesses',g.reviewB&&g.reviewC,g.reviewB&&g.reviewC?'留验选择与本卷可取得的来源一致。':'检查 B/C 的角色、版本和锁画帧；不把旧版或拟合点当独立留验。'],
  ['cues',g.pairMatches,g.pairMatches?'三个命中都对应实际画面，且不触碰留白窗。':'至少一个命中没有对到相应动作，或侵入留白。'],
  ['silence',g.silent,g.silent?'留白完整：入帧含，出帧不含。':'对白窗的两个边界需与锁画记录完全一致。'],
  ['disposition',g.resolution,g.resolution?'决定与独立证据一致。':'交班选择与依据必须同时成立。'],
 ];
 $('proof').hidden=false;
 $('proof').replaceChildren(...rows.map(([tag,valid,text])=>{const li=item('li',(valid?'通过 · ':'待复核 · ')+text);li.dataset.rule=tag;li.dataset.pass=String(valid);return li;}));
 $('issue').disabled=!g.mayIssue;
});
$('issue').addEventListener('click',()=>{
 const packet=audited?makePacket(reel,draft):null;
 if(!packet)return;
 $('packet').value=JSON.stringify(packet,null,2);$('packet-box').hidden=false;
 $('result').textContent='READY · 已生成试点元数据，未发送，也没有写入其他课室。';
 $('packet').focus();
 $('packet').setSelectionRange(0,0);$('packet').scrollTop=0;
});
populate();
