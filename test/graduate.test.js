import test from 'node:test';
import assert from 'node:assert/strict';
import { GRADUATE_AWARDS, GRADUATE_MISSIONS, GRADUATE_TRACKS } from '../src/graduate-courses.js';
import {
  createGraduateSession, evaluateGraduate, gradeTaps, graduateRoute, graduateSessionRoute,
  graduateStars, initGraduateMission, intervalVector, nextGraduate, nextGraduateSession, pulses, restoreGraduate,
  retrogradeInversion, tapTargets,
} from '../src/graduate-model.js';
import { hasArrangementAudio, listeningAudio, processingAudio } from '../src/graduate-audio.js';

const find = (id) => GRADUATE_MISSIONS.find((mission) => mission.id === id);

function referenceState(mission) {
  const state = initGraduateMission(mission);
  switch (mission.type) {
    case 'grid': state.pattern = mission.voices.map(({ goal }) => [...goal]); break;
    case 'arrange': state.slots = mission.slots.map(({ goal }) => goal); break;
    case 'wheel': state.pitches = mission.goal.slice(); break;
    case 'tap': state.taps = tapTargets(mission); break;
    case 'ear': state.answers = state.rounds.map(({ correct }) => correct); break;
    case 'write': state.line = mission.exercise === 'serial' ? retrogradeInversion(mission.given) :
      [60, 59, 57, 59, 60, 59, 57, 59, 60]; break;
    case 'dial':
      state.values = ({ eq: [100], compress: [-16, 3], budget: [40, 35] })[mission.instrument] ??
        mission.goal.map(([min]) => min);
      break;
  }
  return state;
}

test('every mission is reachable, uniquely rewarded, and has a passing exercise state', () => {
  assert.equal(new Set(GRADUATE_MISSIONS.map(({ id }) => id)).size, GRADUATE_MISSIONS.length);
  assert.equal(new Set(GRADUATE_AWARDS.map(({ key }) => key)).size, GRADUATE_MISSIONS.length);
  for (const track of GRADUATE_TRACKS) for (const mission of track.missions) {
    assert.equal(graduateRoute(track.id, mission.id).mission, mission);
    const initial = initGraduateMission(mission);
    const reference = referenceState(mission);
    assert.equal(evaluateGraduate(mission, initial).passed, false, mission.id + ' starts unfinished');
    assert.equal(evaluateGraduate(mission, reference).passed, true, mission.id + ' has a passing exercise');
    if (mission.type === 'grid') {
      for (const { fixed, initial, goal } of mission.voices) {
        assert.ok(goal.every((step) => 0 <= step && step < pulses(mission.groups)));
        if (fixed) assert.deepEqual(initial, goal);
      }
    } else if (mission.type === 'dial') {
      mission.controls.forEach(({ min, max, step }, index) => {
        const value = reference.values[index];
        assert.ok(min <= value && value <= max);
        assert.ok(Math.abs((value - min) / step - Math.round((value - min) / step)) < .000001);
      });
      assert.equal(Boolean(processingAudio(mission, reference, 'mine')), !['budget', 'splits'].includes(mission.instrument));
    } else if (mission.type === 'arrange' && mission.reference) {
      assert.ok(hasArrangementAudio(mission) && mission.lead?.length);
    }
  }
});

test('legacy saves open the first graduate mission and only known best scores are restored', () => {
  const fresh = restoreGraduate(undefined);
  assert.equal(nextGraduate(fresh).mission.id, 'contour');
  const progress = restoreGraduate({ records: { contour: 3, dictation: 4, unknown: 1 }, last: 'dictation' });
  assert.equal(nextGraduate(progress).mission.id, 'dictation');
  assert.deepEqual(Object.entries(progress.records), [['contour', 3]]);
  const result = evaluateGraduate(find('three-two'), referenceState(find('three-two')));
  assert.equal(graduateStars(result, { attempts: 1, hinted: false }), 3);
  assert.equal(graduateStars(result, { attempts: 2, hinted: false }), 2);
  assert.equal(graduateStars(result, { attempts: 3, hinted: true }), 1);
});

