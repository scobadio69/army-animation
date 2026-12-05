# Agent rules for this repository

This repository holds two skills:

- `SKILL.md` (repo root) — the original **cartoon-3d-short** skill (Claude Code). Leave it as is.
- `.agents/skills/india-defence-stories/` — the **India Defence Stories** skill. Google Antigravity discovers it automatically
  as a workspace skill. Its engine lives in `studio/`, and its working files go in `productions/`.

When the user asks for India defence / military-history story pitches, or to produce an India Defence Stories episode,
use the `india-defence-stories` skill and follow its `SKILL.md` exactly. In particular:

1. **Discovery:** present exactly three source-backed pitches, end by asking "Which one should I make — 1, 2 or 3?", then stop.
   Never start production without the user's explicit choice. Record it with `ids approve … --user-said "<their words>"`.
2. **Research honestly.** Only read sources count, and snippets don't. Every claim goes in the ledger with an evidence label.
   The event date is kept separate from publication dates. Do not invent anything.
3. **Documentary safety:** no attack timelines or clock times, routes or entry points, weapon models, tactics or graphic content.
4. **Secrets:** the Cartesia key is read only from the `CARTESIA_API_KEY` environment variable. Never print it, store it or
   paste it anywhere. If it is missing, `ids tts` exits 3 (BLOCKED). Report that, and do not switch to another voice.
5. **Engine commands:** `node studio/cli/ids.mjs <command>`. Run `doctor` first and `help` for the list. Gates must pass before each stage.
6. **Honest reporting:** report blocked steps as blocked. Quote only measured numbers.
7. `.agents/skills/india-defence-stories/examples/fictional-demo/` is a fictional test fixture. Never present it as history.
