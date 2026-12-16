#!/usr/bin/env python3
"""
Refresh live GitHub & crates.io metrics for Are we bio yet?

Reads:
  data/curated.json   (human-editable registry of domains & projects)
Writes:
  data/catalog.json   (enriched catalog consumed by the web app)

Uses only Python 3 standard library.
Environment:
  GITHUB_TOKEN  (optional; falls back to `gh auth token` if available)
"""

from __future__ import annotations

import datetime as dt
import json
import math
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CURATED_PATH = ROOT / "data" / "curated.json"
CATALOG_PATH = ROOT / "data" / "catalog.json"
USER_AGENT = "arewebioyet-catalog-bot/1.0 (https://arewebioyet.github.io)"


def get_github_token() -> str | None:
    tok = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if tok:
        return tok.strip()
    try:
        res = subprocess.run(["gh", "auth", "token"], capture_output=True, text=True, check=True)
        return res.stdout.strip() or None
    except Exception:
        return None


def http_json(url: str, headers: dict[str, str], payload: dict | None = None, retries: int = 3):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    for attempt in range(retries):
        req = urllib.request.Request(url, data=data, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code in (403, 429):
                reset = e.headers.get("X-RateLimit-Reset")
                wait = 15
                if reset and reset.isdigit():
                    wait = max(2, min(65, int(reset) - int(time.time()) + 2))
                print(f"  [rate-limit {e.code}] waiting {wait}s...", flush=True)
                time.sleep(wait)
            elif e.code == 404:
                return None
            else:
                time.sleep(2 * (attempt + 1))
        except Exception:
            time.sleep(2 * (attempt + 1))
    return None


def fetch_github_batch(slugs: list[str], token: str) -> dict[str, dict]:
    results: dict[str, dict] = {}
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Accept": "application/vnd.github+json",
        "User-Agent": USER_AGENT,
    }
    batch_size = 30
    for i in range(0, len(slugs), batch_size):
        batch = slugs[i : i + batch_size]
        parts = []
        alias_map = {}
        for j, slug in enumerate(batch):
            if "/" not in slug:
                continue
            owner, name = slug.split("/", 1)
            alias = f"r{j}"
            alias_map[alias] = slug.lower()
            parts.append(
                f'{alias}: repository(owner: "{owner}", name: "{name}") {{ '
                "nameWithOwner url homepageUrl description stargazerCount forkCount "
                "isArchived createdAt updatedAt pushedAt "
                "primaryLanguage { name } "
                "languages(first: 5, orderBy: {field: SIZE, direction: DESC}) { totalSize edges { size node { name } } } "
                "licenseInfo { spdxId } "
                "repositoryTopics(first: 15) { nodes { topic { name } } } "
                "latestRelease { tagName publishedAt } "
                "openIssues: issues(states: OPEN) { totalCount } }"
            )
        if not parts:
            continue
        res = http_json("https://api.github.com/graphql", headers, payload={"query": "query {\n" + "\n".join(parts) + "\n}"})
        if res and res.get("data"):
            for alias, repo in res["data"].items():
                if not repo:
                    continue
                langs = {}
                total_sz = (repo.get("languages") or {}).get("totalSize") or 0
                for edge in (repo.get("languages") or {}).get("edges") or []:
                    langs[edge["node"]["name"]] = round(100.0 * edge["size"] / total_sz, 1) if total_sz else 0.0
                results[alias_map[alias]] = {
                    "full_name": repo["nameWithOwner"],
                    "url": repo["url"],
                    "homepage": repo.get("homepageUrl") or "",
                    "description": repo.get("description") or "",
                    "stars": repo.get("stargazerCount", 0),
                    "forks": repo.get("forkCount", 0),
                    "archived": repo.get("isArchived", False),
                    "created_at": repo.get("createdAt") or "",
                    "pushed_at": repo.get("pushedAt") or "",
                    "languages": langs,
                    "license": (repo.get("licenseInfo") or {}).get("spdxId") or "",
                    "topics": [n["topic"]["name"] for n in (repo.get("repositoryTopics") or {}).get("nodes") or []],
                    "latest_release": (repo.get("latestRelease") or {}).get("tagName") or "",
                    "latest_release_at": (repo.get("latestRelease") or {}).get("publishedAt") or "",
                    "open_issues": (repo.get("openIssues") or {}).get("totalCount", 0),
                }
        time.sleep(0.3)
    return results


