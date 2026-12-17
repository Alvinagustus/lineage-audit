# Lineage: whole-corpus methodology audit

Corpus: **80 papers** · **1,917,734 input tokens per Savant pass** · 2026-12-17

Every claim below carries a verbatim quote that was mechanically checked against the paper source. Unverifiable rows are demoted, not shown.

## Conflict certificates

### buried_contradiction · 2006.16236 ↔ 2009.14794 · Snap 1.3: 99.8%

Both papers evaluate the same Linear Transformer baseline, but one reports stable convergence to the softmax loss while the other reports that every seed exploded and stopped. The claimed stability of linear attention is therefore not supported under the other paper's implementation and setting, so the two results cannot be treated as a common baseline comparison.

| Side | Quote |
|---|---|
| A (2006.16236) | `We observe that linear converges smoothly and reaches a lower loss than lsh due to the lack of noise introduced by hashing. In particular, it reaches the same loss as softmax.` |
| B (2009.14794) | `In the unidirectional 36-ProGen setting, we ran 3 seeds of the Linear Transformer, and found that all 3 seeds produced exploding gradients very early on, stopping the training run.` |

### metric_aliasing · 2608.28444 ↔ 2510.05901 · Snap 1.3: 99.9%

Both papers report MMLU-based comparisons for hybrid or converted linear attention, but one uses 5-shot MMLU and the other uses zero-shot MMLU. Absolute scores and recovery percentages under the same metric name are therefore not directly comparable.

| Side | Quote |
|---|---|
| A (2608.28444) | `Performance recovery (student score divided by teacher score) on MMLU-5shot and the average of 6 benchmarks (MMLU-5shot, ARC-C, ARC-E, Hellaswag, PIQA, Winogrande).` |
| B (2510.05901) | `For evaluation, we report performance on popular LM-Eval tasks, all zero-shot: PIQA, ARC-Easy, ARC-Challenge (acc norm), HellaSwag (acc norm), WinoGrande, and MMLU.` |

### incompatible_baseline · 2608.07616 ↔ 2501.16182 · Snap 1.3: 99.4%

The named baseline differs by 1.5 accuracy points and by parameter count: HSMLA lists 28.3M parameters, which matches Swin-T (~29M), not Swin-B (88M). The baseline was therefore reconfigured or mislabeled; against the standard Swin-B number, HSMLA-B2 would not match it, so the claimed superiority rests on a weakened baseline.

| Side | Quote |
|---|---|
| A (2608.07616) | `Swin Transformer-B~\cite{swin} & 28.3 & $82.0 \pm 0.3$ & $45.2 \pm 2.1$ & $1.0\times$` |
| B (2501.16182) | `Swin-B~\cite{liu2021swin}   & 88 & 15.4 &  83.5` |

### baseline_drift · 2111.00396 ↔ 2406.08128 · Snap 1.3: 98.0%

CHELA's DSS row is contaminated by S4's updated numbers: after DSS's own 57.60 it lists 59.60, 86.82, 90.90, 88.65, 94.20 and 86.09, exactly S4's updated scores with Path-X 96.35 dropped. The same baseline configuration is thus reported under two different labels, and the listed DSS average is not the average of its entries.

| Side | Quote |
|---|---|
| A (2111.00396) | `The results reported in \cref{tab:lra} have been updated to results from the papers \citep{gu2022s4d,gu2022hippo}.` |
| B (2406.08128) | `DSS \citep{gupta2022diagonal}                       & 57.60                               & 59.60 & 86.82` |

### baseline_drift · 2505.03005 ↔ 2608.28444 · Snap 1.3: 96.1%

The same LoLCATs conversion label is used with different base checkpoints and different recovery definitions (chance-corrected relative score versus student/teacher recovery), producing a discrepancy of more than 100 points on MMLU. Neither table supplies a directly comparable LoLCATs baseline.

| Side | Quote |
|---|---|
| A (2505.03005) | `LoLCats/Hedgehog$^b$ \citep{zhang2024lolcatslowranklinearizinglarge} & 40M & 2 & - & -28.8 & 63.5` |
| B (2608.28444) | `LoLCATs \citep{zhang2024lolcatslowranklinearizinglarge} & 40M & 2 & 83.2 (2.2) & 97.5 (1.3)` |

### citation_telephone · 2312.00752 ↔ 2402.01771 · Snap 1.3: 99.1%

The later paper mischaracterizes the earlier mechanism: A is not selective in Mamba, a point Mamba's own text makes explicitly by saying selectivity in dt is enough to ensure selectivity in the discretized parameters. Comparisons that assume A is selective describe a different model.

| Side | Quote |
|---|---|
| A (2312.00752) | `The main difference is simply making several parameters $\dt, \B, \C$ functions of the input` |
| B (2402.01771) | `The fundamental innovation of the Mamba architecture is to make the $A$, $B$, and $C$ matrices of the SSM linearly input-dependent.` |

### baseline_drift · 2111.00396 ↔ 2212.14052 · Snap 1.3: 53.4% [LOW CONFIDENCE]

The S4 entry used by H3 is 0.82 points below S4's published result on the same SC10 raw-audio task. The source of the S4 number (re-run versus published) is not stated, so later comparisons against 'S4' inherit an ambiguous baseline.

| Side | Quote |
|---|---|
| A (2111.00396) | `\textbf{\methodabbrv}  & \underline{93.96} & \textbf{98.32}    & \textbf{96.30}` |
| B (2212.14052) | `Table~\ref{table:speech} shows that \hthree comes within half a point of S4, the state-of-the-art method.` |

