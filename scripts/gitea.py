#!/usr/bin/env python3
"""Gitea helper — token stays in memory, never in argv, .git/config or the log."""
import json
import os
import re
import sys
import urllib.error
import urllib.request
from urllib.parse import quote

CREDS = os.path.expanduser("~/.hermes/home/.git-credentials")


def creds():
    for line in open(CREDS):
        m = re.match(r"https?://([^:]+):([^@]+)@(.+)", line.strip())
        if not m:
            continue
        user, pw, host = m.groups()
        base = "http://" + host.replace("%3a", ":").replace("%3A", ":")
        if "100.116.23.101" in base:
            return base, user, pw
    raise SystemExit("no gitea credentials")


BASE, USER, TOKEN = creds()


def api(path, method="GET", body=None, raw=None, ctype="application/json"):
    url = BASE + "/api/v1" + path
    data = None
    headers = {"Authorization": "token " + TOKEN}
    if raw is not None:
        data = raw
        headers["Content-Type"] = ctype
    elif body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            payload = r.read()
            return r.status, (json.loads(payload) if payload else None)
    except urllib.error.HTTPError as e:
        payload = e.read()
        try:
            return e.code, json.loads(payload)
        except Exception:
            return e.code, payload.decode(errors="replace")


def ensure_repo(name, description, private=False):
    status, data = api(f"/repos/{USER}/{name}")
    if status == 200:
        print(f"repo exists: {data['full_name']} ({'private' if data['private'] else 'public'})")
        return data
    if status != 404:
        raise SystemExit(f"unexpected repo lookup status {status}: {data}")
    status, data = api("/user/repos", "POST", {
        "name": name,
        "description": description,
        "private": private,
        "auto_init": False,
        "default_branch": "main",
    })
    if status not in (201, 200):
        raise SystemExit(f"create failed {status}: {data}")
    print(f"created: {data['full_name']} -> {data['html_url']}")
    return data


def create_release(owner, repo, tag, name, body, prerelease=False):
    status, data = api(f"/repos/{owner}/{repo}/releases/tags/{tag}")
    if status == 200:
        print(f"release exists: {data['tag_name']} (id {data['id']})")
        return data
    status, data = api(f"/repos/{owner}/{repo}/releases", "POST", {
        "tag_name": tag,
        "target_commitish": "main",
        "name": name,
        "body": body,
        "draft": False,
        "prerelease": prerelease,
    })
    if status not in (201, 200):
        raise SystemExit(f"release create failed {status}: {data}")
    print(f"release created: {data['tag_name']} -> {data['html_url']}")
    return data


def upload_asset(owner, repo, release_id, file_path, name=None):
    name = name or os.path.basename(file_path)
    size = os.path.getsize(file_path)
    boundary = "----bombliss" + os.urandom(8).hex()
    head = (f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="attachment"; filename="{name}"\r\n'
            f"Content-Type: application/octet-stream\r\n\r\n").encode()
    tail = f"\r\n--{boundary}--\r\n".encode()
    with open(file_path, "rb") as f:
        payload = head + f.read() + tail
    status, data = api(
        f"/repos/{owner}/{repo}/releases/{release_id}/assets?name={quote(name)}",
        "POST", raw=payload, ctype=f"multipart/form-data; boundary={boundary}")
    if status not in (201, 200):
        raise SystemExit(f"asset {name} failed {status}: {data}")
    print(f"  uploaded {name} ({(size/1024/1024):.1f} MB)")
    return data


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "ensure":
        repo = ensure_repo(sys.argv[2], sys.argv[3], "--private" in sys.argv)
        print(json.dumps({"clone_url": repo["clone_url"], "ssh_url": repo["ssh_url"],
                          "html_url": repo["html_url"], "default_branch": repo.get("default_branch")}))
    elif cmd == "release":
        # release <repo> <tag> <name> <body-file> <asset> [asset...]
        owner, repo, tag, name, body_file = sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6]
        body = open(body_file).read()
        rel = create_release(owner, repo, tag, name, body)
        existing = {a["name"] for a in rel.get("assets") or []}
        for asset in sys.argv[7:]:
            base = os.path.basename(asset)
            if base in existing:
                print(f"  skip {base} (already attached)")
                continue
            upload_asset(owner, repo, rel["id"], asset, base)
        print("release:", rel["html_url"])
    elif cmd == "token":
        # used only to prove the token works; prints nothing sensitive
        print("token length", len(TOKEN), "base", BASE)
    else:
        raise SystemExit("unknown command")
