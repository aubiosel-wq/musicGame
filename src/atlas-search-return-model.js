// Search context belongs to one Atlas history entry, not the visit ledger.
export const ATLAS_SEARCH_PAGE_SIZE = 6;
export const ATLAS_SEARCH_RETURN_KEY = 'overtoneAtlasSearchReturn';
const version = 1;
const fields = ['version','href','destination','id','query','limit','selection','emptyBefore'];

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

export function createAtlasSearchReturnPolicy(rooms,find){
  const byId=new Map(rooms.map(room=>[room.id,room]));
  function valid({href,destination,id,query,limit,selection}){
    if(typeof href!=='string'||typeof query!=='string'||!query.trim()||query.length>120||/[\r\n]/.test(query)||
      !Number.isInteger(limit)||limit<ATLAS_SEARCH_PAGE_SIZE||limit%ATLAS_SEARCH_PAGE_SIZE||
      limit>Math.ceil(rooms.length/ATLAS_SEARCH_PAGE_SIZE)*ATLAS_SEARCH_PAGE_SIZE||
      !byId.has(selection)||!byId.has(id))return false;
    let url;
    try{url=new URL(href);}catch{return false;}
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.href!==href||
      url.pathname!=='/learning-atlas.html'||destination!==new URL('/'+byId.get(id).file,url).href||
      (byId.has(url.hash.slice(1))&&selection!==url.hash.slice(1)))return false;
    const results=find(query.trim());
    return limit<=Math.ceil(results.length/ATLAS_SEARCH_PAGE_SIZE)*ATLAS_SEARCH_PAGE_SIZE&&
      results.slice(0,limit).some(room=>room.id===id);
  }
  function memo(state){
    if(!record(state)||!Object.hasOwn(state,ATLAS_SEARCH_RETURN_KEY))return null;
    const value=state[ATLAS_SEARCH_RETURN_KEY];
    if(!record(value)||Object.keys(value).length!==fields.length||!fields.every(key=>Object.hasOwn(value,key))||
      value.version!==version||typeof value.emptyBefore!=='boolean')return null;
    return value;
  }
  return {
    capture(state,details){
      if((state!==null&&!record(state))||!record(details)||!valid(details))return undefined;
      const {href,destination,id,query,limit,selection}=details;
      const emptyBefore=state===null||(memo(state)?.emptyBefore===true&&Object.keys(state).length===1);
      return {...state,[ATLAS_SEARCH_RETURN_KEY]:{version,href,destination,id,query,limit,selection,emptyBefore}};
    },
    restore(state,href){
      const value=memo(state);
      if(!value||value.href!==href||!valid(value))return null;
      const {id,query,limit,selection}=value;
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
