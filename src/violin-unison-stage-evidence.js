// Current visual accompaniment to the *scoped* playable plan. No score, grading,
// expected carrier, wall clock, oscillator state or hardware latency is inferred.
export const UNISON_ATTACK_PULSE_MS=105;
const CHAIRS=['p1','p2','p3','p4'];
const AUDIBLE_PHASES=['pre','unis','tail'];
const AUDIBLE_VOICES=['reference','violin'];
const PLAN_LIMIT=40; // Same upper bound as the real room audio input.

const blank=player=>({player,eventId:null,active:false,attack:false,heldAcross:false,state:'idle'});

export function deriveViolinUnisonStageEvidence(events,playMs,seamMs){
 const rows=CHAIRS.map(blank);
 if(!Array.isArray(events)||events.length>PLAN_LIMIT||!Number.isFinite(playMs)||playMs<0)return rows;
 const ambiguous=new Set();
 for(const event of events){
  if(!event||!AUDIBLE_PHASES.includes(event.phase)||!AUDIBLE_VOICES.includes(event.voice)||
   typeof event.id!=='string'||event.id.length===0||event.id.length>80||
   typeof event.tiedAcross!=='boolean')continue;
  const index=CHAIRS.indexOf(event.player);
  if(index<0||ambiguous.has(index)||event.desk!==Math.floor(index/2)+1||
   !Number.isInteger(event.midi)||event.midi<52||event.midi>88)continue;
  const {atMs,durationMs}=event;
  if(!Number.isFinite(atMs)||atMs<0||!Number.isFinite(durationMs)||durationMs<=0)continue;
  const end=atMs+durationMs;
  // RenderGraph stops its oscillator at off. An adjacent onset on the same chair
  // replaces the previous event at the shared instant, never a double lamp.
  if(!Number.isFinite(end)||!(end>atMs)||playMs<atMs||playMs>=end)continue;
  if(rows[index].active){
   // The audio player rejects overlapping parts on one chair; don't fabricate
   // "current note" identity from ambiguous non-playable input.
   rows[index]=blank(event.player);ambiguous.add(index);continue;
  }
  const heldAcross=event.tiedAcross&&Number.isFinite(seamMs)&&atMs<seamMs&&seamMs<end&&playMs>=seamMs;
  const attack=!heldAcross&&playMs-atMs<UNISON_ATTACK_PULSE_MS;
  rows[index]={player:event.player,eventId:event.id,active:true,attack,heldAcross,
   state:heldAcross?'held':attack?'attack':'sustain'};
 }
 return rows;
}
