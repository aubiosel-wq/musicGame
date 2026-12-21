import { COMMITMENT_CASES, COMMITMENT_LOOKAHEAD, LAYERS, ZONES, beat, barPlan, barTime, hz, planCommitmentRequest, profile, quantizedBar, snapshotPolicy } from './adaptive-score-model.js';

const voice={
  pulse:{clock:'sine',level:.117,attack:.006},
  bass:{clock:'triangle',level:.105,attack:.027},
  bells:{clock:'sine',level:.093,attack:.012},
  edge:{clock:'triangle',level:.069,attack:.008},
};
const LOOKAHEAD=.14, MAX_BARS=22;

export function launchJourney(audio,brief,policy,mode,{onFrame=()=>{},onEnd=()=>{}}={}){
  const controls=snapshotPolicy(policy);
  const advanced=brief===COMMITMENT_CASES.cancel||brief===COMMITMENT_CASES.lock;
  const horizon=advanced?COMMITMENT_LOOKAHEAD:LOOKAHEAD;
  const sec=beat(brief),barLength=4*sec,anchor=audio.currentTime+.17;
  const initialZone=ZONES.find(({state})=>state===brief.initial).id;
  const master=audio.createGain();master.gain.value=.70;master.connect(audio.destination);
  let next=0,rendered=null,pending=null,closed=false,timer,zone=initialZone;
  const timeline=[],changes=[],requests=[],sources=new Set();
  let stopped=null;
  function sound(layer,note,time,output){
    const style=voice[layer],osc=audio.createOscillator(),env=audio.createGain();
    const duration=note.dur*sec;
    osc.type=style.clock;osc.frequency.value=hz(note.note);
    env.gain.setValueAtTime(.0001,time);
    env.gain.exponentialRampToValueAtTime(style.level,time+style.attack);
    env.gain.exponentialRampToValueAtTime(style.level*.51,time+duration*.53);
    env.gain.exponentialRampToValueAtTime(.0001,time+duration);
    osc.connect(env).connect(output);osc.start(time);osc.stop(time+duration+.024);sources.add(osc);
    osc.addEventListener('ended',()=>{osc.disconnect();env.disconnect();sources.delete(osc);},{once:true});
  }
  function emit(layer,notes,at,from,to,cross){
    if((!from&&!to)||(!to&&!cross))return;
    const bus=audio.createGain();bus.connect(master);
    bus.gain.setValueAtTime(cross?Number(from):Number(to),at);
    if(cross)bus.gain.linearRampToValueAtTime(Number(to),at+cross);
    for(const note of notes)sound(layer,note,at+note.at*sec,bus);
    // A layer bus cannot carry notes past its own bar (all motifs are defined within one bar).
    const life=Math.max(0,at+barLength+.11-audio.currentTime);
    setTimeout(()=>bus.disconnect(),life*1000);
  }
  function prepare(index){
    const at=barTime(anchor,index,barLength),requested=pending?.bar===index?pending:null;
    if(requested){pending=null;zone=requested.zone;}
    const state=requested?.state??rendered?.state??brief.initial;
    const config=profile(controls,state,mode,brief.initial);
    const different=Boolean(rendered&&rendered.config.section!==config.section);
    const sectionBar=!rendered||different?0:rendered.sectionBar+1;
    const incoming=barPlan(brief,config.section,sectionBar);
    const outgoing=different?barPlan(brief,rendered.config.section,rendered.sectionBar+1):null;
    const fade=rendered&&requested?controls.fade*sec:0;
    for(const {id} of LAYERS){
      const from=rendered?.config.layers[id]??config.layers[id],to=config.layers[id];
      if(different&&id!=='pulse'){
        if(fade)emit(id,outgoing[id],at,from,false,fade);
        emit(id,incoming[id],at,false,to,fade);
      }else emit(id,incoming[id],at,from,to,from===to?0:fade);
    }
    const frame={bar:index,at,state,zone,config,sectionBar};
    timeline.push(frame);rendered=frame;
    if(requested)changes.push({state,bar:index,at,zone,section:config.section,fadeSec:fade,
      ...(advanced?{scheduledAt:audio.currentTime}:{})});
  }
  const committedAt=(now)=>changes.at(-1)?.at>now?{...changes.at(-1)}:null;
  function advancedRecord(through){
    const reached=timeline.filter(({at})=>at<=through);
    return {anchor,brief,policy:snapshotPolicy(controls),mode,through,
      log:changes.filter(({at})=>at<=through).map(row=>({...row})),
      bars:reached.map(({bar,at,state,zone,config})=>({bar,at,state,zone,section:config.section})),
      committed:committedAt(through),pending:pending?{...pending}:null,requests:[...requests]};
  }
  function record(){
    if(advanced)return stopped??advancedRecord(audio.currentTime);
    return {anchor,brief,policy:controls,mode,log:changes.filter(({at})=>at<=audio.currentTime+1e-5)};
  }
  function stop(){
    if(closed)return record();
    const result=record();closed=true;
    if(advanced)stopped=result;
    clearInterval(timer);
    const now=audio.currentTime;
    master.gain.cancelScheduledValues(now);master.gain.setTargetAtTime(0,now,.016);
    for(const osc of sources){try{osc.stop(now+.07);}catch{/* ended */}}
    setTimeout(()=>master.disconnect(),128);
    return result;
  }
  function tick(publish=true){
    if(closed)return;
    if(audio.currentTime>anchor+MAX_BARS*barLength){onEnd(stop(),'limit');return;}
    // If the host stalls past a bar's render deadline, stop rather than
    // starting overdue notes at once and falsely preserving the written phase.
    if(next<MAX_BARS&&barTime(anchor,next,barLength)<audio.currentTime-.025){
      onEnd(stop(),'late');return;
    }
    while(next<MAX_BARS&&barTime(anchor,next,barLength)<=audio.currentTime+horizon)prepare(next++);
    if(!publish)return;
    if(advanced){
      const evidence=record();
      const last=timeline[evidence.bars.length-1]??null;
      const progress=last?Math.max(0,(evidence.through-last.at)/sec):0;
      const queued=evidence.pending?.zone??evidence.committed?.zone??null;
      onFrame({...evidence,last: last?{...last,config:{...last.config,layers:{...last.config.layers}}}:null,
        queued,progress,zone:last?.zone??initialZone});
      return;
    }
    const last=timeline.filter(({at})=>at<=audio.currentTime).at(-1);
    const progress=last?Math.max(0,(audio.currentTime-last.at)/sec):0;
    const queued=pending?.zone??(rendered?.at>audio.currentTime&&last?.zone!==rendered.zone?rendered.zone:null);
    onFrame({last,queued,progress,log:record().log,zone:last?.zone??zone});
  }
  function visit(id){
    if(closed)return null;
    const place=ZONES.find(({id:choice})=>choice===id);
    if(!place)return null;
    if(advanced){
      // First settle anything already within the committed Web Audio horizon.
      // A fresh input may only edit the remaining unscheduled choice.
      tick(false);
      if(closed)return null;
      const now=audio.currentTime;
      const outcome=planCommitmentRequest({place,now,anchor,barLength,next,
        currentState:rendered?.state??brief.initial,pending,committed:committedAt(now),limit:MAX_BARS});
      pending=outcome.pending;
      requests.push(outcome.action);
      tick();
      return outcome.action;
    }
    if(place.state===(rendered?.state??brief.initial)){
      pending=null;zone=place.id;
      if(rendered)rendered.zone=place.id;
      tick();
      return {kind:'same',zone:id,state:place.state};
    }
    const bar=quantizedBar(anchor,audio.currentTime+.018,barLength,Math.max(1,next));
    if(bar>=MAX_BARS)return {kind:'complete',zone:id};
    const replacing=pending!==null;
    pending={bar,state:place.state,zone:place.id};
    tick();
    return {kind:'queued',bar,state:place.state,zone:place.id,replacing};
  }
  timer=setInterval(tick,31);
  tick();
  return {visit,stop,record};
}
