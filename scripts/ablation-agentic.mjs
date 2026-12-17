#!/usr/bin/env node
/**
 * Arm 3: Agentic Multi-Query RAG ablation on the exact same 80-paper corpus,
 * same subq-savant-1.4 model, same conflict/drift prompt, and same verbatim + Snap 1.3 verifier.
 * Step 1: Savant 1.4 sees the 80-paper tombstone digest and plans 6 targeted BM25 search queries.
 * Step 2: Retrieves top-60 chunks across those agent-planned queries.
 * Step 3: Extracts cross-paper conflicts + 1 closed-loop verbatim repair turn + Snap 1.3 scoring.
 */
import fs from 'node:fs';
import path from 'node:path';
import { jsonrepair } from 'jsonrepair';
import { loadCorpus } from '../src/corpus.mjs';
import { splitRefs } from '../src/pack.mjs';
import { buildConflictPrompt, buildConflictReminder } from '../src/prompt.mjs';
import { verifyFindings, demoteUnproven } from '../src/verify.mjs';
import { buildRepairFeedback } from '../src/repair.mjs';
import { runModelApi } from '../src/model.mjs';
import { verifySemanticWithSnap } from '../src/snap.mjs';

const corpusDir = process.argv[2] || '/home/ubuntu/workspace/corpus-80';
const findingsPath = process.argv[3] || 'results/80-papers/findings.json';
const outPath = process.argv[4] || 'results/80-papers/ablation_agentic.json';
const TOP_K = Number(process.env.RAG_TOP_K || 60);
const CHUNK_CHARS = 2000;
const OVERLAP = 200;

const tokenize = (s) =>
  String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter((w) => w.length > 1);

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
  for (const c of chunks) {
    for (const t of new Set(c.tokens)) df.set(t, (df.get(t) || 0) + 1);
  }
  const k1 = 1.5, b = 0.75;
  const scores = new Float64Array(N);
  for (const q of queries) {
    const qTerms = [...new Set(tokenize(q))];
    for (let i = 0; i < N; i++) {
      const c = chunks[i];
      const dl = c.tokens.length;
      const tf = new Map();
      for (const t of c.tokens) tf.set(t, (tf.get(t) || 0) + 1);
      let s = 0;
      for (const qt of qTerms) {
        const f = tf.get(qt) || 0;
        if (!f) continue;
        const idf = Math.log(1 + (N - (df.get(qt) || 0) + 0.5) / ((df.get(qt) || 0) + 0.5));
        s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * dl) / avgdl)));
      }
      if (s > scores[i]) scores[i] = s;
    }
  }
  return chunks.map((c, i) => ({ ...c, score: scores[i] })).sort((a, b) => b.score - a.score).slice(0, topK);
}

function parseJson(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const s = t.indexOf('{');
  const slice = s >= 0 ? t.slice(s) : t;
  try { return JSON.parse(slice); } catch {}
  return JSON.parse(jsonrepair(slice));
}

const papers = loadCorpus(corpusDir);
const baseFindings = JSON.parse(fs.readFileSync(findingsPath, 'utf8'));
const digest = (baseFindings.tombstones || []).map((t) => ({
  paper: t.paper,
  method: t.fields?.method?.value || '',
  dataset: t.fields?.dataset?.value || '',
  metric: t.fields?.metric?.value || '',
  baseline_setup: t.fields?.baseline_setup?.value || '',
  seeds: t.fields?.seeds?.value || '',
}));

// Step 1: Agentic query planner
const planPrompt = `You are an agentic scientific auditor planning BM25 retrieval queries over ${papers.length} efficient-attention/SSM arXiv papers.
Below is the 80-paper digest:
${digest.map((d) => `- ${d.paper} | ${d.method} | ${d.dataset} | ${d.metric} | ${d.baseline_setup}`).join('\n')}

Plan exactly 6 diverse, high-recall search queries to uncover cross-paper citation telephone, baseline drift, incompatible baselines, metric aliasing, and split mismatches.
Return ONE JSON object only: {"queries":["q1","q2","q3","q4","q5","q6"]}`;

const planRes = await runModelApi({ prompt: planPrompt, files: [], timeoutMs: 5 * 60 * 1000, cacheKey: 'lineage-agentic-plan-v1' });
const plannedQueries = (parseJson(planRes.text).queries || []).slice(0, 6);
console.log('Agentic planned queries:', plannedQueries);

// Step 2: Retrieve top-K chunks
const allChunks = chunkPapers(papers);
const retrieved = bm25TopK(allChunks, plannedQueries, TOP_K);
const papersTouchedIds = [...new Set(retrieved.map((r) => r.paper))].sort();
console.log(`Agentic RAG retrieved ${retrieved.length}/${allChunks.length} chunks across ${papersTouchedIds.length}/${papers.length} papers`);

