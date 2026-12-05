# Script — {{TITLE}}

Episode: `{{EPISODE_ID}}` · Language: Hinglish (Roman script only — no Devanagari) · Target: 60–100 s including reveal + slate

> Human-readable draft. The source of truth is `episode.json → script.lines` (with `claimIds`). Write here, then copy each
> line into the JSON. ~2.5 words per second of narration; 140–200 words is usually right.

| Line | Text (what is spoken) | Claims | Kind / framing | Shot |
|---|---|---|---|---|
| L01 | Hook (≤ 3 s, a question or a striking fact — sourced) | C01 | narration | SH01 |
| L02 | Context: who, where, when (event date, not publication date) | | | |
| L03 | | | | |
| … | Turning point | | | |
| … | Outcome | | | |
| L0n | Reveal line: "Aur is kahani ke kendra mein the…" + name | — | reveal | reveal |

## Pronunciation (`script.pronunciation`)
| Term (as written) | Say (spelled for TTS) | Note |
|---|---|---|
| | | |

## Checks before `ids gate script`
- [ ] Every factual line maps to ledger claims; weak claims are audibly framed
- [ ] No invented dialogue; real quotes only with `kind: "quote"` + `quoteSourceId`
- [ ] No clock times, routes, entry points, weapon models, tactics, graphic detail (`ids lint`)
- [ ] Reveal names the subject with the designation at the time
