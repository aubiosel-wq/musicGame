// Original, abstract vowel markers and a seeded local release pulse. Not speech,
// singing, a microphone input, or audio sampled from a person. Early context
// beeps are separate from the fixed piano; they are not spoken words.
export const ITALIAN_LINK_VOWEL_HARMONICS=Object.freeze([1,2,3,4,5,6]);
const vowelColor={
 a:[1,.38,.89,.61,.29,.20],
 o:[1,.72,.27,.12,.095,.052],
 u:[1,.29,.54,.13,.047,.031],
 e:[1,.40,.72,.93,.42,.26], // nominal open-e timing color, not a pronunciation sample
};
const hz=m=>440*2**((m-69)/12);
function burst(ctx,ms){
 const n=Math.max(3,Math.round(ctx.sampleRate*ms/1000)),b=ctx.createBuffer(1,n,ctx.sampleRate),v=b.getChannelData(0);
 let rng=0x6ec32d9b,low=0;
 for(let i=0;i<n;i++){
  rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;
  const s=(rng>>>0)/2147483648-1,u=i/(n-1);
  low=.78*low+.22*s;
  v[i]=(s-low)*Math.min(1,u*8)*Math.exp(-4.1*u)*(1-u)**2*.47;
 }
 v[0]=v[n-1]=0;return b;
}
export function italianLinkEventKind(e){
 if(e?.voice==='context')return 'context';
 const type=e?.kind??e?.voice;
 return type==='burst'||type==='release'?'burst':type==='piano'||type==='beat'?'piano':
  type==='vowel'||typeof e?.vowel==='string'?'vowel':null;
}
export function renderItalianPhraseLink(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
 const duration=plan?.durationMs,events=plan?.events;
 if(!Number.isFinite(origin)||origin<0||!Number.isFinite(duration)||duration<200||duration>10000||
    !Array.isArray(events)||!events.length||events.length>36)throw new TypeError('Invalid diction timeline');
 for(const e of events){
  const kind=italianLinkEventKind(e);
  if(!kind||!Number.isFinite(e.atMs)||!Number.isFinite(e.durationMs)||e.atMs<0||e.durationMs<6||e.atMs+e.durationMs>duration||
   (kind==='burst'?e.durationMs>80:!Number.isInteger(e.midi)||e.midi<45||e.midi>95)||
   (kind==='vowel'&&!Object.hasOwn(vowelColor,e.vowel)))throw new RangeError('Invalid diction event');
 }
 const out=ctx.createGain();out.gain.value=.73;out.connect(target);
 const lanes=new Map(),nodes=new Set();let released=false;
 function lane(kind){
  if(!lanes.has(kind)){
   const pan=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():ctx.createGain();
   if(pan.pan)pan.pan.value={vowel:-.18,burst:-.18,piano:.36,context:-.48}[kind];
   pan.connect(out);lanes.set(kind,pan);
  }
  return lanes.get(kind);
 }
 function detach(row){if(!nodes.delete(row))return;row.node.disconnect();row.env?.disconnect();}
 function keep(node,env){
  const row={node,env};nodes.add(row);node.addEventListener('ended',()=>detach(row),{once:true});
 }
 function release(cut=false){
  if(released)return;released=true;
  for(const row of nodes){if(cut)try{row.node.stop();}catch{}detach(row);}
  for(const p of lanes.values())p.disconnect();out.disconnect();
 }
 const pulses=new Map();
 try{
  for(const ev of events){
   const kind=italianLinkEventKind(ev),on=origin+ev.atMs/1000,off=on+ev.durationMs/1000;
   if(kind==='burst'){
    if(!pulses.has(ev.durationMs))pulses.set(ev.durationMs,burst(ctx,ev.durationMs));
    const source=ctx.createBufferSource();source.buffer=pulses.get(ev.durationMs);source.connect(lane(kind));
    keep(source,null);source.start(on);source.stop(off);continue;
   }
   const ratios=kind==='vowel'?ITALIAN_LINK_VOWEL_HARMONICS:kind==='context'?[1,2]:[1,2,3],weights=kind==='vowel'?vowelColor[ev.vowel]:kind==='context'?[1,.23]:[1,.38,.18];
   const span=off-on,head=Math.min(kind==='vowel'?.008:.004,span*.18),tail=Math.min(kind==='vowel'?.010:.023,span*.2);
   for(const [i,ratio] of ratios.entries()){
    const osc=ctx.createOscillator(),env=ctx.createGain(),g=env.gain,peak=weights[i]*(kind==='vowel'?.103:kind==='context'?.083:.092);
    osc.type='sine';osc.frequency.setValueAtTime(hz(ev.midi)*ratio,on);
    g.setValueAtTime(0,on);g.linearRampToValueAtTime(peak,on+head);
    g.exponentialRampToValueAtTime(peak*Math.exp(-(kind==='vowel'?.13:3.2)*span),off-tail);
    g.linearRampToValueAtTime(0,off);osc.connect(env).connect(lane(kind));
    keep(osc,env);osc.start(on);osc.stop(off);
   }
  }
 }catch(error){release(true);throw error;}
 return {end:origin+duration/1000,release};
}
export function createItalianPhraseLinkAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let context,active=null,version=0;
 function stop(){
  version++;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}
 }
 async function play(plan,done){
  stop();const token=version;
  if(!context||context.state==='closed'){
   const created=context=factory();
   created.addEventListener?.('statechange',()=>{if(context===created&&created.state!=='running')active?.interrupt();});
  }
  if(context.state!=='running')await context.resume();
  if(token!==version)return null;
  if(context.state!=='running')throw Error('Diction audio unavailable');
  const origin=context.currentTime+.055,graph=renderItalianPhraseLink(context,plan,origin),run={graph,timer:0,interrupt:null};active=run;
  function finish(completed){
   if(active!==run||version!==token)return;
   clearTimeout(run.timer);active=null;graph.release(!completed);done?.({completed});
  }
  run.interrupt=()=>finish(false);
  const now=()=>active===run&&context.state==='running'?(context.currentTime-origin)*1000:null;
  const poll=()=>{
   if(active!==run||version!==token)return;
   if(context.state!=='running'){finish(false);return;}
   const left=(graph.end-context.currentTime)*1000;
   if(left<=0)finish(true);else run.timer=setTimeout(poll,Math.max(10,left+4));
  };
  poll();return {now};
 }
 return {play,stop};
}
