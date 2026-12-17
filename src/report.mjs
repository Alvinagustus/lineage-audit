const escapePipe = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function renderReport({ papers, findings, computed, stats, meta = {} }) {
  const lines = [];
  const push = (...l) => lines.push(...l);
  const tokenLabel = stats.promptTokens
    ? `${stats.promptTokens.toLocaleString('en-US')} input tokens`
    : `~${(stats.tokens / 1e6).toFixed(2)}M estimated tokens`;
  push('# Lineage: whole-corpus methodology audit', '');
  push(
    `Corpus: **${papers.length} papers** · **${tokenLabel}** in one Savant request · ${meta.date || new Date().toISOString().slice(0, 10)}`,
    ''
  );
  push('Every claim below carries a verbatim quote that was mechanically checked against the paper source. Unverifiable rows are demoted, not shown.', '');

  push('## Conflict certificates', '');
  const conflicts = findings.conflicts || [];
  if (!conflicts.length) push('_No conflicts survived verification._');
  for (const c of conflicts) {
    const conf = typeof c.snap_confidence === 'number' ? ` · Snap 1.3: ${(c.snap_confidence * 100).toFixed(1)}%` : '';
    push(`### ${c.type} · ${c.paperA?.id} ↔ ${c.paperB?.id}${conf}`, '', c.why || '', '');
    push('| Side | Quote |', '|---|---|');
    push(`| A (${c.paperA?.id}) | \`${escapePipe(c.paperA?.quote)}\` |`);
    push(`| B (${c.paperB?.id}) | \`${escapePipe(c.paperB?.quote)}\` |`);
    push('');
  }

  push('## Replication Readiness Index', '');
  const missingSeeds = computed.readiness.filter((r) => r.missing.includes('seeds')).length;
  const missingCode = computed.readiness.filter((r) => r.missing.includes('code')).length;
  const perfect = computed.readiness.filter((r) => r.score === r.max).length;
  push(
    `Across **${computed.readiness.length} papers**: **${missingSeeds}** omit seeds, **${missingCode}** omit a code link, and only **${perfect}** score ${computed.readiness[0]?.max || 5}/${computed.readiness[0]?.max || 5}.`,
    ''
  );
  push('| Paper | Method | Score | Missing |', '|---|---|---|---|');
  for (const r of computed.readiness.slice(0, 15)) push(`| ${r.paper} | ${r.method} | ${r.score}/${r.max} | ${r.missing.join(', ') || '-'} |`);
  push('', '_Fields checked: dataset, metric, baseline setup, seeds, code. Lower is worse._', '');

  const gridHeading = computed.grid.scope && computed.grid.scope !== 'corpus'
    ? `## Coverage gaps (${computed.grid.scope}: dataset × metric)`
    : '## Coverage gaps (dataset × metric)';
  push(gridHeading, '');
  if (computed.grid.metrics.length) {
    push('| Dataset | ' + computed.grid.metrics.map(([m]) => m).join(' | ') + ' |');
    push('|---|' + computed.grid.metrics.map(() => '---').join('|') + '|');
    for (const row of computed.grid.cells)
      push(`| ${row.dataset} | ` + computed.grid.metrics.map(([m]) => row.counts[m] || '**0**').join(' | ') + ' |');
  } else push('_Not enough structured dataset/metric data._');
  push('', `Empty combinations in this corpus: ${computed.grid.gaps.map((g) => g.dataset + ' × ' + g.metric).join(', ') || 'none'}`, '');

  push('## Citation lineage (intra-corpus)', '');
  push(`${computed.dag.edges.length} citation edges among ${papers.length} papers.`);
  for (const [id, n] of Object.entries(computed.dag.inDeg).sort((a, b) => b[1] - a[1]).slice(0, 5)) push(`- ${id}: cited by ${n} corpus papers`);

  push('', '## Verification ledger', '');
  push(`- proven quotes: **${stats.proven}**`);
  push(`- unproven (demoted): **${stats.unproven}**`);
  push(`- fields confirmed absent: **${stats.absent}**`);
  if (findings.snap) push(`- SubQ Snap 1.3 calibrated semantic entailment: **${findings.snap.conflictsHighConf}/${findings.snap.conflictsChecked}** conflicts ≥${Math.round(findings.snap.threshold * 100)}% (avg **${(findings.snap.avgConflictConf * 100).toFixed(1)}%**), **${findings.snap.fieldsHighConf}/${findings.snap.fieldsChecked}** fields ≥${Math.round(findings.snap.threshold * 100)}% (avg **${(findings.snap.avgFieldConf * 100).toFixed(1)}%**)`);

  push('', '## Known limitations', '');
  push('- Token counts in the packer are estimated at ~4 chars/token; exact API token counts are recorded in `usage.json`.');
  push('- "Not reported" means not found in the extracted LaTeX source, not that it does not exist.');
  push('- Gaps are scoped to compatible benchmarks and metrics in this corpus; absence here is not absence in the world.');
  push('- Extraction is a single Savant pass; the hand-checked precision sample is in the README.');
  return lines.join('\n');
}
