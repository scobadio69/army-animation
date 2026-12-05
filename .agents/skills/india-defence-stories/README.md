# India Defence Stories — setup and use

A skill for **Google Antigravity**. Antigravity is the researcher and producer: it finds stories, presents exactly three
source-backed pitches, waits for you to choose one, then produces a 60–100 s vertical documentary reel (9:16,
1080×1920, 30 fps) narrated in Hinglish with Cartesia. The engine in `studio/` handles the mechanical steps: validation,
safety gates, narration, rendering and QA.

## 1. One-time setup (Windows)
```powershell
# from the repository root
winget install OpenJS.NodeJS.LTS        # Node 20+  (skip if installed)
winget install Gyan.FFmpeg              # ffmpeg + ffprobe
npm --prefix studio install             # Remotion, three.js, Ajv (≈ 400 MB)

# Cartesia key: environment only, never in a file
[Environment]::SetEnvironmentVariable("CARTESIA_API_KEY", "<your key>", "User")   # then open a NEW terminal
# optional: a different voice than the default 6303e5fb-a0a7-48f9-bb1a-dd42c216dc5d
# [Environment]::SetEnvironmentVariable("CARTESIA_VOICE_ID", "<voice id>", "User")

node studio/cli/ids.mjs doctor           # every line should be ✓ (the global-skill line is optional)
npm --prefix studio test                 # 59 tests, no network, no credits used
```
The first render downloads Remotion's headless Chrome (~130 MB zip) into `.remotion/` in the repo, which git ignores.

## 2. Open it in Antigravity
1. **File → Open Folder** → this repository (the folder that contains `.agents/` and `studio/`).
2. Antigravity discovers the workspace skill at `.agents/skills/india-defence-stories/SKILL.md` automatically. `AGENTS.md`
   at the repo root repeats the key rules.
3. Optional: `studio/scripts/install-global-skill.ps1` also copies the skill to `~/.gemini/config/skills/`. That copy only
   works while this repository is the open workspace, because the commands use `studio/`.

## 3. The exact first prompt
Paste this into the Antigravity agent panel:

```
/india-defence-stories Give me today's three India Defence Stories pitches. Research them properly, read the sources, and stop after presenting the three so I can choose.
```

Antigravity will:
1. research;
2. fill `productions/pitches/<date>/pitch-batch.json`;
3. validate it;
4. show the three pitches (`ids present`);
5. end with **"Which one should I make — 1, 2 or 3?"**, then stop.

## 4. Choosing a story
Reply in your own words, for example `Make 2.` or `Go with the first one, but keep it under 80 seconds.`
Antigravity records your words verbatim (`ids approve … --user-said "…"`) and starts production. You can also say
`Replace pitch 3` or `Revise pitch 1 with better sources`, and nothing is produced until you pick.

## 5. What happens next
Antigravity works through these stages:

1. research lock (dossier + claim ledger);
2. script (every factual line linked to ledger claims);
3. storyboard and assets;
4. safety review;
5. Cartesia narration and timing;
6. mix;
7. 540×960 preview render;
8. QA;
9. 1080×1920 final render;
10. QA again;
11. delivery in `productions/episodes/<id>/delivery/`: MP4, description with sources and disclosures, captions, credits.

Run `node studio/cli/ids.mjs status` at any time to see each episode's next step or blocker.

**The reveal:** for a story about one person, the last 5–12 s show their verified name in the narration, then a licensed
photograph or a clearly labelled illustration, their designation at the time, a one-line ID and the image credit. Event and
group stories end on the group, unit, place, platform or memorial instead.

## 6. Try the engine without a real story
```powershell
node studio/cli/ids.mjs demo
node studio/cli/ids.mjs tts productions/episodes/fixture-snowbound-village/episode.json --demo-placeholder
node studio/cli/ids.mjs timing productions/episodes/fixture-snowbound-village/episode.json
node studio/cli/ids.mjs mix productions/episodes/fixture-snowbound-village/episode.json
node studio/cli/ids.mjs render productions/episodes/fixture-snowbound-village/episode.json --profile preview
node studio/cli/ids.mjs qa productions/episodes/fixture-snowbound-village/episode.json
```
This is a **fictional** fixture with a Windows system placeholder voice. The output carries "FICTIONAL TEST" and "DEMO
PLACEHOLDER VOICE" banners. Never publish it.

## 7. Troubleshooting
| Symptom | Fix |
|---|---|
| `tts` exits with code 3, "BLOCKED: CARTESIA_API_KEY is not set" | Set the key (see above) in a new terminal; or use the manual fallback it prints. No other voice is used automatically. |
| Cartesia HTTP 401/402/429 | Key rejected, out of credits or rate-limited. Fix it in the Cartesia dashboard and re-run `ids tts` (finished lines are cached). |
| `doctor` shows the wrong voice ID | `CARTESIA_VOICE_ID` is set in your environment and overrides the config. Remove or change it. |
| Render fails or the GPU crashes | `--profile low_memory`, then `--gl swiftshader` (CPU, slower), and close other apps. |
| Disk fills up | Set `REMOTION_TMP` to a bigger drive. Renders live in `productions/episodes/<id>/renders/`. |
| A gate fails | Read the listed problems; they name the exact field. Fix, then re-run `ids gate`. |
| Pitches repeat old topics | `productions/content-log.json` lists what was pitched; the validator warns on repeats. |

## 8. Limitations (honest)
- **Research quality depends on Antigravity** and the sources it can open. The engine checks structure and evidence rules,
  not truth.
- **The look is deliberately simple:** procedural low-poly places, generic vehicles, and 2D toon figures on billboards. It is
  not a photoreal or bespoke-modelled production, and specific aircraft or ships are generic silhouettes.
- **Hinglish pronunciation** depends on the Cartesia voice. Check names by ear and use `script.pronunciation`.
- **Performance figures** were measured on the build machine, not on a real i3-3rd-gen PC (see the benchmark file). Expect
  that machine to be slower; use `preview` while iterating.
- Only a fictional fixture has been rendered so far. No real episode has been produced, by design.
