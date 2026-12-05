# Characters and costumes

## Who may appear, and how
| Who | How | Record |
|---|---|---|
| The real subject (person-led story) | A **generic figure** during the story; the real face appears **only** in the reveal, as a licensed photo or a disclosed illustration | reveal.image with credit + licence |
| Other real, named people | Generic figures; never a caricature of a real face; no invented dialogue | `realness: real_person` only if a likeness is attempted, with references and `likenessConfidence` |
| Unnamed participants | Generic figures | `realness: generic` / `anonymous_composite` |
| Adversaries | Not depicted as people; use place, weather and consequence instead | — |
| Civilians / victims | Dignified, non-graphic, never identifiable private individuals | — |

## The toon cast (`studio/src/engine/toon.ts`)
The repo's own flat 2D cast, extended with generic service headgear. An `Outfit` is plain data, so new looks are JSON, not code:
```json
{ "jacket": "#5b6a43", "pants": "#4d5a39", "boots": "#241726", "hat": "helmet", "belt": "#6b5a3e",
  "hatColor": "#4f5d3c", "hatBand": "#7a2430", "badge": "#d8b24a", "skin": "#c99067", "moustache": "#2a201a",
  "build": "adult", "rifle": false }
```
Headgear available: `peakcap`, `fieldcap`, `beret`, `helmet`, `patka`, `sailor`, `flight_helmet` (plus the original
`cap`, `hair`, `shako`, `tophat`, `bonnet`). Poses: `stand`, `walk`, `march`, `sit`, `wave`, `look`. Expressions come from
`toon.ts → Expr` (`neutral`, `stern`, `grin`, `laugh`, `nervous`, `shock`, `relief`, `relief_open`, `dazed`, …).

## Accuracy rules for uniforms
- Default to **generic** service dress: correct service colour family, no rank insignia, no unit badges, no medals.
- Add a period detail only if a source shows it, and say so in `accuracy.notes`; otherwise keep it generic and let the
  reconstruction disclosure (sources slate + description) carry the honesty.
- Turbans/patkas: respectful, plain, in the service colour unless a sourced regimental colour is known.
- `rifle: true` draws only a generic rifle silhouette at rest (never a real make/model, never aimed or firing).
- Ages, builds and skin tones should reflect the people involved; vary them across a group (`skin`, `moustache`, `build`).

## Making a new character
1. `ids assets:find <words>` — reuse first (35 generic library assets ship with the studio).
2. If nothing fits, copy the closest record into `productions/episodes/<id>/assets/` with a new `assetId`, change the outfit
   params, set `status: "pending_review"`, fill `accuracy` and `provenance`.
3. Render stills (`ids render <ep> --profile preview --stills 30,600`) and review; then set `status: "approved"`.
4. If it's reusable, move it to `studio/library/assets/character/`.
