# Animation and rendering

Stack: **Remotion 4 + @remotion/three + react-three-fiber + three.js**, in `studio/`. The CLI resolves the episode into
a **render plan** (`renders/<profile>/plan.json`: frames per shot, resolved asset params, captions, reveal, slate,
banners); the composition `DefenceShort` only plays it back — no decisions, no network at render time.

## Commands
```
node studio/cli/ids.mjs render <episode.json> --profile preview                 # 540x960, fast
node studio/cli/ids.mjs render <episode.json> --profile preview --stills 30,600,1500
node studio/cli/ids.mjs render <episode.json> --profile final                   # 1080x1920 (gated)
node studio/cli/ids.mjs render <episode.json> --profile low_memory              # 1080x1920, concurrency 1, no AA/outlines
node studio/cli/ids.mjs qa <episode.json> [--profile final]
node studio/cli/ids.mjs benchmark <episode.json> --seconds 10 --gl angle,swiftshader --profiles preview,final
npm --prefix studio run studio                                                  # Remotion Studio (interactive)
```

## Profiles (`studio/ids.config.json → render.profiles`)
| profile | output | AA | outlines | concurrency | crf | particles |
|---|---|---|---|---|---|---|
| preview | 540×960 | off | on | 2 | 28 | 0.5 |
| final | 1080×1920 | on | on | 2 | 18 | 1.0 |
| low_memory | 1080×1920 | off | off | 1 | 20 | 0.5 |
| high_quality | 1080×1920 | on | on | 4 | 16 | 1.0 (stronger machines; still no shadows/post) |

`--gl` / `IDS_GL`: `angle` (GPU via Direct3D on Windows, default), `swiftshader` (CPU only — slow but works with broken
GPU drivers), `angle-egl`, `vulkan`. Remotion's temp files go to `studio/.remotion-tmp` (set `REMOTION_TMP` to move it).

## Timeline model (computed, never hand-edited)
- Narration lines are laid out from measured Cartesia timing (or an estimate for drafts).
- Each shot starts at its first line and ends where the next shot starts; the first shot starts at 0.
- The **reveal** starts at the start of `reveal.lineId` and lasts `max(narration end + 0.6 s, start + holdSeconds)`,
  which must be 5–12 s. Captions are hidden during the reveal (the name card carries it).
- The **source slate** follows for `credits.slateSeconds` (2–5 s, default 2.5).
- Total must be 60–100 s (validator + QA enforce it).

## Motion
- Camera moves are smootherstep-eased presets (see `portrait-9x16-composition.md`).
- Characters: billboards facing the camera; walk/march/wave cycles at 8 quantised phases; `walkTo` moves an actor across
  the shot. Walkers pick their card from the camera: back view when walking away, front when walking toward the camera,
  otherwise a profile facing their screen direction.
- Follow cameras (`follow`, `follow_behind`, `lead`) track the focused walker at walking speed; interiors keep the camera
  inside the room or tent. See `portrait-9x16-composition.md` for walking into and out of tents.
- Vehicles: `flyby / taxi / drive / sail` interpolate `from → to` (nose follows the path), `hover` bobs, `parked` is
  static; helicopter rotors spin.
- Flag waves with a cheap vertex sine (no physics).

## Performance habits
- Keep it to one environment per shot and ≤ 12 actors in view (≤ 24 allowed).
- Use `preview` and `--stills` while iterating; render `final` once.
- If renders crash or crawl: `--profile low_memory`, then `--gl swiftshader`, then close the browser and other apps.
- Measured results are written to `renders/<profile>/render-log.json` and `productions/benchmarks/`. Report only measured
  numbers, with the machine they were measured on.
