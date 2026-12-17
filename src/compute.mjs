import { normalize } from './verify.mjs';

const KEY_FIELDS = ['dataset', 'metric', 'baseline_setup', 'seeds', 'code'];
const isReported = (f) => f && f.verified !== false && f.quote && !/^not reported/i.test(String(f.value || ''));

export function readiness(findings) {
  return (findings.tombstones || [])
    .map((t) => {
      const f = t.fields || {};
      const missing = KEY_FIELDS.filter((k) => !isReported(f[k]));
      return { paper: t.paper, method: f.method?.value || '?', score: KEY_FIELDS.length - missing.length, max: KEY_FIELDS.length, missing };
    })
    .sort((a, b) => a.score - b.score || a.paper.localeCompare(b.paper));
}

const LM_DATASETS = [
  ['wikitext', /\bwikitext(?:[-\s]?103)?\b/i],
  ['fineweb-edu', /\bfineweb(?:[-\s]?edu)?\b/i],
  ['ruler', /\bruler\b/i],
  ['pile', /\b(?:the\s+)?pile\b/i],
  ['mqar', /\bmqar\b/i],
  ['lra', /\b(?:lra|long range arena)\b/i],
  ['pg-19', /\bpg[-\s]?19\b/i],
  ['slimpajama', /\bslimpajama\b/i],
  ['longbench', /\blongbench\b/i],
  ['mmlu', /\bmmlu\b/i],
];

const LM_METRICS = [
  ['accuracy', /\b(?:acc(?:uracy)?|zero-shot|recall)\b/i],
  ['perplexity', /\b(?:perplexity|ppl)\b/i],
  ['loss', /\b(?:loss|nll)\b/i],
  ['throughput/latency', /\b(?:throughput|latency|speed|tokens\/s|ttft|tpot|flops|time)\b/i],
  ['memory', /\b(?:memory|vram|cache size)\b/i],
  ['bpb/bpd', /\b(?:bits?[-\s]per[-\s](?:byte|dim(?:ension)?)|bpb|bpd)\b/i],
];

const METRIC_RE = /(perplexity|accuracy|bpb|bits per byte|fid|bleu|nll|loss|exact match|wer)/i;
const metricName = (v) => (METRIC_RE.exec(v || '') || [null])[0]?.toLowerCase() || null;
const firstDataset = (v) => (String(v || '').split(/[;,(]/)[0] || '').replace(/[^a-zA-Z0-9 ]/g, '').trim().toLowerCase();

export function grid(findings) {
  const ds = new Map();
  const ms = new Map();
  const cells = new Map();
  for (const t of findings.tombstones || []) {
    const f = t.fields || {};
    const dText = isReported(f.dataset) ? String(f.dataset.value) : '';
    const mText = isReported(f.metric) ? String(f.metric.value) : '';
    const matchedDs = LM_DATASETS.filter(([, re]) => re.test(dText)).map(([k]) => k);
    const matchedMs = LM_METRICS.filter(([, re]) => re.test(mText)).map(([k]) => k);
    for (const d of matchedDs) {
      ds.set(d, (ds.get(d) || 0) + 1);
      for (const m of matchedMs) {
        ms.set(m, (ms.get(m) || 0) + 1);
        cells.set(d + '|' + m, (cells.get(d + '|' + m) || 0) + 1);
      }
    }
  }
  const topLmDs = [...ds.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (topLmDs.length >= 2) {
    const topMs = LM_METRICS.map(([m]) => [m, ms.get(m) || 0]);
    const gaps = [];
    for (const [d] of topLmDs) for (const [m] of topMs) if (!cells.has(d + '|' + m)) gaps.push({ dataset: d, metric: m });
    return {
      scope: 'language/sequence benchmarks',
      datasets: topLmDs,
      metrics: topMs,
      gaps,
      cells: topLmDs.map(([d]) => ({ dataset: d, counts: Object.fromEntries(topMs.map(([m]) => [m, cells.get(d + '|' + m) || 0])) })),
    };
  }

  // Fallback for non-LM corpora
  const fbDs = new Map();
  const fbMs = new Map();
  const fbCells = new Map();
  for (const t of findings.tombstones || []) {
    const f = t.fields || {};
    const d = isReported(f.dataset) ? firstDataset(f.dataset.value) : '';
    const m = isReported(f.metric) ? metricName(f.metric.value) : null;
    if (!d || !m) continue;
    fbDs.set(d, (fbDs.get(d) || 0) + 1);
    fbMs.set(m, (fbMs.get(m) || 0) + 1);
    fbCells.set(d + '|' + m, (fbCells.get(d + '|' + m) || 0) + 1);
  }
  const topDs = [...fbDs.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const topMs = [...fbMs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const gaps = [];
  for (const [d] of topDs) for (const [m] of topMs) if (!fbCells.has(d + '|' + m)) gaps.push({ dataset: d, metric: m });
  return {
    scope: 'corpus',
    datasets: topDs,
    metrics: topMs,
    gaps,
    cells: topDs.map(([d]) => ({ dataset: d, counts: Object.fromEntries(topMs.map(([m]) => [m, fbCells.get(d + '|' + m) || 0])) })),
  };
}

export function citationDag(papers) {
  const norm = (s) => normalize(s).toLowerCase();
  const titles = papers.map((p) => ({ id: p.id, key: norm(p.title).slice(0, 60) }));
  const edges = [];
  for (const p of papers) {
    const hay = norm(p.text);
    for (const t of titles) {
      if (t.id === p.id || t.key.length < 20) continue;
      if (hay.includes(t.key) || hay.includes(t.id)) edges.push({ from: p.id, to: t.id });
    }
  }
  const inDeg = {};
  const outDeg = {};
  for (const e of edges) {
    inDeg[e.to] = (inDeg[e.to] || 0) + 1;
    outDeg[e.from] = (outDeg[e.from] || 0) + 1;
  }
  return { edges, inDeg, outDeg };
}
