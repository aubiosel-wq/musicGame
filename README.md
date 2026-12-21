# Overtone Music Academy

Overtone is a browser game for learning how music works by making it. Open the Campaign map to follow the guided lessons or choose any of the seven labs for free practice.

## Bundled audio credits

Open **Audio credits** in the Academy menu, or use the [standalone credits page](assets/third-party-audio.html) and its [audio inventory](assets/third-party-audio.json). Both travel with the built site in `dist/assets/`; the page is readable offline without playing audio. The inventory covers bundled third-party recordings, not linked scores, synthetic lesson sounds, project code, or any general clearance decision. If audio changes, update both the human-readable credits and the inventory before building.

## Play locally

Run `npm run dev` with Node.js 20 or newer and open [Overtone](http://127.0.0.1:4173/). The game uses browser-native audio and has no package dependencies. Use the sound control in the top bar to mute playback.

| Lab | Playable activities |
| --- | --- |
| Rhythm Lab | Program four percussion voices, change meter and swing, compare grid and circular views, and tap through four timing challenges. |
| Pitch & Melody | Play a two-octave keyboard, map scales in semitones and on a staff, echo a melody, and write a motif for the Studio lead. |
| Harmony | Build triads and seventh chords, change inversions, explore the circle of fifths, and write a four-bar chord progression. |
| Sound Physics | Change wave shape, frequency, and amplitude. Hear interference and compare resonant modes on a fixed string. |
| Ear Training | Identify intervals, chord qualities, timbres, and rhythms. Compare samples to explore missing fundamentals and auditory masking. |
| Musicianship | Read notes and durations, shape an expressive phrase, and listen to playable examples of son clave, aksak meter, and ternary form. |
| Studio | Arrange four bars, set track levels and panning, mute or solo parts, and export a 44.1 kHz stereo WAV. |

## 3D Concert Hall pilot

From the sidebar, choose **3D 合奏排练厅**, or open [Concert Hall](http://127.0.0.1:4173/concert-hall.html) while the local server is running.

1. **3:2 rehearsal:** solo the wood and metal voices, then hear them together. Both voices share six subdivisions but emphasize different positions.
2. **7/8 conducting:** after a count-in, tap or press Space at each group start. Feedback shows early, late, missed and extra taps.
3. **Transfer check:** a successful rehearsal unlocks a new tempo and grouping. Retries rotate through six grouping/tempo variants. The count-in demonstrates each pattern; the assessed bars give a steady pulse without marking the correct grouping.

4. **3:2 performance and transfer:** rehearse one voice or perform both, then play a new tempo and entrance without highlighted answers. F and J play separate parts, Space plays a synchronized pair, and the touch pads offer the same inputs. Scores distinguish each voice and the alignment of shared pulses.

The hall uses perspective-projected 3D geometry and browser-native audio, with keyboard/touch controls, a hall mute that inherits the academy setting on entry, and reduced-motion support. This is a playable pilot, not a claim of professional performance assessment or of completion across the degree. The [undergraduate roadmap](docs/undergraduate-roadmap.md) defines the scope; the [milestone ledger](docs/milestone-ledger.md) separates shipped evidence from remaining work.

## 3D Harmony Forge

Choose **和声铸造室** from **3D Field Studies**. Move each of four voices on the 3D rails or use the equivalent input controls. Hear V7 and your draft I separately or together. C major offers coaching; a G major transfer checks the cadence, tendency tones, and parallel intervals without showing the reference solution.

## 3D Standing-Wave Bench

Choose **驻波实验室**. Excite an ideal fixed string, drag the point pickup along the 3D rail (or use its keyboard slider), isolate modes, and compare a node with an antinode. Then solve a repair ticket without amplitude, audio, or motion revealing the answer. The lab models a point displacement sensor, not a microphone.

## 3D Ear Observatory

Choose **听觉观测台**. Listen and reconstruct a short phrase in the pitch/time grid. Enter pitch, onset, and duration freely; preview your own response, then inspect distinct scoring feedback. New key/timbre challenges conceal reference notes until submission.

## 3D Score Pavilion

Choose **阅谱琴阁**. Read a treble/bass score and play the corresponding 3D piano or keyboard controls. The score evaluates pitch order and relative timing separately; the G-major transfer hides the guided cue. This does not yet assess two-hand technique or use an external MIDI device.

## 3D Counterpoint Gallery

Choose **对位光廊**. Write a second-species upper voice against a fixed lower line on projected 3D paths, and listen to either line or both. The scoped exercise permits varying legitimate melodies and separately diagnoses downbeat consonance, passing tones, crossings, and structural parallels. It does not score artistic merit.

## 3D Form Archive

Choose **曲式档案馆**. Place section boundaries and label thematic returns or contrasts on a spatial timeline. Compare two segments by ear before submitting. The transfer uses original ternary and rondo sketches; it does not show reference structure before grading and is not a music-history survey.

## 3D Orchestra Stage

Choose **乐团音像厅** to seat four simulated instrument sections on a 3D stage. Adjust their register and level, solo each part, and compare the initial sound with your arrangement. Two briefs vary the lead instrument and seating constraints; several solutions can pass. The instrument and room responses are teaching models.

## 3D Motif Studio

Choose **动机工坊**. Write two short phrases by placing notes on a spatial timeline, listen to either or both, and export your own MIDI. Transformation drills test precise transposition and inversion separately from free composition. Free writing receives descriptive feedback, not an artistic score.

## Optional timing calibration

The Concert Hall and Score Pavilion offer a voluntary tap-count check. Hall scoring applies the estimated signed tap bias only after explicit opt-in and for the same time source. Pavilion timing is relative to the first note and already cancels a fixed offset, so calibration there is diagnostic only. This checks combined browser and tapping behavior; it is not a physical-device latency measurement.

## 3D Rhythm Crossroads

Choose **节奏十字路口**. Listen to separate roles at three seats, reconstruct Cuban son-clave orientation and a documented Bulgarian Răcenica grouping, then compare your own timing with the reference. The in-app sources distinguish tradition from its synthetic teaching examples and distinguish the modern contrast pattern from the cited dance form.

## 3D Mix Control Room

Choose **录音控制室**. Move the source and virtual microphone, compare one direct and one reflected path, and process actual Web Audio with gain, high-pass and pan. The analytic estimates are separate from the browser’s measured digital sample peaks; there is no physical microphone input or room measurement.

## 3D Academy Atlas

Choose **学院图谱** to navigate the released studies on a 3D campus map with up to six portals per spread. Search by skill, room name, district or stable portal number, then either preview the map location or enter directly. This and the native room list work without Canvas. The optional `qa/atlas-quality.cjs` stress fixture checks 25 and 60 portals at a narrow viewport; its timings are browser fixture metrics, not device guarantees. The atlas uses a cached procedural material pass for its stone, glazing and lantern light, with redraws on interaction or layout changes rather than a continuous frame loop. Suggested preparation is not a gate; bookmarks, last-opened rooms, and self-reported rehearsals stay in the current browser and never imply mastery.

## 3D Transposition Theatre

Choose **移调排练剧场** to write for B-flat clarinet and F horn, listen to their sounding notes solo or together, and compare your work with a concert-pitch target. Independent trials change the key and register. The exercise grades sounding pitch and timing; it is not an instrument-technique assessment.

## 3D Evidence Vault

Choose **声证档案库** to gather a recording timestamp, connect independent corroboration, and distinguish a contemporaneous source from a later recording. The two archival packets are original, explicitly fictional teaching examples, not historical documents. Free interpretation is not automatically scored.

## 3D Vocal Text-Setting Stage

Choose **唱词剧场** to shape the stress, length, and breath space of two original lines of text. A/B playback uses synthesized musical syllable cues and optional accompaniment, not generated or recorded speech. Independent scoring accepts more than one valid setting; this is not an assessment of a singer’s voice.

## 3D Improv Bandstand

Choose **即兴问答舞台**, listen to an original call, and enter a response against straight-eighth accompaniment. Preview it as a solo or play A/B with the band. Three changed-key challenges allow multiple passing responses. The feedback checks only stated motivic and harmonic constraints, not creativity.

## 3D Conducting Lab

Choose **指挥手势台** to trace a continuous projected four-beat baton path and cue or release a virtual ensemble. The transfer changes the tempo and pickup. The keyboard option evaluates conceptual order, not spatial technique; neither option certifies conducting skill.

## 3D Adaptive Score Journey

Choose **旅途配乐台**. Trigger zones along a 3D route and compare vertical layering with horizontal section changes, then combine both techniques for a new timing brief. Original synthesized layers share an audio clock and switch at musical boundaries with a crossfade. This is a teaching model, not a substitute for shipping with audio middleware.

## 3D Teaching Studio

Choose **教学排练室**. Observe a fictional learner, design a rehearsal intervention, and retest at the original tempo without guidance. Better results during slower practice are not treated as proof of transfer. The examples are deterministic simulations, not real student or clinical data.

## 3D Two-Part Dictation Chamber

Choose **双声部听写室** and reconstruct the upper and lower voices on separate timelines. Guided mode can isolate a voice; independent transfer presents only the complete unmarked mix. Pitch, onset and duration are scored separately for both parts, with the first attempt distinguished from later review.

## Undergraduate evidence baseline

See [the versioned core outcomes](docs/core-outcomes.md). Run `node qa/core-outcomes.cjs --scope OVT-CORE-2026.12-v1` to reproduce the evidence count for this specific scope. The result separates automated software assessment, practice, demonstrations and gaps. It does not include specialist tracks or replace physical/educator acceptance.

## 3D Koto Bridge Listening Room

Choose **筝柱听辨室**. Move bridges on a thirteen-string 3D model and compare generated pitches with an attributed Hirajōshi example and transposed listening exercises. The example uses twelve-tone equal temperament and synthesized plucks; it is not a claim about all schools, authentic timbre, or actual performance technique.

## 3D Festival Workshop

Choose **音乐节制作工坊** and dispatch a fictional three-program festival on a spatial schedule. Assign venues, preparation and strike time, personnel and media within a mock budget. Rehearsal and run checks distinguish conflicts, usage scope and stale plans. No actual venue, personnel, buying or legal decision is involved.

## 3D Modulation Station

Choose **转调信号站** to route through a genuinely shared chord, prepare a new key and confirm it with a cadence. Listen to A/B phrases that begin the same way and differ only in what follows the temporary key arrival. The lesson distinguishes tonicization from modulation; it is not a complete harmonic writing exam.

## 3D Chamber Orchestration Desk

Choose **室内乐配器桌** to route three supplied parts to simulated ensemble instruments, adjust register, articulation and dynamics, then compare A/B playback and written notes against concert pitch. Pass more than one orchestration when it meets the new scene brief. The range and clarity rules are explicitly bounded teaching models.

## 3D Timbre Theatre

Choose **织声小剧场**. Learn by isolating lines and comparing illustrative synthesized timbres. Then follow an original motif as register, carrier and seat change. The independent mix is solvable in mono, and audition does not light up the transfer answers.

## 3D Meter Engine

Choose **节拍构型台**. Compare two meter grids over exactly the same melodic onsets, distinguish a surface offbeat accent from a syncopation sustained across the next beat, and mark the appropriate notes under a new tempo and hearing reference.

## 3D Sonata Gallery

Choose **奏鸣曲长廊**. Reconstruct a deliberately bounded major-mode sonata model across three rooms, after hearing an original full example. A new tonic and new motives separately test theme identity and the tonal version that belongs in each slot. The model is not a rule for every historical sonata.

## 3D Two-Hand Reading Lab

Choose **双手读谱实验室**. Keep an independent left-hand pulse while sight-reading a tied, syncopated line on the right. The score measures each hand and verifies the pulse around syncopation; transfer changes both excerpt and tempo. Native keyboard and touch are available, not a substitute for a physical piano test.

## 3D Tempo Trajectory

Choose **速度航道** to enter three phrases while accompaniment accelerates or decelerates. An analytic beat-to-time curve drives both audio and movement. In the fresh contour, rely on the accompaniment rather than visible cue markers; feedback distinguishes early, late, missed and extra entries.

## 3D Historical Phrase Lab

Choose **历史奏法实验室**. Read the cited historical source and try unequal versus equal timing on an original classroom phrase. Submit a score-position example and the boundary of the source's evidence, then try a different phrase. Timing proportions and audio are modern experiments; the app does not score artistic taste or universal historical correctness.

## 3D Dominant Lab

Choose **副属和弦实验台**. Resolve an applied dominant on a 3D voice rail. Listen to matched local arrivals with different continuations, then resolve tendencies and return home in a different key.

## 3D Interpretation Studio

Choose **演绎时间工作室**. Compare two performances with the same notes, levels and total duration. Mark which regions expand or compress, then audit your judgment with timing data and MIDI.

## 3D Functional Keyboard

Choose **功能低音琴台**. Build a playable bass line below a fixed melody. Compare your solo and combined takes, respect slash basses, and find more than one solution in the new key.

## 3D Spelling Studio

Choose **分谱拼写工坊**. Write clarinet and horn parts whose spelling fits the key. Equal-sounding drafts still grade differently when the written letter, alteration or key is wrong.

## 3D Inner Hearing Lab

Choose **无声续句排练廊**. Hear the reference, continue across a genuinely silent gap, and submit pitches and octaves. The unassisted transfer changes key, motif, rhythm and order.

## 3D Guide Tone Chamber

Choose **导向音室**. Move two independent guide-tone lines through a major ii–V–I. Compare octave-only voicings and find a minimum-motion answer in a new key.

## 3D Breathing Score

Choose **演奏约束排练室**. Find the first conflicting half-beat on a scored timeline. Fix breath, bow or held-note conflicts while keeping pitches and protected entrances intact.

## 3D Meter Lock

Choose **五拍闸桥**. Switch a mechanical five-tile bridge between 2+3 and 3+2, then strike the new main beats without a target cue after the regrouping.

## 3D Entrance Gallery

Choose **指挥入场观谱厅**. Read a three-staff score in perspective, distinguish ties and rests from new attacks, and mark the assigned instrument's entrance beyond the cue line.

## 3D Arrangement Atelier

Choose **改编接力工坊**. Reorchestrate an unchanged fourteen-note melody into a different trio, hand off phrases and write support that respects each player's range.

## 3D Version Scanner

Choose **版本证据扫描室**. Compare three traceable BWV 846 source witnesses at a virtual scanner, locate one variant and identify exactly which edition supports it.

## 3D Soundcheck Observatory

Choose **试音观测室**. Operate a digital fader, then compare two independent fictional measurements to see why dBFS does not determine acoustic sound pressure or a safety verdict.

## 3D Development Workbench

Choose **动机展开工坊**. Develop a four-note motif across six measures, with a sequence, fragment, cross-bar augmentation, and linked ending in a fresh meter and key.

## 3D Rights Archive

Choose **音源权利交接库**. Build an auditable recording-only source record in a 3D document cabinet. Verify an artist's CC0 release, then assemble and export a fresh ShareAlike handoff.

## 3D Restoration Bench

Choose **录音修复台**. Restore controlled hum and clicks added to two documented CC0 piano performances, then export a measured PCM WAV.

## 3D Technique Gallery

Choose **作品技法观测厅**. Mark both audible technique and exact score location in four traceable historical excerpts.

## 3D Piping Provenance

Choose **风笛档案转运厅**. Route four named uilleann piping recordings by original event context and attach the supporting archive proof.

## 3D Tie Engraving

Choose **延音制谱台**. Engrave one continuous note under two different beat-grouping rules and hear the effect of a missing tie.

[Production acceptance and device/learner limits](docs/production-acceptance.md).

## 3D Compressor Studio

Choose **压缩曲线工坊**. Set the threshold and ratio and check actual PCM on both sides of the hard knee.

## 3D Contour Relay

Choose **旋律轮廓中继站**. Reconstruct melodic direction through a 3D cable relay and distinguish contour from exact transposition.

## 3D Pivot Composition

Choose **共用和弦写作台**. Harmonize a new bass line by composing with a true shared chord and a confirming cadence in the target key.

## 3D Resonance Forge

Choose **共鸣锻造坊**. Tune and listen to individual voices, then identify qualities in twelve blinded, balanced triads.

## 3D Swing Studio

Choose **摇摆时间工坊**. Move independent offbeat trolleys without changing the pulse or bar length, then match a fresh swing phrase.

## 3D Syncopation Workshop

Choose **切分重构台**. Reconstruct syncopated attacks and sustains over a fixed pulse, where an onset and a tie are independently scored.

## 3D Compound Tide

Choose **六八拍潮汐室**. Mark two dotted-quarter beats per bar on a tidal grid and compare them with 3/4 and six ungrouped eighths.

## 3D Pulse Chamber

Choose **四拍组装室**. Patch four equal quarter-note modules with new subdivisions, then hear the seam stay in time.

## 3D Brass Breath Studio

Choose **铜管分句排练室**. Plan an appropriate brass breath without moving the protected entrance or accompaniment.

## 3D Contrast Workshop

Choose **对比段工坊**. Compose a contrasting B between two exact A statements in a new key and tempo.

## 3D Consent Switchboard

Choose **田野同意调度站**. Route fictional field-recording excerpts by documented consent, scope and evidence rather than the most permissive form.

## 3D Rights Routing Desk

Choose **双层权利调度台**. Clear two separate evidence layers for a fictional reuse: the work and the exact recorded take.

## 3D Listening Evidence

Choose **听辨证据台**. Compare aggregate and stratified evidence, then calculate what missing records really allow you to conclude.

[Specialist pilots and separate acceptance criteria](docs/specialist-pilots.md).

## 3D Suspension Workshop

Choose **延留音对位工坊**. Write 4–3 and 7–6 suspensions with an actual tie while the bass remains fixed. This is a specialist pilot, not part of the frozen common-core numerator.

## 3D Keyboard Voicelab

Choose **三声部键盘工坊**. Hold three independent keyboard lines and compare their attack and release evidence. This is a specialist pilot, not part of the frozen common-core numerator.

## 3D Phrase Gallery

Choose **声乐乐句廊**. Read and shape three singing phrases without masking a protected ensemble reply. This is a specialist pilot, not part of the frozen common-core numerator.

## 3D Shakuhachi Notation Room

Choose **尺八谱读谱室**. Read an original vertical score and use five virtual shakuhachi holes under one documented beginner convention. This is a specialist pilot, not part of the frozen common-core numerator.

## Showcase journey

Choose **音乐会登台路线** to connect contour, engraving and small-ensemble arranging. Only an accepted independent task advances the route. It is a local session activity, not a credential or a replacement for the existing campaign.

## 3D Listening Experiment

Choose **听辨实验设计舱**. Design a controlled, counterbalanced listening comparison with measured nuisance cues. This is a specialist pilot, not part of the frozen common-core numerator.

## 3D Spotting Room

Choose **分镜配乐台**. Score two original fixed-shot scenes while keeping protected dialogue windows genuinely silent. This is a specialist pilot, not part of the frozen common-core numerator.

## 3D Evidence Rehearsal Desk

Choose **排练证据调度台**. Choose evidence-based feedback and a genuinely new retry for a fictional rehearsal sample. This is a specialist pilot, not part of the frozen common-core numerator.

## 3D Release Handoff

Choose **录音交付调度台**. Plan a virtual recording handoff with resource, credit and dependency constraints, and export a local rehearsal manifest. This is a specialist pilot, not part of the frozen common-core numerator.

## Portable local save

Open **Local Save** from the Academy or the Atlas local-record settings to copy supported browser progress and drafts privately. Export first, close other Academy tabs, and preview destination replacement. Browser state does not travel with GitHub code. The tool does not transfer device calibration, showcase session tokens, recordings, or unsaved room work.

## 3D Quartet Expression Room

Choose **弦乐四重奏记谱台**. Notate articulations in two original quartets and export the four parts as MusicXML. This is a specialist pilot, not part of the frozen common-core numerator.

## 3D Early Field

Choose **早期反射测绘室**. Trace valid first-order reflection paths and listen to dry and wet signals in two virtual rooms. This is a specialist pilot, not part of the frozen common-core numerator.

## 3D Ensemble Residency

Choose **室内乐排练驻场**. Read and act on entrance decisions against one continuous transport with three original phrase variants. This is a specialist pilot, not part of the frozen common-core numerator.

## 3D Development Editor

Choose **八小节动机修订台**. Develop and reprise an eight-bar motif, then preserve and compare two versions. This is a specialist pilot, not part of the frozen common-core numerator.

## 3D Sync Conform Lab

Choose **同步校正舱**. Align two timebases, check independent midpoints, and hold delivery on a non-affine mismatch. This is a specialist pilot, not part of the frozen common-core numerator.

## 3D Lyric Prosody Stage

Choose **唱词焦点排练场**. Map alternative lyric underlays onto an unchanged melody, then demonstrate transfer on an original new score. This is a specialist pilot, not part of the frozen common-core numerator.

## Campaign

1. **Foundations** starts with a drum loop, score reading, and writing a melody.
2. **Technique** connects pitch to frequency, trains interval recognition, introduces chord inversions, and asks you to make space for a lead in a stereo mix.
3. **Advanced Writing** adds two studies each in counterpoint, orchestration, and musical form. Play each voice or instrument separately, then hear how it works in the whole piece.
4. **Final Composition** brings those skills together. Write two voices for contrasting themes, instrument the score, and arrange it in ternary or five-part rondo form. Finish the campaign lessons, review the score, and listen through it to submit. You can draft and export a recording before submission.

The final score editor keeps the piano roll and notation in sync. Click to add a note, drag a piano-roll note to move it, or drag its right edge to change its length. Both views share pitch, start, and duration controls and follow the theme during full-score playback. Each voice is monophonic and snaps to sixteenth notes within its four-beat theme. The bass follows the counterline.

Export the full arrangement as stereo WAV, multitrack MIDI, printable PDF, or editable MusicXML. The sheet music is in concert pitch. Earlier drafts open with their original pitches and rhythms.

Progress, lab settings, and the current arrangement save in the browser. Press `?` for keyboard shortcuts.

## Checks

Run `npm test` for the logic suite and `npm run build` for the static site. To run the separate browser acceptance suite, make Playwright and Chromium available, then run `BROWSER_EXECUTABLE=/path/to/chromium node qa/run-all.cjs`. These fixtures exercise the scene-specific learning flows and check all registered entries plus the 55 existing graduate routes. They do not measure human playability or physical-device latency.

## Artwork

The built-in image generator created the [Rhythm Lab hero](assets/rhythm-wave.jpg).

> Use case: stylized-concept. Asset type: hero background for a premium, dark-mode music education game, wide 3:2 crop-safe composition. A single abstract audio waveform rendered as dozens of extremely fine luminous acid-chartreuse filaments, layered into a twisting three-dimensional oscilloscope ribbon. Strong clear waveform silhouette, one dramatic crest toward center-right, one low trough, filaments sweep from low left to high right. Intricate point-grid perspective and very faint dark olive signal traces in the background. Color palette exclusively near-black graphite (#111411) and electric lime (#dffd73), with subdued moss green for depth. Sharp high-end motion graphics and restrained photographic bloom, detailed but minimal, no diffuse fog. Keep the left third very dark and empty so the image can fade naturally into the dark hero background behind HTML text; use the right two-thirds for the art and keep the main crest near the horizontal center-line vertically for a shallow banner crop. No text, no numbers, no glyphs, no logo, no UI, no border, no watermark.
