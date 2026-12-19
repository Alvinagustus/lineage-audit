# Lineage

**Whole-corpus arXiv LaTeX methodology forensics & pre-submission linter, powered by SubQ Savant 1.4 (4M context + prompt caching) & SubQ Snap 1.3 (calibrated entailment).**

[![SubQ Savant 1.4](https://img.shields.io/badge/SubQ_Savant_1.4-up_to_3.72M_tokens%2Fpass-1b365d?style=flat-square)](https://subq.ai)
[![SubQ Snap 1.3](https://img.shields.io/badge/SubQ_Snap_1.3-calibrated_noul_entailment-135d3b?style=flat-square)](https://subq.ai)
[![3-Way Ablation](https://img.shields.io/badge/Flagship_Recall-10%2F10_vs_2%2F10_Agentic_vs_0%2F10_BM25-b42318?style=flat-square)](#four-track-empirical-proof)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A520-3c873a?style=flat-square)](package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-64748b?style=flat-square)](LICENSE)

> **Interactive Monograph & Fault-Line Graph:** [`docs/index.html`](docs/index.html) (`https://alvinagustus.github.io/lineage-audit/`) · **Full 80-Paper Report:** [`results/80-papers/LINEAGE.md`](results/80-papers/LINEAGE.md) · **Standalone HTML Viewer:** [`results/80-papers/LINEAGE.html`](results/80-papers/LINEAGE.html)

Lineage ingests the raw LaTeX sources of **80 to 160 real arXiv papers** (`1.92M–3.72M` tokens, up to **94.9%** of SubQ Savant 1.4's 4M context window) in a single prompt-cached pass, mechanically verifies every quote character-for-character against disk, runs closed-loop cached verbatim repair on any quote mismatch, and calibrates semantic entailment with **SubQ Snap 1.3** (`0` output tokens).

<p align="center">
  <img src="assets/fault-graph-savant.png" alt="Lineage Interactive 3-Way Fault-Line Graph: Whole-Corpus Savant 1.4" width="100%">
</p>

---

## Why Whole-Corpus Context Is Required for Scientific Forensics

Cross-paper errors in ML research rarely live in two abstracts. They hide across **incompatible tables, appendix footnotes, and citation chains** separated by years:

1. **Citation Telephone:** A 2024 paper (`LASP`, `2404.02882`) characterizes `GLA` (`2312.06635`) as *"data-independent gating"*, directly inverting GLA's own *"data-dependent gating"* mechanism.
2. **Mislabeled Baselines:** A 2026 vision paper (`HSMLA`, `2608.07616`) labels a `28.3M`-parameter `82.0%` row (Swin-T) as `Swin-B` (`88M`, `83.5%` in `2501.16182`).
3. **Row-Swapped Tables:** A 2024 LRA table (`CHELA`, `2406.08128`) pastes `S4`'s updated scores (`59.60, 86.82, 90.90...` from `2111.00396`) into its `DSS` row.
4. **Metric Aliasing:** Two papers compare headline "MMLU" scores computed under incompatible **5-shot** vs. **zero-shot** protocols (`2608.28444` ↔ `2510.05901`).

Chunked RAG (and even **Agentic Multi-Query RAG**) cannot reliably hold both distant sides of an unknown contradiction at once.

<p align="center">
  <img src="assets/fault-graph-rag.png" alt="BM25 Top-60 RAG Blind Spot: 56 of 80 papers invisible and 0/10 flagship catches" width="100%">
</p>

---

## Four-Track Empirical Proof

### Track 1: Controlled 3-Way Ablation (Same 80 Papers, Same `subq-savant-1.4` Model)

All three arms run the exact same `subq-savant-1.4` model, the exact same 80 real arXiv LaTeX papers, the exact same conflict/drift prompt, and the exact same verbatim + SubQ Snap 1.3 verifier ([`scripts/ablation-rag.mjs`](scripts/ablation-rag.mjs), [`scripts/ablation-agentic.mjs`](scripts/ablation-agentic.mjs)):

| Retrieval Arm | Prompt Tokens | Papers Visible | Verbatim Conflicts | Snap 1.3 ≥ 75% | Avg Snap 1.3 | Hard Factual Errors Recalled (4 pairs) | Whole-Corpus Reference Set (10 pairs) |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Whole-Corpus Savant 1.4 (No RAG)** | **1,917,734** | **80 / 80 (100%)** | **11** | **10 / 11** | **92.3%** | **4 / 4 (100%)** | **10 / 10 (100%)** |
| Agentic 6-Query RAG | 49,357 | 24 / 80 (30%) | 10 | 7 / 10 | 78.7% | **0 / 4 (0%)** | 2 / 10 (20%); missed 80% |
| BM25 Top-60 Chunked RAG (6 queries) | 40,686 | 24 / 80 (30%) | 9 | 6 / 9 | 79.4% | **0 / 4 (0%)** | **0 / 10 (0%)**; missed 100% |

> **Why RAG misses 80–100% of flagship catches (the discovery problem):**
> Flagship catches are defined as hard factual, numeric, or protocol discrepancies (mislabeled baselines, row-swapped tables, inverted gating definitions, and incompatible evaluation protocols) rather than general framing differences. **Hard Factual Errors Recalled: 4 / 4 (100%) vs 0 / 4 (0%) Agentic RAG vs 0 / 4 (0%) BM25 RAG** on the 4 hard factual error pairs (`2501.16182|2608.07616`, `2111.00396|2406.08128`, `2312.00752|2402.01771`, `2312.06635|2404.02882`), alongside the 10-pair whole-corpus reference set (`10 / 10` vs `2 / 10` vs `0 / 10`). While Agentic 6-Query RAG surfaced 7 findings with Snap ≥ 75%, **6** were general setup/terminology differences (hybrid naming, tokenizer perplexity, MQAR state size, LongBench/RULER subsets, LoRA conversion details) and only **1** high-confidence finding (2/10 pairs total, with the second scoring 12.5% Snap) matched a flagship error; you cannot write a search query for a table row-swap or citation inversion you do not know exists.
>
> **Full 11-finding breakdown for the 80-paper run:** `4` hard factual errors (`GLA` gating inversion, `Swin-T`/`Swin-B` mislabeling, `Mamba` `A` matrix misstatement, `CHELA` corrupted `DSS`/`S4` row), `3` comparability warnings (`MMLU` 5-shot vs 0-shot, `Linear Transformer` seed explosion, `LoLCATs` recovery definitions), `3` scope/follow-up differences, and `1` low-confidence ambiguity (`53.4%` Snap), plus `2` candidate pairs (`2611.32969`) rejected and demoted by the deterministic verbatim verifier (`results/80-papers/ledger.json`).
>
> **The 10-pair reference set** is the whole-corpus pass's 10 high-confidence (Snap ≥ 75%) verbatim-verified findings, measuring whether RAG recovers what whole-corpus sees. **Track 4** is an independent deterministic ground-truth benchmark for whole-corpus counting and grounding, not for conflict precision.

Even when **Savant 1.4 itself** reads the 80-paper digest and plans 6 targeted search queries, top-60 chunk retrieval still leaves **70% of the corpus invisible** and misses **8 of 10** flagship catches.

#### Pre-Registered Clean-Draft Recall Benchmark (Non-Circular)

To measure recall on known errata without contaminating the prompt, we started from the real `2601.07832` draft (which scored `0` conflicts on its own), planted `3` errata, and wrote them to [`results/80-papers/planted_check_ground_truth.json`](results/80-papers/planted_check_ground_truth.json) before any model call. All three arms use the exact `lineage check` prompt and verifier ([`scripts/benchmark-planted-check.mjs`](scripts/benchmark-planted-check.mjs)):

| Arm (Same Draft, Same 80-Paper Corpus) | Prompt Tokens | Papers Visible | Planted Recall | Precision | Avg Snap 1.3 | Catches |
|---|---:|---:|---:|---:|---:|---|
| **Whole-Corpus `lineage check` (1.92M)** | **1,925,045** (`1,924,992` cached = `99.997%`) | **80 / 80 (100%)** | **2 / 3 (66.7%)** | **100%** (`2/2`) | **98.8%** | `planted-1` GLA + `planted-2` S4; `planted-3` Mamba missed |
| BM25 Top-60 RAG (6 neutral queries) | 58,429 | 27 / 80 | 1 / 3 (33.3%) | 100% (`1/1`) | 82.2% | `planted-1` GLA only |
| Agentic 6-Query RAG | 96,062 | 19 / 80 | **0 / 3 (0.0%)** | 0% (`0/1` unrelated) | 99.3% (unrelated) | Missed all 3 planted errata |

### Track 2: 2026 arXiv Preprints & Pre-Submission Validation (`lineage check`)

Every single finding is backed by real unmodified arXiv LaTeX, including **August–December 2026 preprints** and live pre-submission linting:

- **Aug 2026 catches:** `2608.28444 ↔ 2510.05901` (MMLU 5-shot vs. zero-shot aliasing, **99.9%** Snap 1.3) and `2608.07616 ↔ 2501.16182` (28.3M Swin-T mislabeled as 88M Swin-B, **99.4%** Snap 1.3).
- **Held-out pre-submission catch:** `lineage check 2404.02882` against 79 reference papers (`1,904,435` prompt tok) caught LASP's GLA gating inversion at **99.9%** Snap 1.3.
- **Unseen Dec 16, 2026 preprint:** `lineage check 2612.25687` against all 80 papers (`1,988,182` prompt tok) returned a clean pass with **0 false positives** and **0 demoted quotes**.

### Track 3: 4M-Context Stress Track (160 Real arXiv Papers, `3.72M` Prompt Tokens)

Scaling the exact same pipeline to **160 real arXiv LaTeX papers** (`14.1M` chars, **12,720 all-pairs**) in a single HTTP 200 SSE stream ([`results/160-papers/conflicts_usage.json`](results/160-papers/conflicts_usage.json)):

- **Prompt tokens:** `3,715,577` | **Completion tokens:** `79,876` (`78,120` reasoning) | **Total:** **`3,795,453` tokens (94.9% of Savant 1.4's 4M window)**, strictly impossible on 1M/2M models.
- Surfaced `94.5%–99.7%` Snap-verified catches including **Mamba length-extrapolation drift** (`2406.07522` ↔ `2406.02080`: 1M tokens vs. failing past 4K under incompatible regimes) and **SWA baseline omission** (`2505.03005` ↔ `2608.28444`). At this scale, `80/160` populated tombstones (`50%` paper-level recall) coexist with `341/350` verified tombstone fields (`276/281` across the 5 readiness fields; `96.6%` avg Snap 1.3) and `4/11` candidate cross-paper conflicts surviving deterministic verification (`4/4` >= 75% Snap 1.3, `97.9%` avg; `7` dropped including `2` unknown paper IDs).
- **Honest scope of Track 3:** At 3.72M tokens, all `80` populated tombstones and all `4` surviving conflicts came from the initial 80 papers (`0/80` new-paper tombstone recall), so Track 3 is a 4M capacity and degradation boundary test rather than a demonstration of new-paper recall.

### Track 4: Whole-Corpus Empirical Census (1.91M vs. 3.71M Tokens)

To map Savant 1.4's sparse-attention boundary beyond per-paper extraction and cross-paper synthesis, we ran an identical deterministic-ground-truth counting census (`LINEAGE_EFFORT=high`) across our real 80-paper (`1.91M` tok) and 160-paper (`3.71M` tok) LaTeX corpora, scoring per-paper Precision/Recall/F1 and raw occurrence counts against exact regex ground truth on the exact packed text ([80p JSON](results/80-papers/count-hay.json), [160p JSON](results/160-papers/count-hay.json)). Track 4 is an independent deterministic ground-truth benchmark for whole-corpus counting and grounding, not for conflict precision:

| Counting Task (Exact Disk Ground Truth) | 80 Papers (`1,910,064` tok · `30,269` reasoning tok) | 160 Papers (`3,705,933` tok · `2,220` reasoning tok) |
|---|---|---|
| **`WikiText-103`** (doc freq) | GT `8` · Model `20` (`8` TP, `12` FP, `0` FN) → **`57.1%` F1** (`100%` R) | GT `15` · Model `6` (`0` TP, `6` FP, `15` FN) → **`0.0%` F1** |
| **`Long Range Arena`** (spelled-out, no `LRA`) | GT `9` · Model `5` (`5` TP, `0` FP, `4` FN) → **`71.4%` F1** (`100%` P) | GT `12` · Model `186` (`8` TP, `178` FP, `4` FN) → **`8.1%` F1** |
| **`FlashAttention`** (doc freq) | GT `24` · Model `21` (`17` TP, `4` FP, `7` FN) → **`75.6%` F1** | GT `53` · Model `4` (`3` TP, `1` FP, `50` FN) → **`10.5%` F1** |
| **`NIAH / Needle-in-a-Haystack`** (doc freq) | GT `15` · Model `13` (`10` TP, `3` FP, `5` FN) → **`71.4%` F1** | GT `29` · Model `4` (`2` TP, `2` FP, `27` FN) → **`12.1%` F1** |
| **Macro Doc-Level Average (4 tasks)** | **`74.5%` P · `73.3%` R · `68.9%` F1** | **`32.3%` P · `19.8%` R · `7.7%` F1** (`-61.2 pts` cliff) |
| **`SwiGLU` Total Occurrences** (term freq) | GT `48` · Model `50` (**`95.8%`** count acc; per-paper F1 **`55.6%`**) | GT `73` · Model `0` (**`0.0%`** count acc; missed all `21` papers) |

- **Empirical takeaway:** At **3.71M–3.72M prompt tokens (92.6–92.9% of 4M; up to 94.9% total with output)**, Savant 1.4 maintains high precision on **extracted claims** (`341/350` verified tombstone fields (`276/281` across the 5 readiness fields) at `96.6%` avg Snap 1.3 across `80/160` populated papers; `4/4` cross-paper conflicts at `97.9%` Snap 1.3), whereas **paper-level recall** drops to `50%` (`80/160` empty tombstones) and **whole-corpus frequency counting** drops sharply from `68.9%` F1 (1.91M) to `7.7%` F1 (3.71M), and even at 1.91M, `SwiGLU`'s seemingly strong aggregate count (`50` vs `48` = `95.8%`) masks `14` phantom false-positive papers (`41.7%` precision). This directly motivates `lineage-audit`'s architecture: use Savant 1.4 for whole-corpus cross-paper synthesis (where RAG fails) and lock every claim behind deterministic disk verification + Snap 1.3.

---

## Pre-Submission Draft Linter (`lineage check`)

Researchers run `lineage check <draft.tex|arxiv-id> <corpusDir>` before NeurIPS/ICML submission to lint citations, baseline tables, and metric definitions against an entire subfield over a **prompt-cached** reference corpus, exporting ready-to-paste **arXiv Errata** and **OpenReview comments** (`src/erratum.mjs`).

<p align="center">
  <img src="assets/pre-submit-linter.png" alt="Lineage Pre-Submission Draft Linter: Held-out LASP catch vs Unseen Dec 16 preprint clean pass" width="100%">
</p>

| Live Validation Run | Mode | Prompt Tokens | Verified Findings | Snap 1.3 | Outcome |
|---|---|---:|---:|---:|---|
| **LASP (`2404.02882`)** vs. 79 refs | `held-out` | `1,904,435` | **1** (`2312.06635 ↔ 2404.02882`) | **99.9%** | **Caught GLA gating inversion pre-submission** ([`CHECK.md`](results/80-papers/check-lasp/CHECK.md)) |
| **External Feb 2026 (`2602.04346`)** vs. 80 refs | `local-dir` | `1,918,919` (`1,899,264` cached = `98.98%`) | **2** (`InLine-Swin-B 82.0 vs 84.1` + `MALA` misattribution) | **99.6%** avg (`99.9%` + `99.4%`) | **Caught InLine baseline drift + MALA mechanism misattribution** ([`CHECK.md`](results/80-papers/check-2602.04346/CHECK.md)) |
| **External Apr 2026 (`2604.20368`)** vs. 80 refs | `local-dir` | `1,920,343` (`1,899,264` cached = `98.90%`) | **0** (`1` candidate demoted live by verifier: `1` proven / `1` unproven) | N/A | **Live verifier demoted the unproven candidate** ([`CHECK.md`](results/80-papers/check-2604.20368/CHECK.md)) |
| **External Dec 2026 (`2612.25687`)** vs. 80 refs | `external-arxiv` | `1,988,182` | **0** (`0` demoted) | N/A | **Clean pass, 0 false positives** ([`CHECK.md`](results/80-papers/check-2612.25687/CHECK.md)) |
| **External Jan 2026 (`2601.07832`)** vs. 80 refs | `local-dir` | `1,924,931` | **0** (`0` demoted) | N/A | **Clean pass, 0 false positives** ([`CHECK.md`](results/80-papers/check-2601.07832/CHECK.md)) |
| **External Mar 2026 (`2603.02727`)** vs. 80 refs | `local-dir` | `1,915,483` (`1,915,392` cached = `99.995%`) | **0** (`0` demoted) | N/A | **Clean pass, 0 false positives** ([`CHECK.md`](results/80-papers/check-2603.02727/CHECK.md)) |

---

## Highlight Verified Certificates ("Caught in 4K")

| Category | Class | Paper Pair | Verified Discrepancy | Snap 1.3 |
|---|---|---|---|---:|
| `metric_aliasing` | Comparability | [`2608.28444`](https://arxiv.org/abs/2608.28444) ↔ [`2510.05901`](https://arxiv.org/abs/2510.05901) | Both report "MMLU" recovery/accuracy, but one evaluates **5-shot** and the other **zero-shot** | **99.9%** |
| `citation_telephone` | Factual Error | [`2312.06635`](https://arxiv.org/abs/2312.06635) ↔ [`2404.02882`](https://arxiv.org/abs/2404.02882) | GLA states **data-dependent gating**; LASP cites GLA as **data-independent gating** | **99.8%** |
| `buried_contradiction` | Comparability | [`2006.16236`](https://arxiv.org/abs/2006.16236) ↔ [`2009.14794`](https://arxiv.org/abs/2009.14794) | Linear Transformer reports smooth convergence; Performer reports **all 3 seeds exploded** | **99.8%** |
| `incompatible_baseline` | Factual Error | [`2608.07616`](https://arxiv.org/abs/2608.07616) ↔ [`2501.16182`](https://arxiv.org/abs/2501.16182) | HSMLA labels a **28.3M-param** row (`82.0%`, Swin-T) as **Swin-B** (`88M`, `83.5%`) | **99.4%** |
| `citation_telephone` | Factual Error | [`2312.00752`](https://arxiv.org/abs/2312.00752) ↔ [`2402.01771`](https://arxiv.org/abs/2402.01771) | Mamba makes **$\Delta, B, C$** selective; later paper claims **$A, B, C$** are linearly input-dependent | **99.1%** |
| `baseline_drift` | Factual Error | [`2111.00396`](https://arxiv.org/abs/2111.00396) ↔ [`2406.08128`](https://arxiv.org/abs/2406.08128) | CHELA's **DSS** row in LRA contains **S4's updated scores** (`59.60, 86.82, 90.90...`) | **98.0%** |
| `baseline_drift` | Comparability | [`2505.03005`](https://arxiv.org/abs/2505.03005) ↔ [`2608.28444`](https://arxiv.org/abs/2608.28444) | Same **LoLCATs (40M)** label reported as **-28.8** vs **97.5** under incompatible recovery definitions | **96.1%** |

*(All 11 verified certificates, including 1 honestly flagged `[LOW CONFIDENCE]` at `53.4%`, are inspectable in [`results/80-papers/LINEAGE.md`](results/80-papers/LINEAGE.md) and [`docs/index.html`](docs/index.html).)*

---

## Architecture (Dual-Model SubQ Stack + Prompt Caching + Closed-Loop Repair)

```mermaid
flowchart LR
  A["arXiv LaTeX Corpus<br/>80–160 papers · 1.92M–3.72M tok"] --> B["Packer (src/pack.mjs)<br/>Frozen corpus-first prefix<br/>prompt_cache_key + x-session-id"]
  B --> C["SubQ Savant 1.4 (4M)<br/>SSE streaming + effort floors<br/>audit / conflicts / check"]
  C --> D["Mechanical Disk Verifier<br/>Exact LaTeX substring check<br/>Demote unproven &amp; unknown_paper"]
  D -->|Quote mismatch| R["Closed-Loop Cached Repair<br/>src/repair.mjs over same prefix"]
  R --> C
  D -->|Verbatim proven| E["SubQ Snap 1.3 (/v1/systemone)<br/>Batched noul entailment · 0 out tok"]
  E --> F["Outputs<br/>docs/index.html · LINEAGE.md<br/>CHECK.md · Erratum / OpenReview"]
```

- **SubQ Savant 1.4 (`subq-savant-1.4`):** Pins the frozen LaTeX corpus as the first user message with deterministic `prompt_cache_key`, `x-session-id`, `stream_options: { include_usage: true }`, and effort-based `max_tokens` floors (`low >= 16k`, `medium >= 49k`, `high >= 65k`, `max >= 131k`) so reasoning never starves JSON output.
- **Closed-Loop Verbatim Repair (`src/repair.mjs`):** When disk verification demotes a paraphrased quote, sends non-leaky diagnostics over the cached corpus prefix to recover the exact contiguous LaTeX span.
- **SubQ Snap 1.3 (`subq-snap-1.3`):** Batches up to 180 typed `noul` entailment checks per call (`0` output tokens) to calibrate confidence (`0–100%`) and flag weak support automatically.

### Empirical Cost & Prompt-Cache Economics

| Run (Source JSON) | Prompt Tokens | Cache Hit % | Output Tokens (Reasoning) | Est. Cost (USD)* |
|---|---:|---:|---:|---:|
| **80-Paper Cold Pass** ([`conflicts_usage.json`](results/80-papers/conflicts_usage.json)) | `1,917,734` | `0.0%` | `70,385` (`67,909`) | **`$0.23`** |
| **80-Paper Warm-Cached Follow-up** ([`count-hay.json`](results/80-papers/count-hay.json)) | `1,910,064` | **`99.98%`** | `31,047` (`30,269`) | **`$0.035`** |
| **160-Paper 4M Stress Pass** ([`conflicts_usage.json`](results/160-papers/conflicts_usage.json)) | `3,715,577` | `0.0%` | `79,876` (`78,120`) | **`$0.41`** |

*\*Estimated from published SubQ Savant 1.4 rates: `$0.10/1M` cold input, `$0.01/1M` cached input, `$0.50/1M` output (reasoning bills as output). Wall-clock duration is omitted because it is not recorded in the committed `*_usage.json` artifacts.*

---

## Quickstart

```bash
npm install
export SUBQ_API_KEY="your_subq_api_key"

# 1. Fetch any arXiv subfield's raw LaTeX sources
node scripts/fetch-corpus.mjs --query "speculative decoding" --limit 25 --out corpus

# 2. Whole-corpus audit + cross-paper conflict/drift pass + Snap 1.3 calibration
node bin/lineage.mjs audit corpus --out out
LINEAGE_EFFORT=max node bin/lineage.mjs conflicts corpus out/findings.json --out out
node bin/lineage.mjs snap out/findings.json --out out

# 3. Pre-submission draft linter (local draft.tex or any arXiv ID)
node bin/lineage.mjs check 2404.02882 corpus --out out/check-lasp

# 4. Run whole-corpus empirical census (optional --dry-run for exact ground truth)
node scripts/benchmark-count-hay.mjs corpus --out out/count-hay --budget 3000000

# 5. Run unit tests (14/14 passing)
npm test
```

---

## Repository Layout & Reproducibility

```text
bin/lineage.mjs            CLI: pack | audit | conflicts | snap | check | parse | verify | report
src/
  corpus.mjs               arXiv corpus loader
  pack.mjs                 Comment/bib stripper & budgeted corpus packer
  prompt.mjs               Audit, conflict/drift, and pre-submission check prompts
  model.mjs                SubQ Savant 1.4 SSE client (prompt_cache_key, x-session-id, effort floors)
  repair.mjs               Closed-loop cached verbatim quote repair
  verify.mjs               Exact substring LaTeX verifier & demotion ledger
  snap.mjs                 SubQ Snap 1.3 (/v1/systemone) batched noul entailment scorer
  compute.mjs              Readiness index (/5), benchmark coverage matrix, citation DAG
  erratum.mjs              arXiv Erratum & OpenReview peer-review comment exporter
  count-hay.mjs            Whole-corpus empirical census deterministic ground truth & P/R/F1 scorer
  report.mjs               LINEAGE.md renderer
  report-html.mjs          Standalone LINEAGE.html report generator
scripts/
  fetch-corpus.mjs         General arXiv LaTeX fetcher (--query, --limit, --seed, --out)
  ablation-rag.mjs         Controlled BM25 Top-60 RAG ablation harness
  ablation-agentic.mjs     Controlled Agentic 6-Query RAG (+cached repair) ablation harness
  benchmark-count-hay.mjs  Whole-corpus empirical census runner (1.91M / 3.71M scaling benchmark)
  benchmark-planted-check.mjs  Pre-registered clean-draft planted-errata recall benchmark (whole-corpus vs RAG)
  build-site.mjs           Generates docs/index.html monograph & interactive Fault-Line Graph
results/
  80-papers/               Primary 1.92M-token verified corpus + 3-way ablation + live checks
    manifest.json          80-paper SHA-256 LaTeX manifest
  160-papers/              4M-context stress track (3.72M prompt / 3.80M total tokens)
docs/index.html            Interactive GitHub Pages monograph & Fault-Line Graph
tests/lineage.test.mjs     Unit & CLI integration test suite (14/14 passing)
```

---

## License

MIT