test('the mixed trial selects less-mastered skills, advances, and reloads valid scores', () => {
  const session = createGraduateSession({ contour: 3, 'guide-tones': 3 }, () => 0);
  assert.deepEqual(session.queue, ['inner-voice', 'two-to-one', 'tuning', 'sources']);
  assert.equal(nextGraduateSession(session), 'inner-voice');
  assert.equal(graduateSessionRoute(session, 'inner-voice').track.id, 'ear');
  assert.deepEqual(graduateSessionRoute(session, 'prosody'), {});
  session.scores['inner-voice'] = 2;
  const restored = restoreGraduate({ session: { ...session, scores: { ...session.scores, tuning: 12, foreign: 3 } } }).session;
  assert.equal(nextGraduateSession(restored), 'two-to-one');
  assert.deepEqual(restored.scores, { 'inner-voice': 2 });
  assert.equal(restoreGraduate({ session: { queue: ['unknown'], scores: {} } }).session, null);
});

test('ABX balances identities across rounds and requires three correct decisions', () => {
  const mission = find('inner-voice');
  const state = initGraduateMission(mission);
  assert.deepEqual(state.rounds.map(({ correct }) => correct).sort(), [0, 0, 1, 1]);
  assert.equal(new Set(state.rounds.map(({ example }) => example)).size, 4);
  state.answers = state.rounds.map(({ correct }, index) => index === 0 ? 1 - correct : correct);
  assert.deepEqual(evaluateGraduate(mission, state), { total: 4, correct: 3, passed: true, quality: 2 });
  state.answers[1] = 1 - state.answers[1];
  assert.equal(evaluateGraduate(mission, state).passed, false);
});

test('taps can only hit one target and report signed millisecond errors', () => {
  const targets = [1, 2, 3, 4];
  assert.deepEqual(gradeTaps(targets, [.92, .98, 2.04, 3.01, 4]), {
    hits: [-80, 40, 10, 0], extra: 1, average: 33, passed: true, quality: 2,
  });
  assert.equal(gradeTaps(targets, [.5, 1.19, 2.17, 3.16, 4]).passed, false);
});

test('voice writing accepts different valid phrases and rejects a leap through a dissonance', () => {
  const mission = find('two-to-one');
  const state = referenceState(mission);
  state.line = [60, 59, 57, 59, 60, 59, 57, 59, 60];
  assert.equal(evaluateGraduate(mission, state).passed, true);
  state.line[3] = 62;
  assert.equal(evaluateGraduate(mission, state).passed, true);
  state.line[3] = 64;
  assert.equal(evaluateGraduate(mission, state).passed, false);
  assert.deepEqual(intervalVector([0, 1, 4, 6]), [1, 1, 1, 1, 1, 1]);
  assert.deepEqual(retrogradeInversion([60, 64, 66]), [66, 68, 60]);
});

test('screen hit points exercise frame timing with one frame of tolerance', () => {
  const mission = find('picture-hit');
  const state = initGraduateMission(mission);
  state.values = [59, 145];
  assert.equal(evaluateGraduate(mission, state).passed, true);
  state.values = [58, 145];
  assert.equal(evaluateGraduate(mission, state).passed, false);
});

test('ABX uses a neutral equal-length display window without revealing onsets', () => {
  for (const mission of GRADUATE_MISSIONS.filter(({ type }) => type === 'ear')) {
    for (const example of mission.examples) {
      const clips = [
        listeningAudio({ example, correct: 0 }, 'A'),
        listeningAudio({ example, correct: 0 }, 'B'),
        listeningAudio({ example, correct: 0 }, 'X'),
        listeningAudio({ example, correct: 1 }, 'X'),
      ];
      assert.equal(new Set(clips.map(({ duration }) => duration)).size, 1, mission.id);
      assert.ok(clips.every((clip) => !('events' in clip)), mission.id);
    }
  }
});
