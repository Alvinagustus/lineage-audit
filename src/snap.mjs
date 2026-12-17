export async function runSnap({ state, questions, model = process.env.LINEAGE_SNAP_MODEL || 'subq-snap-1.3', timeoutMs = 120000 }) {
  const key = process.env.SUBQ_API_KEY;
  if (!key) throw new Error('SUBQ_API_KEY not set (needed for SubQ Snap 1.3 semantic verification)');
  const res = await fetch('https://api.subq.ai/v1/systemone', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ model, state, questions }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const raw = await res.text();
    throw new Error(`SubQ Snap API ${res.status}: ${raw.slice(0, 400)}`);
  }
  return res.json();
}

function requireNoul(answers, key) {
  const val = answers?.[key]?.noul;
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new Error(`SubQ Snap API missing numeric noul answer for key "${key}"`);
  }
  return Number(val.toFixed(4));
}

export async function verifySemanticWithSnap(findings, { threshold = 0.75, batchSize = 180 } = {}) {
  const totalUsage = { input_tokens: 0, output_tokens: 0, requests: 0 };
  const addUsage = (u) => {
    if (!u) return;
    totalUsage.input_tokens += u.input_tokens || 0;
    totalUsage.output_tokens += u.output_tokens || 0;
    totalUsage.requests += 1;
  };

  const conflicts = findings.conflicts || [];
  const conflictScores = [];
  if (conflicts.length) {
    const stateLines = conflicts.map((c, i) => [
      `[C${i}] type=${c.type} | ${c.paperA?.id} vs ${c.paperB?.id}`,
      `Claimed incompatibility: ${c.why || ''}`,
      `Quote A (${c.paperA?.id}): ${c.paperA?.quote || ''}`,
      `Quote B (${c.paperB?.id}): ${c.paperB?.quote || ''}`,
    ].join('\n'));
    const questions = {};
    for (let i = 0; i < conflicts.length; i++) {
      questions[`c_${i}`] = {
        type: 'noul',
        instructions: `For [C${i}], do Quote A and Quote B genuinely substantiate the claimed methodological conflict, baseline drift, or citation telephone?`,
        criteria: {
          true: 'Both quotes directly support the claimed contradiction, metric/baseline incompatibility, drift, or mischaracterization',
          false: 'Quotes do not support the claim, are unrelated, or the claimed conflict is exaggerated',
        },
      };
    }
    const res = await runSnap({ state: stateLines.join('\n\n'), questions });
    addUsage(res.usage);
    for (let i = 0; i < conflicts.length; i++) {
      const p = requireNoul(res.answers, `c_${i}`);
      conflicts[i].snap_confidence = p;
      conflictScores.push({ index: i, type: conflicts[i].type, paperA: conflicts[i].paperA?.id, paperB: conflicts[i].paperB?.id, confidence: p });
    }
  }

  const items = [];
  for (const t of findings.tombstones || []) {
    for (const [field, v] of Object.entries(t.fields || {})) {
      if (!v || typeof v !== 'object' || v.verified === false || !v.quote) continue;
      if (/^not reported/i.test(String(v.value || ''))) continue;
      items.push({ paper: t.paper, field, ref: v });
    }
  }
  const fieldScores = [];
  for (let start = 0; start < items.length; start += batchSize) {
    const slice = items.slice(start, start + batchSize);
    const stateLines = slice.map((it, idx) =>
      `[F${idx}] paper=${it.paper} | field=${it.field} | value="${it.ref.value}" | quote="${it.ref.quote}"`
    );
    const questions = {};
    for (let idx = 0; idx < slice.length; idx++) {
      questions[`f_${idx}`] = {
        type: 'noul',
        instructions: `For [F${idx}], does the verbatim quote genuinely entail or substantiate the extracted field value?`,
        criteria: {
          true: 'The quote directly supports the core extracted value for that field',
          false: 'The quote does not support the extracted value or contradicts it',
        },
      };
    }
    const res = await runSnap({ state: stateLines.join('\n'), questions });
    addUsage(res.usage);
    for (let idx = 0; idx < slice.length; idx++) {
      const p = requireNoul(res.answers, `f_${idx}`);
      slice[idx].ref.snap_confidence = p;
      fieldScores.push({ paper: slice[idx].paper, field: slice[idx].field, confidence: p });
    }
  }

  const avg = (arr) => (arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(4)) : 0);
  const summary = {
    model: process.env.LINEAGE_SNAP_MODEL || 'subq-snap-1.3',
    threshold,
    conflictsChecked: conflictScores.length,
    conflictsHighConf: conflictScores.filter((x) => x.confidence >= threshold).length,
    avgConflictConf: avg(conflictScores.map((x) => x.confidence)),
    fieldsChecked: fieldScores.length,
    fieldsHighConf: fieldScores.filter((x) => x.confidence >= threshold).length,
    avgFieldConf: avg(fieldScores.map((x) => x.confidence)),
    usage: totalUsage,
  };
  return { conflictScores, fieldScores, summary };
}
