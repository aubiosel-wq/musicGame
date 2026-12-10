import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CAMPAIGN_LESSONS, campaignProgress, COUNTERPOINT_STUDIES, counterpointIssues, FINALE,
  initCampaign, matchesForm, ORCHESTRA_EXAMPLE, orchestrationIssues, reviewFinale,
} from '../src/campaign-model.js';
import { planComposition } from '../src/score-audio.js';
import { arrangedScore, sectionFromLines } from '../src/score-model.js';

test('legacy lab awards advance the campaign and the capstone remains a separate milestone', () => {
  assert.equal(new Set(CAMPAIGN_LESSONS.map(({ lab }) => lab)).size, 7);
  const awards = new Set(['rhythm-0-0', 'rhythm-0-1', 'pitch-compose', 'ear-Intervals']);
  const rewarded = (key) => awards.has(key);
  assert.equal(campaignProgress(rewarded).completed, 3);
  assert.equal(campaignProgress(rewarded).next.id, 'reading');
  for (const lesson of CAMPAIGN_LESSONS.slice(0, -1)) {
    for (const [key] of lesson.goals) awards.add(key);
  }
  assert.equal(campaignProgress(rewarded).remaining, 0);
  assert.equal(campaignProgress(rewarded).next, FINALE);
  assert.equal(campaignProgress(rewarded).graduated, false);
  awards.add('campaign-finale');
  assert.equal(campaignProgress(rewarded).graduated, true);
});

test('counterpoint distinguishes dissonance, contrary motion, and parallel perfect intervals', () => {
  const { consonance, motion } = COUNTERPOINT_STUDIES;
  assert.ok(counterpointIssues(consonance.lower, consonance.startingNotes, consonance.rules).some(({ text }) => text.includes('P4')));
  assert.deepEqual(counterpointIssues(consonance.lower, [67, 65, 67, 72], consonance.rules), []);
  assert.ok(counterpointIssues(motion.lower, motion.startingNotes, motion.rules).some(({ text }) => text.includes('parallel fifths')));
  assert.deepEqual(counterpointIssues(motion.lower, [67, 65, 67, 69, 71, 67, 71, 72], motion.rules), []);
});

test('orchestration checks sounding ranges after octave shifts and evaluates balance separately', () => {
  const { orchestration } = initCampaign();
  assert.equal(orchestrationIssues([ORCHESTRA_EXAMPLE], orchestration.registers, false).length, 2);
  const balanced = orchestration.balance;
  assert.ok(orchestrationIssues([ORCHESTRA_EXAMPLE], balanced).some(({ text }) => text.includes('different instrument')));
  balanced[1].instrument = 'Clarinet';
  balanced[0].level = 86;
  assert.deepEqual(orchestrationIssues([ORCHESTRA_EXAMPLE], balanced), []);
  balanced[1].octave = 1;
  assert.ok(orchestrationIssues([ORCHESTRA_EXAMPLE], balanced).some(({ text }) => text.includes('crosses')));
});

test('form requires a returning refrain and distinct episodes', () => {
  assert.equal(matchesForm('ternary', ['A', 'B', 'A']), true);
  assert.equal(matchesForm('ternary', ['A', 'A', 'B']), false);
  assert.equal(matchesForm('rondo', ['A', 'C', 'A', 'B', 'A']), true);
  assert.equal(matchesForm('rondo', ['A', 'B', 'A', 'B', 'A']), false);
});

test('the capstone checks each skill against the actual score and returns to the same music', () => {
  const { finale } = initCampaign();
  assert.ok(reviewFinale(finale).every(({ issues }) => issues.length > 0));
  finale.ensemble[0].level = 84;
  const upper = [64, 65, 67, 69];
  const lower = [60, 62, 64, 60];
  finale.sections.A = sectionFromLines(lower, upper, [1, 1, 1, 1]);
  finale.sections.B = sectionFromLines([60, 64, 65, 62], [64, 67, 69, 71], [.5, .5, 1, 2]);
  assert.ok(reviewFinale(finale).every(({ issues }) => issues.length === 0));
  const plan = planComposition(arrangedScore(finale.layouts.ternary, finale.sections, finale.ensemble), 100);
  assert.ok(Math.abs(plan.duration - 7.2) < 1e-8);
  const notes = (section) => plan.events.filter(({ slot }) => slot === section).map(({ midi, start, duration }) => ({ midi, start, duration }));
  assert.deepEqual(notes(0), notes(2));
  assert.notDeepEqual(notes(0), notes(1));
  finale.sections.B = sectionFromLines(lower.map((midi) => midi + 2), upper.map((midi) => midi + 2), [1, 1, 1, 1]);
  assert.match(reviewFinale(finale)[2].issues[0], /melodic contour or rhythm/);
});
