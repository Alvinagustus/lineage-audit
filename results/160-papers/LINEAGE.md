# Lineage: whole-corpus methodology audit

Corpus: **160 papers** · **3,715,577 input tokens per Savant pass** · 2026-12-17

Every claim below carries a verbatim quote that was mechanically checked against the paper source. Unverifiable rows are demoted, not shown.

## Conflict certificates

### baseline_drift · 2406.07522 ↔ 2406.02080 · Snap 1.3: 99.7%

The same Mamba family is characterized as extending to 1M tokens in one paper and as failing past 4K in the other. The evaluations differ in data, sliding-window protocol, and hidden-state initialization, so 'Mamba length extrapolation' has no single operational meaning; the two conclusions are about different measurement regimes.

| Side | Quote |
|---|---|
| A (2406.07522) | `Mamba has a slowly and stably increasing perplexity up to 1M sequence length` |
| B (2406.02080) | `has difficulty maintaining the small perplexity beyond length $T \geq 4096$` |

### incompatible_baseline · 2505.03005 ↔ 2608.28444 · Snap 1.3: 99.6%

The SOTA claim is scoped to linear-attention baselines, which exclude the simplest fixed-memory alternative. The second paper evaluates that alternative against retrofits and finds it at least as good, so the first paper's conclusion does not establish an advantage over SWA; the baseline sets are incompatible.

| Side | Quote |
|---|---|
| A (2505.03005) | `state-of-the-art downstream performance across a set of standard benchmarks for linear attention models of their size` |
| B (2608.28444) | `SWA with sinks performs as well or better than most retrofitted Linear Attention models` |

### baseline_drift · 2111.00396 ↔ 2212.14052 · Snap 1.3: 94.5%

The same S4 speech model appears 0.8 points lower in H3's comparison than in S4's own paper (CHELA also lists S4 at 97.50). H3's 'within half a point of S4' framing and S4's state-of-the-art claim therefore cannot both be read off the literature. The gap may come from training length, decoder or evaluation protocol, but no matched protocol is stated.

| Side | Quote |
|---|---|
| A (2111.00396) | `\methodabbrv{} achieves $98.3\%$ accuracy, higher than all baselines that use the $100\times$ shorter MFCC features` |
| B (2212.14052) | `97.04 & \textbf{97.50} & 96.25 & x & 30.77 & 71.66` |

### incompatible_baseline · 2312.00752 ↔ 2606.24650 · Snap 1.3: 97.9%

Linear memory can still exceed 80 GB, so the two statements are not strictly contradictory. However, the Mamba baseline in the later paper is a small model under a particular batch/sequence configuration, and the OOM at 64K is far below the million-length regime used to support the linear-scaling claim. The comparison is configuration-dependent rather than a clean refutation.

| Side | Quote |
|---|---|
| A (2312.00752) | `Mamba enjoys fast inference (5$\times$ higher throughput than Transformers) and linear scaling in sequence length` |
| B (2606.24650) | `both Mamba and Transformer run out of memory on an 80GB H100` |

## Replication Readiness Index

Across **160 papers**: **147** omit verified seeds, **122** omit a verified code link, and only **5** score 5/5.

| Paper | Method | Score | Missing |
|---|---|---|---|
| 1609.05866 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |
| 2003.14080 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |
| 2112.02262 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |
| 2203.15609 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |
| 2204.07731 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |
| 2205.14756 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |
| 2210.08431 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |
| 2310.01777 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |
| 2312.11135 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |
| 2401.00912 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |
| 2402.18668 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |
| 2405.11751 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |
| 2405.18428 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |
| 2406.07368 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |
| 2412.03814 | not reported | 0/5 | dataset, metric, baseline_setup, seeds, code |

_Fields checked: dataset, metric, baseline setup, seeds, code. Unverified quotes are excluded. Lower is worse._

## Benchmark coverage (benchmark reproducibility & efficiency coverage)

| Benchmark | papers | verified seeds | verified code | speed/latency | memory |
|---|---|---|---|---|---|
| wikitext | 9 | 3 | 4 | 4 | 3 |
| fineweb-edu | 9 | 5 | 5 | 4 | 1 |
| mqar | 8 | 4 | 3 | 6 | 4 |
| ruler | 8 | 2 | 3 | 4 | 3 |
| lra | 7 | 2 | 3 | 2 | **0** |
| pg-19 | 6 | 1 | 5 | 4 | 2 |
| pile | 6 | **0** | 6 | 2 | **0** |
| slimpajama | 5 | **0** | 4 | 5 | 3 |

Zero-coverage combinations in this corpus: lra × memory, pile × verified seeds, pile × memory, slimpajama × verified seeds

## Citation lineage (intra-corpus body mentions)

1 intra-corpus body citation edges among 160 papers (bibliographies stripped during packing).
- 2510.27258: cited by 1 corpus papers

## Verification ledger

- proven quotes: **425**
- unproven (demoted): **34**
- fields confirmed absent: **585**
- SubQ Snap 1.3 calibrated semantic entailment: **4/4** conflicts ≥75% (avg **97.9%**), **341/350** fields ≥75% (avg **96.6%**)

## Known limitations

- Token counts in the packer are estimated at ~4 chars/token; exact API token counts are recorded in `usage.json` and `conflicts_usage.json`.
- "Not reported" means not found in the extracted LaTeX source, not that it does not exist.
- Verbatim string verification checks quote existence; SubQ Snap 1.3 (`lineage snap`) adds calibrated semantic entailment probabilities and flags weak matches.
- Benchmark coverage reflects paper-level reporting across this corpus; absence here is not absence in the world.