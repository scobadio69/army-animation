# Visual style bible

The look is **flat, warm, respectful 3D-cartoon documentary**: unlit low-poly worlds with baked shading, hand-drawn 2D
toon characters on billboards, bold ink outlines, and clean typography. It must read clearly on a phone and render on a
low-spec PC. It should feel dignified: these are stories about real service and loss.

## Engine rules (what keeps it cheap and consistent)
| Thing | Rule | Why |
|---|---|---|
| Lighting | None at render time. `MeshBasicMaterial` + vertex colours baked once from a fixed sun (`engine/geo.ts → bake`) | No lighting cost; identical look on any GPU |
| Shadows / AO / SSR / DOF / bloom / motion blur / post-processing | **Never by default.** Not in the code (a test enforces it) | Integrated-GPU target |
| Time of day | `day / dawn / golden / overcast / night` → sky gradient + fog colour + a material tint (`scene/environments.ts → SKY`) | Mood without lights |
| Atmosphere | Linear fog; weather = cheap point particles (`snow / rain / dust`) scaled by the profile's `particles` | Depth for free |
| Outlines | Inverted-hull ink outline on vehicles and props when the profile's `outline` is true | Matches the 2D cast |
| Characters | The repo's own 2D toon cast (`engine/toon.ts`), drawn into cached canvas textures; walk cycles quantised to 8 phases | Crowds cost a few textures |
| Draw calls | One merged mesh per environment; a handful per shot | Low-spec |

## Palette
- Ink (outlines): `#241726`
- Text: white; accent red `#e3262e` (title-card bar, rules); gold `#ffd84d` (spoken word, designation); dark slate `#141018`
- Service colours are **generic approximations** (olive for army, white/navy for navy, blue-grey for air force). No
  regimental or unit-specific colours unless sourced and noted in the asset's `accuracy.notes`.
- Flag: only via `prp_flag_india` (geometry unit-tested: 2:3, equal bands, navy 24-spoke chakra ¾ of the white band).

## Tone rules
- Calm camera, slow moves; no shaky-cam, no "action-movie" framing of violence.
- Loss is shown by absence and symbols (an empty place, a memorial, a wreath, a lowered gaze), never by bodies or injuries.
- Real people are not caricatured. Generic figures stand in for them; the identity reveal uses a **real, licensed
  photograph**. Only when no photograph exists at all, a hand-made illustration credited as "Illustration". AI-generated
  images are never used (the validator refuses them). Nothing on screen should look AI-generated.
- Mark reconstructed scenes `reconstruction: true` in the storyboard (it is recorded, not shown as a tag during the
  scenes). The closing sources slate and the description say the scenes are illustrative reconstructions.

## Typography (DOM overlays, `overlays/Overlays.tsx`)
- One condensed display face (Bahnschrift, built into Windows; fallbacks for other systems) plus Segoe UI for small text.
  No boxes and no dark tints behind text: legibility comes from soft shadows and a thin dark outline.
- No em or en dashes anywhere on screen (they are stripped at render time and the validator flags them in the script):
  write a comma or a full stop.
- Captions: white, ≤ 6 words per chunk, balanced line breaks, the word being spoken highlighted in gold, centred y≈1180.
- Place / date / label (`onScreenText`): a top-left title card. A red bar grows, the name wipes out from behind it in
  tracked capitals, an optional sub-line follows. Write `"MAIN | sub-line"` for two lines, e.g. `"Forward Post | Ladakh, 1987"`.
- Title (`kind: "title"`): centred, tracking in, with a red rule underneath.
- Reveal: a **polaroid**. A camera flash, the print drops in and settles at a slight angle, the photo develops like an
  instant print, the name is handwritten on the white margin above a thin tricolour line, then the designation (gold),
  the name, a red rule, the one-line ID and the credit + licence come up underneath. The scene behind softly blurs.
- Sources slate: numbered sources with a red bar heading.
- System fonts only, no network fonts, so renders are offline and deterministic.
