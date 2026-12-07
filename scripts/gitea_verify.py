#!/usr/bin/env python3
"""Post-push verification: repo tree, release assets, and a clean-clone parity run."""
import hashlib
import json
import os
import subprocess
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gitea import USER, api  # noqa: E402

REPO = "1010-bombliss-unified"
ok = True


def fail(msg):
    global ok
    ok = False
    print("  ✗", msg)


print("[1] repository")
status, repo = api(f"/repos/{USER}/{REPO}")
if status != 200:
    fail(f"repo lookup {status}")
else:
    print(f"  {repo['full_name']}  private={repo['private']}  default={repo['default_branch']}")
    status, branch = api(f"/repos/{USER}/{REPO}/branches/main")
    if status != 200:
        fail(f"branch lookup {status}")
    else:
        c = branch["commit"]
        msg = (c.get("message") or c.get("commit", {}).get("message") or "").splitlines()
        print(f"  HEAD {c['id'][:8]} {msg[0][:60] if msg else ''}")

status, tree = api(f"/repos/{USER}/{REPO}/git/trees/main?recursive=true&per_page=1000")
paths = [e["path"] for e in tree["tree"]]
print(f"  files tracked: {len(paths)}")
bad = [p for p in paths if any(s in p.lower() for s in ("keystore", ".jks", "password", "node_modules", "/out/", "/dist/"))]
if bad:
    fail(f"secret/build files published: {bad[:5]}")
else:
    print("  no keystore, password, node_modules, out/ or dist/ in the repo")

for must in ("RULES.md", "README.md", "src/core/game.ts", "reference/pygame/game.py",
             "scripts/parity.ts", "scripts/gates/behaviour.ts", ".github/workflows/release.yml",
             "electron/main.cjs", "android/app/build.gradle", "capacitor.config.ts"):
    if must not in paths:
        fail(f"missing {must}")
print(f"  key files present: {sum(1 for p in ('RULES.md','README.md','src/core/game.ts','reference/pygame/game.py','scripts/parity.ts') if p in paths)}/5")

print("[2] release")
status, rel = api(f"/repos/{USER}/{REPO}/releases/tags/v3.0.0")
if status != 200:
    fail(f"release lookup {status}")
else:
    print(f"  {rel['tag_name']}  {rel['name']}  tag->{rel['target_commitish']}")
    assets = rel.get("assets") or []
    if len(assets) != 4:
        fail(f"expected 4 assets, found {len(assets)}")
    for a in assets:
        print(f"  - {a['name']:<38} {a['size']/1024/1024:7.1f} MB  downloads={a['download_count']}")

    # download the small asset and prove it is byte-identical to the local build
    target = next((a for a in assets if a["name"].endswith(".html")), None)
    if target:
        # the stored browser_download_url uses the LAN hostname; swap in the reachable host
        from gitea import BASE, TOKEN
        from urllib.parse import urlsplit, urlunsplit
        parts = urlsplit(target["browser_download_url"])
        base_parts = urlsplit(BASE)
        url = urlunsplit((parts.scheme, base_parts.netloc, parts.path, parts.query, ""))
        req = urllib.request.Request(url, headers={"Authorization": "token " + TOKEN})
        with urllib.request.urlopen(req, timeout=180) as r:
            data = r.read()
        local = hashlib.sha256(open("out/Bombliss1010-3.0.0.html", "rb").read()).hexdigest()
        remote = hashlib.sha256(data).hexdigest()
        if local != remote:
            fail(f"downloaded single-file sha256 mismatch {remote} != {local}")
        else:
            print(f"  downloaded single-file sha256 matches local: {remote[:16]}…")

print("[3] clean clone")
clone = "/workspace/.ekko-tmp/verify-clone"
subprocess.run(["rm", "-rf", clone], check=True)
subprocess.run(["git", "clone", "-q", repo["clone_url"], clone], check=True,
               env={**os.environ, "GIT_TERMINAL_PROMPT": "0",
                    "GIT_ASKPASS": "/workspace/02-projects/1010-bombliss-unified/.ekko-tmp/askpass.sh"})
for cmd in (["node", "--test", "tests/core.test.ts"], ["node", "scripts/parity.ts"]):
    res = subprocess.run(cmd, cwd=clone, capture_output=True, text=True)
    tail = (res.stdout + res.stderr).strip().splitlines()[-1]
    print(f"  {' '.join(cmd[:2])}: {tail}")
    if res.returncode != 0:
        fail(f"clean clone failed: {' '.join(cmd)}")

print("\nRESULT:", "OK" if ok else "FAILED")
sys.exit(0 if ok else 1)
