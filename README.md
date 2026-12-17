# Lineage

Whole-corpus methodology audit for a research field. Point it at the LaTeX sources of a corpus of arXiv papers and it reads **all of them in a single SubQ Savant context window** (~1.92M tokens per pass in the 80-paper demo, no chunking, no RAG), then reports:

- **Conflict, baseline-drift & citation-telephone certificates**: pairs of papers that disagree methodologically — incompatible baselines, metric aliasing, split mismatches, buried appendix contradictions, baseline drift, and citation telephone — each backed by both verbatim quotes side by side.
- **Tombstones**: per paper, the methodology record (`method`, `dataset`, `metric`, `baseline_setup`, `seeds`, `code`) with a verbatim quote for every field.
- **Replication readiness index**: which papers omit verified seeds or code, scored strictly on quote-verified fields.
- **Benchmark coverage matrix**: paper-level verified seeds, code, speed/latency, and memory reporting across top benchmarks.
- **Interactive HTML report (`LINEAGE.html`)**: self-contained single-file viewer with filterable conflict cards, searchable 80-paper readiness table, slide-over quote/provenance drawer, coverage heatmap, and demotion ledger.

The honest part: **every claim is mechanically quote-verified against the source LaTeX**. Anything the model asserts without a findable verbatim quote is demoted to an `unproven` ledger row and excluded from readiness scores, coverage grids, and conflict certificates.

## How it uses Savant

