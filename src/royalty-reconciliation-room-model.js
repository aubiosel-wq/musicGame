// Completely fictional, integer practice units. An intake row is not proof of cash:
// each bank ticket has one authoritative source row and one independently controlled period.
const f=Object.freeze;
export const PERIODS=f(['p1','p2']);
export const POOLS=f(['work','master']);
export const VAULTS=f([
 f({id:'p1-work',period:'p1',pool:'work',label:'第一期 · 作品',short:'1 作品'}),
 f({id:'p1-master',period:'p1',pool:'master',label:'第一期 · 母带',short:'1 母带'}),
 f({id:'hold',label:'待证托管格',short:'待证'}),
 f({id:'p2-work',period:'p2',pool:'work',label:'第二期 · 作品',short:'2 作品'}),
 f({id:'p2-master',period:'p2',pool:'master',label:'第二期 · 母带',short:'2 母带'}),
 f({id:'dup',label:'重复导入归档',short:'重复'}),
]);
const vaults=new Set(VAULTS.map(b=>b.id));
export const REQUESTS=f({
 mapping:'向原提供方索取本期原始标识与目录对应证明',
 corrected:'向原提供方索取带完整标识的更正报表',
 title:'按同标题推定同一对象',
 equal:'按等额推定重复或同一对象',
});
const row=(id,intake,period,pool,ticket,ref,amount)=>f({id,intake,period,pool,ticket,ref,amount,title:id[0]==='A'?'灯港纸船':'雾岛回声'});
const contract=(ref,parties,rates)=>f({ref,parties:f(parties),rates:f(rates)});
const study=(id,title,note,lines,canonical,bank,contracts)=>f({
 id,title,note,lines:f(lines),canonical:f(canonical),bank:f(bank),contracts:f(contracts),
});
export const STUDIES=f({
 guide:study('guide','灯港月结','同一虚构作品有两种收入池。读银行凭条的原始行，再分清哪一期只是重新导入。',
  [
   row('A01','p1','p1','work','L11','W-L',120),
   row('A02','p1','p1','master','L12','M-L',200),
   row('A03','p2','p2','work','L21','W-L',150),
   row('A04','p2','p1','master','L12','M-L',200),
   row('A05','p2','p2','master','L22','M-L',180),
   row('A06','p2','p2','work','L23','W-??',70),
  ],{L11:'A01',L12:'A02',L21:'A03',L22:'A05',L23:'A06'},{p1:320,p2:400},
  {work:contract('W-L',['作品方甲','作品方乙'],[60,40]),master:contract('M-L',['母带方甲','母带方乙'],[75,25])}),
 transfer:study('transfer','雾岛复核','两个独立凭条恰好等额，作品和录音共用演练标题；标题或金额都不是撤销依据。收款未能配到对象时不要猜分。',
  [
   row('B01','p2','p2','master','F23','M-??',90),
   row('B02','p2','p1','work','F11','W-F',180),
   row('B03','p1','p1','master','F12','M-F',180),
   row('B04','p2','p2','work','F21','W-F',140),
   row('B05','p1','p1','work','F11','W-F',180),
   row('B06','p2','p2','master','F22','M-F',220),
  ],{F11:'B05',F12:'B03',F21:'B04',F22:'B06',F23:'B01'},{p1:360,p2:450},
  {work:contract('W-F',['作品方丙','作品方丁'],[50,50]),master:contract('M-F',['母带方丙','母带方丁'],[70,30])}),
});
const validAmount=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000;
export const blank=brief=>({rows:Object.fromEntries(brief.lines.map(r=>[r.id,{vault:'',shares:[null,null]}])),witness:{row:'',request:''}});
export function place(brief,draft,id,where){
 if(!brief.lines.some(r=>r.id===id)||!(where===''||vaults.has(where)))return draft;
 const item=draft.rows[id];
 if(item.vault===where)return draft;
 const post=v=>v!=='hold'&&v!=='dup'&&v!=='';
 const keep=post(item.vault)&&post(where)&&item.vault.split('-')[1]===where.split('-')[1];
 return {...draft,rows:{...draft.rows,[id]:{vault:where,shares:keep?[...item.shares]:[null,null]}}};
}
export function editShare(brief,draft,id,index,amount){
 const item=draft.rows[id];
 if(!brief.lines.some(r=>r.id===id)||!item||!vaults.has(item.vault)||['hold','dup'].includes(item.vault)||
   ![0,1].includes(index)||!(amount===null||validAmount(amount)))return draft;
 return {...draft,rows:{...draft.rows,[id]:{...item,shares:item.shares.map((x,i)=>i===index?amount:x)}}};
}
export function witness(brief,draft,row,request){
 if((row&&!brief.lines.some(x=>x.id===row))||(request&&!Object.hasOwn(REQUESTS,request)))return draft;
 return {...draft,witness:{row,request}};
}
export function disposition(brief,line){
 if(!Object.hasOwn(brief.canonical,line.ticket))return {route:'hold',reason:'bank'};
 if(brief.canonical[line.ticket]!==line.id)return {route:'dup',reason:'repeat'};
 const contract=brief.contracts[line.pool];
 if(!contract||contract.ref!==line.ref)return {route:'hold',reason:'reference'};
 return {route:line.period+'-'+line.pool,reason:'matched',contract,shares:contract.rates.map(rate=>line.amount*rate/100)};
}
export function summarize(brief,draft){
 const vault=Object.fromEntries(VAULTS.map(v=>[v.id,{count:0,typed:0,face:0}]));
 const p=Object.fromEntries(PERIODS.map(k=>[k,{bank:brief.bank[k],posted:0,held:0,excluded:0}]));
 let raw=0,unfiled=0;
 for(const line of brief.lines){
  raw+=line.amount;
  const row=draft?.rows?.[line.id];
  if(!vaults.has(row?.vault)){unfiled+=line.amount;continue;}
  const bin=vault[row.vault];bin.count++;bin.face+=line.amount;
  if(row.vault==='hold')p[line.period].held+=line.amount;
  else if(row.vault==='dup')p[line.period].excluded+=line.amount;
  else{
   const destination=VAULTS.find(v=>v.id===row.vault);
   const typed=Array.isArray(row.shares)?row.shares.reduce((sum,n)=>sum+(validAmount(n)?n:0),0):0;
   bin.typed+=typed;
   p[destination.period].posted+=typed;
  }
 }
 const totals=Object.values(p).reduce((s,e)=>({bank:s.bank+e.bank,posted:s.posted+e.posted,held:s.held+e.held,excluded:s.excluded+e.excluded}),{bank:0,posted:0,held:0,excluded:0});
 return {raw,unfiled,vault,periods:p,totals};
}
export function check(brief,draft){
 const ledger=summarize(brief,draft);
 const keys=draft?.rows?Object.keys(draft.rows):[];
 const shape=keys.length===brief.lines.length&&keys.every(k=>brief.lines.some(l=>l.id===k));
 const rows=brief.lines.map(line=>{
  const record=draft?.rows?.[line.id],want=disposition(brief,line);
  const route=record?.vault===want.route;
  const entered=record?.shares;
  const split=Array.isArray(entered)&&entered.length===2&&(want.route==='hold'||want.route==='dup'?[...entered].every(n=>n===null):
    [...entered].every((n,i)=>validAmount(n)&&n===want.shares[i]));
  return {id:line.id,route,split};
 });
 const nominated=brief.lines.find(row=>row.id===draft?.witness?.row);
 const witnessOk=Boolean(nominated&&disposition(brief,nominated).reason==='reference'&&draft.rows[nominated.id]?.vault==='hold'&&
   ['mapping','corrected'].includes(draft.witness.request));
 const periodBalances=PERIODS.every(k=>ledger.periods[k].posted+ledger.periods[k].held===ledger.periods[k].bank);
 const allBalances=ledger.unfiled===0&&ledger.raw===ledger.totals.bank+ledger.totals.excluded;
 return {pass:shape&&rows.every(r=>r.route&&r.split)&&periodBalances&&allBalances&&witnessOk,
  shape,rows,periodBalances,allBalances,witnessOk,ledger};
}
export function receipt(brief,draft){
 const r=check(brief,draft);
 if(!r.pass)return null;
 return {
  schema:'overtone-fictional-reconciliation-v1',exercise:brief.id,units:'fictional-integer-units',
  rows:brief.lines.map(record=>({...record,canonicalSourceRow:brief.canonical[record.ticket]??null,
   vault:draft.rows[record.id].vault,shares:[...draft.rows[record.id].shares]})),
  periodControls:r.ledger.periods,rawIntake:r.ledger.raw,summary:r.ledger.totals,
  unmatched:{row:draft.witness.row,verificationRequested:REQUESTS[draft.witness.request],notResolved:true},
  notice:'Local exercise only; no identity verification, actual payment, transfer or allocation.',
 };
}
