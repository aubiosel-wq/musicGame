export const BEATS=8, TOLERANCE=.043, PHASE_MIN=.36, PHASE_MAX=.81, STEP=.005;
export const CASES=[
  {id:'coach',name:'第一轨 · 三连音近似',bpm:86,high:528,low:154,shape:'triangle',target:Array(8).fill(2/3)},
  {id:'bronze',name:'铜铃慢拍',bpm:74,high:708,low:181,shape:'sine',target:[.620,.674,.717,.658,.713,.638,.690,.623]},
  {id:'wood',name:'木槌快拍',bpm:122,high:443,low:137,shape:'triangle',target:[.704,.615,.680,.719,.640,.705,.662,.620]},
  {id:'glass',name:'玻璃脉冲',bpm:103,high:790,low:188,shape:'sine',target:[.640,.711,.622,.685,.720,.655,.704,.633]},
];
export const ratio=p=>p/(1-p);
const phase=p=>Number.isFinite(p)&&p>=PHASE_MIN&&p<=PHASE_MAX?p:null;
export const snap=p=>Math.max(PHASE_MIN,Math.min(PHASE_MAX,Math.round(p/STEP)*STEP));
export const label=i=>'第 '+(Math.floor(i/4)+1)+' 小节第 '+(i%4+1)+' 拍';
export function plan(c,phases){
  const beat=60/c.bpm,anchors=Array.from({length:BEATS+1},(_,i)=>i*beat),duration=BEATS*beat;
  const events=anchors.flatMap((at,i)=>{
    const a={beat:i,kind:'anchor',at,hz:c.low,amp:.118,dur:.107,shape:'sine'};
    const d=i<BEATS?phase(phases[i]):null;
    return d===null?[a]:[a,{beat:i,kind:'offbeat',at:at+d*beat,hz:c.high,amp:.088,dur:.081,shape:c.shape}];
  });
  return {events,anchors,duration,beat};
}
export function take(c,mode,edited,only=null){
  const full=plan(c,mode==='straight'?Array(BEATS).fill(.5):mode==='target'?c.target:edited);
  if(only===null)return full.events;
  const start=full.anchors[only];
  return full.events.filter(n=>n.beat===only||(n.beat===only+1&&n.kind==='anchor')).map(n=>({...n,at:n.at-start}));
}
export function grade(c,attempt){
  const expected=plan(c,c.target);
  const anchors=attempt.events.filter(n=>n.kind==='anchor');
  const lock=anchors.length===BEATS+1&&attempt.duration===expected.duration&&
    anchors.every((a,i)=>a.beat===i&&Math.abs(a.at-expected.anchors[i])<1e-8)&&
    attempt.anchors.length===BEATS+1&&attempt.anchors.every((a,i)=>Math.abs(a-expected.anchors[i])<1e-8);
  const offsets=attempt.events.filter(n=>n.kind==='offbeat');
  const results=Array.from({length:BEATS},(_,i)=>{
    const hits=offsets.filter(n=>n.beat===i);
    const input=hits.length===1?phase((hits[0].at-expected.anchors[i])/expected.beat):null;
    const delta=input!==null?input-c.target[i]:null;
    return {input,delta,correct:delta!==null&&Math.abs(delta)<=TOLERANCE+1e-9};
  });
  const hits=results.filter(r=>r.correct).length;
  return {results,hits,lock,passed:lock&&offsets.length===BEATS&&hits===BEATS};
}
