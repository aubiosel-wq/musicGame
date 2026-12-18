const DIA=['C','D','E','F','G','A','B'],MAJOR=[0,2,4,5,7,9,11];
const mod=(v,n)=>(v%n+n)%n;
const imm=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){for(const v of Object.values(x))imm(v);Object.freeze(x);}return x;};
export const PARTS=imm({
 oboe:{label:'双簧管',tag:'OB / C',shift:0,range:[58,89],color:'#f3c49f'},
 clarinet:{label:'B♭ 单簧管',tag:'CL / B♭',shift:2,range:[50,88],color:'#d0bdf7'},
 bassoon:{label:'大管',tag:'BSN / C',shift:0,range:[34,74],color:'#a0e5d6'},
});
export const KEYS=Object.keys(PARTS);
export const CLEFS=imm({treble:{name:'高音谱号',base:30,anchor:'第 2 线 G4',anchorStep:2},bass:{name:'低音谱号',base:18,anchor:'第 4 线 F3',anchorStep:6},tenor:{name:'次中音谱号',base:22,anchor:'第 4 线 C4',anchorStep:6}});
export const STEP_MIN=-7,STEP_MAX=14;
export const midi=(d,a=0)=>(Math.floor(d/7)+1)*12+MAJOR[mod(d,7)]+a;
export const hz=n=>440*2**((n-69)/12);
export function parse(name){
 const m=/^([A-G])([#b]?)(\d)$/.exec(name);
 if(!m)throw Error('Invalid pitch '+name);
 return {d:7*Number(m[3])+DIA.indexOf(m[1]),a:m[2]==='#'?1:m[2]==='b'?-1:0};
}
export function name(p){
 if(!p)return '无记谱';
 return DIA[mod(p.d,7)]+({'-2':'𝄫','-1':'♭','0':'','1':'♯','2':'𝄪'}[p.a]??'')+Math.floor(p.d/7);
}
export function generic(p){
 if(!Number.isInteger(p))return '不发声';
 return ['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][mod(p,12)]+(Math.floor(p/12)-1);
}
export function nominal(p,part){
 if(part!=='clarinet')return {...p};
 return {d:p.d+1,a:midi(p.d,p.a)+2-midi(p.d+1)};
}
export const stepFor=(clef,p)=>p.d-CLEFS[clef].base;
export const ledgerCount=step=>Math.max(0,Math.floor(-step/2),Math.floor((step-8)/2));
export function ledgerSteps(step){
 const out=[];
 if(step<0)for(let i=-2;i>=step;i-=2)out.push(i);
 if(step>8)for(let i=10;i<=step;i+=2)out.push(i);
 return out;
}
export function staffLabel(step){
 if(step>=0&&step<=8)return step%2?'第 '+((step+1)/2)+' 间':'第 '+(step/2+1)+' 线';
 const up=step>8,rel=up?step-8:-step;
 return rel===1?(up?'顶线以上第一间':'底线以下第一间'):(up?'上方':'下方')+Math.floor(rel/2)+(rel%2?' 条加线外的间':' 加线');
}
const c=(id,title,bpm,beats,lead,notes,lengths,err)=>imm({
 id,title,bpm,beats,lead,count:notes.bassoon.length,on:60/bpm,bars:notes.bassoon.length/beats,
 score:Object.fromEntries(KEYS.map(k=>[k,notes[k].map((p,i)=>({p:parse(p),beat:i,len:lengths[k][i]}))])),err,
});
export const CASES=Object.freeze({
 guide:c('guide','纸舟短前奏',96,4,'oboe',{
  oboe:['F4','G4','A4','C5','A4','Bb4','C5','G4'],
  clarinet:['A3','C4','D4','E4','F4','G4','A4','E4'],
  bassoon:['D3','E3','G3','A3','D4','E4','F4','C4'],
 },{oboe:[1,1,.5,1,.5,1,1,1],clarinet:[1,.5,1,1,1,1,.5,1],bassoon:[1,1,1,1,1,1,1,1]},{
  oboe:[3,'C#5'],clarinet:[3,'E4'],
 }),
 transfer:c('transfer','台阶回声',116,3,'clarinet',{
  oboe:['D4','F4','F4','D4','E4','F4','Eb4','F4','G4'],
  clarinet:['Bb4','D5','A4','Bb4','C5','D5','G4','A4','Bb4'],
  bassoon:['G2','Bb2','D3','G3','A3','Bb3','C4','D4','Eb4'],
 },{oboe:[1,1,1,.5,1,1,1,.5,1],clarinet:[1,.5,1,1,.5,1,1,1,1],bassoon:[1,1,.5,1,1,1,1,1,1]},{
  oboe:[6,'E4'],clarinet:[0,'Bb4'],
 }),
});
export const clefAt=(brief,draft,part,i)=>part==='bassoon'?draft.clefs[Math.floor(i/brief.beats)]:'treble';
export function partOf(brief,draft,part,i){
 const ref=brief.score[part][i],clef=clefAt(brief,draft,part,i),glyph=draft.notes[part][i];
 const valid=glyph&&CLEFS[clef]&&Number.isInteger(glyph.step)&&glyph.step>=STEP_MIN&&glyph.step<=STEP_MAX&&[-2,-1,0,1,2].includes(glyph.acc);
 const concert=midi(ref.p.d,ref.p.a),written=valid?{d:CLEFS[clef].base+glyph.step,a:glyph.acc}:null;
 const sound=written?midi(written.d,written.a)-PARTS[part].shift:null;
 const [lo,hi]=PARTS[part].range,playable=Number.isInteger(sound)&&sound>=lo&&sound<=hi;
 return {part,i,at:ref.beat*brief.on,end:(ref.beat+ref.len)*brief.on,len:ref.len,concert,ref:ref.p,expected:nominal(ref.p,part),clef,glyph,written,sound,playable};
}
export function draftFor(brief,clefs=Array(brief.bars).fill('bass'),perfect=false){
 const out={clefs:[...clefs],notes:{}};
 for(const part of KEYS){
  const typo=brief.err[part];
  out.notes[part]=brief.score[part].map((r,i)=>{
   const p=!perfect&&typo?.[0]===i?parse(typo[1]):nominal(r.p,part);
   return {step:stepFor(clefAt(brief,out,part,i),p),acc:p.a};
  });
 }
 return out;
}
export const copy=draft=>({clefs:[...draft.clefs],notes:Object.fromEntries(KEYS.map(k=>[k,draft.notes[k].map(x=>x?{...x}:null)]))});
export function inspect(brief,draft){
 const issues=[],all=Object.fromEntries(KEYS.map(k=>[k,brief.score[k].map((_,i)=>partOf(brief,draft,k,i))]));
 const layout=all.bassoon.map(row=>row.written?ledgerCount(row.glyph.step):null);
 const clefs=draft.clefs;
 if(clefs[0]!=='bass'||clefs.some(c=>!['bass','tenor'].includes(c))||clefs.filter((c,i)=>i>0&&c!==clefs[i-1]).length>1)issues.push({type:'layout-clefs'});
 for(const [i,ledger] of layout.entries())if(ledger===null||ledger>1)issues.push({type:'layout-ledger',part:'bassoon',i,ledger});
 for(const part of KEYS)for(const row of all[part]){
  if(row.sound!==row.concert||!row.playable)issues.push({type:'sound',part,i:row.i,sound:row.sound,concert:row.concert,playable:row.playable});
  if(!row.written||row.written.d!==row.expected.d||row.written.a!==row.expected.a)issues.push({type:'written',part,i:row.i,actual:row.written,expected:row.expected});
 }
 const voices=brief.lead==='oboe'?['bassoon','clarinet','oboe']:['bassoon','oboe','clarinet'];
 const crossings=[];
 for(let i=0;i<brief.count;i++){
  const values=voices.map(k=>all[k][i].sound);
  if(values.every(Number.isFinite)&&(values[0]>=values[1]||values[1]>=values[2]))crossings.push(i);
 }
 const sound=!issues.some(i=>i.type==='sound'),written=!issues.some(i=>i.type==='written'),reading=!issues.some(i=>i.type.startsWith('layout'));
 return {pass:sound&&written&&reading,sound,written,reading,issues,crossings,all};
}
export const GAP=.35;
export function playPlan(brief,draft,original,scope,takes){
 const span=brief.count*brief.on,events=[];
 const roles=scope==='all'?KEYS:KEYS.filter(k=>k===scope);
 for(const [ix,take] of takes.entries()){
  const slide=ix*(span+GAP);
  for(let i=0;i<brief.count;i++)for(const part of roles){
   const r=partOf(brief,take==='incoming'?original:draft,part,i);
   if(take!=='reference'&&!r.playable)continue;
   const p=take==='reference'?r.concert:r.sound;
   events.push({take,part,i,pitch:p,at:slide+r.at,end:slide+r.end});
  }
 }
 return {events,span,duration:takes.length*span+Math.max(0,takes.length-1)*GAP};
}
