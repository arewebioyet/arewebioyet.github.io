# Contributing to Are we bio yet?

Thank you for helping keep **Are we bio yet?** comprehensive and accurate!

## Adding or Updating a Tool or Library

All curated project metadata lives in [`data/curated.json`](data/curated.json).
Live metrics (GitHub stars, forks, latest release, last push date, crates.io downloads, crate version, and computed activity tier) are automatically updated weekly by `.github/workflows/refresh-catalog.yml` via `scripts/refresh_catalog.py`.

### Quickest Ways to Contribute

1. **Use the web form**: Visit [arewebioyet.github.io](https://arewebioyet.github.io/) → **Rubric & Contribute** tab to generate a valid JSON entry and open a pre-filled GitHub issue.
2. **Submit a Pull Request**: Add an object to the `projects` array in `data/curated.json`:

```json
{
  "id": "my-tool",
  "name": "my-tool",
  "repo": "owner/my-tool",
  "crate": "my-tool",
  "domain": "sequence-processing",
  "kind": "tool",
  "origin": "native",
  "status": "production",
  "completeness": 4,
  "description": "Concise one-sentence summary of what the project does."
}
```

If the project is a **Rust rewrite, port, or drop-in replacement** of an existing non-Rust bioinformatics tool, set `"origin": "rewrite"` and specify `replaces` and `rewrite_note`:

```json
{
  "id": "chopper",
  "name": "chopper",
  "repo": "wdecoster/chopper",
  "crate": "chopper",
  "domain": "long-reads",
  "kind": "tool",
  "origin": "rewrite",
  "replaces": ["NanoFilt", "NanoLyse"],
  "rewrite_note": "Rust rewrite of NanoFilt + NanoLyse for fast long-read filtering and trimming.",
  "status": "production",
  "completeness": 4,
  "description": "Rust implementation of NanoFilt + NanoLyse for filtering and trimming long-read sequencing data."
}
```

### Field Reference

- `kind`: `"tool"` (CLI/GUI/TUI app), `"library"` (Rust crate), `"both"` (crate + CLI binary), or `"bindings"` (Rust core with Python/R bindings).
- `origin`: `"native"` (new tool/library designed in Rust) or `"rewrite"` (rewrite/port/replacement of an existing non-Rust tool).
- `status`: `"production"`, `"usable"`, `"experimental"`, or `"archived"`.
- `completeness`: `4` (Complete), `3` (Substantial), `2` (Partial), or `1` (Early).

### Local Preview

Because the site is a zero-build static web app, preview it locally with any static server:

```bash
python3 -m http.server 8000
# Open http://localhost:8000
```

To refresh live metrics locally before opening a PR:

```bash
GITHUB_TOKEN=$(gh auth token) python3 scripts/refresh_catalog.py
```
