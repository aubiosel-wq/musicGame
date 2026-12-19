// Original timed practice scores. IPA identity is text evidence, not a synthesized voice.
// Pedagogy: https://www.sydney.edu.au/units/VSAO1212
// Dictionary/phonetician checks: https://www.duden.de/hilfe/aussprache
// https://doi.org/10.1093/oso/9780197639504.003.0003
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freeze);Object.freeze(value);
  }
  return value;
};
const PICKS=freeze(['iː','ɪ','yː','ʏ']);
const CARRY=freeze(['continue','restart']);
const cases=freeze({
  guide:{
    id:'guide',title:'同一谱长，两种首元音',meter:4,tickMs:128,tickCount:32,
    parts:[
      {word:'bieten',gloss:'提供',initial:'bie',ending:'-ten',consonant:'t',at:4,tie:16,next:24,end:29,
       bridgeLo:20,bridgeHi:22,midi:66,nextMidi:64,piano:[[0,4,54],[4,12,61],[16,23,57],[24,30,54]]},
      {word:'bitten',gloss:'请求',initial:'bit',ending:'-ten',consonant:'t',at:4,tie:16,next:24,end:29,
       bridgeLo:20,bridgeHi:22,midi:66,nextMidi:64,piano:[[0,4,54],[4,12,61],[16,23,57],[24,30,54]]},
    ],
  },
  transfer:{
    id:'transfer',title:'换成三拍，再核对交接',meter:3,tickMs:157,tickCount:24,
    parts:[
      {word:'füllen',gloss:'装满',initial:'fül',ending:'-len',consonant:'l',at:3,tie:12,next:17,end:21,
       bridgeLo:14,bridgeHi:15,midi:69,nextMidi:67,piano:[[0,3,55],[3,9,62],[12,16,59],[17,22,55]]},
      {word:'fühlen',gloss:'感受',initial:'füh',ending:'-len',consonant:'l',at:5,tie:12,next:20,end:23,
       bridgeLo:17,bridgeHi:18,midi:67,nextMidi:64,piano:[[0,5,55],[5,11,60],[12,19,59],[20,24,55]]},
    ],
  },
});
const nuclei=freeze({guide:['iː','ɪ'],transfer:['ʏ','yː']});
const keys=(obj,fields)=>obj!==null&&typeof obj==='object'&&!Array.isArray(obj)&&
 Object.keys(obj).length===fields.length&&fields.every(k=>Object.hasOwn(obj,k));
function get(study){
  if(!Object.hasOwn(cases,study))throw new TypeError('Unknown German lyric study');
  return cases[study];
}
export function getStudy(study){
  const c=get(study);
  return freeze({...c,options:PICKS,carry:CARRY,durationMs:c.tickMs*c.tickCount});
}
const blank=()=>({ipa:null,carry:null,bridge:null});
export function emptyDraft(study){
  const c=get(study);return freeze({study:c.id,rows:[blank(),blank()]});
}
const choice=(v,domain)=>v===null||domain.includes(v);
function valid(study,draft){
  return keys(draft,['study','rows'])&&draft.study===study.id&&Array.isArray(draft.rows)&&draft.rows.length===2&&
   Object.hasOwn(draft.rows,0)&&Object.hasOwn(draft.rows,1)&&draft.rows.every(row=>
   keys(row,['ipa','carry','bridge'])&&choice(row.ipa,PICKS)&&choice(row.carry,CARRY)&&
   (row.bridge===null||Number.isInteger(row.bridge)&&row.bridge>=0&&row.bridge<study.tickCount));
}
export function update(study,draft,change){
  const c=get(study);
  if(!valid(c,draft))return emptyDraft(c.id);
  if(!keys(change,['index','kind','value'])||!([0,1].includes(change.index))||!(['ipa','carry','bridge'].includes(change.kind)))return draft;
  const {index,kind,value}=change;
  if(draft.rows[index][kind]===value)return draft;
  const rows=draft.rows.map((row,i)=>i===index?{...row,[kind]:value}:row);
  const next={study:c.id,rows};
  return valid(c,next)?freeze(next):draft;
}
export function grade(study,draft){
  const c=get(study),integrity=valid(c,draft);
  const rows=(integrity?draft:emptyDraft(c.id)).rows.map((row,i)=>{
    const p=c.parts[i];
    return {ipa:row.ipa===nuclei[c.id][i],carry:row.carry==='continue',
      bridge:Number.isInteger(row.bridge)&&row.bridge>=p.bridgeLo&&row.bridge<=p.bridgeHi,
      beforeNext:Number.isInteger(row.bridge)&&row.bridge<p.next,
      afterTie:Number.isInteger(row.bridge)&&row.bridge>p.tie};
  });
  return freeze({integrity,rows,pass:integrity&&rows.every(row=>Object.values(row).every(Boolean)),
    scope:'written-vowel-identity-and-authored-score-timing',pronunciationMeasured:false,hearingMeasured:false});
}
const hz=m=>440*2**((m-69)/12);
export function auditionPlan(study,draft,{index=0,mode='reference'}={}){
  const c=get(study);
  if(![0,1].includes(index)||!['reference','annotation'].includes(mode)||!valid(c,draft))throw new TypeError('Invalid German timing audition');
  const p=c.parts[index],row=draft.rows[index], seconds=c.tickCount*c.tickMs/1000;
  const event=(id,line,from,to,midi,gain)=>({id,line,from,to,midi,hz:hz(midi),gain,start:from*c.tickMs/1000,end:to*c.tickMs/1000});
  const events=[
    event('held-first-syllable','score',p.at,p.next,p.midi,.135),
    event('fixed-second-syllable','score',p.next,p.end,p.nextMidi,.125),
    ...p.piano.map(([from,to,midi],i)=>event('piano-'+i,'piano',from,to,midi,.075)),
  ];
  if(mode==='annotation'){
    if(row.carry==='restart')events.push(event('marked-restart','mark',p.tie,p.tie+.40,84,.13));
    if(row.bridge!==null)events.push(event('marked-consonant','mark',row.bridge,Math.min(row.bridge+.40,c.tickCount),91,.13));
  }
  events.sort((a,b)=>a.start-b.start||a.id.localeCompare(b.id));
  return freeze({seconds,events,scope:'non-vocal-timing-proxy',pronunciationMeasured:false});
}
