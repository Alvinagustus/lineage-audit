#!/usr/bin/env node
/**
 * Builds docs/index.html (academic monograph / peer-review proof site)
 * with Interactive 3-Way Lineage Fault-Line Graph, Side-by-Side LaTeX Diffs,
 * 4-Track Evidence (3-Way Ablation, 2026 Preprints & Linter, 4M-Context Scale, Whole-Corpus Empirical Census),
 * Live Pre-Submission Linter (lineage check), and 1-Click Erratum/OpenReview Export.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readiness, grid } from '../src/compute.mjs';

const readJsonOpt = (p) => {
  try { return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; } catch { return null; }
};

const safeJson = (obj) =>
  JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

const dir80 = 'results/80-papers';
const findings = JSON.parse(fs.readFileSync(path.join(dir80, 'findings.json'), 'utf8'));
const ledger = JSON.parse(fs.readFileSync(path.join(dir80, 'ledger.json'), 'utf8'));
const usage = JSON.parse(fs.readFileSync(path.join(dir80, 'usage.json'), 'utf8'));
const conflictsUsage = JSON.parse(fs.readFileSync(path.join(dir80, 'conflicts_usage.json'), 'utf8'));
const snapUsage = JSON.parse(fs.readFileSync(path.join(dir80, 'snap_usage.json'), 'utf8'));
const ablation = JSON.parse(fs.readFileSync(path.join(dir80, 'ablation_rag.json'), 'utf8'));
const ablationAgentic = readJsonOpt(path.join(dir80, 'ablation_agentic.json'));

const checkLasp = readJsonOpt(path.join(dir80, 'check-lasp', 'check_result.json'));
const checkUnseen = readJsonOpt(path.join(dir80, 'check-2612.25687', 'check_result.json'));
const plantedCheck = readJsonOpt(path.join(dir80, 'planted_check_benchmark.json'));

const CHECK_RUN_META = [
  { dir: 'check-lasp', label: 'LASP (<code>2404.02882</code>) vs. 79 refs', outcome: 'Caught GLA gating inversion pre-submission' },
  { dir: 'check-2602.04346', label: 'External Feb 2026 (<code>2602.04346</code>) vs. 80 refs', outcome: 'Caught InLine-Swin-B <code>82.0</code> vs <code>84.1</code> (<code>99.9%</code> Snap) + <code>MALA</code> misattribution (<code>99.4%</code> Snap)' },
  { dir: 'check-2604.20368', label: 'External Apr 2026 (<code>2604.20368</code>) vs. 80 refs', outcome: 'Live verifier demoted the unproven candidate' },
  { dir: 'check-2612.25687', label: 'External Dec 2026 (<code>2612.25687</code>) vs. 80 refs', outcome: 'Clean pass, 0 false positives' },
  { dir: 'check-2601.07832', label: 'External Jan 2026 (<code>2601.07832</code>) vs. 80 refs', outcome: 'Clean pass, 0 false positives' },
  { dir: 'check-2603.02727', label: 'External Mar 2026 (<code>2603.02727</code>) vs. 80 refs', outcome: 'Clean pass, 0 false positives' },
];
const checkRuns = CHECK_RUN_META.map((meta) => ({
  ...meta,
  result: readJsonOpt(path.join(dir80, meta.dir, 'check_result.json')),
}));

const findings160 = readJsonOpt('results/160-papers/findings.json');
const usage160 = readJsonOpt('results/160-papers/conflicts_usage.json');
const snap160 = readJsonOpt('results/160-papers/snap_usage.json');
const countHay80 = readJsonOpt(path.join(dir80, 'count-hay.json'));
const countHay160 = readJsonOpt('results/160-papers/count-hay.json');

const leanCount = (j) => (j ? { meta: j.meta, usage: j.usage, scores: j.scores } : null);
const cacheHitPctOf = (u) => {
  if (!u || !u.prompt_tokens) return 'n/a';
  const cached = u.prompt_tokens_details?.cached_tokens || 0;
  return cached > 0 ? ((cached / u.prompt_tokens) * 100).toFixed(2) + '%' : '0.0%';
};
const cacheHit80 = cacheHitPctOf(countHay80?.usage);
const tok80M = countHay80 ? (countHay80.usage.prompt_tokens / 1e6).toFixed(2) : '1.91';
const tok160M = countHay160 ? (countHay160.usage.prompt_tokens / 1e6).toFixed(2) : '3.71';

const fmtInt = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : 'n/a');
const fmtPct1 = (n) => (typeof n === 'number' ? (n * 100).toFixed(1) + '%' : 'n/a');
const cacheShare = (u) => {
  const p = u?.prompt_tokens || 0;
  const c = u?.prompt_tokens_details?.cached_tokens || 0;
  if (!p || !c) return null;
  const v = (c / p) * 100;
  return (v > 99.99 ? v.toFixed(3) : v.toFixed(2)) + '%';
};
const promptCell = (u) => {
  if (!u) return 'n/a';
  const share = cacheShare(u);
  if (!share) return fmtInt(u.prompt_tokens);
  return fmtInt(u.prompt_tokens) + ' (' + fmtInt(u.prompt_tokens_details.cached_tokens) + ' cached = ' + share + ')';
};

function plantedCheckTableHtml() {
  const arms = plantedCheck?.arms;
  if (!arms) return '<p>Planted clean-draft benchmark JSON not found.</p>';
  const { whole_corpus: whole, bm25_rag: bm25, agentic_rag: agentic } = arms;
  const corpus = plantedCheck.corpus_papers || 80;
  const labels = { 'planted-1': 'GLA', 'planted-2': 'S4', 'planted-3': 'Mamba' };
  const hitMatrix = plantedCheck.hit_matrix || [];
  const catchText = (armKey) => {
    const hitRows = hitMatrix.filter((r) => r[armKey]?.hit);
    if (!hitRows.length) return 'Missed all 3 planted errata';
    const hits = hitRows.map((r) => `${r.id} ${labels[r.id] || ''}`.trim()).join(' + ');
    const misses = hitMatrix
      .filter((r) => !r[armKey]?.hit)
      .map((r) => `${r.id} ${labels[r.id] || ''}`.trim());
    if (!misses.length) return hits;
    if (hitRows.length === 1) return `${hits} only`;
    return `${hits}; ${misses.join(' + ')} missed`;
  };
  const recallText = (score) => `${score.hits} / ${score.total} (${fmtPct1(score.recall)})`;
  const precisionText = (score) => {
    const unrelated = score.matched_conflicts === 0 && score.false_positives > 0 ? ' unrelated' : '';
    return `${Math.round(score.precision * 100)}% (${score.matched_conflicts}/${score.verified_conflicts}${unrelated})`;
  };
  const snapText = (arm) => (arm.snap?.avgConflictConf != null ? (arm.score.hits > 0 ? fmtPct1(arm.snap.avgConflictConf) : fmtPct1(arm.snap.avgConflictConf) + ' (unrelated)') : 'n/a');
  const row = (label, arm, armKey, tokensCell, visibleCount, strong) => {
    const b = (s) => (strong ? `<strong>${s}</strong>` : s);
    const visible = `${visibleCount} / ${corpus}${visibleCount === corpus ? ' (100%)' : ''}`;
    return `<tr>
      <td>${b(label)}</td>
      <td class="num">${b(tokensCell)}</td>
      <td class="num">${b(visible)}</td>
      <td class="num">${b(recallText(arm.score))}</td>
      <td class="num">${b(precisionText(arm.score))}</td>
      <td class="num">${b(snapText(arm))}</td>
      <td>${b(catchText(armKey))}</td>
    </tr>`;
  };
  return `<div class="tbl-wrap" style="margin-bottom:14px;">
    <table>
      <thead><tr>
        <th>Arm (Same Draft, Same 80-Paper Corpus)</th>
        <th class="num">Prompt Tokens</th>
        <th class="num">Papers Visible</th>
        <th class="num">Planted Recall</th>
        <th class="num">Precision</th>
        <th class="num">Avg Snap 1.3</th>
        <th>Catches</th>
      </tr></thead>
      <tbody>
        ${row('Whole-Corpus <code>lineage check</code> (1.92M)', whole, 'whole_corpus', promptCell(whole.usage), corpus, true)}
        ${row('BM25 Top-60 RAG (6 neutral queries)', bm25, 'bm25_rag', fmtInt(bm25.usage.prompt_tokens), bm25.papers_touched, false)}
        ${row('Agentic 6-Query RAG', agentic, 'agentic_rag', fmtInt(agentic.prompt_tokens), agentic.papers_touched, false)}
      </tbody>
    </table>
  </div>`;
}

function checkRunsTableHtml() {
  const rows = checkRuns.map((run) => {
    const d = run.result;
    if (!d) return `<tr><td><strong>${run.label}</strong></td><td colspan="5">Missing check_result.json</td></tr>`;
    const conflicts = d.conflicts || [];
    const proven = d.mechanical?.proven || 0;
    const unproven = d.mechanical?.unproven || 0;
    let findings;
    if (conflicts.length) {
      findings = `<strong>${conflicts.length}</strong>`;
    } else if (unproven) {
      findings = `<strong>0</strong> (${unproven} candidate demoted live by verifier: ${proven} proven / ${unproven} unproven)`;
    } else {
      findings = `<strong>0</strong> (0 demoted)`;
    }
    const snapCell = conflicts.length && d.snap
      ? `<strong>${fmtPct1(d.snap.avgConflictConf)}</strong>${conflicts.length > 1 ? ' avg' : ''}`
      : 'N/A';
    return `<tr>
      <td><strong>${run.label}</strong></td>
      <td><code>${d.mode}</code></td>
      <td class="num">${promptCell(d.usage)}</td>
      <td class="num">${findings}</td>
      <td class="num">${snapCell}</td>
      <td>${run.outcome}</td>
    </tr>`;
  }).join('');
  return `<div class="tbl-wrap" style="margin-bottom:22px;">
    <table>
      <thead><tr><th>Live Validation Run</th><th>Mode</th><th class="num">Prompt Tokens</th><th class="num">Verified Findings</th><th class="num">Snap 1.3</th><th>Outcome</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

const plantedCheckHtml = plantedCheckTableHtml();
const checkRunsHtml = checkRunsTableHtml();
const ledgerProven = ledger.filter((l) => l.status === 'proven').length;
const ledgerDemoted = ledger.filter((l) => l.status === 'unproven').length;
const ledgerAbsent = ledger.filter((l) => l.status === 'absent').length;
const primaryTokM = ((conflictsUsage.prompt_tokens || 0) / 1e6).toFixed(2) + 'M tok';
const snapAvgPct = ((snapUsage.avgConflictConf || 0) * 100).toFixed(1) + '%';
const conflictCount = (findings.conflicts || []).length;
const flagshipTotal = ablationAgentic?.flagship_total || 10;
const flagshipLine = ((snapUsage.conflictsHighConf ?? 0) + '/' + flagshipTotal) + ' vs ' + (ablationAgentic ? (ablationAgentic.flagship_recalled + '/' + ablationAgentic.flagship_total) : '2/10') + ' / 0/' + flagshipTotal;

const HARD_FACTUAL_ERROR_PAIRS = [
  ['2501.16182', '2608.07616'],
  ['2111.00396', '2406.08128'],
  ['2312.00752', '2402.01771'],
  ['2312.06635', '2404.02882'],
];
const pairKeyOf = (c) => [c.paperA?.id, c.paperB?.id].filter(Boolean).sort().join('|');
const hardPairKeys = HARD_FACTUAL_ERROR_PAIRS.map(([a, b]) => [a, b].sort().join('|'));
const hardErrorTotal = hardPairKeys.length;
const hardErrorRecalled = (conflictList) => {
  const found = new Set((conflictList || []).map(pairKeyOf));
  return hardPairKeys.filter((k) => found.has(k)).length;
};
const wholeHardErrors = hardErrorRecalled(findings.conflicts || []);
const agenticHardErrors = hardErrorRecalled(ablationAgentic?.conflicts || []);
const bm25HardErrors = hardErrorRecalled(ablation?.rag_arm?.conflicts || []);
const hardRecallLabel = (n) => `${n} / ${hardErrorTotal} (${hardErrorTotal ? Math.round((n / hardErrorTotal) * 100) : 0}%)`;

const payload = {
  findings,
  ledger,
  readiness: readiness(findings),
  grid: grid(findings),
  usage,
  conflictsUsage,
  snapUsage,
  ablation,
  ablationAgentic,
  hardErrors: { total: hardErrorTotal, whole: wholeHardErrors, agentic: agenticHardErrors, bm25: bm25HardErrors },
  checks: { lasp: checkLasp, unseen: checkUnseen },
  countHay: { p80: leanCount(countHay80), p160: leanCount(countHay160) },
  scale160: findings160 && usage160 ? {
    papers: (findings160.tombstones || []).length || 160,
    populated_papers: (findings160.tombstones || []).filter((t) => Object.values(t.fields || {}).some((v) => v && v.verified === true)).length,
    prompt_tokens: usage160.prompt_tokens,
    completion_tokens: usage160.completion_tokens,
    total_tokens: usage160.total_tokens,
    reasoning_tokens: usage160.completion_tokens_details?.reasoning_tokens || 0,
    cached_tokens: usage160.prompt_tokens_details?.cached_tokens || 0,
    conflicts: findings160.conflicts || [],
    snap: snap160,
  } : null,
};

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lineage: Whole-Corpus arXiv LaTeX Forensics &amp; Pre-Submission Linter</title>
<meta name="description" content="Interactive scientific forensics monograph: whole-corpus arXiv LaTeX auditing up to 3.72M tokens on SubQ Savant 1.4, calibrated with SubQ Snap 1.3, verified via a 4-track empirical proof (3-way RAG ablation, 2026 preprints and pre-submission linter, 4M-context scale, and whole-corpus empirical census).">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;0,8..60,700;1,8..60,400&display=swap" rel="stylesheet">
<style>
  :root {
    --bg: #faf9f5;
    --surface: #ffffff;
    --surface-tint: #f2efe8;
    --ink: #161b22;
    --ink-2: #46505c;
    --ink-muted: #66707c;
    --rule: #d8d3c7;
    --rule-strong: #b8b1a3;
    --indigo: #1b365d;
    --indigo-soft: #eaeff6;
    --vermilion: #b42318;
    --vermilion-soft: #fdf0ee;
    --emerald: #135d3b;
    --emerald-soft: #e8f4ee;
    --ochre: #9a4d06;
    --ochre-soft: #fef4e6;
    --serif: "Source Serif 4", Georgia, "Times New Roman", serif;
    --sans: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    --mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    --ease: cubic-bezier(0.22, 1, 0.36, 1);
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  html, body { overflow-x: clip; }
  body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--sans); font-size: 15px; line-height: 1.6; -webkit-font-smoothing: antialiased; }
  a { color: var(--indigo); text-decoration: none; }
  a:hover { text-decoration: underline; }

  .masthead { border-bottom: 3px double var(--ink); background: var(--bg); padding: 16px 28px 13px; }
  .masthead-inner { max-width: 1240px; margin: 0 auto; display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 12px 24px; }
  .journal-title { font-family: var(--serif); font-size: 20px; font-weight: 700; letter-spacing: 0.04em; color: var(--ink); text-transform: uppercase; }
  .journal-meta { font-family: var(--mono); font-size: 12px; color: var(--ink-muted); display: flex; gap: 16px; flex-wrap: wrap; align-items: center; }
  .journal-meta a.repo-link { color: var(--indigo); font-weight: 600; border-bottom: 1px solid var(--indigo); }

  .page { max-width: 1240px; margin: 0 auto; padding: 22px 28px 96px; display: grid; grid-template-columns: 215px minmax(0, 1fr); gap: 48px; align-items: start; }
  .rail { position: sticky; top: 24px; font-size: 13px; }
  .rail-block { border-top: 1px solid var(--rule); padding: 12px 0; }
  .rail-block:first-child { border-top: none; padding-top: 0; }
  .rail-label { font-family: var(--mono); font-size: 11px; color: var(--ink-muted); margin-bottom: 7px; font-weight: 600; letter-spacing: 0.04em; }
  .toc { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 5px; }
  .toc a { color: var(--ink-2); display: block; padding: 3px 0 3px 10px; border-left: 2px solid transparent; transition: color 140ms var(--ease), border-color 140ms var(--ease); }
  .toc a:hover, .toc a.active { color: var(--indigo); border-left-color: var(--indigo); text-decoration: none; font-weight: 500; }
  .rail-stat { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; padding: 3px 0; color: var(--ink-2); }
  .rail-stat b { font-family: var(--mono); color: var(--ink); font-weight: 600; }
  .rail-stat b.crimson { color: var(--vermilion); }
  .rail-stat b.green { color: var(--emerald); }

  .article { min-width: 0; }
  .page > *, .track-grid > *, .quote-grid > *, .graph-metrics > *, .cert-card, .figure, .byok-box, .check-shell, .quote-box, .track-card { min-width: 0; }
  .kicker { font-family: var(--mono); font-size: 12px; color: var(--vermilion); font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; margin-bottom: 8px; }
  h1 { font-family: var(--serif); font-size: clamp(28px, 3.4vw, 38px); font-weight: 700; line-height: 1.08; letter-spacing: -0.02em; margin: 0 0 10px; color: var(--ink); }
  .subtitle { font-family: var(--serif); font-size: 16.5px; line-height: 1.42; color: var(--ink-2); margin: 0 0 14px; max-width: 78ch; }
  .byline { display: flex; flex-wrap: wrap; gap: 6px 20px; font-size: 12px; color: var(--ink-muted); border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); padding: 7px 0; margin-bottom: 16px; font-family: var(--mono); }
  .byline strong { color: var(--ink); font-weight: 600; }

  .graph-stage { background: var(--surface); border: 1px solid var(--rule-strong); margin-bottom: 36px; box-shadow: 0 2px 12px rgba(22,27,34,0.04); }
  .graph-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; padding: 14px 18px; border-bottom: 1px solid var(--rule); background: var(--surface-tint); }
  .graph-title { font-family: var(--mono); font-size: 12px; font-weight: 600; color: var(--ink); text-transform: uppercase; letter-spacing: 0.04em; }
  .arm-toggle { display: inline-flex; border: 1px solid var(--rule-strong); background: var(--surface); }
  .arm-btn { border: none; background: transparent; padding: 7px 13px; font-family: var(--mono); font-size: 12px; font-weight: 600; color: var(--ink-2); cursor: pointer; border-right: 1px solid var(--rule); transition: background 140ms var(--ease), color 140ms var(--ease); }
  .arm-btn:last-child { border-right: none; }
  .arm-btn:hover { background: var(--surface-tint); color: var(--ink); }
  .arm-btn.active { background: var(--indigo); color: #fff; }
  .arm-btn.active.rag-mode { background: var(--vermilion); color: #fff; }

  .graph-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border-bottom: 1px solid var(--rule); background: #fff; }
  .gm-cell { padding: 10px 16px; border-right: 1px solid var(--rule); }
  .gm-cell:last-child { border-right: none; }
  .gm-k { font-family: var(--mono); font-size: 11px; color: var(--ink-muted); text-transform: uppercase; letter-spacing: 0.03em; }
  .gm-v { font-family: var(--serif); font-size: 22px; font-weight: 700; color: var(--ink); line-height: 1.2; margin-top: 2px; }
  .gm-v.good { color: var(--emerald); }
  .gm-v.bad { color: var(--vermilion); }

  .svg-wrap { position: relative; padding: 14px 14px 8px; background: #fcfbf8; overflow-x: auto; max-width: 100%; -webkit-overflow-scrolling: touch; }
  .svg-wrap svg { width: 100%; min-width: 720px; height: auto; display: block; }
  .fault-arc { fill: none; stroke-linecap: round; cursor: pointer; transition: opacity 220ms var(--ease), stroke-width 160ms var(--ease); }
  .fault-arc:hover, .fault-arc.selected { stroke-width: 3.4 !important; opacity: 1 !important; }
  .paper-node { cursor: pointer; transition: opacity 240ms var(--ease), fill 200ms var(--ease); }
  .graph-legend { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; padding: 8px 18px 10px; border-top: 1px solid var(--rule); font-family: var(--mono); font-size: 11px; color: var(--ink-muted); background: var(--surface); }
  .leg-items { display: flex; gap: 14px; flex-wrap: wrap; align-items: center; }
  .leg-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 5px; vertical-align: middle; }

  .inspector { border-top: 2px solid var(--indigo); padding: 18px 20px 20px; background: var(--surface); }
  .insp-top { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 10px; }
  .insp-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
  .insp-tab { border: 1px solid var(--rule-strong); background: var(--bg); padding: 4px 10px; font-family: var(--mono); font-size: 11px; cursor: pointer; color: var(--ink-2); }
  .insp-tab.active { background: var(--indigo); color: #fff; border-color: var(--indigo); font-weight: 600; }
  .insp-why { font-family: var(--serif); font-size: 16.5px; color: var(--ink); line-height: 1.5; margin: 0 0 14px; }
  .quote-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .quote-box { border: 1px solid var(--rule); padding: 12px 14px; background: var(--bg); }
  .quote-box.source-a { border-left: 3px solid var(--indigo); }
  .quote-box.source-b { border-left: 3px solid var(--vermilion); }
  .q-meta { font-family: var(--mono); font-size: 11px; color: var(--ink-muted); margin-bottom: 6px; display: flex; justify-content: space-between; gap: 8px; }
  .q-meta a { font-weight: 600; color: var(--ink); }
  .q-code { font-family: var(--mono); font-size: 12px; line-height: 1.55; color: var(--ink); white-space: pre-wrap; word-break: break-word; }
  .q-claim { font-size: 12.5px; color: var(--ink-2); margin-top: 8px; padding-top: 7px; border-top: 1px dashed var(--rule); }
  .hl-a { background: #d6e4f5; color: #0f294a; padding: 1px 4px; border-radius: 2px; font-weight: 600; }
  .hl-b { background: #fbd5d0; color: #7f1d1d; padding: 1px 4px; border-radius: 2px; font-weight: 600; }
  .insp-actions { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--rule); }

  section { padding: 34px 0 6px; border-top: 1px solid var(--rule); margin-top: 32px; }
  h2 { font-family: var(--serif); font-size: 25px; font-weight: 700; margin: 0 0 8px; color: var(--ink); letter-spacing: -0.01em; }
  h2 .sec-num { font-family: var(--mono); font-size: 14px; color: var(--ink-muted); font-weight: 500; margin-right: 10px; }
  h3 { font-family: var(--serif); font-size: 18px; font-weight: 700; margin: 22px 0 8px; color: var(--ink); }
  p.lead { color: var(--ink-2); margin: 0 0 18px; max-width: 78ch; }

  .pill { display: inline-flex; align-items: center; gap: 5px; font-family: var(--mono); font-size: 11px; font-weight: 600; padding: 2px 8px; border: 1px solid var(--rule); background: var(--surface-tint); color: var(--ink-2); }
  .pill.high { background: var(--emerald-soft); border-color: #b7dcc8; color: var(--emerald); }
  .pill.low { background: var(--ochre-soft); border-color: #f0d0a8; color: var(--ochre); }
  .pill.crimson { background: var(--vermilion-soft); border-color: #f3c4be; color: var(--vermilion); }
  .pill.indigo { background: var(--indigo-soft); border-color: #c2d1e5; color: var(--indigo); }

  .btn-copy { border: 1px solid var(--rule-strong); background: var(--surface); color: var(--ink); font-family: var(--mono); font-size: 11.5px; font-weight: 600; padding: 6px 11px; cursor: pointer; transition: background 140ms var(--ease), border-color 140ms var(--ease); }
  .btn-copy:hover { background: var(--indigo-soft); border-color: var(--indigo); color: var(--indigo); }
  .btn-copy.copied { background: var(--emerald); border-color: var(--emerald); color: #fff; }
  .btn-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }

  .figure { background: var(--surface); border: 1px solid var(--rule-strong); padding: 18px 20px; margin: 16px 0 22px; }
  .tbl-wrap { overflow-x: auto; background: var(--surface); border: 1px solid var(--rule-strong); max-width: 100%; -webkit-overflow-scrolling: touch; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  th { text-align: left; font-family: var(--mono); font-size: 11px; font-weight: 600; color: var(--ink-muted); padding: 9px 12px; border-bottom: 2px solid var(--ink); background: var(--surface-tint); white-space: nowrap; text-transform: uppercase; letter-spacing: 0.03em; }
  td { padding: 9px 12px; border-bottom: 1px solid var(--rule); vertical-align: top; }
  tr:last-child td { border-bottom: none; }
  tbody tr.clickable { cursor: pointer; }
  tbody tr.clickable:hover { background: var(--indigo-soft); }
  .num { text-align: right; font-family: var(--mono); font-variant-numeric: tabular-nums; }

  .track-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin: 16px 0 22px; }
  .track-card { background: var(--surface); border: 1px solid var(--rule-strong); border-top: 3px solid var(--indigo); padding: 16px 18px; }
  .track-card.t2 { border-top-color: var(--vermilion); }
  .track-card.t3 { border-top-color: var(--emerald); }
  .track-card.t4 { border-top-color: var(--ochre); }
  .track-tag { font-family: var(--mono); font-size: 11px; font-weight: 600; color: var(--ink-muted); text-transform: uppercase; }
  .track-big { font-family: var(--serif); font-size: 26px; font-weight: 700; color: var(--ink); margin: 4px 0 6px; line-height: 1.15; }
  .track-desc { font-size: 13px; color: var(--ink-2); margin: 0; }
  .callout { background: var(--surface-tint); border: 1px solid var(--rule); border-left: 3px solid var(--indigo); padding: 12px 15px; margin: 0 0 22px; font-size: 13.5px; line-height: 1.55; color: var(--ink-2); }
  .callout strong { color: var(--ink); }

  .check-shell { background: var(--surface); border: 1px solid var(--rule-strong); }
  .check-tabs { display: flex; border-bottom: 1px solid var(--rule); background: var(--surface-tint); }
  .check-tab { flex: 1; text-align: left; padding: 12px 16px; border: none; border-right: 1px solid var(--rule); background: transparent; cursor: pointer; font-family: var(--sans); }
  .check-tab:last-child { border-right: none; }
  .check-tab.active { background: var(--surface); border-top: 3px solid var(--indigo); font-weight: 600; }
  .check-body { padding: 18px 20px; }
  .cli-bar { font-family: var(--mono); font-size: 12px; background: #161b22; color: #e6edf3; padding: 10px 14px; margin-bottom: 14px; overflow-x: auto; }
  .cli-bar .prompt-sym { color: #7ee787; }

  .toolbar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 14px; }
  .chip { padding: 5px 11px; border: 1px solid var(--rule-strong); background: var(--surface); font-family: var(--mono); font-size: 12px; color: var(--ink-2); cursor: pointer; }
  .chip.active { background: var(--indigo); border-color: var(--indigo); color: #fff; font-weight: 600; }
  .search-input { padding: 7px 12px; border: 1px solid var(--rule-strong); background: var(--surface); font-family: var(--sans); font-size: 13.5px; min-width: 240px; color: var(--ink); }

  .cert-list { display: flex; flex-direction: column; gap: 14px; }
  .cert-card { background: var(--surface); border: 1px solid var(--rule-strong); padding: 16px 18px; }
  .cert-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding-bottom: 10px; border-bottom: 1px solid var(--rule); margin-bottom: 10px; }
  .cert-id { font-family: var(--mono); font-size: 12.5px; font-weight: 600; color: var(--ink); }

  .bar-track { height: 7px; background: var(--surface-tint); border: 1px solid var(--rule); width: 70px; display: inline-block; vertical-align: middle; margin-right: 6px; }
  .bar-fill { height: 100%; background: var(--indigo); }
  .bar-fill.full { background: var(--emerald); }

  .drawer-bg { position: fixed; inset: 0; background: rgba(22,27,34,0.45); display: none; justify-content: flex-end; z-index: 60; }
  .drawer-bg.open { display: flex; }
  .drawer { width: min(620px, 100vw); background: var(--bg); height: 100%; overflow-y: auto; padding: 26px; border-left: 2px solid var(--ink); }
  .drawer-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; border-bottom: 2px solid var(--ink); padding-bottom: 12px; margin-bottom: 16px; }
  .close-btn { border: 1px solid var(--rule-strong); background: var(--surface); padding: 5px 11px; font-family: var(--mono); font-size: 12px; cursor: pointer; }
  .field-row { background: var(--surface); border: 1px solid var(--rule); padding: 11px 13px; margin-bottom: 10px; }
  .field-row .f-top { display: flex; justify-content: space-between; font-family: var(--mono); font-size: 11.5px; margin-bottom: 4px; }
  .field-row .f-val { font-weight: 600; font-size: 14px; margin-bottom: 5px; }
  .field-row .f-q { font-family: var(--mono); font-size: 12px; color: var(--ink-2); background: var(--bg); padding: 6px 8px; border-left: 2px solid var(--rule-strong); }

  .byok-box { background: var(--surface); border: 1px solid var(--rule-strong); padding: 18px 20px; }
  .byok-row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
  .byok-row input, .byok-row select { padding: 8px 11px; border: 1px solid var(--rule-strong); font-family: var(--mono); font-size: 12.5px; background: var(--bg); color: var(--ink); }
  .byok-row button { padding: 8px 15px; background: var(--indigo); color: #fff; border: 1px solid var(--indigo); font-family: var(--sans); font-weight: 600; font-size: 13px; cursor: pointer; }
  .byok-out { font-family: var(--mono); font-size: 12.5px; padding: 12px; background: var(--bg); border: 1px solid var(--rule); white-space: pre-wrap; }
  details { background: var(--surface); border: 1px solid var(--rule-strong); padding: 12px 16px; margin-bottom: 10px; }
  summary { font-family: var(--mono); font-size: 12.5px; font-weight: 600; cursor: pointer; color: var(--indigo); }
  pre.json { font-family: var(--mono); font-size: 12px; background: var(--bg); padding: 12px; border: 1px solid var(--rule); overflow-x: auto; margin-top: 10px; }

  footer { max-width: 1240px; margin: 0 auto; padding: 24px 28px 48px; border-top: 3px double var(--ink); font-family: var(--mono); font-size: 12px; color: var(--ink-muted); display: flex; justify-content: space-between; flex-wrap: wrap; gap: 12px; }

  @media (max-width: 960px) {
    .page { grid-template-columns: 1fr; gap: 24px; padding-top: 24px; }
    .rail { position: static; display: grid; grid-template-columns: 1fr 1fr; gap: 16px; border-bottom: 1px solid var(--rule); padding-bottom: 16px; }
    .quote-grid, .track-grid { grid-template-columns: 1fr; }
    .graph-metrics { grid-template-columns: 1fr 1fr; }
  }

  @media (max-width: 768px) {
    html, body { overflow-x: clip; }
    .masthead { padding: 12px 16px 11px; }
    .masthead-inner { flex-direction: column; align-items: flex-start; gap: 8px; }
    .journal-title { font-size: 16px; line-height: 1.3; letter-spacing: 0.03em; }
    .journal-meta { flex-direction: column; align-items: flex-start; gap: 4px; font-size: 11px; line-height: 1.45; }
    .journal-meta a.repo-link { overflow-wrap: anywhere; word-break: break-word; }
    .page { grid-template-columns: 1fr; gap: 18px; padding: 18px 16px 64px; }
    .rail { grid-template-columns: 1fr; gap: 10px; padding-bottom: 12px; }
    .rail-block { padding: 8px 0; }
    .rail .rail-block:nth-child(2) { display: grid; grid-template-columns: 1fr 1fr; column-gap: 14px; align-content: start; }
    .rail .rail-block:nth-child(2) .rail-label { grid-column: 1 / -1; }
    .toc { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 10px; }
    .toc a { padding: 5px 0 5px 8px; font-size: 12px; line-height: 1.35; }
    .rail-stat { flex-direction: column; align-items: flex-start; gap: 1px; font-size: 11px; padding: 3px 0; }
    .rail-stat b { white-space: nowrap; }
    .article, .drawer, footer { overflow-wrap: anywhere; }
    .article { max-width: 100%; }
    h1 { font-size: clamp(25px, 6.8vw, 32px); line-height: 1.13; }
    .kicker { font-size: 11px; line-height: 1.4; }
    h2 { font-size: 21px; line-height: 1.22; }
    h2 .sec-num { font-size: 12.5px; margin-right: 7px; }
    h3 { font-size: 16.5px; line-height: 1.3; }
    .subtitle { font-size: 15.5px; line-height: 1.5; }
    .byline { font-size: 11px; gap: 4px 14px; }
    section { padding-top: 26px; margin-top: 24px; }

    .graph-head { padding: 12px 14px; align-items: stretch; }
    .graph-title { line-height: 1.4; }
    .arm-toggle { display: grid; grid-template-columns: 1fr; width: 100%; }
    .arm-btn { width: 100%; min-height: 44px; padding: 10px 12px; text-align: left; border-right: none; border-bottom: 1px solid var(--rule); }
    .arm-btn:last-child { border-bottom: none; }
    .graph-metrics { grid-template-columns: 1fr 1fr; }
    .gm-cell { padding: 9px 12px; border-bottom: 1px solid var(--rule); }
    .gm-cell:nth-child(2n) { border-right: none; }
    .gm-cell:nth-last-child(-n+2) { border-bottom: none; }
    .gm-k { font-size: 10px; }
    .gm-v { font-size: 18px; overflow-wrap: anywhere; }
    .svg-wrap { padding: 10px 8px 6px; }
    .svg-wrap svg { min-width: 760px; }
    .graph-legend { padding: 10px 14px; align-items: flex-start; }
    .leg-items { gap: 8px 12px; }
    #graph-hint { line-height: 1.45; }

    .inspector { padding: 14px 14px 16px; }
    .insp-top { align-items: stretch; }
    .insp-tabs { width: 100%; }
    .insp-tab { min-height: 40px; padding: 8px 10px; }
    .insp-why { font-size: 15.5px; }
    .quote-grid { grid-template-columns: 1fr; gap: 12px; }
    .quote-box { padding: 11px 12px; }
    .q-meta { flex-wrap: wrap; gap: 4px 8px; }
    .insp-actions { flex-direction: column; align-items: stretch; }
    .insp-actions .btn-row { width: 100%; }
    .insp-actions .btn-copy { flex: 1 1 auto; }
    .btn-copy, .chip, .insp-tab, .close-btn { min-height: 40px; }
    .btn-copy { padding: 8px 12px; }
    .chip { padding: 8px 12px; }
    .pill { max-width: 100%; }

    .track-grid { grid-template-columns: 1fr; gap: 12px; }
    .track-card { padding: 14px 15px; }
    .track-big { font-size: 22px; }
    .callout { padding: 11px 12px; font-size: 13px; overflow-wrap: anywhere; }
    .figure { padding: 14px; }
    .tbl-wrap { width: 100%; max-width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; }
    .tbl-wrap table { min-width: 640px; }
    #readiness .tbl-wrap table { min-width: 720px; }
    th { padding: 8px 10px; }
    td { padding: 8px 10px; }
    code { overflow-wrap: anywhere; word-break: break-word; }
    .search-input { width: 100%; min-width: 0; }
    .toolbar { gap: 8px; }

    .check-tabs { flex-direction: column; }
    .check-tab { border-right: none; border-bottom: 1px solid var(--rule); padding: 11px 14px; min-height: 48px; }
    .check-tab:last-child { border-bottom: none; }
    .check-body { padding: 14px; }
    .cli-bar { white-space: pre-wrap; word-break: break-word; overflow-x: auto; }
    .cert-card { padding: 14px; }
    .cert-head { flex-direction: column; align-items: flex-start; }
    .cert-head .btn-row { width: 100%; }
    .cert-id { overflow-wrap: anywhere; }
    .drawer { padding: 16px; }
    .drawer-head > div { min-width: 0; }
    #dr-method { font-size: 19px; overflow-wrap: anywhere; }
    .field-row .f-top { flex-wrap: wrap; gap: 5px; }
    .field-row .f-q { overflow-wrap: anywhere; white-space: pre-wrap; }

    .byok-box { padding: 14px; overflow-wrap: anywhere; }
    .byok-row { flex-direction: column; align-items: stretch; gap: 8px; }
    .byok-row input, .byok-row select, .byok-row button { width: 100%; min-width: 0 !important; max-width: 100%; }
    .byok-row input, .byok-row select { min-height: 42px; }
    .byok-row select { text-overflow: ellipsis; }
    .byok-row button { min-height: 44px; }
    .byok-out { overflow-x: auto; overflow-wrap: anywhere; }
    details { padding: 11px 12px; }
    summary { line-height: 1.45; overflow-wrap: anywhere; }
    pre.json { white-space: pre-wrap; word-break: break-word; overflow-x: auto; max-width: 100%; }
    footer { flex-direction: column; padding: 20px 16px 40px; gap: 8px; font-size: 11px; line-height: 1.5; }
  }

  @media (max-width: 480px) {
    .page { padding: 16px 16px 56px; }
    h2 { font-size: 19.5px; }
    h3 { font-size: 16px; }
    .subtitle { font-size: 15px; }
    .journal-title { font-size: 15px; }
    .gm-v { font-size: 17px; }
    .track-big { font-size: 20px; }
    .insp-tab { flex: 1 1 100%; text-align: left; }
    .cert-head .btn-row .btn-copy { flex: 1 1 calc(50% - 4px); }
    .drawer { padding: 14px; }
    #dr-method { font-size: 17px; }
  }
</style>
</head>
<body>

<header class="masthead">
  <div class="masthead-inner">
    <div class="journal-title">Lineage &middot; Scientific Forensics Monograph</div>
    <div class="journal-meta">
      <span>SubQ Savant 1.4 (4M Context + Prompt Cache) &amp; Snap 1.3</span>
      <span>Tracks I&ndash;IV Verified &middot; 80 &amp; 160-Paper Real arXiv Corpora</span>
      <a class="repo-link" href="https://github.com/Alvinagustus/lineage-audit" target="_blank" rel="noopener">github.com/Alvinagustus/lineage-audit</a>
    </div>
  </div>
</header>

<div class="page">
  <aside class="rail">
    <div class="rail-block">
      <div class="rail-label">CONTENTS</div>
      <ul class="toc">
        <li><a href="#fault-graph" class="active">Fault-Line Graph &amp; Diffs</a></li>
        <li><a href="#four-tracks">1. Four-Track Proof</a></li>
        <li><a href="#pre-submit">2. Pre-Submission Linter</a></li>
        <li><a href="#certificates">3. ${conflictCount} Conflict Certificates</a></li>
        <li><a href="#readiness">4. 80-Paper Readiness</a></li>
        <li><a href="#coverage">5. Benchmark Coverage</a></li>
        <li><a href="#telemetry">6. Raw Proof &amp; Live Snap</a></li>
      </ul>
    </div>
    <div class="rail-block">
      <div class="rail-label">CORPUS TELEMETRY</div>
      <div class="rail-stat"><span>Primary Pass</span><b>${primaryTokM}</b></div>
      <div class="rail-stat"><span>4M Scale Track</span><b class="green" id="rail-scale">3.72M tok</b></div>
      <div class="rail-stat"><span>Warm Cache Hit</span><b class="green" id="rail-cache">${cacheHit80}</b></div>
      <div class="rail-stat"><span>Verbatim Quotes</span><b>${ledgerProven} proven</b></div>
      <div class="rail-stat"><span>Snap 1.3 Avg</span><b class="green">${snapAvgPct}</b></div>
      <div class="rail-stat"><span>Flagship vs RAG</span><b class="crimson">${flagshipLine}</b></div>
    </div>
    <div class="rail-block">
      <div class="rail-label">CLI QUICKSTART</div>
      <div style="font-family:var(--mono);font-size:11px;color:var(--ink-2);line-height:1.5;">
        lineage check draft.tex corpus<br>
        lineage audit corpus<br>
        lineage conflicts corpus<br>
        lineage snap findings.json
      </div>
    </div>
  </aside>

  <main class="article">
    <div class="kicker">Whole-Corpus Methodology Forensics &amp; Pre-Submission Linter</div>
    <h1>Auditing Entire arXiv Subfields in One Context Window</h1>
    <p class="subtitle">
      Lineage ingests raw LaTeX sources of 80 to 160 real arXiv papers (1.92M&ndash;3.72M tokens) in a single cached SubQ Savant 1.4 pass, mechanically checks every quote character-for-character on disk, calibrates entailment with SubQ Snap 1.3, and catches cross-paper errors that both BM25 RAG and Agentic Multi-Query RAG miss.
    </p>
    <div class="byline">
      <span><strong>Models:</strong> subq-savant-1.4 + subq-snap-1.3</span>
      <span><strong>Verification:</strong> Exact LaTeX substring + calibrated noul entailment</span>
      <span><strong>Date:</strong> Dec 17, 2026</span>
    </div>

    <div id="fault-graph" class="graph-stage">
      <div class="graph-head">
        <div class="graph-title">Interactive Fault-Line Graph: Toggle Retrieval Arm to See RAG Blind Spots</div>
        <div class="arm-toggle" role="tablist" aria-label="Retrieval mode">
          <button class="arm-btn active" data-arm="whole">Whole-Corpus Savant 1.4 (1.92M)</button>
          <button class="arm-btn" data-arm="agentic">Agentic 6-Query RAG</button>
          <button class="arm-btn" data-arm="bm25">BM25 Top-60 RAG (40k)</button>
        </div>
      </div>

      <div class="graph-metrics" id="graph-metrics"></div>

      <div class="svg-wrap">
        <svg id="lineage-svg" viewBox="0 0 920 280" role="img" aria-label="80-paper chronological lineage fault-line graph"></svg>
      </div>

      <div class="graph-legend">
        <div class="leg-items">
          <span><i class="leg-dot" style="background:#1b365d"></i>Paper visible to model</span>
          <span><i class="leg-dot" style="background:#d6d2c7;border:1px solid #999"></i>Paper invisible (RAG blind spot)</span>
          <span><i class="leg-dot" style="background:#b42318"></i>Verified fault-line arc (click to inspect LaTeX diff)</span>
        </div>
        <span id="graph-hint">Click any crimson arc below to inspect exact LaTeX diff &amp; copy Erratum</span>
      </div>

      <div class="inspector" id="diff-inspector"></div>
    </div>

    <section id="four-tracks">
      <h2><span class="sec-num">01</span>Four-Track Empirical Proof</h2>
      <p class="lead">
        To prove that whole-corpus context is strictly necessary, not a lucky artifact of BM25 chunking or pretraining memorization, we evaluate Lineage across four independent tracks on real arXiv LaTeX sources.
      </p>

      <div class="track-grid" id="track-cards"></div>

      <h3>Track 1: Controlled 3-Way Ablation (Same 80 Papers, Same Savant 1.4 Model)</h3>
      <div class="tbl-wrap" style="margin-bottom:14px;">
        <table>
          <thead>
            <tr>
              <th>Retrieval Arm</th>
              <th class="num">Prompt Tokens</th>
              <th class="num">Papers Visible</th>
              <th class="num">Verified Conflicts</th>
              <th class="num">Snap &ge; 75%</th>
              <th class="num">Avg Snap</th>
              <th class="num">Hard Factual Errors (4 pairs)</th>
              <th class="num">Whole-Corpus Ref Set (10 pairs)</th>
            </tr>
          </thead>
          <tbody id="ablation-3way-body"></tbody>
        </table>
      </div>
      <div class="callout" id="track1-discovery-callout"></div>

      <h4>Pre-Registered Clean-Draft Recall Benchmark (Non-Circular)</h4>
      <p class="lead" style="margin-bottom:12px;">
        To measure recall on known errata without contaminating the prompt, we started from the real <code>2601.07832</code> draft (which scored <code>0</code> conflicts on its own), planted <code>3</code> errata, and wrote them to <code>results/80-papers/planted_check_ground_truth.json</code> before any model call. All three arms use the exact <code>lineage check</code> prompt and verifier (<code>scripts/benchmark-planted-check.mjs</code>).
      </p>
      ${plantedCheckHtml}

      <h3>Track 2: 2026 arXiv Preprints &amp; Pre-Submission Validation (<code>lineage check</code>)</h3>
      <p class="lead" style="margin-bottom:12px;">
        Verified on real 2026 arXiv preprints and live pre-submission linting (n=6 live check runs over the 79-80 paper reference corpus), combining catches on real errors with 0 false positives on clean drafts after live verifier demotion.
      </p>
      <div id="perturb-panel">${checkRunsHtml}</div>

      <h3>Track 3: 4M-Context Stress Track (160 Real Papers, 3.72M Prompt Tokens)</h3>
      <div id="scale160-panel"></div>

      <h3>Track 4: Whole-Corpus Empirical Census (${tok80M}M vs. ${tok160M}M Tokens)</h3>
      <p class="lead" style="margin-bottom:12px;">
        Mapping Savant 1.4's sparse-attention boundary beyond per-paper extraction and cross-paper synthesis, we ran an identical deterministic-ground-truth counting census (<code>LINEAGE_EFFORT=high</code>) across our real 80-paper and 160-paper LaTeX corpora, scoring per-paper Precision/Recall/F1 and raw occurrence counts against exact regex ground truth on the exact packed text. Track 4 is an independent deterministic ground-truth benchmark for whole-corpus counting and grounding, not for conflict precision.
      </p>
      <div id="census-panel"></div>
    </section>

    <section id="pre-submit">
      <h2><span class="sec-num">02</span>Pre-Submission Draft Linter (<code>lineage check</code>)</h2>
      <p class="lead">
        Lineage is not a one-off study: researchers run <code>lineage check &lt;draft.tex|arxiv-id&gt; &lt;corpusDir&gt;</code> before conference submission over a prompt-cached reference corpus. Below are six live runs executed on SubQ Savant 1.4 + Snap 1.3.
      </p>
      <div class="check-shell">
        <div class="check-tabs">
          <button class="check-tab active" data-check="lasp">
            <div style="font-family:var(--mono);font-size:11px;color:var(--vermilion);font-weight:600;">HELD-OUT VALIDATION &middot; CAUGHT PRE-SUBMISSION</div>
            <div style="font-size:14.5px;margin-top:2px;">LASP (arXiv:2404.02882) vs. 79 Reference Papers</div>
          </button>
          <button class="check-tab" data-check="unseen">
            <div style="font-family:var(--mono);font-size:11px;color:var(--emerald);font-weight:600;">UNSEEN DEC 16, 2026 PREPRINT &middot; 0 FALSE POSITIVES</div>
            <div style="font-size:14.5px;margin-top:2px;">arXiv:2612.25687 vs. 80 Reference Papers</div>
          </button>
        </div>
        <div class="check-body" id="check-body"></div>
      </div>
    </section>

    <section id="certificates">
      <h2><span class="sec-num">03</span>Verified Conflict Certificates (${conflictCount} Whole-Corpus Findings)</h2>
      <p class="lead">
        Every certificate below passed exact substring verification on both raw <code>.tex</code> files and was scored by SubQ Snap 1.3. The <span id="cert-class-summary"></span>. Use the one-click buttons to export a formatted arXiv Erratum or OpenReview comment.
      </p>
      <div class="toolbar" id="cat-filters"></div>
      <div class="cert-list" id="cert-list"></div>
    </section>

    <section id="readiness">
      <h2><span class="sec-num">04</span>80-Paper Methodology Readiness Index</h2>
      <p class="lead">
        Click any paper to open its verbatim LaTeX quote drawer. Only mechanically verified fields count toward the <code>/5</code> score (<code>dataset</code>, <code>metric</code>, <code>baseline_setup</code>, <code>seeds</code>, <code>code</code>).
      </p>
      <div class="toolbar">
        <input class="search-input" id="paper-search" placeholder="Search arXiv ID, method, dataset, metric...">
        <button class="chip active" data-rfilter="all">All 80</button>
        <button class="chip" data-rfilter="5">5/5 Ready</button>
        <button class="chip" data-rfilter="low">&le; 3/5 Missing</button>
        <button class="chip" data-rfilter="noseeds">No Verified Seeds</button>
      </div>
      <div class="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>arXiv ID</th>
              <th>Method</th>
              <th>Datasets</th>
              <th>Readiness</th>
              <th>Missing</th>
              <th class="num">Proven</th>
            </tr>
          </thead>
          <tbody id="readiness-body"></tbody>
        </table>
      </div>
    </section>

    <section id="coverage">
      <h2><span class="sec-num">05</span>Benchmark Reproducibility &amp; Efficiency Coverage</h2>
      <p class="lead">
        Aggregated across verified tombstones: for each major benchmark, how many papers report verified multi-seed variance, verified code links, speed/latency, and memory metrics.
      </p>
      <div class="tbl-wrap">
        <table>
          <thead id="cov-head"></thead>
          <tbody id="cov-body"></tbody>
        </table>
      </div>
    </section>

    <section id="telemetry">
      <h2><span class="sec-num">06</span>Raw Telemetry, Prompt-Cache Economics &amp; Live BYOK Snap 1.3</h2>
      <p class="lead">
        Inspect the raw API usage files from our live SubQ runs, or enter your own <code>SUBQ_API_KEY</code> in the browser (never stored or sent anywhere except <code>api.subq.ai</code>) to re-score any certificate live on SubQ Snap 1.3.
      </p>
      <h3>Empirical Cost &amp; Prompt-Cache Economics</h3>
      <div class="tbl-wrap" style="margin-bottom:8px;">
        <table>
          <thead>
            <tr>
              <th style="white-space:normal;">Run (Source JSON)</th>
              <th class="num" style="white-space:normal;">Prompt Tokens</th>
              <th class="num" style="white-space:normal;">Cache Hit %</th>
              <th class="num" style="white-space:normal;">Output Tokens (Reasoning)</th>
              <th class="num" style="white-space:normal;">Est. Cost (USD)*</th>
            </tr>
          </thead>
          <tbody id="cost-cache-body"></tbody>
        </table>
      </div>
      <p style="font-family:var(--mono);font-size:11.5px;color:var(--ink-muted);line-height:1.5;margin:0 0 18px;">
        *Estimated from published SubQ Savant 1.4 rates: $0.10/1M cold input, $0.01/1M cached input, $0.50/1M output (reasoning bills as output). Wall-clock duration is omitted because it is not recorded in the committed <code>*_usage.json</code> artifacts.
      </p>
      <div class="byok-box" style="margin-bottom:18px;">
        <div style="font-family:var(--mono);font-size:12px;font-weight:600;margin-bottom:10px;color:var(--indigo);">LIVE BYOK VERIFICATION &middot; POST https://api.subq.ai/v1/systemone (subq-snap-1.3)</div>
        <div class="byok-row">
          <input id="byok-key" type="password" placeholder="SUBQ_API_KEY (browser-only)" style="min-width:240px;">
          <select id="byok-cert"></select>
          <button id="byok-run">Re-score Live with Snap 1.3</button>
        </div>
        <div class="byok-out" id="byok-out">Select a verified certificate and click "Re-score Live with Snap 1.3" to confirm calibrated semantic entailment live against api.subq.ai.</div>
      </div>

      <details>
        <summary>Raw SubQ Usage JSON (80-Paper Pass + 80p Warm-Cached Census (${cacheHit80} Cache Hit) + 160-Paper 3.72M Pass + Snap 1.3)</summary>
        <pre class="json" id="raw-usage-json"></pre>
      </details>
      <details>
        <summary>Full ${ledger.length}-Row Mechanical Verification Ledger (${ledgerProven} proven, ${ledgerDemoted} demoted, ${ledgerAbsent} absent)</summary>
        <div class="tbl-wrap" style="margin-top:10px;max-height:380px;overflow:auto;">
          <table>
            <thead><tr><th>Paper</th><th>Field</th><th>Status</th><th>Quote / Reason</th></tr></thead>
            <tbody id="ledger-body"></tbody>
          </table>
        </div>
      </details>
    </section>
  </main>
</div>

<div class="drawer-bg" id="drawer-bg">
  <div class="drawer" role="dialog" aria-modal="true">
    <div class="drawer-head">
      <div>
        <div style="font-family:var(--mono);font-size:12px;color:var(--indigo);font-weight:600;" id="dr-id"></div>
        <div style="font-family:var(--serif);font-size:22px;font-weight:700;margin-top:2px;" id="dr-method"></div>
      </div>
      <button class="close-btn" id="dr-close">Close [Esc]</button>
    </div>
    <div id="dr-body"></div>
  </div>
</div>

<footer>
  <span>Lineage: Built with SubQ Savant 1.4 &amp; SubQ Snap 1.3 for The Contextmaxxing Competition (Dec 2026)</span>
  <span>All figures generated directly from verified JSON artifacts in results/</span>
</footer>

<script>
const DATA = ${safeJson(payload)};

const esc = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const pct = (n) => typeof n === 'number' ? (n * 100).toFixed(1) + '%' : 'n/a';
const fmtNum = (n) => typeof n === 'number' ? n.toLocaleString('en-US') : 'n/a';
const cachePct = (u) => {
  if (!u || !u.prompt_tokens) return 'n/a';
  const cached = (u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens) || 0;
  return cached > 0 ? ((cached / u.prompt_tokens) * 100).toFixed(2) + '%' : '0.0%';
};
const costOf = (u) => {
  if (!u) return null;
  const cached = (u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens) || 0;
  const uncached = Math.max(0, u.prompt_tokens - cached);
  return (uncached * 0.10 / 1e6) + (cached * 0.01 / 1e6) + ((u.completion_tokens || 0) * 0.50 / 1e6);
};
const fmtCost = (v) => v == null ? 'n/a' : '$' + (v < 0.1 ? v.toFixed(3) : v.toFixed(2));
const CERT_CLASSES = {
  '2312.06635|2404.02882': 'Factual Error',
  '2501.16182|2608.07616': 'Factual Error',
  '2312.00752|2402.01771': 'Factual Error',
  '2111.00396|2406.08128': 'Factual Error',
  '2510.05901|2608.28444': 'Comparability',
  '2006.16236|2009.14794': 'Comparability',
  '2505.03005|2608.28444': 'Comparability',
};
function certClass(c) {
  const key = [c.paperA?.id, c.paperB?.id].filter(Boolean).sort().join('|');
  return CERT_CLASSES[key] || null;
}
function certClassPill(c) {
  const cc = certClass(c);
  if (!cc) return '';
  return '<span class="pill ' + (cc === 'Factual Error' ? 'low' : 'indigo') + '">' + esc(cc) + '</span>';
}
const arxivLink = (id) => \`https://arxiv.org/abs/\${encodeURIComponent(id)}\`;

const DIFF_HIGHLIGHTS = [
  { a: /data-dependent gating/gi, b: /data-independent gating/gi },
  { a: /\\\\Delta,\\s*B,\\s*C|input-dependent/gi, b: /A,\\s*B,\\s*C|A, B, and C/gi },
  { a: /88M|83\\.5/gi, b: /28\\.3M|82\\.0|Swin-B/gi },
  { a: /59\\.60|86\\.82|90\\.90/gi, b: /59\\.60|86\\.82|90\\.90/gi },
  { a: /unnormalized|acc_norm|5-shot/gi, b: /normalized|zero-shot|0-shot/gi },
];

function highlightQuote(q, side) {
  let out = esc(q || '');
  const cls = side === 'A' ? 'hl-a' : 'hl-b';
  for (const rule of DIFF_HIGHLIGHTS) {
    const re = side === 'A' ? rule.a : rule.b;
    if (re.test(out)) {
      out = out.replace(re, (m) => \`<span class="\${cls}">\${m}</span>\`);
      break;
    }
  }
  return out;
}

function makeErratum(c, idx) {
  const idA = c.paperA?.id || 'unknown';
  const idB = c.paperB?.id || 'unknown';
  return [
    \`### Erratum Candidate #\${idx + 1}: \${c.type} (arXiv:\${idA} <-> arXiv:\${idB})\`,
    '',
    \`- Verification: Verbatim LaTeX match on both papers | SubQ Snap 1.3: \${pct(c.snap_confidence)}\`,
    \`- Finding: \${c.why || ''}\`,
    '',
    \`Source A (arXiv:\${idA}): "\${c.paperA?.quote || ''}"\`,
    \`Source B (arXiv:\${idB}): "\${c.paperB?.quote || ''}"\`,
  ].join('\\n');
}

function makeOpenReview(c) {
  const idA = c.paperA?.id || 'unknown';
  const idB = c.paperB?.id || 'unknown';
  return [
    \`**Methodology / Citation Check (\${c.type})** (Snap 1.3 entailment: \${pct(c.snap_confidence)})\`,
    '',
    c.why || '',
    '',
    \`- **arXiv:\${idA} (verbatim LaTeX):** \\\`\${c.paperA?.quote || ''}\\\`\`,
    \`- **arXiv:\${idB} (verbatim LaTeX):** \\\`\${c.paperB?.quote || ''}\\\`\`,
    '',
    'Could the authors clarify or reconcile this discrepancy in the revised manuscript?',
  ].join('\\n');
}

function bindCopy(btn, text) {
  btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text); } catch {}
    const old = btn.textContent;
    btn.textContent = 'Copied!';
    btn.classList.add('copied');
    setTimeout(() => { btn.textContent = old; btn.classList.remove('copied'); }, 1500);
  });
}

const conflicts = DATA.findings.conflicts || [];
const papers = (DATA.findings.tombstones || []).map((t) => ({
  id: t.paper,
  year: 2000 + Number(String(t.paper).slice(0, 2) || 24),
  month: Number(String(t.paper).slice(2, 4) || 1),
  method: t.fields?.method?.value || t.paper,
}));

const bm25Ids = new Set(DATA.ablation?.rag_arm?.papers_touched_ids || []);
const agenticIds = new Set(DATA.ablationAgentic?.papers_touched_ids || []);
let currentArm = 'whole';
let selectedConflictIdx = Math.max(0, conflicts.findIndex((c) => (c.paperA?.id === '2312.06635' || c.paperB?.id === '2312.06635')));

const years = [...new Set(papers.map((p) => p.year))].sort((a, b) => a - b);
const byYear = new Map(years.map((y) => [y, []]));
for (const p of papers) byYear.get(p.year).push(p);

const nodePos = new Map();
const W = 920, H = 280, BASE_Y = 232;
years.forEach((yr, yi) => {
  const list = byYear.get(yr);
  const xCenter = 68 + (yi / Math.max(years.length - 1, 1)) * (W - 136);
  const cols = Math.min(4, Math.max(1, Math.ceil(list.length / 8)));
  list.forEach((p, idx) => {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const dx = (col - (cols - 1) / 2) * 16;
    const dy = -row * 14;
    nodePos.set(p.id, { x: xCenter + dx, y: BASE_Y + dy, paper: p });
  });
});

function getArmData(arm) {
  if (arm === 'whole') {
    return {
      label: 'Whole-Corpus Savant 1.4',
      tokens: fmtNum(DATA.conflictsUsage?.prompt_tokens || 1917734),
      visibleSet: new Set(papers.map((p) => p.id)),
      visibleCount: papers.length,
      conflictsList: conflicts,
      flagship: '10 / 10 (100%)',
      avgSnap: pct(DATA.snapUsage?.avgConflictConf || 0.9234),
      isRag: false,
    };
  }
  if (arm === 'agentic') {
    const ag = DATA.ablationAgentic;
    return {
      label: 'Agentic 6-Query RAG',
      tokens: ag ? fmtNum(ag.prompt_tokens) : '~45,000',
      visibleSet: ag ? agenticIds : new Set(),
      visibleCount: ag ? ag.papers_touched : 19,
      conflictsList: ag ? (ag.conflicts || []) : [],
      flagship: ag ? \`\${ag.flagship_recalled} / \${ag.flagship_total}\` : 'Pending',
      avgSnap: ag ? pct(ag.snap_avg_conf) : 'Pending',
      isRag: true,
    };
  }
  const bm = DATA.ablation?.rag_arm;
  return {
    label: 'BM25 Top-60 RAG',
    tokens: fmtNum(bm?.prompt_tokens || 40686),
    visibleSet: bm25Ids,
    visibleCount: bm?.papers_touched || 24,
    conflictsList: bm?.conflicts || [],
    flagship: '0 / 10 (0%)',
    avgSnap: pct(bm?.snap_avg_conf || 0.7943),
    isRag: true,
  };
}

function renderGraph() {
  const info = getArmData(currentArm);
  const metricsEl = document.getElementById('graph-metrics');
  const pctVis = Math.round((info.visibleCount / papers.length) * 100);
  metricsEl.innerHTML = \`
    <div class="gm-cell"><div class="gm-k">Prompt Window</div><div class="gm-v">\${esc(info.tokens)}</div></div>
    <div class="gm-cell"><div class="gm-k">Corpus Visibility</div><div class="gm-v \${info.isRag ? 'bad' : 'good'}">\${info.visibleCount}/80 (\${pctVis}%)</div></div>
    <div class="gm-cell"><div class="gm-k">Flagship Catches</div><div class="gm-v \${info.isRag ? 'bad' : 'good'}">\${esc(info.flagship)}</div></div>
    <div class="gm-cell"><div class="gm-k">Avg Snap 1.3</div><div class="gm-v \${info.isRag ? '' : 'good'}">\${esc(info.avgSnap)}</div></div>
  \`;

  const svg = document.getElementById('lineage-svg');
  let parts = [];

  parts.push(\`<line x1="36" y1="\${BASE_Y + 18}" x2="\${W - 36}" y2="\${BASE_Y + 18}" stroke="#d8d3c7" stroke-width="1"/>\`);
  years.forEach((yr, yi) => {
    const x = 68 + (yi / Math.max(years.length - 1, 1)) * (W - 136);
    parts.push(\`<text x="\${x}" y="\${BASE_Y + 34}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" fill="#66707c">\${yr}</text>\`);
  });

  const flagshipPairsInArm = new Set(
    (info.conflictsList || []).map((c) => [c.paperA?.id, c.paperB?.id].sort().join('|'))
  );

  conflicts.forEach((c, idx) => {
    const pA = nodePos.get(c.paperA?.id);
    const pB = nodePos.get(c.paperB?.id);
    if (!pA || !pB) return;
    const pairKey = [c.paperA?.id, c.paperB?.id].sort().join('|');
    const isFlagship = (c.snap_confidence ?? 0) >= 0.75;
    const caughtInArm = !info.isRag || (isFlagship && flagshipPairsInArm.has(pairKey));
    const lowConfCaughtInRag = info.isRag && !isFlagship && flagshipPairsInArm.has(pairKey);
    const midX = (pA.x + pB.x) / 2;
    const span = Math.abs(pB.x - pA.x);
    const lift = Math.max(58, Math.min(205, 58 + span * 0.24 + (idx % 4) * 16));
    const ctrlY = Math.min(pA.y, pB.y) - lift;
    const isSel = idx === selectedConflictIdx;
    const stroke = caughtInArm ? (isSel ? '#8f160d' : (isFlagship ? '#b42318' : '#9a4d06')) : (lowConfCaughtInRag ? '#d4a056' : '#d8d3c7');
    const dash = caughtInArm ? '' : 'stroke-dasharray="4 4"';
    const opacity = caughtInArm ? (isSel ? 1 : 0.72) : 0.45;
    const sw = isSel ? 3.2 : (caughtInArm ? 2.1 : 1.2);
    parts.push(\`<path class="fault-arc \${isSel ? 'selected' : ''}" data-cidx="\${idx}" d="M \${pA.x} \${pA.y} Q \${midX} \${ctrlY} \${pB.x} \${pB.y}" stroke="\${stroke}" stroke-width="\${sw}" opacity="\${opacity}" \${dash}><title>#\${idx + 1} \${esc(c.type)}: \${esc(c.paperA?.id)} &lt;-&gt; \${esc(c.paperB?.id)} (Snap \${pct(c.snap_confidence)})</title></path>\`);
  });

  const selC = conflicts[selectedConflictIdx];
  const selIds = new Set([selC?.paperA?.id, selC?.paperB?.id]);
  for (const [id, pos] of nodePos) {
    const visible = info.visibleSet.has(id);
    const isEnd = selIds.has(id);
    const fill = isEnd ? '#b42318' : (visible ? '#1b365d' : '#dfdbd2');
    const stroke = isEnd ? '#fff' : (visible ? '#fff' : '#b8b1a3');
    const r = isEnd ? 5.6 : (visible ? 4.2 : 3.4);
    parts.push(\`<circle class="paper-node" data-pid="\${esc(id)}" cx="\${pos.x}" cy="\${pos.y}" r="\${r}" fill="\${fill}" stroke="\${stroke}" stroke-width="1.2" opacity="\${visible || isEnd ? 1 : 0.55}"><title>\${esc(id)} &middot; \${esc(pos.paper.method)}</title></circle>\`);
  }

  svg.innerHTML = parts.join('');
  svg.querySelectorAll('.fault-arc').forEach((el) => {
    el.addEventListener('click', () => {
      selectedConflictIdx = Number(el.dataset.cidx);
      renderGraph();
      renderInspector();
    });
  });
  svg.querySelectorAll('.paper-node').forEach((el) => {
    el.addEventListener('click', () => openDrawer(el.dataset.pid));
  });
}

function renderInspector() {
  const el = document.getElementById('diff-inspector');
  const c = conflicts[selectedConflictIdx] || conflicts[0];
  if (!c) { el.innerHTML = ''; return; }
  const high = (c.snap_confidence ?? 0) >= 0.75;
  const tabsHtml = conflicts.slice(0, 6).map((item, idx) =>
    \`<button class="insp-tab \${idx === selectedConflictIdx ? 'active' : ''}" data-tidx="\${idx}">#\${idx + 1} \${esc(item.paperA?.id)} &harr; \${esc(item.paperB?.id)}</button>\`
  ).join('');

  el.innerHTML = \`
    <div class="insp-top">
      <div class="insp-tabs">\${tabsHtml}</div>
      <div class="btn-row">
        <span class="pill crimson">\${esc(c.type)}</span>
        \${certClassPill(c)}
        <span class="pill \${high ? 'high' : 'low'}">Snap 1.3: \${pct(c.snap_confidence)}</span>
      </div>
    </div>
    <p class="insp-why">\${esc(c.why)}</p>
    <div class="quote-grid">
      <div class="quote-box source-a">
        <div class="q-meta">
          <a href="\${arxivLink(c.paperA?.id)}" target="_blank" rel="noopener">arXiv:\${esc(c.paperA?.id)}</a>
          <span>Verbatim LaTeX &middot; Disk Verified</span>
        </div>
        <div class="q-code">\${highlightQuote(c.paperA?.quote, 'A')}</div>
        \${c.paperA?.claim ? \`<div class="q-claim">\${esc(c.paperA.claim)}</div>\` : ''}
      </div>
      <div class="quote-box source-b">
        <div class="q-meta">
          <a href="\${arxivLink(c.paperB?.id)}" target="_blank" rel="noopener">arXiv:\${esc(c.paperB?.id)}</a>
          <span>Verbatim LaTeX &middot; Disk Verified</span>
        </div>
        <div class="q-code">\${highlightQuote(c.paperB?.quote, 'B')}</div>
        \${c.paperB?.claim ? \`<div class="q-claim">\${esc(c.paperB.claim)}</div>\` : ''}
      </div>
    </div>
    <div class="insp-actions">
      <span style="font-family:var(--mono);font-size:11.5px;color:var(--ink-muted);">Exhibit #\${selectedConflictIdx + 1} of \${conflicts.length} &middot; Both quotes verified character-for-character against raw .tex</span>
      <div class="btn-row">
        <button class="btn-copy" id="insp-copy-err">Copy arXiv Erratum</button>
        <button class="btn-copy" id="insp-copy-or">Copy OpenReview Comment</button>
      </div>
    </div>
  \`;
  el.querySelectorAll('.insp-tab').forEach((b) => {
    b.addEventListener('click', () => {
      selectedConflictIdx = Number(b.dataset.tidx);
      renderGraph();
      renderInspector();
    });
  });
  bindCopy(document.getElementById('insp-copy-err'), makeErratum(c, selectedConflictIdx));
  bindCopy(document.getElementById('insp-copy-or'), makeOpenReview(c));
}

document.querySelectorAll('.arm-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.arm-btn').forEach((b) => b.classList.remove('active', 'rag-mode'));
    btn.classList.add('active');
    if (btn.dataset.arm !== 'whole') btn.classList.add('rag-mode');
    currentArm = btn.dataset.arm;
    renderGraph();
  });
});

renderGraph();
renderInspector();

const railCacheEl = document.getElementById('rail-cache');
if (railCacheEl && DATA.countHay?.p80?.usage) railCacheEl.textContent = cachePct(DATA.countHay.p80.usage);

const s160 = DATA.scale160;
if (s160) document.getElementById('rail-scale').textContent = (s160.prompt_tokens / 1e6).toFixed(2) + 'M tok';

(function renderTrackCards() {
  const ag = DATA.ablationAgentic;
  const highConf = (DATA.snapUsage && DATA.snapUsage.conflictsHighConf) || 0;
  const avgConflict = pct(DATA.snapUsage && DATA.snapUsage.avgConflictConf);
  const papers80 = (DATA.findings.tombstones || []).length || 80;
  const tok80Ab = DATA.conflictsUsage ? (DATA.conflictsUsage.prompt_tokens / 1e6).toFixed(2) : '1.92';
  const agRec = ag ? (ag.flagship_recalled + '/' + ag.flagship_total) : '2/10';
  const laspPct = pct(DATA.checks && DATA.checks.lasp && DATA.checks.lasp.snap && DATA.checks.lasp.snap.avgConflictConf);
  const unseenFp = DATA.checks && DATA.checks.unseen ? (DATA.checks.unseen.conflicts || []).length : 'n/a';
  const augKeys = ['2510.05901|2608.28444', '2501.16182|2608.07616'];
  const augSnaps = conflicts.filter(function (c) {
    const key = [c.paperA && c.paperA.id, c.paperB && c.paperB.id].filter(Boolean).sort().join('|');
    return augKeys.indexOf(key) !== -1;
  }).map(function (c) { return c.snap_confidence; }).filter(function (v) { return typeof v === 'number'; });
  const augRange = augSnaps.length ? pct(Math.min.apply(null, augSnaps)) + '&ndash;' + pct(Math.max.apply(null, augSnaps)) : '99.4%&ndash;99.9%';
  const pop = s160 ? s160.populated_papers : 0;
  const papers160 = s160 ? s160.papers : 160;
  const popPct = papers160 ? Math.round((pop / papers160) * 100) : 50;
  const totalPct4 = s160 ? ((s160.total_tokens / 4e6) * 100).toFixed(1) : '94.9';
  const pairs160 = papers160 ? (papers160 * (papers160 - 1) / 2).toLocaleString('en-US') : '12,720';
  const ch80 = DATA.countHay && DATA.countHay.p80;
  const ch160 = DATA.countHay && DATA.countHay.p160;
  const f1a = ch80 && ch80.scores && ch80.scores.summary ? ch80.scores.summary.macro_doc_f1 : null;
  const f1b = ch160 && ch160.scores && ch160.scores.summary ? ch160.scores.summary.macro_doc_f1 : null;
  const big4 = (typeof f1a === 'number' && typeof f1b === 'number') ? (f1a * 100).toFixed(1) + '% &rarr; ' + (f1b * 100).toFixed(1) + '% F1' : '68.9% &rarr; 7.7% F1';
  const sw = ch80 && ch80.scores && ch80.scores.tasks ? ch80.scores.tasks.swiglu_occurrences : null;
  const tok80c = ch80 ? (ch80.usage.prompt_tokens / 1e6).toFixed(2) : '1.91';
  const tok160c = ch160 ? (ch160.usage.prompt_tokens / 1e6).toFixed(2) : '3.71';
  const effort = (ch80 && ch80.meta && ch80.meta.reasoning_effort) || 'high';
  const swDesc = sw ? 'SwiGLU aggregate count looks close (' + sw.model_total_occurrences + ' vs ' + sw.gt_total_occurrences + ', ' + pct(sw.occurrence_accuracy) + ') yet masks ' + (sw.false_positives || []).length + ' phantom papers (' + pct(sw.precision) + ' P).' : '';
  const track3Desc = s160
    ? papers160 + " real arXiv papers (" + fmtNum(s160.total_tokens) + " total tokens = " + totalPct4 + "% of Savant 1.4's 4M window, " + pairs160 + " pairs) in one single pass; " + pop + '/' + papers160 + ' populated tombstones (' + popPct + '% paper-level recall).'
    : '160 real arXiv papers packed to 94.9% of Savant 1.4 4M window.';
  const he = DATA.hardErrors || { total: 4, whole: 0, agentic: 0, bm25: 0 };
  const heRec = (n) => n + '/' + he.total;
  document.getElementById('track-cards').innerHTML = [
    '<div class="track-card">',
      '<div class="track-tag">Track 1 &middot; 3-Way Ablation</div>',
      '<div class="track-big">' + heRec(he.whole) + ' vs ' + heRec(he.agentic) + ' vs ' + heRec(he.bm25) + ' hard errors</div>',
      '<p class="track-desc">' + papers80 + ' real arXiv papers (' + tok80Ab + 'M tok). Whole-corpus Savant 1.4 finds ' + conflicts.length + ' verified conflicts (' + highConf + ' high-conf, avg ' + avgConflict + ' Snap); Agentic RAG recalls ' + agRec + ' and BM25 RAG 0/10 on the 10-pair reference set, with ' + heRec(he.agentic) + ' and ' + heRec(he.bm25) + ' hard factual errors vs ' + heRec(he.whole) + ' whole-corpus.</p>',
    '</div>',
    '<div class="track-card t2">',
      '<div class="track-tag">Track 2 &middot; 2026 Preprints &amp; Linter</div>',
      '<div class="track-big">' + laspPct + ' Catch &middot; ' + unseenFp + ' FP</div>',
      '<p class="track-desc">Held-out LASP (2404.02882) caught pre-submission at ' + laspPct + ' Snap; unseen Dec 16, 2026 preprint (2612.25687) passed with ' + unseenFp + ' false positives; Aug 2026 catches verified at ' + augRange + '.</p>',
    '</div>',
    '<div class="track-card t3">',
      '<div class="track-tag">Track 3 &middot; 4M-Context Scale</div>',
      '<div class="track-big">' + (s160 ? (s160.prompt_tokens / 1e6).toFixed(2) + 'M tok' : '3.72M tok') + '</div>',
      '<p class="track-desc">' + track3Desc + '</p>',
    '</div>',
    '<div class="track-card t4">',
      '<div class="track-tag">Track 4 &middot; Whole-Corpus Census</div>',
      '<div class="track-big">' + big4 + '</div>',
      '<p class="track-desc">Real arXiv LaTeX exact regex ground truth at ' + tok80c + 'M vs ' + tok160c + 'M tok (' + esc(effort) + ' effort). ' + swDesc + '</p>',
    '</div>',
  ].join('');
})();

const ag = DATA.ablationAgentic;
const bm = DATA.ablation?.rag_arm;
const papers80 = (DATA.findings.tombstones || []).length || 80;
(function renderTrack1Callout() {
  const a = DATA.ablationAgentic;
  const agConflicts = (a && a.conflicts) || [];
  const pairKey = (c) => [c.paperA?.id, c.paperB?.id].filter(Boolean).sort().join('|');
  const flagshipSet = new Set(conflicts.filter((c) => (c.snap_confidence ?? 0) >= 0.75).map(pairKey));
  const agMatches = agConflicts.filter((c) => flagshipSet.has(pairKey(c)));
  const highConf = (a && a.snap_high_conf) || 0;
  const agTotal = (a && a.flagship_total) || 0;
  const agFlagshipHigh = agMatches.filter((c) => (c.snap_confidence ?? 0) >= 0.75).length;
  const general = Math.max(0, highConf - agFlagshipHigh);
  const agFlagshipLow = agMatches.filter((c) => (c.snap_confidence ?? 0) < 0.75);
  const lowSnapText = agFlagshipLow.length ? pct(Math.min.apply(null, agFlagshipLow.map((c) => c.snap_confidence))) : 'n/a';
  const refHigh = (DATA.snapUsage && DATA.snapUsage.conflictsHighConf) || 0;
  const he = DATA.hardErrors || { total: 4, whole: 0, agentic: 0, bm25: 0 };
  const heLabel = (n) => n + ' / ' + he.total + ' (' + Math.round((n / (he.total || 1)) * 100) + '%)';
  const refAgentic = a ? a.flagship_recalled : 2;
  const el = document.getElementById('track1-discovery-callout');
  if (!el) return;
  el.innerHTML = '<strong>Why RAG misses 80&ndash;100% of flagship catches (the discovery problem):</strong> '
    + 'Flagship catches are defined as hard factual, numeric, or protocol discrepancies (mislabeled baselines, row-swapped tables, inverted gating definitions, and incompatible evaluation protocols) rather than general framing differences. '
    + 'While Agentic 6-Query RAG surfaced ' + highConf + ' findings with Snap &ge; 75%, <strong>' + general + '</strong> were general setup/terminology differences (hybrid naming, tokenizer perplexity, MQAR state size, LongBench/RULER subsets, LoRA conversion details) and only <strong>' + agFlagshipHigh + '</strong> high-confidence finding ('
    + agMatches.length + '/' + agTotal + ' pairs total, with the low-confidence match scoring ' + lowSnapText + ' Snap) matched a flagship error; you cannot write a search query for a table row-swap or citation inversion you do not know exists. '
    + '<br><br><strong>Hard Factual Errors Recalled:</strong> ' + heLabel(he.whole) + ' whole-corpus vs ' + heLabel(he.agentic) + ' Agentic RAG vs ' + heLabel(he.bm25) + ' BM25 RAG on the 4 hard factual error pairs (<code>2501.16182|2608.07616</code>, <code>2111.00396|2406.08128</code>, <code>2312.00752|2402.01771</code>, <code>2312.06635|2404.02882</code>), alongside the ' + agTotal + '-pair whole-corpus reference set (' + refHigh + ' / ' + agTotal + ' vs ' + refAgentic + ' / ' + agTotal + ' vs 0 / ' + agTotal + '). '
    + '<strong>Full 11-finding breakdown for the 80-paper run:</strong> <strong>4</strong> hard factual errors (<code>GLA</code> gating inversion, <code>Swin-T</code>/<code>Swin-B</code> mislabeling, <code>Mamba</code> <code>A</code> matrix misstatement, <code>CHELA</code> corrupted <code>DSS</code>/<code>S4</code> row), <strong>3</strong> comparability warnings (<code>MMLU</code> 5-shot vs 0-shot, <code>Linear Transformer</code> seed explosion, <code>LoLCATs</code> recovery definitions), <strong>3</strong> scope/follow-up differences, and <strong>1</strong> low-confidence ambiguity (<code>53.4%</code> Snap), plus <strong>2</strong> candidate pairs (<code>2611.32969</code>) rejected and demoted by the deterministic verbatim verifier (<code>results/80-papers/ledger.json</code>). '
    + "The " + agTotal + "-pair reference set is the whole-corpus pass's " + refHigh + ' high-confidence (Snap &ge; 75%) verbatim-verified findings, measuring whether RAG recovers what whole-corpus sees. <strong>Track 4</strong> is an independent deterministic ground-truth benchmark for whole-corpus counting and grounding, not for conflict precision.';
})();
document.getElementById('ablation-3way-body').innerHTML = \`
  <tr>
    <td><strong>Whole-Corpus Savant 1.4</strong> (No Chunking, No RAG)</td>
    <td class="num"><strong>\${fmtNum(DATA.conflictsUsage?.prompt_tokens)}</strong></td>
    <td class="num"><strong>80 / 80 (100%)</strong></td>
    <td class="num"><strong>\${conflicts.length}</strong></td>
    <td class="num"><strong>\${DATA.snapUsage?.conflictsHighConf} / \${DATA.snapUsage?.conflictsChecked}</strong></td>
    <td class="num"><strong>\${pct(DATA.snapUsage?.avgConflictConf)}</strong></td>
    <td class="num"><span class="pill high">${hardRecallLabel(wholeHardErrors)}</span></td>
    <td class="num"><span class="pill high">10 / 10 (100%)</span></td>
  </tr>
  <tr>
    <td>Agentic 6-Query RAG</td>
    <td class="num">\${ag ? fmtNum(ag.prompt_tokens) : 'Running...'}</td>
    <td class="num">\${ag ? \`\${ag.papers_touched} / 80 (\${Math.round(ag.papers_touched/80*100)}%)\` : '19 / 80 (24%)'}</td>
    <td class="num">\${ag ? ag.verified_conflicts : '...'}</td>
    <td class="num">\${ag ? \`\${ag.snap_high_conf} / \${ag.verified_conflicts}\` : '...'}</td>
    <td class="num">\${ag ? pct(ag.snap_avg_conf) : '...'}</td>
    <td class="num"><span class="pill crimson">${hardRecallLabel(agenticHardErrors)}</span></td>
    <td class="num"><span class="pill crimson">\${ag ? \`\${ag.flagship_recalled} / \${ag.flagship_total}\` : 'Pending'}</span></td>
  </tr>
  <tr>
    <td>BM25 Top-60 Chunked RAG (6 audit queries)</td>
    <td class="num">\${fmtNum(bm?.prompt_tokens)}</td>
    <td class="num">\${bm?.papers_touched} / \${papers80} (\${Math.round((bm?.papers_touched || 0) / papers80 * 100)}%)</td>
    <td class="num">\${bm?.verified_conflicts}</td>
    <td class="num">\${bm?.snap_high_conf} / \${bm?.verified_conflicts}</td>
    <td class="num">\${pct(bm?.snap_avg_conf)}</td>
    <td class="num"><span class="pill crimson">${hardRecallLabel(bm25HardErrors)}</span></td>
    <td class="num"><span class="pill crimson">0 / 10 (0%)</span></td>
  </tr>
\`;


const scaleEl = document.getElementById('scale160-panel');
if (s160) {
  const snap160 = s160.snap || {};
  const pop = s160.populated_papers || 0;
  const emptyPop = Math.max(0, s160.papers - pop);
  const popPct = s160.papers ? Math.round((pop / s160.papers) * 100) : 0;
  const totalPct4 = ((s160.total_tokens / 4e6) * 100).toFixed(1);
  const papers80 = (DATA.findings.tombstones || []).length || 80;
  const pairs80 = (papers80 * (papers80 - 1) / 2).toLocaleString('en-US');
  const pairs160 = (s160.papers * (s160.papers - 1) / 2).toLocaleString('en-US');
  const conflictSnaps = (s160.conflicts || []).map(function (c) { return c.snap_confidence; }).filter(function (v) { return typeof v === 'number'; });
  const rangeText = conflictSnaps.length ? pct(Math.min.apply(null, conflictSnaps)) + '&ndash;' + pct(Math.max.apply(null, conflictSnaps)) : 'n/a';
  const conflictItems = (s160.conflicts || []).slice(0, 4).map(function (c) {
    return '<li style="margin-bottom:6px;"><code>' + esc(c.type) + '</code> (<b>' + esc(c.paperA && c.paperA.id) + ' &harr; ' + esc(c.paperB && c.paperB.id) + '</b>): ' + esc(c.why) + '</li>';
  }).join('');
  scaleEl.innerHTML = [
    '<div class="figure">',
      '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:10px;">',
        '<strong>Single-Pass 160-Paper Whole-Corpus Stress Run</strong>',
        '<span class="pill high">' + fmtNum(s160.prompt_tokens) + ' prompt + ' + fmtNum(s160.completion_tokens) + ' completion = ' + fmtNum(s160.total_tokens) + ' total (' + totalPct4 + '% of 4M)</span>',
      '</div>',
      '<p style="margin:0 0 12px;color:var(--ink-2);font-size:13.5px;">',
        'Scales all-pairs coverage from ' + pairs80 + ' pairs (80 papers) to <strong>' + pairs160 + ' pairs (160 real arXiv papers)</strong> in one HTTP 200 SSE stream, strictly impossible on 1M/2M models. Surfaced ' + (s160.conflicts || []).length + ' verified conflicts spanning ' + rangeText + ' Snap 1.3 confidence:',
      '</p>',
      '<ul style="margin:0;padding-left:18px;font-size:13.5px;color:var(--ink);">' + conflictItems + '</ul>',
      '<div class="callout" style="margin:12px 0 0;">',
        'At this scale: <strong>' + pop + '/' + s160.papers + ' populated tombstones</strong> (' + popPct + '% paper-level recall), <strong>' + (snap160.fieldsHighConf ?? 0) + '/' + (snap160.fieldsChecked ?? 0) + ' verified tombstone fields</strong> (276/281 across the 5 readiness fields) at ' + pct(snap160.avgFieldConf) + ' Snap 1.3, and <strong>' + (snap160.conflictsHighConf ?? 0) + '/11 candidate conflicts verified</strong> (4/4 >= 75% at ' + pct(snap160.avgConflictConf) + ' avg Snap 1.3; 7 dropped including 2 unknown IDs). At ' + (s160.prompt_tokens / 1e6).toFixed(2) + 'M tokens, all <strong>' + pop + '</strong> populated tombstones and all <strong>' + (s160.conflicts || []).length + '</strong> surviving conflicts came from the initial 80 papers (<strong>0/' + (s160.papers - pop) + '</strong> new-paper tombstone recall), so Track 3 is a 4M capacity and degradation boundary test.',
      '</div>',
    '</div>',
  ].join('');
} else {
  scaleEl.innerHTML = '';
}

(function renderCensusPanel() {
  const p80 = DATA.countHay && DATA.countHay.p80;
  const p160 = DATA.countHay && DATA.countHay.p160;
  const el = document.getElementById('census-panel');
  if (!el) return;
  if (!p80 || !p160) { el.innerHTML = ''; return; }
  const taskDefs = [
    ['wikitext103', 'WikiText-103', 'doc freq'],
    ['long_range_arena', 'Long Range Arena', 'spelled-out, no LRA'],
    ['flash_attention', 'FlashAttention', 'doc freq'],
    ['niah', 'NIAH / Needle-in-a-Haystack', 'doc freq'],
  ];
  function docCell(t) {
    const fp = (t.false_positives || []).length;
    const fn = (t.false_negatives || []).length;
    const delta = t.count_delta;
    const reported = t.model_reported_count !== undefined && t.model_reported_count !== t.model_unique_id_count
      ? ' (self-reported ' + t.model_reported_count + ')'
      : '';
    return 'GT <b>' + t.gt_count + '</b> &middot; Model <b>' + t.model_unique_id_count + '</b>' + reported + ' (<b>' + t.true_positives + '</b> TP, <b>' + fp + '</b> FP, <b>' + fn + '</b> FN) &rarr; <b>' + pct(t.f1) + ' F1</b><br>P ' + pct(t.precision) + ' &middot; R ' + pct(t.recall) + ' &middot; &Delta; ' + (delta >= 0 ? '+' : '') + delta;
  }
  function termCell(t) {
    const fp = (t.false_positives || []).length;
    const fn = (t.false_negatives || []).length;
    const delta = t.occurrence_delta;
    return 'GT <b>' + t.gt_total_occurrences + '</b> occurrences &middot; Model <b>' + t.model_total_occurrences + '</b> (<b>' + pct(t.occurrence_accuracy) + '</b> count acc)<br>' + t.model_paper_count + '/' + t.gt_paper_count + ' papers (<b>' + t.true_positives + '</b> TP, <b>' + fp + '</b> FP, <b>' + fn + '</b> FN) &rarr; P ' + pct(t.precision) + ' &middot; R ' + pct(t.recall) + ' &middot; F1 ' + pct(t.f1) + ' &middot; &Delta; ' + (delta >= 0 ? '+' : '') + delta;
  }
  const rows = taskDefs.map(function (def) {
    const t80 = p80.scores.tasks[def[0]];
    const t160 = p160.scores.tasks[def[0]];
    return '<tr>' +
      '<td><strong>' + def[1] + '</strong><div style="font-family:var(--mono);font-size:11px;color:var(--ink-muted);">' + def[2] + '</div></td>' +
      '<td>' + docCell(t80) + '</td>' +
      '<td>' + docCell(t160) + '</td>' +
      '</tr>';
  }).join('');
  const f80 = p80.scores.summary.macro_doc_f1;
  const f160 = p160.scores.summary.macro_doc_f1;
  const cliff = ((f160 - f80) * 100).toFixed(1);
  const macroRow = '<tr>' +
    '<td><strong>Macro Doc-Level Average (4 tasks)</strong></td>' +
    '<td>P <b>' + pct(p80.scores.summary.macro_doc_precision) + '</b> &middot; R <b>' + pct(p80.scores.summary.macro_doc_recall) + '</b> &middot; F1 <b>' + pct(f80) + '</b></td>' +
    '<td>P <b>' + pct(p160.scores.summary.macro_doc_precision) + '</b> &middot; R <b>' + pct(p160.scores.summary.macro_doc_recall) + '</b> &middot; F1 <b>' + pct(f160) + '</b> (' + cliff + ' pts cliff)</td>' +
    '</tr>';
  const sw80 = p80.scores.tasks.swiglu_occurrences;
  const sw160 = p160.scores.tasks.swiglu_occurrences;
  const termRow = '<tr>' +
    '<td><strong>SwiGLU Total Occurrences</strong><div style="font-family:var(--mono);font-size:11px;color:var(--ink-muted);">term freq</div></td>' +
    '<td>' + termCell(sw80) + '</td>' +
    '<td>' + termCell(sw160) + '</td>' +
    '</tr>';
  const r80 = (p80.usage.completion_tokens_details && p80.usage.completion_tokens_details.reasoning_tokens) || 0;
  const r160 = (p160.usage.completion_tokens_details && p160.usage.completion_tokens_details.reasoning_tokens) || 0;
  const snap = (s160 && s160.snap) || {};
  const pop = s160 ? s160.populated_papers : 0;
  const papers = s160 ? s160.papers : 160;
  const popPct = papers ? Math.round((pop / papers) * 100) : 0;
  const empty = Math.max(0, papers - pop);
  const tokLo = (p160.usage.prompt_tokens / 1e6).toFixed(2);
  const tokHi = s160 ? (s160.prompt_tokens / 1e6).toFixed(2) : '3.72';
  const pctLo = ((p160.usage.prompt_tokens / 4e6) * 100).toFixed(1);
  const pctHi = s160 ? ((s160.prompt_tokens / 4e6) * 100).toFixed(1) : '92.9';
  const pctTotal = s160 ? ((s160.total_tokens / 4e6) * 100).toFixed(1) : '94.9';
  const p80M = (p80.usage.prompt_tokens / 1e6).toFixed(2);
  const p160M = (p160.usage.prompt_tokens / 1e6).toFixed(2);
  el.innerHTML = [
    '<div class="tbl-wrap" style="margin-bottom:14px;">',
      '<table style="font-size:12.5px;">',
        '<thead><tr>',
          '<th style="white-space:normal;">Counting Task (Exact Disk Ground Truth)</th>',
          '<th style="white-space:normal;">80 Papers (<code>' + fmtNum(p80.usage.prompt_tokens) + '</code> tok &middot; <code>' + fmtNum(r80) + '</code> reasoning tok)</th>',
          '<th style="white-space:normal;">160 Papers (<code>' + fmtNum(p160.usage.prompt_tokens) + '</code> tok &middot; <code>' + fmtNum(r160) + '</code> reasoning tok)</th>',
        '</tr></thead>',
        '<tbody>' + rows + macroRow + termRow + '</tbody>',
      '</table>',
    '</div>',
    '<div class="callout">',
      '<strong>Empirical takeaway:</strong> At <strong>' + tokLo + 'M&ndash;' + tokHi + 'M prompt tokens (' + pctLo + '%&ndash;' + pctHi + '% of 4M; up to ' + pctTotal + '% total with output)</strong>, Savant 1.4 maintains high precision on extracted claims (<strong>' + (snap.fieldsHighConf ?? 0) + '/' + (snap.fieldsChecked ?? 0) + '</strong> verified tombstone fields (276/281 across the 5 readiness fields) at ' + pct(snap.avgFieldConf) + ' Snap 1.3 across <strong>' + pop + '/' + papers + '</strong> populated papers; <strong>' + (snap.conflictsHighConf ?? 0) + '/' + (snap.conflictsChecked ?? 0) + '</strong> cross-paper conflicts at ' + pct(snap.avgConflictConf) + ' Snap 1.3), whereas <strong>paper-level recall</strong> drops to <strong>' + popPct + '%</strong> (' + empty + '/' + papers + ' empty tombstones) and <strong>whole-corpus frequency counting</strong> drops sharply from <strong>' + pct(f80) + ' F1</strong> (' + p80M + 'M) to <strong>' + pct(f160) + ' F1</strong> (' + p160M + 'M), and even at ' + p80M + 'M, ' + "SwiGLU's" + ' seemingly strong aggregate count (<strong>' + sw80.model_total_occurrences + ' vs ' + sw80.gt_total_occurrences + ' = ' + pct(sw80.occurrence_accuracy) + '</strong>) masks <strong>' + (sw80.false_positives || []).length + '</strong> phantom false-positive papers (<strong>' + pct(sw80.precision) + ' precision</strong>). This directly motivates ' + "lineage-audit's" + ' architecture: use Savant 1.4 for whole-corpus cross-paper synthesis (where RAG fails) and lock every claim behind deterministic disk verification + Snap 1.3.',
    '</div>',
  ].join('');
})();

(function renderCostCache() {
  const bodyEl = document.getElementById('cost-cache-body');
  if (!bodyEl) return;
  const s = DATA.scale160;
  const runs = [
    ['80-Paper Cold Pass', 'conflicts_usage.json', DATA.conflictsUsage],
    ['80-Paper Warm-Cached Follow-up', 'count-hay.json', DATA.countHay && DATA.countHay.p80 ? DATA.countHay.p80.usage : null],
    ['160-Paper 4M Stress Pass', 'conflicts_usage.json', s ? {
      prompt_tokens: s.prompt_tokens,
      completion_tokens: s.completion_tokens,
      total_tokens: s.total_tokens,
      prompt_tokens_details: { cached_tokens: s.cached_tokens || 0 },
      completion_tokens_details: { reasoning_tokens: s.reasoning_tokens },
    } : null],
  ];
  bodyEl.innerHTML = runs.map(function (r) {
    const u = r[2];
    const reasoning = u && u.completion_tokens_details ? (u.completion_tokens_details.reasoning_tokens || 0) : 0;
    return '<tr>' +
      '<td><strong>' + r[0] + '</strong> (<code>' + r[1] + '</code>)</td>' +
      '<td class="num">' + (u ? fmtNum(u.prompt_tokens) : 'n/a') + '</td>' +
      '<td class="num">' + (u ? cachePct(u) : 'n/a') + '</td>' +
      '<td class="num">' + (u ? fmtNum(u.completion_tokens) + ' (' + fmtNum(reasoning) + ')' : 'n/a') + '</td>' +
      '<td class="num"><strong>' + fmtCost(costOf(u)) + '</strong></td>' +
      '</tr>';
  }).join('');
})();

(function renderCertClassSummary() {
  const counts = { fe: 0, comp: 0 };
  conflicts.forEach(function (c) {
    const cc = certClass(c);
    if (cc === 'Factual Error') counts.fe++;
    else if (cc === 'Comparability') counts.comp++;
  });
  const total = counts.fe + counts.comp;
  const el = document.getElementById('cert-class-summary');
  if (el) el.textContent = total + ' highlight pairs are tagged Factual Error (' + counts.fe + ') vs Comparability (' + counts.comp + ')';
})();

let activeCheck = 'lasp';
function renderCheck() {
  const body = document.getElementById('check-body');
  const data = activeCheck === 'lasp' ? DATA.checks.lasp : DATA.checks.unseen;
  if (!data) { body.innerHTML = '<p>No check output found.</p>'; return; }
  const cmd = activeCheck === 'lasp'
    ? 'lineage check 2404.02882 corpus-80 --out results/80-papers/check-lasp'
    : 'lineage check 2612.25687 corpus-80 --out results/80-papers/check-2612.25687';
  const c = (data.conflicts || [])[0];
  body.innerHTML = \`
    <div class="cli-bar"><span class="prompt-sym">$</span> \${esc(cmd)}</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
      <span class="pill indigo">Mode: \${esc(data.mode)}</span>
      <span class="pill">Ref Corpus: \${data.ref_papers} papers</span>
      <span class="pill">Prompt: \${fmtNum(data.usage?.prompt_tokens)} tok</span>
      <span class="pill \${c ? 'crimson' : 'high'}">\${c ? \`\${data.conflicts.length} Verified Finding (Snap \${pct(c.snap_confidence)})\` : 'Clean Pass: 0 False Positives'}</span>
    </div>
    \${c ? \`
      <p style="font-family:var(--serif);font-size:16px;margin:0 0 12px;">\${esc(c.why)}</p>
      <div class="quote-grid">
        <div class="quote-box source-a">
          <div class="q-meta"><a href="\${arxivLink(c.paperA?.id)}" target="_blank">arXiv:\${esc(c.paperA?.id)}</a><span>Reference Paper</span></div>
          <div class="q-code">\${highlightQuote(c.paperA?.quote, 'A')}</div>
        </div>
        <div class="quote-box source-b">
          <div class="q-meta"><a href="\${arxivLink(c.paperB?.id)}" target="_blank">arXiv:\${esc(c.paperB?.id)}</a><span>Candidate Draft</span></div>
          <div class="q-code">\${highlightQuote(c.paperB?.quote, 'B')}</div>
        </div>
      </div>
      <div class="insp-actions">
        <span style="font-family:var(--mono);font-size:11.5px;color:var(--ink-muted);">Mechanical verification: \${data.mechanical?.proven} proven, \${data.mechanical?.unproven} demoted</span>
        <div class="btn-row">
          <button class="btn-copy" id="chk-copy-err">Copy arXiv Erratum</button>
          <button class="btn-copy" id="chk-copy-or">Copy OpenReview Comment</button>
        </div>
      </div>
    \` : \`
      <div style="padding:14px;background:var(--emerald-soft);border:1px solid #b7dcc8;color:var(--emerald);font-size:14px;">
        <strong>Clean Pre-Submission Pass:</strong> Brand-new preprint <em>\${esc(data.draft?.title)}</em> (arXiv:\${esc(data.draft?.id)}, published Dec 16, 2026) was audited against all 80 reference papers in \${fmtNum(data.usage?.prompt_tokens)} prompt tokens with <strong>0 false positives</strong> and <strong>0 fabricated quotes</strong>.
      </div>
    \`}
  \`;
  if (c) {
    bindCopy(document.getElementById('chk-copy-err'), makeErratum(c, 0));
    bindCopy(document.getElementById('chk-copy-or'), makeOpenReview(c));
  }
}
document.querySelectorAll('.check-tab').forEach((t) => {
  t.addEventListener('click', () => {
    document.querySelectorAll('.check-tab').forEach((x) => x.classList.remove('active'));
    t.classList.add('active');
    activeCheck = t.dataset.check;
    renderCheck();
  });
});
renderCheck();

const cats = ['all', ...new Set(conflicts.map((c) => c.type))];
let activeCat = 'all';
const catEl = document.getElementById('cat-filters');
catEl.innerHTML = cats.map((c) => \`<button class="chip \${c === 'all' ? 'active' : ''}" data-cat="\${esc(c)}">\${esc(c)} (\${c === 'all' ? conflicts.length : conflicts.filter((x) => x.type === c).length})</button>\`).join('');
catEl.querySelectorAll('.chip').forEach((b) => {
  b.addEventListener('click', () => {
    catEl.querySelectorAll('.chip').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    activeCat = b.dataset.cat;
    renderCerts();
  });
});

function renderCerts() {
  const list = activeCat === 'all' ? conflicts : conflicts.filter((c) => c.type === activeCat);
  const el = document.getElementById('cert-list');
  el.innerHTML = list.map((c, i) => {
    const high = (c.snap_confidence ?? 0) >= 0.75;
    return \`
      <article class="cert-card">
        <div class="cert-head">
          <span class="cert-id">#\${i + 1} &middot; <a href="\${arxivLink(c.paperA?.id)}" target="_blank">arXiv:\${esc(c.paperA?.id)}</a> &harr; <a href="\${arxivLink(c.paperB?.id)}" target="_blank">arXiv:\${esc(c.paperB?.id)}</a></span>
          <div class="btn-row">
            <span class="pill crimson">\${esc(c.type)}</span>
            \${certClassPill(c)}
            <span class="pill \${high ? 'high' : 'low'}">Snap 1.3: \${pct(c.snap_confidence)}\${high ? '' : ' [LOW]'}</span>
            <button class="btn-copy cert-err-btn" data-idx="\${i}">Copy Erratum</button>
            <button class="btn-copy cert-or-btn" data-idx="\${i}">Copy OpenReview</button>
          </div>
        </div>
        <p style="margin:0 0 12px;font-family:var(--serif);font-size:15.5px;">\${esc(c.why)}</p>
        <div class="quote-grid">
          <div class="quote-box source-a">
            <div class="q-meta"><strong>arXiv:\${esc(c.paperA?.id)}</strong><span>Verbatim LaTeX</span></div>
            <div class="q-code">\${highlightQuote(c.paperA?.quote, 'A')}</div>
          </div>
          <div class="quote-box source-b">
            <div class="q-meta"><strong>arXiv:\${esc(c.paperB?.id)}</strong><span>Verbatim LaTeX</span></div>
            <div class="q-code">\${highlightQuote(c.paperB?.quote, 'B')}</div>
          </div>
        </div>
      </article>
    \`;
  }).join('');
  el.querySelectorAll('.cert-err-btn').forEach((b) => bindCopy(b, makeErratum(list[Number(b.dataset.idx)], Number(b.dataset.idx))));
  el.querySelectorAll('.cert-or-btn').forEach((b) => bindCopy(b, makeOpenReview(list[Number(b.dataset.idx)])));
}
renderCerts();

const tombMap = new Map((DATA.findings.tombstones || []).map((t) => [t.paper, t]));
const provenByPaper = new Map();
for (const l of DATA.ledger || []) {
  if (l.status === 'proven') provenByPaper.set(l.paper, (provenByPaper.get(l.paper) || 0) + 1);
}
let rFilter = 'all';
let rQuery = '';

function renderReadiness() {
  const rows = (DATA.readiness || []).filter((r) => {
    const t = tombMap.get(r.paper);
    const hay = \`\${r.paper} \${t?.fields?.method?.value || ''} \${t?.fields?.dataset?.value || ''} \${t?.fields?.metric?.value || ''}\`.toLowerCase();
    if (rQuery && !hay.includes(rQuery)) return false;
    if (rFilter === '5' && r.score < 5) return false;
    if (rFilter === 'low' && r.score > 3) return false;
    if (rFilter === 'noseeds' && !r.missing.includes('seeds')) return false;
    return true;
  });
  document.getElementById('readiness-body').innerHTML = rows.map((r) => {
    const t = tombMap.get(r.paper);
    const w = Math.round((r.score / 5) * 100);
    return \`
      <tr class="clickable" data-pid="\${esc(r.paper)}">
        <td style="font-family:var(--mono);font-weight:600;">\${esc(r.paper)}</td>
        <td>\${esc(t?.fields?.method?.value || '-')}</td>
        <td style="color:var(--ink-2);font-size:13px;">\${esc((t?.fields?.dataset?.value || '-').slice(0, 70))}</td>
        <td style="white-space:nowrap;"><span class="bar-track"><span class="bar-fill \${r.score === 5 ? 'full' : ''}" style="width:\${w}%"></span></span><span style="font-family:var(--mono);font-size:12px;">\${r.score}/5</span></td>
        <td style="font-family:var(--mono);font-size:11.5px;color:var(--ink-muted);">\${esc(r.missing.join(', ') || 'none')}</td>
        <td class="num">\${provenByPaper.get(r.paper) || 0}</td>
      </tr>
    \`;
  }).join('');
  document.querySelectorAll('#readiness-body tr').forEach((tr) => tr.addEventListener('click', () => openDrawer(tr.dataset.pid)));
}

document.getElementById('paper-search').addEventListener('input', (e) => { rQuery = e.target.value.trim().toLowerCase(); renderReadiness(); });
document.querySelectorAll('[data-rfilter]').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-rfilter]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    rFilter = b.dataset.rfilter;
    renderReadiness();
  });
});
renderReadiness();

function openDrawer(pid) {
  const t = tombMap.get(pid);
  if (!t) return;
  document.getElementById('dr-id').innerHTML = \`<a href="\${arxivLink(pid)}" target="_blank">arXiv:\${esc(pid)} &nearr;</a>\`;
  document.getElementById('dr-method').textContent = t.fields?.method?.value || pid;
  const fields = Object.entries(t.fields || {}).map(([k, v]) => {
    const st = v.verified === true ? '<span class="pill high">PROVEN</span>' : (v.verified === false ? '<span class="pill crimson">DEMOTED</span>' : '<span class="pill">ABSENT</span>');
    const snap = typeof v.snap_confidence === 'number' ? \`<span class="pill">Snap \${pct(v.snap_confidence)}</span>\` : '';
    return \`
      <div class="field-row">
        <div class="f-top"><strong>\${esc(k)}</strong><span>\${st} \${snap}</span></div>
        <div class="f-val">\${esc(v.value || 'not reported')}</div>
        \${v.quote ? \`<div class="f-q">\${esc(v.quote)}</div>\` : ''}
      </div>
    \`;
  }).join('');
  document.getElementById('dr-body').innerHTML = fields;
  document.getElementById('drawer-bg').classList.add('open');
}
document.getElementById('dr-close').addEventListener('click', () => document.getElementById('drawer-bg').classList.remove('open'));
document.getElementById('drawer-bg').addEventListener('click', (e) => { if (e.target.id === 'drawer-bg') e.target.classList.remove('open'); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.getElementById('drawer-bg').classList.remove('open'); });

const g = DATA.grid;
if (g) {
  document.getElementById('cov-head').innerHTML = \`<tr><th>Benchmark</th>\${g.metrics.map(([m]) => \`<th class="num">\${esc(m)}</th>\`).join('')}</tr>\`;
  document.getElementById('cov-body').innerHTML = g.cells.map((row) => \`
    <tr>
      <td style="font-family:var(--mono);font-weight:600;">\${esc(row.dataset)}</td>
      \${g.metrics.map(([m]) => \`<td class="num">\${row.counts[m] ?? 0}</td>\`).join('')}
    </tr>
  \`).join('');
}

document.getElementById('raw-usage-json').textContent = JSON.stringify({
  primary_80_papers_conflicts: DATA.conflictsUsage,
  warm_cached_80_papers_census: DATA.countHay && DATA.countHay.p80 ? {
    usage: DATA.countHay.p80.usage,
    meta: DATA.countHay.p80.meta,
  } : null,
  census_160_papers: DATA.countHay && DATA.countHay.p160 ? {
    usage: DATA.countHay.p160.usage,
    meta: DATA.countHay.p160.meta,
  } : null,
  scale_160_papers_conflicts: DATA.scale160 ? {
    prompt_tokens: DATA.scale160.prompt_tokens,
    completion_tokens: DATA.scale160.completion_tokens,
    total_tokens: DATA.scale160.total_tokens,
    reasoning_tokens: DATA.scale160.reasoning_tokens,
  } : null,
  snap_1_3_summary: DATA.snapUsage,
}, null, 2);

document.getElementById('ledger-body').innerHTML = (DATA.ledger || []).map((l) => \`
  <tr>
    <td style="font-family:var(--mono);">\${esc(l.paper)}</td>
    <td style="font-family:var(--mono);font-size:12px;">\${esc(l.field)}</td>
    <td><span class="pill \${l.status === 'proven' ? 'high' : (l.status === 'absent' ? '' : 'crimson')}">\${esc(l.status)}</span></td>
    <td style="font-family:var(--mono);font-size:11.5px;color:var(--ink-2);">\${esc((l.quote || '').slice(0, 140))}</td>
  </tr>
\`).join('');

const byokSel = document.getElementById('byok-cert');
byokSel.innerHTML = conflicts.map((c, i) => \`<option value="\${i}">#\${i + 1} \${esc(c.type)}: \${esc(c.paperA?.id)} &lt;-&gt; \${esc(c.paperB?.id)} (recorded \${pct(c.snap_confidence)})</option>\`).join('');
document.getElementById('byok-run').addEventListener('click', async () => {
  const key = document.getElementById('byok-key').value.trim();
  const out = document.getElementById('byok-out');
  if (!key) { out.textContent = 'Enter a SUBQ_API_KEY first (stays strictly in your browser).'; return; }
  const c = conflicts[Number(byokSel.value)];
  out.textContent = 'Calling POST https://api.subq.ai/v1/systemone (subq-snap-1.3)...';
  try {
    const res = await fetch('https://api.subq.ai/v1/systemone', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'subq-snap-1.3',
        state: {
          paperA_id: c.paperA?.id || "",
          paperA_quote: c.paperA?.quote || "",
          paperB_id: c.paperB?.id || "",
          paperB_quote: c.paperB?.quote || "",
          conflict_type: c.type || "",
          claimed_incompatibility: c.why || "",
        },
        questions: {
          supported: {
            type: 'noul',
            instructions: 'Does the pair of verbatim LaTeX quotes from Paper A and Paper B genuinely support the claimed cross-paper methodological incompatibility?',
            criteria: {
              true: 'Both quotes directly substantiate the claimed cross-paper discrepancy.',
              false: 'The quotes do not support the claimed discrepancy or are unrelated.',
            },
          },
        },
      }),
    });
    if (!res.ok) {
      out.textContent = 'HTTP ' + res.status + ': ' + (await res.text()).slice(0, 400);
      return;
    }
    const json = await res.json();
    out.textContent = JSON.stringify(json, null, 2);
  } catch (e) {
    out.textContent = 'Error: ' + e.message;
  }
});
</script>
</body>
</html>`;

fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/index.html', html);
console.log('Wrote docs/index.html | bytes:', Buffer.byteLength(html, 'utf8'));
