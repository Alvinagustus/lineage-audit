#!/usr/bin/env node
/**
 * Controlled BM25 Top-K Chunk Retrieval ablation against the exact same 80-paper corpus,
 * same subq-savant-1.4 model, same conflict/drift prompt, and same verbatim + Snap 1.3 verifier.
 */
import fs from 'node:fs';
import path from 'node:path';
import { jsonrepair } from 'jsonrepair';
import { loadCorpus } from '../src/corpus.mjs';
import { splitRefs } from '../src/pack.mjs';
import { buildConflictPrompt, buildConflictReminder } from '../src/prompt.mjs';
import { verifyFindings, demoteUnproven } from '../src/verify.mjs';
import { runModelApi } from '../src/model.mjs';
import { verifySemanticWithSnap } from '../src/snap.mjs';

const corpusDir = process.argv[2] || '/tmp/corpus-80';
const findingsPath = process.argv[3] || 'results/80-papers/findings.json';
const outPath = process.argv[4] || 'results/80-papers/ablation_rag.json';
const TOP_K = Number(process.env.RAG_TOP_K || 60); // ~30K tokens (60 x ~500-token chunks)
const CHUNK_CHARS = 2000;
const OVERLAP = 200;

const QUERIES = [
  'linear attention baseline comparison hyperparameter perplexity accuracy',
  'MMLU zero-shot 5-shot evaluation benchmark metric normalization',
  'exploding gradients unstable convergence training loss linear transformer',
  'Mamba selective state space gating data-dependent GLA',
  'LRA Long Range Arena S4 DSS table results accuracy',
  'Swin Transformer ImageNet parameters accuracy baseline',
];

const tokenize = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 1);

function chunkPapers(papers) {
  const chunks = [];
  for (const p of papers) {
    const { body } = splitRefs(p.text);
    for (let i = 0; i < body.length; i += CHUNK_CHARS - OVERLAP) {
      const text = body.slice(i, i + CHUNK_CHARS);
      if (text.trim().length < 80) continue;
      chunks.push({ paper: p.id, title: p.title, offset: i, text, tokens: tokenize(text) });
    }
  }
  return chunks;
}

