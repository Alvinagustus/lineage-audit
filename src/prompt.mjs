const FIELDS = [
  ['method', 'the model or method name this paper proposes, e.g. "Linformer"'],
  ['dataset', 'the main datasets used for the headline result'],
  ['metric', 'the metric name AND how it is computed (normalized? what split? what tokenizer?)'],
  ['baseline_setup', 'how the main baseline was configured (same budget? same hyperparameters? same data?)'],
  ['seeds', 'number of seeds or runs, if reported'],
  ['code', 'code or checkpoint link, if reported'],
];

export function buildReminder() {
  return `REMINDER (the corpus above is complete; answer from it):
Return ONE JSON object only: {"tombstones":[{"paper":"<arxiv id>","fields":{"method":{"value":"","quote":"","section":""},"dataset":{...},"metric":{...},"baseline_setup":{...},"seeds":{...},"code":{...}},"buried_details":[{"value":"","quote":"","section":""}]}],"conflicts":[{"type":"incompatible_baseline|metric_aliasing|split_mismatch|buried_contradiction|baseline_drift|citation_telephone","paperA":{"id":"","quote":"","claim":""},"paperB":{"id":"","quote":"","claim":""},"why":""}]}
One tombstone for EVERY attached paper. Quotes must be verbatim contiguous substrings from that paper's LaTeX; a quote that cannot be found is discarded. Use "not reported" with an empty quote when a field is absent. Never refuse: return the JSON even if some fields are weak.`;
}

export function buildConflictPrompt({ digest, paperCount }) {
  const rows = digest
    .map(
      (d) =>
        `- ${d.paper} | ${d.method} | dataset: ${d.dataset} | metric: ${d.metric} | baseline: ${d.baseline_setup} | seeds: ${d.seeds}`
    )
    .join('\n');
  return `You are auditing ${paperCount} research papers in ONE whole-corpus pass for cross-paper methodological conflicts, baseline drift, and citation telephone.
The full LaTeX source of all ${paperCount} papers is attached. Below is the tombstone digest extracted from them:
${rows}

Your job is to find **8 to 12 distinct, high-signal cross-paper findings** that ONLY a whole-corpus reader holding all ${paperCount} papers at once can spot. Look across all 6 categories:
1. incompatible_baseline: paper A claims to beat baseline X, but X was configured (compute budget, hyperparameters, data, sequence length) differently in A than in B, which also evaluates X.
2. metric_aliasing: the same metric name (e.g. MMLU, perplexity, accuracy) is computed differently across A and B (5-shot vs 0-shot, SentencePiece-renormalized vs raw perplexity, acc vs acc_norm, different tokenizers).
3. split_mismatch: the same dataset or benchmark is evaluated on incompatible splits, subsets, or context-length regimes.
4. buried_contradiction: a detail buried in A's appendix, footnote, or ablation table directly contradicts a headline claim or assumption in B.
5. baseline_drift: a baseline's reported stability, score, or architecture (e.g., Linear Transformer, Linformer, Mamba, GLA, Performer) drifts across later papers that re-evaluate or swap components of it (different feature maps, different layers, different tuning).
6. citation_telephone: a later paper cites or characterizes an earlier paper in THIS corpus to justify a claim, limitation, or design choice that the earlier paper's own text qualifies, restricts, or contradicts.

CRITICAL VERBATIM QUOTE RULES (every quote is mechanically substring-checked against the raw LaTeX — any mismatch is discarded):
- Copy a **contiguous, character-for-character substring (45 to 170 characters)** directly from the named paper's LaTeX source.
- Keep any LaTeX commands inside the span (like \\textit{...}, \\cite{...}, $...$) EXACTLY as written, OR choose a clean contiguous prose span inside one sentence that has no LaTeX commands.
- NEVER paraphrase, NEVER normalize punctuation/hyphens, NEVER drop words or \\cite{} macros, NEVER use ellipses (...), and NEVER stitch two non-adjacent clauses together.
- Both paperA.id and paperB.id MUST be exact arXiv IDs from the attached corpus, and each pair must be distinct.
- Aim for 8 to 12 rock-solid, diverse pairs spanning multiple papers and categories.`;
}

export function buildConflictReminder() {
  return `REMINDER: Return ONE JSON object only: {"conflicts":[{"type":"incompatible_baseline|metric_aliasing|split_mismatch|buried_contradiction|baseline_drift|citation_telephone","paperA":{"id":"","quote":"","claim":""},"paperB":{"id":"","quote":"","claim":""},"why":""}]}
Target 8 to 12 distinct pairs across the 6 categories. Every quote MUST be an exact contiguous substring copied verbatim from that paper's LaTeX (keep macros intact or pick a macro-free contiguous span). No prose, no code fences.`;
}

export function buildPrompt({ papers, chunkIndex, chunkCount }) {
  const ids = papers.map((p) => p.id).join(', ');
  return `You are auditing a corpus of research papers for methodology problems.
The full LaTeX source of ${papers.length} papers is attached${chunkCount > 1 ? ` in ${chunkCount} parts; this is part ${chunkIndex + 1}` : ''}: ${ids}.

Read EVERY paper carefully, including appendix and tables. Then return ONE JSON object, no prose, no code fences, with this exact shape:

{
  "tombstones": [
    {
      "paper": "<arxiv id>",
      "fields": {
${FIELDS.map(([k, d]) => `        "${k}": { "value": "<short value, or 'not reported'>", "quote": "<verbatim LaTeX snippet copied exactly from that paper, empty if not reported>", "section": "<section/table/figure where you found it>" }`).join(',\n')}
      },
      "buried_details": [
        { "value": "<short description>", "quote": "<verbatim snippet>", "section": "<where>" }
      ]
    }
  ],
  "conflicts": [
    {
      "type": "incompatible_baseline | metric_aliasing | split_mismatch | buried_contradiction | baseline_drift | citation_telephone",
      "paperA": { "id": "<id>", "quote": "<verbatim snippet>", "claim": "<one line>" },
      "paperB": { "id": "<id>", "quote": "<verbatim snippet>", "claim": "<one line>" },
      "why": "<one or two lines explaining the incompatibility>"
    }
  ]
}

Hard rules:
- A single pass is required. Never refuse, never ask to batch, never return prose. A valid JSON with "not reported" in weak fields is always better than a refusal.
- One tombstone per attached paper, keyed by its exact arXiv id.
- Quotes must be copied character-for-character from the source (you may cut at any point, but no paraphrase, no ellipsis, no added words). A quote that is not found verbatim in that paper is discarded.
- If a field is not reported anywhere in the paper, use "not reported" with an empty quote. Do not invent.
- For conflicts, only report pairs where BOTH papers are in the corpus, and prefer real methodological incompatibilities (different metric definitions under the same name, baselines tuned differently, different data splits, baseline drift, citation telephone) over stylistic differences.
- Keep every value under 120 characters and every quote under 300 characters.
- buried_details: at most 1 per paper: a hyperparameter or assumption buried in an appendix, footnote or table that a reader of the abstract would miss.
- Be complete rather than eager: it is fine to return zero conflicts.
`;
}
