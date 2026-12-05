// The skill package: discoverable by Antigravity, assigns research + production to Antigravity, stops after pitches.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { REPO, SKILL } from "./helpers.mjs";

const md = fs.readFileSync(path.join(SKILL, "SKILL.md"), "utf8").replace(/\r\n/g, "\n"); // CRLF checkouts on Windows
const fm = md.match(/^---\n([\s\S]*?)\n---\n/);

test("SKILL.md lives where Antigravity discovers workspace skills", () => {
  assert.ok(fs.existsSync(path.join(REPO, ".agents", "skills", "india-defence-stories", "SKILL.md")));
});

test("frontmatter has name + description (≤1024 chars) and the body stays under 500 lines", () => {
  assert.ok(fm, "YAML frontmatter missing");
  assert.match(fm[1], /^name:\s*india-defence-stories\s*$/m);
  const desc = fm[1].match(/^description:\s*(.+)$/m)?.[1] ?? "";
  assert.ok(desc.length > 50 && desc.length <= 1024, `description length ${desc.length}`);
  assert.ok(md.split("\n").length < 500, "SKILL.md should stay under 500 lines");
});

test("research and production are assigned to Antigravity; the workflow stops after exactly three pitches", () => {
  assert.match(md, /Antigravity/);
  assert.match(md, /exactly three|EXACTLY three|exactly 3/i);
  assert.match(md, /stop/i);
  assert.match(md, /Which one should I make — 1, 2 or 3\?/);
});

test("every reference/resource path named in SKILL.md exists", () => {
  const paths = [...md.matchAll(/`((?:references|resources|examples)\/[^`\s]+)`/g)].map((m) => m[1]);
  assert.ok(paths.length >= 5, "SKILL.md should index its references");
  for (const p of paths) assert.ok(fs.existsSync(path.join(SKILL, p.replace(/[#:].*$/, ""))), `missing ${p}`);
});

test("existing cartoon-3d-short skill is preserved", () => {
  assert.ok(fs.existsSync(path.join(REPO, "SKILL.md")));
  assert.ok(fs.existsSync(path.join(REPO, "templates", "bridge", "Bridge.tsx")));
});

test("no API key is committed anywhere in the skill or studio sources", () => {
  const roots = [SKILL, path.join(REPO, "studio", "cli"), path.join(REPO, "studio", "src"), path.join(REPO, "studio", "ids.config.json")];
  const files = roots.flatMap((r) => fs.statSync(r).isFile() ? [r] : fs.readdirSync(r, { recursive: true }).map((f) => path.join(r, f)).filter((f) => fs.statSync(f).isFile() && /\.(md|json|mjs|ts|tsx|js)$/.test(f)));
  for (const f of files) {
    const s = fs.readFileSync(f, "utf8");
    assert.doesNotMatch(s, /sk_car_[A-Za-z0-9]{10,}/, `possible Cartesia key in ${f}`);
    assert.doesNotMatch(s, /CARTESIA_API_KEY\s*[=:]\s*["']?[A-Za-z0-9_-]{16,}/, `possible key assignment in ${f}`);
  }
});