function bm25TopK(chunks, queries, topK) {
  const N = chunks.length;
  const avgdl = chunks.reduce((a, c) => a + c.tokens.length, 0) / Math.max(N, 1);
  const df = new Map();
  const tfs = chunks.map((c) => {
    const m = new Map();
    for (const w of c.tokens) m.set(w, (m.get(w) || 0) + 1);
    for (const w of m.keys()) df.set(w, (df.get(w) || 0) + 1);
    return m;
  });
  const k1 = 1.5, b = 0.75;
  const bestScore = new Float64Array(N);
  for (const q of queries) {
    const qTerms = [...new Set(tokenize(q))];
    for (let i = 0; i < N; i++) {
      const dl = chunks[i].tokens.length;
      const tfMap = tfs[i];
      let score = 0;
      for (const term of qTerms) {
        const tf = tfMap.get(term) || 0;
        if (!tf) continue;
        const n = df.get(term) || 0;
        const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
        score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * dl) / avgdl)));
      }
      if (score > bestScore[i]) bestScore[i] = score;
    }
  }
  return chunks
    .map((c, i) => ({ ...c, score: bestScore[i] }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

function parseJson(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const start = t.indexOf('{');
  const slice = start >= 0 ? t.slice(start) : t;
  try { return JSON.parse(slice); } catch {}
  return JSON.parse(jsonrepair(slice));
}

const papers = loadCorpus(corpusDir);
if (!papers.length) throw new Error('No papers in ' + corpusDir);
const baseFindings = JSON.parse(fs.readFileSync(findingsPath, 'utf8'));

const allChunks = chunkPapers(papers);
const retrieved = bm25TopK(allChunks, QUERIES, TOP_K);
const papersTouched = new Set(retrieved.map((c) => c.paper)).size;

const ragFile = '/tmp/ablation_rag_context.md';
const ragText = retrieved
  .map((c, idx) => `\n\n===== CHUNK ${idx + 1} | PAPER ${c.paper} | offset ${c.offset} =====\n${c.text}`)
  .join('');
fs.writeFileSync(ragFile, ragText);

const digest = (baseFindings.tombstones || []).map((t) => ({
  paper: t.paper,
  method: t.fields?.method?.value || '',
  dataset: t.fields?.dataset?.value || '',
  metric: t.fields?.metric?.value || '',
  baseline_setup: t.fields?.baseline_setup?.value || '',
  seeds: t.fields?.seeds?.value || '',
}));

const prompt = buildConflictPrompt({ digest, paperCount: papers.length });
console.log(`BM25 RAG ablation: ${allChunks.length} total chunks -> top ${retrieved.length} chunks across ${papersTouched}/${papers.length} papers (~${Math.ceil(ragText.length / 4)} est tokens)`);

const { text: raw, usage } = await runModelApi({
  prompt,
  files: [ragFile],
  reminder: buildConflictReminder(),
  timeoutMs: 15 * 60 * 1000,
});

const parsed = parseJson(raw);
const candidates = parsed.conflicts || [];
const ragFindings = { tombstones: [], conflicts: structuredClone(candidates) };
const { ledger, proven, unproven } = verifyFindings(papers, ragFindings);
demoteUnproven(ragFindings, ledger);

let snapSummary = null;
if (ragFindings.conflicts.length) {
  const { summary } = await verifySemanticWithSnap(ragFindings);
  snapSummary = summary;
}

const fullUsage = JSON.parse(fs.readFileSync(path.join(path.dirname(findingsPath), 'conflicts_usage.json'), 'utf8'));
const result = {
  date: new Date().toISOString().slice(0, 10),
  model: process.env.LINEAGE_MODEL_API || 'subq-savant-1.4',
  reasoning_effort: process.env.LINEAGE_EFFORT || 'high',
  corpus_papers: papers.length,
  rag_arm: {
    method: `BM25 Okapi (k1=1.5, b=0.75), ${CHUNK_CHARS}-char chunks, top-${TOP_K} across ${QUERIES.length} audit queries`,
    total_chunks: allChunks.length,
    chunks_retrieved: retrieved.length,
    papers_touched: papersTouched,
    papers_touched_ids: [...new Set(retrieved.map((r) => r.paper))].sort(),
    prompt_tokens: usage?.prompt_tokens || null,
    completion_tokens: usage?.completion_tokens || null,
    candidates_returned: candidates.length,
    verified_conflicts: ragFindings.conflicts.length,
    quotes_proven: proven,
    quotes_demoted: unproven,
    snap_high_conf: snapSummary?.conflictsHighConf || 0,
    snap_avg_conf: snapSummary?.avgConflictConf || 0,
    conflicts: ragFindings.conflicts,
    usage,
    snap_summary: snapSummary,
  },
  whole_corpus_arm: {
    method: 'SubQ Savant 1.4 whole-corpus (no chunking, no RAG)',
    prompt_tokens: fullUsage.prompt_tokens,
    completion_tokens: fullUsage.completion_tokens,
    verified_conflicts: (baseFindings.conflicts || []).length,
    snap_high_conf: baseFindings.snap?.conflictsHighConf || 0,
    snap_avg_conf: baseFindings.snap?.avgConflictConf || 0,
  },
};

fs.writeFileSync(outPath, JSON.stringify(result, null, 2));
fs.rmSync(ragFile, { force: true });
console.log('Saved ablation ->', outPath);
console.log('RAG arm:', {
  prompt_tokens: result.rag_arm.prompt_tokens,
  candidates: result.rag_arm.candidates_returned,
  verified: result.rag_arm.verified_conflicts,
  snap_high_conf: result.rag_arm.snap_high_conf,
});
console.log('Whole-corpus arm:', {
  prompt_tokens: result.whole_corpus_arm.prompt_tokens,
  verified: result.whole_corpus_arm.verified_conflicts,
  snap_high_conf: result.whole_corpus_arm.snap_high_conf,
});
