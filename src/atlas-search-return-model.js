// Search context belongs to one Atlas history entry, not the visit ledger.
export const ATLAS_SEARCH_PAGE_SIZE = 6;
export const ATLAS_SEARCH_RETURN_KEY = 'overtoneAtlasSearchReturn';
const version = 1;
const previewVersion = 2;
const practiceVersion = 3;
const fields = ['version','href','destination','id','query','limit','selection','emptyBefore'];
const previewFields = [...fields,'focus'];
const practiceFields = [...previewFields,'launcher'];
const contextFields = ['href','destination','id','query','limit','selection'];
const previewFocus = 'room-enter';
const practiceFocus = 'practice-link';

function record(value){
  if(value===null||typeof value!=='object')return false;
  const proto=Object.getPrototypeOf(value);
  return proto===Object.prototype||proto===null;
}

export function sameTabAtlasActivation(event,link){
  const target=(link.target||link.ownerDocument.querySelector('base[target]')?.target||'_self').toLowerCase();
  return event.isTrusted&&!event.defaultPrevented&&event.button===0&&
    !event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey&&target==='_self'&&!link.hasAttribute('download');
}

export function createAtlasSearchReturnPolicy(rooms,find,practices=()=>[]){
  const byId=new Map(rooms.map(room=>[room.id,room]));
  // A preview does not write history. Only the same live page can complete
  // this two-step route, and only against exactly the previewed context.
  const previews=new WeakMap();
  function practiceDestination(room,launcher,url){
    if(typeof launcher!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(launcher)||typeof practices!=='function')return null;
    const pathname='/'+room.file;
    const hash='#'+launcher, path=pathname+hash;
    const registered=practices(room);
    if(!Array.isArray(registered)||!registered.some(practice=>practice?.file===room.file&&
      practice.launcher===launcher&&practice.href===path&&(practice.openDirect===undefined||practice.openDirect===false)))return null;
    let target;
    try{target=new URL(path,url);}catch{return null;}
    return target.origin===url.origin&&target.pathname===pathname&&!target.search&&target.hash===hash&&
      !target.username&&!target.password?target.href:null;
  }
  function valid({href,destination,id,query,limit,selection,launcher},forPractice=false){
    if(typeof href!=='string'||typeof query!=='string'||!query.trim()||query.length>120||/[\r\n]/.test(query)||
      !Number.isInteger(limit)||limit<ATLAS_SEARCH_PAGE_SIZE||limit%ATLAS_SEARCH_PAGE_SIZE||
      limit>Math.ceil(rooms.length/ATLAS_SEARCH_PAGE_SIZE)*ATLAS_SEARCH_PAGE_SIZE||
      !byId.has(selection)||!byId.has(id))return false;
    let url;
    try{url=new URL(href);}catch{return false;}
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.href!==href||
      url.pathname!=='/learning-atlas.html'||(byId.has(url.hash.slice(1))&&selection!==url.hash.slice(1)))return false;
    const room=byId.get(id);
    const target=forPractice?(id===selection?practiceDestination(room,launcher,url):null):new URL('/'+room.file,url).href;
    if(!target||destination!==target)return false;
    const results=find(query.trim());
    return limit<=Math.ceil(results.length/ATLAS_SEARCH_PAGE_SIZE)*ATLAS_SEARCH_PAGE_SIZE&&
      results.slice(0,limit).some(room=>room.id===id);
  }
  function memo(state){
    if(!record(state)||!Object.hasOwn(state,ATLAS_SEARCH_RETURN_KEY))return null;
    const value=state[ATLAS_SEARCH_RETURN_KEY];
    if(!record(value)||typeof value.emptyBefore!=='boolean')return null;
    const shape=value.version===version?fields:
      value.version===previewVersion&&value.focus===previewFocus&&value.id===value.selection?previewFields:
      value.version===practiceVersion&&value.focus===practiceFocus&&value.id===value.selection?practiceFields:null;
    if(!shape||Object.keys(value).length!==shape.length||!shape.every(key=>Object.hasOwn(value,key)))return null;
    return value;
  }
  function save(state,details,schema){
    if((state!==null&&!record(state))||!record(details)||!valid(details,schema===practiceVersion))return undefined;
    const {href,destination,id,query,limit,selection}=details;
    const emptyBefore=state===null||(memo(state)?.emptyBefore===true&&Object.keys(state).length===1);
    const value={version:schema,href,destination,id,query,limit,selection,emptyBefore};
    if(schema===previewVersion)value.focus=previewFocus;
    if(schema===practiceVersion){
      value.focus=practiceFocus;
      value.launcher=details.launcher;
    }
    return {...state,[ATLAS_SEARCH_RETURN_KEY]:value};
  }
  return {
    capture(state,details){
      return save(state,details,version);
    },
    rememberPreview(details){
      if(!record(details))return null;
      const {href,id,query,limit,selection}=details;
      if(typeof href!=='string'||id!==selection||!byId.has(id))return null;
      let destination;
      try{destination=new URL('/'+byId.get(id).file,href).href;}catch{return null;}
      const context={href,destination,id,query,limit,selection};
      if(!valid(context))return null;
      const token=Object.freeze({});
      previews.set(token,context);
      return token;
    },
    capturePreviewLaunch(state,token,details){
      const expected=previews.get(token);
      if(!expected)return undefined;
      previews.delete(token);
      if(!record(details)||!contextFields.every(key=>expected[key]===details[key]))return undefined;
      return save(state,expected,previewVersion);
    },
    capturePracticeLaunch(state,token,details){
      const expected=previews.get(token);
      if(!expected)return undefined;
      previews.delete(token);
      // A preview knows the bare parent destination. The exact fragment is
      // chosen only at activation, and must belong to that same registered room.
      if(!record(details)||!contextFields.every(key=>key==='destination'||expected[key]===details[key]))return undefined;
      return save(state,details,practiceVersion);
    },
    restore(state,href){
      const value=memo(state);
      if(!value||value.href!==href||!valid(value,value.version===practiceVersion))return null;
      const {id,query,limit,selection}=value;
      if(value.version===previewVersion)return {id,query,limit,selection,focus:previewFocus};
      if(value.version===practiceVersion)return {id,query,limit,selection,focus:practiceFocus,launcher:value.launcher};
      return {id,query,limit,selection};
    },
    clear(state){
      if(!record(state)||!Object.hasOwn(state,ATLAS_SEARCH_RETURN_KEY))return undefined;
      const next={...state};
      delete next[ATLAS_SEARCH_RETURN_KEY];
      return memo(state)?.emptyBefore===true&&!Object.keys(next).length?null:next;
    },
  };
}
