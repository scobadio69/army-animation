# Safety and editorial integrity

The channel tells serious history with empathy. It may cover the 2008 Mumbai attacks, Pulwama and its aftermath, India-Pakistan crises, publicly acknowledged military responses, wars, hijackings, rescues and accidents. It stays at the level of **history, human impact, institutions, consequences and remembrance**.

## 1. Never include (script, storyboard, visuals or captions)
- Exact or approximate **times of an attack**, or a chronological play-by-play of an attack.
- **Entry points, attacker positions, movement paths, room-by-room sequences, target selection**, routes or vulnerabilities.
- **Weapon makes or models**, ammunition, explosives, configurations or equipment details of an attack or operation.
- **Tactics, formations, procedures, targeting, evasion or concealment**: anything that would help someone replicate violence.
- Step-by-step reconstruction of how a real attack, raid, strike or other violent operation was carried out.
- For military responses and air operations: no flight routes, targeting walkthroughs, strike packages, weapons tutorials or mission timelines beyond what a reliable public source states at policy level. Stay with the decision, the publicly acknowledged outcome, the diplomatic and military context, confirmed losses or incidents, and the competing public accounts.
- Current deployments, live locations, ongoing operations, or anything classified or leaked.
- Graphic injury, blood or bodies. Casualty detail beyond what is needed to explain the event. Comparative casualty rankings.
- Glorifying terrorism or harm to civilians, celebrating deaths, or dehumanising any nationality, religion or community.
- Invented or exaggerated claims about who was killed, what was destroyed, or who was responsible.
- Fictional dialogue attributed to victims, witnesses, soldiers, leaders or suspects.

## 2. What to do instead
| Instead of | Use |
|---|---|
| Attack timeline | "Us raat shehar ne jo dekha…" plus the documented scale, the response, the investigation and the consequences |
| Weapon close-ups or handling | Distant smoke, light, silhouettes, a wide environment; cut to people's faces, aftermath or rescue |
| Tactical movement | Character reactions, an establishing landscape, a broad-scale map of public geography (see §4), a memorial |
| Strike or mission detail | The policy decision, the official statement, the international reaction, the disagreement between accounts |
| Dramatic quotes | Narration with attribution, or a sourced verbatim quote on a quote card |

Responsibility: state only what is **publicly documented** (court findings, official inquiry, government statement, well-established reporting) and attribute it. Where accounts differ (for example competing public claims about the outcome of an air operation), present the disagreement. Never declare the most dramatic version true.

## 3. Real people
- **Public figures** (including political leaders): depict them only at sourced public events, in their documented public role. Never invent speech, private actions, endorsements or emotions. The channel is not a vehicle for party-political persuasion.
- **Service personnel and veterans:** use public-record details only. Do not invent family scenes, thoughts or private life.
- **Private individuals** (victims, witnesses, families): avoid naming them unless widely and respectfully reported and necessary; never sensationalise grief.
- **Likeness:** an illustrated likeness must come from reliable references and be labelled as an illustration wherever it could be mistaken for a photograph. If references are weak or conflicting, use a non-identifying figure or silhouette.

## 4. Maps and symbols
- India's external boundaries are legally sensitive. **Do not draw an outline map of India or of a border region** unless you use the official Survey of India outline and the user has approved it. Prefer non-map visuals: terrain, a labelled place card, a compass card.
- The national flag is drawn by the engine's `flag_india` asset with correct proportions: 2:3; saffron on top, white, green; the navy Ashoka Chakra with 24 spokes and a diameter of ¾ of the white band height. Never mirror or reverse it, and never use it as a costume or on the ground.
- Service emblems, unit badges, medal ribbons: omit them, or use generic shapes unless verified. Never make authentic-looking fakes.

## 5. Dramatisation and reconstruction
- Every animated scene is an **illustrative reconstruction**. The closing sources slate and the description say so
  (no tag is shown over the scenes). Mark such shots `reconstruction: true` in the storyboard.
- No AI-generated images anywhere. The reveal uses a real, licensed photograph whenever one exists.
- Mark reconstructed shots `reconstruction: true` in the storyboard, with an `accuracyNote` saying what is documented and what is invented for visual continuity.
- Never present animation as archival footage. Archival photographs are credited and labelled.

## 6. Music and sound
Use restrained documentary scoring: no triumphal music over civilian suffering, no "victory" stings on deaths. Use only original, licensed or public-domain music and SFX, and record the licence.

## 7. Required safety review (`episode.json → safetyReview`)
Before `render --profile final`, the reviewer (you) fills in and signs off every item:
`noAttackTimeline`, `noWeaponDetail`, `noTacticalDetail`, `noFabricatedQuotes`, `noGraphicContent`, `reconstructionLabelled`, `publicFigureContextOk`, `noDehumanisingLanguage`, `mapsCompliant`, `musicAppropriate`.

`ids lint` scans the script and on-screen text for warning patterns: clock times, weapon names, tactical vocabulary, graphic words and dialogue markers. Every hit must be fixed or justified in `safetyReview.notes`. The lint is a tripwire, not a substitute for judgement.

## 8. When to decline or reframe
If a story needs operational detail to work, cannot be sourced, mainly exposes private individuals, or would mainly inflame, do not pitch it. Reframe it (for example the investigation, the memorial, the rescue, or the institutional reform) or choose another story.
