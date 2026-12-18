// One manifest drives Academy navigation, the local server and the static build.
// Add entries only when their playable HTML routes are ready for integration.
export const FIELD_STUDIES = Object.freeze([
  Object.freeze({ id: 'learning-atlas', file: 'learning-atlas.html', title: '学院图谱', icon: 'route' }),
  Object.freeze({ id: 'concert-hall', file: 'concert-hall.html', title: '3D 合奏排练厅', icon: 'rhythm' }),
  Object.freeze({ id: 'harmony-forge', file: 'harmony-forge.html', title: '和声铸造室', icon: 'harmony' }),
  Object.freeze({ id: 'acoustics-lab', file: 'acoustics-lab.html', title: '驻波实验室', icon: 'physics' }),
  Object.freeze({ id: 'ear-observatory', file: 'ear-observatory.html', title: '听觉观测台', icon: 'ear' }),
  Object.freeze({ id: 'score-pavilion', file: 'score-pavilion.html', title: '阅谱琴阁', icon: 'pitch' }),
  Object.freeze({ id: 'counterpoint-gallery', file: 'counterpoint-gallery.html', title: '对位光廊', icon: 'layers' }),
  Object.freeze({ id: 'form-archive', file: 'form-archive.html', title: '曲式档案馆', icon: 'library' }),
  Object.freeze({ id: 'orchestra-stage', file: 'orchestra-stage.html', title: '乐团音像厅', icon: 'layers' }),
  Object.freeze({ id: 'motif-studio', file: 'motif-studio.html', title: '动机工坊', icon: 'studio' }),
  Object.freeze({ id: 'rhythm-crossroads', file: 'rhythm-crossroads.html', title: '节奏十字路口', icon: 'rhythm' }),
  Object.freeze({ id: 'mix-control-room', file: 'mix-control-room.html', title: '录音控制室', icon: 'studio' }),
  Object.freeze({ id: 'transposition-theatre', file: 'transposition-theatre.html', title: '移调排练剧场', icon: 'pitch' }),
  Object.freeze({ id: 'evidence-vault', file: 'evidence-vault.html', title: '声证档案库', icon: 'library' }),
  Object.freeze({ id: 'vocal-stage', file: 'vocal-stage.html', title: '唱词剧场', icon: 'pitch' }),
  Object.freeze({ id: 'improv-session', file: 'improv-session.html', title: '即兴问答舞台', icon: 'studio' }),
  Object.freeze({ id: 'conducting-lab', file: 'conducting-lab.html', title: '指挥手势台', icon: 'rhythm' }),
  Object.freeze({ id: 'adaptive-score', file: 'adaptive-score.html', title: '旅途配乐台', icon: 'studio' }),
  Object.freeze({ id: 'teaching-studio', file: 'teaching-studio.html', title: '教学排练室', icon: 'book' }),
  Object.freeze({ id: 'inner-voice-chamber', file: 'inner-voice-chamber.html', title: '双声部听写室', icon: 'ear' }),
  Object.freeze({ id: 'koto-room', file: 'koto-room.html', title: '筝柱听辨室', icon: 'pitch' }),
  Object.freeze({ id: 'festival-workshop', file: 'festival-workshop.html', title: '音乐节制作工坊', icon: 'route' }),
  Object.freeze({ id: 'modulation-station', file: 'modulation-station.html', title: '转调信号站', icon: 'harmony' }),
  Object.freeze({ id: 'orchestration-desk', file: 'orchestration-desk.html', title: '室内乐配器桌', icon: 'layers' }),
  Object.freeze({ id: 'timbre-theatre', file: 'timbre-theatre.html', title: '织声小剧场', icon: 'ear' }),
  Object.freeze({ id: 'meter-engine', file: 'meter-engine.html', title: '节拍构型台', icon: 'rhythm' }),
  Object.freeze({ id: 'sonata-gallery', file: 'sonata-gallery.html', title: '奏鸣曲长廊', icon: 'library' }),
  Object.freeze({ id: 'two-hand-lab', file: 'two-hand-lab.html', title: '双手读谱实验室', icon: 'pitch' }),
]);

export const FIELD_STUDY_FILES = Object.freeze(FIELD_STUDIES.map(({ file }) => file));
