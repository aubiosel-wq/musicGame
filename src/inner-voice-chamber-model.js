export const COUNT=8;
export const VOICES=Object.freeze(['upper','lower']);
export const RANGES=Object.freeze({upper:Object.freeze([58,81]),lower:Object.freeze([43,66])});
const note=(at,pitch,length)=>Object.freeze({at,pitch,length});
const phrase=(id,title,key,bpm,upper,lower)=>Object.freeze({id,title,key,bpm,
 upper:Object.freeze(upper.map(x=>note(...x))),lower:Object.freeze(lower.map(x=>note(...x)))});
export const STUDY=phrase('lantern','两根线，各自落拍','C 大调',92,
 [[0,60,2],[2,64,1],[4,67,2],[7,64,1]],[[0,48,3],[3,55,1],[5,53,2],[7,48,1]]);
export const TRANSFERS=Object.freeze([
 phrase('cinder','不同的弱起','D 大调',116,[[1,62,2],[3,66,2],[6,69,1],[7,66,1]],[[0,50,2],[2,57,1],[4,54,3],[7,50,1]]),
 phrase('marsh','在中段交接','G 小调',84,[[0,70,2],[3,69,1],[4,67,2],[7,62,1]],[[0,55,3],[3,50,2],[6,51,1],[7,55,1]]),
 phrase('clay','间隙中的和声','F 大调',102,[[0,65,1],[2,69,2],[5,72,1],[6,69,2]],[[0,53,2],[3,60,2],[5,58,1],[7,53,1]]),
 phrase('mist','上移的第一声','B♭ 大调',98,[[1,70,1],[2,74,2],[5,77,2],[7,74,1]],[[0,58,3],[3,53,1],[5,55,1],[6,58,2]]),
]);
const ordered=(s)=>s.slice().sort((a,b)=>a.at-b.at);
export function valid(n,voice){
 const range=RANGES[voice];
 return !!n&&!!range&&Number.isInteger(n.pitch)&&n.pitch>=range[0]&&n.pitch<=range[1]&&Number.isInteger(n.at)&&
 n.at>=0&&Number.isInteger(n.length)&&n.length>=1&&n.length<=3&&n.at+n.length<=COUNT;
}
export function placeNote(line,voice,n){
 if(!valid(n,voice))return null;
 const rest=line.filter(a=>a.at!==n.at);
 if(rest.some(a=>a.at<n.at+n.length&&n.at<a.at+a.length))return null;
 return ordered([...rest,{...n}]);
}
export function compareVoice(expected,written,voice){
 const issues=[];
 let onsets=0,pitches=0,lengths=0,fullyCorrect=0;
 for(const n of expected){
  const actual=written.find(a=>a.at===n.at);
  if(!actual){issues.push({at:n.at,code:'missing'});continue;}
  onsets++;
  if(actual.pitch===n.pitch)pitches++;else issues.push({at:n.at,code:'pitch'});
  if(actual.length===n.length)lengths++;else issues.push({at:n.at,code:'length'});
  if(actual.pitch===n.pitch&&actual.length===n.length)fullyCorrect++;
 }
 for(const n of written){
  if(!valid(n,voice))issues.push({at:n.at,code:'invalid'});
  if(!expected.some(a=>a.at===n.at))issues.push({at:n.at,code:'extra'});
  if(written.some(a=>a!==n&&a.at<n.at+n.length&&n.at<a.at+a.length))issues.push({at:n.at,code:'overlap'});
 }
 return {onsets,pitches,lengths,fullyCorrect,expected:expected.length,issues,pass:!issues.length};
}
export function gradeBoth(phrase,answer){
 const upper=compareVoice(phrase.upper,answer.upper,'upper'),lower=compareVoice(phrase.lower,answer.lower,'lower');
 return {upper,lower,pass:upper.pass&&lower.pass};
}
export function playback(phrase,parts='both',options={}){
 const step=30/phrase.bpm,pick=parts==='both'?VOICES:[parts],count=2;
 if(!pick.every(v=>VOICES.includes(v)))throw new RangeError('Unknown voice');
 if(options.scoredReference&&parts!=='both') return null;
 const events=pick.flatMap(v=>ordered(phrase[v]).map(n=>({...n,voice:v,tremolo:false}))).sort((a,b)=>a.at-b.at);
 return {step,count,duration:(COUNT+count)*step,events,matchedTimbre:Boolean(options.scoredReference)};
}
export function newOrder(random=Math.random){
 const data=TRANSFERS.slice();
 for(let i=data.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[data[i],data[j]]=[data[j],data[i]];}
 return data;
}