### buried_contradiction · 2402.04347 ↔ 2603.16063 · Snap 1.3: 82.0%

The table-level detail in the vision study directly contradicts the general recovery claim made by the language-model paper. The 99% figure is setting-dependent and does not transfer to vision Transformers.

| Side | Quote |
|---|---|
| A (2402.04347) | `Experiments show \name{} recovers over 99\% of standard Transformer quality in train-from-scratch and finetuned-conversion settings` |
| B (2603.16063) | `\emph{aligning attention alone is insufficient to transfer adequate prior knowledge}` |

### citation_telephone · 2312.00752 ↔ 2406.02080 · Snap 1.3: 90.6%

The later paper turns a task-specific extrapolation result into a blanket failure claim. Mamba's statement concerns induction heads, whereas LongSSM measures language-model perplexity, so the two claims are about different settings.

| Side | Quote |
|---|---|
| A (2312.00752) | `It generalizes perfectly to million-length sequences, or $4000\times$ longer than it saw during training` |
| B (2406.02080) | `it is shown that the state-of-the-art Mamba~\citep{gu2023.MambaLinearTimeSequence} failed to achieve length extension beyond 4k` |

### citation_telephone · 2312.06635 ↔ 2404.02882 · Snap 1.3: 99.8%

The later paper's characterization is incorrect: GLA's own text states that its gating is data-dependent. The mischaracterization distorts how subsequent gating and communication designs are motivated.

| Side | Quote |
|---|---|
| A (2312.06635) | `In this work, we consider a data-dependent gating mechanism for linear attention.` |
| B (2404.02882) | `GLA~\citep{yang2023gated} introduces data-independent gating and a hardware-efficient training algorithm.` |

### citation_telephone · 2404.02882 ↔ 2502.07563 · Snap 1.3: 97.8%

LASP presents the ring P2P exchange as maximizing right-product kernel utilization, while LASP-2 describes the same mechanism as many small send/receive operations that are slow and hard to overlap with computation. The later analysis directly qualifies the earlier headline efficiency claim.

| Side | Quote |
|---|---|
| A (2404.02882) | `This design maximizes the utilization of right-product kernel tricks in linear attention, by only exchanging one single intermediate state` |
| B (2502.07563) | `LASP-1 utilizes a ring-style P2P communication, which needs to launch many \texttt{send} \& \texttt{receive} operators` |

## Replication Readiness Index

Across **80 papers**: **67** omit verified seeds, **42** omit a verified code link, and only **5** score 5/5.

| Paper | Method | Score | Missing |
|---|---|---|---|
| 2310.11685 | Theoretical and synthetic comparison of softmax versus linear attention | 2/5 | dataset, seeds, code |
| 2403.13600 | VL-Mamba multimodal LLM with vision selective scan connector | 2/5 | metric, seeds, code |
| 2406.02080 | Previous-hidden-state initialization with truncated BPTT for length extension | 2/5 | dataset, seeds, code |
| 2407.19832 | Mamba-2 multimodal LLM with Mamba-2 Scan Connector (MSC) and SwiGLU | 2/5 | metric, seeds, code |
| 2601.22379 | SPLA: block sparse exact attention plus residual linear attention | 2/5 | metric, seeds, code |
| 2610.26834 | Kronecker Delta Rule: bilinear scalar-target delta rule with Kronecker features; KronLSTM | 2/5 | baseline_setup, seeds, code |
| 2612.03155 | Permutation-independent capacity analysis of Hebbian linear attention with geometric constructions | 2/5 | dataset, seeds, code |
| 2006.04768 | Linformer low-rank linear self-attention | 3/5 | seeds, code |
| 2210.04259 | Linear attention coupled Fourier neural operator (LAFNO) | 3/5 | seeds, code |
| 2305.12498 | Multi-head state space model with inter-head gating; Stateformer hybrid | 3/5 | seeds, code |
| 2311.14495 | Stable reparameterization for state-space models | 3/5 | metric, code |
| 2401.13660 | Token-free byte-level Mamba SSM | 3/5 | seeds, code |
| 2402.04347 | Learnable linear attention trained to mimic softmax attention | 3/5 | seeds, code |
| 2404.02882 | LASP sequence parallelism with P2P ring communication for linear attention | 3/5 | dataset, seeds |
| 2502.01578 | Refined gated linear attention with bounded exp feature, stable norm, refining gate | 3/5 | seeds, code |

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

8 intra-corpus body citation edges among 80 papers (bibliographies stripped during packing).
- 2506.04761: cited by 3 corpus papers
- 2312.06635: cited by 1 corpus papers
- 2406.07522: cited by 1 corpus papers
- 2501.16182: cited by 1 corpus papers
- 2212.14052: cited by 1 corpus papers

## Verification ledger

- proven quotes: **434**
- unproven (demoted): **29**
- fields confirmed absent: **105**
- SubQ Snap 1.3 calibrated semantic entailment: **10/11** conflicts ≥75% (avg **92.3%**), **342/348** fields ≥75% (avg **96.7%**)

## Known limitations

- Token counts in the packer are estimated at ~4 chars/token; exact API token counts are recorded in `usage.json` and `conflicts_usage.json`.
- "Not reported" means not found in the extracted LaTeX source, not that it does not exist.
- Verbatim string verification checks quote existence; SubQ Snap 1.3 (`lineage snap`) adds calibrated semantic entailment probabilities and flags weak matches.
- Benchmark coverage reflects paper-level reporting across this corpus; absence here is not absence in the world.