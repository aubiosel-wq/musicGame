// Original straight B-flat tenor-trombone exercise, two concert-pitch clefs.
const F=Object.freeze;
const CLEFS=F({
  bass:F({base:18,anchorStep:6,anchorMidi:53,label:'低音谱号'}),
  tenor:F({base:22,anchorStep:6,anchorMidi:60,label:'次中音谱号'}),
});
const STAFF_RANGE=F({min:-2,max:12});
const ALTERS=F([-1,0,1]);
const POSITIONS=F([1,2,3,4,5,6,7]);
const PARTIALS=F([4,5,6]);
const CLOSED=F({4:58,5:62,6:65});
const LETTERS='CDEFGAB';
const PITCH_CLASS=F([0,2,4,5,7,9,11]);
const JOINS=F(['tie','attack']);
const SCOPES=F(['reference','written','instrument']);
const SLOT_KEYS=['staff','alter','position','partial'];
const HORN=F({wave:'triangle',gain:.12,attackMs:8,releaseMs:20});
const KEYS=F({wave:'sine',gain:.075,attackMs:5,releaseMs:25});
const freq=n=>440*2**((n-69)/12);
const range=(n,min,max)=>Number.isInteger(n)&&min<=n&&n<=max;
const optional=(v,fn)=>v===null||fn(v);
const exact=(v,keys)=>v!==null&&typeof v==='object'&&
  [Object.prototype,null].includes(Object.getPrototypeOf(v))&&
  Reflect.ownKeys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));

function diatonicPitch(diatonic,alter) {
  const letter=LETTERS[diatonic%7], octave=Math.floor(diatonic/7);
  const midi=(octave+1)*12+PITCH_CLASS[diatonic%7]+alter;
  return F({diatonic,letter,octave,alter,midi,name:letter+(alter===-1?'♭':alter===1?'♯':'')+octave});
}

export function pitchAt(clef,staff,alter=0) {
  if(typeof clef!=='string'||!Object.hasOwn(CLEFS,clef)||
     !range(staff,STAFF_RANGE.min,STAFF_RANGE.max)||!ALTERS.includes(alter))return null;
  return diatonicPitch(CLEFS[clef].base+staff,alter);
}

export function slidePitch(position,partial) {
  return POSITIONS.includes(position)&&PARTIALS.includes(partial)?CLOSED[partial]-(position-1):null;
}

function study(id,title,meter,tickMs,seamTick,endTick,diatonic,sourceJoin,clefs,context,piano) {
  const notes=F(context.map(([clef,staff,atTick,endTick],i)=>F({
    id:'context-'+(i+1),clef,staff,alter:0,atTick,endTick,midi:pitchAt(clef,staff,0).midi,
  })));
  return F({
    id,title,meter,tickMs,seamTick,durationMs:endTick*tickMs,sourceJoin,target:diatonicPitch(diatonic,0),
    slots:F([F({id:'before',clef:clefs[0],atTick:seamTick-2,endTick:seamTick}),
      F({id:'after',clef:clefs[1],atTick:seamTick,endTick:seamTick+2})]),
    context:notes,piano:F(piano.map(([atTick,endTick,midi],i)=>F({id:'piano-'+(i+1),atTick,endTick,midi}))),
  });
}
const STUDIES=F({
  guide:study('guide','换谱号，声音保持','4/4',240,8,14,29,'tie',['bass','tenor'],
    [['bass',8,2,4],['tenor',9,10,12]],[[0,2,50],[12,14,57]]),
  transfer:study('transfer','回到低音谱号，另有起音','3/4',275,6,12,28,'attack',['tenor','bass'],
    [['tenor',8,0,2],['bass',7,8,10]],[[2,3,55],[10,12,60]]),
});
const item=id=>typeof id==='string'&&Object.hasOwn(STUDIES,id)?STUDIES[id]:null;
const staffOK=v=>optional(v,n=>range(n,STAFF_RANGE.min,STAFF_RANGE.max));
const alterOK=v=>optional(v,n=>ALTERS.includes(n));
const positionOK=v=>optional(v,n=>POSITIONS.includes(n));
const partialOK=v=>optional(v,n=>PARTIALS.includes(n));
const joinOK=v=>optional(v,n=>JOINS.includes(n));
const rowOK=r=>exact(r,SLOT_KEYS)&&staffOK(r.staff)&&alterOK(r.alter)&&positionOK(r.position)&&partialOK(r.partial);
const valid=d=>exact(d,['slots','join'])&&joinOK(d.join)&&Array.isArray(d.slots)&&d.slots.length===2&&
  Reflect.ownKeys(d.slots).length===3&&rowOK(d.slots[0])&&rowOK(d.slots[1]);
const seal=d=>F({join:d.join,slots:F(d.slots.map(r=>F(Object.fromEntries(SLOT_KEYS.map(k=>[k,r[k]])))))});

