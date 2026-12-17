export function formatErratumMarkdown(c, index = 1) {
  const idA = c.paperA?.id || 'unknown';
  const idB = c.paperB?.id || 'unknown';
  const snapPct = typeof c.snap_confidence === 'number' ? `${(c.snap_confidence * 100).toFixed(1)}%` : 'unscored';
  return [
    `### Erratum Candidate #${index}: ${c.type} (arXiv:${idA} <-> arXiv:${idB})`,
    ``,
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
    `**Suggested Action:** Verify the exact wording, equation, or table row in arXiv:${idB} against arXiv:${idA} before camera-ready / arXiv v+1 revision.`,
  ].filter((line) => line !== undefined).join('\n');
}

export function formatOpenReviewComment(c) {
  const idA = c.paperA?.id || 'unknown';
  const idB = c.paperB?.id || 'unknown';
  const snapPct = typeof c.snap_confidence === 'number' ? ` (Snap 1.3 entailment: ${(c.snap_confidence * 100).toFixed(1)}%)` : '';
  return [
    `**Methodology / Citation Check (${c.type})**${snapPct}`,
    ``,
    `${c.why || ''}`,
    ``,
    `- **arXiv:${idA} (verbatim LaTeX):** \`${c.paperA?.quote || ''}\``,
    `- **arXiv:${idB} (verbatim LaTeX):** \`${c.paperB?.quote || ''}\``,
    ``,
    `Could the authors clarify or reconcile this discrepancy in the revised manuscript?`,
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
