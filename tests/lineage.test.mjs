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
