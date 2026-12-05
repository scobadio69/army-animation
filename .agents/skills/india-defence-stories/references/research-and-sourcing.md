# Research and sourcing

Every claim in a pitch or script must trace to a source you actually opened and read. This file is the protocol. `ids validate` enforces the structural parts; you must do the judgement parts honestly.

## 1. Source hierarchy (prefer higher; corroborate across levels)
| `sourceClass` | Examples | Use |
|---|---|---|
| `primary_official` | Ministry of Defence / PIB releases, service HQ histories, gallantry citations published in the Gazette of India, official biographies | Institutional facts, award citations. Attribute interpretations ("according to the official citation…"). |
| `primary_record` | Declassified files, war diaries, unit histories, archival documents | Strong but needs context; note where the record is partial. |
| `court_or_parliament` | Court judgments, commission/inquiry reports, Lok Sabha / Rajya Sabha questions and answers | Very strong for what was established or officially stated. |
| `academic` | Peer-reviewed work, university press books | Context, interpretation, corroboration. |
| `book` | Established histories, regimental histories, biographies from reputable publishers | Good; record page numbers when you have them; say if you could not see the full text. |
| `reputable_news` | Established newspapers, wire services, broadcasters | Corroboration and dates. Check whether the piece just repeats another outlet. |
| `reference_work` | Encyclopaedias, Wikipedia | **Lead only.** Follow it to the sources it cites; never cite it as the only support. |
| `memoir_interview` | Autobiographies, verified interviews, oral histories | First-person detail, but memory can be wrong; label as `oral_history` or `attributed`. |
| `secondary_aggregator` | Listicles, explainer blogs, "facts" sites | Leads only. Never sole support. |
| `social_media` | Posts, viral videos, forwards | Leads only. Never support. |

**AI output is never a source.**

### Independence
Two articles are not independent if one copies the other, or both repeat the same original claim (e.g. both quote the same speech). Record `derivedFrom` when you can see the chain. "Confirmed" needs **two independent** sources, or one `primary_official` / `primary_record` / `court_or_parliament` source that directly states the fact.

### Fully read
Set `fullyRead: true` only when you opened the page or document and read the passage you rely on. Search-result snippets, paywalled abstracts and AI summaries are `fullyRead: false`. A claim cannot rest only on sources with `fullyRead: false`.

## 2. Evidence labels (`claims[].status`)
| Label | Meaning | Allowed in narration? |
|---|---|---|
| `confirmed` | Two independent sources, or one authoritative primary source that states it directly | Yes, as fact |
| `well_supported` | Reputable reporting or scholarship, no credible contradiction, but not fully confirmed | Yes, as fact, if not central; prefer light attribution |
| `attributed` | It is a fact that a named source said X; X itself is not confirmed | Only with attribution: "Unke apne shabdon mein…", "according to the official account…" |
| `disputed` | Credible sources disagree | Only by presenting the disagreement |
| `single_source` | One source; no corroboration found | Only attributed ("ek report ke mutabik…") and never as the turning point |
| `oral_history` | Recounted by a participant or witness, not independently checked | Only attributed ("Baad mein unhone bataya ki…") |
| `popular_anecdote` | Widely retold; origin unclear or unverifiable | Only as a story about the anecdote ("Ek kahani mashhoor hai… lekin iska koi pakka saboot nahi milta") or leave it out |
| `unverified` | No credible support | **No** |
| `excluded` | Deliberately removed (unsafe, unverifiable, irrelevant) | **No** |

Lines that use a claim labelled `attributed`, `disputed`, `single_source`, `oral_history` or `popular_anecdote` must set `framing` (`attributed` / `disputed` / `anecdote`). The wording must make the status audible to the viewer. `ids lint` checks that the framing is present; you check that the words actually carry it.

## 3. Dates
- `eventDate` is when the event happened. Give a precision (`day`/`month`/`year`/`decade`/`approximate`).
- Each source's `publishedDate` is when that source was published. If it is unknown, write `"unknown"` and explain in `dateNote`.
- Each source has an `accessedDate` (the day you read it).
- Never present a newly published article as a new event. Check whether a "new" story is an old event resurfacing.

## 4. The claim ledger
`episode.json → research.claims[]` is the single list of every material claim:
```json
{ "claimId": "C07", "text": "...", "status": "confirmed", "sourceIds": ["S02", "S05"], "central": true, "note": "..." }
```
Every factual narration line in `script.lines[]` lists `claimIds`. A claim with status `excluded` or `unverified` must not be used by any line (`ids validate` fails if it is). Put details you deliberately dropped in `research.excluded[]` with a reason. That shows the work and stops them drifting back in.

Visual reconstruction is tracked separately: each shot has `accuracyNote` and `reconstruction: true/false`. A wide snowfield doesn't claim that a battle happened there, but any shot that implies a specific place, uniform or vehicle needs a note.

## 5. Workflow per candidate story
1. Find leads: news archives, PIB, Gazette, parliamentary Q&A, regimental and service history pages, books, academic work, credible interviews.
2. Open each source. Note publisher, author, publication date, access date, and the excerpt that supports the claim.
3. Write each claim and give it a label. Look for contradicting accounts on purpose.
4. Sort out names, ranks **at the time of the event**, unit designations and places. Ranks and titles change over a career. Use the period-correct one and avoid anachronisms.
5. Decide the reveal: who or what is revealed, and whether a properly licensed photograph exists (see `characters-and-costumes.md` §5).
6. Write the risks (legal, privacy, sensitivity, copyright).

## 6. Worked standard: the Ajit Doval "ear" anecdote
The story often told is that, while undercover in Pakistan, Ajit Doval was noticed by a man who saw his pierced ear and recognised him as a Hindu.

How to treat it:
- **Attributed, not confirmed.** Look for a first-hand attributable account, such as a recorded talk or interview in which Doval tells it himself. If you find and watch or read it, the claim is `attributed` (or `oral_history`). It is a fact that he recounted it; the anecdote itself still has no independent corroboration. Cite the specific recording, with its date and publisher, not a blog that retells it.
- **Third-hand only.** If only listicles, forwards or uncited articles carry it, the label is `popular_anecdote`. Either leave it out, or tell it explicitly as a widely told story with no firm evidence.
- **Never invent the room, the man's words, the sequence, how long he was undercover, the disguise details or the outcome** beyond what the attributable account says. Do not dramatise it as an on-screen conversation with invented dialogue.
- Narration pattern if used: "Ek kissa jo khud Doval ne ek public talk mein sunaya tha…" (only if verified), or "Internet par ek kahani bahut ghoomti hai… lekin iska koi independent record nahi milta."
- The general facts of his career (positions held, awards) come from official sources and can be `confirmed`. Keep them separate from the anecdote.

Apply the same standard to every "secret mission" or intelligence legend. The anecdote can be the story ("why this legend persists"), but it is never silently upgraded to fact.

## 7. Red flags: slow down
- The only sources are YouTube videos, Quora, forwards or "facts" pages.
- Exact dialogue from a classified or undercover setting.
- Very precise numbers with no primary source (casualties, distances, durations).
- A story that flatters one side and demonises another with no documentation.
- A death, award or identity claim about a living private individual.
- Claims about current deployments or ongoing operations: do not research or narrate operational detail at all.

## 8. What the dossier must contain
`research-dossier.md` (template in `resources/templates/research-dossier.md`):
- summary and timeline at a non-operational level;
- the source table;
- the claim ledger (it mirrors `episode.json`);
- disagreements;
- excluded claims with reasons;
- visual reconstruction notes;
- reveal image provenance;
- a credits note for the video description.
