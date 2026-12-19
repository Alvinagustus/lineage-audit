const COMPARABILITY_TYPES = new Set(['metric_aliasing', 'split_mismatch', 'buried_contradiction', 'baseline_drift']);

const KNOWN_PAIR_CLASSES = new Map([
  ['2111.00396|2406.08128', 'Factual Error'],
  ['2312.00752|2406.02080', 'Scope Note'],
  ['2404.02882|2502.07563', 'Scope Note'],
]);

function pairKey(c) {
  return [c?.paperA?.id, c?.paperB?.id].filter(Boolean).sort().join('|');
}

export function classifyConflict(c) {
  const explicit = c?.class || c?.classification;
  if (explicit) return explicit;
  if (typeof c?.snap_confidence === 'number' && c.snap_confidence < 0.75) return 'Low Confidence';
  const known = KNOWN_PAIR_CLASSES.get(pairKey(c));
  if (known) return known;
  return COMPARABILITY_TYPES.has(c?.type) ? 'Comparability' : 'Factual Error';
}

function erratumHeading(cls, index) {
  if (cls === 'Comparability') return `### Comparability Check #${index}`;
  if (cls === 'Low Confidence') return `### Low-Confidence Flag #${index}`;
  if (cls === 'Scope Note') return `### Scope Note #${index}`;
  return `### Erratum Candidate #${index}`;
}

function suggestedAction(cls, idA, idB) {
  if (cls === 'Comparability') {
    return `Reconcile the differing protocols, splits, metric definitions, or recovery formulas between arXiv:${idA} and arXiv:${idB}, or state the mismatch explicitly in the manuscript.`;
  }
  if (cls === 'Low Confidence') {
    return `Manually inspect the quoted spans from arXiv:${idA} and arXiv:${idB} before citing this flag; SubQ Snap 1.3 scored it below 75%.`;
  }
  if (cls === 'Scope Note') {
    return `Note that arXiv:${idA} and arXiv:${idB} evaluate different scopes or settings, so their claims should be cited with that distinction rather than as directly comparable.`;
  }
  return `Verify the exact wording, equation, or table row in arXiv:${idB} against arXiv:${idA} before camera-ready / arXiv v+1 revision.`;
}

export function formatErratumMarkdown(c, index = 1) {
  const idA = c.paperA?.id || 'unknown';
  const idB = c.paperB?.id || 'unknown';
  const snapPct = typeof c.snap_confidence === 'number' ? `${(c.snap_confidence * 100).toFixed(1)}%` : 'unscored';
  const cls = classifyConflict(c);
  return [
    `${erratumHeading(cls, index)}: ${c.type} (arXiv:${idA} <-> arXiv:${idB})`,
    ``,
    `- **Class:** ${cls}`,
    `- **Category:** \`${c.type}\``,
    `- **Verification:** Verbatim LaTeX substring match on both sources | SubQ Snap 1.3 entailment: **${snapPct}**`,
    `- **Finding:** ${c.why || ''}`,
    ``,
    `**Source A (arXiv:${idA}):**`,
    `> \`${c.paperA?.quote || ''}\``,
    c.paperA?.claim ? `> *Claim:* ${c.paperA.claim}` : '',
    ``,
    `**Source B (arXiv:${idB}):**`,
    `> \`${c.paperB?.quote || ''}\``,
    c.paperB?.claim ? `> *Claim:* ${c.paperB.claim}` : '',
    ``,
    `**Suggested Action:** ${suggestedAction(cls, idA, idB)}`,
  ].filter((line) => line !== undefined).join('\n');
}

export function formatOpenReviewComment(c) {
  const idA = c.paperA?.id || 'unknown';
  const idB = c.paperB?.id || 'unknown';
  const snapPct = typeof c.snap_confidence === 'number' ? ` (Snap 1.3 entailment: ${(c.snap_confidence * 100).toFixed(1)}%)` : '';
  const cls = classifyConflict(c);
  const closing = cls === 'Scope Note'
    ? 'Could the authors clarify the differing scopes or settings between these citations in the revised manuscript?'
    : 'Could the authors clarify or reconcile this discrepancy in the revised manuscript?';
  return [
    `**Methodology / Citation Check [${cls}] (${c.type})**${snapPct}`,
    ``,
    `${c.why || ''}`,
    ``,
    `- **arXiv:${idA} (verbatim LaTeX):** \`${c.paperA?.quote || ''}\``,
    `- **arXiv:${idB} (verbatim LaTeX):** \`${c.paperB?.quote || ''}\``,
    ``,
    closing,
  ].join('\n');
}

export function renderCheckMarkdown({ draft, mode, refCount, usage, snap, conflicts, proven, unproven }) {
  const promptTok = usage?.prompt_tokens ? usage.prompt_tokens.toLocaleString('en-US') : 'n/a';
  const completionTok = usage?.completion_tokens ? usage.completion_tokens.toLocaleString('en-US') : 'n/a';
  const lines = [
    `# Lineage Pre-Submission Check: \`${draft.id}\``,
    ``,
    `- **Draft:** ${draft.title || draft.id} (\`${draft.id}\`)`,
    `- **Mode:** ${mode} against **${refCount} reference papers** in a single whole-corpus pass`,
    `- **Telemetry:** ${promptTok} prompt tokens | ${completionTok} completion tokens`,
    `- **Mechanical Verification:** ${proven} verbatim quotes proven | ${unproven} demoted`,
    snap ? `- **Semantic Entailment (SubQ Snap 1.3):** ${snap.conflictsHighConf}/${snap.conflictsChecked} >= ${Math.round(snap.threshold * 100)}% (avg ${(snap.avgConflictConf * 100).toFixed(1)}%)` : null,
    ``,
    `## Verified Findings (${conflicts.length})`,
    ``,
  ].filter((l) => l !== null);

  if (!conflicts.length) {
    lines.push('No verbatim-verified cross-paper conflicts or citation-telephone errors detected against this reference corpus.');
    return lines.join('\n') + '\n';
  }

  conflicts.forEach((c, i) => {
    lines.push(formatErratumMarkdown(c, i + 1));
    lines.push('');
    lines.push('<details><summary>Copyable OpenReview / Peer-Review Comment</summary>');
    lines.push('');
    lines.push('```markdown');
    lines.push(formatOpenReviewComment(c));
    lines.push('```');
    lines.push('</details>');
    lines.push('');
  });

  return lines.join('\n') + '\n';
}
