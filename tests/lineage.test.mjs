import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { verifyFindings, demoteUnproven } from '../src/verify.mjs';
import { readiness, grid } from '../src/compute.mjs';
import { renderReport } from '../src/report.mjs';
import { renderHtmlReport } from '../src/report-html.mjs';
import {
  COUNT_TASKS,
  computeGroundTruth,
  buildCountPrompt,
  scoreCountResults,
} from '../src/count-hay.mjs';

test('verifyFindings + demoteUnproven demotes unknown_paper tombstones and prevents conflict collisions', () => {
  const corpus = [
    { id: '2312.00752', title: 'Mamba', text: 'Real quote A in Mamba paper.' },
    { id: '2402.01771', title: 'PaperB', text: 'Real quote B in PaperB.' },
    { id: '2406.02080', title: 'PaperC', text: 'Completely unrelated text.' },
  ];
  const findings = {
    tombstones: [
      {
        paper: '9999.99999', // hallucinated paper ID
        fields: {
          method: { value: 'FakeNet', quote: 'FakeNet quote' },
          dataset: { value: 'WikiText', quote: 'WikiText' },
        },
      },
      {
        paper: '2312.00752',
        fields: {
          method: { value: 'Mamba', quote: 'Real quote A in Mamba paper.' },
          seeds: { value: '3 seeds', quote: 'hallucinated seed quote' },
        },
      },
    ],
    conflicts: [
      {
        type: 'citation_telephone',
        paperA: { id: '2312.00752', quote: 'Real quote A in Mamba paper.' },
        paperB: { id: '2402.01771', quote: 'Real quote B in PaperB.' },
        why: 'Valid conflict #1',
      },
      {
        type: 'citation_telephone', // same type + same paperA.id, but fabricated quote on side A!
        paperA: { id: '2312.00752', quote: 'FABRICATED QUOTE NOT IN MAMBA' },
        paperB: { id: '2406.02080', quote: 'Completely unrelated text.' },
        why: 'Must be demoted despite collision with conflict #1',
      },
    ],
  };

  const { ledger, proven, unproven } = verifyFindings(corpus, findings);
  demoteUnproven(findings, ledger);

  // Hallucinated paper must NOT be verified
  assert.equal(findings.tombstones[0].fields.method.verified, false);
  assert.equal(findings.tombstones[0].fields.dataset.verified, false);
  // Real paper: valid quote verified, fabricated quote demoted
  assert.equal(findings.tombstones[1].fields.method.verified, true);
  assert.equal(findings.tombstones[1].fields.seeds.verified, false);
  // Conflict #2 must be demoted despite sharing (type, paperA.id) with Conflict #1
  assert.equal(findings.conflicts.length, 1);
  assert.equal(findings.conflicts[0].paperB.id, '2402.01771');
  assert.ok(proven >= 3);
  assert.ok(unproven >= 4);
});

test('readiness and grid exclude verified=false fields and avoid cross-modality Cartesian products', () => {
  const findings = {
    tombstones: [
      {
        paper: 'p1',
        fields: {
          method: { value: 'M1', quote: 'q', verified: true },
          dataset: { value: 'LRA, WikiText-103', quote: 'q', verified: true },
          metric: { value: 'accuracy, perplexity, throughput', quote: 'q', verified: true },
          baseline_setup: { value: 'Transformer', quote: 'q', verified: true },
          seeds: { value: '3 seeds', quote: 'bad', verified: false },
          code: { value: 'github.com/a', quote: 'q', verified: true },
        },
      },
      {
        paper: 'p2',
        fields: {
          method: { value: 'M2', quote: 'q', verified: true },
          dataset: { value: 'LRA, WikiText-103', quote: 'q', verified: true },
          metric: { value: 'accuracy, memory', quote: 'q', verified: true },
          baseline_setup: { value: 'Transformer', quote: 'q', verified: true },
          seeds: { value: 'not reported', quote: '', verified: null },
          code: { value: 'not reported', quote: '', verified: null },
        },
      },
    ],
  };
  const r = readiness(findings);
  assert.equal(r.find((x) => x.paper === 'p1').score, 4);
  assert.deepEqual(r.find((x) => x.paper === 'p1').missing, ['seeds']);
  assert.equal(r.find((x) => x.paper === 'p2').score, 3);

  const g = grid(findings);
  assert.equal(g.scope, 'benchmark reproducibility & efficiency coverage');
  const colNames = g.metrics.map(([c]) => c);
  assert.deepEqual(colNames, ['papers', 'verified seeds', 'verified code', 'speed/latency', 'memory']);
  const lraRow = g.cells.find((c) => c.dataset === 'lra');
  assert.equal(lraRow.counts['papers'], 2);
  assert.equal(lraRow.counts['verified seeds'], 0);
  assert.equal(lraRow.counts['verified code'], 1);
  assert.equal(lraRow.counts['speed/latency'], 1);
  assert.equal(lraRow.counts['memory'], 1);
});