export function getStudy(id) {
  const s=item(id);
  if(!s)return null;
  const {title,meter,tickMs,seamTick,durationMs,sourceJoin,slots,context}=s;
  return F({id,title,meter,tickMs,seamTick,durationMs,sourceJoin,slots,context,referenceMidi:s.target.midi,
    clefs:CLEFS,staffRange:STAFF_RANGE,alterations:ALTERS,positions:POSITIONS,partials:PARTIALS});
}

export function emptyDraft(id) {
  const blank=Object.fromEntries(SLOT_KEYS.map(k=>[k,null]));
  return item(id)?seal({join:null,slots:[blank,blank]}):null;
}

export function update(id,draft,action) {
  if(!item(id)||!valid(draft))return null;
  if(exact(action,['type','value'])&&action.type==='join'&&joinOK(action.value))return seal({...draft,join:action.value});
  let fields;
  if(exact(action,['type','slot','staff','alter'])&&action.type==='staff'&&staffOK(action.staff)&&alterOK(action.alter)){
    fields={staff:action.staff,alter:action.alter};
  }else if(exact(action,['type','slot','position','partial'])&&action.type==='slide'&&positionOK(action.position)&&partialOK(action.partial)){
    fields={position:action.position,partial:action.partial};
  }else return null;
  if(![0,1].includes(action.slot))return null;
  return seal({...draft,slots:draft.slots.map((r,i)=>i===action.slot?{...r,...fields}:r)});
}
const pitches=(s,draft)=>draft.slots.map((r,i)=>r.staff===null||r.alter===null?null:pitchAt(s.slots[i].clef,r.staff,r.alter));
const setups=draft=>draft.slots.map(r=>slidePitch(r.position,r.partial));
function sameSetting(draft) {
  const [a,b]=draft.slots;
  return a.position!==null&&a.partial!==null&&a.position===b.position&&a.partial===b.partial;
}
function sameSpelling(a,b) {
  return a!==null&&b!==null&&a.diatonic===b.diatonic&&a.alter===b.alter;
}

export function grade(id,draft) {
  const s=item(id);
  if(!s||!valid(draft))return null;
  const written=pitches(s,draft), instrument=setups(draft);
  const slots=F(s.slots.map((_,i)=>F({
    writtenPitch:written[i]?.midi===s.target.midi,
    notation:sameSpelling(written[i],s.target),
    instrumentPitch:instrument[i]===s.target.midi,
  })));
  const every=k=>slots.every(r=>r[k]);
  const complete=draft.join!==null&&draft.slots.every(r=>SLOT_KEYS.every(k=>r[k]!==null));
  const axes={complete,writtenPitch:every('writtenPitch'),notation:every('notation'),
    instrumentPitch:every('instrumentPitch'),stable:sameSetting(draft),join:draft.join===s.sourceJoin};
  return F({...axes,slots,passed:Object.values(axes).every(Boolean)});
}

function event(s,id,role,atTick,endTick,midi) {
  const startMs=atTick*s.tickMs,endMs=endTick*s.tickMs;
  return F({id,role,atTick,endTick,startMs,endMs,durationMs:endMs-startMs,midi,hz:freq(midi),
    ...(role==='piano'?KEYS:HORN)});
}

export function auditionPlan(id,draft=null,scope='reference') {
  const s=item(id);
  if(!s||!SCOPES.includes(scope)||(scope!=='reference'&&!valid(draft)))return null;
  const w=scope==='written'?pitches(s,draft):null;
  const midi=scope==='reference'?[s.target.midi,s.target.midi]:scope==='written'?w.map(n=>n?.midi??null):setups(draft);
  const join=scope==='reference'?s.sourceJoin:draft.join;
  const [a,b]=s.slots;
  const compatible=scope==='reference'||(scope==='written'?sameSpelling(...w):sameSetting(draft));
  const joined=join==='tie'&&compatible;
  const state=join===null?'pending':joined?'tie':join==='attack'?'attack':'invalid-tie';
  const centerEvent=(name,at,end,n,slots)=>F({...event(s,name,scope,at,end,n),slots:F(slots)});
  const center=joined?[centerEvent('seam-hold',a.atTick,b.endTick,midi[0],[0,1])]:
    s.slots.flatMap((slot,i)=>midi[i]===null?[]:[centerEvent('seam-'+slot.id,slot.atTick,slot.endTick,midi[i],[i])]);
  const endpoints=F(s.slots.map(({clef},slot)=>F({
    slot,clef,midi:midi[slot],staff:scope==='written'?draft.slots[slot].staff:null,
    alter:scope==='written'?draft.slots[slot].alter:null,
    position:scope==='instrument'?draft.slots[slot].position:null,
    partial:scope==='instrument'?draft.slots[slot].partial:null,
  })));
  const shared=[...s.context.map(n=>event(s,n.id,'context',n.atTick,n.endTick,n.midi)),
    ...s.piano.map(n=>event(s,n.id,'piano',n.atTick,n.endTick,n.midi))];
  const events=F([...shared,...center].sort((x,y)=>x.startMs-y.startMs||x.id.localeCompare(y.id)));
  return F({id,scope,seamMs:s.seamTick*s.tickMs,durationMs:s.durationMs,state,joined,endpoints,events});
}
