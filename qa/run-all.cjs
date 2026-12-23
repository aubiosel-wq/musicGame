// Run from any directory: BROWSER_EXECUTABLE=/path/to/chromium node qa/run-all.cjs
// Playwright is a QA-only dependency supplied in NODE_PATH (or installed separately).
const { spawnSync } = require('node:child_process');
const { fixtureDeadline } = require('./browser-suite-deadline.cjs');
const { runFixtures } = require('./browser-suite-results.cjs');
const timing = require('./first-player-timing-receipt.cjs');
const { access } = require('node:fs/promises');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const root = resolve(__dirname, '..');
  const { FIELD_STUDIES } = await import(pathToFileURL(resolve(root, 'src/field-studies.js')).href);
  const args = process.argv.slice(2);
  const listFixtures = args.length === 1 && args[0] === '--list-fixtures';
  const keepGoing = args.includes('--keep-going');
  const reviewProvenance = args.includes('--review-provenance');
  const filters = listFixtures ? [] : args.filter(arg => arg !== '--keep-going' && arg !== '--review-provenance');
  if (filters.some((id) => !FIELD_STUDIES.some((study) => study.id === id))) {
    throw Error('Unknown field study: ' + filters.join(', '));
  }
  const selected = FIELD_STUDIES.filter(({ id }) => !filters.length || filters.includes(id));
  const filesFor = ({ id }) => {
    if (id === 'concert-hall') return ['concert-hall-podium-view.cjs','concert-hall-prepare-route.cjs','concert-hall-poly.cjs', 'concert-hall-seven.cjs', 'concert-hall-entry-blind-demo.cjs', 'concert-hall-seven-early-blind.cjs', 'concert-hall-seven-bank-visual.cjs', 'concert-hall-conduct-space.cjs', 'concert-hall-neutral-frame-cache.cjs', 'concert-hall-audio-interruption.cjs'];
    if (id === 'foreground-reduction-desk') return ['foreground-reduction-desk.cjs','foreground-reduction-desk-pcm.cjs','foreground-source-preview.cjs','nested-voice-links.cjs','nested-voice-links-pcm.cjs'];
    if (id === 'figured-bass-workshop') return ['figured-bass-workshop.cjs','open-figured-bass.cjs','open-figured-bass-pcm.cjs'];
    if (id === 'shakuhachi-notation-room') return ['shakuhachi-notation-room.cjs','shakuhachi-pitch-gesture.cjs','shakuhachi-pitch-gesture-pcm.cjs'];
    if (id === 'masking-control') return ['masking-control.cjs','signal-decision.cjs'];
    if (id === 'compressor-studio') return ['compressor-studio.cjs','sidechain-ducking.cjs','sidechain-ducking-pcm.cjs'];
    if (id === 'functional-keyboard') return ['functional-keyboard.cjs','functional-keyboard-anticipation.cjs'];
    if (id === 'timpani-change-deck') return ['timpani-change-deck.cjs','timpani-gliss.cjs'];
    if (id === 'bowing-rail-studio') return ['bowing-rail-studio.cjs','m416-bow-distribution.cjs','m432-bow-tremolo.cjs','m432-bow-tremolo-pcm.cjs'];
    if (id === 'adaptive-score') return ['adaptive-score.cjs','adaptive-score-commitment.cjs','m415-adaptive-threshold-route.cjs'];
    if (id === 'kangen-winds') return ['kangen-winds.cjs','kangen-watashimono.cjs'];
    if (id === 'score-roadmap-promenade') return ['score-roadmap-promenade.cjs','pickup-loop.cjs'];
    if (id === 'large-form-rehearsal') return ['large-form-rehearsal.cjs','m419-large-form-draft.cjs'];
    if (id === 'two-hand-lab') return ['two-hand-lab.cjs','m431-open-score-keyboard.cjs','m431-open-score-keyboard-pcm.cjs'];
    if (id === 'lyric-prosody-stage') return ['lyric-prosody-stage.cjs','english-diphthong-tail.cjs','english-diphthong-tail-pcm.cjs'];
    if (id === 'reed-clef-rehearsal') return ['reed-clef-rehearsal.cjs','reed-horn-handoff.cjs','reed-horn-handoff-pcm.cjs'];
    if (id === 'learning-atlas') return ['learning-atlas.cjs','atlas-attached-practices.cjs','atlas-signal-decision.cjs','m408-curriculum-vocabulary.cjs','m417-atlas-search-return.cjs','m425-atlas-cross-tab.cjs','m426-atlas-preview-return.cjs','m430-optional-practice-findability.cjs','m435-recent-practice-findability.cjs','m436-atlas-elective-return.cjs','m444-production-wayfinding.cjs','m455-dual-clock-wayfinding.cjs','m458-hybrid-route-wayfinding.cjs'];
    if (id === 'agbadza-response-court') return ['agbadza-response-court.cjs','agbadza-response-court-pcm.cjs'];
    if (id === 'cadence-workshop') return ['cadence-workshop-frame-readiness.cjs', 'cadence-workshop-preview-layout.cjs', 'cadence-workshop-rows.cjs', 'cadence-workshop.cjs', 'm433-phrase-hinge.cjs', 'm433-phrase-hinge-pcm.cjs'];
    if (id === 'koto-practice-corridor') return ['koto-practice-corridor.cjs', 'koto-practice-corridor-depth.cjs', 'koto-practice-corridor-return.cjs', 'koto-practice-corridor-listening.cjs'];
    if (id === 'sostenuto-select-studio') return ['sostenuto-select-studio.cjs', 'sostenuto-select-studio-pcm.cjs'];
    if (id === 'opera-pit-handoff') return ['opera-pit-first-play.cjs', 'opera-pit-handoff.cjs', 'opera-pit-handoff-pcm.cjs'];
    if (id === 'french-word-boundary-route') return ['french-word-boundary-route.cjs','french-word-boundary-route-pcm.cjs','french-weak-e.cjs','french-weak-e-pcm.cjs'];
    if (id === 'vowel-resonance-bridge') return ['vowel-resonance-bridge.cjs','vowel-resonance-bridge-pcm.cjs'];
    if (id === 'german-lyric-bridge') return ['german-lyric-bridge.cjs','german-lyric-bridge-pcm.cjs'];
    if (id === 'italian-stop-diction-studio') return ['italian-stop-diction-studio.cjs','italian-stop-diction-studio-pcm.cjs'];
    if (id === 'orchestra-stage') return ['orchestra-stage.cjs','percussion-change-walk.cjs','percussion-change-walk-pcm.cjs'];
    if (id === 'hemiola-bridge') return ['m344-hemiola-ui.cjs','m344-hemiola-pcm.cjs','m344-hemiola-live.cjs'];
    if (id === 'compound-tide') return ['compound-tide.cjs','compound-tide-metric-contrast.cjs','compound-tide-metric-contrast-pcm.cjs','tide-learning-handoff.cjs','tide-native-completion.cjs','rhythm-third-room.cjs','m428-tide-shared-mute.cjs'];
    if (id === 'orchestral-part-prep') return ['orchestral-part-prep.cjs','clarinet-section-articulation.cjs','clarinet-section-articulation-pcm.cjs','clarinet-section-clock.cjs'];
    if (id === 'clarinet-register-bridge') return ['clarinet-register-bridge.cjs', 'clarinet-register-bridge-pcm.cjs'];
    if (id === 'school-choir-release-room') return ['school-choir-release-room.cjs', 'school-choir-release-room-pcm.cjs'];
    if (id === 'teaching-loop-studio') return ['teaching-loop-studio.cjs', 'teaching-loop-studio-pcm.cjs'];
    if (id === 'echo-answer-teaching-studio') return ['echo-answer-teaching-studio.cjs', 'echo-answer-teaching-studio-pcm.cjs'];
    if (id === 'movement-percussion-handoff') return ['movement-percussion-handoff.cjs','movement-percussion-handoff-entry.cjs'];
    if (id === 'rote-to-note-classroom') return ['rote-to-note-classroom.cjs', 'rote-to-note-classroom-pcm.cjs'];
    if (id === 'orchestra-score-foundry') return ['orchestra-score-foundry.cjs', 'orchestra-score-foundry-pcm.cjs', 'bass-octave-desk.cjs', 'bass-ledger-bridge.cjs', 'orchestra-score-foundry-percussion-end.cjs'];
    if (id === 'historical-phrase-observatory') return ['historical-phrase-observatory.cjs', 'historical-phrase-observatory-pcm.cjs','historical-phrase-observatory-carry.cjs','historical-phrase-observatory-view.cjs'];
    if (id === 'harmony-planing-studio') return ['harmony-planing-studio.cjs', 'harmony-planing-studio-pcm.cjs','harmony-planing-studio-witness.cjs','m420-common-tone-bridge.cjs','m420-common-tone-pcm.cjs'];
    if (id === 'dual-tonic-studio') return ['dual-tonic-studio.cjs', 'dual-tonic-studio-pcm.cjs'];
    if (id === 'spectral-voicing-studio') return ['spectral-voicing-studio.cjs', 'spectral-voicing-studio-pcm.cjs'];
    if (id === 'phase-walk-studio') return ['phase-walk-baseline.cjs', 'phase-walk-studio.cjs', 'phase-walk-studio-pcm.cjs'];
    if (id === 'javanese-gong-cycle') return ['m341-gong-cycle-ui.cjs','m341-gong-cycle-pcm.cjs','javanese-gong-cycle-live.cjs'];
    if (id === 'evidence-transfer') return ['evidence-transfer.cjs','evidence-transfer-pcm.cjs','evidence-transfer-links.cjs'];
    if (id === 'compound-interval') return ['compound-interval.cjs','compound-interval-pcm.cjs'];
    if (id === 'flute-octave') return ['flute-octave.cjs','flute-octave-pcm.cjs'];
    if (id === 'rhythmic-scaling') return ['rhythmic-scaling.cjs','rhythmic-scaling-pcm.cjs'];
    if (id === 'bass-pedal-point') return ['m345-pedal-point-ui.cjs','m345-pedal-point-pcm.cjs','m345-pedal-point-live.cjs'];
    if (id === 'impulse-overlap-bench') return ['impulse-overlap-bench.cjs','impulse-overlap-bench-pcm.cjs'];
    if (id === 'harp-string-sweep') return ['harp-string-sweep.cjs','harp-string-sweep-pcm.cjs'];
    if (id === 'crossfade-power-deck') return ['crossfade-power-deck.cjs','crossfade-power-deck-pcm.cjs'];
    if (id === 'ring-sideband') return ['ring-sideband.cjs','ring-sideband-pcm.cjs'];
    if (id === 'sequence-staircase') return ['sequence-staircase.cjs','sequence-staircase-pcm.cjs'];
    if (id === 'field-comparison') return ['field-comparison.cjs','field-comparison-audio.cjs'];
    if (id === 'response-design') return ['response-design.cjs','response-design-audio.cjs'];
    if (id === 'sample-fold') return ['sample-fold.cjs','sample-fold-audio.cjs','m438-spectrum-window.cjs'];
    if (id === 'media-identity') return ['media-identity.cjs'];
    if (id === 'catalog-identity') return ['catalog-identity.cjs'];
    if (id === 'release-timeline') return ['release-timeline.cjs'];
    if (id === 'snare-grace') return ['snare-grace.cjs','snare-grace-audio.cjs'];
    if (id === 'six-four-fork') return ['six-four-fork.cjs','six-four-fork-audio.cjs'];
    if (id === 'spanish-rhotic') return ['spanish-rhotic.cjs','spanish-rhotic-audio.cjs'];
    if (id === 'phrygian-half') return ['phrygian-half.cjs','phrygian-half-audio.cjs'];
    if (id === 'augmented-sixth-junction') return ['augmented-sixth-junction.cjs','augmented-sixth-junction-pcm.cjs'];
    if (id === 'enharmonic-pivot') return ['enharmonic-pivot.cjs','enharmonic-pivot-entry.cjs'];
    if (id === 'neapolitan-bridge') return ['neapolitan-bridge.cjs','neapolitan-bridge-entry.cjs'];
    if (id === 'horn-stop-studio') return ['horn-stop-studio.cjs','horn-stop-studio-entry.cjs'];
    if (id === 'metric-pivot-deck') return ['metric-pivot-deck.cjs','metric-pivot-deck-pcm.cjs'];
    if (id === 'harp-pedal-banks') return ['harp-pedal-banks.cjs','harp-pedal-banks-pcm.cjs'];
    if (id === 'diminished-voice-route') return ['diminished-voice-route.cjs','diminished-voice-route-pcm.cjs'];
    if (id === 'sentence-fragmentation') return ['sentence-fragmentation.cjs','sentence-fragmentation-pcm.cjs'];
    if (id === 'japanese-genre-cue-archive') return ['japanese-genre-cue-archive.cjs','m360-genre-evidence.cjs','m404-genre-source-notes.cjs','m414-jiuta-interlude.cjs','m418-genre-role.cjs'];
    if (id === 'organ-stop-coupler') return ['organ-stop-coupler-ui.cjs','organ-stop-coupler-pcm.cjs','organ-octave-coupler.cjs'];
    if (id === 'picture-recut-alignment') return ['picture-recut-alignment-ui.cjs','picture-recut-alignment-pcm.cjs'];
    if (id === 'archive-revision-dispatch') return ['archive-revision-dispatch.cjs','archive-revision-dispatch-pcm.cjs'];
    if (id === 'english-source-counterclaim') return ['english-source-counterclaim.cjs','english-source-counterclaim-pcm.cjs'];
    if (id === 'appoggiatura-time-atelier') return ['archive-style-integrity.cjs', 'appoggiatura-time-atelier.cjs','appoggiatura-time-atelier-pcm.cjs','m437-trill-notation.cjs','m437-trill-notation-pcm.cjs'];
    if (id === 'sax-octave-linkage') return ['sax-octave-linkage.cjs'];
    if (id === 'clarinet-break-rehearsal') return ['clarinet-break-rehearsal.cjs', 'clarinet-break-rehearsal-pcm.cjs'];
    if (id === 'classroom-adaptation-studio') return ['classroom-adaptation-studio.cjs', 'classroom-adaptation-studio-pcm.cjs'];
    if (id === 'conducting-lab') return ['conducting-lab.cjs','fermata-bridge.cjs'];
    if (id === 'soundcheck-observatory') return ['soundcheck-observatory.cjs','exposure-evidence.cjs'];
    if (id === 'rights-routing-desk') return ['rights-routing-desk.cjs','permission-window-bench.cjs'];
    if (id === 'string-harmonic-luthier') return ['string-harmonic-luthier.cjs','cello-retune-bench.cjs'];
    if (id === 'guitar-sustain-atelier') return ['guitar-sustain-atelier.cjs', 'guitar-sustain-pcm.cjs', 'guitar-harmonic-nodes.cjs', 'guitar-harmonic-nodes-pcm.cjs'];
    if (id === 'listening-experiment') return ['listening-experiment.cjs', 'listening-attrition.cjs', 'listening-distribution.cjs'];
    if (id === 'curation-walk') return ['curation-walk.cjs', 'curation-relocation.cjs'];
    if (id === 'classroom-evidence-lab') return ['classroom-evidence-lab.cjs', 'classroom-evidence-lab-pcm.cjs', 'classroom-prompt-fade.cjs', 'classroom-delay-audit.cjs'];
    if (id === 'score-coverage-stage') return ['score-coverage-stage.cjs', 'score-coverage-stage-pcm.cjs'];
    if (id === 'choral-repertoire-hall') return ['choral-repertoire-hall.cjs', 'choral-repertoire-hall-pcm.cjs', 'choir-register-contrast.cjs', 'choir-register-contrast-pcm.cjs'];
    if (id === 'occlusion-routing-corridor') return ['occlusion-routing-corridor.cjs', 'occlusion-routing-corridor-pcm.cjs'];
    if (id === 'shamisen-resonance-witness') return ['shamisen-resonance-witness.cjs','shamisen-resonance-witness-pcm.cjs'];
    if (id === 'bunraku-cue-evidence') return ['bunraku-cue-evidence.cjs','bunraku-cue-evidence-entry.cjs'];
    if (id === 'shamisen-tuning-studio') return ['shamisen-tuning-studio.cjs','shamisen-tuning-studio-entry.cjs','m396-language-parts.cjs'];
    if (id === 'trumpet-lip-slur-atelier') return ['trumpet-lip-slur-atelier.cjs','trumpet-lip-slur-atelier-pcm.cjs','brass-trajectory-bridge.cjs','brass-trajectory-bridge-pcm.cjs','trumpet-mute-prep.cjs','trumpet-mute-prep-pcm.cjs'];
    if (id === 'trombone-slide-studio') return ['trombone-slide-studio.cjs', 'trombone-slide-studio-pcm.cjs','trombone-clef-seam.cjs','trombone-clef-seam-pcm.cjs'];
    if (id === 'row-mirror-gallery') return ['row-mirror-gallery.cjs', 'row-mirror-gallery-pcm.cjs'];
    if (id === 'pop-band-rehearsal') return ['pop-band-rehearsal.cjs', 'pop-band-rehearsal-pcm.cjs'];
    if (id === 'screen-motif-atelier') return ['screen-motif-atelier.cjs', 'screen-motif-atelier-pcm.cjs', 'screen-motif-handoff.cjs', 'screen-motif-score-desk.cjs'];
    if (id === 'violin-divisi-studio') return ['violin-divisi-studio.cjs','violin-rehearsal-route.cjs'];
    if (id === 'intersample-peak-lab') return ['intersample-peak-lab.cjs', 'intersample-peak-startup.cjs'];
    if (id === 'provenance-independence-archive') return ['provenance-independence-archive.cjs', 'provenance-independence-startup.cjs'];
    if (id === 's06-production-handoff') return ['s06-production-handoff.cjs','m441-overdub-handoff.cjs','m442-send-patch.cjs','m443-mix-exchange.cjs','m454-dual-clock.cjs','m456-hybrid-delivery.cjs','m457-hybrid-receiving.cjs'];
    return [id + '.cjs'];
  };
  const scripts = selected.flatMap(filesFor);
  // First-player variants start at Academy and span rooms. Run each
  // once in the unfiltered plan, apart from the designated room checks.
  // Academy drawer reachability and save concurrency are campus-wide checks, not more rooms.
  const planned = ['smoke-field-studies.cjs', ...scripts, ...(filters.length ? [] : [timing.fixture, 'm417-academy-reflow.cjs', 'academy-drawer-keyboard.cjs', 'm409-academy-search-shortcut.cjs', 'academy-study-filter.cjs', 'academy-study-district.cjs', 'academy-study-return.cjs', 'academy-study-search-index.cjs', 'academy-study-course-aliases.cjs', 'scene-hit-regions.cjs', 'scene-hit-write-race.cjs', 'drawer-focus.cjs', 'academy-stale-tab.cjs', 'third-party-audio.cjs', 'm363-language-parts.cjs', 'timing-calibration.cjs', 'showcase-journey-depth.cjs', 'composition-study-wing.cjs','composition-campus-handoff.cjs','composition-practice-arcade.cjs','arcade-graphic-score.cjs','arcade-graphic-score-pcm.cjs','arcade-graphic-score-perspective.cjs','teacher-preparation-court.cjs','teacher-court-return.cjs','rehearsal-rubric.cjs','rehearsal-rubric-pcm.cjs',timing.continuousFixture, 'first-player-history-continuity.cjs','short-viewport-writing-canvas.cjs'])];
  if (listFixtures) {
    if (new Set(planned).size !== planned.length) throw Error('Duplicate browser fixture');
    console.log(JSON.stringify({
      plannedFixtures: planned,
      rooms: Object.fromEntries(selected.map(room => [room.id, filesFor(room)]))
    }));
    return;
  }
  const provenance = reviewProvenance ? await require('./browser-review-provenance.cjs').probe(root) : null;
  if (provenance) console.log('Browser fixture provenance: ' + JSON.stringify({
    ...provenance.provenance, scope: filters.length ? 'selected' : 'all',
    selectedRooms: filters.length ? selected.map(room => room.id).sort() : [],
    plannedFixtures: planned
  }));
  const summary = await runFixtures(planned, async (name) => {
    const entry = resolve(__dirname, name);
    console.log('\n=== ' + name + ' ===');
    await access(entry);
    const options = {cwd:root, timeout:fixtureDeadline(name, FIELD_STUDIES.length)};
    if (!timing.isTimingFixture(name)) return spawnSync(process.execPath, [entry], {...options,stdio:'inherit'});
    const result = spawnSync(process.execPath, [entry], {...options,stdio:['ignore','pipe','pipe']});
    // Preserve both raw streams and their source, while examining only this
    // fixture's terminal marker paired with its actual wait status.
    const {stdout,stderr} = result;
    if (stdout?.length) process.stdout.write(stdout);
    if (stderr?.length) process.stderr.write(stderr);
    return {...result,engine:process.env.QA_BROWSER||'chromium',raw:Buffer.concat([stdout??Buffer.alloc(0),stderr??Buffer.alloc(0)])};
  }, (row) => {
    if (row.outcome !== 'passed') console.error('Browser fixture ' + row.outcome + ': ' + row.name + ' (' + row.detail + ')');
  }, keepGoing);
  provenance?.ensureUnchanged();
  const passed = new Set(summary.checks.filter(row => row.outcome === 'passed').map(row => row.name));
  const passedRooms = selected.filter(room => filesFor(room).every(name => passed.has(name))).length;
  console.log('Passed scene-specific fixtures: ' + passedRooms + '/' + selected.length);
  console.log('Browser fixture receipt: ' + JSON.stringify({
    scope: filters.length ? 'selected' : 'all', requiredRooms: selected.length, passedRooms, ...summary
  }));
  if (!summary.ok) process.exitCode = 1;
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
