import test from 'node:test';
import assert from 'node:assert/strict';
import { getStudy, emptyDraft, update, grade } from '../src/screen-motif-model.js';
import { createScreenMotifHandoff } from '../src/screen-motif-handoff.js';

const examples = {
  guide: {
    a: { pitches: [55,58,60,57], start: 2, instrument: 'wood' },
    b: { pitches: [66,69,71,68], start: 4, instrument: 'bow' },
  },
  transfer: {
    a: { pitches: [55,53,56,52], start: 5, instrument: 'felt' },
    b: { pitches: [69,67,70,66], start: 2, instrument: 'glass' },
  },
};

function build(id, take = examples[id]) {
  let draft = emptyDraft(id);
  for (const [scene, slot] of Object.entries(take)) {
    for (const [index, value] of slot.pitches.entries()) draft = update(id, draft, { scene, type: 'pitch', index, value });
    for (const type of ['start','instrument']) draft = update(id, draft, { scene, type, value: slot[type] });
  }
  return draft;
}

// Independent reader: timing is accumulated from encoded deltas and track
// lengths, not from the exporter or engine's cue manifest calculations.
function readSmf(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let p = 0;
  const word = size => {
    assert.ok(p + size <= data.length);
    const n = size === 2 ? view.getUint16(p) : view.getUint32(p);
    p += size; return n;
  };
  const take = size => {
    assert.ok(p + size <= data.length);
    const out = [...data.subarray(p,p + size)]; p += size; return out;
  };
  const ascii = size => String.fromCharCode(...take(size));
  function variable() {
    let out = 0, count = 0;
    for (;;) {
      assert.ok(count++ < 4);
      const [byte] = take(1);
      out = out * 128 + (byte & 127);
      if (byte < 128) return out;
    }
  }
  assert.equal(ascii(4),'MThd');
  assert.equal(word(4),6);
  const format = word(2), tracks = word(2), division = word(2);
  const events = [];
  for (let track = 0; track < tracks; track++) {
    assert.equal(ascii(4),'MTrk');
    const length = word(4), boundary = p + length;
    assert.ok(boundary <= data.length);
    const decoded = [];
    let tick = 0;
    while (p < boundary) {
      const delta = variable();
      tick += delta;
      const [status] = take(1);
      if (status === 0xff) {
        const [meta] = take(1);
        const body = take(variable());
        decoded.push({ tick, type: 'meta', meta, body });
      } else {
        const kind = status & 0xf0, channel = status & 15;
        assert.ok([0x80, 0x90, 0xc0].includes(kind), 'explicit note/program status only');
        const body = take(kind === 0xc0 ? 1 : 2);
        assert.ok(body.every(byte => byte < 128));
        decoded.push({ tick, type: 'voice', kind, channel, body });
      }
    }
    assert.equal(p,boundary);
    assert.equal(decoded.at(-1).meta,0x2f);
    assert.deepEqual(decoded.at(-1).body,[]);
    assert.equal(decoded.filter(e => e.meta === 0x2f).length,1);
    events.push(decoded);
  }
  assert.equal(p,data.length);
  return { format, tracks, division, events };
}

const matchAt = (midiMs, sourceMs, budget) =>
  assert.ok(Math.abs(midiMs - sourceMs) <= budget + 1e-11, midiMs + ' vs ' + sourceMs);
const TEXT = (data) => String.fromCharCode(...data);
const forbidden = new Set(['audition','heard','approved','evidence','receipt','verdict','ruleMatch','checks','passed','score','grade']);
function noVerdict(record) {
  if (!record || typeof record !== 'object') return;
  for (const [key, value] of Object.entries(record)) {
    assert.equal(forbidden.has(key),false,'export must not reveal the gated grader through ' + key);
    noVerdict(value);
  }
}