test('renderReport and renderHtmlReport handle low-confidence Snap badges and XSS escaping', () => {
  const papers = [{ id: 'p1', title: 'P1', text: '' }];
  const findings = {
    snap: { threshold: 0.75, conflictsChecked: 1, conflictsHighConf: 0, avgConflictConf: 0.534, fieldsChecked: 1, fieldsHighConf: 1, avgFieldConf: 0.99 },
    tombstones: [{ paper: 'p1', fields: { method: { value: '<script>x</script>', quote: 'q', verified: true } } }],
    conflicts: [{ type: 'baseline_drift', paperA: { id: 'p1', quote: 'qa' }, paperB: { id: 'p2', quote: 'qb' }, why: 'drift', snap_confidence: 0.534 }],
  };
  const computed = { readiness: readiness(findings), grid: grid(findings), dag: { edges: [], inDeg: {}, outDeg: {} } };
  const stats = { proven: 1, unproven: 0, absent: 0, tokens: 1000, promptTokens: 1234 };
  const md = renderReport({ papers, findings, computed, stats });
  assert.match(md, /LOW CONFIDENCE/);
  assert.doesNotMatch(md, /hand-checked precision sample/);

  const html = renderHtmlReport({ papers, findings, ledger: [], computed, stats });
  assert.doesNotMatch(html, /<script>x<\/script>/);
  assert.match(html, /LOW CONF/);
});

