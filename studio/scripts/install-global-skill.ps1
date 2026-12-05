# OPTIONAL: also install the India Defence Stories skill globally for Antigravity (~/.gemini/config/skills).
# You do NOT need this when you open this repository as your Antigravity workspace — the workspace skill in
# .agents/skills/india-defence-stories is discovered automatically. The skill's commands use the engine in this
# repository (studio/), so a global copy only works when this repository is the open workspace.
# Usage (from the repo root):  powershell -ExecutionPolicy Bypass -File studio\scripts\install-global-skill.ps1
$ErrorActionPreference = "Stop"
$repo = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$src = Join-Path $repo ".agents\skills\india-defence-stories"
$dst = Join-Path $HOME ".gemini\config\skills\india-defence-stories"
if (-not (Test-Path (Join-Path $src "SKILL.md"))) { throw "skill not found at $src" }
if (Test-Path $dst) {
  Write-Host "A global copy already exists at $dst"
  $ans = Read-Host "Replace it? (y/N)"
  if ($ans -ne "y") { Write-Host "Unchanged."; exit 0 }
  Remove-Item -Recurse -Force $dst
}
New-Item -ItemType Directory -Force (Split-Path $dst) | Out-Null
Copy-Item -Recurse $src $dst
Write-Host "Installed to $dst"
