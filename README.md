<p align="center">
  <img src="assets/logo.png" alt="Are we bio yet? logo" width="110" />
</p>

# Are we bio yet?

**[https://arewebioyet.github.io/](https://arewebioyet.github.io/)**

A comprehensive, live-tracked catalog and ecosystem readiness tracker for **Rust in bioinformatics, genomics, and computational biology**.

## Features

- **Comprehensive Catalog**: Covers Rust bioinformatics CLI tools, pure-Rust libraries (crates), hybrid tools, and Rust-powered Python/R packages surveyed from both **crates.io** and **GitHub**.
- **Native Rust vs. Rust Rewrites**: Explicitly tags tools as novel **New in Rust** projects versus **Rust Rewrites** of classic bioinformatics tools (e.g., *FastQC*, *NanoFilt*, *seqtk*, *HMMER*, *BLAST*, *STAR*, *sam-dump*, *fgbio*, *bedtools*, *bcl2fastq*, *fmlrc*, *VEP*, *liftOver*), complete with a dedicated side-by-side Rewrites matrix.
- **Status, Completeness & Activity**: Separates project **completeness/maturity** (*Production*, *Usable / Beta*, *Experimental*, *Archived*) from automated **activity level** (*Very Active*, *Active*, *Maintained*, *Dormant*, *Archived*).
- **Domain Readiness Overview**: Summarizes Rust's ecosystem maturity across 14 bioinformatics domains.
- **Zero-Build Static Architecture + Weekly Auto-Refresh**: Served directly via GitHub Pages (`.nojekyll`) with zero build toolchain, and refreshed weekly via GitHub Actions (`.github/workflows/refresh-catalog.yml`) so star counts, crates.io downloads, releases, and activity tiers never go stale.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md) to submit a new Rust bioinformatics tool or library, or use the interactive submission builder on [arewebioyet.github.io](https://arewebioyet.github.io/).

## Local Development

```bash
# Serve locally
python3 -m http.server 8000

# Refresh live metrics from GitHub & crates.io
GITHUB_TOKEN=$(gh auth token) python3 scripts/refresh_catalog.py
```
