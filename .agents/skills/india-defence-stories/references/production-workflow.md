# Production workflow (stages A-K)

`ids` = `node studio/cli/ids.mjs` (run from the repo root). `<ep>` = `productions/episodes/<episodeId>/episode.json`.

## Episode state machine (`episode.status`)
`approved → researched → scripted → storyboarded → assets_ready → voiced → timed → preview_rendered → qa_passed → final_rendered → delivered`, plus `blocked` and `cancelled`.

- The engine moves `status` forward only when the matching gate passes.
- Editing the script after `voiced` invalidates the voice (the text hash changes): `ids gate <ep> render-final` fails until you run `ids tts` and `ids timing` again.
- `blockers[]`: `{ stage, reason, needs }`, e.g. `{ "stage": "G", "reason": "CARTESIA_API_KEY not set", "needs": "user to set the key" }`.

## 0. Approval (hard gate)
Only after the user has named a pitch in their own message:
```
ids approve productions/pitches/<date>/pitch-batch.json <pitchId> --user-said "<user's exact words>"
```
This creates `productions/episodes/<episodeId>/` with `episode.json` (copying the pitch's sources and claims), `research-dossier.md`, `SCRIPT.md` and `assets/`. It also updates the batch (`status: selected`) and the content log. **Never run it on your own initiative.**

## A. Research lock
- Finish `research.sources[]`, `research.claims[]`, `research.excluded[]` and `research.uncertainties[]` in `episode.json`, and the human-readable `research-dossier.md`.
- Resolve or disclose every material uncertainty. Choose the reveal subject and image (licence recorded).
- `ids validate <ep>` must pass. Then set `status: "researched"`.

## B. Narrative
- Write `script.lines[]` (with `lineId`, `text`, `kind`, `claimIds`, `framing` when needed) and `script.pronunciation[]`. Mirror them in `SCRIPT.md`.
- `ids gate <ep> script` checks that research is locked. `ids lint <ep>` runs the safety and integrity lint.
- The target length is set by the estimate printed by `ids validate`; the real length comes in stage G.

## C. Storyboard
- `storyboard.shots[]`: each shot lists `lineIds`, `purpose`, `environment` (a library preset), `timeOfDay`, `camera.move`, `actors[]`, `vehicles[]`, `props[]`, optional `onScreenText`, `audioCue`, `accuracyNote` and `reconstruction`.
- Compose for 9:16 (see `portrait-9x16-composition.md`). Shot times are filled in automatically from narration timing in stage G (each shot starts with its first line). Set `minSeconds` to stretch a shot.
- The reveal and source slate are generated from `reveal` and `credits`; you don't storyboard them as shots.

## D. Asset plan
- `ids assets:find <words>` searches the library (`studio/library/assets/**`). Reuse approved assets.
- Anything missing: copy `resources/templates/asset-brief.md` into `productions/episodes/<id>/assets/<assetId>.brief.md`, create the asset JSON with `status: "requested"`, and list it in `episode.assets[]`.
- `ids gate <ep> assets` fails while any referenced asset is not `approved`, or while a reveal image has no licence or credit.

## E. Visual generation
- Use the connected Antigravity/Gemini image tools **only for missing assets**. Inspect which tools and models are actually available first; never assume a model name, quota or entitlement.
- For each generated output, record `provenance` (provider, model as reported by the tool, date, prompt, inputs) in the asset JSON, then review it against `characters-and-costumes.md` §6. Approve it (`status: approved`) or reject it with a reason.
- An image becomes a **reveal illustration**, a **texture/backdrop** or a **character-card reference**. Character cards in the renderer are drawn from `toon` parameters, so a generated character sheet is a reference for choosing those parameters. It is not pasted into scenes unless you register it as an `image` card asset.
- If no image tool is available, write the full prompt into the brief, keep the asset `requested`, and add a blocker.

## F. Animation
The engine animates directly from `storyboard`; there is no hand animation. Check continuity: the same `assetId` for the same person throughout, consistent screen direction, scale and wardrobe era.

## G. Narration
```
ids gate <ep> voice
ids tts <ep>          # Cartesia SSE, configured voice → assets/audio/voice.wav + timestamps.json (cached by text hash)
ids timing <ep>       # word timings → line times, shot times, captions.srt; checks 60-100 s
ids mix <ep> [--music <file> --music-licence "<licence text>"]   # dry voice kept; mix at −14 LUFS, −1.5 dBTP
```
If `CARTESIA_API_KEY` is missing, `ids tts` exits with code 3 (`BLOCKED`). Record the blocker, stop this stage, and tell the user how to set the key. Never substitute another voice without the user's explicit permission. (`ids timing --estimate` exists only for engine tests and previews; the final render refuses estimated timing.)

## H. Final reveal
`reveal` in `episode.json`: `mode`, `name`, `designationAtTime`, `idLine`, `image {file, kind: photograph|illustration, sourceUrl, credit, licence}`, `lineId` (the narrated name line). The engine shows the card from the start of that line until the source slate, so the line must leave 5-12 s. `ids validate` checks this.

## I. Render
```
ids render <ep> --profile preview      # 540x960 render of the 9:16 composition, fast
ids render <ep> --profile final        # 1080x1920, 30 fps, H.264 + AAC
ids render <ep> --stills 30,600,1500   # spot-check frames as JPEG
```
Review the preview yourself. Look at the stills and the QA contact sheet before the final render. The final render requires `status ≥ timed`, real (non-estimated) timing, a completed `safetyReview`, and approved assets.

## J. QA
`ids qa <ep>` checks the latest final render (or `--video`):
- automatic: 1080x1920, 9:16, 30 fps, duration 60-100 s, AAC audio present and not silent, loudness, black or frozen frames;
- it extracts the reveal frame and contact sheets;
- it writes `qa/QA_REPORT.md` and `qa/qa.json`.

Then do the human-review items yourself: look at the sheets for continuity, safe areas, flag correctness, reveal correctness and artefacts. Record the result in `qa.humanReview`. If anything fails: fix, re-render, re-run QA. Never report success early.

## K. Delivery
`ids deliver <ep>` copies to `productions/episodes/<id>/deliver/`:
- `video.mp4`;
- `SCRIPT.md`, `captions.srt`, `research-dossier.md`, `claim-ledger.json`, `storyboard.json`, `asset-manifest.json`, `generation-prompts.md`;
- `QA_REPORT.md` and `DESCRIPTION.txt`.

It refuses if QA has not passed. Report to the user:
- the paths;
- the runtime;
- the confidence;
- anything blocked or labelled illustrative;
- the recommended description text.

## Recovery
Every command is safe to re-run.
- `ids status <ep>` prints the stage, the blockers and the next safe action.
- Approved assets and approved script versions are never deleted.
- To cancel, set `status: "cancelled"`.