test('SMF format 1 has a conductor tempo and named cues, separate A/B instrument tracks, and properly terminated chunks', () => {
  const exported = createScreenMotifHandoff('guide',build('guide'));
  const smf = readSmf(exported.files.midi.bytes);
  assert.deepEqual([smf.format,smf.tracks,smf.division],[1,3,480]);
  const [tempo,a,b] = smf.events;
  assert.ok(tempo.every(e=>e.type==='meta'));
  assert.deepEqual(tempo.filter(e=>e.meta===0x51),[{tick:0,type:'meta',meta:0x51,body:[7,161,32]}]);
  const markers = tempo.filter(e=>e.meta===6).map(e=>[e.tick,TEXT(e.body)]);
  assert.equal(markers.length,16);
  assert.ok(markers.every(([,label])=>/^[ -~]+$/.test(label)));
  assert.deepEqual(markers.filter(([,name])=>name.endsWith('shot start')),[
    [0,'A Rainy Platform / shot start'],[3168,'B Archive Corridor / shot start'],
  ]);
  assert.deepEqual(markers.filter(([,name])=>name.includes('required final attack')),[
    [1728,'A Envelope Handoff / required final attack / in'],
    [2074,'A Envelope Handoff / required final attack / out (exclusive)'],
    [6163,'B Archive Drawer Opens / required final attack / in'],
    [6662,'B Archive Drawer Opens / required final attack / out (exclusive)'],
  ]);
  assert.deepEqual([a,b].map(t=>TEXT(t[0].body)),['A - Rainy Platform','B - Archive Corridor']);
  assert.deepEqual([a,b].map(t=>t.filter(e=>e.kind===0xc0).map(e=>[e.tick,e.channel,e.body[0]])),[
    [[0,0,12]],[[0,1,40]],
  ]);
  assert.deepEqual(smf.events.map(t=>t.at(-1).tick),[7661,7661,7661]);
});

test('nearest absolute attacks and releases retain the signed guide and held-out timing, with bounded per-endpoint error', () => {
  for (const [study, plannedStarts, plannedEnds, tickOns, tickOffs, programs] of [
    ['guide',[360,720,1080,1800,4340,4860,5380,6420],[540,900,1260,2160,4600,5120,5640,6940],
      [346,691,1037,1728,4166,4666,5165,6163],[518,864,1210,2074,4416,4915,5414,6662],[12,40]],
    ['transfer',[1100,1540,2420,2860,4690,5000,5620,5930],[1320,1760,2640,3300,4845,5155,5775,6240],
      [1056,1478,2323,2746,4502,4800,5395,5693],[1267,1690,2534,3168,4651,4949,5544,5990],[0,8]],
  ]) {
    const exported = createScreenMotifHandoff(study,build(study));
    const smf = readSmf(exported.files.midi.bytes);
    const notes = exported.manifest.scenes.flatMap(s=>s.notes);
    const tracks = smf.events.slice(1);
    const events = tracks.flat();
    const ons = events.filter(e=>e.kind===0x90), offs = events.filter(e=>e.kind===0x80);
    assert.deepEqual(ons.map(e=>e.tick),tickOns);
    assert.deepEqual(offs.map(e=>e.tick),tickOffs);
    assert.deepEqual(ons.map(e=>e.body[0]),[...examples[study].a.pitches,...examples[study].b.pitches]);
    assert.deepEqual(offs.map(e=>e.body[0]),ons.map(e=>e.body[0]));
    assert.deepEqual(ons.map(e=>e.channel),[0,0,0,0,1,1,1,1]);
    assert.ok(ons.every(e=>e.body[1]===80));
    assert.deepEqual(tracks.map(t=>t.find(e=>e.kind===0xc0).body[0]),programs);
    for(let i=0;i<ons.length;i++){
      const tickMs=25/24;
      const exactDuration=plannedEnds[i]-plannedStarts[i];
      matchAt(ons[i].tick*tickMs,plannedStarts[i],25/48);
      matchAt(offs[i].tick*tickMs,plannedEnds[i],25/48);
      matchAt((offs[i].tick-ons[i].tick)*tickMs,exactDuration,25/24);
      assert.deepEqual([notes[i].midiOnTick,notes[i].midiOffTick,notes[i].midiDurationTicks],
        [tickOns[i],tickOffs[i],tickOffs[i]-tickOns[i]]);
      assert.deepEqual([notes[i].startMs,notes[i].endMs,notes[i].durationMs],
        [plannedStarts[i],plannedEnds[i],exactDuration]);
    }
  }
});

