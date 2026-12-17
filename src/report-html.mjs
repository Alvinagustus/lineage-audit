const safeJson = (obj) =>
  JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

export function renderHtmlReport({ papers, findings, ledger = [], computed, stats, meta = {} }) {
  const payload = {
    meta: {
      date: meta.date || new Date().toISOString().slice(0, 10),
      paperCount: papers.length,
      promptTokens: stats.promptTokens || null,
      estTokens: stats.tokens || 0,
      proven: stats.proven || 0,
      unproven: stats.unproven || 0,
      absent: stats.absent || 0,
    },
    conflicts: findings.conflicts || [],
    tombstones: findings.tombstones || [],
    readiness: computed.readiness || [],
    grid: computed.grid || { scope: 'corpus', datasets: [], metrics: [], gaps: [], cells: [] },
    dag: computed.dag || { edges: [], inDeg: {}, outDeg: {} },
    snap: findings.snap || null,
    ledger,
  };

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lineage — Whole-Corpus Methodology Audit (${papers.length} Papers)</title>
<style>
  :root {
    --bg: #0b0f14;
    --surface: #121821;
    --surface-2: #18202c;
    --border: #253041;
    --text: #e6edf3;
    --muted: #93a1b3;
    --accent: #3fb950;
    --accent-soft: rgba(63, 185, 80, 0.14);
    --blue: #58a6ff;
    --amber: #d29922;
    --amber-soft: rgba(210, 153, 34, 0.16);
    --red: #f85149;
    --red-soft: rgba(248, 81, 73, 0.16);
    --purple: #bc8cff;
    --purple-soft: rgba(188, 140, 255, 0.15);
    --mono: ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, monospace;
    --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: var(--bg); color: var(--text); font-family: var(--sans); line-height: 1.5; }
  a { color: var(--blue); text-decoration: none; }
  a:hover { text-decoration: underline; }
  .wrap { max-width: 1240px; margin: 0 auto; padding: 32px 24px 80px; }
  header { border-bottom: 1px solid var(--border); padding-bottom: 24px; margin-bottom: 28px; }
  .eyebrow { font-family: var(--mono); font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--accent); margin-bottom: 8px; }
  h1 { font-size: 32px; line-height: 1.15; margin: 0 0 8px; letter-spacing: -0.02em; }
  .sub { color: var(--muted); font-size: 15px; margin: 0; max-width: 780px; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-top: 22px; }
  .kpi { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; }
  .kpi .val { font-family: var(--mono); font-size: 24px; font-weight: 700; color: var(--text); }
  .kpi .val.good { color: var(--accent); }
  .kpi .val.warn { color: var(--amber); }
  .kpi .lbl { font-size: 12px; color: var(--muted); margin-top: 4px; }

  nav.sections { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 28px; position: sticky; top: 0; z-index: 10; background: rgba(11,15,20,0.92); backdrop-filter: blur(8px); padding: 12px 0; border-bottom: 1px solid var(--border); }
  nav.sections a { font-family: var(--mono); font-size: 13px; padding: 6px 12px; border-radius: 6px; background: var(--surface); border: 1px solid var(--border); color: var(--text); }
  nav.sections a:hover { border-color: var(--accent); text-decoration: none; }

  section { margin-bottom: 44px; scroll-margin-top: 64px; }
  h2 { font-size: 22px; margin: 0 0 6px; display: flex; align-items: center; gap: 10px; }
  .sec-note { color: var(--muted); font-size: 14px; margin: 0 0 16px; }

  .pills { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
  .pill { font-family: var(--mono); font-size: 12px; padding: 6px 11px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface); color: var(--muted); cursor: pointer; transition: 0.12s; }
  .pill:hover { border-color: var(--blue); color: var(--text); }
  .pill.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }

  .cards { display: grid; grid-template-columns: 1fr; gap: 16px; }
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 18px 20px; }
  .card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
  .card-title { font-family: var(--mono); font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .badge { font-family: var(--mono); font-size: 11px; padding: 3px 8px; border-radius: 5px; text-transform: uppercase; letter-spacing: 0.05em; border: 1px solid transparent; }
  .b-buried_contradiction { background: var(--red-soft); color: var(--red); border-color: rgba(248,81,73,0.35); }
  .b-metric_aliasing { background: var(--amber-soft); color: var(--amber); border-color: rgba(210,153,34,0.35); }
  .b-baseline_drift { background: var(--purple-soft); color: var(--purple); border-color: rgba(188,140,255,0.35); }
  .b-citation_telephone { background: rgba(88,166,255,0.16); color: var(--blue); border-color: rgba(88,166,255,0.35); }
  .b-incompatible_baseline, .b-split_mismatch { background: var(--amber-soft); color: var(--amber); border-color: rgba(210,153,34,0.35); }
  .verified-chip { font-family: var(--mono); font-size: 11px; color: var(--accent); background: var(--accent-soft); padding: 3px 8px; border-radius: 5px; }
  .card-why { color: var(--text); font-size: 14px; margin: 0 0 14px; }
  .quotes { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 12px; }
  .qbox { background: var(--bg); border: 1px solid var(--border); border-left: 3px solid var(--accent); border-radius: 8px; padding: 12px 14px; }
  .qbox .qmeta { font-family: var(--mono); font-size: 12px; color: var(--muted); margin-bottom: 6px; display: flex; justify-content: space-between; gap: 8px; }
  .qbox .qclaim { font-size: 13px; color: var(--text); margin-bottom: 8px; font-weight: 500; }
  .qbox code { display: block; font-family: var(--mono); font-size: 12px; color: #c9d1d9; white-space: pre-wrap; word-break: break-word; }

  .toolbar { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 14px; }
  .search { flex: 1; min-width: 220px; background: var(--surface); border: 1px solid var(--border); color: var(--text); padding: 8px 12px; border-radius: 8px; font-size: 14px; }
  .search:focus { outline: none; border-color: var(--blue); }

  .table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  th, td { padding: 10px 14px; text-align: left; border-bottom: 1px solid var(--border); vertical-align: top; }
  th { font-family: var(--mono); font-size: 12px; color: var(--muted); background: var(--surface-2); position: sticky; top: 0; }
  tr.clickable { cursor: pointer; }
  tr.clickable:hover td { background: rgba(88,166,255,0.07); }
  .score { font-family: var(--mono); font-weight: 700; padding: 2px 7px; border-radius: 5px; display: inline-block; }
  .s-0, .s-1, .s-2 { background: var(--red-soft); color: var(--red); }
  .s-3 { background: var(--amber-soft); color: var(--amber); }
  .s-4 { background: rgba(88,166,255,0.16); color: var(--blue); }
  .s-5 { background: var(--accent-soft); color: var(--accent); }
  .mono { font-family: var(--mono); }
  .muted { color: var(--muted); }

  .hm td.cell { font-family: var(--mono); text-align: center; font-weight: 700; border-left: 1px solid var(--border); }
  .hm td.zero { background: var(--red-soft); color: var(--red); }
  .hm td.low { background: rgba(63,185,80,0.10); color: #9be9a8; }
  .hm td.mid { background: rgba(63,185,80,0.22); color: #7ee787; }
  .hm td.high { background: rgba(63,185,80,0.36); color: #d2fedb; }

  .drawer-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.62); z-index: 50; display: none; }
  .drawer-backdrop.open { display: block; }
  .drawer { position: fixed; top: 0; right: 0; bottom: 0; width: min(620px, 100vw); background: var(--surface); border-left: 1px solid var(--border); z-index: 51; transform: translateX(100%); transition: transform 0.18s ease-out; overflow-y: auto; padding: 24px; }
  .drawer.open { transform: translateX(0); }
  .drawer-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; border-bottom: 1px solid var(--border); padding-bottom: 14px; margin-bottom: 18px; }
  .close-btn { background: var(--surface-2); border: 1px solid var(--border); color: var(--text); font-family: var(--mono); padding: 6px 10px; border-radius: 6px; cursor: pointer; }
  .field-row { background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 12px 14px; margin-bottom: 10px; }
  .field-row .fk { font-family: var(--mono); font-size: 12px; color: var(--muted); display: flex; justify-content: space-between; margin-bottom: 4px; }
  .field-row .fv { font-size: 14px; font-weight: 500; margin-bottom: 6px; }
  .field-row .fq { font-family: var(--mono); font-size: 12px; color: #c9d1d9; background: var(--surface); padding: 8px 10px; border-radius: 6px; border-left: 3px solid var(--accent); word-break: break-word; }
  .field-row .fq.demoted { border-left-color: var(--red); color: var(--red); }
  .st-proven { color: var(--accent); }
  .st-unproven { color: var(--red); }
  .st-absent { color: var(--muted); }
  footer { border-top: 1px solid var(--border); padding-top: 20px; color: var(--muted); font-size: 13px; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="eyebrow">Lineage · Whole-Corpus Methodology Audit · SubQ Savant 1.4 + SubQ Snap 1.3</div>
    <h1>${papers.length} Research Papers Audited in Whole-Corpus Context</h1>
    <p class="sub">Every methodological claim and cross-paper conflict certificate below is mechanically quote-verified against the raw arXiv LaTeX source. Unverified quotes are demoted to the provenance ledger and excluded from scores and findings.</p>
    <div class="kpis" id="kpis"></div>
  </header>

  <nav class="sections">
    <a href="#conflicts">Conflict &amp; Drift Certificates</a>
    <a href="#readiness">Readiness Index (${papers.length} Papers)</a>
    <a href="#heatmap">Coverage Heatmap</a>
    <a href="#ledger">Verification &amp; Demotion Ledger</a>
  </nav>

  <section id="conflicts">
    <h2>Conflict, Baseline Drift &amp; Citation Telephone Certificates</h2>
    <p class="sec-note">Cross-paper incompatibilities surfaced by holding the entire corpus in one Savant context window. Both quotes in every card were string-checked verbatim against the paper LaTeX.</p>
    <div class="pills" id="conflict-filters"></div>
    <div class="cards" id="conflict-cards"></div>
  </section>

  <section id="readiness">
    <h2>Replication Readiness Index</h2>
    <p class="sec-note" id="readiness-summary"></p>
    <div class="toolbar">
      <input class="search" id="paper-search" type="search" placeholder="Filter by arXiv ID, method, dataset, or metric...">
      <div class="pills" id="score-filters" style="margin:0"></div>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th style="width:110px">Paper</th><th>Method</th><th style="width:90px">Score</th><th style="width:200px">Missing (Verified)</th></tr>
        </thead>
        <tbody id="readiness-body"></tbody>
      </table>
    </div>
    <p class="sec-note" style="margin-top:8px">Click any row to open the full quote &amp; provenance drawer for that paper.</p>
  </section>

  <section id="heatmap">
    <h2 id="heatmap-title">Coverage Heatmap</h2>
    <p class="sec-note">Paper-level reproducibility and efficiency reporting across top benchmarks. Highlighted zeros mark missing verified seeds, code, speed/latency, or memory reporting.</p>
    <div class="table-wrap"><table class="hm" id="heatmap-table"></table></div>
  </section>

  <section id="ledger">
    <h2>Verification &amp; Demotion Ledger</h2>
    <p class="sec-note">Inspect every quote check—including exact demoted rows that failed verbatim verification against the paper source.</p>
    <div class="pills" id="ledger-tabs"></div>
    <div class="toolbar">
      <input class="search" id="ledger-search" type="search" placeholder="Filter ledger by paper ID, field, or quote...">
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th style="width:110px">Paper</th><th style="width:150px">Field</th><th style="width:95px">Status</th><th>Quote / Value</th></tr></thead>
        <tbody id="ledger-body"></tbody>
      </table>
    </div>
  </section>

  <footer>
    Generated by <strong>Lineage</strong> · Quote-verified whole-corpus methodology audit on SubQ Savant 1.4 · <span id="meta-date"></span>
  </footer>
</div>

<div class="drawer-backdrop" id="backdrop"></div>
<aside class="drawer" id="drawer" aria-hidden="true">
  <div class="drawer-head">
    <div>
      <div class="eyebrow" id="d-id"></div>
      <h2 id="d-method" style="font-size:18px;margin:0"></h2>
    </div>
    <button class="close-btn" id="d-close">ESC · Close</button>
  </div>
  <div id="d-content"></div>
</aside>

<script id="lineage-data" type="application/json">${safeJson(payload)}</script>
<script>
const DATA = JSON.parse(document.getElementById('lineage-data').textContent);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tombMap = new Map(DATA.tombstones.map((t) => [t.paper, t]));

// KPIs
const tokText = DATA.meta.promptTokens ? DATA.meta.promptTokens.toLocaleString('en-US') : '~' + (DATA.meta.estTokens / 1e6).toFixed(2) + 'M';
const perfect = DATA.readiness.filter((r) => r.score === r.max).length;
document.getElementById('meta-date').textContent = DATA.meta.date;
document.getElementById('kpis').innerHTML = [
  [tokText, 'Input tokens (per Savant pass)', 'good'],
  [DATA.conflicts.length, 'Verified conflict/drift certs', 'good'],
  [DATA.meta.proven, 'Quotes proven verbatim', 'good'],
  [DATA.meta.unproven, 'Quotes demoted (unproven)', 'warn'],
  [DATA.meta.absent, 'Fields confirmed absent', ''],
  [perfect + '/' + DATA.meta.paperCount, 'Papers scoring 5/5', ''],
  ...(DATA.snap ? [[(DATA.snap.avgConflictConf * 100).toFixed(1) + '%', 'Snap 1.3 conflict entailment', 'good']] : []),
].map(([v, l, cls]) => '<div class="kpi"><div class="val ' + cls + '">' + esc(v) + '</div><div class="lbl">' + esc(l) + '</div></div>').join('');

// Conflicts
let activeType = 'all';
const types = ['all', ...new Set(DATA.conflicts.map((c) => c.type))];
function renderConflicts() {
  document.getElementById('conflict-filters').innerHTML = types.map((t) => {
    const n = t === 'all' ? DATA.conflicts.length : DATA.conflicts.filter((c) => c.type === t).length;
    return '<button class="pill ' + (activeType === t ? 'active' : '') + '" data-t="' + esc(t) + '">' + esc(t.replace(/_/g, ' ')) + ' (' + n + ')</button>';
  }).join('');
  document.querySelectorAll('#conflict-filters .pill').forEach((b) => b.onclick = () => { activeType = b.dataset.t; renderConflicts(); });

  const list = activeType === 'all' ? DATA.conflicts : DATA.conflicts.filter((c) => c.type === activeType);
  document.getElementById('conflict-cards').innerHTML = list.length ? list.map((c) => {
    const a = c.paperA || {}, b = c.paperB || {};
    return '<article class="card">' +
      '<div class="card-head"><div class="card-title">' +
        '<span class="badge b-' + esc(c.type) + '">' + esc(c.type.replace(/_/g, ' ')) + '</span>' +
        '<a href="https://arxiv.org/abs/' + esc(a.id) + '" target="_blank" rel="noopener">' + esc(a.id) + '</a> ↔ ' +
        '<a href="https://arxiv.org/abs/' + esc(b.id) + '" target="_blank" rel="noopener">' + esc(b.id) + '</a>' +
      '</div><span style="display:flex;gap:6px;flex-wrap:wrap"><span class="verified-chip">✓ VERBATIM VERIFIED</span>' + (typeof c.snap_confidence === 'number' ? '<span class="verified-chip" style="' + (c.snap_confidence < (DATA.snap?.threshold ?? 0.75) ? 'color:var(--amber);background:var(--amber-soft)' : 'color:var(--blue);background:rgba(88,166,255,0.14)') + '">SNAP 1.3: ' + (c.snap_confidence * 100).toFixed(1) + '%' + (c.snap_confidence < (DATA.snap?.threshold ?? 0.75) ? ' · LOW CONF' : '') + '</span>' : '') + '</span></div>' +
      '<p class="card-why">' + esc(c.why) + '</p>' +
      '<div class="quotes">' +
        '<div class="qbox"><div class="qmeta"><span>Side A · ' + esc(a.id) + '</span></div>' +
          (a.claim ? '<div class="qclaim">' + esc(a.claim) + '</div>' : '') +
          '<code>' + esc(a.quote) + '</code></div>' +
        '<div class="qbox"><div class="qmeta"><span>Side B · ' + esc(b.id) + '</span></div>' +
          (b.claim ? '<div class="qclaim">' + esc(b.claim) + '</div>' : '') +
          '<code>' + esc(b.quote) + '</code></div>' +
      '</div></article>';
  }).join('') : '<div class="card muted">No conflicts in this category.</div>';
}
renderConflicts();

// Readiness
const missingSeeds = DATA.readiness.filter((r) => r.missing.includes('seeds')).length;
const missingCode = DATA.readiness.filter((r) => r.missing.includes('code')).length;
document.getElementById('readiness-summary').innerHTML =
  'Across <strong>' + DATA.readiness.length + ' papers</strong>: <strong>' + missingSeeds + '</strong> lack verified seeds, <strong>' +
  missingCode + '</strong> lack a verified code link, and only <strong>' + perfect + '</strong> score 5/5. Unverified quotes are excluded.';

let scoreFilter = 'all';
let paperQuery = '';
const scoreOpts = [
  ['all', 'All (' + DATA.readiness.length + ')'],
  ['2', '2/5'], ['3', '3/5'], ['4', '4/5'], ['5', '5/5'],
  ['no-seeds', 'Missing seeds'], ['no-code', 'Missing code']
];
function renderReadiness() {
  document.getElementById('score-filters').innerHTML = scoreOpts.map(([k, lbl]) =>
    '<button class="pill ' + (scoreFilter === k ? 'active' : '') + '" data-k="' + k + '">' + lbl + '</button>'
  ).join('');
  document.querySelectorAll('#score-filters .pill').forEach((b) => b.onclick = () => { scoreFilter = b.dataset.k; renderReadiness(); });

  const q = paperQuery.trim().toLowerCase();
  const rows = DATA.readiness.filter((r) => {
    if (scoreFilter === 'no-seeds' && !r.missing.includes('seeds')) return false;
    if (scoreFilter === 'no-code' && !r.missing.includes('code')) return false;
    if (/^[2-5]$/.test(scoreFilter) && String(r.score) !== scoreFilter) return false;
    if (q) {
      const t = tombMap.get(r.paper);
      const hay = (r.paper + ' ' + r.method + ' ' + (t?.fields?.dataset?.value || '') + ' ' + (t?.fields?.metric?.value || '')).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  document.getElementById('readiness-body').innerHTML = rows.map((r) =>
    '<tr class="clickable" data-paper="' + esc(r.paper) + '">' +
      '<td class="mono"><a href="https://arxiv.org/abs/' + esc(r.paper) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">' + esc(r.paper) + '</a></td>' +
      '<td>' + esc(r.method) + '</td>' +
      '<td><span class="score s-' + r.score + '">' + r.score + '/' + r.max + '</span></td>' +
      '<td class="mono muted">' + esc(r.missing.join(', ') || '—') + '</td>' +
    '</tr>'
  ).join('');
  document.querySelectorAll('#readiness-body tr.clickable').forEach((tr) => tr.onclick = () => openDrawer(tr.dataset.paper));
}
document.getElementById('paper-search').oninput = (e) => { paperQuery = e.target.value; renderReadiness(); };
renderReadiness();

// Heatmap
if (DATA.grid.scope && DATA.grid.scope !== 'corpus') {
  document.getElementById('heatmap-title').textContent = 'Coverage Heatmap (' + DATA.grid.scope + ')';
}
const hm = document.getElementById('heatmap-table');
if (DATA.grid.metrics.length && DATA.grid.cells.length) {
  let html = '<thead><tr><th>Benchmark</th>' + DATA.grid.metrics.map(([m]) => '<th style="text-align:center">' + esc(m) + '</th>').join('') + '</tr></thead><tbody>';
  for (const row of DATA.grid.cells) {
    html += '<tr><td class="mono"><strong>' + esc(row.dataset) + '</strong></td>';
    for (const [m] of DATA.grid.metrics) {
      const v = row.counts[m] || 0;
      const cls = m === 'papers' ? '' : v === 0 ? 'zero' : v <= 2 ? 'low' : v <= 5 ? 'mid' : 'high';
      html += '<td class="cell ' + cls + '">' + v + '</td>';
    }
    html += '</tr>';
  }
  hm.innerHTML = html + '</tbody>';
} else {
  hm.innerHTML = '<tbody><tr><td class="muted">Not enough structured dataset/metric data.</td></tr></tbody>';
}

// Ledger
let ledgerTab = 'unproven';
let ledgerQuery = '';
function renderLedger() {
  const counts = { unproven: 0, proven: 0, absent: 0 };
  for (const l of DATA.ledger) if (counts[l.status] !== undefined) counts[l.status]++;
  document.getElementById('ledger-tabs').innerHTML = [
    ['unproven', 'Demoted / Unproven (' + counts.unproven + ')'],
    ['proven', 'Proven Quotes (' + counts.proven + ')'],
    ['absent', 'Confirmed Absent (' + counts.absent + ')'],
  ].map(([k, lbl]) => '<button class="pill ' + (ledgerTab === k ? 'active' : '') + '" data-k="' + k + '">' + lbl + '</button>').join('');
  document.querySelectorAll('#ledger-tabs .pill').forEach((b) => b.onclick = () => { ledgerTab = b.dataset.k; renderLedger(); });

  const q = ledgerQuery.trim().toLowerCase();
  const allRows = DATA.ledger.filter((l) => {
    if (l.status !== ledgerTab) return false;
    if (!q) return true;
    return (l.paper + ' ' + l.field + ' ' + (l.quote || l.value || '')).toLowerCase().includes(q);
  });
  const rows = allRows.slice(0, 200);

  document.getElementById('ledger-body').innerHTML = rows.map((l) =>
    '<tr><td class="mono">' + esc(l.paper) + '</td><td class="mono muted">' + esc(l.field) + '</td>' +
    '<td class="mono st-' + esc(l.status) + '">' + esc(l.status) + '</td>' +
    '<td class="mono" style="font-size:12px">' + esc(l.quote || l.value || '—') + '</td></tr>'
  ).join('') || '<tr><td colspan="4" class="muted">No matching ledger rows.</td></tr>';
}
document.getElementById('ledger-search').oninput = (e) => { ledgerQuery = e.target.value; renderLedger(); };
renderLedger();

// Drawer
const drawer = document.getElementById('drawer');
const backdrop = document.getElementById('backdrop');
function openDrawer(paperId) {
  const t = tombMap.get(paperId);
  if (!t) return;
  document.getElementById('d-id').innerHTML = '<a href="https://arxiv.org/abs/' + esc(paperId) + '" target="_blank" rel="noopener">arXiv:' + esc(paperId) + ' ↗</a>';
  document.getElementById('d-method').textContent = t.fields?.method?.value || paperId;
  let html = '';
  for (const [k, v] of Object.entries(t.fields || {})) {
    const snapTag = typeof v.snap_confidence === 'number' ? ' · SNAP ' + (v.snap_confidence * 100).toFixed(0) + '%' : '';
    const st = v.verified === false ? 'DEMOTED (unverified)' : v.quote ? 'VERIFIED' + snapTag : 'ABSENT';
    const cls = v.verified === false ? 'st-unproven' : v.quote ? 'st-proven' : 'st-absent';
    html += '<div class="field-row"><div class="fk"><span>' + esc(k) + (v.section ? ' · ' + esc(v.section) : '') + '</span><span class="' + cls + '">' + st + '</span></div>' +
      '<div class="fv">' + esc(v.value || 'not reported') + '</div>' +
      (v.quote ? '<div class="fq ' + (v.verified === false ? 'demoted' : '') + '">' + esc(v.quote) + '</div>' : '') +
      '</div>';
  }
  if ((t.buried_details || []).length) {
    html += '<div class="eyebrow" style="margin-top:18px">Buried Details (Verified)</div>';
    for (const b of t.buried_details) {
      html += '<div class="field-row"><div class="fk"><span>' + esc(b.section || 'appendix/table') + '</span><span class="st-proven">VERIFIED</span></div>' +
        '<div class="fv">' + esc(b.value) + '</div><div class="fq">' + esc(b.quote) + '</div></div>';
    }
  }
  document.getElementById('d-content').innerHTML = html;
  drawer.classList.add('open');
  backdrop.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');
}
function closeDrawer() {
  drawer.classList.remove('open');
  backdrop.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
}
document.getElementById('d-close').onclick = closeDrawer;
backdrop.onclick = closeDrawer;
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
</script>
</body>
</html>`;
}
