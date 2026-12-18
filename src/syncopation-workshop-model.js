export const SIZE=16,BAR=8;
const make=(id,bpm,rows)=>Object.freeze({id,bpm,notes:Object.freeze(rows.map(([at,len])=>Object.freeze({at,len})))});
export const GUIDE=make('guide',92,[[0,1],[3,2],[6,1],[7,2],[10,1],[13,2]]);
export const TRANSFER=make('transfer',116,[[1,3],[5,1],[6,1],[8,1],[9,2],[12,1],[15,1]]);
export const valid=n=>Boolean(n&&Number.isInteger(n.at)&&n.at>=0&&n.at<SIZE&&[1,2,3].includes(n.len)&&n.at+n.len<=SIZE);
export const onset=n=>n%BAR===0?'downbeat':n%2===0?'beat':'offbeat';
const overlap=(a,b)=>a.at<b.at+b.len&&b.at<a.at+a.len;
export const byTime=(a,b)=>a.at-b.at;
export const atCell=(notes,at)=>notes.find(n=>n.at<=at&&at<n.at+n.len);
export function put(notes,at,len){const next={at,len};if(!valid(next))return null;const prev=notes.filter(n=>n.at!==at);return prev.some(n=>overlap(n,next))?null:[...prev,next].sort(byTime);}
export const cross=n=>Array.from({length:n.len-1},(_,i)=>n.at+i+1).filter(i=>i%2===0);
const compare=(a,b)=>({missing:a.filter(x=>!b.includes(x)),extra:b.filter(x=>!a.includes(x))});
const clear=x=>!x.missing.length&&!x.extra.length;
export function grade(phrase,draft){
  const refs=phrase.notes;
  const attacks=Object.fromEntries(['downbeat','beat','offbeat'].map(g=>[g,compare(refs.filter(n=>onset(n.at)===g).map(n=>n.at),draft.filter(n=>onset(n.at)===g).map(n=>n.at))]));
  const tiesFor=all=>all.filter(n=>cross(n).length).map(n=>n.at+':'+cross(n).join(','));
  const ties=compare(tiesFor(refs),tiesFor(draft));
  const durations=compare(refs.map(n=>n.at+':'+n.len),draft.map(n=>n.at+':'+n.len));
  const rests=compare(Array.from({length:SIZE},(_,i)=>i).filter(i=>!atCell(refs,i)),Array.from({length:SIZE},(_,i)=>i).filter(i=>!atCell(draft,i)));
  const musical=draft.every(valid)&&draft.every((n,i)=>draft.slice(i+1).every(e=>!overlap(n,e)));
  return {attacks,ties,durations,rests,passed:musical&&Object.values(attacks).every(clear)&&[ties,durations,rests].every(clear)};
}
export function audioPlan(phrase,notes,{pulse=true}={}){
  const tick=30/phrase.bpm;
  const backing=pulse?Array.from({length:8},(_,i)=>({kind:i%4===0?'downbeat':'pulse',at:i*2,when:i*2*tick,length:.078,hz:i%4===0?114:170})):[];
  const attacks=notes.map(n=>({kind:'phrase',at:n.at,when:n.at*tick,length:n.len*tick,hz:392}));
  return {tick,duration:SIZE*tick+.12,events:[...backing,...attacks].sort((a,b)=>a.when-b.when)};
}
