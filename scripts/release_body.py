#!/usr/bin/env python3
"""Rewrite the release body on both remotes from a notes file.

GitHub also gets a footer pointing at the Gitea mirror for the historical versions whose
binaries were only uploaded there.

  python3 scripts/release_body.py <tag> <notes-file> [repo]
"""
import sys

import github_release
import gitea

TAG = sys.argv[1]
NOTES = sys.argv[2]
REPO = sys.argv[3] if len(sys.argv) > 3 else "1010-bombliss-unified"
BODY = open(NOTES).read().rstrip() + "\n"

GH_FOOTER = """
---

> 這一版的四件產物（APK／單檔 HTML／Linux 與 Windows 壓縮檔）放在 Gitea 鏡像的同一版本：
> <http://100.116.23.101:3333/kurolam0616/1010-bombliss-unified/releases/tag/{tag}>
>
> The four binaries for this version (APK, single-file HTML, Linux and Windows archives) are attached to
> the matching release on the Gitea mirror (link above). GitHub keeps this release for history — grab the
> latest release for current binaries.
"""

# GitHub only carries the binaries for the newest release; older tags point at the mirror.
HAS_ASSETS_ON_GITHUB = {"v3.2.0"}

# ── GitHub ──────────────────────────────────────────────────────────────────
gh_body = BODY if TAG in HAS_ASSETS_ON_GITHUB else BODY + GH_FOOTER.format(tag=TAG)
status, gh = github_release.call(f"/repos/{github_release.OWNER}/{REPO}/releases/tags/{TAG}")
if status != 200:
    raise SystemExit(f"github release lookup {status}: {gh}")
status, out = github_release.call(
    f"/repos/{github_release.OWNER}/{REPO}/releases/{gh['id']}", "PATCH", {"body": gh_body})
print(f"github: {status} {gh['html_url']} body={len(out.get('body') or '')} chars" if status == 200
      else f"github PATCH failed {status}: {out}")

# ── Gitea ───────────────────────────────────────────────────────────────────
status, gt = gitea.api(f"/repos/{gitea.USER}/{REPO}/releases/tags/{TAG}")
if status != 200:
    raise SystemExit(f"gitea release lookup {status}: {gt}")
status, out = gitea.api(f"/repos/{gitea.USER}/{REPO}/releases/{gt['id']}", "PATCH", {"body": BODY})
print(f"gitea:  {status} body={len(out.get('body') or '')} chars" if status == 200
      else f"gitea PATCH failed {status}: {out}")

# ── sanity: both bodies must match what we sent ─────────────────────────────
ok = True
for name, want, fetch in (
    ("github", gh_body, lambda: github_release.call(
        f"/repos/{github_release.OWNER}/{REPO}/releases/tags/{TAG}")[1]["body"]),
    ("gitea", BODY, lambda: gitea.api(f"/repos/{gitea.USER}/{REPO}/releases/tags/{TAG}")[1]["body"]),
):
    got = fetch()
    if got.strip() != want.strip():
        ok = False
        print(f"  ✗ {name} body does not match ({len(got)} vs {len(want)} chars)")
    else:
        print(f"  ✓ {name} body matches ({len(got)} chars)")
sys.exit(0 if ok else 1)
