// Timing marks are abstract synthesis, never generated words or voices.
const sections=new Set(['a','b','cue']),scopes=new Set(['all','a','b','a-next','b-next']);
function audioEvent(e,p) {
 if(!e||!sections.has(e.section)||!Number.isFinite(e.startMs)||!Number.isFinite(e.endMs)
   ||e.startMs<0||e.startMs>=e.endMs||e.endMs>p.durationMs||!Number.isFinite(e.gain)||e.gain<=0||e.gain>.25
   ||!Number.isFinite(e.pan)||Math.abs(e.pan)>1)return false;
 if(p.scope!=='all'&&(!(p.scope===e.section||p.scope===e.section+'-next')&&(e.section!=='cue'||!p.scope.endsWith('-next'))))return false;
 if(e.role==='release-marker')return e.section!=='cue'&&e.wave==='noise'&&e.midi===null&&e.hz===null&&e.endMs-e.startMs===18;
 if(!Number.isFinite(e.hz)||e.hz<20||e.hz>12000)return false;
 return (e.role==='vowel-tone'&&e.section!=='cue'&&e.wave==='triangle')||
  (e.role==='next-entry'&&e.section==='cue'&&e.wave==='sine');
}
function usable(p) {
 return scopes.has(p?.scope)&&Number.isFinite(p.durationMs)&&p.durationMs>0&&p.durationMs<15000
  &&Array.isArray(p.events)&&p.events.length>0&&p.events.length<=40&&Array.from(p.events).every(e=>audioEvent(e,p));
}
export function createChoirReleaseTransport({interrupted=()=>{},audio=()=>globalThis.AudioContext??globalThis.webkitAudioContext}={}) {
 let context,active=null,epoch=0;
 const markers=new WeakMap();
 function miniMarker(c) {
  if(markers.has(c))return markers.get(c);
  const rate=c.sampleRate,frames=Math.max(1,Math.round(rate*.018)),b=c.createBuffer(1,frames,rate);
  const a=b.getChannelData(0);
  let state=5973783;
  for(let i=0;i<frames;i++){
   state=(Math.imul(state,1664525)+1013904223)>>>0;
   a[i]=(state/2147483648-1)*.62;
  }
  markers.set(c,b);return b;
 }
 function stop(){
  epoch++;
  const r=active;active=null;
  if(!r)return;
  try{r.output.disconnect();}catch{/* already detached */}
  for(const o of r.nodes)try{o.stop();}catch{/* ended */}
 }
 async function start(p,owns=()=>true){
  stop();const rev=epoch;
  if(!usable(p)||!owns())return null;
  if(!context||context.state==='closed'){
   const Audio=audio();if(typeof Audio!=='function')throw Error('Audio unavailable');
   const c=new Audio({latencyHint:'interactive'});context=c;
   c.addEventListener('statechange',()=>{if(c===context&&active&&c.state!=='running'){stop();interrupted();}});
  }
  const c=context;if(c.state!=='running')await c.resume();
  if(epoch!==rev||c!==context||!owns())return null;
  if(c.state!=='running')throw Error('Audio unavailable');
  const output=c.createGain();output.gain.value=.8;output.connect(c.destination);
  const r=active={output,nodes:[],origin:c.currentTime+.1};
  try {
   for(const e of p.events){
    const transient=e.role==='release-marker',o=transient?c.createBufferSource():c.createOscillator(),g=c.createGain();
    r.nodes.push(o);
    if(transient)o.buffer=miniMarker(c);
    else{o.type=e.wave;o.frequency.value=e.hz;}
    const t=r.origin+e.startMs/1000,end=r.origin+e.endMs/1000,d=end-t;
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(e.gain,t+Math.min(transient ? .001 : .009,d*.22));
    g.gain.setValueAtTime(e.gain,end-Math.min(transient ? .006 : .019,d*.28));
    g.gain.linearRampToValueAtTime(0,end);
    o.connect(g);const pan=c.createStereoPanner?.();
    if(pan){pan.pan.value=e.pan;g.connect(pan).connect(output);}else g.connect(output);
    o.start(t);o.stop(end);
   }
   return {elapsedMs:()=>active===r&&c.state==='running'?(c.currentTime-r.origin)*1000:null};
  }catch(error){if(active===r)stop();throw error;}
 }
 return {start,stop};
}
