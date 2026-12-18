# Restoration Bench · Recording provenance and reproducibility (M51)

**Rights gate verified 2026-12-18.** Composer: Johann Sebastian Bach; played by Kimiko Ishizaka. These are excerpts of two actually recorded piano tracks from the 2012 *Open Goldberg Variations* release, not synthesized performances. The [artist’s release declaration](https://kimikoishizaka.bandcamp.com/album/j-s-bach-open-goldberg-variations-bwv-988-piano#about) explicitly puts every track of that recording under Creative Commons Zero and permits all uses. The [original project](https://opengoldbergvariations.org/) explicitly describes the **recording** and score as public domain and the downloads as permitting all uses. This is not an inference from the age of Bach's score or from free streaming. [CC0 1.0 text](https://creativecommons.org/publicdomain/zero/1.0/) covers reuse, modification and redistribution of the released material to the extent stated there. No purchase, third-party service credentials, agreement click-through, or newly requested permission was used.

The album page's separate generic footer points to CC BY 4.0, while its track-specific description and the original project explicitly declare the recordings under CC0. We document that metadata difference rather than infer the rights of the page as a whole. The exact archive records below explicitly identify the tracks; this project redistributes only the recording derivatives, not cover art, booklet, third-party material or a copy of the release page. Attribution is retained for auditability.

## Exact source bytes and derived excerpts

Both original downloads are 44,100 Hz stereo Ogg Vorbis, tagged Artist “Kimiko Ishizaka” and Date “2012”; their track titles in the files match the album. Archived bytes were independently downloaded from the original-file URLs (not the Ogg-to-MP3 transcodes), sizes and SHA-1 matched against Commons structured data, and SHA-256 was calculated locally. No album art, page text, third-party mastering, or other assets are redistributed.

| Track | Immutable archive record | Download bytes / SHA-1 | Source SHA-256 |
|---|---|---|---|
| Aria | [record, rev. 1090765086](https://commons.wikimedia.org/w/index.php?title=File:Goldberg_Variations_01_Aria.ogg&oldid=1090765086), [original Ogg](https://upload.wikimedia.org/wikipedia/commons/4/42/Goldberg_Variations_01_Aria.ogg) | 9,064,070 / `7955e74a97024b64c3ab2e4733e4d72db3654f4a` | `70e465253efee94dada9e0f545b7eda68966d8744ba6d1bf64a2d081fc65a1f3` |
| Variatio 1 a 1 Clav. | [record, rev. 1087540073](https://commons.wikimedia.org/w/index.php?title=File:Goldberg_Variations_02_Variatio_1_a_1_Clav.ogg&oldid=1087540073), [original Ogg](https://upload.wikimedia.org/wikipedia/commons/1/1b/Goldberg_Variations_02_Variatio_1_a_1_Clav.ogg) | 3,713,933 / `eb8e14a725f317e1be93dd22b8c5a77b780442e1` | `1405d704611bcdeecbe74dfccfe3e60db3b34c55dd858b520f1bbccb33cdff57` |

| Bundled file | Source excerpt | WAV size / SHA-256 |
|---|---|---|
| `assets/restoration-bench-aria.wav` | [2.000 s, 9.500 s) | 720,044 bytes / `0fb0f1bde671d9d49d4ab8357c221386d04b776488397f706b005464a7986979` |
| `assets/restoration-bench-variation1.wav` | [1.250 s, 8.750 s) | 720,044 bytes / `ba74957586463412b6d3af8a5489c6b58ac3bc1e7da95bdd6480e7c80bf58c49` |

Both clips contain 180,000 stereo frames (7.5 s) at 24 kHz 16-bit PCM. FFmpeg `7.1.6-0+deb13u1` preparation:

```sh
ffmpeg -v error -i input.ogg -map_metadata -1 -fflags +bitexact \
  -af "atrim=start=2.000:duration=7.5,asetpts=PTS-STARTPTS,aresample=24000:resampler=soxr:precision=28,afade=t=in:st=0:d=0.025,afade=t=out:st=7.475:d=0.025,volume=0.8" \
  -ac 2 -c:a pcm_s16le output.wav
```

Use `start=1.250` for Variatio 1. Resampling, 25 ms boundary fades, and the scalar 0.8 gain provide headroom and avoid trim clicks; there is no synthesized music, reconstructed audio, looping, or copied recording from the guide into the held-out case. The WAVs are derivatives of the *archived lossy copies*, **not** pristine studio masters.

## What is practiced and measured

The model appends deterministic, controlled faults to the actual captured source PCM: stable 50 Hz hum plus three short clicks for Aria; stable 60 Hz hum plus four different clicks for Variatio 1. They are **not defects in the original recordings**. The browser's processing works from noisy waveforms only: selectable zero-phase narrow notch, local peak detection in user-selected half-second windows, cubic interpolation from surrounding observed samples, and deliberately damaging wide and low-pass alternatives for comparison. The held-out file has different music, hum frequency, click time pattern and amplitude; no target windows are pre-marked.

Fixture evaluation separately measures known-hum residual, worst added click-window error, music-outside-clicks relative error, and worst first-difference error over 14 automatically selected strong source-transient neighborhoods. These are dB ratios against the fixed excerpt with known injected ground truth, not general perceptual or archival validation. Format-, extent-, and threshold-checked output is generated locally as actual PCM WAV; no recording or output is uploaded. Timing is kept sample-aligned. The original recorded performance is not re-created, and this is not a tool for arbitrary private audio, clipped peaks, missing audio, or unknown real-world noise.

The optional provenance JSON pairs with its educational WAV by SHA-256 and carries the precise track credit, two source evidence links, archive revision, clean input hash, injected fault description, applied processing and post-encoding quality evidence. It is generated locally; nothing is uploaded.