test('CLI report command handles --out without positional collision and creates missing outDir', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lineage-cli-'));
  try {
    const corpusDir = path.join(tmp, 'corpus');
    const outDir = path.join(tmp, 'nested', 'out');
    fs.mkdirSync(path.join(corpusDir, '2006.04768'), { recursive: true });
    fs.writeFileSync(path.join(corpusDir, '2006.04768', 'all.tex'), 'Linformer uses low-rank attention.');
    fs.writeFileSync(path.join(corpusDir, 'manifest.json'), JSON.stringify({ '2006.04768': { title: 'Linformer', chars: 34 } }));
    const fPath = path.join(tmp, 'findings.json');
    fs.writeFileSync(fPath, JSON.stringify({
      tombstones: [{ paper: '2006.04768', fields: { method: { value: 'Linformer', quote: 'Linformer uses low-rank attention.' } } }],
      conflicts: [],
    }));
    execFileSync(process.execPath, ['bin/lineage.mjs', 'report', corpusDir, fPath, '--out', outDir], { stdio: 'pipe' });
    assert.ok(fs.existsSync(path.join(outDir, 'LINEAGE.md')));
    assert.ok(fs.existsSync(path.join(outDir, 'LINEAGE.html')));
    assert.ok(fs.existsSync(path.join(outDir, 'computed.json')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('erratum and pre-submission check markdown formatting', async () => {
  const { formatErratumMarkdown, formatOpenReviewComment, renderCheckMarkdown } = await import('../src/erratum.mjs');
  const { buildCheckPrompt, buildCheckReminder } = await import('../src/prompt.mjs');
  const conflict = {
    type: 'citation_telephone',
    paperA: { id: '2312.06635', quote: 'data-dependent gating', claim: 'GLA uses data-dependent gating.' },
    paperB: { id: '2404.02882', quote: 'data-independent gating', claim: 'LASP says GLA uses data-independent gating.' },
    why: 'LASP inverts GLA gating.',
    snap_confidence: 0.998,
  };
  const erratum = formatErratumMarkdown(conflict, 1);
  assert.match(erratum, /arXiv:2312\.06635/);
  assert.match(erratum, /99\.8%/);
  const orComment = formatOpenReviewComment(conflict);
  assert.match(orComment, /Methodology \/ Citation Check/);
  const md = renderCheckMarkdown({
    draft: { id: '2404.02882', title: 'LASP' },
    mode: 'held-out',
    refCount: 79,
    usage: { prompt_tokens: 1900000, completion_tokens: 12000 },
    snap: { threshold: 0.75, conflictsChecked: 1, conflictsHighConf: 1, avgConflictConf: 0.998 },
    conflicts: [conflict],
    proven: 2,
    unproven: 0,
  });
  assert.match(md, /held-out against \*\*79 reference papers\*\*/);
  assert.match(md, /Copyable OpenReview/);

  const prompt = buildCheckPrompt({ draft: { id: '2404.02882', title: 'LASP' }, refCount: 79 });
  assert.match(prompt, /2404\.02882/);
  const rem = buildCheckReminder('2404.02882');
  assert.match(rem, /paperB\.id === "2404\.02882"/);
});

test('classifyConflict separates Factual Error, Comparability, and Low Confidence in erratum exports', async () => {
  const { classifyConflict, formatErratumMarkdown, formatOpenReviewComment } = await import('../src/erratum.mjs');
  const factual = {
    type: 'citation_telephone',
    paperA: { id: '2312.06635', quote: 'data-dependent gating', claim: 'GLA uses data-dependent gating.' },
    paperB: { id: '2404.02882', quote: 'data-independent gating', claim: 'LASP says GLA uses data-independent gating.' },
    why: 'LASP inverts GLA gating.',
    snap_confidence: 0.998,
  };
  const comparability = {
    type: 'metric_aliasing',
    paperA: { id: '2608.28444', quote: 'MMLU-5shot', claim: '5-shot MMLU.' },
    paperB: { id: '2510.05901', quote: 'all zero-shot', claim: 'Zero-shot MMLU.' },
    why: 'MMLU 5-shot vs zero-shot.',
    snap_confidence: 0.999,
  };
  const low = { ...comparability, type: 'baseline_drift', snap_confidence: 0.534 };
  const explicit = { ...comparability, class: 'Factual Error' };

  assert.equal(classifyConflict(factual), 'Factual Error');
  assert.equal(classifyConflict(comparability), 'Comparability');
  assert.equal(classifyConflict(low), 'Low Confidence');
  assert.equal(classifyConflict(explicit), 'Factual Error');

  const factualMd = formatErratumMarkdown(factual, 2);
  assert.match(factualMd, /### Erratum Candidate #2/);
  assert.match(factualMd, /- \*\*Class:\*\* Factual Error/);
  assert.match(factualMd, /Verify the exact wording, equation, or table row/);

  const comparabilityMd = formatErratumMarkdown(comparability, 3);
  assert.match(comparabilityMd, /### Comparability Check #3/);
  assert.match(comparabilityMd, /- \*\*Class:\*\* Comparability/);
  assert.match(comparabilityMd, /Reconcile the differing protocols/);

  const lowMd = formatErratumMarkdown(low, 4);
  assert.match(lowMd, /### Low-Confidence Flag #4/);
  assert.match(lowMd, /- \*\*Class:\*\* Low Confidence/);

  assert.match(formatOpenReviewComment(factual), /\[Factual Error\]/);
  assert.match(formatOpenReviewComment(comparability), /\[Comparability\]/);
});

test('known-pair overrides classify CHELA as Factual Error and LASP/LASP-2 as Scope Note', async () => {
  const { classifyConflict, formatErratumMarkdown, formatOpenReviewComment } = await import('../src/erratum.mjs');
  const chela = {
    type: 'baseline_drift',
    paperA: { id: '2111.00396', quote: 'updated LRA results', claim: 'S4 updated its LRA table.' },
    paperB: { id: '2406.08128', quote: 'DSS row lists 59.60, 86.82', claim: 'CHELA copies S4 scores into the DSS row.' },
    why: 'CHELA corrupted its DSS/S4 row with S4 updated numbers.',
    snap_confidence: 0.98,
  };
  const scope = {
    type: 'citation_telephone',
    paperA: { id: '2404.02882', quote: 'ring-style P2P maximizes kernel utilization', claim: 'LASP frames ring exchange as efficient.' },
    paperB: { id: '2502.07563', quote: 'LASP-1 ring P2P launches many send/receive ops', claim: 'LASP-2 frames the same mechanism as slow.' },
    why: 'LASP-2 qualifies the earlier efficiency claim under a different analysis scope.',
    snap_confidence: 0.978,
  };

  assert.equal(classifyConflict(chela), 'Factual Error');
  const chelaMd = formatErratumMarkdown(chela, 1);
  assert.match(chelaMd, /### Erratum Candidate #1/);
  assert.match(chelaMd, /- \*\*Class:\*\* Factual Error/);

  assert.equal(classifyConflict(scope), 'Scope Note');
  const scopeMd = formatErratumMarkdown(scope, 2);
  assert.match(scopeMd, /### Scope Note #2/);
  assert.match(scopeMd, /- \*\*Class:\*\* Scope Note/);
  assert.match(scopeMd, /evaluate different scopes or settings/);

  const scopeComment = formatOpenReviewComment(scope);
  assert.match(scopeComment, /\[Scope Note\]/);
  assert.match(scopeComment, /clarify the differing scopes or settings/);
});

test('conflict prompts avoid a fixed finding quota and bail-out traps', async () => {
  const { buildConflictPrompt, buildConflictReminder } = await import('../src/prompt.mjs');
  const prompt = buildConflictPrompt({ digest: [], paperCount: 80 });
  const reminder = buildConflictReminder();
  assert.doesNotMatch(prompt, /8 to 12/);
  assert.doesNotMatch(reminder, /8 to 12/);
  assert.doesNotMatch(prompt, /return \{"conflicts": \[\]\}/);
  assert.doesNotMatch(reminder, /return \{"conflicts": \[\]\}/);
  assert.match(prompt, /no artificial quota/i);
  assert.doesNotMatch(prompt, /\u2014/);
});

test('buildRepairFeedback and buildCacheKey work deterministically', async () => {
  const { buildRepairFeedback } = await import('../src/repair.mjs');
  const { buildCacheKey } = await import('../src/model.mjs');
  const candidates = [
    { type: 'citation_telephone', paperA: { id: '2312.06635', quote: 'bad quote' }, paperB: { id: '2404.02882', quote: 'good quote' } },
  ];
  const ledger = [
    { paper: '2312.06635', field: 'conflict_0_citation_telephone_A', status: 'unproven', quote: 'bad quote' },
    { paper: '2404.02882', field: 'conflict_0_citation_telephone_B', status: 'proven', quote: 'good quote' },
  ];
  const fb = buildRepairFeedback(candidates, ledger);
  assert.equal(fb.count, 1);
  assert.match(fb.prompt, /Side A \(2312\.06635\)/);
  assert.equal(buildRepairFeedback(candidates, [{ paper: 'x', field: 'conflict_0_t_A', status: 'proven', quote: 'q' }]), null);
  assert.equal(buildCacheKey([], 'custom-key'), 'custom-key');
  assert.match(buildCacheKey([]), /^lineage-no-corpus-v1$/);
});

test('resolveMaxTokens enforces safe reasoning floors by effort level', async () => {
  const { resolveMaxTokens } = await import('../src/model.mjs');
  assert.equal(resolveMaxTokens('low', 4096), 16384);
  assert.equal(resolveMaxTokens('medium', 24576), 49152);
  assert.equal(resolveMaxTokens('high', 32000), 65536);
  assert.equal(resolveMaxTokens('max', 65536), 131072);
  assert.equal(resolveMaxTokens('medium', 98304), 98304);
});

test('computeGroundTruth counts exact doc-freq and SwiGLU term occurrences', () => {
  assert.deepEqual(
    COUNT_TASKS.map((t) => [t.id, t.kind]),
    [
      ['wikitext103', 'doc_freq'],
      ['long_range_arena', 'doc_freq'],
      ['flash_attention', 'doc_freq'],
      ['niah', 'doc_freq'],
      ['swiglu_occurrences', 'term_freq'],
    ]
  );

  const entries = [
    { id: 'p1', text: 'We evaluate on WikiText-103 and WikiText 103 datasets.' },
    { id: 'p2', text: 'Only wikitExt 103 appears here.' },
    { id: 'p3', text: 'LRA benchmark; lra abbreviation only, never spelled out.' },
    { id: 'p4', text: 'We evaluate on the Long Range Arena suite.' },
    { id: 'p5', text: 'Uses FlashAttention-2 and FlashAttention2 kernels.' },
    { id: 'p6', text: 'Performs NIAH and Needle-in-a-Haystack; also needle in a haystack.' },
    { id: 'p7', text: 'A SwiGLU MLP, swiglu again, SwiGLU-2, SWIGLU.' },
    { id: 'p8', text: 'Unrelated transformer paper about Mamba.' },
    { id: 'p9', text: 'SwiGLU once, and SwiGLU twice.' },
    { id: 'p10', text: 'NIAHX and ANIAH must not match.' },
  ];

  const gt = computeGroundTruth(entries);
  assert.equal(gt.wikitext103.count, 2);
  assert.deepEqual(gt.wikitext103.paper_ids, ['p1', 'p2']);
  assert.equal(gt.long_range_arena.count, 1);
  assert.deepEqual(gt.long_range_arena.paper_ids, ['p4']);
  assert.equal(gt.flash_attention.count, 1);
  assert.deepEqual(gt.flash_attention.paper_ids, ['p5']);
  assert.equal(gt.niah.count, 1);
  assert.deepEqual(gt.niah.paper_ids, ['p6']);
  assert.equal(gt.swiglu_occurrences.total_occurrences, 6);
  assert.equal(gt.swiglu_occurrences.paper_count, 2);
  assert.deepEqual(gt.swiglu_occurrences.paper_ids, ['p7', 'p9']);
  assert.deepEqual(gt.swiglu_occurrences.per_paper, { p7: 4, p9: 2 });
});

test('buildCountPrompt states all task rules and strict JSON schema', () => {
  const prompt = buildCountPrompt(80);
  assert.match(prompt, /80/);
  for (const key of [
    'wikitext103',
    'long_range_arena',
    'flash_attention',
    'niah',
    'swiglu_occurrences',
    'total_occurrences',
    'paper_count',
    'per_paper',
  ]) {
    assert.ok(prompt.includes(`"${key}"`), `prompt missing key ${key}`);
  }
  assert.match(prompt, /Long Range Arena/);
  assert.match(prompt, /exclude papers that only write "LRA"/);
  assert.match(prompt, /FlashAttention-2/);
  assert.match(prompt, /Needle-in-a-Haystack/);
  assert.match(prompt, /SwiGLU/);
  assert.match(prompt, /case-insensitive/i);
  assert.match(prompt, /ONLY a valid JSON object/);
});

test('scoreCountResults computes exact P/R/F1, normalizes IDs, and handles missing fields', () => {
  const close = (actual, expected) =>
    assert.ok(
      Math.abs(actual - expected) < 1e-9,
      `expected ${expected}, got ${actual}`
    );

  const gt = {
    wikitext103: { count: 2, paper_ids: ['a', 'b'] },
    long_range_arena: { count: 1, paper_ids: ['c'] },
    flash_attention: { count: 2, paper_ids: ['d', 'e'] },
    niah: { count: 1, paper_ids: ['f'] },
    swiglu_occurrences: {
      total_occurrences: 10,
      paper_count: 2,
      paper_ids: ['g', 'h'],
      per_paper: { g: 7, h: 3 },
    },
  };
  const model = {
    wikitext103: { count: 5, paper_ids: ['arXiv:a', ' b ', 'a', 'x'] },
    long_range_arena: {},
    flash_attention: { paper_ids: ['d', 'e', 'f'] },
    niah: { count: '1', paper_ids: ['arXiv: f'] },
    swiglu_occurrences: {
      total_occurrences: 8,
      paper_count: 2,
      paper_ids: ['g', 'z'],
      per_paper: { g: 5, z: 3 },
    },
  };

  const res = scoreCountResults(gt, model);

  // WikiText-103: deduped/arXiv-stripped 3 unique IDs, reported count 5
  const w = res.tasks.wikitext103;
  assert.equal(w.gt_count, 2);
  assert.equal(w.model_reported_count, 5);
  assert.equal(w.model_unique_id_count, 3);
  assert.equal(w.true_positives, 2);
  assert.deepEqual(w.false_positives, ['x']);
  assert.deepEqual(w.false_negatives, []);
  assert.equal(w.count_delta, 1);
  close(w.precision, 2 / 3);
  close(w.recall, 1);
  close(w.f1, 0.8);

  // Missing model entry: safe zeros, full false negatives
  const l = res.tasks.long_range_arena;
  assert.equal(l.model_reported_count, 0);
  assert.equal(l.model_unique_id_count, 0);
  assert.deepEqual(l.false_positives, []);
  assert.deepEqual(l.false_negatives, ['c']);
  assert.equal(l.count_delta, -1);
  assert.equal(l.precision, 0);
  assert.equal(l.recall, 0);
  assert.equal(l.f1, 0);

  // FlashAttention: no count field -> falls back to unique ID count 3
  const f = res.tasks.flash_attention;
  assert.equal(f.model_reported_count, 3);
  assert.deepEqual(f.false_positives, ['f']);
  assert.deepEqual(f.false_negatives, []);
  close(f.precision, 2 / 3);
  close(f.recall, 1);
  close(f.f1, 0.8);

  // NIAH: numeric string count accepted, arXiv prefix stripped
  const n = res.tasks.niah;
  assert.equal(n.model_reported_count, 1);
  assert.equal(n.model_unique_id_count, 1);
  assert.equal(n.true_positives, 1);
  close(n.f1, 1);

  // SwiGLU: paper-level P/R/F1 plus occurrence-level accuracy
  const s = res.tasks.swiglu_occurrences;
  assert.equal(s.gt_paper_count, 2);
  assert.equal(s.model_paper_count, 2);
  assert.equal(s.true_positives, 1);
  assert.deepEqual(s.false_positives, ['z']);
  assert.deepEqual(s.false_negatives, ['h']);
  close(s.precision, 0.5);
  close(s.recall, 0.5);
  close(s.f1, 0.5);
  assert.equal(s.gt_total_occurrences, 10);
  assert.equal(s.model_total_occurrences, 8);
  assert.equal(s.occurrence_delta, -2);
  assert.equal(s.occurrence_abs_error, 2);
  close(s.occurrence_accuracy, 0.8);
  assert.equal(s.per_paper_sum, 8);

  // Summary macros over the four doc_freq tasks
  close(res.summary.macro_doc_f1, (0.8 + 0 + 0.8 + 1) / 4);
  close(res.summary.macro_doc_precision, (2 / 3 + 0 + 2 / 3 + 1) / 4);
  close(res.summary.macro_doc_recall, 0.75);
  close(res.summary.swiglu_occurrence_accuracy, 0.8);

  // Missing / empty / null output handled safely
  const empty = scoreCountResults(gt, {});
  assert.equal(empty.tasks.wikitext103.precision, 0);
  assert.equal(empty.tasks.swiglu_occurrences.model_total_occurrences, 0);
  assert.equal(empty.tasks.swiglu_occurrences.per_paper_sum, undefined);
  assert.equal(empty.summary.swiglu_occurrence_accuracy, 0);
  assert.equal(scoreCountResults(gt, null).tasks.wikitext103.model_unique_id_count, 0);

  // total_occurrences missing falls back to per_paper sum
  const fallback = scoreCountResults(gt, {
    swiglu_occurrences: { per_paper: { g: 6, h: 2 } },
  });
  assert.equal(fallback.tasks.swiglu_occurrences.model_total_occurrences, 8);
  assert.equal(fallback.tasks.swiglu_occurrences.per_paper_sum, 8);
});

test('dedupConflicts keeps distinct quote spans on the same pair/type and drops identical duplicates', async () => {
  const { dedupConflicts } = await import('../src/verify.mjs');
  const mavit = {
    type: 'baseline_drift',
    paperA: { id: '2507.00698', quote: 'MAViT-S achieves an accuracy of 84.7' },
    paperB: { id: '2601.07832', quote: 'MAViT-S & 27M & 4.6G & 84.3' },
  };
  const ravlt = {
    type: 'baseline_drift',
    paperA: { id: '2507.00698', quote: 'RAVLT-T & Linear & 15 & 2.4 & 82.8' },
    paperB: { id: '2601.07832', quote: 'RAVLT-T & 15M & 2.4G & 82.3' },
  };
  const swappedDup = {
    type: 'baseline_drift',
    paperA: { id: '2601.07832', quote: 'MAViT-S  &  27M & 4.6G & 84.3' },
    paperB: { id: '2507.00698', quote: 'MAViT-S achieves an accuracy of 84.7' },
  };
  assert.equal(dedupConflicts([mavit, ravlt]).length, 2);
  assert.equal(dedupConflicts([ravlt, mavit]).length, 2);
  assert.equal(dedupConflicts([mavit, ravlt, mavit, swappedDup]).length, 2);
});
