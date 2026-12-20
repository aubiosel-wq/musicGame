const stops=Object.freeze(['source','media','review']);
export const ARCHIVE_STATIONS=stops;
const valid=v=>stops.includes(v);
export function routeStages(from,to){
 if(!valid(from)||!valid(to)||from===to)return null;
 return Object.freeze(from==='media'||to==='media'?[from,to]:[from,'media',to]);
}
export function archiveJourney(from,to,now,{reduced=false}={}){
 const stops=routeStages(from,to);
 if(!stops||!Number.isFinite(now))return null;
 return Object.freeze({from,to,stops,startMs:now,durationMs:reduced?0:(stops.length-1)*540});
}
export function archivePose(j,now){
 if(!j||!Number.isFinite(now))return null;
 const t=j.durationMs===0?1:Math.max(0,Math.min(1,(now-j.startMs)/j.durationMs));
 const piece=Math.min(j.stops.length-2,Math.floor(t*(j.stops.length-1)));
 return Object.freeze({from:j.stops[piece],to:j.stops[piece+1],progress:t*(j.stops.length-1)-piece,done:t>=1});
}
