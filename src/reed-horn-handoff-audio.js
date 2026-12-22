// Synthetic, unlabeled in timbre: preserve the written/sounding comparison,
// not a claim to record either real instrument. Plans use a 48 kHz timebase.
export function scheduleReedHornAudio(context, target, plan, at) {
  if (plan?.rate !== 48000 || !Number.isSafeInteger(plan.frames) || plan.frames <= 0 ||
    !Number.isFinite(at) || at < 0 || !Array.isArray(plan.notes) ||
    !plan.notes.every(note => Number.isInteger(note.midi) && note.midi >= 0 && note.midi <= 127 &&
      Number.isSafeInteger(note.start) && Number.isSafeInteger(note.end) &&
      note.start >= 0 && note.end > note.start && note.end <= plan.frames)) {
    throw new RangeError('Bad reed change preview plan');
  }
  const sources=[],gains=[];
  let stopped=false;
  function stop() {
    if(stopped)return;
    stopped=true;
    for(const node of sources){
      try{node.stop();}catch{/* It may have naturally ended. */}
      node.disconnect();
    }
    for(const node of gains)node.disconnect();
  }
  try {
    for(const note of plan.notes){
      const on=at+note.start/plan.rate,off=at+note.end/plan.rate;
      const edge=Math.min(.008,(off-on)/4);
      const osc=context.createOscillator(), gain=context.createGain();
      sources.push(osc);gains.push(gain);
      osc.type='sine';
      osc.frequency.value=440*2**((note.midi-69)/12);
      gain.gain.setValueAtTime(0,on);
      gain.gain.linearRampToValueAtTime(.12,on+edge);
      gain.gain.setValueAtTime(.12,off-edge);
      gain.gain.linearRampToValueAtTime(0,off);
      osc.connect(gain);
      gain.connect(target);
      osc.start(on);
      osc.stop(off);
    }
  } catch(error){stop();throw error;}
  return {sources,gains,stop,endTime:at+plan.frames/plan.rate};
}
