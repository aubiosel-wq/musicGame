// The same authored score is played for audio and assisted paths. A note is a single
// gate even if it crosses a beat or bar; same-pitch rearticulations are separate events.
const timbres=Object.freeze({
  bass:[.84,.12,.04],
  inner:[.80,.16,.04],
  alto:[.80,.16,.04],
  tenor:[.80,.16,.04],
  soprano:[.78,.16,.06],
});
const sides={bass:-.18,inner:0,alto:0,tenor:0,soprano:.18};

export function renderCadence(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
  if(!Number.isFinite(origin)||origin<0||!Number.isFinite(plan?.seconds)||plan.seconds<.04||plan.seconds>40||
    !Array.isArray(plan.events)||!plan.events.length||plan.events.length>256)throw new TypeError('Invalid cadence plan');
  const edges=[];
  for(const e of plan.events){
    if(!e||!Object.hasOwn(timbres,e.role)||!Number.isFinite(e.start)||!Number.isFinite(e.end)||
      e.start<0||e.end-e.start<.026||e.end>plan.seconds+1e-6||
      !Number.isFinite(e.hz)||e.hz<32||e.hz>1600||!Number.isFinite(e.gain)||e.gain<=0||e.gain>.29)
      throw new RangeError('Invalid cadence event');
    edges.push([e.start,e.gain],[e.end,-e.gain]);
  }
  edges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);let peak=0;
  for(const point of edges){peak+=point[1];if(peak>.76)throw new RangeError('Cadence mix too loud');}
  const bus=ctx.createGain(),tracks=new Map(),sources=new Set();
  bus.gain.value=.82;bus.connect(target);
  let released=false;
  function detach(entry){if(!sources.delete(entry))return;entry.osc.disconnect();entry.amp.disconnect();}
  function release(cut=false){
    if(released)return;
    released=true;
    for(const entry of sources){if(cut)try{entry.osc.stop();}catch{}detach(entry);}
    for(const track of tracks.values())track.disconnect();
    bus.disconnect();
  }
  try{
    for(const {role:line,hz,start,end,gain} of plan.events){
      if(!tracks.has(line)){
        const track=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():ctx.createGain();
        if(track.pan)track.pan.value=sides[line];
        track.connect(bus);tracks.set(line,track);
      }
      const a=origin+start,b=origin+end,d=b-a;
      for(const [i,weight] of timbres[line].entries()){
        const osc=ctx.createOscillator(),amp=ctx.createGain(),entry={osc,amp};
        osc.type='sine';osc.frequency.setValueAtTime(hz*(i+1),a);
        const p=amp.gain,volume=gain*weight;
        p.setValueAtTime(0,a);p.linearRampToValueAtTime(volume,a+Math.min(.018,d*.15));
        p.setValueAtTime(volume*.79,b-Math.min(.034,d*.24));p.linearRampToValueAtTime(0,b);
        osc.connect(amp).connect(tracks.get(line));sources.add(entry);
        osc.addEventListener('ended',()=>detach(entry),{once:true});
        osc.start(a);osc.stop(b+.001);
      }
    }
  }catch(error){release(true);throw error;}
  return {end:origin+plan.seconds,release};
}

export function cadenceAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
  let context,active,version=0;
  function stop(){
    version++;
    if(active){clearTimeout(active.timer);active.graph.release(true);active=undefined;}
  }
  async function play(plan,callback){
    stop();const token=version;
    if(!context||context.state==='closed'){
      const own=context=factory();
      own.addEventListener?.('statechange',()=>{
        if(context===own&&own.state!=='running')active?.interrupt();
      });
    }
    if(context.state!=='running')await context.resume();
    if(version!==token)return false;
    if(context.state!=='running')throw Error('Cadence audio unavailable');
    const graph=renderCadence(context,plan,context.currentTime+.055),run={graph,timer:0,interrupt:null};
    active=run;
    function finish(completed){
      if(active!==run||version!==token)return;
      clearTimeout(run.timer);active=undefined;graph.release(!completed);callback?.({completed});
    }
    run.interrupt=()=>finish(false);
    function check(){
      if(active!==run||version!==token)return;
      const ms=(graph.end-context.currentTime)*1000;
      if(context.state!=='running')finish(false);
      else if(ms<=0)finish(true);
      else run.timer=setTimeout(check,Math.max(8,ms+4));
    }
    run.timer=setTimeout(check,Math.ceil(plan.seconds*1000)+65);
    return true;
  }
  return {play,stop};
}
