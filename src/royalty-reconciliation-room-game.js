import {STUDIES,PERIODS,POOLS,VAULTS,REQUESTS,blank,place,editShare,witness,summarize,check,receipt} from './royalty-reconciliation-room-model.js';
import {mountLedger} from './royalty-reconciliation-room-scene.js';
const $=id=>document.getElementById('rr-'+id);
const period={p1:'第一期',p2:'第二期'},pool={work:'作品',master:'母带'};
const cases=Object.fromEntries(Object.entries(STUDIES).map(([id,data])=>[id,{selected:0,draft:blank(data),passed:false}]));
let current='guide';
const brief=()=>STUDIES[current],state=()=>cases[current],active=()=>brief().lines[state().selected];
const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
const stage=mountLedger($('canvas'),select,(i,where)=>{select(i);drop(where);});
if($('canvas').dataset.renderer==='unavailable'){$('canvas').hidden=true;$('fallback').hidden=false;}
const navs=['source-buttons','editor-buttons'].map(id=>brief().lines.map((_,i)=>{
 const el=document.createElement('button');el.type='button';el.dataset.rowIndex=String(i);el.addEventListener('click',()=>select(i));
 $(id).append(el);return el;
}));
const option=(key,label)=>new Option(label,key);
$('vault').append(option('','未选择柜格'),...VAULTS.map(v=>option(v.id,v.label)));
$('request').append(option('','未选择核验请求'),...Object.entries(REQUESTS).map(([k,q])=>option(k,q)));
function p(text){const el=document.createElement('p');el.textContent=text;return el;}
function card(title,lines){
 const box=document.createElement('article'),head=document.createElement('strong');head.textContent=title;box.append(head,...lines.map(p));return box;
}
function grid(cards){
 const wrap=document.createElement('div');wrap.className='rr-grid';wrap.append(...cards);return wrap;
}
function updateSources(){
 const b=brief();
 $('case').textContent=b.title;$('note').textContent=b.note;
 for(const id of Object.keys(STUDIES))pressed($(id),id===current);
 const policy=POOLS.map(k=>{
  const c=b.contracts[k];return card(pool[k]+'池 · '+c.ref,c.parties.map((name,i)=>name+' '+c.rates[i]+'%'));
 });
 $('policy').replaceChildren(grid(policy),p('按凭条的应计期记录，不按导入期。银行主行只计一次。已分账表示写入练习草稿，不代表付款；未知标识须待证。'));
 if(b.id==='guide')$('policy').append(p('导练示例：L11 的银行主行 A01 属第一期作品池。120 × 60%＝72；其余 48。只演示算法，不会自动填入。'));
 const bank=document.createElement('ul');
 for(const [ticket,source] of Object.entries(b.canonical)){
  const line=b.lines.find(l=>l.id===source),entry=document.createElement('li');
  entry.textContent=ticket+' · 原始主行 '+source+' · '+period[line.period]+' · '+line.amount+' 单位';bank.append(entry);
 }
 $('bank-doc').replaceChildren(p('银行控制：第一期 '+b.bank.p1+'；第二期 '+b.bank.p2+'。'),bank);
 $('raw-statement').replaceChildren(grid(b.lines.map(x=>card(x.id+' · '+x.title,[
  '凭条 '+x.ticket+' · '+pool[x.pool]+'池 · 对象 '+x.ref,'导入 '+period[x.intake]+' · 应计 '+period[x.period]+' · '+x.amount+' 单位',
 ]))));
 $('witness-row').replaceChildren(option('','未钉原始行'),...b.lines.map(l=>option(l.id,l.id+' · '+l.ticket+' · '+l.ref)));
}
function renderEditor(syncInputs=true){
 const s=state(),sRow=active(),data=s.draft.rows[sRow.id];
 for(const buttons of navs)for(const [i,el] of buttons.entries()){
  const r=brief().lines[i];el.textContent=r.id;el.setAttribute('aria-label',r.id+'，凭条 '+r.ticket+'，'+pool[r.pool]);pressed(el,s.selected===i);
 }
 $('selection').textContent='已选 '+sRow.id;
 $('line').textContent=sRow.id+' · 题名 '+sRow.title+' · 收款凭条 '+sRow.ticket+' · '+pool[sRow.pool]+'池 · 对象 '+sRow.ref+
  ' · 导入 '+period[sRow.intake]+' · 应计 '+period[sRow.period]+' · '+sRow.amount+' 单位。';
 $('vault').value=data.vault;
 const v=VAULTS.find(v=>v.id===data.vault);
 $('share-panel').hidden=!v?.pool;
 $('share-note').textContent=!v?'尚未分格。':v.pool?'把该柜适用的两方金额分别填入。总额与比例都要核对。':
  v.id==='hold'?'待证金额留在原应计期的托管项；不能指定收款方。':'重复件保留为导入记录，其面额不会再次成为现金或分账。';
 if(v?.pool){
  const cc=brief().contracts[v.pool];
  for(const i of [0,1]){
   $('party-'+i).textContent=cc.parties[i]+' · 实填单位';
   if(syncInputs)$('share-'+i).value=data.shares[i]===null?'':String(data.shares[i]);
  }
 }
 $('witness-row').value=s.draft.witness.row;$('request').value=s.draft.witness.request;
}
function renderLedger(){
 const b=brief(),s=state(),ledger=summarize(b,s.draft);
 $('raw').textContent='导入面额 '+ledger.raw+' · 未分格 '+ledger.unfiled;
 $('balances').replaceChildren(grid(PERIODS.map(id=>{
  const e=ledger.periods[id],difference=e.bank-e.posted-e.held;
  return card(period[id],[
   '银行控制 '+e.bank+' · 分账草稿 '+e.posted,
   '待证 '+e.held+' · 已排除重复面额 '+e.excluded,
   '余额差（控制−草稿−待证） '+difference,
  ]);
 })),p('全部导入 '+ledger.raw+'；银行控制 '+ledger.totals.bank+'；当前排除面额 '+ledger.totals.excluded+'。'));
 $('export').disabled=!s.passed;
 stage.render({brief:b,draft:s.draft,selected:s.selected,ledger});
}
function select(index){state().selected=index;renderEditor();renderLedger();}
function invalidate(){
 state().passed=false;delete $('result').dataset.passed;$('feedback').replaceChildren();$('export').disabled=true;
}
function drop(where){
 const b=brief(),s=state(),line=active(),old=s.draft;
 s.draft=place(b,s.draft,line.id,where);
 if(s.draft!==old){invalidate();$('result').textContent=where?'已将 '+line.id+' 移入 '+VAULTS.find(v=>v.id===where).label+'。':'已撤回 '+line.id+'，重新待整理。';}
 renderEditor();renderLedger();
}
function changeWitness(){
 const s=state(),next=witness(brief(),s.draft,$('witness-row').value,$('request').value);
 if(next!==s.draft){s.draft=next;invalidate();$('result').textContent='已更新待证请求，尚未核对。';}
 renderLedger();
}
function test(){
 const b=brief(),s=state(),r=check(b,s.draft);
 s.passed=r.pass;$('result').dataset.passed=String(r.pass);$('feedback').replaceChildren();
 if(r.pass)$('result').textContent='两期控制一致，拆分和待证处理通过。未匹配行仍待证，未分配或付款。';
 else{
  $('result').textContent='账册仍需复核。合计相同也不代表原始行、收入池或应计期相同。';
  const add=text=>{const li=document.createElement('li');li.textContent=text;$('feedback').append(li);};
  for(const row of r.rows){
   if(!row.route)add(row.id+'：柜格与该行证据不符。');
   else if(!row.split)add(row.id+'：已入正确柜格，但金额或拆分不符。');
  }
  if(!r.periodBalances)add('至少一期不满足“分账草稿＋真实待证＝银行控制”。');
  if(!r.allBalances)add('全部导入未与银行控制、重复面额和未分格项目对齐。');
  if(!r.witnessOk)add('待证单缺少正确的原始行或可查证请求。');
 }
 renderLedger();
}
for(const id of Object.keys(STUDIES))$(id).addEventListener('click',()=>{
 if(id===current)return;
 current=id;delete $('result').dataset.passed;$('feedback').replaceChildren();$('result').textContent='已打开独立账套，草稿分别保留在当前页面。';
 // Do not use the former case's pass label. A still-valid saved case may be exported.
 if(state().passed)$('result').textContent='这份本地草稿已通过；改写后要重新核对。';
 updateSources();renderEditor();renderLedger();
});
$('place').addEventListener('click',()=>drop($('vault').value));$('remove').addEventListener('click',()=>drop(''));
for(const i of [0,1])$('share-'+i).addEventListener('input',e=>{
 const el=e.target,raw=el.value,c=state(),line=active();
 const acceptable=!el.validity.badInput&&(raw===''||/^\d+$/.test(raw)&&Number(raw)<=100000);
 const n=acceptable&&raw!==''?Number(raw):null;
 c.draft=editShare(brief(),c.draft,line.id,i,n);invalidate();
 $('result').textContent=acceptable?'已更新本地拆分草稿。':'请输入 0–100000 的整数单位；无效输入不计入草稿。';
 renderLedger();
});
$('witness-row').addEventListener('change',changeWitness);$('request').addEventListener('change',changeWitness);$('check').addEventListener('click',test);
$('reset').addEventListener('click',()=>{
 state().selected=0;state().draft=blank(brief());invalidate();$('result').textContent='当前账套草稿已清空。';renderEditor();renderLedger();
});
$('export').addEventListener('click',()=>{
 if(!state().passed)return;
 const r=receipt(brief(),state().draft);if(!r)return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:'application/json'}));
 const link=Object.assign(document.createElement('a'),{href:url,download:'overtone-fictional-royalties-'+brief().id+'.json'});
 link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 $('result').textContent='已生成本地练习回执。没有上传、分配或付款。';
});
updateSources();renderEditor();renderLedger();
