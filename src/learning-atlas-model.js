export const ATLAS_STORAGE = 'overtone-atlas-v1';
export const DISTRICTS = Object.freeze([
  Object.freeze({ id:'pulse', name:'节奏庭', color:'#edc08d' }),
  Object.freeze({ id:'score', name:'谱作廊', color:'#bcb9fc' }),
  Object.freeze({ id:'sound', name:'声学馆', color:'#a9dfd0' }),
  Object.freeze({ id:'stage', name:'合奏台', color:'#e8aeca' }),
  Object.freeze({ id:'field', name:'新工作室', color:'#acd3f1' }),
]);

const DESCRIPTIONS = Object.freeze({
  'concert-hall': { area:'pulse', focus:'通过两组打击乐练双声部节奏，再用预备拍指挥七拍子。', before:[] },
  'rhythm-crossroads': { area:'pulse', focus:'探索不同循环和分组，看节奏如何变化并在同一周期相遇。', before:['concert-hall'] },
  'score-pavilion': { area:'score', focus:'读高低音五线谱，弹响空间琴键，分别核对音高和相对起音。', before:[] },
  'harmony-forge': { area:'score', focus:'移动四声部的音高，从属和弦走向主和弦，听辨进行是否自然。', before:['score-pavilion','ear-observatory'] },
  'counterpoint-gallery': { area:'score', focus:'在两条旋律轨道上逐拍处理进行方向和声部关系。', before:['harmony-forge','score-pavilion'] },
  'motif-studio': { area:'score', focus:'用动机加工编辑短句，比较音乐材料怎样保持身份又发生变化。', before:['score-pavilion','harmony-forge'] },
  'form-archive': { area:'score', focus:'从多个乐句组装段落结构，用试听检验回归与对比。', before:['motif-studio','score-pavilion'] },
  'acoustics-lab': { area:'sound', focus:'观察可听的驻波、谐波和激发位置之间的关系。', before:[] },
  'ear-observatory': { area:'sound', focus:'在听辨练习和不提示答案的测验之间切换。', before:['acoustics-lab'] },
  'mix-control-room': { area:'sound', focus:'在简化混音环境中处理清晰度与平衡，试听参数改变的后果。', before:['acoustics-lab','orchestra-stage'] },
  'orchestra-stage': { area:'stage', focus:'换座、移八度、独奏与混合四组声音，检验音区和遮蔽。', before:['harmony-forge','ear-observatory'] },
});

export function atlasRooms(manifest) {
  const raw = [];
  const ids = new Set(), files = new Set();
  for (const entry of manifest ?? []) {
    if (!entry || !/^[a-z][a-z0-9-]*$/.test(entry.id) || !/^[a-z][a-z0-9-]*\.html$/.test(entry.file) ||
      typeof entry.title !== 'string' || !entry.title.trim() ||
      ids.has(entry.id) || files.has(entry.file) || entry.id === 'learning-atlas' || entry.file === 'learning-atlas.html') continue;
    ids.add(entry.id); files.add(entry.file); raw.push(entry);
  }
  return raw.map(({id,file,title})=>{
    const meta = Object.hasOwn(DESCRIPTIONS,id) ? DESCRIPTIONS[id] : null;
    return { id,file,title,area:meta?.area ?? 'field',
      focus:meta?.focus ?? '打开这间已登记的工作室，查看练习及其评估说明。',
      before:(meta?.before ?? []).filter((candidate)=>ids.has(candidate)) };
  });
}

export const blankAtlas = () => ({ last:null, visits:[], bookmarks:[], rehearsals:[] });

export function readAtlas(value, rooms) {
  const detected = new Set(rooms.map(({id})=>id));
  let parsed;
  try { parsed = typeof value === 'string' ? JSON.parse(value) : value; } catch { return blankAtlas(); }
  if (!parsed || typeof parsed !== 'object') return blankAtlas();
  const valid = (list)=>Array.isArray(list) ? [...new Set(list.filter((id)=>detected.has(id)))] : [];
  const visits=valid(parsed.visits);
  return {
    last:visits.includes(parsed.last)?parsed.last:visits[0]??null,
    visits,bookmarks:valid(parsed.bookmarks),rehearsals:valid(parsed.rehearsals),
  };
}

export function updateAtlas(previous, action, id, rooms) {
  const state=readAtlas(previous, rooms);
  if (action==='clear') return blankAtlas();
  if (!rooms.some((room)=>room.id===id)) return state;
  if (action==='opened') return { ...state, last:id, visits:[id,...state.visits.filter((x)=>x!==id)] };
  const key = action==='bookmark' ? 'bookmarks' : action==='rehearsal' ? 'rehearsals' : null;
  if (!key) return state;
  return { ...state, [key]:state[key].includes(id)?state[key].filter((x)=>x!==id):[id,...state[key]] };
}

// Stage-friendly world layout around the Academy courtyard. Unknown registered
// rooms still get portals; the accessible list always reflects the same manifest.
export function placeRooms(rooms) {
  const order=['pulse','score','sound','stage','field'];
  const grouped=order.flatMap((area)=>rooms.filter((r)=>r.area===area));
  const byArea=new Map(order.map((area)=>[area,DISTRICTS.find((item)=>item.id===area)]));
  const perRow=Math.min(5,Math.max(2,Math.ceil(Math.sqrt(grouped.length*1.8))));
  return grouped.map((room,index)=>{
    const r=Math.floor(index/perRow), i=index%perRow, width=Math.min(perRow,grouped.length-r*perRow);
    return { ...room, x:(i-(width-1)/2)*3.72, z:5.5+7.8*r, rank:index+1,color:byArea.get(room.area).color };
  });
}