def fetch_crate(name: str) -> dict | None:
    headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    time.sleep(1.05)  # Respect crates.io 1 req/sec crawler policy
    res = http_json(f"https://crates.io/api/v1/crates/{name}", headers)
    if not res or not res.get("crate"):
        return None
    c = res["crate"]
    return {
        "downloads": c.get("downloads", 0),
        "recent_downloads": c.get("recent_downloads", 0) or 0,
        "version": c.get("max_stable_version") or c.get("max_version") or c.get("newest_version") or "",
        "created_at": c.get("created_at") or "",
        "updated_at": c.get("updated_at") or "",
        "description": c.get("description") or "",
        "homepage": c.get("homepage") or "",
    }


def compute_activity(archived: bool, last_iso: str, now: dt.datetime) -> str:
    if archived:
        return "archived"
    if not last_iso:
        return "dormant"
    try:
        parsed = dt.datetime.fromisoformat(last_iso.replace("Z", "+00:00"))
        days = (now - parsed).days
    except Exception:
        return "dormant"
    if days <= 90:
        return "very_active"
    if days <= 365:
        return "active"
    if days <= 730:
        return "maintained"
    return "dormant"


def compute_impact(p: dict) -> float:
    stars = p.get("stars") or 0
    dl = p.get("downloads") or 0
    recent = p.get("recent_downloads") or 0
    star_s = math.log10(stars + 1) * 42.0
    dl_s = math.log10(dl + 1) * 16.0 + math.log10(recent + 1) * 4.0
    score = max(star_s, dl_s) + 0.25 * min(star_s, dl_s)
    if p.get("featured"):
        score += 32.0
    status_bonus = {"production": 22.0, "usable": 12.0, "experimental": 2.0, "archived": -18.0}
    act_bonus = {"very_active": 16.0, "active": 10.0, "maintained": 4.0, "dormant": -6.0, "archived": -15.0}
    score += status_bonus.get(p.get("status", "usable"), 0.0)
    score += act_bonus.get(p.get("activity", "active"), 0.0)
    score += (p.get("completeness") or 2) * 4.0
    return round(score, 2)