test('cue JSON is standalone UTF-8 with exact public local/absolute shot boundaries and heard-independent practice labeling', () => {
  const draft = build('guide');
  const out = createScreenMotifHandoff('guide',draft);
  assert.equal(out.label,'练习草稿');
  assert.equal(out.status,'practice-draft');
  assert.equal(grade('guide',draft).passed,true);
  noVerdict(out);
  assert.equal(out.files.midi.filename,'screen-motif-guide.mid');
  assert.equal(out.files.cues.filename,'screen-motif-guide-cues.json');
  assert.equal(out.files.midi.mime,'audio/midi');
  const text = new TextDecoder('utf-8',{fatal:true}).decode(new TextEncoder().encode(out.files.cues.text));
  assert.match(text,/雨夜站台/);
  assert.match(text,/档案抽屉拉开/);
  const json = JSON.parse(text);
  assert.deepEqual(json,out.manifest);
  noVerdict(json);
  assert.match(json.scope,/不含试听或校验结论/);
  const [a,b] = json.scenes;
  assert.deepEqual([a.startMs,a.endMs,a.localStartTick,a.localEndTick,a.localStartMs,a.localEndMs],
    [0,2880,0,16,0,2880]);
  assert.deepEqual([b.startMs,b.endMs,b.localStartTick,b.localEndTick,b.localStartMs,b.localEndMs],
    [3300,7980,0,18,0,4680]);
  assert.deepEqual([b.enteredStartTick,b.enteredLocalStartMs,b.enteredStartMs],[4,1040,4340]);
  assert.deepEqual(b.requiredFinalAttack,{
    anchorId:'drawer',label:'档案抽屉拉开',localStartTick:12,localEndTick:14,localStartMs:3120,localEndMs:3640,
    startMs:6420,endMs:6940,endExclusive:true,
  });
  assert.deepEqual(b.finalAttack,{localTick:12,startMs:6420});
  assert.equal(json.timing.interSceneGapMs,420);
  assert.deepEqual(b.instrument,{
    id:'bow',label:'弓弦式合成音',channel:2,gmName:'Violin',gmProgram:41,gmProgramByte:40,
  });
  assert.equal(Object.isFrozen(out.manifest.scenes[0].notes[0]),true);
  const again = createScreenMotifHandoff('guide',draft);
  assert.deepEqual(again.files.midi.bytes,out.files.midi.bytes);
  assert.equal(again.files.cues.text,text);
  out.files.midi.bytes[0]=0;
  assert.equal(again.files.midi.bytes[0],0x4d);
});

test('complete wrong edits export the actual draft, not solved notes, assistant audio, or an approval', () => {
  const draft = build('guide',{
    a:{pitches:[55,58,61,57],start:1,instrument:'wood'},
    b:{pitches:[66,69,71,68],start:8,instrument:'bow'},
  });
  const out = createScreenMotifHandoff('guide',draft);
  assert.equal(grade('guide',draft).passed,false);
  noVerdict(out);
  assert.equal(out.label,'练习草稿');
  assert.equal(out.files.midi.filename,'screen-motif-guide.mid');
  const [a,b] = out.manifest.scenes;
  assert.deepEqual(a.notes.map(n=>n.midi),[55,58,61,57]);
  assert.deepEqual(a.finalAttack,{localTick:9,startMs:1620});
  assert.equal(a.notes.at(-1).endMs,1980);
  assert.equal(grade('guide',draft).scenes.a.timing,false);
  assert.equal(grade('guide',draft).scenes.a.identity,false);
  assert.equal(b.notes.at(-1).endMs,out.manifest.timing.durationMs);
  const decoded = readSmf(out.files.midi.bytes);
  assert.deepEqual(decoded.events[1].filter(e=>e.kind===0x90).map(e=>e.body[0]),[55,58,61,57]);
  assert.equal(decoded.events[2].at(-2).tick,decoded.events[2].at(-1).tick,'note off can exactly precede end-of-track');
});

test('incomplete or malformed entries and unknown cases never yield a file', () => {
  assert.equal(createScreenMotifHandoff('guide',emptyDraft('guide')),null);
  assert.equal(createScreenMotifHandoff('constructor',build('guide')),null);
  assert.equal(createScreenMotifHandoff('../guide',build('guide')),null);
  for (const [scene,type,index] of [['a','pitch',3],['b','start'],['a','instrument']]) {
    assert.equal(createScreenMotifHandoff('guide',update('guide',build('guide'),{scene,type,index,value:null})),null);
  }
  const valid = getStudy('guide');
  const sparse = structuredClone(build('guide'));
  delete sparse.a.pitches[2];
  assert.equal(createScreenMotifHandoff('guide',sparse),null);
  const bad = structuredClone(build('guide'));
  bad.b.start = valid.scenes[1].tickCount;
  assert.equal(createScreenMotifHandoff('guide',bad),null);
  assert.equal(createScreenMotifHandoff('guide',{ ...build('guide'), proof:true }),null);
});
