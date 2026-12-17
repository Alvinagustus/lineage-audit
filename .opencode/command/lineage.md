---
description: Whole-corpus methodology audit with Lineage (tombstones, conflicts, gaps, readiness)
---

Run a Lineage audit over the corpus.

1. Execute in the project root: `node bin/lineage.mjs audit $ARGUMENTS --out out`
   - `$ARGUMENTS` is the corpus directory (default: `corpus`).
2. When it finishes, read `out/LINEAGE.md` and summarize for the user:
   - the request size (tokens) and paper count,
   - the most readiness-poor papers,
   - every conflict certificate that survived verification,
   - the empty dataset × metric combinations,
   - the provenance ledger (proven / unproven / absent).
3. Mention that every claim in the report is quote-verified against the paper source, and point to `out/LINEAGE.md`.