- The whole corpus is packed into one prompt (budgeted against SubQ Savant's 4M-token window, per-paper allocation, bibliographies and comments stripped).
- Extraction & cross-paper conflict/drift hunting run on **SubQ Savant 1.4** (`api.subq.ai/v1/chat/completions`, 4M-token context) or through OpenCode (`/lineage` command + `lineage-extract` agent).
- Calibrated semantic entailment verification runs on **SubQ Snap 1.3** (`api.subq.ai/v1/systemone`, Decisions API, up to 256 structured `noul` checks per call with 0 output tokens), scoring whether each verbatim quote genuinely entails its extracted field or conflict claim.
- Savant's long context is load-bearing: baseline drift (e.g., a 28.3M-param baseline mislabeled as 88M Swin-B, or S4's updated LRA row pasted into a DSS table) and citation telephone (e.g., citing GLA as *"data-independent gating"* when GLA's own paper states *"data-dependent gating"*) live in tables, footnotes, and prose across distant papers that RAG/chunking never holds in view simultaneously.

## Results on the demo corpus (80 efficient/linear-attention papers)

Full sample output from the 80-paper run is included in [`results/80-papers/`](results/80-papers/):
- Interactive GitHub Pages proof site: [`docs/index.html`](docs/index.html) (`https://alvinagustus.github.io/lineage-audit/` once public)
- Standalone report viewer: [`results/80-papers/LINEAGE.html`](results/80-papers/LINEAGE.html)
- Markdown report: [`results/80-papers/LINEAGE.md`](results/80-papers/LINEAGE.md)
- Verified data & exact API usage: [`findings.json`](results/80-papers/findings.json), [`ledger.json`](results/80-papers/ledger.json), [`usage.json`](results/80-papers/usage.json), [`conflicts_usage.json`](results/80-papers/conflicts_usage.json)

| Metric | Value |
|---|---|
| Corpus | 80 papers, 7,308,711 chars of LaTeX |
| Request size (single pass) | **1,911,703** tokens (tombstone pass, [`usage.json`](results/80-papers/usage.json)) · **1,917,734** tokens (conflict/drift pass, [`conflicts_usage.json`](results/80-papers/conflicts_usage.json)) |
| Tombstones produced | 80 / 80 papers (only 5/80 score 5/5; 67/80 omit verified seeds; 42/80 omit verified code) |
| Cross-paper certificates verified | **11** (`citation_telephone`: 4, `baseline_drift`: 3, `buried_contradiction`: 2, `metric_aliasing`: 1, `incompatible_baseline`: 1) |
| Quotes proven verbatim | **434** |
| Quotes demoted (not found verbatim) | 29 (excluded from findings and scores) |
| Fields confirmed absent ("not reported") | 105 |
| SubQ Snap 1.3 calibrated entailment | **10/11** conflicts ≥ 75% (avg **92.3%**) · **342/348** fields ≥ 75% (avg **96.7%**) in 3 calls ([`snap_usage.json`](results/80-papers/snap_usage.json)) |

## Controlled ablation: whole-corpus vs. BM25 chunk RAG

Same `subq-savant-1.4` model, same 80 real arXiv LaTeX papers, same conflict prompt, and same verbatim + SubQ Snap 1.3 verifier ([reproducible script](scripts/ablation-rag.mjs), [raw results](results/80-papers/ablation_rag.json)):

| Arm | Input tokens | Papers visible | Verbatim conflicts | High-conf (Snap 1.3 ≥ 75%) | Avg Snap 1.3 entailment | Flagship findings recalled |
|---|---:|---:|---:|---:|---:|---:|
| **Whole-Corpus Savant 1.4** | **1,917,734** | **80 / 80 (100%)** | **11** | **10** | **92.3%** | **10 / 10** |
| BM25 Top-60 Chunk RAG | 40,686 | 24 / 80 (30%) | 9 | 6 | 79.4% | **0 / 10** (missed all 10) |

BM25 top-60 retrieval across 4,049 chunks leaves **70% of the corpus invisible** and misses all 10 high-confidence whole-corpus catches (including Swin-B 28.3M vs 88M, GLA data-dependent vs data-independent, Mamba $\Delta,B,C$ vs $A,B,C$, and CHELA DSS/S4 table contamination).

### Highlight verified certificates

- **Citation telephone (`2312.06635 ↔ 2404.02882`):** LASP states *"GLA introduces data-independent gating"*, while GLA's own text states *"we consider a data-dependent gating mechanism for linear attention."*
- **Citation telephone (`2312.00752 ↔ 2402.01771`):** A later paper claims Mamba makes *$A, B, C$* input-dependent, while Mamba's own text explicitly makes *$\Delta, B, C$* (not $A$) input-dependent.
- **Incompatible baseline (`2608.07616 ↔ 2501.16182`):** HSMLA lists `Swin Transformer-B` as `28.3M` params (`82.0%`), matching Swin-T rather than Swin-B (`88M`, `83.5%`).
- **Baseline drift (`2111.00396 ↔ 2406.08128`):** CHELA's DSS row in the LRA table contains S4's updated numbers (`59.60, 86.82, 90.90, 88.65, 94.20, 86.09`) pasted right after DSS's first entry.
- **Buried contradiction (`2006.16236 ↔ 2009.14794`):** Linear Transformer reports smooth convergence matching softmax, while Performer reports all 3 seeds produced exploding gradients early in training.

## Quickstart

```sh
npm install
# Fetch the default 80-paper efficient-attention corpus:
node scripts/fetch-corpus.mjs
# Or fetch any arXiv subfield:
node scripts/fetch-corpus.mjs --query "speculative decoding" --limit 40 --out corpus-specdec

export SUBQ_API_KEY=...              # or run inside OpenCode with /lineage audit corpus
node bin/lineage.mjs audit corpus    # pack -> Savant request -> verify -> LINEAGE.md + LINEAGE.html
```

Outputs land in `out/`: `pack/`, `usage.json`, `findings.json`, `ledger.json`, `computed.json`, `LINEAGE.md`, and `LINEAGE.html`.

## Commands

```sh
node scripts/fetch-corpus.mjs [--query "<topic>"] [--limit N] [--out dir]
node bin/lineage.mjs pack      corpus --budget 3000000   # build the request payload only
node bin/lineage.mjs audit     corpus                    # full pipeline (emits LINEAGE.md + LINEAGE.html)
node bin/lineage.mjs conflicts corpus out/findings.json  # second whole-corpus pass: conflict/drift/telephone hunting
node bin/lineage.mjs snap      out/findings.json         # SubQ Snap 1.3 calibrated semantic entailment scoring
node bin/lineage.mjs parse     corpus out/raw.txt        # re-parse a saved raw answer (repair-tolerant)
node bin/lineage.mjs verify    corpus out/findings.json  # re-run quote verification
node bin/lineage.mjs report    corpus out/findings.json  # recompute readiness/coverage and render MD + HTML
npm test                                                 # run verification, readiness, coverage, and CLI tests
```

Backend selection: `--backend api` uses `SUBQ_API_KEY`; `--backend opencode` (default without a key) shells out to the OpenCode CLI. `LINEAGE_EFFORT=low|high|max`, `LINEAGE_MAX_TOKENS` and `--timeout` control the request.

## Pipeline

```
corpus/*/all.tex ──pack──> out/pack/context_N.md ──one Savant request──> raw JSON
                                                                            │
  LINEAGE.md + LINEAGE.html <──report── readiness/heatmap/DAG <── demote <── verify (quote check)
```

## Known limitations

- Token counts in the packer are estimated at ~4 chars/token (exact API counts are saved in `usage.json` and `conflicts_usage.json`).
- "Not reported" means not found in the extracted LaTeX, not that it does not exist.
- Verbatim quote verification proves the quote exists in the source; running `lineage snap` adds SubQ Snap 1.3 calibrated semantic entailment probabilities (`0–100%`) to flag weakly supported quotes (e.g., 1 of 11 conflict quotes scored 53.4%).
- Gaps are scoped to compatible benchmarks and metrics in the audited corpus; absence here is not absence in the world.
- The corpus is fetched, not committed (papers stay with their authors under their own licenses).

## License

MIT for the code.
