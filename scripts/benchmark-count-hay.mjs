#!/usr/bin/env node
/**
 * Track 4 ("Count the Hay" Level 3 Empirical Census) benchmark.
 * Computes exact ground truth over the packed corpus, asks SubQ Savant for a
 * whole-corpus count in one pass, and scores the response.
 *
 * Usage: node scripts/benchmark-count-hay.mjs <corpusDir> --out <outDir> [--budget 3000000] [--dry-run]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { jsonrepair } from 'jsonrepair';
import { loadCorpus } from '../src/corpus.mjs';
import { packPapers } from '../src/pack.mjs';
import { runModelApi } from '../src/model.mjs';
import {
  COUNT_TASKS,
  computeGroundTruth,
  buildCountPrompt,
  scoreCountResults,
} from '../src/count-hay.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadEnvIfNeeded() {
  if (process.env.SUBQ_API_KEY) return;
  const envPath = path.join(repoRoot, '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const stripped = line.startsWith('export ') ? line.slice(7).trim() : line;
    const eq = stripped.indexOf('=');
    if (eq <= 0) continue;
    const key = stripped.slice(0, eq).trim();
    if (!key) continue;
    let value = stripped.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvIfNeeded();

const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    budget: { type: 'string', default: '3000000' },
    'dry-run': { type: 'boolean', default: false },
  },
});

const corpusDir = positionals[0];
const outDir = flags.out;
if (!corpusDir || !outDir) {
  console.error(
    'Usage: node scripts/benchmark-count-hay.mjs <corpusDir> --out <outDir> [--budget 3000000] [--dry-run]'
  );
  process.exit(1);
}
const budget = Number(flags.budget) || 3000000;
const dryRun = Boolean(flags['dry-run']);

const papers = loadCorpus(corpusDir);
if (!papers.length) {
  console.error('No papers found in ' + corpusDir);
  process.exit(1);
}

const { entries, files, used } = packPapers(papers, { budget });
const groundTruth = computeGroundTruth(entries);

const meta = {
  track: 'track4-count-hay',
  date: new Date().toISOString(),
  corpus: path.basename(path.resolve(corpusDir)),
  corpus_papers: papers.length,
  budget,
  packed_tokens: used,
  packed_chunks: files.length,
  truncated_papers: entries.filter((e) => e.truncated).length,
  model_backend: 'api',
  model: process.env.LINEAGE_MODEL_API || 'subq-savant-1.4',
  reasoning_effort: process.env.LINEAGE_EFFORT || 'medium',
  dry_run: dryRun,
};

function fmt(x, digits = 3) {
  if (!Number.isFinite(x)) return 'n/a';
  return x.toFixed(digits);
}

function printGroundTruth(gt) {
  console.log('\n=== Track 4 ground truth ===');
  console.log(
    `${'task'.padEnd(20)} ${'kind'.padEnd(10)} ${'papers'.padStart(7)}  details`
  );
  console.log('-'.repeat(88));
  for (const task of COUNT_TASKS) {
    const g = gt[task.id] || {};
    if (task.kind === 'doc_freq') {
      const ids = g.paper_ids || [];
      const preview =
        ids.length <= 8
          ? ids.join(', ')
          : ids.slice(0, 8).join(', ') + ` ... (+${ids.length - 8} more)`;
      console.log(
        `${task.id.padEnd(20)} ${task.kind.padEnd(10)} ${String(g.count ?? 0).padStart(7)}  ${preview}`
      );
    } else {
      console.log(
        `${task.id.padEnd(20)} ${task.kind.padEnd(10)} ${String(g.paper_count ?? 0).padStart(7)}  total_occurrences=${g.total_occurrences ?? 0}`
      );
    }
  }
  console.log('');
}

function printComparison(scores) {
  console.log('\n=== Count the Hay: model vs ground truth ===');
  console.log(
    `${'task'.padEnd(20)} ${'GT'.padStart(5)} ${'model'.padStart(6)} ${'reported'.padStart(8)} ${'TP'.padStart(4)} ${'FP'.padStart(4)} ${'FN'.padStart(4)} ${'P'.padStart(6)} ${'R'.padStart(6)} ${'F1'.padStart(6)} ${'delta'.padStart(6)}`
  );
  console.log('-'.repeat(100));
  for (const task of COUNT_TASKS) {
    const s = scores.tasks[task.id];
    if (!s) continue;
    if (task.kind === 'doc_freq') {
      console.log(
        `${task.id.padEnd(20)} ${String(s.gt_count).padStart(5)} ${String(s.model_unique_id_count).padStart(6)} ${String(s.model_reported_count).padStart(8)} ${String(s.true_positives).padStart(4)} ${String(s.false_positives.length).padStart(4)} ${String(s.false_negatives.length).padStart(4)} ${fmt(s.precision).padStart(6)} ${fmt(s.recall).padStart(6)} ${fmt(s.f1).padStart(6)} ${String(s.count_delta).padStart(6)}`
      );
    } else {
      console.log(
        `${task.id.padEnd(20)} ${String(s.gt_paper_count).padStart(5)} ${String(s.model_paper_count).padStart(6)} ${'--'.padStart(8)} ${String(s.true_positives).padStart(4)} ${String(s.false_positives.length).padStart(4)} ${String(s.false_negatives.length).padStart(4)} ${fmt(s.precision).padStart(6)} ${fmt(s.recall).padStart(6)} ${fmt(s.f1).padStart(6)} ${String(s.model_paper_count - s.gt_paper_count).padStart(6)}`
      );
      console.log(
        `  occurrences: GT=${s.gt_total_occurrences} model=${s.model_total_occurrences} delta=${s.occurrence_delta} abs_error=${s.occurrence_abs_error} accuracy=${fmt(s.occurrence_accuracy)}${s.per_paper_sum !== undefined ? ` per_paper_sum=${s.per_paper_sum}` : ''}`
      );
    }
  }
  console.log('-'.repeat(100));
  console.log(
    `Macro doc-level: precision=${fmt(scores.summary.macro_doc_precision)} recall=${fmt(scores.summary.macro_doc_recall)} F1=${fmt(scores.summary.macro_doc_f1)} | SwiGLU occurrence accuracy=${fmt(scores.summary.swiglu_occurrence_accuracy)}`
  );
}

function parseModelJson(text) {
  const s = String(text || '');
  const candidates = [];
  for (const m of s.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) {
    if (m[1] && m[1].includes('{')) candidates.push(m[1].trim());
  }
  const first = s.indexOf('{');
  const last = s.lastIndexOf('}');
  if (first >= 0 && last > first) candidates.push(s.slice(first, last + 1));
  candidates.push(s);
  let lastErr;
  for (const c of candidates) {
    try { return JSON.parse(c); } catch {}
    try { return JSON.parse(jsonrepair(c)); } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('Could not parse JSON from model output');
}

fs.mkdirSync(outDir, { recursive: true });

if (dryRun) {
  const dryPath = path.join(outDir, 'count-hay-dryrun.json');
  fs.writeFileSync(dryPath, JSON.stringify({ meta, ground_truth: groundTruth }, null, 2));
  printGroundTruth(groundTruth);
  console.log(`Dry run saved -> ${dryPath}`);
  process.exit(0);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lineage-count-hay-'));
let result;
try {
  const packPaths = files.map((f, i) => {
    const p = path.join(tmpDir, `context_${i + 1}.md`);
    fs.writeFileSync(p, f.text);
    return p;
  });
  const prompt = buildCountPrompt(papers.length);
  const { text: raw, usage } = await runModelApi({
    prompt,
    files: packPaths,
    timeoutMs: 20 * 60 * 1000,
  });
  fs.writeFileSync(path.join(outDir, 'count-hay-raw.txt'), String(raw ?? ''));
  fs.writeFileSync(path.join(outDir, 'count-hay-usage.json'), JSON.stringify(usage || {}, null, 2));
  const modelOutput = parseModelJson(raw);
  const scores = scoreCountResults(groundTruth, modelOutput);
  result = {
    meta,
    usage,
    ground_truth: groundTruth,
    model_output: modelOutput,
    scores,
  };
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

const outPath = path.join(outDir, 'count-hay.json');
fs.writeFileSync(outPath, JSON.stringify(result, null, 2));
printComparison(result.scores);
console.log(`\nSaved -> ${outPath}`);
