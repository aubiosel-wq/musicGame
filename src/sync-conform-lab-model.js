export const LABELS=['A','B','C','D'];
export const TOLERANCE=.038; // authored trial tolerance, not a broadcast or hardware standard
export const MODES={slide:'只平移音轨',stretch:'平移＋统一倍率',hold:'暂缓交付：不能统一校正'};
const patterns=[
 [0,.060],[0,.090],[0,.051,.112],[0,.128],
];
const shapeNames=['双击约 60 ms','双击约 90 ms','三击，先短后略长','双击约 130 ms'];
const rounded=n=>Math.round(n*1000)/1000;
function make(id,name,fps,frames,offset,rate,split,jump,unexpected){
 const picture=Object.freeze(frames.map((frame,i)=>Object.freeze({label:LABELS[i],frame,at:frame/fps,shape:shapeNames[i],pulses:Object.freeze(patterns[i].slice())})));
 const map=t=>t*rate+offset+(t>=split?jump:0);
 const candidates=picture.map((v,i)=>({at:rounded(map(v.at)),pulses:v.pulses.map(x=>rounded(x*rate)),truth:LABELS[i]}));
 for(const [at,pulses] of unexpected)candidates.push({at,pulses,truth:null});
 candidates.sort((a,b)=>a.at-b.at);
 const peaks=Object.freeze(candidates.map((v,i)=>Object.freeze({...v,id:'P'+(i+1),pulses:Object.freeze(v.pulses)})));
 const take=[.92,2.57,3.83,6.15,7.28,9.82,11.20,12.05,15.47].map((t,i)=>Object.freeze({at:rounded(map(t)),midi:[60,64,67,62,65,69,64,67,60][i],dur:.32*rate}));
 return Object.freeze({id,name,fps,picture,peaks,take:Object.freeze(take),gateAt:16.9});
}
export const CASES=[
 make('relay','引导 · 琥珀画轨',25,[36,119,248,365],.260,1,99,0,[[3.21,[0]],[11.56,[0,.050,.143]]]),
 make('lake','独立一 · 河岸双机位',24,[30,102,225,349],.170,1.029,99,0,[[2.88,[0,.115]],[11.62,[0]]]),
 make('dock','独立二 · 真空灯台',30,[36,137,246,413],-.180,.978,8.0,.42,[[3.1,[0,.067,.158]],[11.42,[0]]]),
];
export const blank=()=>({pairs:Array(4).fill(''),mode:''});
export function shape(pulses){
 return pulses.length===1?'单击':pulses.length===2?'双击，间隔约 '+Math.round(pulses[1]*1000)+' ms':
 '三击，间隔约 '+pulses.slice(1).map((p,i)=>Math.round((p-pulses[i])*1000)).join(' / ')+' ms';
}
export const secs=n=>Number(n).toFixed(3)+' 秒';
export function fit(c,d,mode){
 const a=c.peaks.find(x=>x.id===d?.pairs?.[0]),b=c.peaks.find(x=>x.id===d?.pairs?.[3]);
 const t0=c.picture[0].at,t1=c.picture[3].at,stretch=mode!=='slide';
 if(!a||(stretch&&(!b||a.at>=b.at)))return null;
 const rate=stretch?(b.at-a.at)/(t1-t0):1,offset=a.at-rate*t0;
 if(rate<=0||!Number.isFinite(offset))return null;
 return {offset,rate,transform:t=>(t-offset)/rate};
}
export function inspect(c,d,mode){
 const f=fit(c,d,mode);
 if(!f)return {fit:null,residuals:Array(4).fill(null),within:false};
 const residuals=c.picture.map((v,i)=>{
  const candidate=c.peaks.find(x=>x.id===d?.pairs?.[i]);
  return candidate?f.transform(candidate.at)-v.at:null;
 });
 return {fit:f,residuals,within:residuals.every(x=>x!==null&&Math.abs(x)<=TOLERANCE)};
}
export function assess(c,d){
 const pair=c.peaks.filter(p=>p.truth).map(p=>p.id);
 const checked=LABELS.map((k,i)=>c.peaks.find(p=>p.id===d?.pairs?.[i])?.truth===k);
 const complete=checked.every(Boolean)&&new Set(d.pairs).size===pair.length;
 const slide=inspect(c,d,'slide'),stretch=inspect(c,d,'stretch');
 const expected=!complete?null:slide.within?'slide':stretch.within?'stretch':'hold';
 return {complete,checked,expected,pass:complete&&d.mode===expected,slide,stretch};
}
const Hz=i=>440*2**((i-69)/12);
export function planAudio(c,d,mode='raw',focus=null){
 const transformed=mode==='candidate'?fit(c,d,d.mode):null;
 if(mode==='candidate'&&!transformed)return null;
 const sampleWindow=focus!==null;
 const center=sampleWindow?c.picture[focus].at:0;
 const from=sampleWindow?Math.max(0,center-.47):0,to=sampleWindow?center+.72:c.gateAt;
 const events=[];
 const add=(kind,id,t,f,amp,dur,type)=>{
  if(t<from-1e-8||t>=to)return;
  events.push({kind,id,abs:t,at:t-from,hz:f,amp,dur:Math.min(dur,to-t),type});
 };
 for(const [i,n] of c.picture.entries())for(const k of n.pulses){
  add('picture',n.label,n.at+k,Hz(86+(i%2)),.112,.025,'sine');
 }
 for(const n of c.peaks)for(const k of n.pulses){
  const abs=transformed?transformed.transform(n.at+k):n.at+k;
  add('record',n.id,abs,Hz(77),.125,.027,'triangle');
 }
 for(const [i,n] of c.take.entries()){
  const abs=transformed?transformed.transform(n.at):n.at;
  add('take','note-'+i,abs,Hz(n.midi),.076,n.dur/(transformed?.rate??1),'sine');
 }
 return {from,to,duration:to-from+.055,events:events.sort((a,b)=>a.at-b.at||a.kind.localeCompare(b.kind))};
}
export function soundPeek(c,id){
 const x=c.peaks.find(p=>p.id===id);if(!x)return null;
 return {duration:.37,events:x.pulses.map(t=>({kind:'sample',id,abs:t,at:t+.075,hz:Hz(77),amp:.139,dur:.028,type:'triangle'}))};
}
