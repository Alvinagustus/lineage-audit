#!/usr/bin/env node
/**
 * Builds docs/index.html (GitHub Pages proof site) directly from real artifacts in results/80-papers/.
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
<title>Lineage â€” Whole-Corpus Methodology Audit on SubQ Savant 1.4 &amp; Snap 1.3</title>
<meta name="description" content="Audit 80 real arXiv LaTeX papers in one 1.92M-token SubQ Savant 1.4 context window, verified verbatim and calibrated with SubQ Snap 1.3.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&family=Newsreader:opsz,wght@6..72,500;6..72,600;6..72,700&display=swap" rel="stylesheet">
<style>
  :root {
    --bg-primary: #f7f5f0;
    --bg-surface: #ffffff;
    --bg-tint: #efece4;
    --bg-ink: #13191e;
    --ink-primary: #14191f;
    --ink-secondary: #4a5562;
    --ink-muted: #64707d;
    --border-subtle: #dcd6c8;
    --border-strong: #c5bdb0;
    --accent: #0f5c43;
    --accent-soft: #e6f2ed;
    --accent-ink: #ffffff;
    --crimson: #b42318;
    --crimson-soft: #fdece9;
    --amber: #a15207;
    --amber-soft: #fef4e6;
    --cobalt: #1d4ed8;
    --cobalt-soft: #eaf1ff;
    --serif: "Newsreader", Georgia, "Times New Roman", serif;
    --sans: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    --mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    --ease: cubic-bezier(0.22, 1, 0.36, 1);
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body { margin: 0; background: var(--bg-primary); color: var(--ink-primary); font-family: var(--sans); font-size: 15px; line-height: 1.55; -webkit-font-smoothing: antialiased; }
  a { color: var(--accent); text-decoration: none; }
  a:hover { text-decoration: underline; }
  .container { max-width: 1180px; margin: 0 auto; padding: 0 24px; }

  .spec-strip { background: var(--bg-ink); color: #dce3ea; font-family: var(--mono); font-size: 12px; padding: 9px 24px; border-bottom: 1px solid #26313b; }
  .spec-strip__inner { max-width: 1180px; margin: 0 auto; display: flex; flex-wrap: wrap; gap: 10px 24px; justify-content: space-between; }
  .spec-strip strong { color: #7ee787; font-weight: 500; }

  .site-header { position: sticky; top: 0; z-index: 20; background: rgba(247, 245, 240, 0.94); backdrop-filter: blur(8px); border-bottom: 1px solid var(--border-subtle); }
  .header-inner { display: flex; align-items: center; justify-content: space-between; height: 60px; gap: 16px; }
  .brand { font-family: var(--serif); font-size: 22px; font-weight: 700; color: var(--ink-primary); letter-spacing: -0.02em; display: flex; align-items: center; gap: 10px; }
  .brand:hover { text-decoration: none; }
  .brand-mark { width: 12px; height: 12px; background: var(--accent); display: inline-block; }
  nav.top-nav { display: flex; align-items: center; gap: 20px; font-size: 14px; font-weight: 500; }
  nav.top-nav a { color: var(--ink-secondary); }
  nav.top-nav a:hover { color: var(--ink-primary); text-decoration: none; }
  nav.top-nav a.nav-btn { background: var(--ink-primary); color: #fff; padding: 7px 14px; border-radius: 6px; font-size: 13px; }
  nav.top-nav a.nav-btn:hover { background: var(--accent); }

  .hero { padding: 64px 0 56px; border-bottom: 1px solid var(--border-subtle); }
  .hero-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.95fr); gap: 40px; align-items: start; }
  h1 { font-family: var(--serif); font-size: clamp(38px, 4.8vw, 56px); line-height: 1.06; letter-spacing: -0.03em; margin: 0 0 18px; font-weight: 600; color: var(--ink-primary); }
  .hero-lead { font-size: 17px; line-height: 1.55; color: var(--ink-secondary); margin: 0 0 26px; max-width: 56ch; }
  .actions { display: flex; gap: 12px; flex-wrap: wrap; }
  .btn { display: inline-flex; align-items: center; gap: 8px; padding: 11px 18px; border-radius: 7px; font-size: 14px; font-weight: 600; border: 1px solid transparent; cursor: pointer; transition: transform 160ms var(--ease), background-color 160ms var(--ease), border-color 160ms var(--ease); }
  .btn:active { transform: translateY(1px); }
  .btn-primary { background: var(--accent); color: var(--accent-ink); }
  .btn-primary:hover { background: #0a4632; text-decoration: none; }
  .btn-outline { background: var(--bg-surface); color: var(--ink-primary); border-color: var(--border-strong); }
  .btn-outline:hover { border-color: var(--ink-primary); text-decoration: none; }

  .specimen { background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 22px 24px; }
  .specimen-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; border-bottom: 1px solid var(--border-subtle); padding-bottom: 12px; margin-bottom: 14px; }
  .specimen-title { font-family: var(--mono); font-size: 13px; font-weight: 600; color: var(--ink-primary); }
  .specimen-score { font-family: var(--mono); font-size: 12px; font-weight: 600; color: var(--accent); background: var(--accent-soft); padding: 3px 8px; border-radius: 4px; }
  .specimen-why { font-size: 14px; color: var(--ink-secondary); margin: 0 0 14px; }
  .specimen-q { background: var(--bg-primary); border: 1px solid var(--border-subtle); border-left: 3px solid var(--accent); border-radius: 6px; padding: 10px 12px; margin-bottom: 10px; font-family: var(--mono); font-size: 12.5px; line-height: 1.45; color: var(--ink-primary); }
  .specimen-q.b { border-left-color: var(--crimson); margin-bottom: 0; }
  .specimen-q span { display: block; font-size: 11px; color: var(--ink-muted); margin-bottom: 4px; }

  .band { padding: 64px 0; border-bottom: 1px solid var(--border-subtle); scroll-margin-top: 64px; }
  .band--tint { background: var(--bg-tint); }
  .band--white { background: var(--bg-surface); }
  .band--ink { background: var(--bg-ink); color: #e6edf3; border-bottom-color: #24303c; }
  .band--ink .sec-sub { color: #9fb0c2; }
  .band--ink a { color: #7ee787; }
  h2 { font-family: var(--serif); font-size: clamp(28px, 3.2vw, 38px); line-height: 1.12; letter-spacing: -0.025em; margin: 0 0 10px; font-weight: 600; }
  .sec-sub { font-size: 15px; color: var(--ink-secondary); margin: 0 0 28px; max-width: 65ch; }

  .ablation-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; margin-bottom: 24px; }
  .arm { background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 24px; }
  .arm.winner { border-color: var(--accent); box-shadow: inset 0 3px 0 var(--accent); }
  .arm h3 { margin: 0 0 6px; font-size: 18px; font-weight: 700; }
  .arm-meta { font-family: var(--mono); font-size: 12.5px; color: var(--ink-muted); margin-bottom: 18px; }
  .metric-row { display: grid; grid-template-columns: 1fr auto; gap: 8px; padding: 9px 0; border-top: 1px solid var(--border-subtle); font-size: 14px; }
  .metric-row strong { font-family: var(--mono); font-size: 15px; }
  .bar-track { height: 8px; background: var(--bg-tint); border-radius: 99px; overflow: hidden; grid-column: 1 / -1; }
  .bar-fill { height: 100%; background: var(--accent); border-radius: 99px; }
  .bar-fill.rag { background: var(--amber); }
  .callout-proof { background: var(--bg-ink); color: #e6edf3; border-radius: 10px; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; }
  .callout-proof strong { color: #7ee787; font-family: var(--mono); }
  .caught4k-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-top: 24px; }
  .c4k { background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 18px 20px; }
  .c4k-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; font-family: var(--mono); font-size: 12px; }
  .c4k h3 { margin: 0 0 6px; font-size: 16px; font-weight: 700; }
  .c4k-diff { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-family: var(--mono); font-size: 12px; margin: 10px 0 8px; }
  .c4k-a { background: var(--accent-soft); color: var(--accent); padding: 3px 8px; border-radius: 4px; }
  .c4k-b { background: var(--crimson-soft); color: var(--crimson); padding: 3px 8px; border-radius: 4px; }
  .c4k p { margin: 0; font-size: 13.5px; color: var(--ink-secondary); }

  .tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 18px; }
  .tab { font-family: var(--mono); font-size: 12.5px; padding: 7px 12px; border-radius: 6px; border: 1px solid var(--border-strong); background: var(--bg-surface); color: var(--ink-secondary); cursor: pointer; transition: background-color 140ms var(--ease), color 140ms var(--ease), border-color 140ms var(--ease); }
  .tab:hover { border-color: var(--ink-primary); color: var(--ink-primary); }
  .tab.active { background: var(--ink-primary); border-color: var(--ink-primary); color: #fff; }
  .band--ink .tab { background: #1c252f; border-color: #303d4c; color: #b7c5d3; }
  .band--ink .tab.active { background: #7ee787; border-color: #7ee787; color: #0f161b; }

  .cards { display: grid; grid-template-columns: 1fr; gap: 16px; }
  .cert { background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 20px 22px; }
  .cert-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
  .cert-id { font-family: var(--mono); font-size: 14px; font-weight: 600; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .cat { font-family: var(--mono); font-size: 11.5px; padding: 3px 8px; border-radius: 4px; font-weight: 600; }
  .cat-citation_telephone { background: var(--cobalt-soft); color: var(--cobalt); }
  .cat-baseline_drift { background: var(--amber-soft); color: var(--amber); }
  .cat-buried_contradiction { background: var(--crimson-soft); color: var(--crimson); }
  .cat-incompatible_baseline { background: var(--crimson-soft); color: var(--crimson); }
  .cat-metric_aliasing { background: var(--amber-soft); color: var(--amber); }
  .cat-split_mismatch { background: var(--amber-soft); color: var(--amber); }
  .chips { display: flex; gap: 8px; flex-wrap: wrap; font-family: var(--mono); font-size: 11.5px; font-weight: 600; }
  .chip-ok { background: var(--accent-soft); color: var(--accent); padding: 3px 8px; border-radius: 4px; }
  .chip-snap { background: var(--cobalt-soft); color: var(--cobalt); padding: 3px 8px; border-radius: 4px; }
  .chip-low { background: var(--amber-soft); color: var(--amber); padding: 3px 8px; border-radius: 4px; }
  .cert-why { margin: 0 0 14px; font-size: 14.5px; color: var(--ink-secondary); max-width: 78ch; }
  .qpair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .qpanel { background: var(--bg-primary); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 12px 14px; }
  .qpanel-lbl { font-family: var(--mono); font-size: 11.5px; color: var(--ink-muted); margin-bottom: 6px; }
  .qpanel code { display: block; font-family: var(--mono); font-size: 12.5px; line-height: 1.45; color: var(--ink-primary); white-space: pre-wrap; word-break: break-word; }

  .toolbar { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; margin-bottom: 14px; }
  .search { flex: 1; min-width: 240px; background: var(--bg-surface); border: 1px solid var(--border-strong); color: var(--ink-primary); padding: 9px 13px; border-radius: 7px; font-family: var(--sans); font-size: 14px; }
  .search:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
  .table-wrap { overflow-x: auto; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  th, td { padding: 10px 14px; text-align: left; border-bottom: 1px solid var(--border-subtle); vertical-align: top; }
  th { font-family: var(--mono); font-size: 12px; color: var(--ink-secondary); background: var(--bg-tint); font-weight: 600; }
  tr.clickable { cursor: pointer; }
  tr.clickable:hover td { background: #f2f7f4; }
  .mono { font-family: var(--mono); }
  .muted { color: var(--ink-muted); }
  .sc { font-family: var(--mono); font-weight: 600; padding: 2px 7px; border-radius: 4px; display: inline-block; }
  .sc-2, .sc-1, .sc-0 { background: var(--crimson-soft); color: var(--crimson); }
  .sc-3 { background: var(--amber-soft); color: var(--amber); }
  .sc-4 { background: var(--cobalt-soft); color: var(--cobalt); }
  .sc-5 { background: var(--accent-soft); color: var(--accent); }
  .hm td.cell { text-align: center; font-family: var(--mono); font-weight: 600; border-left: 1px solid var(--border-subtle); }
  .hm td.zero { background: var(--crimson-soft); color: var(--crimson); }
  .hm td.low { background: #eef6f1; color: #196144; }
  .hm td.high { background: #cfe8db; color: #0a4632; }

  .json-box { background: #0d1217; color: #d7e2ec; font-family: var(--mono); font-size: 12.5px; padding: 18px; border-radius: 10px; border: 1px solid #253240; overflow-x: auto; max-height: 400px; white-space: pre; line-height: 1.5; }

  .byok-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .field label { display: block; font-family: var(--mono); font-size: 12px; color: #9fb0c2; margin-bottom: 6px; }
  .field input, .field textarea { width: 100%; background: #1a232d; border: 1px solid #303f4f; color: #e6edf3; padding: 10px 12px; border-radius: 7px; font-family: var(--mono); font-size: 13px; }
  .field textarea { min-height: 84px; resize: vertical; }
  .byok-out { margin-top: 14px; padding: 14px 16px; border-radius: 8px; background: #1a232d; border: 1px solid #303f4f; font-family: var(--mono); font-size: 13px; display: none; }

  .backdrop { position: fixed; inset: 0; background: rgba(19, 25, 30, 0.55); z-index: 50; display: none; }
  .backdrop.open { display: block; }
  .drawer { position: fixed; top: 0; right: 0; bottom: 0; width: min(600px, 100vw); background: var(--bg-surface); border-left: 1px solid var(--border-subtle); z-index: 51; transform: translateX(100%); transition: transform 180ms var(--ease); overflow-y: auto; padding: 24px; }
  .drawer.open { transform: translateX(0); }
  .drawer-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; border-bottom: 1px solid var(--border-subtle); padding-bottom: 14px; margin-bottom: 16px; }
  .frow { background: var(--bg-primary); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 12px 14px; margin-bottom: 10px; }
  .frow-k { display: flex; justify-content: space-between; font-family: var(--mono); font-size: 11.5px; color: var(--ink-muted); margin-bottom: 4px; }
  .frow-v { font-size: 14px; font-weight: 600; margin-bottom: 6px; }
  .frow-q { font-family: var(--mono); font-size: 12px; background: var(--bg-surface); padding: 8px 10px; border-radius: 5px; border-left: 3px solid var(--accent); word-break: break-word; }
  .frow-q.bad { border-left-color: var(--crimson); color: var(--crimson); }

  footer { padding: 32px 0; font-size: 13px; color: var(--ink-muted); }
  @media (max-width: 860px) {
    .hero-grid, .ablation-grid, .caught4k-grid, .qpair, .byok-grid { grid-template-columns: 1fr; }
    nav.top-nav a:not(.nav-btn) { display: none; }
  }
  @media (prefers-reduced-motion: reduce) {
    * { transition: none !important; scroll-behavior: auto !important; }
  }
</style>
</head>
<body>
  <div class="spec-strip">
    <div class="spec-strip__inner">
      <span>SubQ Savant 1.4: <strong>1,911,703 + 1,917,734 tokens</strong> (no RAG)</span>
      <span>SubQ Snap 1.3: <strong>359 calibrated noul checks</strong> (0 output tokens)</span>
      <span>Corpus: <strong>80 real arXiv LaTeX papers</strong> (7.31M chars)</span>
      <span>Ablation: <strong>BM25 RAG missed 10/10</strong> flagship findings</span>
    </div>
  </div>

  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="#top"><span class="brand-mark" aria-hidden="true"></span>Lineage</a>
      <nav class="top-nav" aria-label="Primary">
        <a href="#ablation">Ablation</a>
        <a href="#certificates">Certificates</a>
        <a href="#papers">80 Papers</a>
        <a href="#proof">Raw Proof</a>
        <a href="#byok">Live BYOK</a>
        <a class="nav-btn" href="https://github.com/Alvinagustus/lineage-audit" target="_blank" rel="noopener">GitHub</a>
      </nav>
    </div>
  </header>

  <main id="top">
    <section class="hero">
      <div class="container hero-grid">
        <div>
          <h1>Read 80 papers at once. Catch what RAG misses.</h1>
          <p class="hero-lead">
            Lineage feeds the raw LaTeX sources of an entire arXiv subfield into SubQ Savant 1.4 in a single 1.92M-token context window, checks every quote verbatim against disk, and calibrates semantic entailment with SubQ Snap 1.3.
          </p>
          <div class="actions">
            <a class="btn btn-primary" href="#certificates">Inspect 11 verified certificates</a>
            <a class="btn btn-outline" href="#ablation">See BM25 RAG ablation</a>
          </div>
        </div>
        <aside class="specimen" aria-label="Verified citation telephone specimen">
          <div class="specimen-head">
            <span class="specimen-title">citation_telephone Â· 2312.06635 â†” 2404.02882</span>
            <span class="specimen-score">Snap 1.3: 99.8%</span>
          </div>
          <p class="specimen-why">LASP characterizes GLA as using data-independent gating, inverting GLA's own stated mechanism.</p>
          <div class="specimen-q">
            <span>GLA (arXiv:2312.06635) Â· Verbatim LaTeX</span>
            In this work, we consider a data-dependent gating mechanism for linear attention.
          </div>
          <div class="specimen-q b">
            <span>LASP (arXiv:2404.02882) Â· Verbatim LaTeX</span>
            GLA~\\citep{yang2023gated} introduces data-independent gating and a hardware-efficient training algorithm.
          </div>
        </aside>
      </div>
    </section>

    <section id="ablation" class="band band--tint">
      <div class="container">
        <h2>Controlled ablation: whole-corpus vs. BM25 chunk RAG</h2>
        <p class="sec-sub">
          Same <code>subq-savant-1.4</code> model, same 80 real arXiv LaTeX papers, same conflict prompt, and same verbatim + SubQ Snap 1.3 verifier. Only the context window changes.
        </p>
        <div class="ablation-grid" id="ablation-arms"></div>
        <div class="callout-proof">
          <div>
            <strong>10 / 10 flagship whole-corpus findings missed by BM25 Top-60 RAG</strong> â€” because 60 retrieved chunks only touch <strong>24 of 80 papers</strong> (70% of the corpus stays invisible).
          </div>
          <button class="btn btn-outline" id="toggle-rag-btn" style="padding:8px 14px;font-size:13px">Inspect RAG arm findings</button>
        </div>
        <div id="rag-arm-list" style="display:none;margin-top:16px"></div>
        <div class="caught4k-grid" aria-label="Top four verified cross-paper catches">
          <div class="c4k">
            <div class="c4k-top"><a href="https://arxiv.org/abs/2312.06635" target="_blank" rel="noopener">2312.06635</a> ↔ <a href="https://arxiv.org/abs/2404.02882" target="_blank" rel="noopener">2404.02882</a><span class="chip-snap">Snap 1.3: 99.8%</span></div>
            <h3>GLA gating inverted in citation telephone</h3>
            <div class="c4k-diff"><span class="c4k-a">GLA: data-dependent gating</span><span>→</span><span class="c4k-b">LASP: data-independent gating</span></div>
            <p>Missed by BM25 RAG. Caught verbatim across both papers in one Savant pass.</p>
          </div>
          <div class="c4k">
            <div class="c4k-top"><a href="https://arxiv.org/abs/2312.00752" target="_blank" rel="noopener">2312.00752</a> ↔ <a href="https://arxiv.org/abs/2402.01771" target="_blank" rel="noopener">2402.01771</a><span class="chip-snap">Snap 1.3: 99.1%</span></div>
            <h3>Mamba selective parameters misquoted</h3>
            <div class="c4k-diff"><span class="c4k-a">Mamba: Δ, B, C selective</span><span>→</span><span class="c4k-b">Later paper: A, B, C selective</span></div>
            <p>Missed by BM25 RAG. Mamba explicitly keeps A non-selective; selectivity enters via Δ.</p>
          </div>
          <div class="c4k">
            <div class="c4k-top"><a href="https://arxiv.org/abs/2608.07616" target="_blank" rel="noopener">2608.07616</a> ↔ <a href="https://arxiv.org/abs/2501.16182" target="_blank" rel="noopener">2501.16182</a><span class="chip-snap">Snap 1.3: 99.4%</span></div>
            <h3>28.3M Swin-T mislabeled as 88M Swin-B</h3>
            <div class="c4k-diff"><span class="c4k-a">Standard Swin-B: 88M · 83.5%</span><span>→</span><span class="c4k-b">HSMLA table: 28.3M · 82.0%</span></div>
            <p>Missed by BM25 RAG. Claimed parity with Swin-B rests on a weakened 28.3M-param row.</p>
          </div>
          <div class="c4k">
            <div class="c4k-top"><a href="https://arxiv.org/abs/2111.00396" target="_blank" rel="noopener">2111.00396</a> ↔ <a href="https://arxiv.org/abs/2406.08128" target="_blank" rel="noopener">2406.08128</a><span class="chip-snap">Snap 1.3: 98.0%</span></div>
            <h3>S4 updated LRA row pasted into DSS</h3>
            <div class="c4k-diff"><span class="c4k-a">S4 updated: 59.60, 86.82, 90.90...</span><span>→</span><span class="c4k-b">CHELA DSS row: exact S4 copy</span></div>
            <p>Missed by BM25 RAG. Cross-table numeric copy-paste spanning two distant LRA tables.</p>
          </div>
        </div>
      </div>
    </section>

    <section id="certificates" class="band band--white">
      <div class="container">
        <h2>Verified conflict, baseline-drift &amp; citation-telephone certificates</h2>
        <p class="sec-sub">
          Every certificate links directly to both real arXiv papers and carries exact LaTeX quotes verified verbatim on disk plus calibrated SubQ Snap 1.3 entailment probabilities.
        </p>
        <div class="tabs" id="cert-tabs"></div>
        <div class="cards" id="cert-cards"></div>
      </div>
    </section>

    <section id="papers" class="band">
      <div class="container">
        <h2>80-paper replication readiness &amp; benchmark coverage</h2>
        <p class="sec-sub" id="readiness-sub"></p>
        <div class="toolbar">
          <input class="search" id="paper-search" type="search" placeholder="Filter 80 papers by arXiv ID, method, dataset, or metric...">
          <div class="tabs" id="score-tabs" style="margin:0"></div>
        </div>
        <div class="table-wrap" style="margin-bottom:28px">
          <table>
            <thead><tr><th style="width:115px">Paper</th><th>Method</th><th style="width:85px">Score</th><th style="width:210px">Missing (verified)</th></tr></thead>
            <tbody id="readiness-body"></tbody>
          </table>
        </div>

        <h3 style="font-family:var(--serif);font-size:24px;margin:0 0 8px">Benchmark reproducibility &amp; efficiency coverage</h3>
        <p class="sec-sub" style="margin-bottom:14px">Paper-level verified seeds, code, speed/latency, and memory reporting across top benchmarks (zeros highlighted).</p>
        <div class="table-wrap"><table class="hm" id="heatmap-table"></table></div>
      </div>
    </section>

    <section id="proof" class="band band--tint">
      <div class="container">
        <h2>Raw API telemetry &amp; 568-row verification ledger</h2>
        <p class="sec-sub">
          Inspect the exact unmodified API usage blocks from SubQ Savant 1.4 and SubQ Snap 1.3, plus every proven, demoted, and absent row in the verification ledger.
        </p>
        <div class="tabs" id="proof-tabs"></div>
        <div id="proof-panel"></div>
      </div>
    </section>

    <section id="byok" class="band band--ink">
      <div class="container">
        <h2>Live BYOK verification with SubQ Snap 1.3</h2>
        <p class="sec-sub">
          Test calibrated semantic entailment directly from your browser using your own <code>SUBQ_API_KEY</code> (sent straight to <code>api.subq.ai/v1/systemone</code>, never stored), or run Lineage locally on any arXiv topic.
        </p>
        <div class="byok-grid">
          <div class="field" style="grid-column:1 / -1">
            <label for="byok-key">SUBQ_API_KEY (browser-only, never logged)</label>
            <input id="byok-key" type="password" placeholder="sk-proj-...">
          </div>
          <div class="field">
            <label for="byok-qa">Quote A (paper 1 verbatim)</label>
            <textarea id="byok-qa">In this work, we consider a data-dependent gating mechanism for linear attention.</textarea>
          </div>
          <div class="field">
            <label for="byok-qb">Quote B (paper 2 verbatim)</label>
            <textarea id="byok-qb">GLA introduces data-independent gating and a hardware-efficient training algorithm.</textarea>
          </div>
          <div class="field" style="grid-column:1 / -1">
            <label for="byok-claim">Claimed conflict / drift / citation telephone</label>
            <input id="byok-claim" type="text" value="Paper B mischaracterizes Paper A's data-dependent gating as data-independent gating.">
          </div>
        </div>
        <div class="actions" style="margin-top:16px">
          <button class="btn btn-primary" id="byok-run">Run live Snap 1.3 check</button>
          <button class="btn btn-outline" id="copy-cli" style="background:transparent;color:#e6edf3;border-color:#3a4a5b">Copy CLI command for any arXiv topic</button>
        </div>
        <div class="byok-out" id="byok-out"></div>
      </div>
    </section>
  </main>

  <footer>
    <div class="container">
      Lineage Â· Whole-corpus methodology audit built with SubQ Savant 1.4 &amp; SubQ Snap 1.3 Â· MIT License Â· <a href="https://github.com/Alvinagustus/lineage-audit" target="_blank" rel="noopener">github.com/Alvinagustus/lineage-audit</a>
    </div>
  </footer>

  <div class="backdrop" id="backdrop"></div>
  <aside class="drawer" id="drawer" aria-hidden="true">
    <div class="drawer-head">
      <div>
        <div class="mono" id="d-id" style="font-size:13px;margin-bottom:4px"></div>
        <h3 id="d-method" style="margin:0;font-size:18px"></h3>
      </div>
      <button class="btn btn-outline" id="d-close" style="padding:6px 10px;font-size:12px">Close</button>
    </div>
    <div id="d-body"></div>
  </aside>

<script id="site-data" type="application/json">${safeJson(payload)}</script>
<script>
const D = JSON.parse(document.getElementById('site-data').textContent);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tombMap = new Map(D.findings.tombstones.map((t) => [t.paper, t]));

// 1. Ablation
const w = D.ablation.whole_corpus_arm;
const r = D.ablation.rag_arm;
document.getElementById('ablation-arms').innerHTML = [
  {
    cls: 'arm winner',
    title: 'Whole-Corpus SubQ Savant 1.4 (Lineage)',
    meta: w.prompt_tokens.toLocaleString('en-US') + ' input tokens Â· 80/80 papers visible Â· no chunking',
    rows: [
      ['Papers visible in context', '80 / 80 (100%)', 100, ''],
      ['High-confidence conflicts (Snap â‰¥ 75%)', w.snap_high_conf + ' / ' + w.verified_conflicts, Math.round((w.snap_high_conf / 11) * 100), ''],
      ['Avg Snap 1.3 semantic entailment', (w.snap_avg_conf * 100).toFixed(1) + '%', Math.round(w.snap_avg_conf * 100), ''],
    ],
  },
  {
    cls: 'arm',
    title: 'BM25 Top-60 Chunk RAG + Savant 1.4',
    meta: r.prompt_tokens.toLocaleString('en-US') + ' input tokens Â· ' + r.papers_touched + '/80 papers visible Â· ' + r.total_chunks.toLocaleString('en-US') + ' chunks',
    rows: [
      ['Papers visible in context', r.papers_touched + ' / 80 (' + Math.round((r.papers_touched / 80) * 100) + '%)', Math.round((r.papers_touched / 80) * 100), 'rag'],
      ['High-confidence conflicts (Snap â‰¥ 75%)', r.snap_high_conf + ' / ' + r.verified_conflicts, Math.round((r.snap_high_conf / 11) * 100), 'rag'],
      ['Avg Snap 1.3 semantic entailment', (r.snap_avg_conf * 100).toFixed(1) + '%', Math.round(r.snap_avg_conf * 100), 'rag'],
    ],
  },
].map((arm) => '<div class="' + arm.cls + '"><h3>' + arm.title + '</h3><div class="arm-meta">' + arm.meta + '</div>' +
  arm.rows.map(([l, v, pct, bcls]) => '<div class="metric-row"><span>' + l + '</span><strong>' + v + '</strong><div class="bar-track"><div class="bar-fill ' + bcls + '" style="width:' + pct + '%"></div></div></div>').join('') +
  '</div>').join('');

document.getElementById('toggle-rag-btn').onclick = () => {
  const el = document.getElementById('rag-arm-list');
  const open = el.style.display === 'block';
  el.style.display = open ? 'none' : 'block';
  if (!open && !el.innerHTML) {
    el.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Type</th><th>Pair</th><th>Snap 1.3</th><th>Summary</th></tr></thead><tbody>' +
      r.conflicts.map((c) => '<tr><td class="mono">' + esc(c.type) + '</td><td class="mono">' + esc(c.paperA.id) + ' â†” ' + esc(c.paperB.id) + '</td><td class="mono">' + ((c.snap_confidence || 0) * 100).toFixed(1) + '%</td><td>' + esc(c.why) + '</td></tr>').join('') +
      '</tbody></table></div>';
  }
};

// 2. Certificates
let certType = 'all';
const types = ['all', ...new Set(D.findings.conflicts.map((c) => c.type))];
function renderCerts() {
  document.getElementById('cert-tabs').innerHTML = types.map((t) => {
    const n = t === 'all' ? D.findings.conflicts.length : D.findings.conflicts.filter((c) => c.type === t).length;
    return '<button class="tab ' + (certType === t ? 'active' : '') + '" data-t="' + esc(t) + '">' + esc(t.replace(/_/g, ' ')) + ' (' + n + ')</button>';
  }).join('');
  document.querySelectorAll('#cert-tabs .tab').forEach((b) => b.onclick = () => { certType = b.dataset.t; renderCerts(); });

  const list = certType === 'all' ? D.findings.conflicts : D.findings.conflicts.filter((c) => c.type === certType);
  document.getElementById('cert-cards').innerHTML = list.map((c) => {
    const low = typeof c.snap_confidence === 'number' && c.snap_confidence < (D.snapUsage.threshold || 0.75);
    return '<article class="cert"><div class="cert-head"><div class="cert-id">' +
      '<span class="cat cat-' + esc(c.type) + '">' + esc(c.type.replace(/_/g, ' ')) + '</span>' +
      '<a href="https://arxiv.org/abs/' + esc(c.paperA.id) + '" target="_blank" rel="noopener">arXiv:' + esc(c.paperA.id) + '</a> â†” ' +
      '<a href="https://arxiv.org/abs/' + esc(c.paperB.id) + '" target="_blank" rel="noopener">arXiv:' + esc(c.paperB.id) + '</a>' +
      '</div><div class="chips"><span class="chip-ok">Verbatim verified</span>' +
      (typeof c.snap_confidence === 'number' ? '<span class="' + (low ? 'chip-low' : 'chip-snap') + '">Snap 1.3: ' + (c.snap_confidence * 100).toFixed(1) + '%' + (low ? ' Â· Low conf' : '') + '</span>' : '') +
      '</div></div><p class="cert-why">' + esc(c.why) + '</p><div class="qpair">' +
      '<div class="qpanel"><div class="qpanel-lbl">Side A Â· arXiv:' + esc(c.paperA.id) + '</div><code>' + esc(c.paperA.quote) + '</code></div>' +
      '<div class="qpanel"><div class="qpanel-lbl">Side B Â· arXiv:' + esc(c.paperB.id) + '</div><code>' + esc(c.paperB.quote) + '</code></div>' +
      '</div></article>';
  }).join('');
}
renderCerts();

// 3. Readiness & Heatmap
const missSeeds = D.readiness.filter((x) => x.missing.includes('seeds')).length;
const missCode = D.readiness.filter((x) => x.missing.includes('code')).length;
const perf5 = D.readiness.filter((x) => x.score === 5).length;
document.getElementById('readiness-sub').innerHTML =
  'Across <strong>80 real arXiv papers</strong>: <strong>' + missSeeds + '</strong> omit verified seeds, <strong>' + missCode +
  '</strong> omit a verified code link, and only <strong>' + perf5 + '</strong> score 5/5. Click any paper to open its full quote &amp; Snap 1.3 provenance drawer.';

let sFilter = 'all', sQuery = '';
const sOpts = [['all', 'All (80)'], ['2', '2/5'], ['3', '3/5'], ['4', '4/5'], ['5', '5/5'], ['no-seeds', 'No seeds'], ['no-code', 'No code']];
function renderReadiness() {
  document.getElementById('score-tabs').innerHTML = sOpts.map(([k, l]) =>
    '<button class="tab ' + (sFilter === k ? 'active' : '') + '" data-k="' + k + '">' + l + '</button>'
  ).join('');
  document.querySelectorAll('#score-tabs .tab').forEach((b) => b.onclick = () => { sFilter = b.dataset.k; renderReadiness(); });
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
    '<td class="mono muted">' + esc(r.missing.join(', ') || 'â€”') + '</td></tr>'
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

// 4. Raw Proof & Ledger
let proofTab = 'demoted';
const proofOpts = [
  ['demoted', 'Demoted quotes (' + D.ledger.filter((x) => x.status === 'unproven' || x.status === 'unknown_paper').length + ')'],
  ['proven', 'Proven quotes (' + D.ledger.filter((x) => x.status === 'proven').length + ')'],
  ['usage', 'usage.json (Pass 1)'],
  ['conflicts_usage', 'conflicts_usage.json (Pass 2)'],
  ['snap_usage', 'snap_usage.json (Snap 1.3)'],
  ['ablation', 'ablation_rag.json'],
];
function renderProof() {
  document.getElementById('proof-tabs').innerHTML = proofOpts.map(([k, l]) =>
    '<button class="tab ' + (proofTab === k ? 'active' : '') + '" data-k="' + k + '">' + l + '</button>'
  ).join('');
  document.querySelectorAll('#proof-tabs .tab').forEach((b) => b.onclick = () => { proofTab = b.dataset.k; renderProof(); });
  const panel = document.getElementById('proof-panel');
  if (proofTab === 'demoted' || proofTab === 'proven') {
    const list = D.ledger.filter((x) => proofTab === 'demoted' ? (x.status === 'unproven' || x.status === 'unknown_paper') : x.status === 'proven');
    const slice = list.slice(0, 120);
    panel.innerHTML = '<div class="table-wrap"><table><thead><tr><th style="width:110px">Paper</th><th style="width:160px">Field</th><th style="width:95px">Status</th><th>Quote</th></tr></thead><tbody>' +
      slice.map((l) => '<tr><td class="mono">' + esc(l.paper) + '</td><td class="mono muted">' + esc(l.field) + '</td><td class="mono">' + esc(l.status) + '</td><td class="mono" style="font-size:12px">' + esc(l.quote || l.value || 'â€”') + '</td></tr>').join('') +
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
  document.getElementById('d-id').innerHTML = '<a href="https://arxiv.org/abs/' + esc(id) + '" target="_blank" rel="noopener">arXiv:' + esc(id) + ' â†—</a>';
  document.getElementById('d-method').textContent = t.fields?.method?.value || id;
  let out = '';
  for (const [k, v] of Object.entries(t.fields || {})) {
    const snap = typeof v.snap_confidence === 'number' ? ' Â· Snap ' + (v.snap_confidence * 100).toFixed(0) + '%' : '';
    const st = v.verified === false ? 'DEMOTED' : v.quote ? 'VERIFIED' + snap : 'ABSENT';
    out += '<div class="frow"><div class="frow-k"><span>' + esc(k) + (v.section ? ' Â· ' + esc(v.section) : '') + '</span><strong>' + st + '</strong></div>' +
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
fs.writeFileSync('docs/index.html', html);
console.log('Built docs/index.html (' + Math.round(Buffer.byteLength(html) / 1024) + ' KB)');

