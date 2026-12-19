# Lineage Pre-Submission Check: `2602.04346`

- **Draft:** 2602.04346 (`2602.04346`)
- **Mode:** local-dir against **80 reference papers** in a single whole-corpus pass
- **Telemetry:** 1,918,919 prompt tokens | 36,027 completion tokens
- **Mechanical Verification:** 4 verbatim quotes proven | 0 demoted
- **Semantic Entailment (SubQ Snap 1.3):** 2/2 >= 75% (avg 99.6%)

## Verified Findings (2)

### Erratum Candidate #1: citation_telephone (arXiv:2507.00698 <-> arXiv:2602.04346)

- **Class:** Factual Error
- **Category:** `citation_telephone`
- **Verification:** Verbatim LaTeX substring match on both sources | SubQ Snap 1.3 entailment: **99.4%**
- **Finding:** MALA's stated cause is magnitude neglect: the denominator normalization makes the attention weights independent of ||phi(Q)||, which is a property of the division, not of the non-negativity of the feature map. The candidate misattributes MALA's mechanism to the kernel constraint.

**Source A (arXiv:2507.00698):**
> `Linear Attention entirely disregards the magnitude information of the Query`
> *Claim:* MALA attributes the linear-attention performance gap to the normalized formulation cancelling the Query's magnitude.

**Source B (arXiv:2602.04346):**
> `MALA \citep{mala} and NaLaFormer \citep{nalaformer} also link this gap to information loss induced by non-negative feature maps.`
> *Claim:* The candidate attributes MALA's diagnosis to information loss caused by non-negative feature maps.

**Suggested Action:** Verify the exact wording, equation, or table row in arXiv:2602.04346 against arXiv:2507.00698 before camera-ready / arXiv v+1 revision.

<details><summary>Copyable OpenReview / Peer-Review Comment</summary>

```markdown
**Methodology / Citation Check [Factual Error] (citation_telephone)** (Snap 1.3 entailment: 99.4%)

MALA's stated cause is magnitude neglect: the denominator normalization makes the attention weights independent of ||phi(Q)||, which is a property of the division, not of the non-negativity of the feature map. The candidate misattributes MALA's mechanism to the kernel constraint.

- **arXiv:2507.00698 (verbatim LaTeX):** `Linear Attention entirely disregards the magnitude information of the Query`
- **arXiv:2602.04346 (verbatim LaTeX):** `MALA \citep{mala} and NaLaFormer \citep{nalaformer} also link this gap to information loss induced by non-negative feature maps.`

Could the authors clarify or reconcile this discrepancy in the revised manuscript?
```
</details>

### Comparability Check #2: baseline_drift (arXiv:2412.06590 <-> arXiv:2602.04346)

- **Class:** Comparability
- **Category:** `baseline_drift`
- **Verification:** Verbatim LaTeX substring match on both sources | SubQ Snap 1.3 entailment: **99.9%**
- **Finding:** The candidate re-reports the InLine baseline as 82.0, 2.1 points below the original paper's 84.1 for the same parameter count and FLOPs; within the candidate's own table 82.0 is even lower than InLine-Swin-T (82.4), which is inconsistent with the InLine paper where the B variant is the stronger model.

**Source A (arXiv:2412.06590):**
> `& ${224}^2$     & 88M       & 15.4G     & \textbf{84.1\,{\scriptsize (+0.6)}}`
> *Claim:* InLine-Swin-B at 224^2, 88M parameters and 15.4G FLOPs reaches 84.1 top-1 accuracy.

**Source B (arXiv:2602.04346):**
> `InLine-Swin-B \citep{inline}  &88M    &15.4G   &82.0`
> *Claim:* The candidate reports InLine-Swin-B at 88M/15.4G with only 82.0 top-1 accuracy.

**Suggested Action:** Reconcile the differing protocols, splits, metric definitions, or recovery formulas between arXiv:2412.06590 and arXiv:2602.04346, or state the mismatch explicitly in the manuscript.

<details><summary>Copyable OpenReview / Peer-Review Comment</summary>

```markdown
**Methodology / Citation Check [Comparability] (baseline_drift)** (Snap 1.3 entailment: 99.9%)

The candidate re-reports the InLine baseline as 82.0, 2.1 points below the original paper's 84.1 for the same parameter count and FLOPs; within the candidate's own table 82.0 is even lower than InLine-Swin-T (82.4), which is inconsistent with the InLine paper where the B variant is the stronger model.

- **arXiv:2412.06590 (verbatim LaTeX):** `& ${224}^2$     & 88M       & 15.4G     & \textbf{84.1\,{\scriptsize (+0.6)}}`
- **arXiv:2602.04346 (verbatim LaTeX):** `InLine-Swin-B \citep{inline}  &88M    &15.4G   &82.0`

Could the authors clarify or reconcile this discrepancy in the revised manuscript?
```
</details>

