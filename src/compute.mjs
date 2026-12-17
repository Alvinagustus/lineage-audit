import { normalize } from './verify.mjs';

const KEY_FIELDS = ['dataset', 'metric', 'baseline_setup', 'seeds', 'code'];
const isReported = (f) => Boolean(f && f.verified !== false && f.quote && !/^not reported/i.test(String(f.value || '')));

export function readiness(findings) {
  return (findings.tombstones || [])
    .map((t) => {
      const f = t.fields || {};
      const missing = KEY_FIELDS.filter((k) => !isReported(f[k]));
      return { paper: t.paper, method: f.method?.value || '?', score: KEY_FIELDS.length - missing.length, max: KEY_FIELDS.length, missing };
    })
    .sort((a, b) => a.score - b.score || a.paper.localeCompare(b.paper));
}

const BENCHMARKS = [
  ['wikitext', /\bwikitext(?:[-\s]?103)?\b/i],
  ['fineweb-edu', /\bfineweb(?:[-\s]?edu)?\b/i],
  ['mqar', /\bmqar\b/i],
  ['ruler', /\bruler\b/i],
  ['lra', /\b(?:lra|long range arena)\b/i],
  ['pg-19', /\bpg[-\s]?19\b/i],
  ['pile', /\b(?:the\s+)?pile\b/i],
  ['slimpajama', /\bslimpajama\b/i],
  ['longbench', /\blongbench\b/i],
  ['mmlu', /\bmmlu\b/i],
];

const AUDIT_COLS = [
  ['papers', () => true],
  ['verified seeds', (f) => isReported(f.seeds)],
  ['verified code', (f) => isReported(f.code)],
  ['speed/latency', (f) => isReported(f.metric) && /\b(?:throughput|latency|speed|tokens\/s|ttft|tpot|flops|time)\b/i.test(f.metric.value)],
  ['memory', (f) => isReported(f.metric) && /\b(?:memory|vram|cache size)\b/i.test(f.metric.value)],
];

const firstDataset = (v) => (String(v || '').split(/[;,(]/)[0] || '').replace(/[^a-zA-Z0-9 -]/g, '').trim().toLowerCase();

export function grid(findings) {
  const ds = new Map();
  const cells = new Map();
  for (const t of findings.tombstones || []) {
    const f = t.fields || {};
    if (!isReported(f.dataset)) continue;
    const dText = String(f.dataset.value);
    const matchedDs = BENCHMARKS.filter(([, re]) => re.test(dText)).map(([k]) => k);
    for (const d of matchedDs) {
      ds.set(d, (ds.get(d) || 0) + 1);
      for (const [col, pred] of AUDIT_COLS) {
        if (pred(f)) cells.set(d + '|' + col, (cells.get(d + '|' + col) || 0) + 1);
      }
    }
  }
  const topDs = [...ds.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (topDs.length >= 2) {
    const cols = AUDIT_COLS.map(([c]) => [c, topDs.reduce((acc, [d]) => acc + (cells.get(d + '|' + c) || 0), 0)]);
    const gaps = [];
    for (const [d] of topDs) {
      for (const [c] of cols) {
        if (c !== 'papers' && !(cells.get(d + '|' + c) || 0)) gaps.push({ dataset: d, metric: c });
      }
    }
    return {
      scope: 'benchmark reproducibility & efficiency coverage',
      datasets: topDs,
      metrics: cols,
      gaps,
      cells: topDs.map(([d]) => ({ dataset: d, counts: Object.fromEntries(cols.map(([c]) => [c, cells.get(d + '|' + c) || 0])) })),
    };
  }

  // Fallback for non-LM corpora: first dataset x reproducibility/efficiency columns
  const fbDs = new Map();
  const fbCells = new Map();
  for (const t of findings.tombstones || []) {
    const f = t.fields || {};
    if (!isReported(f.dataset)) continue;
    const d = firstDataset(f.dataset.value);
    if (!d) continue;
    fbDs.set(d, (fbDs.get(d) || 0) + 1);
    for (const [col, pred] of AUDIT_COLS) {
      if (pred(f)) fbCells.set(d + '|' + col, (fbCells.get(d + '|' + col) || 0) + 1);
    }
  }
  const topFb = [...fbDs.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const cols = AUDIT_COLS.map(([c]) => [c, topFb.reduce((acc, [d]) => acc + (fbCells.get(d + '|' + c) || 0), 0)]);
  const gaps = [];
  for (const [d] of topFb) {
    for (const [c] of cols) {
      if (c !== 'papers' && !(fbCells.get(d + '|' + c) || 0)) gaps.push({ dataset: d, metric: c });
    }
  }
  return {
    scope: 'reproducibility & efficiency coverage',
    datasets: topFb,
    metrics: cols,
    gaps,
    cells: topFb.map(([d]) => ({ dataset: d, counts: Object.fromEntries(cols.map(([c]) => [c, fbCells.get(d + '|' + c) || 0])) })),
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
