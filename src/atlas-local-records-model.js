// Only Atlas navigation and self-reported rehearsal. Classroom scores and
// explicit exercise receipts are separate storage and are never read here.
import {ATLAS_STORAGE, readAtlas, updateAtlas} from './learning-atlas-model.js';

export function loadAtlasRecords(storage, rooms, previous) {
  try {
    return {state:readAtlas(storage.getItem(ATLAS_STORAGE),rooms),storageFailed:false};
  } catch {
    return {state:readAtlas(previous,rooms),storageFailed:true};
  }
}

// Rebase a serial action against durable state, not a stale tab snapshot.
// localStorage read/modify/write isn't an atomic cross-tab transaction.
export function writeAtlasRecord(storage, rooms, previous, action, id) {
  const current=loadAtlasRecords(storage,rooms,previous);
  if(action!=='clear'&&(!['opened','bookmark','rehearsal'].includes(action)||!rooms.some(room=>room.id===id))){
    return current;
  }
  const field=action==='bookmark'?'bookmarks':action==='rehearsal'?'rehearsals':null;
  if(field){
    // The user acted on a concrete add/remove label. A stale "收藏" must
    // not undo another tab's newly added copy of that same bookmark.
    const want=!readAtlas(previous,rooms)[field].includes(id);
    const has=current.state[field].includes(id);
    if(want===has)return current;
  }
  const state=updateAtlas(current.state,action,id,rooms);
  if(current.storageFailed)return {state,storageFailed:true};
  try {
    if(action==='clear')storage.removeItem(ATLAS_STORAGE);
    else storage.setItem(ATLAS_STORAGE,JSON.stringify(state));
    return {state,storageFailed:false};
  } catch {
    // Temporary UI state is never merged into a later successful read. This
    // prevents resurrecting records after another tab clears or replaces them.
    return {state,storageFailed:true};
  }
}