def main() -> int:
    curated = json.loads(CURATED_PATH.read_text())
    existing_by_id = {}
    if CATALOG_PATH.exists():
        try:
            old = json.loads(CATALOG_PATH.read_text())
            existing_by_id = {p["id"]: p for p in old.get("projects", [])}
        except Exception:
            pass

    now = dt.datetime.now(dt.timezone.utc)
    token = get_github_token()

    gh_data: dict[str, dict] = {}
    if token:
        slugs = sorted({p["repo"] for p in curated["projects"] if p.get("repo")})
        print(f"Fetching GitHub GraphQL metrics for {len(slugs)} repos...", flush=True)
        gh_data = fetch_github_batch(slugs, token)
        print(f"  Retrieved {len(gh_data)} GitHub records.", flush=True)
    else:
        print("Warning: No GITHUB_TOKEN found; preserving cached GitHub metrics.", file=sys.stderr)

    refresh_crates = "--skip-crates" not in sys.argv
    crate_names = sorted({p["crate"] for p in curated["projects"] if p.get("crate")})
    crate_data: dict[str, dict] = {}
    if refresh_crates and crate_names:
        print(f"Fetching crates.io metrics for {len(crate_names)} crates...", flush=True)
        for idx, cname in enumerate(crate_names, 1):
            info = fetch_crate(cname)
            if info:
                crate_data[cname] = info
            if idx % 25 == 0 or idx == len(crate_names):
                print(f"  crates.io progress: {idx}/{len(crate_names)}", flush=True)

    enriched_projects = []
    for entry in curated["projects"]:
        prev = existing_by_id.get(entry["id"], {})
        repo_key = (entry.get("repo") or "").lower()
        gh = gh_data.get(repo_key)
        cr = crate_data.get(entry.get("crate") or "")

        archived = gh["archived"] if gh else prev.get("archived", entry.get("status") == "archived")
        dates = [
            d
            for d in [
                gh["pushed_at"] if gh else prev.get("pushed_at", ""),
                gh["latest_release_at"] if gh else prev.get("latest_release_at", ""),
                cr["updated_at"] if cr else prev.get("crate_updated_at", ""),
            ]
            if d
        ]
        last_activity_at = max(dates) if dates else prev.get("last_activity_at", "")
        created_candidates = [
            d
            for d in [
                gh["created_at"] if gh else prev.get("created_at", ""),
                cr["created_at"] if cr else "",
            ]
            if d
        ]
        created_at = min(created_candidates) if created_candidates else prev.get("created_at", "")

        status = "archived" if archived else entry["status"]
        activity = compute_activity(archived, last_activity_at, now)

        merged_tags = sorted(
            set(
                (entry.get("tags") or [])
                + (gh["topics"] if gh else prev.get("tags", []))
            )
        )[:12]

        proj = {
            "id": entry["id"],
            "name": entry["name"],
            "repo": gh["full_name"] if gh else (entry.get("repo") or prev.get("repo") or ""),
            "github_url": gh["url"] if gh else (f"https://github.com/{entry['repo']}" if entry.get("repo") else ""),
            "crate": entry.get("crate") or "",
            "homepage": entry.get("homepage") or (gh["homepage"] if gh else prev.get("homepage", "")) or (cr["homepage"] if cr else ""),
            "domain": entry["domain"],
            "secondary_domains": entry.get("secondary_domains") or [],
            "kind": entry["kind"],
            "origin": entry["origin"],
            "replaces": entry.get("replaces") or [],
            "rewrite_note": entry.get("rewrite_note") or "",
            "status": status,
            "completeness": entry["completeness"],
            "status_note": entry.get("status_note") or "",
            "activity": activity,
            "featured": bool(entry.get("featured", False)),
            "description": entry.get("description") or (gh["description"] if gh else prev.get("description", "")) or (cr["description"] if cr else ""),
            "stars": gh["stars"] if gh else prev.get("stars"),
            "forks": gh["forks"] if gh else prev.get("forks"),
            "open_issues": gh["open_issues"] if gh else prev.get("open_issues"),
            "archived": archived,
            "license": entry.get("license") or (gh["license"] if gh else prev.get("license", "")),
            "languages": gh["languages"] if gh else prev.get("languages", {}),
            "latest_release": gh["latest_release"] if gh else prev.get("latest_release", ""),
            "latest_release_at": gh["latest_release_at"] if gh else prev.get("latest_release_at", ""),
            "pushed_at": gh["pushed_at"] if gh else prev.get("pushed_at", ""),
            "downloads": cr["downloads"] if cr else prev.get("downloads", 0),
            "recent_downloads": cr["recent_downloads"] if cr else prev.get("recent_downloads", 0),
            "crate_version": cr["version"] if cr else prev.get("crate_version", ""),
            "crate_updated_at": cr["updated_at"] if cr else prev.get("crate_updated_at", ""),
            "created_at": created_at,
            "last_activity_at": last_activity_at,
            "tags": merged_tags,
        }
        proj["impact_score"] = compute_impact(proj)
        enriched_projects.append(proj)

    enriched_projects.sort(key=lambda x: (-x["impact_score"], x["name"].lower()))

    catalog = {
        "generated_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "project_count": len(enriched_projects),
        "domains": curated["domains"],
        "projects": enriched_projects,
    }
    CATALOG_PATH.write_text(json.dumps(catalog, indent=2) + "\n")
    print(f"Wrote {CATALOG_PATH} with {len(enriched_projects)} projects.", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