const ragContext = retrieved
  .map((c, idx) => `\n===== CHUNK ${idx + 1} | PAPER ${c.paper} | ${c.title} (offset ${c.offset}, bm25=${c.score.toFixed(2)}) =====\n${c.text}`)
  .join('\n');
const ragFile = path.join(path.dirname(outPath), '_agentic_rag_tmp.md');
fs.writeFileSync(ragFile, ragContext);

// Step 3: Extract + 1 cached repair turn
const prompt = buildConflictPrompt({ digest, paperCount: papers.length });
const res1 = await runModelApi({ prompt, files: [ragFile], reminder: buildConflictReminder(), timeoutMs: 10 * 60 * 1000, cacheKey: 'lineage-agentic-exec-v1' });
let candidates = parseJson(res1.text).conflicts || [];
let repairUsage = null;
const { ledger: l1 } = verifyFindings(papers, { tombstones: [], conflicts: candidates });
const fb = buildRepairFeedback(candidates, l1);
if (fb) {
  console.log(`Agentic RAG repair turn: fixing ${fb.count} quote mismatch(es)...`);
  const rep = await runModelApi({
    prompt,
    files: [ragFile],
    reminder: buildConflictReminder(),
    timeoutMs: 10 * 60 * 1000,
    cacheKey: 'lineage-agentic-exec-v1',
    extraMessages: [
      { role: 'assistant', content: res1.text },
      { role: 'user', content: fb.prompt },
    ],
  });
  repairUsage = rep.usage;
  try {
    const repParsed = parseJson(rep.text);
    if (Array.isArray(repParsed.conflicts)) candidates = [...candidates, ...repParsed.conflicts];
  } catch {}
}

const ragFindings = { tombstones: [], conflicts: candidates };
const { ledger, proven, unproven } = verifyFindings(papers, ragFindings);
demoteUnproven(ragFindings, ledger);
const seen = new Set();
ragFindings.conflicts = ragFindings.conflicts.filter((c) => {
  const k = c.type + '|' + [c.paperA?.id, c.paperB?.id].sort().join('|');
  if (seen.has(k)) return false;
  seen.add(k);
  return true;
});

let snapSummary = null;
if (ragFindings.conflicts.length > 0 && process.env.SUBQ_API_KEY) {
  const { summary } = await verifySemanticWithSnap(ragFindings);
  snapSummary = summary;
}

// Compute flagship overlap against whole-corpus high-conf catches
const flagshipPairs = new Set(
  (baseFindings.conflicts || [])
    .filter((c) => (c.snap_confidence ?? 0) >= 0.75)
    .map((c) => [c.paperA?.id, c.paperB?.id].sort().join('|'))
);
const matchedFlagship = ragFindings.conflicts.filter((c) => flagshipPairs.has([c.paperA?.id, c.paperB?.id].sort().join('|'))).length;

const result = {
  date: new Date().toISOString().slice(0, 10),
  model: process.env.LINEAGE_MODEL_API || 'subq-savant-1.4',
  method: `Agentic 6-Query RAG (+1 cached repair turn), ${CHUNK_CHARS}-char chunks, top-${TOP_K}`,
  corpus_papers: papers.length,
  planned_queries: plannedQueries,
  total_chunks: allChunks.length,
  chunks_retrieved: retrieved.length,
  papers_touched: papersTouchedIds.length,
  papers_touched_ids: papersTouchedIds,
  prompt_tokens: (planRes.usage?.prompt_tokens || 0) + (res1.usage?.prompt_tokens || 0) + (repairUsage?.prompt_tokens || 0),
  cached_tokens: (res1.usage?.prompt_tokens_details?.cached_tokens || 0) + (repairUsage?.prompt_tokens_details?.cached_tokens || 0),
  verified_conflicts: ragFindings.conflicts.length,
  quotes_proven: proven,
  quotes_demoted: unproven,
  snap_high_conf: snapSummary?.conflictsHighConf || 0,
  snap_avg_conf: snapSummary?.avgConflictConf || 0,
  flagship_recalled: matchedFlagship,
  flagship_total: flagshipPairs.size,
  conflicts: ragFindings.conflicts,
  usage: { plan: planRes.usage, extract: res1.usage, repair: repairUsage },
  snap_summary: snapSummary,
};

fs.writeFileSync(outPath, JSON.stringify(result, null, 2));
fs.rmSync(ragFile, { force: true });
console.log('Saved Agentic RAG ablation ->', outPath);
console.log({
  papers_touched: `${result.papers_touched}/${result.corpus_papers}`,
  verified_conflicts: result.verified_conflicts,
  snap_high_conf: result.snap_high_conf,
  flagship_recalled: `${result.flagship_recalled}/${result.flagship_total}`,
  cached_tokens: result.cached_tokens,
});
