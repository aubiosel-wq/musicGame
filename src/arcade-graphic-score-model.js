// Original bounded graphic-score grammar. No historic score or media is reproduced.
const WIDTH = 12;
const TICK_MS = 200;
const DURATION_MS = WIDTH * TICK_MS;
const VERSIONS = Object.freeze(['a', 'b']);
const DIRECTIONS = Object.freeze(['west-east', 'east-west']);
const CAMERA_SIDES = Object.freeze(['west', 'east']);
const PITCH_RANGE = Object.freeze({min:36,max:84});
const NOTE_KEYS = ['startTick', 'endTick', 'midi'];

const plate = (id,label,kind,xWest,xEast,depth,height,allowedMidi,wave,gain,pan) =>
  Object.freeze({id,label,kind,xWest,xEast,depth,height,allowedMidi:Object.freeze(allowedMidi),wave,gain,pan});
const P = plate('p','铜环','ring',1,5,-.66,.40,[48,52],'triangle',.11,-.30);
const Q = plate('q','瓷滴','drop',4,6,.54,.78,[67,71],'sine',.08,.28);
const R = plate('r','木片','grain',8,11,-.17,.56,[57,60],'triangle',.09,-.05);
const S = plate('s','玻弧','arc',6,7,.91,.35,[74,76],'sine',.06,.05);

const studies = Object.freeze({
  guide:Object.freeze({title:'沿西缘起读',authorDirection:'west-east',plates:Object.freeze([P,Q,R])}),
  transfer:Object.freeze({title:'从东缘再写',authorDirection:'east-west',plates:Object.freeze([P,Q,R,S])}),
});
const study = id => typeof id === 'string' && Object.hasOwn(studies,id) ? studies[id] : null;
const range = (value,min,max) => Number.isInteger(value) && min <= value && value <= max;
const optional = (value,check) => value === null || check(value);
const exact = (value, keys) => value !== null && typeof value === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(value)) &&
  Reflect.ownKeys(value).length === keys.length && keys.every(key=>Object.hasOwn(value,key));
const plateIds = source => source.plates.map(p=>p.id);
const directionOK = value => optional(value,v=>DIRECTIONS.includes(v));
const eventOK = value => exact(value,NOTE_KEYS) &&
  optional(value.startTick,n=>range(n,0,WIDTH-1)) && optional(value.endTick,n=>range(n,1,WIDTH)) &&
  (value.startTick === null || value.endTick === null || value.startTick < value.endTick) &&
  optional(value.midi,n=>range(n,PITCH_RANGE.min,PITCH_RANGE.max));
const complete = value => NOTE_KEYS.every(k=>value[k] !== null);
const versionOK = (source,value) => exact(value,['direction','notes']) && directionOK(value.direction) &&
  exact(value.notes,plateIds(source)) && source.plates.every(p=>eventOK(value.notes[p.id]));
const draftOK = (source,draft) => source !== null && exact(draft,VERSIONS) &&
  VERSIONS.every(version=>versionOK(source,draft[version]));
const pack = (source,draft) => Object.freeze(Object.fromEntries(VERSIONS.map(version=>[version,Object.freeze({
  direction:draft[version].direction,
  notes:Object.freeze(Object.fromEntries(source.plates.map(p=>[p.id,Object.freeze(
    Object.fromEntries(NOTE_KEYS.map(k=>[k,draft[version].notes[p.id][k]])),
  )]))),
})])));

function publicPlate({id,label,kind,xWest,xEast,depth,height,allowedMidi}) {
  return Object.freeze({id,label,kind,xWest,xEast,depth,height,allowedMidi});
}

export function getStudy(id) {
  const source=study(id);
  return source ? Object.freeze({
    id,title:source.title,width:WIDTH,tickMs:TICK_MS,durationMs:DURATION_MS,
    authorDirection:source.authorDirection,pitchRange:PITCH_RANGE,
    plates:Object.freeze(source.plates.map(publicPlate)),
  }) : null;
}

