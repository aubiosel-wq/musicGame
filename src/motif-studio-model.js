import { BAR_TICKS } from './score-model.js';

export const STEPS=8, BPM=104, MIN=48, MAX=84;
export const note=(pitch,at,length=1)=>({pitch,at,length});
const sort=(notes)=>notes.slice().sort((a,b)=>a.at-b.at);
export const DEMO=Object.freeze([note(60,0),note(62,2),note(67,3,2),note(64,6)].map(Object.freeze));
export const PRACTICE=Object.freeze({kind:'T',value:3});
const batch=(id, title, rule, notes)=>Object.freeze({id,title,rule:Object.freeze(rule),notes:Object.freeze(notes.map(Object.freeze))});
export const PROBLEMS=Object.freeze([
 batch('mica','冷光映像',{kind:'I',value:65},[note(65,0,2),note(69,2),note(67,5),note(62,6,2)]),
 batch('cloud','远处回声',{kind:'T',value:-5},[note(70,1),note(74,3,2),note(72,5),note(67,7)]),
 batch('water','光轴偏移',{kind:'I',value:61},[note(64,0),note(67,1,2),note(58,4),note(60,6)]),
 batch('paper','换一层楼',{kind:'T',value:5},[note(59,0,2),note(61,3),note(58,4,2),note(63,7)]),
]);

export function transformation(pitch,rule) {
 return rule.kind==='I'?2*rule.value-pitch:pitch+rule.value;
}
export function transformPhrase(notes,rule) {
 return sort(notes).map(n=>({...n,pitch:transformation(n.pitch,rule)}));
}
export function validNote(n) {
 return !!n&&Number.isInteger(n.pitch)&&n.pitch>=MIN&&n.pitch<=MAX&&Number.isInteger(n.at)&&n.at>=0&&
   Number.isInteger(n.length)&&n.length>=1&&n.length<=2&&n.at+n.length<=STEPS;
}
export function putNote(notes,n) {
 if(!validNote(n))return null;
 const others=notes.filter(item=>item.at!==n.at);
 if(others.some(item=>item.at<n.at+n.length&&n.at<item.at+item.length))return null;
 return sort([...others,{...n}]);
}
export function phraseIssues(notes) {
 const issues=[];
 if(notes.length<3)issues.push('count');
 if(new Set(notes.map(n=>n.pitch)).size<2)issues.push('shape');
 if(!notes.every(validNote)||notes.some((n,i)=>notes.slice(i+1).some(r=>r.at<n.at+n.length&&n.at<r.at+r.length)))issues.push('bounds');
 return issues;
}
const rhythm=(notes)=>sort(notes).map(n=>n.at+':'+n.length).join('|');
const intervals=(notes)=>sort(notes).map((n,i,values)=>i?n.pitch-values[i-1].pitch:0).slice(1);
const compare=(a,b)=>a.length===b.length&&a.every((n,i)=>n===b[i]);
export function relation(source,response) {
 const enough=source.length>=2&&response.length>=2;
 const a=intervals(source),b=intervals(response);
 return {
  rhythmSame:rhythm(source)===rhythm(response),
  intervalSame:enough&&compare(a,b),
  directionSame:enough&&compare(a.map(Math.sign),b.map(Math.sign)),
  identical:rhythm(source)===rhythm(response)&&sort(source).every((n,i)=>n.pitch===sort(response)[i].pitch),
 };
}
export function assessTransformation(source,target,rule) {
 const expected=transformPhrase(source,rule), issues=[];
 const rhythmOK=rhythm(source)===rhythm(target);
 for(let at=0;at<STEPS;at++){
  const from=expected.find(n=>n.at===at), to=target.find(n=>n.at===at);
  if(from&&!to){issues.push({code:'missing',at});continue;}
  if(!from&&to){issues.push({code:'extra',at});continue;}
  if(!from)continue;
  if(from.length!==to.length)issues.push({code:'duration',at});
  if(from.pitch!==to.pitch)issues.push({code:'pitch',at});
 }
 const sourceOK=phraseIssues(source).length===0;
 const inRange=expected.every(validNote);
 const pitchOK=!issues.some(p=>p.code==='pitch'||p.code==='missing'||p.code==='extra');
 const validTarget=target.every(validNote)&&!phraseIssues(target).includes('bounds');
 return {pass:sourceOK&&inRange&&validTarget&&!issues.length,rhythmOK,pitchOK,sourceOK,inRange,validTarget,issues};
}
export function transferOrder(random=Math.random) {
 const bank=PROBLEMS.slice();
 for(let i=bank.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1));[bank[i],bank[j]]=[bank[j],bank[i]];
 }
 return bank;
}
export function playbackPlan(phrases,bpm=BPM) {
 const step=30/bpm;
 return {
  step,duration:phrases.length*STEPS*step,
  events:phrases.flatMap((notes,phrase)=>sort(notes).map(n=>({...n,at:n.at+phrase*STEPS,phrase}))),
 };
}
export function midiScore(phrases) {
 return {
  ticks:phrases.length*BAR_TICKS,
  ensemble:[{instrument:'Clarinet',level:78},{instrument:'Harp',level:0},{instrument:'Bassoon',level:0}],
  measures:phrases.map((notes,slot)=>({
   slot,theme:slot===0?'A':'B',
   events:sort(notes).map(n=>({part:0,start:n.at*2,length:n.length*2,midi:n.pitch})),
  })),
 };
}
