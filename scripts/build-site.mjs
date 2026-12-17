#!/usr/bin/env node
/**
 * Builds docs/index.html (academic monograph / peer-review proof site)
 * directly from verified artifacts in results/80-papers/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readiness, grid } from '../src/compute.mjs';

const safeJson = (obj) =>
  JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

const dir = 'results/80-papers';
const findings = JSON.parse(fs.readFileSync(path.join(dir, 'findings.json'), 'utf8'));
const ledger = JSON.parse(fs.readFileSync(path.join(dir, 'ledger.json'), 'utf8'));
const usage = JSON.parse(fs.readFileSync(path.join(dir, 'usage.json'), 'utf8'));
const conflictsUsage = JSON.parse(fs.readFileSync(path.join(dir, 'conflicts_usage.json'), 'utf8'));
const snapUsage = JSON.parse(fs.readFileSync(path.join(dir, 'snap_usage.json'), 'utf8'));
const ablation = JSON.parse(fs.readFileSync(path.join(dir, 'ablation_rag.json'), 'utf8'));

const payload = {
  findings,
  ledger,
  readiness: readiness(findings),
  grid: grid(findings),
  usage,
  conflictsUsage,
  snapUsage,
  ablation,
};

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lineage &mdash; Whole-Corpus Methodology Audit on arXiv LaTeX</title>
<meta name="description" content="An interactive research monograph auditing 80 real arXiv LaTeX papers in a single 1.92M-token SubQ Savant 1.4 context window with SubQ Snap 1.3 calibrated entailment.">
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
  body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--sans); font-size: 15px; line-height: 1.6; -webkit-font-smoothing: antialiased; }
  a { color: var(--indigo); text-decoration: none; }
  a:hover { text-decoration: underline; }

  /* Academic Journal Masthead */
  .masthead { border-bottom: 3px double var(--ink); background: var(--bg); padding: 18px 28px 14px; }
  .masthead-inner { max-width: 1220px; margin: 0 auto; display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 12px 24px; }
  .journal-title { font-family: var(--serif); font-size: 20px; font-weight: 700; letter-spacing: 0.04em; color: var(--ink); text-transform: uppercase; }
  .journal-meta { font-family: var(--mono); font-size: 12px; color: var(--ink-muted); display: flex; gap: 16px; flex-wrap: wrap; align-items: center; }
  .journal-meta a.repo-link { color: var(--indigo); font-weight: 600; border-bottom: 1px solid var(--indigo); }

  /* Monograph Two-Column Grid: Sticky Margin Rail + Main Reading Column */
  .page { max-width: 1220px; margin: 0 auto; padding: 40px 28px 96px; display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 52px; align-items: start; }
  .rail { position: sticky; top: 28px; font-size: 13px; }
  .rail-block { border-top: 1px solid var(--rule); padding: 14px 0; }
  .rail-block:first-child { border-top: none; padding-top: 0; }
  .rail-label { font-family: var(--mono); font-size: 11px; color: var(--ink-muted); margin-bottom: 8px; font-weight: 600; letter-spacing: 0.04em; }
  .toc { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 6px; }
  .toc a { color: var(--ink-2); display: block; padding: 3px 0; border-left: 2px solid transparent; padding-left: 10px; transition: color 140ms var(--ease), border-color 140ms var(--ease); }
  .toc a:hover { color: var(--indigo); border-left-color: var(--indigo); text-decoration: none; }
  .meta-kv { display: flex; flex-direction: column; gap: 6px; font-family: var(--mono); font-size: 12px; color: var(--ink-2); }
  .meta-kv span strong { color: var(--ink); font-weight: 600; }

  /* Monograph Title & Abstract */
  .article-head { border-bottom: 1px solid var(--rule); padding-bottom: 32px; margin-bottom: 40px; }
  h1 { font-family: var(--serif); font-size: clamp(34px, 4.2vw, 48px); line-height: 1.1; letter-spacing: -0.025em; margin: 0 0 18px; font-weight: 700; color: var(--ink); max-width: 24ch; }
  .abstract { font-family: var(--serif); font-size: 18px; line-height: 1.55; color: var(--ink-2); margin: 0 0 24px; max-width: 66ch; }
  .byline-bar { display: flex; flex-wrap: wrap; gap: 10px 22px; font-family: var(--mono); font-size: 12.5px; color: var(--ink-muted); padding: 12px 0; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); }
  .byline-bar strong { color: var(--ink); }

  /* Signature Interaction: Peer-Review Red-Pen Exhibit Workbench */
  .exhibit-box { margin-top: 28px; background: var(--surface); border: 1px solid var(--rule-strong); border-radius: 6px; overflow: hidden; }
  .exhibit-tabs { display: grid; grid-template-columns: repeat(4, 1fr); background: var(--surface-tint); border-bottom: 1px solid var(--rule); }
  .ex-tab { appearance: none; background: transparent; border: none; border-right: 1px solid var(--rule); padding: 12px 14px; text-align: left; cursor: pointer; font-family: var(--sans); transition: background-color 140ms var(--ease); }
  .ex-tab:last-child { border-right: none; }
  .ex-tab:hover { background: #eae5dc; }
  .ex-tab.active { background: var(--surface); box-shadow: inset 0 3px 0 var(--indigo); }
  .ex-tab-num { display: block; font-family: var(--mono); font-size: 11px; color: var(--ink-muted); margin-bottom: 2px; }
  .ex-tab-name { display: block; font-size: 13px; font-weight: 600; color: var(--ink); }
  .ex-tab.active .ex-tab-num { color: var(--indigo); font-weight: 600; }
  .exhibit-body { padding: 24px 26px; }
  .ex-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
  .ex-title { font-family: var(--serif); font-size: 22px; font-weight: 700; margin: 0; }
  .ex-verdict { font-family: var(--mono); font-size: 12px; color: var(--indigo); background: var(--indigo-soft); padding: 4px 9px; border-radius: 4px; font-weight: 600; }
  .ex-note { font-size: 14.5px; color: var(--ink-2); margin: 0 0 18px; max-width: 68ch; }
  .redpen-split { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
  .folio { background: var(--bg); border: 1px solid var(--rule); border-radius: 5px; padding: 14px 16px; }
  .folio.conflict { border-color: #e4b4ae; background: #fffbfa; }
  .folio-head { display: flex; justify-content: space-between; font-family: var(--mono); font-size: 11.5px; color: var(--ink-muted); margin-bottom: 8px; }
  .folio-tag { font-weight: 600; color: var(--emerald); }
  .folio.conflict .folio-tag { color: var(--vermilion); }
  .folio code { display: block; font-family: var(--mono); font-size: 12.5px; line-height: 1.5; color: var(--ink); white-space: pre-wrap; word-break: break-word; }
  .folio-foot { margin-top: 10px; padding-top: 8px; border-top: 1px dashed var(--rule); font-size: 12.5px; color: var(--ink-2); }

  /* Sections */
  section.sec { margin-bottom: 56px; scroll-margin-top: 24px; }
  h2 { font-family: var(--serif); font-size: 28px; line-height: 1.2; letter-spacing: -0.02em; margin: 0 0 10px; font-weight: 700; border-bottom: 1px solid var(--rule); padding-bottom: 8px; }
  h2 .sec-num { font-family: var(--mono); font-size: 15px; color: var(--indigo); margin-right: 10px; font-weight: 600; }
  .sec-p { font-size: 15px; color: var(--ink-2); margin: 0 0 22px; max-width: 66ch; }

  /* Figure 1: Controlled Ablation Table & Bars */
  .fig-card { background: var(--surface); border: 1px solid var(--rule); border-radius: 6px; padding: 22px 24px; margin-bottom: 18px; }
  .fig-cap { font-family: var(--serif); font-size: 14px; color: var(--ink-2); margin-top: 14px; border-top: 1px solid var(--rule); padding-top: 12px; }
  .fig-cap strong { color: var(--ink); }
  .ab-row { display: grid; grid-template-columns: 200px 1fr 140px; gap: 14px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--rule); font-size: 13.5px; }
  .ab-row:last-of-type { border-bottom: none; }
  .ab-bars { display: flex; flex-direction: column; gap: 6px; }
  .bar-line { display: flex; align-items: center; gap: 10px; }
  .bar-bg { flex: 1; height: 10px; background: var(--surface-tint); border-radius: 2px; overflow: hidden; }
  .bar-fg { height: 100%; background: var(--indigo); }
  .bar-fg.rag { background: var(--ochre); }
  .bar-fg.miss { background: var(--vermilion); }
  .bar-val { font-family: var(--mono); font-size: 12px; min-width: 112px; text-align: right; color: var(--ink); }
  .legend { display: flex; gap: 20px; flex-wrap: wrap; font-family: var(--mono); font-size: 12px; color: var(--ink-2); margin-bottom: 14px; }
  .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }

  /* Filter Buttons */
  .filters { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 16px; }
  .fbtn { font-family: var(--mono); font-size: 12px; padding: 6px 11px; border: 1px solid var(--rule-strong); background: var(--surface); color: var(--ink-2); border-radius: 4px; cursor: pointer; transition: background-color 140ms var(--ease), color 140ms var(--ease), border-color 140ms var(--ease); }
  .fbtn:hover { border-color: var(--indigo); color: var(--indigo); }
  .fbtn.active { background: var(--indigo); border-color: var(--indigo); color: #ffffff; }

  /* Certificates */
  .cert-list { display: flex; flex-direction: column; gap: 14px; }
  .cert { background: var(--surface); border: 1px solid var(--rule); border-radius: 6px; padding: 18px 20px; }
  .cert-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
  .cert-ids { font-family: var(--mono); font-size: 13.5px; font-weight: 600; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .tag { font-family: var(--mono); font-size: 11px; padding: 2px 7px; border-radius: 3px; font-weight: 600; }
  .t-citation_telephone { background: var(--indigo-soft); color: var(--indigo); }
  .t-baseline_drift, .t-metric_aliasing, .t-split_mismatch { background: var(--ochre-soft); color: var(--ochre); }
  .t-buried_contradiction, .t-incompatible_baseline { background: var(--vermilion-soft); color: var(--vermilion); }
  .chips { display: flex; gap: 6px; flex-wrap: wrap; font-family: var(--mono); font-size: 11px; font-weight: 600; }
  .c-ok { background: var(--emerald-soft); color: var(--emerald); padding: 2px 7px; border-radius: 3px; }
  .c-snap { background: var(--indigo-soft); color: var(--indigo); padding: 2px 7px; border-radius: 3px; }
  .c-low { background: var(--ochre-soft); color: var(--ochre); padding: 2px 7px; border-radius: 3px; }
  .cert-why { margin: 0 0 12px; font-size: 14px; color: var(--ink-2); }

  /* Tables */
  .toolbar { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
  .search { flex: 1; min-width: 220px; background: var(--surface); border: 1px solid var(--rule-strong); color: var(--ink); padding: 8px 12px; border-radius: 4px; font-family: var(--sans); font-size: 14px; }
  .search:focus { outline: 2px solid var(--indigo); outline-offset: 1px; }
  .table-wrap { overflow-x: auto; background: var(--surface); border: 1px solid var(--rule); border-radius: 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  th, td { padding: 9px 13px; text-align: left; border-bottom: 1px solid var(--rule); vertical-align: top; }
  th { font-family: var(--mono); font-size: 11.5px; color: var(--ink-2); background: var(--surface-tint); font-weight: 600; }
  tr.clickable { cursor: pointer; }
  tr.clickable:hover td { background: var(--indigo-soft); }
  .mono { font-family: var(--mono); }
  .muted { color: var(--ink-muted); }
  .sc { font-family: var(--mono); font-weight: 600; padding: 2px 6px; border-radius: 3px; display: inline-block; font-size: 12px; }
  .sc-0, .sc-1, .sc-2 { background: var(--vermilion-soft); color: var(--vermilion); }
  .sc-3 { background: var(--ochre-soft); color: var(--ochre); }
  .sc-4 { background: var(--indigo-soft); color: var(--indigo); }
  .sc-5 { background: var(--emerald-soft); color: var(--emerald); }
  .hm td.cell { text-align: center; font-family: var(--mono); font-weight: 600; border-left: 1px solid var(--rule); }
  .hm td.zero { background: var(--vermilion-soft); color: var(--vermilion); }
  .hm td.low { background: #f2f6fb; color: var(--indigo); }
  .hm td.high { background: #dce6f4; color: var(--indigo); }

  /* Raw Proof & BYOK */
  .json-box { background: #161b22; color: #dbe3ec; font-family: var(--mono); font-size: 12px; padding: 16px; border-radius: 6px; overflow-x: auto; max-height: 380px; white-space: pre; line-height: 1.5; }
  .byok-card { background: var(--surface); border: 1px solid var(--rule-strong); border-radius: 6px; padding: 22px 24px; }
  .byok-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .fld label { display: block; font-family: var(--mono); font-size: 11.5px; color: var(--ink-2); margin-bottom: 5px; font-weight: 600; }
  .fld input, .fld textarea { width: 100%; background: var(--bg); border: 1px solid var(--rule-strong); color: var(--ink); padding: 9px 11px; border-radius: 4px; font-family: var(--mono); font-size: 12.5px; }
  .fld textarea { min-height: 78px; resize: vertical; }
  .btn-row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 14px; }
  .btn { padding: 9px 16px; border-radius: 4px; font-size: 13.5px; font-weight: 600; cursor: pointer; border: 1px solid var(--indigo); transition: background-color 140ms var(--ease); }
  .btn-fill { background: var(--indigo); color: #ffffff; }
  .btn-fill:hover { background: #132846; }
  .btn-ghost { background: var(--surface); color: var(--indigo); }
  .btn-ghost:hover { background: var(--indigo-soft); }
  .byok-out { margin-top: 12px; padding: 12px 14px; border-radius: 4px; background: var(--surface-tint); border: 1px solid var(--rule-strong); font-family: var(--mono); font-size: 12.5px; display: none; }

  /* Drawer */
  .backdrop { position: fixed; inset: 0; background: rgba(22, 27, 34, 0.48); z-index: 50; display: none; }
  .backdrop.open { display: block; }
  .drawer { position: fixed; top: 0; right: 0; bottom: 0; width: min(580px, 100vw); background: var(--surface); border-left: 1px solid var(--rule-strong); z-index: 51; transform: translateX(100%); transition: transform 180ms var(--ease); overflow-y: auto; padding: 24px; }
  .drawer.open { transform: translateX(0); }
  .drawer-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; border-bottom: 1px solid var(--rule); padding-bottom: 14px; margin-bottom: 16px; }
  .frow { background: var(--bg); border: 1px solid var(--rule); border-radius: 5px; padding: 12px 14px; margin-bottom: 10px; }
  .frow-k { display: flex; justify-content: space-between; font-family: var(--mono); font-size: 11.5px; color: var(--ink-muted); margin-bottom: 4px; }
  .frow-v { font-size: 14px; font-weight: 600; margin-bottom: 6px; }
  .frow-q { font-family: var(--mono); font-size: 12px; background: var(--surface); padding: 8px 10px; border-radius: 4px; border-left: 3px solid var(--indigo); word-break: break-word; }
  .frow-q.bad { border-left-color: var(--vermilion); color: var(--vermilion); }

  footer { border-top: 3px double var(--ink); padding: 24px 28px; font-family: var(--mono); font-size: 12px; color: var(--ink-muted); }
  footer .inner { max-width: 1220px; margin: 0 auto; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 10px; }

  @media (max-width: 940px) {
    .page { grid-template-columns: 1fr; gap: 28px; }
    .rail { position: static; }
    .exhibit-tabs { grid-template-columns: repeat(2, 1fr); }
    .redpen-split, .byok-grid { grid-template-columns: 1fr; }
    .ab-row { grid-template-columns: 1fr; gap: 6px; }
  }
  @media (prefers-reduced-motion: reduce) {
    * { transition: none !important; scroll-behavior: auto !important; }
  }
</style>
</head>
<body>
  <header class="masthead">
    <div class="masthead-inner">
      <div class="journal-title">Lineage &middot; Methodology Audit Report</div>
      <div class="journal-meta">
        <span>SubQ Savant 1.4 (1.92M tok/pass)</span>
        <span>SubQ Snap 1.3 (359 calibrated checks)</span>
        <span>80 arXiv LaTeX Papers</span>
        <a class="repo-link" href="https://github.com/Alvinagustus/lineage-audit" target="_blank" rel="noopener">GitHub Repository &rarr;</a>
      </div>
    </div>
  </header>

  <div class="page">
    <aside class="rail" aria-label="Document navigation and metadata">
      <div class="rail-block">
        <div class="rail-label">CONTENTS</div>
        <ul class="toc">
          <li><a href="#exhibits">Peer-Review Exhibits</a></li>
          <li><a href="#ablation">&sect;1 BM25 RAG Ablation</a></li>
          <li><a href="#certificates">&sect;2 11 Verified Certificates</a></li>
          <li><a href="#readiness">&sect;3 80-Paper Readiness</a></li>
          <li><a href="#proof">&sect;4 Telemetry &amp; Ledger</a></li>
          <li><a href="#byok">&sect;5 Live Snap 1.3 BYOK</a></li>
        </ul>
      </div>
      <div class="rail-block">
        <div class="rail-label">AUDIT METADATA</div>
        <div class="meta-kv">
          <span>Corpus: <strong>80 papers</strong></span>
          <span>LaTeX: <strong>7.31M chars</strong></span>
          <span>Pass 1: <strong>1,911,703 tok</strong></span>
          <span>Pass 2: <strong>1,917,734 tok</strong></span>
          <span>Snap 1.3: <strong>3 calls (0 out)</strong></span>
          <span>Proven: <strong>434 verbatim</strong></span>
          <span>Demoted: <strong>29 excluded</strong></span>
        </div>
      </div>
    </aside>

    <main>
      <div class="article-head" id="exhibits">
        <h1>Whole-Corpus Methodology Auditing Across 80 arXiv Papers</h1>
        <p class="abstract">
          Peer review checks one manuscript at a time. Lineage loads the raw LaTeX sources of an entire research subfield into SubQ Savant 1.4 in a single 1.92M-token context window (no chunking, no RAG), mechanically verifies every extracted quote verbatim against disk, and calibrates semantic entailment with SubQ Snap 1.3.
        </p>
        <div class="byline-bar">
          <span>Field: <strong>Efficient &amp; Linear Attention / SSMs</strong></span>
          <span>Verified Certificates: <strong>11 (10 &ge; 75% Snap 1.3)</strong></span>
          <span>BM25 Top-60 Recall: <strong>0 / 10 flagship catches</strong></span>
        </div>

        <div class="exhibit-box" aria-label="Interactive peer-review red-pen exhibit viewer">
          <div class="exhibit-tabs" id="ex-tabs"></div>
          <div class="exhibit-body" id="ex-body"></div>
        </div>
      </div>

      <section id="ablation" class="sec">
        <h2><span class="sec-num">&sect;1</span>Controlled Ablation: Whole-Corpus vs. BM25 Chunk RAG</h2>
        <p class="sec-p">
          We evaluated the exact same <code>subq-savant-1.4</code> model, same 80 real arXiv LaTeX papers, same conflict/drift prompt, and same verbatim + SubQ Snap 1.3 verifier. Only the context changed: 1,917,734 tokens of full LaTeX versus top-60 Okapi BM25 chunks (40,686 tokens across 4,049 total chunks).
        </p>
        <div class="fig-card">
          <div class="legend">
            <span><i style="background:var(--indigo)"></i>Whole-Corpus Savant 1.4 (1.92M tok)</span>
            <span><i style="background:var(--ochre)"></i>BM25 Top-60 Chunk RAG (40.7K tok)</span>
          </div>
          <div id="ablation-bars"></div>
          <div class="fig-cap">
            <strong>Figure 1.</strong> BM25 top-60 retrieval touches only <strong>24 of 80 papers</strong> (leaving 70% of the corpus unseen) and misses <strong>10 / 10</strong> of the flagship whole-corpus catches.
            <button class="fbtn" id="toggle-rag" style="margin-left:8px">Show BM25 RAG arm outputs</button>
          </div>
        </div>
        <div id="rag-list" style="display:none;margin-top:12px"></div>
      </section>

      <section id="certificates" class="sec">
        <h2><span class="sec-num">&sect;2</span>Verified Conflict, Baseline-Drift &amp; Citation-Telephone Certificates</h2>
        <p class="sec-p">
          Every certificate links directly to both arXiv papers, displays exact verbatim LaTeX quotes verified on disk, and reports SubQ Snap 1.3 calibrated semantic entailment (flagging any score &lt; 75% in ochre as low confidence).
        </p>
        <div class="filters" id="cert-filters"></div>
        <div class="cert-list" id="cert-list"></div>
      </section>

      <section id="readiness" class="sec">
        <h2><span class="sec-num">&sect;3</span>80-Paper Replication Readiness &amp; Benchmark Coverage</h2>
        <p class="sec-p" id="readiness-summary"></p>
        <div class="toolbar">
          <input class="search" id="paper-search" type="search" placeholder="Search 80 papers by arXiv ID, method, dataset, or metric...">
          <div class="filters" id="score-filters" style="margin:0"></div>
        </div>
        <div class="table-wrap" style="margin-bottom:26px">
          <table>
            <thead><tr><th style="width:110px">Paper</th><th>Method</th><th style="width:80px">Score</th><th style="width:200px">Missing (verified)</th></tr></thead>
            <tbody id="readiness-body"></tbody>
          </table>
        </div>

        <h3 style="font-family:var(--serif);font-size:20px;margin:0 0 8px">Table 1. Benchmark Reproducibility &amp; Efficiency Coverage</h3>
        <p class="sec-p" style="margin-bottom:12px">Strict quote-verified counts per benchmark (zeros highlighted in vermilion).</p>
        <div class="table-wrap"><table class="hm" id="heatmap-table"></table></div>
      </section>

      <section id="proof" class="sec">
        <h2><span class="sec-num">&sect;4</span>Raw API Telemetry &amp; 568-Row Verification Ledger</h2>
        <p class="sec-p">
          Inspect unmodified SubQ Savant 1.4 and SubQ Snap 1.3 usage JSONs alongside every proven and demoted row in the mechanical verification ledger.
        </p>
        <div class="filters" id="proof-filters"></div>
        <div id="proof-panel"></div>
      </section>

      <section id="byok" class="sec">
        <h2><span class="sec-num">&sect;5</span>Live BYOK SubQ Snap 1.3 Entailment Check</h2>
        <p class="sec-p">
          Verify any pair of quotes directly against <code>https://api.subq.ai/v1/systemone</code> using your own <code>SUBQ_API_KEY</code> (client-side only, never stored), or copy the reproducible CLI command for any arXiv subfield.
        </p>
        <div class="byok-card">
          <div class="byok-grid">
            <div class="fld" style="grid-column:1 / -1">
              <label for="byok-key">SUBQ_API_KEY (browser-only)</label>
              <input id="byok-key" type="password" placeholder="sk-proj-...">
            </div>
            <div class="fld">
              <label for="byok-qa">Quote A (Source Paper Verbatim)</label>
              <textarea id="byok-qa">In this work, we consider a data-dependent gating mechanism for linear attention.</textarea>
            </div>
            <div class="fld">
              <label for="byok-qb">Quote B (Citing Paper Verbatim)</label>
              <textarea id="byok-qb">GLA introduces data-independent gating and a hardware-efficient training algorithm.</textarea>
            </div>
            <div class="fld" style="grid-column:1 / -1">
              <label for="byok-claim">Claimed Methodological Discrepancy</label>
              <input id="byok-claim" type="text" value="Paper B mischaracterizes Paper A's data-dependent gating as data-independent gating.">
            </div>
          </div>
          <div class="btn-row">
            <button class="btn btn-fill" id="byok-run">Run Live Snap 1.3 Check</button>
            <button class="btn btn-ghost" id="copy-cli">Copy CLI Command for Any arXiv Subfield</button>
          </div>
          <div class="byok-out" id="byok-out"></div>
        </div>
      </section>
    </main>
  </div>

  <footer>
    <div class="inner">
      <span>Lineage &middot; MIT License &middot; SubQ Savant 1.4 + SubQ Snap 1.3</span>
      <a href="https://github.com/Alvinagustus/lineage-audit" target="_blank" rel="noopener">github.com/Alvinagustus/lineage-audit</a>
    </div>
  </footer>

  <div class="backdrop" id="backdrop"></div>
  <aside class="drawer" id="drawer" aria-hidden="true">
    <div class="drawer-head">
      <div>
        <div class="mono" id="d-id" style="font-size:13px;margin-bottom:4px"></div>
        <h3 id="d-method" style="margin:0;font-size:18px;font-family:var(--serif)"></h3>
      </div>
      <button class="fbtn" id="d-close">Close</button>
    </div>
    <div id="d-body"></div>
  </aside>

<script id="site-data" type="application/json">${safeJson(payload)}</script>
<script>
const D = JSON.parse(document.getElementById('site-data').textContent);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tombMap = new Map(D.findings.tombstones.map((t) => [t.paper, t]));

// 0. Interactive Peer-Review Red-Pen Exhibits
const EXHIBITS = [
  {
    num: 'EXHIBIT I',
    short: 'GLA Gating Flip',
    title: 'Citation Telephone: GLA Gating Mechanism Inverted',
    snap: '99.8%',
    note: 'LASP cites Gated Linear Attention (GLA) as introducing data-independent gating, directly inverting GLA\u2019s stated contribution. Missed by BM25 Top-60 RAG.',
    aId: '2312.06635', aLbl: 'GLA (Source Paper)', aQuote: 'In this work, we consider a data-dependent gating mechanism for linear attention.', aNote: 'States data-dependent gating explicitly.',
    bId: '2404.02882', bLbl: 'LASP (Citing Paper)', bQuote: 'GLA~\\\\citep{yang2023gated} introduces data-independent gating and a hardware-efficient training algorithm.', bNote: 'Red-pen flag: flips mechanism to data-independent.',
  },
  {
    num: 'EXHIBIT II',
    short: 'Mamba Selectivity',
    title: 'Citation Telephone: Mamba Selective Matrices Misquoted',
    snap: '99.1%',
    note: 'A later paper describes Mamba as making A, B, and C linearly input-dependent, whereas Mamba\u2019s own formulation makes \u0394, B, and C selective while keeping A fixed. Missed by BM25 RAG.',
    aId: '2312.00752', aLbl: 'Mamba (Source Paper)', aQuote: 'The main difference is simply making several parameters $\\\\dt, \\\\B, \\\\C$ functions of the input', aNote: 'Selectivity enters via \u0394, B, C (not A).',
    bId: '2402.01771', bLbl: 'Later Paper', bQuote: 'The fundamental innovation of the Mamba architecture is to make the $A$, $B$, and $C$ matrices of the SSM linearly input-dependent.', bNote: 'Red-pen flag: misattributes selectivity to A.',
  },
  {
    num: 'EXHIBIT III',
    short: 'Swin-B 28.3M vs 88M',
    title: 'Incompatible Baseline: 28.3M Swin-T Mislabeled as 88M Swin-B',
    snap: '99.4%',
    note: 'HSMLA compares against a "Swin Transformer-B" row with 28.3M parameters (82.0% Top-1), matching Swin-T rather than standard Swin-B (88M, 83.5%). Missed by BM25 RAG.',
    aId: '2501.16182', aLbl: 'Standard Swin-B Table', aQuote: 'Swin-B~\\\\cite{liu2021swin}   & 88 & 15.4 &  83.5', aNote: 'Standard Swin-B: 88M params, 83.5% Top-1.',
    bId: '2608.07616', bLbl: 'HSMLA Comparison Table', bQuote: 'Swin Transformer-B~\\\\cite{swin} & 28.3 & $82.0 \\\\pm 0.3$ & $45.2 \\\\pm 2.1$ & $1.0\\\\times$', bNote: 'Red-pen flag: 28.3M params (-1.5 pts vs Swin-B).',
  },
  {
    num: 'EXHIBIT IV',
    short: 'CHELA / S4 Row Paste',
    title: 'Baseline Drift: S4 Updated LRA Row Pasted into DSS',
    snap: '98.0%',
    note: 'CHELA\u2019s DSS row in the Long Range Arena table lists 59.60, 86.82, 90.90, 88.65, 94.20, 86.09 right after DSS\u2019s first column \u2014 an exact copy of S4\u2019s updated scores. Missed by BM25 RAG.',
    aId: '2111.00396', aLbl: 'S4 (Updated LRA Table)', aQuote: 'The results reported in \\\\cref{tab:lra} have been updated to results from the papers \\\\citep{gu2022s4d,gu2022hippo}.', aNote: 'Source of updated S4 LRA scores.',
    bId: '2406.08128', bLbl: 'CHELA (DSS Table Row)', bQuote: 'DSS \\\\citep{gupta2022diagonal} & 57.60 & 59.60 & 86.82', bNote: 'Red-pen flag: S4 scores pasted into DSS row.',
  },
];
let activeEx = 0;
function renderExhibit() {
  document.getElementById('ex-tabs').innerHTML = EXHIBITS.map((ex, i) =>
    '<button class="ex-tab ' + (i === activeEx ? 'active' : '') + '" data-i="' + i + '">' +
    '<span class="ex-tab-num">' + ex.num + ' &middot; ' + ex.snap + '</span>' +
    '<span class="ex-tab-name">' + esc(ex.short) + '</span></button>'
  ).join('');
  document.querySelectorAll('.ex-tab').forEach((b) => b.onclick = () => { activeEx = Number(b.dataset.i); renderExhibit(); });
  const ex = EXHIBITS[activeEx];
  document.getElementById('ex-body').innerHTML =
    '<div class="ex-head"><h3 class="ex-title">' + esc(ex.title) + '</h3><span class="ex-verdict">Verbatim Verified &middot; Snap 1.3: ' + ex.snap + '</span></div>' +
    '<p class="ex-note">' + esc(ex.note) + '</p>' +
    '<div class="redpen-split">' +
      '<div class="folio"><div class="folio-head"><span><a href="https://arxiv.org/abs/' + ex.aId + '" target="_blank" rel="noopener">arXiv:' + ex.aId + ' &#8599;</a> &middot; ' + esc(ex.aLbl) + '</span><span class="folio-tag">SOURCE</span></div>' +
      '<code>' + esc(ex.aQuote) + '</code><div class="folio-foot">' + esc(ex.aNote) + '</div></div>' +
      '<div class="folio conflict"><div class="folio-head"><span><a href="https://arxiv.org/abs/' + ex.bId + '" target="_blank" rel="noopener">arXiv:' + ex.bId + ' &#8599;</a> &middot; ' + esc(ex.bLbl) + '</span><span class="folio-tag">DISCREPANCY</span></div>' +
      '<code>' + esc(ex.bQuote) + '</code><div class="folio-foot">' + esc(ex.bNote) + '</div></div>' +
    '</div>';
}
renderExhibit();

// 1. Ablation Figure
const w = D.ablation.whole_corpus_arm, r = D.ablation.rag_arm;
const abRows = [
  ['Papers visible in context', 100, '80 / 80 (100%)', Math.round((r.papers_touched / 80) * 100), r.papers_touched + ' / 80 (30%)', 'rag'],
  ['Flagship catches recalled', 100, '10 / 10 (100%)', 1, '0 / 10 (missed)', 'miss'],
  ['High-conf conflicts (\u226575%)', Math.round((w.snap_high_conf / 11) * 100), w.snap_high_conf + ' / ' + w.verified_conflicts + ' (+67%)', Math.round((r.snap_high_conf / 11) * 100), r.snap_high_conf + ' / ' + r.verified_conflicts, 'rag'],
  ['Avg Snap 1.3 entailment', Math.round(w.snap_avg_conf * 100), (w.snap_avg_conf * 100).toFixed(1) + '%', Math.round(r.snap_avg_conf * 100), (r.snap_avg_conf * 100).toFixed(1) + '%', 'rag'],
];
document.getElementById('ablation-bars').innerHTML = abRows.map(([lbl, p1, v1, p2, v2, cls2]) =>
  '<div class="ab-row"><strong>' + esc(lbl) + '</strong><div class="ab-bars">' +
    '<div class="bar-line"><div class="bar-bg"><div class="bar-fg" style="width:' + p1 + '%"></div></div><span class="bar-val">' + esc(v1) + '</span></div>' +
    '<div class="bar-line"><div class="bar-bg"><div class="bar-fg ' + cls2 + '" style="width:' + p2 + '%"></div></div><span class="bar-val">' + esc(v2) + '</span></div>' +
  '</div><span class="mono muted" style="font-size:11.5px;text-align:right">Whole vs. BM25</span></div>'
).join('');

document.getElementById('toggle-rag').onclick = () => {
  const el = document.getElementById('rag-list');
  const open = el.style.display === 'block';
  el.style.display = open ? 'none' : 'block';
  if (!open && !el.innerHTML) {
    el.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Type</th><th>Paper Pair</th><th>Snap 1.3</th><th>Summary</th></tr></thead><tbody>' +
      r.conflicts.map((c) => '<tr><td class="mono">' + esc(c.type) + '</td><td class="mono">' + esc(c.paperA.id) + ' &#8596; ' + esc(c.paperB.id) + '</td><td class="mono">' + ((c.snap_confidence || 0) * 100).toFixed(1) + '%</td><td>' + esc(c.why) + '</td></tr>').join('') +
      '</tbody></table></div>';
  }
};

// 2. Certificates
let certType = 'all';
const types = ['all', ...new Set(D.findings.conflicts.map((c) => c.type))];
function renderCerts() {
  document.getElementById('cert-filters').innerHTML = types.map((t) => {
    const n = t === 'all' ? D.findings.conflicts.length : D.findings.conflicts.filter((c) => c.type === t).length;
    return '<button class="fbtn ' + (certType === t ? 'active' : '') + '" data-t="' + esc(t) + '">' + esc(t.replace(/_/g, ' ')) + ' (' + n + ')</button>';
  }).join('');
  document.querySelectorAll('#cert-filters .fbtn').forEach((b) => b.onclick = () => { certType = b.dataset.t; renderCerts(); });
  const list = certType === 'all' ? D.findings.conflicts : D.findings.conflicts.filter((c) => c.type === certType);
  document.getElementById('cert-list').innerHTML = list.map((c) => {
    const low = typeof c.snap_confidence === 'number' && c.snap_confidence < (D.snapUsage.threshold || 0.75);
    return '<article class="cert"><div class="cert-top"><div class="cert-ids">' +
      '<span class="tag t-' + esc(c.type) + '">' + esc(c.type.replace(/_/g, ' ')) + '</span>' +
      '<a href="https://arxiv.org/abs/' + esc(c.paperA.id) + '" target="_blank" rel="noopener">arXiv:' + esc(c.paperA.id) + '</a> &#8596; ' +
      '<a href="https://arxiv.org/abs/' + esc(c.paperB.id) + '" target="_blank" rel="noopener">arXiv:' + esc(c.paperB.id) + '</a>' +
      '</div><div class="chips"><span class="c-ok">Verbatim verified</span>' +
      (typeof c.snap_confidence === 'number' ? '<span class="' + (low ? 'c-low' : 'c-snap') + '">Snap 1.3: ' + (c.snap_confidence * 100).toFixed(1) + '%' + (low ? ' &middot; Low conf' : '') + '</span>' : '') +
      '</div></div><p class="cert-why">' + esc(c.why) + '</p><div class="redpen-split">' +
      '<div class="folio"><div class="folio-head"><span>Side A &middot; arXiv:' + esc(c.paperA.id) + '</span></div><code>' + esc(c.paperA.quote) + '</code></div>' +
      '<div class="folio conflict"><div class="folio-head"><span>Side B &middot; arXiv:' + esc(c.paperB.id) + '</span></div><code>' + esc(c.paperB.quote) + '</code></div>' +
      '</div></article>';
  }).join('');
}
renderCerts();

// 3. Readiness & Heatmap
const missSeeds = D.readiness.filter((x) => x.missing.includes('seeds')).length;
const missCode = D.readiness.filter((x) => x.missing.includes('code')).length;
const perf5 = D.readiness.filter((x) => x.score === 5).length;
document.getElementById('readiness-summary').innerHTML =
  'Across <strong>80 real arXiv papers</strong>: <strong>' + missSeeds + '</strong> omit verified seeds, <strong>' + missCode +
  '</strong> omit a verified code link, and only <strong>' + perf5 + '</strong> score 5/5. Click any paper to open its quote &amp; Snap 1.3 provenance drawer.';

let sFilter = 'all', sQuery = '';
const sOpts = [['all', 'All (80)'], ['2', '2/5'], ['3', '3/5'], ['4', '4/5'], ['5', '5/5'], ['no-seeds', 'No seeds'], ['no-code', 'No code']];
function renderReadiness() {
  document.getElementById('score-filters').innerHTML = sOpts.map(([k, l]) =>
    '<button class="fbtn ' + (sFilter === k ? 'active' : '') + '" data-k="' + k + '">' + l + '</button>'
  ).join('');
  document.querySelectorAll('#score-filters .fbtn').forEach((b) => b.onclick = () => { sFilter = b.dataset.k; renderReadiness(); });
  const q = sQuery.trim().toLowerCase();
  const rows = D.readiness.filter((r) => {
    if (sFilter === 'no-seeds' && !r.missing.includes('seeds')) return false;
    if (sFilter === 'no-code' && !r.missing.includes('code')) return false;
    if (/^[0-5]$/.test(sFilter) && String(r.score) !== sFilter) return false;
    if (q) {
      const t = tombMap.get(r.paper);
      const hay = (r.paper + ' ' + r.method + ' ' + (t?.fields?.dataset?.value || '') + ' ' + (t?.fields?.metric?.value || '')).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  document.getElementById('readiness-body').innerHTML = rows.map((r) =>
    '<tr class="clickable" data-p="' + esc(r.paper) + '"><td class="mono"><a href="https://arxiv.org/abs/' + esc(r.paper) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">' + esc(r.paper) + '</a></td>' +
    '<td>' + esc(r.method) + '</td><td><span class="sc sc-' + r.score + '">' + r.score + '/5</span></td>' +
    '<td class="mono muted">' + esc(r.missing.join(', ') || '\u2014') + '</td></tr>'
  ).join('');
  document.querySelectorAll('#readiness-body tr.clickable').forEach((tr) => tr.onclick = () => openDrawer(tr.dataset.p));
}
document.getElementById('paper-search').oninput = (e) => { sQuery = e.target.value; renderReadiness(); };
renderReadiness();

const hm = document.getElementById('heatmap-table');
let hmHtml = '<thead><tr><th>Benchmark</th>' + D.grid.metrics.map(([m]) => '<th style="text-align:center">' + esc(m) + '</th>').join('') + '</tr></thead><tbody>';
for (const row of D.grid.cells) {
  hmHtml += '<tr><td class="mono"><strong>' + esc(row.dataset) + '</strong></td>';
  for (const [m] of D.grid.metrics) {
    const v = row.counts[m] || 0;
    const cls = m === 'papers' ? '' : v === 0 ? 'zero' : v <= 2 ? 'low' : 'high';
    hmHtml += '<td class="cell ' + cls + '">' + v + '</td>';
  }
  hmHtml += '</tr>';
}
hm.innerHTML = hmHtml + '</tbody>';

// 4. Proof & Ledger
let proofTab = 'demoted';
const proofOpts = [
  ['demoted', 'Demoted (' + D.ledger.filter((x) => x.status === 'unproven' || x.status === 'unknown_paper').length + ')'],
  ['proven', 'Proven (' + D.ledger.filter((x) => x.status === 'proven').length + ')'],
  ['usage', 'usage.json'],
  ['conflicts_usage', 'conflicts_usage.json'],
  ['snap_usage', 'snap_usage.json'],
  ['ablation', 'ablation_rag.json'],
];
function renderProof() {
  document.getElementById('proof-filters').innerHTML = proofOpts.map(([k, l]) =>
    '<button class="fbtn ' + (proofTab === k ? 'active' : '') + '" data-k="' + k + '">' + l + '</button>'
  ).join('');
  document.querySelectorAll('#proof-filters .fbtn').forEach((b) => b.onclick = () => { proofTab = b.dataset.k; renderProof(); });
  const panel = document.getElementById('proof-panel');
  if (proofTab === 'demoted' || proofTab === 'proven') {
    const list = D.ledger.filter((x) => proofTab === 'demoted' ? (x.status === 'unproven' || x.status === 'unknown_paper') : x.status === 'proven');
    const slice = list.slice(0, 120);
    panel.innerHTML = '<div class="table-wrap"><table><thead><tr><th style="width:110px">Paper</th><th style="width:155px">Field</th><th style="width:90px">Status</th><th>Quote</th></tr></thead><tbody>' +
      slice.map((l) => '<tr><td class="mono">' + esc(l.paper) + '</td><td class="mono muted">' + esc(l.field) + '</td><td class="mono">' + esc(l.status) + '</td><td class="mono" style="font-size:12px">' + esc(l.quote || l.value || '\u2014') + '</td></tr>').join('') +
      (list.length > 120 ? '<tr><td colspan="4" class="mono muted">Showing first 120 of ' + list.length + ' rows (full ledger in results/80-papers/ledger.json).</td></tr>' : '') +
      '</tbody></table></div>';
  } else {
    const map = { usage: D.usage, conflicts_usage: D.conflictsUsage, snap_usage: D.snapUsage, ablation: D.ablation };
    panel.innerHTML = '<div class="json-box">' + esc(JSON.stringify(map[proofTab], null, 2)) + '</div>';
  }
}
renderProof();

// 5. Drawer
const drawer = document.getElementById('drawer'), backdrop = document.getElementById('backdrop');
function openDrawer(id) {
  const t = tombMap.get(id);
  if (!t) return;
  document.getElementById('d-id').innerHTML = '<a href="https://arxiv.org/abs/' + esc(id) + '" target="_blank" rel="noopener">arXiv:' + esc(id) + ' &#8599;</a>';
  document.getElementById('d-method').textContent = t.fields?.method?.value || id;
  let out = '';
  for (const [k, v] of Object.entries(t.fields || {})) {
    const snap = typeof v.snap_confidence === 'number' ? ' &middot; Snap ' + (v.snap_confidence * 100).toFixed(0) + '%' : '';
    const st = v.verified === false ? 'DEMOTED' : v.quote ? 'VERIFIED' + snap : 'ABSENT';
    out += '<div class="frow"><div class="frow-k"><span>' + esc(k) + (v.section ? ' &middot; ' + esc(v.section) : '') + '</span><strong>' + st + '</strong></div>' +
      '<div class="frow-v">' + esc(v.value || 'not reported') + '</div>' +
      (v.quote ? '<div class="frow-q ' + (v.verified === false ? 'bad' : '') + '">' + esc(v.quote) + '</div>' : '') + '</div>';
  }
  document.getElementById('d-body').innerHTML = out;
  drawer.classList.add('open'); backdrop.classList.add('open');
}
const closeD = () => { drawer.classList.remove('open'); backdrop.classList.remove('open'); };
document.getElementById('d-close').onclick = closeD;
backdrop.onclick = closeD;
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeD(); });

// 6. Live BYOK Snap 1.3
document.getElementById('byok-run').onclick = async () => {
  const key = document.getElementById('byok-key').value.trim();
  const qa = document.getElementById('byok-qa').value.trim();
  const qb = document.getElementById('byok-qb').value.trim();
  const claim = document.getElementById('byok-claim').value.trim();
  const out = document.getElementById('byok-out');
  out.style.display = 'block';
  if (!key) { out.textContent = 'Enter a SUBQ_API_KEY above to run a live SubQ Snap 1.3 check.'; return; }
  out.textContent = 'Calling https://api.subq.ai/v1/systemone (subq-snap-1.3)...';
  try {
    const res = await fetch('https://api.subq.ai/v1/systemone', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'subq-snap-1.3',
        state: 'Quote A: ' + qa + '\\nQuote B: ' + qb + '\\nClaimed conflict: ' + claim,
        questions: {
          substantiates_conflict: {
            type: 'noul',
            instructions: 'Do Quote A and Quote B genuinely substantiate the claimed methodological conflict or citation telephone?',
            criteria: { true: 'Quotes directly support the claim', false: 'Quotes do not support the claim or are unrelated' },
          },
        },
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'HTTP ' + res.status);
    const p = data.answers?.substantiates_conflict?.noul;
    out.textContent = 'SubQ Snap 1.3 calibrated probability: ' + (p * 100).toFixed(2) + '% | usage: ' + JSON.stringify(data.usage);
  } catch (e) {
    out.textContent = 'Error (note: browser CORS may block direct calls; run via CLI with node bin/lineage.mjs snap): ' + e.message;
  }
};
document.getElementById('copy-cli').onclick = () => {
  const cmd = 'node scripts/fetch-corpus.mjs --query "speculative decoding" --limit 40 --out corpus-sd && node bin/lineage.mjs audit corpus-sd --out out-sd && node bin/lineage.mjs snap out-sd/findings.json --out out-sd';
  navigator.clipboard?.writeText(cmd);
  const out = document.getElementById('byok-out');
  out.style.display = 'block';
  out.textContent = 'Copied CLI command: ' + cmd;
};
</script>
</body>
</html>`;

fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/index.html', html, 'utf8');
console.log('Built academic monograph docs/index.html (' + Math.round(Buffer.byteLength(html) / 1024) + ' KB)');
