# Portrait 9:16 composition

Native canvas **1080 × 1920 at 30 fps**. The preview is the same composition rendered at scale 0.5 (540 × 960), so
layout is identical; never design at a different size.

## Safe areas (Shorts / Reels / Moments UI)
```
y 0 ─────────────── top UI (status, channel)          avoid text
y 230 ─┬─────────── on-screen text zone (place/date card top-left, titles)
       │            subject / action zone (camera framing targets the middle third)
y 1150 ┼─────────── captions (centred ~1190, max 2 lines)
y 1500 ┴─────────── bottom UI (title, buttons, music)  avoid text
x: keep text within 90 … 990 (right edge has like/comment buttons)
```
The overlays already respect these numbers; the storyboard's job is to put the **subject** in the middle third.

## Framing for vertical
- The vertical field of view is 50°. A standing person at ~8 m fills ~¼ of the height (wide); at ~3 m the head and torso
  fill the frame (close).
- Prefer **vertical subjects**: a person, a flagpole, a mountain, a helicopter rising. Wide horizontal scenes
  (a runway, a ship broadside) need an angle (`orbit_lite`, `low_angle`, `aerial`) so the frame isn't mostly empty sky.
- Group shots: stagger actors in depth (z) rather than spreading them in x; x beyond ±2.5 m falls off a close frame.
- Keep characters' heads below y≈1150 in close-ups so captions don't cover faces.

## Camera vocabulary (`scene/camera.ts`)
| move | use for |
|---|---|
| `establish_glide` | opening/place: high and wide, gliding down and in |
| `push_in` | emphasis on a person or object |
| `lateral` | journeys, marches, convoys (pair with `walkTo`) |
| `crane_up` | arrival, hope, reveal of scale |
| `static_creep` | dialogue-free beats, interiors, solemn moments |
| `orbit_lite` | groups, memorials |
| `low_angle` | dignity, aircraft overhead |
| `close_up` | introducing the protagonist (generic figure) |
| `aerial` | geography without maps |
| `follow` | walking alongside a character (needs `focus` = actor index + `walkTo`); `side` +1 = walks screen-right |
| `follow_behind` | from behind as a character walks away: into a tent, through a door, toward the horizon |
| `lead` | the camera backs away in front as a character walks toward it: coming out of a tent or door |

`framing` (`wide / medium / close`) scales distance; `side` (±1) alternates screen direction. Keep it consistent within a
sequence for continuity, flip it to mark a change of place or time. On follow moves an unset `side` carries over from the
previous shot, and the validator warns when the same walker flips direction between two `follow` shots.

Walkers turn automatically relative to the camera: walking away shows their back, walking toward the camera shows their
front, otherwise a profile in their screen direction.

## Inside / outside (tents)
`env_tent_camp` / `env_tent_camp_snow` (outside) and `env_tent_interior` (inside) are the **same tent**:
- outside, the doorway is at `x 0, z -2.5`; inside, it is at `x 0, z 3.5`.
- Walking in: outside shot, walker `walkTo [0, -2.4]` with `follow_behind` → next shot `transition: "doorway"`, inside,
  walker from `[0, 3.4]` with `lead`.
- Walking out: inside, walker `walkTo [0, 3.4]` with `follow_behind` → `transition: "doorway"`, outside, walker from
  `[0, -2.4]` with `lead` or `follow`.
- The validator checks the doorway positions and warns if the cut is not motivated. Inside a tent avoid `aerial`,
  `crane_up`, `establish_glide` (the roof holds the camera down).

## Pacing
- One shot per 1–3 narration lines; shots start on their first line (the engine computes timing from narration).
- Hook shot (L01) must be visually striking within the first second.
- Cuts: `transition` per shot. `dip` (default, a 5-frame dip, for a new place or time), `cut` (hard cut, same place),
  `doorway` (a dark canvas wipe across the cut, for walking into or out of a tent or a door). No other transitions.
