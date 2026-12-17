# Lineage

**Whole-corpus methodology audit for arXiv research fields — powered by SubQ Savant 1.4 (4M context) & SubQ Snap 1.3 (calibrated entailment).**

[![SubQ Savant 1.4](https://img.shields.io/badge/SubQ_Savant_1.4-1.92M_tokens%2Fpass-0f5c43?style=flat-square)](https://subq.ai)
[![SubQ Snap 1.3](https://img.shields.io/badge/SubQ_Snap_1.3-359_calibrated_checks-1d4ed8?style=flat-square)](https://subq.ai)
[![Verified Papers](https://img.shields.io/badge/Corpus-80_real_arXiv_LaTeX_papers-334155?style=flat-square)](results/80-papers/LINEAGE.md)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A520-3c873a?style=flat-square)](package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-64748b?style=flat-square)](LICENSE)

> **Interactive Proof Site:** [`docs/index.html`](docs/index.html) (`https://alvinagustus.github.io/lineage-audit/`) · **Full 80-Paper Report:** [`results/80-papers/LINEAGE.md`](results/80-papers/LINEAGE.md) · **Standalone HTML Viewer:** [`results/80-papers/LINEAGE.html`](results/80-papers/LINEAGE.html)

Lineage downloads the raw LaTeX sources of an entire arXiv subfield, packs all **80 papers (7.31M chars)** into a single **SubQ Savant 1.4** context window (**~1.92M tokens per pass, no chunking, no RAG**), mechanically string-checks every quote verbatim against disk, and scores semantic entailment with **SubQ Snap 1.3** (`0` output tokens).

---

## Controlled Ablation: Whole-Corpus vs. BM25 Chunk RAG

<p align="center">
  <img src="assets/ablation-chart.svg" alt="Whole-Corpus Savant 1.4 vs BM25 Top-60 Chunk RAG Ablation Chart" width="100%">
</p>

Same `subq-savant-1.4` model, same 80 real arXiv LaTeX papers, same conflict/drift prompt, and same verbatim + SubQ Snap 1.3 verifier ([`scripts/ablation-rag.mjs`](scripts/ablation-rag.mjs), [`results/80-papers/ablation_rag.json`](results/80-papers/ablation_rag.json)):

| Arm | Input tokens | Papers visible | Verbatim conflicts | High-conf (Snap 1.3 ≥ 75%) | Avg Snap 1.3 entailment | Flagship catches recalled |
|---|---:|---:|---:|---:|---:|---:|
| **Whole-Corpus Savant 1.4** | **1,917,734** | **80 / 80 (100%)** | **11** | **10** | **92.3%** | **10 / 10 (100%)** |
| BM25 Top-60 Chunk RAG | 40,686 | 24 / 80 (30%) | 9 | 6 | 79.4% | **0 / 10** (missed all 10) |

BM25 top-60 retrieval across 4,049 chunks leaves **70% of the corpus invisible** and misses all 10 high-confidence whole-corpus catches.

---

## Highlight Verified Certificates ("Caught in 4K")

Every certificate below was surfaced in a single whole-corpus Savant 1.4 pass, verified verbatim in raw arXiv LaTeX, and calibrated by SubQ Snap 1.3:

| Category | Paper Pair | Verified Discrepancy | Snap 1.3 |
|---|---|---|---:|
| `metric_aliasing` | [`2608.28444`](https://arxiv.org/abs/2608.28444) ↔ [`2510.05901`](https://arxiv.org/abs/2510.05901) | Both report "MMLU" recovery/accuracy, but one evaluates **5-shot** and the other **zero-shot** | **99.9%** |
| `citation_telephone` | [`2312.06635`](https://arxiv.org/abs/2312.06635) ↔ [`2404.02882`](https://arxiv.org/abs/2404.02882) | GLA states **data-dependent gating**; LASP cites GLA as **data-independent gating** | **99.8%** |
| `buried_contradiction` | [`2006.16236`](https://arxiv.org/abs/2006.16236) ↔ [`2009.14794`](https://arxiv.org/abs/2009.14794) | Linear Transformer reports smooth convergence; Performer reports **all 3 seeds exploded** | **99.8%** |
| `incompatible_baseline` | [`2608.07616`](https://arxiv.org/abs/2608.07616) ↔ [`2501.16182`](https://arxiv.org/abs/2501.16182) | HSMLA labels a **28.3M-param** row (`82.0%`, Swin-T) as **Swin-B** (`88M`, `83.5%`) | **99.4%** |
| `citation_telephone` | [`2312.00752`](https://arxiv.org/abs/2312.00752) ↔ [`2402.01771`](https://arxiv.org/abs/2402.01771) | Mamba makes **$\Delta, B, C$** selective; later paper claims **$A, B, C$** are selective | **99.1%** |
| `baseline_drift` | [`2111.00396`](https://arxiv.org/abs/2111.00396) ↔ [`2406.08128`](https://arxiv.org/abs/2406.08128) | CHELA's **DSS** row in LRA contains **S4's updated scores** (`59.60, 86.82, 90.90...`) pasted across columns | **98.0%** |
| `citation_telephone` | [`2404.02882`](https://arxiv.org/abs/2404.02882) ↔ [`2502.07563`](https://arxiv.org/abs/2502.07563) | LASP-1 claims ring P2P maximizes kernel utilization; LASP-2 describes it as slow small `send`/`recv` ops | **97.8%** |
| `baseline_drift` | [`2505.03005`](https://arxiv.org/abs/2505.03005) ↔ [`2608.28444`](https://arxiv.org/abs/2608.28444) | Same **LoLCATs (40M)** label reported as **-28.8** vs **97.5** under incompatible recovery definitions | **96.1%** |

*(All 11 verified certificates — including 1 honestly flagged `[LOW CONFIDENCE]` at `53.4%` — are inspectable in [`results/80-papers/LINEAGE.md`](results/80-papers/LINEAGE.md) and [`docs/index.html`](docs/index.html).)*

---

## 80-Paper Telemetry & Benchmark Coverage

<p align="center">
  <img src="assets/readiness-chart.svg" alt="80-Paper Replication Readiness and Verification Ledger Breakdown" width="100%">
</p>

| Benchmark | Papers | Verified seeds | Verified code | Speed / latency | Memory |
|---|---:|---:|---:|---:|---:|
| `wikitext` | 9 | 3 | 4 | 4 | 3 |
| `fineweb-edu` | 9 | 5 | 5 | 4 | 1 |
| `mqar` | 8 | 4 | 3 | 6 | 4 |
| `ruler` | 8 | 2 | 3 | 4 | 3 |
| `lra` | 7 | 2 | 3 | 2 | **0** |
| `pg-19` | 6 | 1 | 5 | 4 | 2 |
| `pile` | 6 | **0** | 6 | 2 | **0** |
| `slimpajama` | 5 | **0** | 4 | 5 | 3 |

Raw unmodified API artifacts: [`usage.json`](results/80-papers/usage.json) (`1,911,703` tokens) · [`conflicts_usage.json`](results/80-papers/conflicts_usage.json) (`1,917,734` tokens) · [`snap_usage.json`](results/80-papers/snap_usage.json) (`3` calls, `42,399` tokens, `0` output tokens) · [`ledger.json`](results/80-papers/ledger.json) (`568` rows).

---

## Architecture (Dual-Model SubQ Stack)

```mermaid
flowchart LR
  A["arXiv LaTeX Corpus<br/>80 papers · 7.31M chars"] --> B["Packer (src/pack.mjs)<br/>Strip comments &amp; bibs"]
  B --> C["SubQ Savant 1.4<br/>4M context · 1.92M tok/pass<br/>Tombstones + Conflict/Drift Pass"]
  C --> D["Mechanical Verifier<br/>Verbatim LaTeX substring check<br/>Demote unproven &amp; unknown_paper"]
  D --> E["SubQ Snap 1.3 (Decisions API)<br/>3 batched noul calls · 0 out tok<br/>Calibrated entailment (0–100%)"]
  E --> F["Outputs<br/>LINEAGE.md · LINEAGE.html<br/>docs/index.html · ledger.json"]
```

- **SubQ Savant 1.4** (`api.subq.ai/v1/chat/completions`, or OpenCode via `/lineage` + `.opencode/agents/lineage-extract.md`): holds the full corpus in a single context window so cross-paper contradictions in distant tables, footnotes, and appendices are visible simultaneously.
- **SubQ Snap 1.3** (`api.subq.ai/v1/systemone`): evaluates up to 180 structured `noul` entailment questions per call with calibrated probabilities (`0` output tokens), catching weakly supported quotes automatically.

---

## Quickstart

```sh
npm install

# 1. Fetch the default 80-paper efficient-attention corpus (or any arXiv subfield):
node scripts/fetch-corpus.mjs
node scripts/fetch-corpus.mjs --query "speculative decoding" --limit 40 --out corpus-sd

# 2. Run the full audit (Savant 1.4 -> verbatim verify -> LINEAGE.md + LINEAGE.html):
export SUBQ_API_KEY=...              # or run inside OpenCode with /lineage audit corpus
node bin/lineage.mjs audit corpus --out out

# 3. Run whole-corpus conflict/drift/citation-telephone pass + Snap 1.3 calibration:
node bin/lineage.mjs conflicts corpus out/findings.json --out out
node bin/lineage.mjs snap out/findings.json --out out

# 4. Run unit tests (offline, <1s):
npm test
```

## CLI Reference

| Command | Description |
|---|---|
| `node scripts/fetch-corpus.mjs [--query "<topic>"] [--limit N] [--out dir]` | Download and unpack raw arXiv LaTeX sources for any subfield |
| `node bin/lineage.mjs pack <corpusDir> [--budget 3000000] [--out out]` | Pack corpus into budgeted Savant payload + `manifest.json` |
| `node bin/lineage.mjs audit <corpusDir> [--backend api\|opencode] [--out out]` | Full pipeline: pack → Savant 1.4 → verify → `LINEAGE.md` + `LINEAGE.html` |
| `node bin/lineage.mjs conflicts <corpusDir> <findings.json> [--out out]` | Second whole-corpus pass for conflict, baseline-drift, and citation-telephone certificates |
| `node bin/lineage.mjs snap <findings.json> [--out out]` | Run SubQ Snap 1.3 calibrated semantic entailment scoring and refresh reports |
| `node bin/lineage.mjs verify <corpusDir> <findings.json> [--out out]` | Re-run mechanical verbatim LaTeX quote verification |
| `node bin/lineage.mjs report <corpusDir> <findings.json> [--out out]` | Recompute readiness/coverage matrix and regenerate `LINEAGE.md` + `LINEAGE.html` |
| `node scripts/ablation-rag.mjs <corpusDir> <findings.json> <out.json>` | Run the controlled BM25 Top-60 chunk RAG ablation |
| `node scripts/build-site.mjs` | Rebuild `docs/index.html` from `results/80-papers/*.json` |
| `npm test` | Run `node --test` unit suite (`tests/lineage.test.mjs`) |

Environment variables: `SUBQ_API_KEY`, `LINEAGE_EFFORT=low|high|max`, `LINEAGE_MAX_TOKENS`, `LINEAGE_MODEL_API`, `LINEAGE_SNAP_MODEL`, `LINEAGE_RETRIES` (default `1`).

## Repository Layout

```text
lineage-audit/
├── .opencode/           # OpenCode /lineage command & sandboxed lineage-extract agent
├── assets/              # Publication-grade SVG charts for README
├── bin/lineage.mjs      # CLI entrypoint (pack, audit, conflicts, snap, verify, report)
├── docs/index.html      # Self-contained GitHub Pages interactive proof site
├── results/80-papers/   # Verified 80-paper outputs, raw API usage, ablation & ledger
├── scripts/             # arXiv corpus fetcher, BM25 RAG ablation, GitHub Pages builder
├── src/                 # Core modules: corpus, pack, prompt, model, snap, verify, compute, report
└── tests/               # Node built-in unit test suite (npm test)
```

## Known Limitations

- Token counts in the packer are estimated at ~4 chars/token; exact API token counts are recorded in `usage.json` and `conflicts_usage.json`.
- `"not reported"` means not found in the extracted LaTeX source, not that it does not exist elsewhere.
- Verbatim quote verification proves quote existence; `lineage snap` adds calibrated SubQ Snap 1.3 semantic entailment probabilities and flags weak matches (e.g., `53.4% [LOW CONFIDENCE]` on 1 of 11 conflicts).
- Benchmark coverage reflects paper-level reporting in this corpus; absence here is not absence in the world.
- The arXiv paper corpus is fetched on demand, not committed (papers remain under their authors' licenses).

## License

[MIT](LICENSE)
