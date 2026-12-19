const normalize = (s) => String(s || '').replace(/\s+/g, ' ').trim();

export function verifyFindings(corpus, findings) {
  const sources = new Map(corpus.map((p) => [p.id, normalize(p.text)]));
  const ledger = [];
  for (const t of findings.tombstones || []) {
    const src = sources.get(t.paper);
    for (const [field, v] of Object.entries(t.fields || {})) {
      if (!v || typeof v !== 'object') continue;
      const q = normalize(v.quote);
      if (!src) {
        ledger.push({ paper: t.paper, field, status: 'unknown_paper', quote: q.slice(0, 140) });
        continue;
      }
      if (!q) {
        ledger.push({ paper: t.paper, field, status: 'absent', value: String(v.value || '').slice(0, 80) });
        continue;
      }
      const ok = src.includes(q);
      const parts = String(v.value || '')
        .toLowerCase()
        .split(/[,;]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const ql = q.toLowerCase();
      const support = ok && parts.length ? parts.filter((p) => ql.includes(p)).length / parts.length : ok ? 1 : 0;
      ledger.push({ paper: t.paper, field, status: ok ? 'proven' : 'unproven', support: Number(support.toFixed(2)), quote: q.slice(0, 140) });
    }
    for (const [i, b] of (t.buried_details || []).entries()) {
      const q = normalize(b.quote);
      const src2 = sources.get(t.paper) || '';
      const status = !src ? 'unknown_paper' : q && src2.includes(q) ? 'proven' : 'unproven';
      ledger.push({ paper: t.paper, field: 'buried_' + i, status, quote: q.slice(0, 140) });
    }
  }
  for (const [idx, c] of (findings.conflicts || []).entries()) {
    for (const side of ['A', 'B']) {
      const s = c['paper' + side] || {};
      const src = sources.get(s.id) || '';
      const q = normalize(s.quote);
      const status = !src ? 'unknown_paper' : q && src.includes(q) ? 'proven' : 'unproven';
      ledger.push({
        paper: s.id || '?',
        field: `conflict_${idx}_${c.type}_${side}`,
        conflictIndex: idx,
        side,
        status,
        quote: q.slice(0, 140),
      });
    }
  }
  const count = (st) => ledger.filter((l) => l.status === st).length;
  const provenRows = ledger.filter((l) => l.status === 'proven');
  const supportFull = provenRows.filter((l) => (l.support ?? 1) >= 0.75).length;
  const supportPartial = provenRows.length - supportFull;
  return {
    ledger,
    proven: count('proven'),
    unproven: count('unproven') + count('unknown_paper'),
    absent: count('absent'),
    supportFull,
    supportPartial,
  };
}

export function demoteUnproven(findings, ledger) {
  const bad = new Set(
    ledger
      .filter((l) => l.status === 'unproven' || l.status === 'unknown_paper')
      .map((l) => l.paper + '|' + l.field)
  );
  for (const t of findings.tombstones || []) {
    for (const [field, v] of Object.entries(t.fields || {})) {
      if (!v || typeof v !== 'object') continue;
      v.verified = bad.has(t.paper + '|' + field) ? false : normalize(v.quote) ? true : null;
    }
    t.buried_details = (t.buried_details || []).filter((b, i) => !bad.has(t.paper + '|buried_' + i));
  }
  const conflictStatus = new Map(
    ledger
      .filter((l) => typeof l.conflictIndex === 'number')
      .map((l) => [`${l.conflictIndex}|${l.side}`, l.status])
  );
  findings.conflicts = (findings.conflicts || []).filter((_, idx) =>
    conflictStatus.get(`${idx}|A`) === 'proven' && conflictStatus.get(`${idx}|B`) === 'proven'
  );
  return findings;
}

export function dedupConflicts(conflicts = []) {
  const seen = new Set();
  return conflicts.filter((c) => {
    const sides = [
      `${c.paperA?.id || ''}:${normalize(c.paperA?.quote || '')}`,
      `${c.paperB?.id || ''}:${normalize(c.paperB?.quote || '')}`,
    ].sort();
    const k = `${c.type || ''}|${sides[0]}|${sides[1]}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export { normalize };
