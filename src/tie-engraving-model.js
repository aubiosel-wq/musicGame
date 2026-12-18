// Narrow engraving drills: an offbeat attack must expose the stated grouping
// boundary under each commission's notation style. This is not a universal
// prescription for every meter, publisher, ornament, or beaming convention.
export const CASES=Object.freeze([
  {id:'simple',meter:'4/4',group:2,bar:8,start:3,length:3,pitch:62,step:.31,
    title:'四四拍：跨过第 3 拍',dispatch:'在第 2 拍后半起音，持续到第 4 拍开始之前。保留第 3 拍清楚的节拍线。'},
  {id:'compound',meter:'6/8',group:3,bar:6,start:5,length:4,pitch:65,step:.24,
    title:'六八拍：跨过小节线',dispatch:'第 1 小节最后一个八分音符起音，持续到第 2 小节第 2 大拍之前。小节线两侧必须看得见。'},
]);
export const hz=midi=>440*2**((midi-69)/12);
export function targetSegments(c){
  const end=c.start+c.length,split=[];
  for(let pos=c.start;pos<end;){
    const next=Math.min(end,(Math.floor(pos/c.group)+1)*c.group);
    split.push({at:pos,length:next-pos,tie:next<end});pos=next;
  }
  return split;
}
export function validDraft(c,draft){
  if(!Array.isArray(draft)||draft.some(x=>!Number.isSafeInteger(x?.at)||x.at<0||
    !Number.isSafeInteger(x.length)||x.length<1||x.at+x.length>2*c.bar))return false;
  const rows=draft.toSorted((a,b)=>a.at-b.at);
  return rows.slice(1).every((x,i)=>rows[i].at+rows[i].length<=x.at);
}
export const tiesTo=(left,right)=>Boolean(left?.tie&&right&&left.at+left.length===right.at);
export function assess(c,draft){
  const entries=draft.filter(x=>Number.isSafeInteger(x.at)&&Number.isSafeInteger(x.length)&&x.length>0)
    .toSorted((a,b)=>a.at-b.at);
  const end=c.start+c.length;
  const valid=validDraft(c,draft);
  const time=valid&&entries[0]?.at===c.start&&entries.at(-1)?.at+entries.at(-1)?.length===end&&
    entries.slice(1).every((x,i)=>entries[i].at+entries[i].length===x.at);
  const wanted=targetSegments(c);
  const written=valid&&entries.length===wanted.length&&entries.every((x,i)=>x.at===wanted[i].at&&x.length===wanted[i].length);
  const joined=valid&&entries.length>1&&entries.every((x,i)=>Boolean(x.tie)===(i<entries.length-1))
    &&entries.slice(1).every((x,i)=>entries[i].at+entries[i].length===x.at);
  return {time,written,joined,passed:time&&written&&joined};
}
export function events(c,draft){
  if(!validDraft(c,draft))return [];
  const rows=draft.toSorted((a,b)=>a.at-b.at),events=[];
  let previous;
  for(const row of rows){
    if(row.length<1||row.at<0||row.at+row.length>2*c.bar)continue;
    if(tiesTo(previous,row))events.at(-1).length+=row.length;
    else events.push({at:row.at,length:row.length,midi:c.pitch});
    previous=row;
  }
  return events;
}
