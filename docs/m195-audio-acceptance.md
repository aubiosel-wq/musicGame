# M195: strict real-time WebKit acceptance

The independent Chromium matrix tests the full original three-source scene and all decoder/capture diagnostics at native 48 kHz OfflineAudioContext. The Linux WebKit 26.5 offline gate was **not** a pass. Its actual first staged attempt failed six of 37 transports (guide A narrow stereo, guide A wide fold and Side; transfer inverted-right fold, transfer A wide Mid and right). Displacements included exact 128-frame shifts; the same fault reproduced in a composed diagnostic using only WebKit's bare AudioBufferSourceNode, with the game renderer removed. Fresh pages within one later browser process reduced but did not eliminate the effect. Neither isolated offline successes nor the live protocol below reclassify that failed release attempt.

The separate real-time gate uses trusted local browser activation and a native AudioContext that must honor exactly 48,000 Hz. It captures the game renderer's two software graph channels in a passive AudioWorklet using currentFrame, prior to any system or device output. The tap's output is silence. No microphones, instrument, recordings or off-site resources are used; this does not certify hardware, hearing, acoustic room simulation or an operating-system mix.

The full mode checks all 37 original valid/diagnostic transports: two placements at two widths in both rooms in stereo and explicit fold, eight named solo views, and all 13 diagnostic foils. It then includes six separately labeled bounded CPU-contention rows for the conditions that failed the old staged offline run, and one distinct contended true mid-clip cut. Each signed sample stream runs at full original duration. An independently synthesized test-side virtual placement, waveform, encoder and common gain are checked within bounded Float32 comparison error; actual captured software playback must match each guarded runtime channel sample exactly at the expected absolute frame. The cut checks the entire preserved prefix and silent suffix against the real observed native stop quantum. Clock coverage gaps, unexpected native sample values, unavailable 48 kHz, inadequate controlled stress, or missing rows fail closed and remain recorded. There are no automatic discard/retries.

With existing Playwright and its installed Chromium/WebKit engines:

```sh
QA_BROWSER=chromium node qa/mid-side-capture-bay-pcm.cjs
QA_BROWSER=webkit node qa/mid-side-capture-bay-live.cjs
```

These commands default to the full respective gates. `QA_MODE=quick` for the live fixture is a five-row diagnostic only and cannot substitute for the full stage. Set `QA_TREE` when testing a separate source/build root. Live full scope is serial and takes approximately four to five minutes. Both fixtures emit numeric JSON, without writing audio/PCM or user files.
