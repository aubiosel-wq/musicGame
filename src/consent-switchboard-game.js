import{CASES,ROUTES,FINDINGS,clipTime,inDossier,freshDesk,evaluateDesk}from'./consent-switchboard-model.js';
import{mountConsentSwitchboard}from'./consent-switchboard-scene.js';
const get=k=>document.getElementById('cs-'+k),keys=Object.keys(ROUTES),names=keys.map(k=>ROUTES[k].en);
let mode='guide',unlocked=false,review=null;
const state={guide:{i:0,decisions:freshDesk(CASES.guide)},transfer:{i:0,decisions:freshDesk(CASES.transfer)}};
const file=()=>CASES[mode],stage=()=>state[mode],part=()=>file().parts[stage().i],decision=()=>stage().decisions[part().id];
const create=(tag,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e;};
const opt=(v,txt)=>{const e=create('option',txt);e.value=v;return e;};
get('route').append(opt('','未选择出口'));
keys.forEach((k,i)=>{get('route').append(opt(k,String(i+1)+' · '+ROUTES[k].short));get('port-key').append(create('li',String(i+1)+' '+ROUTES[k].short));});
get('finding').append(opt('','未填写依据'));
Object.entries(FINDINGS).forEach(([k,v])=>get('finding').append(opt(k,v)));
const scene=mountConsentSwitchboard(get('canvas'),o=>{if(o.kind==='reel')pick(o.i);else setRoute(keys[o.i]);});
if(!scene.available){get('canvas').hidden=true;get('fallback').hidden=false;}
function paint(){scene.render({selected:stage().i,picks:file().parts.map(p=>stage().decisions[p.id].route),routes:keys,names});}
function describe(){
 const p=part(),d=decision(),who=p.people.map(k=>file().people[k]);
 get('part').value=p.id;get('time').textContent=clipTime(p)+' · 已确认：'+who.join('、');get('log').textContent='模拟日志：'+p.log;
 get('route').value=d.route;get('finding').value=d.finding;get('route-note').textContent=ROUTES[d.route]?.text||'请核对该片段的本人记录和发声范围。';
 const stack=get('proof');stack.replaceChildren();
 for(const doc of inDossier(file(),p.id)){
  const label=create('label');label.className='cs-doc';
  const check=create('input');check.type='checkbox';check.value=doc.id;check.checked=d.proof.includes(doc.id);
  const wrapper=create('span'),who=doc.person?file().people[doc.person]+'（本人）':file().desk+'（协调角色）';
  const title=create('b',doc.id+' / V'+doc.version+' · '+who),desc=create('small',doc.date+' · '+ROUTES[doc.scope].short+
   (doc.until?'；复核日期 '+doc.until:'')+' · 覆盖 '+doc.parts.join('、'));
  check.addEventListener('change',()=>{const s=new Set(decision().proof);if(check.checked)s.add(doc.id);else s.delete(doc.id);decision().proof=[...s];edit();});
  wrapper.append(title,desc);label.append(check,wrapper);stack.append(label);
 }
 paint();
}
function ledger(){
 const e=get('receipts');e.replaceChildren();
 file().parts.forEach((p,i)=>{
  const x=stage().decisions[p.id],li=create('li'),state=review?.rows[i];
  const head=create('strong',p.id+' '+p.label),first=x.route?ROUTES[x.route].short:'未选出口';
  head.id='cs-ledger-'+p.id;li.append(head,first+' · '+x.proof.length+' 份签署件 · '+(x.finding?'已填依据':'未填依据'));
  if(state){
   li.dataset.state=state.pass?'pass':'retry';
   const desc=create('span','审核：'+(state.route?'出口一致':'复核出口')+' / '+(state.finding?'依据一致':'复核依据')+' / '+(state.proof?'版本一致':'复核版本'));
   desc.style.display='block';desc.style.marginTop='4px';li.append(desc);
  }
  e.append(li);
 });
}
const msg=(txt,k='')=>{get('result').textContent=txt;get('result').dataset.state=k;};
function edit(){review=null;msg('记录已修改，将按当前记录审核。');ledger();}
function pick(i){if(!Number.isInteger(i)||!file().parts[i])return;stage().i=i;describe();}
function setRoute(r){if(r&&!ROUTES[r])return;decision().route=r;get('route').value=r;get('route-note').textContent=ROUTES[r]?.text||'请核对该片段的本人记录和发声范围。';edit();paint();}
function setup(){
 review=null;const c=file();get('code').textContent=c.code;get('case-title').textContent=c.title;get('asof').textContent='模拟审核日期 '+c.asOf+' · 六段材料；以证据支持范围为准。';
 get('part').replaceChildren(...c.parts.map(p=>opt(p.id,p.id+' · '+p.label)));
 for(const k of Object.keys(CASES))get(k).setAttribute('aria-pressed',String(k===mode));get('transfer').disabled=!unlocked;
 msg(mode==='guide'?'检查过所有六段，才开放独立卷宗。':'这是另一份未填写的材料。先看审核日期、适用片段与发声重叠日志。');describe();ledger();
}
get('part').addEventListener('change',e=>pick(file().parts.findIndex(p=>p.id===e.target.value)));
get('route').addEventListener('change',e=>setRoute(e.target.value));
get('finding').addEventListener('change',e=>{decision().finding=e.target.value;edit();});
for(const k of Object.keys(CASES))get(k).addEventListener('click',()=>{if(k!==mode&&(k!=='transfer'||unlocked)){mode=k;setup();}});
get('reset').addEventListener('click',()=>{state[mode]={i:0,decisions:freshDesk(file())};setup();});
get('check').addEventListener('click',()=>{
 review=evaluateDesk(file(),stage().decisions);
 const prefix=review.correct+'/'+file().parts.length+' 段：出口、适用签署版本和选择依据三项均一致。';
 if(review.pass&&mode==='guide'){unlocked=true;get('transfer').disabled=false;}
 msg(prefix+(review.pass?(mode==='guide'?'已开放独立卷宗。':'独立卷宗已完成；没有真实音频或授权被改变。'):'请根据下方逐段回执核查，不自动改动所选出口。'),review.pass?'pass':'retry');ledger();
});
setup();