export function getPerspective(id,side) {
  const source=study(id);
  if(!source || !CAMERA_SIDES.includes(side)) return null;
  return Object.freeze({
    id,side,width:WIDTH,authorDirection:source.authorDirection,
    plates:Object.freeze(source.plates.map(p=>Object.freeze({
      ...publicPlate(p),
      viewStart:side==='west'?p.xWest:WIDTH-p.xEast,
      viewEnd:side==='west'?p.xEast:WIDTH-p.xWest,
    }))),
  });
}

export function emptyDraft(id) {
  const source=study(id);
  return source ? pack(source,Object.fromEntries(VERSIONS.map(version=>[version,{
    direction:null,
    notes:Object.fromEntries(source.plates.map(p=>[p.id,{startTick:null,endTick:null,midi:null}])),
  }]))) : null;
}

export function update(id,draft,action) {
  const source=study(id);
  if(!draftOK(source,draft) || !VERSIONS.includes(action?.version)) return null;
  const {version,type}=action;
  const active=draft[version];
  if(type==='read' && exact(action,['type','version','direction']) && directionOK(action.direction)){
    return pack(source,{...draft,[version]:{...active,direction:action.direction}});
  }
  if(type==='write' && exact(action,['type','version','plate',...NOTE_KEYS]) &&
     plateIds(source).includes(action.plate)){
    const row=Object.fromEntries(NOTE_KEYS.map(k=>[k,action[k]]));
    if(!eventOK(row)) return null;
    return pack(source,{...draft,[version]:{...active,notes:{...active.notes,[action.plate]:row}}});
  }
  return null;
}

function interval(source,p) {
  // Only the composer's arrow, not a viewing camera or submitted label, defines expected time.
  return source.authorDirection==='west-east' ? [p.xWest,p.xEast] : [WIDTH-p.xEast,WIDTH-p.xWest];
}

export function grade(id,draft) {
  const source=study(id);
  if(!draftOK(source,draft)) return null;
  const versions=Object.freeze(Object.fromEntries(VERSIONS.map(version=>{
    const actual=draft[version];
    const notes=Object.freeze(Object.fromEntries(source.plates.map(p=>{
      const row=actual.notes[p.id];
      const [start,end]=interval(source,p);
      return [p.id,Object.freeze({
        complete:complete(row), entry:row.startTick===start, release:row.endTick===end,
        pitch:p.allowedMidi.includes(row.midi),
      })];
    })));
    const every=k=>source.plates.every(p=>notes[p.id][k]);
    const axes={
      complete:actual.direction!==null && every('complete'),
      direction:actual.direction===source.authorDirection,entry:every('entry'),
      release:every('release'),pitch:every('pitch'),
    };
    return [version,Object.freeze({...axes,notes,passed:Object.values(axes).every(Boolean)})];
  })));
  // A real difference in realized pitches is required. A renamed, mirrored or truncated take is not a second rendition.
  const distinct=source.plates.every(p=>VERSIONS.every(v=>draft[v].notes[p.id].midi!==null)) &&
    source.plates.some(p=>draft.a.notes[p.id].midi!==draft.b.notes[p.id].midi);
  return Object.freeze({versions,distinct,passed:distinct && VERSIONS.every(v=>versions[v].passed)});
}

export function auditionPlan(id,draft,options={version:'a',scope:'all'}) {
  const source=study(id);
  if(!draftOK(source,draft) || !exact(options,['version','scope']) ||
     !VERSIONS.includes(options.version) || !['all',...plateIds(source)].includes(options.scope)) return null;
  const {version,scope}=options;
  const {notes}=draft[version];
  const events=source.plates
    .filter(p=>(scope==='all'||scope===p.id)&&complete(notes[p.id]))
    .map(p=>{
      const {startTick,endTick,midi}=notes[p.id];
      const {wave,gain,pan}=p;
      return Object.freeze({
        id:`${version}-${p.id}`,plate:p.id,role:p.kind,version,startTick,endTick,midi,
        startMs:startTick*TICK_MS,endMs:endTick*TICK_MS,durationMs:(endTick-startTick)*TICK_MS,
        hz:440*2**((midi-69)/12),wave,gain,pan,
      });
    })
    .sort((x,y)=>x.startTick-y.startTick || (x.plate<y.plate?-1:x.plate>y.plate?1:0));
  return Object.freeze({id,version,scope,durationMs:DURATION_MS,events:Object.freeze(events)});
}
