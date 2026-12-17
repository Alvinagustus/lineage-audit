# Lineage Pre-Submission Check: `2404.02882`
- **Draft:** 2404.02882 (`2404.02882`)
- **Mode:** held-out against **79 reference papers** in a single whole-corpus pass
- **Telemetry:** 1,904,435 prompt tokens | 15,640 completion tokens
- **Mechanical Verification:** 2 verbatim quotes proven | 0 demoted
- **Semantic Entailment (SubQ Snap 1.3):** 1/1 >= 75% (avg 99.9%)
## Verified Findings (1)
### Erratum Candidate #1: citation_telephone (arXiv:2312.06635 <-> arXiv:2404.02882)

- **Category:** `citation_telephone`
- **Verification:** Verbatim LaTeX substring match on both sources | SubQ Snap 1.3 entailment: **99.9%**
- **Finding:** 2404.02882 inverts GLA's central contribution: GLA is 'Gated Linear Attention' with gates computed from the input (data-dependent), not data-independent. The error also contradicts the candidate's own general-form table, which gives GLA a token-dependent oscillation state.

**Source A (arXiv:2312.06635):**
> `In this work, we consider a data-dependent gating mechanism for linear attention.`
> *Claim:* GLA introduces data-dependent (input-dependent) per-channel gating.

**Source B (arXiv:2404.02882):**
> `GLA~\citep{yang2023gated} introduces data-independent gating and a hardware-efficient training algorithm.`
> *Claim:* Attributes data-independent gating to GLA.

**Suggested Action:** Verify the exact wording, equation, or table row in arXiv:2404.02882 against arXiv:2312.06635 before camera-ready / arXiv v+1 revision.

<details><summary>Copyable OpenReview / Peer-Review Comment</summary>

```markdown
**Methodology / Citation Check (citation_telephone)** (Snap 1.3 entailment: 99.9%)

2404.02882 inverts GLA's central contribution: GLA is 'Gated Linear Attention' with gates computed from the input (data-dependent), not data-independent. The error also contradicts the candidate's own general-form table, which gives GLA a token-dependent oscillation state.

- **arXiv:2312.06635 (verbatim LaTeX):** `In this work, we consider a data-dependent gating mechanism for linear attention.`
- **arXiv:2404.02882 (verbatim LaTeX):** `GLA~\citep{yang2023gated} introduces data-independent gating and a hardware-efficient training algorithm.`

Could the authors clarify or reconcile this discrepancy in the revised manuscript?
```
</details>

