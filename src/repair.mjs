/**
 * Closed-loop non-leaky verbatim quote repair prompt builder.
 * When mechanical disk verification demotes a conflict because a quote had a minor
 * paraphrase or LaTeX macro mismatch, this builds a concise follow-up turn over the
 * SAME cached corpus prefix so Savant 1.4 can copy the exact contiguous LaTeX span.
 */
export function buildRepairFeedback(candidates, ledger) {
  const failed = new Map();
  for (const row of ledger) {
    if (!row.field.startsWith('conflict_')) continue;
    if (row.status === 'proven') continue;
    const m = row.field.match(/^conflict_(\d+)_(.+)_(A|B)$/);
    if (!m) continue;
    const idx = Number(m[1]);
    const side = m[3];
    if (!failed.has(idx)) failed.set(idx, []);
    failed.get(idx).push({ side, paper: row.paper, status: row.status, badQuote: row.quote });
  }
  if (!failed.size) return null;

  const lines = [
    `MECHANICAL VERIFICATION DIAGNOSTIC (${failed.size} candidate conflict(s) failed exact LaTeX substring check on disk):`,
    '',
  ];
  for (const [idx, errs] of failed) {
    const c = candidates[idx];
    if (!c) continue;
    lines.push(`- Candidate #${idx} (${c.type}: ${c.paperA?.id} <-> ${c.paperB?.id}):`);
    for (const e of errs) {
      lines.push(`  * Side ${e.side} (${e.paper}) failed (${e.status}): "${String(e.badQuote || '').slice(0, 140)}"`);
    }
  }
  lines.push('');
  lines.push('REPAIR INSTRUCTIONS:');
  lines.push('- Re-emit ONLY the repaired conflicts above (plus keep any already-verified conflicts if helpful) as ONE JSON object: {"conflicts":[...]}.');
  lines.push('- For each failed side, locate the exact sentence/table row in the frozen corpus above and copy a **character-for-character contiguous substring (45 to 170 chars)** directly from raw LaTeX — no paraphrasing, no ellipses, no dropped macros.');
  lines.push('- If a claim is not actually supported by verbatim LaTeX in that paper, drop that conflict rather than guessing.');
  return { count: failed.size, prompt: lines.join('\n') };
}
