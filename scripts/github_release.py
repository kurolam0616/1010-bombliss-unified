#!/usr/bin/env python3
"""GitHub helper — token is read from /workspace/github_access_token.txt and never
printed, never written into .git/config.

  python3 scripts/github_release.py ensure <repo> <description>
  python3 scripts/github_release.py release <repo> <tag> <name> <notes-file> <asset>...
  python3 scripts/github_release.py verify <repo> <tag>
"""
import json
import os
import sys
import urllib.error
import urllib.request

TOKEN_PATH = "/workspace/github_access_token.txt"
API = "https://api.github.com"
OWNER = "kurolam0616"


def token():
    return open(TOKEN_PATH).read().strip()


def call(path, method="GET", body=None, raw=None, ctype="application/vnd.github+json",
         base=API, extra=None):
    headers = {
        "Authorization": "Bearer " + token(),
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "bombliss-release-script",
    }
    if extra:
        headers.update(extra)
    data = None
    if raw is not None:
        data = raw
        headers["Content-Type"] = ctype
    elif body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(base + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            payload = r.read()
            return r.status, (json.loads(payload) if payload else None)
    except urllib.error.HTTPError as e:
        payload = e.read()
        try:
            return e.code, json.loads(payload)
        except Exception:
            return e.code, payload.decode(errors="replace")


def ensure(repo, description):
    status, data = call(f"/repos/{OWNER}/{repo}")
    if status == 200:
        print(f"repo exists: {data['full_name']} private={data['private']}")
        return data
    if status != 404:
        raise SystemExit(f"lookup failed {status}: {data}")
    status, data = call("/user/repos", "POST", {
        "name": repo,
        "description": description,
        "private": False,
        "has_issues": True,
        "has_wiki": False,
        "auto_init": False,
    })
    if status not in (200, 201):
        raise SystemExit(f"create failed {status}: {data}")
    print(f"created: {data['full_name']} -> {data['html_url']} (private={data['private']})")
    return data


def release(repo, tag, name, notes_file, assets):
    body = open(notes_file).read()
    status, data = call(f"/repos/{OWNER}/{repo}/releases/tags/{tag}")
    if status == 200:
        rel = data
        print(f"release exists: {rel['tag_name']} (id {rel['id']})")
    else:
        status, rel = call(f"/repos/{OWNER}/{repo}/releases", "POST", {
            "tag_name": tag,
            "name": name,
            "body": body,
            "draft": False,
            "prerelease": False,
        })
        if status not in (200, 201):
            raise SystemExit(f"release create failed {status}: {rel}")
        print(f"release created: {rel['tag_name']} -> {rel['html_url']}")

    existing = {a["name"]: a for a in (rel.get("assets") or [])}
    for path in assets:
        base_name = os.path.basename(path)
        if base_name in existing:
            print(f"  skip {base_name} (already attached)")
            continue
        size = os.path.getsize(path)
        with open(path, "rb") as f:
            payload = f.read()
        status, asset = call(
            f"/repos/{OWNER}/{repo}/releases/{rel['id']}/assets?name={base_name}",
            "POST", raw=payload, ctype="application/octet-stream",
            base="https://uploads.github.com",
        )
        if status not in (200, 201):
            raise SystemExit(f"asset {base_name} failed {status}: {asset}")
        print(f"  uploaded {base_name} ({size/1048576:.1f} MB)")

    status, rel = call(f"/repos/{OWNER}/{repo}/releases/tags/{tag}")
    return rel


def verify(repo, tag):
    ok = True
    status, data = call(f"/repos/{OWNER}/{repo}")
    if status != 200:
        print(f"  ✗ repo {status}")
        ok = False
    else:
        print(f"  repo {data['full_name']} private={data['private']} default={data['default_branch']}")
        if data["private"]:
            print("  ✗ repo is private")
            ok = False
        print(f"  size {data['size']} KB, stars {data['stargazers_count']}")
    status, rel = call(f"/repos/{OWNER}/{repo}/releases/tags/{tag}")
    if status != 200:
        print(f"  ✗ release {status}")
        ok = False
    else:
        print(f"  release {rel['tag_name']} assets={len(rel['assets'])} url={rel['html_url']}")
        for a in rel["assets"]:
            print(f"    - {a['name']:<40} {a['size']/1048576:7.1f} MB  downloads={a['download_count']}")
        if len(rel["assets"]) != 4:
            print("  ✗ expected 4 assets")
            ok = False
    status, tree = call(f"/repos/{OWNER}/{repo}/git/trees/main?recursive=1")
    if status != 200:
        print(f"  ✗ tree {status}")
        ok = False
    else:
        paths = [e["path"] for e in tree["tree"]]
        bad = [p for p in paths if any(s in p.lower() for s in ("keystore", ".jks", "password", "node_modules"))]
        print(f"  files tracked: {len(paths)}, secrets/build junk: {bad[:3] if bad else 'none'}")
        if bad:
            ok = False
    print("RESULT:", "OK" if ok else "FAILED")
    return 0 if ok else 1


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "ensure":
        repo = ensure(sys.argv[2], sys.argv[3])
        print(json.dumps({"clone_url": repo["clone_url"], "html_url": repo["html_url"]}))
    elif cmd == "release":
        rel = release(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6:])
        print("release:", rel["html_url"])
    elif cmd == "verify":
        sys.exit(verify(sys.argv[2], sys.argv[3]))
    else:
        raise SystemExit("unknown command")
