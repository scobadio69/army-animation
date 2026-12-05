# Assets and environments

Everything a shot uses is an **asset record** (`resources/schemas/asset.schema.json`) — characters, environments,
vehicles, props, images, audio. The renderer only draws approved records. Search before you build:
```
node studio/cli/ids.mjs assets:find snow mountain
node studio/cli/ids.mjs assets:validate
```

## Where records live
| Scope | Folder | Override rule |
|---|---|---|
| Reusable library | `studio/library/assets/<type>/<assetId>.json` | — |
| One episode only | `productions/episodes/<id>/assets/<assetId>.json` | overrides the library copy only with a higher `version` |

`studio/library/seed-library.mjs` regenerates the 35 generic starter assets.

## Starter library
- **Environments** (`proc-environment`, procedural, seeded): `env_himalaya_snow`, `env_desert`, `env_coast`, `env_airfield`,
  `env_city`, `env_village`, `env_forest`, `env_command_room` (interior, blank screens), `env_memorial`, `env_parade_ground`.
- **Vehicles** (`proc-vehicle`, generic silhouettes, no weapons, no markings): `veh_transport_aircraft`, `veh_fighter_jet`,
  `veh_helicopter`, `veh_patrol_ship`, `veh_truck`, `veh_jeep`.
- **Props** (`proc-prop`): `prp_flag_india`, `prp_tent`, `prp_crates`, `prp_wreath`, `prp_signpost`, `prp_campfire`,
  `prp_memorial_stone`, `prp_bench`.
- **Characters** (`toon-card`): army officer/soldiers (helmet, field cap, beret, patka), navy officer and sailor, air force
  pilot and officer, civilian man and woman.

## Rules
- **Generic by default.** Procedural places are not likenesses of real places; vehicles are not replicas of real types.
  If the story needs a recognisable specific (an aircraft type, a ship class), say so in `accuracy.notes`, keep it a
  silhouette, and never add weapon detail.
- **No maps of real borders.** Geography is shown with terrain, not outlines (see safety rules). The command room has blank screens.
- **Provenance is mandatory**: `original_code`, `licensed`, `public_domain`, `official_with_terms`, `user_provided` or
  `ai_generated` (then `provider` + `prompt` are required). An approved asset may not have an unknown licence.
- **Review status**: `requested → pending_review → approved | rejected (with rejectionReason)`. Render gates refuse any
  shot whose assets aren't approved.
- **Reveal images** are files in the episode folder (`assets/…`), referenced from `reveal.image` with `kind`
  (`photograph` / `illustration`), `credit`, `licence`, `sourceUrl`, `aiGenerated`. Prefer: official photo with clear terms →
  public-domain/CC photo (credit exactly as required) → original illustration, disclosed on screen. Never pass off an
  AI image as a photograph (the validator refuses it).

## Adding a new environment kind
Environments are code in `studio/src/scene/environments.ts` (one merged mesh per kind). Add a `case`, keep it to a few
hundred primitives, keep the stage area (|x| < 5, z > −6) clear for actors, then add a library record with
`renderer.params.kind`. Render stills to review.
