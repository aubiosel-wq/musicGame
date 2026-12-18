export const ATLAS_STORAGE = 'overtone-atlas-v1';
export const DISTRICTS = Object.freeze([
  Object.freeze({ id:'pulse', name:'节奏庭', color:'#edc08d' }),
  Object.freeze({ id:'score', name:'谱作廊', color:'#bcb9fc' }),
  Object.freeze({ id:'sound', name:'声学馆', color:'#a9dfd0' }),
  Object.freeze({ id:'stage', name:'合奏台', color:'#e8aeca' }),
  Object.freeze({ id:'culture', name:'传习堂', color:'#f0d68d' }),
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
  'transposition-theatre': { area:'score', focus:'在实音与记谱之间切换，核对移调乐器的音高。', before:['score-pavilion'] },
  'modulation-station': { area:'score', focus:'比较不同调性的和声功能，听辨调性转换的落点。', before:['harmony-forge'] },
  'evidence-vault': { area:'culture', focus:'对照模拟档案和录音，判断不同材料能支持哪些历史主张。', before:[] },
  'vocal-stage': { area:'stage', focus:'用器乐回放比较英语短句的重音、延音与气口；不评估真实声乐技巧。', before:[] },
  'improv-session': { area:'stage', focus:'为听到的短句做即兴应答，练习节拍与动机衔接。', before:['motif-studio'] },
  'conducting-lab': { area:'stage', focus:'以预备拍与手势提示组织排练入口。', before:['concert-hall','rhythm-crossroads'] },
  'adaptive-score': { area:'sound', focus:'让配乐随行动区变化，听辨增减声部与切换音乐段落的区别。', before:['mix-control-room'] },
  'teaching-studio': { area:'field', focus:'根据乐句练习选择反馈与下一步教学行动。', before:[] },
  'inner-voice-chamber': { area:'sound', focus:'从双声部音响中分辨较低声部的音高与独立起音。', before:['ear-observatory'] },
  'koto-room': { area:'culture', focus:'在简化的筝柱模型上比较弦音配置和音高，了解模拟的边界。', before:['ear-observatory'] },
  'festival-workshop': { area:'field', focus:'在有限场地、人员与预算下排出节目，并区分演出、排练和直播的素材用途。', before:[] },
});

const AREA_IDS=new Set(DISTRICTS.map(({id})=>id));
export const ATLAS_ROOMS_PER_PAGE=6;

export function atlasRooms(manifest) {
  const raw = [];
  const ids = new Set(), files = new Set();
  for (const entry of manifest ?? []) {
    if (!entry || !/^[a-z][a-z0-9-]*$/.test(entry.id) || !/^[a-z][a-z0-9-]*\.html$/.test(entry.file) ||
      typeof entry.title !== 'string' || !entry.title.trim() ||
      ids.has(entry.id) || files.has(entry.file) || entry.id === 'learning-atlas' || entry.file === 'learning-atlas.html') continue;
    ids.add(entry.id); files.add(entry.file); raw.push(entry);
  }
  return raw.map(({id,file,title,area})=>{
    const meta = Object.hasOwn(DESCRIPTIONS,id) ? DESCRIPTIONS[id] : null;
    return { id,file,title,area:meta?.area ?? (AREA_IDS.has(area) ? area : 'field'),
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

// The map presents one bounded court at a time. Global numbers come from
// registration order, so appending rooms never renumbers existing portals.
export function makeAtlasDistricts(rooms) {
  const byArea=new Map(DISTRICTS.map(({id})=>[id,[]]));
  rooms.forEach((room,index)=>byArea.get(AREA_IDS.has(room.area)?room.area:'field').push({...room,rank:index+1}));
  return DISTRICTS.flatMap((district)=>{
    const members=byArea.get(district.id),pages=[];
    if(!members.length)return [];
    for(let offset=0;offset<members.length;offset+=ATLAS_ROOMS_PER_PAGE){
      const chunk=members.slice(offset,offset+ATLAS_ROOMS_PER_PAGE),page=pages.length;
      pages.push(chunk.map((room,slot)=>{
        const row=Math.floor(slot/3),column=slot%3,length=Math.min(3,chunk.length-row*3);
        return {...room,area:district.id,x:(column-(length-1)/2)*5.25,z:5.5+11.3*row,page,color:district.color};
      }));
    }
    return [{...district,count:members.length,pages}];
  });
}

export function placeRooms(rooms) {
  return makeAtlasDistricts(rooms).flatMap(({pages})=>pages.flat());
}
