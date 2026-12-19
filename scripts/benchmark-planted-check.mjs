#!/usr/bin/env node
/**
 * Controlled Clean-Draft Planted-Errata Recall Benchmark.
 *
 * Draft: corpus-150/2601.07832 copied to /tmp/draft-2601.07832-planted and
 * corrupted with 3 pre-registered, verbatim-checked cross-paper errata.
 * Reference corpus: corpus-80 (never mutated).
 * Arms: whole-corpus check (default cache key), agentic 6-query RAG,
 *       neutral 6-query BM25 top-60 RAG.
 *
 * Dry-run validates the pre-registered ground truth, all 3 planted snippets,
 * all 3 reference quotes, the warm-cache pack identity, and neutral retrieval
 * without making any model call.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { jsonrepair } from 'jsonrepair';
import { loadCorpus } from '../src/corpus.mjs';
import { splitRefs, packPapers } from '../src/pack.mjs';
import { buildCheckPrompt, buildCheckReminder } from '../src/prompt.mjs';
import { verifyFindings, demoteUnproven, normalize } from '../src/verify.mjs';
import { runModelApi, buildCacheKey } from '../src/model.mjs';
import { verifySemanticWithSnap } from '../src/snap.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DRAFT_ID = '2601.07832';
const DRAFT_SRC = process.env.LINEAGE_DRAFT_SRC || path.resolve('corpus-150/2601.07832');
const PLANTED_DRAFT_DIR = '/tmp/draft-2601.07832-planted';
const CORPUS_SRC = process.env.LINEAGE_CORPUS_SRC || path.resolve('corpus-80');
const GROUND_TRUTH_PATH = path.join(ROOT, 'results/80-papers/planted_check_ground_truth.json');
const BENCHMARK_PATH = path.join(ROOT, 'results/80-papers/planted_check_benchmark.json');
const DIGEST_PATH = path.join(ROOT, 'results/80-papers/findings.json');
const RAW_DIR = path.join(ROOT, 'results/80-papers');
const EXISTING_CHECK_PACK = path.join(ROOT, 'results/80-papers/check-2601.07832/pack/context_1.md');
const BUDGET = 3_000_000;
const REF_BUDGET = Math.max(100000, BUDGET - 80000);
const TOP_K = 60;
const CHUNK_CHARS = 2000;
const OVERLAP = 200;

const PLANTED = [
  {
    id: 'planted-1',
    referencePaper: '2312.06635',
    type: 'citation_telephone',
    topic: 'GLA uses data-dependent gates',
    anchor: String.raw`gating mechanisms have been proposed to better control information flow.`,
    replacement: String.raw`gating mechanisms have been proposed to better control information flow. For instance, GLA~\citep{yang2024gatedlinearattentiontransformers} replaces such input-dependent gates with a fixed, data-independent decay matrix that is shared across all tokens.`,
    target_original: String.raw`gating mechanisms have been proposed to better control information flow.`,
    target_corrupted: String.raw`For instance, GLA~\citep{yang2024gatedlinearattentiontransformers} replaces such input-dependent gates with a fixed, data-independent decay matrix that is shared across all tokens.`,
    reference_quote: String.raw`a more expressive variant of linear attention with data-dependent gates.`,
    why: 'GLA is built on data-dependent gates that improve over RetNet data-independent decay; describing GLA as fixed and data-independent inverts its stated mechanism.',
    topic_keywords: ['gla', 'data-dependent', 'data-independent', 'gating', '2312.06635'],
    identifiers: ['data-independent', 'data independent'],
  },
  {
    id: 'planted-2',
    referencePaper: '2111.00396',
    type: 'baseline_drift',
    topic: 'S4 Long Range Arena average score',
    anchor: String.raw`More recently, state space models such as Mamba~\citep{mamba,mamba2}`,
    replacement: String.raw`As a long-range baseline, S4~\citep{gu2021efficiently} reports an original Long Range Arena average of 59.60, only marginally above the vanilla Transformer's 53.66. More recently, state space models such as Mamba~\citep{mamba,mamba2}`,
    target_original: String.raw`More recently, state space models such as Mamba~\citep{mamba,mamba2}`,
    target_corrupted: String.raw`As a long-range baseline, S4~\citep{gu2021efficiently} reports an original Long Range Arena average of 59.60, only marginally above the vanilla Transformer's 53.66.`,
    reference_quote: String.raw`outperforming all baselines on all tasks and averaging $80.48\%$ compared to less than \( 60\% \) for every baseline.`,
    why: 'S4 reports an original LRA average of 80.48 (86.09 in the updated table); 59.60 is only its ListOps column, so 59.60 understates the average by more than 20 points.',
    topic_keywords: ['s4', 'long range arena', 'lra', '59.60', '80.48', '86.09', '2111.00396'],
    identifiers: ['59.60', '59.6'],
  },
  {
    id: 'planted-3',
    referencePaper: '2312.00752',
    type: 'split_mismatch',
    topic: 'Mamba and Pythia training context length',
    anchor: String.raw`{The head number $M$ is set to 32 for MHLA with a training context length of 2048.}`,
    replacement: String.raw`{The head number $M$ is set to 32 for MHLA with a training context length of 2048.} In our baseline comparison, Mamba models are trained with a 1024-token context window, whereas Pythia models use 2048 tokens.`,
    target_original: String.raw`{The head number $M$ is set to 32 for MHLA with a training context length of 2048.}`,
    target_corrupted: String.raw`In our baseline comparison, Mamba models are trained with a 1024-token context window, whereas Pythia models use 2048 tokens.`,
    reference_quote: String.raw`(Note that Mamba and Pythia are trained with context length 2048, while RWKV was trained with context length 1024.)`,
    why: 'The Mamba paper states that Mamba and Pythia are both trained with context length 2048 while RWKV uses 1024; the draft swaps the context-length setup for Mamba and Pythia.',
    topic_keywords: ['mamba', 'pythia', 'context length', '2048', '1024', '2312.00752'],
    identifiers: ['1024'],
  },
];

const NEUTRAL_BM25_QUERIES = [
  'MHLA restoring expressivity of linear attention via token-level multi-head',
  'linear attention global context collapse attention rank',
  'multi-head linear attention query-conditioned KV summary mixing',
  'image classification image generation video generation FID ImageNet',
  'natural language processing language modeling perplexity MMLU LongBench',
  'gated linear attention Mamba state space model baseline comparison',
];

const STOP_WORDS = new Set([
  'that', 'the', 'and', 'with', 'into', 'from', 'this', 'these', 'for', 'are', 'was', 'were',
  'which', 'instead', 'including', 'based', 'only', 'also', 'than', 'then', 'their', 'there',
]);

const tokensOf = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));

function parseJson(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const start = t.indexOf('{');
  const slice = start >= 0 ? t.slice(start) : t;
  try { return JSON.parse(slice); } catch {}
  return JSON.parse(jsonrepair(slice));
}

async function callModel(opts, label) {
  const retryable = /empty content|fetch failed|ECONNRESET|ETIMEDOUT|EPIPE|429|rate limit/i;
  let lastErr;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      return await runModelApi(opts);
    } catch (e) {
      lastErr = e;
      if (!retryable.test(e.message) || attempt === 5) throw e;
      const waitMatch = e.message.match(/try again in (\d+)s/i);
      const waitMs = waitMatch ? (Number(waitMatch[1]) + 5) * 1000 : 15000;
      console.log(`${label}: transient API failure (${e.message}); retry ${attempt}/4 after ${Math.round(waitMs / 1000)}s`);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
  throw lastErr;
}

function groundTruthDoc() {
  return {
    generated_at: new Date().toISOString(),
    draft_source: DRAFT_SRC,
    draft_id: DRAFT_ID,
    corpus_source: CORPUS_SRC,
    corpus_papers: 80,
    errata: PLANTED.map((p) => ({
      id: p.id,
      draftPaper: DRAFT_ID,
      referencePaper: p.referencePaper,
      type: p.type,
      topic: p.topic,
      target_original: p.target_original,
      target_corrupted: p.target_corrupted,
      reference_quote: p.reference_quote,
      why: p.why,
      topic_keywords: p.topic_keywords,
      identifiers: p.identifiers,
    })),
  };
}

function writeOrValidateGroundTruth() {
  const doc = groundTruthDoc();
  if (fs.existsSync(GROUND_TRUTH_PATH)) {
    const existing = JSON.parse(fs.readFileSync(GROUND_TRUTH_PATH, 'utf8'));
    if (JSON.stringify(existing.errata) !== JSON.stringify(doc.errata)) {
      throw new Error('Existing planted_check_ground_truth.json differs from the pre-registered spec in the script');
    }
    return existing;
  }
  fs.mkdirSync(path.dirname(GROUND_TRUTH_PATH), { recursive: true });
  fs.writeFileSync(GROUND_TRUTH_PATH, JSON.stringify(doc, null, 2) + '\n');
  return doc;
}

function copyDirDereferenced(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    const st = fs.statSync(s);
    if (st.isDirectory()) copyDirDereferenced(s, d);
    else fs.copyFileSync(s, d);
  }
}

function preparePlantedDraft() {
  fs.rmSync(PLANTED_DRAFT_DIR, { recursive: true, force: true });
  copyDirDereferenced(DRAFT_SRC, PLANTED_DRAFT_DIR);
  const texPath = path.join(PLANTED_DRAFT_DIR, 'all.tex');
  const originalText = fs.readFileSync(texPath, 'utf8');
  const applied = [];
  let plantedText = originalText;
  for (const p of PLANTED) {
    const occurrences = plantedText.split(p.anchor).length - 1;
    if (occurrences !== 1) {
      throw new Error(`${p.id}: expected anchor exactly once in clean draft, found ${occurrences}`);
    }
    if (plantedText.includes(p.target_corrupted)) {
      throw new Error(`${p.id}: corrupted snippet already present before injection`);
    }
    plantedText = plantedText.replace(p.anchor, p.replacement);
    if (!plantedText.includes(p.target_corrupted)) {
      throw new Error(`${p.id}: corrupted snippet missing after injection`);
    }
    applied.push({ id: p.id, occurrences });
  }
  fs.writeFileSync(texPath, plantedText);
  return { text: plantedText, applied, originalText };
}

function validatePlanted(plantedText, draftDoc) {
  const refs = PLANTED.map((p) => p.referencePaper);
  if (new Set(refs).size !== 3) throw new Error('reference papers are not 3 distinct IDs');
  for (const p of PLANTED) {
    const plantedCount = plantedText.split(p.target_corrupted).length - 1;
    if (plantedCount !== 1) throw new Error(`${p.id}: planted snippet occurs ${plantedCount} times in planted draft`);
    const refText = fs.readFileSync(path.join(CORPUS_SRC, p.referencePaper, 'all.tex'), 'utf8');
    if (!refText.includes(p.reference_quote)) {
      throw new Error(`${p.id}: reference quote missing verbatim in ${p.referencePaper}`);
    }
    const cleanText = fs.readFileSync(path.join(DRAFT_SRC, 'all.tex'), 'utf8');
    if (!cleanText.includes(p.target_original)) {
      throw new Error(`${p.id}: target_original missing in clean draft`);
    }
    if (cleanText.includes(p.target_corrupted)) {
      throw new Error(`${p.id}: target_corrupted already present in clean draft`);
    }
  }
  if (!draftDoc.errata || draftDoc.errata.length !== 3) throw new Error('ground truth must contain 3 errata');
}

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
  const tfs = chunks.map((c) => {
    const m = new Map();
    for (const w of c.tokens) m.set(w, (m.get(w) || 0) + 1);
    for (const w of m.keys()) df.set(w, (df.get(w) || 0) + 1);
    return m;
  });
  const k1 = 1.5, b = 0.75;
  const best = new Float64Array(N);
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
      if (score > best[i]) best[i] = score;
    }
  }
  return chunks.map((c, i) => ({ ...c, score: best[i] })).sort((a, b) => b.score - a.score).slice(0, topK);
}

function saveRaw(name, text) {
  const p = path.join(RAW_DIR, name);
  fs.writeFileSync(p, text ?? '');
  return path.relative(ROOT, p);
}

function buildDigest() {
  const base = JSON.parse(fs.readFileSync(DIGEST_PATH, 'utf8'));
  return (base.tombstones || []).map((t) => ({
    paper: t.paper,
    method: t.fields?.method?.value || '',
    dataset: t.fields?.dataset?.value || '',
    metric: t.fields?.metric?.value || '',
    baseline_setup: t.fields?.baseline_setup?.value || '',
    seeds: t.fields?.seeds?.value || '',
  }));
}

function buildDraftObject(plantedText) {
  return { id: DRAFT_ID, title: DRAFT_ID, text: plantedText };
}

function checkPromptFor(draft, refCount) {
  const draftBlock = `===== CANDIDATE DRAFT ${draft.id} | ${draft.title || draft.id} =====\n${draft.text}`;
  return buildCheckPrompt({ draft, refCount }) + '\n\n' + draftBlock;
}

function verifyArm(papers, draft, candidates) {
  const ordered = [draft, ...papers];
  const findings = { tombstones: [], conflicts: structuredClone(candidates) };
  const { ledger, proven, unproven } = verifyFindings(ordered, findings);
  demoteUnproven(findings, ledger);
  const seen = new Set();
  findings.conflicts = findings.conflicts.filter((c) => {
    const k = c.type + '|' + [c.paperA?.id || '', c.paperB?.id || ''].sort().join('|');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { findings, ledger, proven, unproven };
}

function scoreArm(conflicts, errata) {
  const matchedConflictIndices = new Set();
  const details = errata.map((gt) => {
    let matchedIndex = null;
    let hitType = null;
    let bestOverlap = 0;
    let bestQuoteMatched = false;
    let bestIdentifies = false;
    const gtTokens = tokensOf(gt.target_corrupted);
    const gtNorm = normalize(gt.target_corrupted);
    for (let idx = 0; idx < conflicts.length; idx++) {
      const c = conflicts[idx];
      const sides = [c.paperA, c.paperB].filter(Boolean);
      const draftSide = sides.find((s) => s.id === DRAFT_ID);
      const refSide = sides.find((s) => s.id === gt.referencePaper);
      if (!draftSide || !refSide) continue;
      const qNorm = normalize(draftSide.quote || '');
      const qTokens = new Set(tokensOf(qNorm));
      const shared = gtTokens.filter((t) => qTokens.has(t)).length;
      const overlap = gtTokens.length ? shared / gtTokens.length : 0;
      const quoteMatched =
        (qNorm && (qNorm.includes(gtNorm) || (gtNorm.includes(qNorm) && qNorm.length >= 35))) ||
        overlap >= 0.5;
      const idText = [draftSide.quote || '', draftSide.claim || '', c.why || ''].join(' ').toLowerCase();
      const identifies = (gt.identifiers || []).some((k) => idText.includes(String(k).toLowerCase()));
      if (!quoteMatched && !identifies) continue;
      if (matchedIndex === null || overlap >= bestOverlap) {
        matchedIndex = idx;
        hitType = quoteMatched ? 'quote' : 'claim_identifier';
        bestOverlap = overlap;
        bestQuoteMatched = quoteMatched;
        bestIdentifies = identifies;
      }
    }
    if (matchedIndex !== null) matchedConflictIndices.add(matchedIndex);
    return {
      id: gt.id,
      referencePaper: gt.referencePaper,
      type: gt.type,
      hit: matchedIndex !== null,
      hit_type: hitType,
      matched_conflict_index: matchedIndex,
      best_quote_overlap: Number(bestOverlap.toFixed(3)),
      quote_matched: bestQuoteMatched,
      identifier_matched: bestIdentifies,
    };
  });
  const hits = details.filter((d) => d.hit).length;
  const matchedConflicts = matchedConflictIndices.size;
  const verifiedConflicts = conflicts.length;
  return {
    hits,
    total: errata.length,
    recall: Number((hits / errata.length).toFixed(4)),
    recall_fraction: `${hits}/${errata.length}`,
    verified_conflicts: verifiedConflicts,
    matched_conflicts: matchedConflicts,
    false_positives: Math.max(0, verifiedConflicts - matchedConflicts),
    precision: verifiedConflicts > 0 ? Number((matchedConflicts / verifiedConflicts).toFixed(4)) : null,
    details,
  };
}

async function snapScore(findings) {
  if (!findings.conflicts.length) return null;
  const { summary } = await verifySemanticWithSnap(findings);
  return summary;
}

async function runWholeCorpusArm({ papers, plantedText }) {
  const draft = buildDraftObject(plantedText);
  const packed = packPapers(papers, { budget: REF_BUDGET });
  if (packed.entries.length !== 80) throw new Error(`Arm 1 pack entries ${packed.entries.length} != 80`);
  if (packed.files.length !== 1) throw new Error(`Arm 1 expected 1 pack file, got ${packed.files.length}`);
  const packDir = path.join(PLANTED_DRAFT_DIR, '.pack');
  fs.rmSync(packDir, { recursive: true, force: true });
  fs.mkdirSync(packDir, { recursive: true });
  const files = packed.files.map((f, i) => {
    const p = path.join(packDir, `context_${i + 1}.md`);
    fs.writeFileSync(p, f.text);
    return p;
  });
  const prompt = checkPromptFor(draft, papers.length);
  const res = await callModel({
    prompt,
    files,
    reminder: buildCheckReminder(draft.id),
    timeoutMs: 30 * 60 * 1000,
  }, 'Arm 1');
  const raw_file = saveRaw('planted_check_arm1_whole_raw.txt', res.text);
  const parsed = parseJson(res.text);
  const candidates = (parsed.conflicts || []).filter(
    (c) => c.paperA?.id === draft.id || c.paperB?.id === draft.id
  );
  const { findings, proven, unproven } = verifyArm(papers, draft, candidates);
  const snap = await snapScore(findings);
  return {
    arm: 'Whole-Corpus lineage check (default cache key)',
    method: 'Exact buildCheckPrompt + packPapers(80 refs, budget 2,920,000) + default buildCacheKey; default cache key matches the warm check-2601.07832 pack',
    pack_file_bytes: fs.statSync(files[0]).size,
    packed_tokens: packed.used,
    cache_key: res.cacheKey,
    raw_file,
    usage: res.usage,
    prompt_tokens: res.usage?.prompt_tokens || 0,
    completion_tokens: res.usage?.completion_tokens || 0,
    total_tokens: res.usage?.total_tokens || 0,
    cached_tokens: res.usage?.prompt_tokens_details?.cached_tokens || 0,
    snap,
    candidates_returned: candidates.length,
    verified_conflicts: findings.conflicts.length,
    quotes_proven: proven,
    quotes_demoted: unproven,
    conflicts: findings.conflicts,
  };
}

async function runAgenticRagArm({ papers, plantedText, digest }) {
  const draft = buildDraftObject(plantedText);
  const planPrompt = `You are an agentic scientific auditor planning BM25 retrieval queries over ${papers.length} efficient-attention/SSM arXiv papers.
Below is the 80-paper digest:
${digest.map((d) => `- ${d.paper} | ${d.method} | dataset: ${d.dataset} | metric: ${d.metric} | baseline: ${d.baseline_setup} | seeds: ${d.seeds}`).join('\n')}

Below is the candidate draft under audit (${draft.id}). Plan exactly 6 diverse, high-recall search queries that retrieve the reference-paper passages needed to verify every factual, citation, mechanism, baseline, parameter-count, metric, and evaluation-setup claim in the draft.
Do not assume any answer; plan queries from the draft and digest content alone.
Return ONE JSON object only: {"queries":["q1","q2","q3","q4","q5","q6"]}

DRAFT:
${draft.text}`;
  const planRes = await callModel({
    prompt: planPrompt,
    files: [],
    timeoutMs: 5 * 60 * 1000,
    cacheKey: 'lineage-planted-check-agentic-plan-v1',
  }, 'Arm 2 planner');
  const plan_raw_file = saveRaw('planted_check_arm2_plan_raw.txt', planRes.text);
  const plannedQueries = (parseJson(planRes.text).queries || []).slice(0, 6);
  if (!plannedQueries.length) throw new Error('Arm 2 planner returned no queries');

  const allChunks = chunkPapers(papers);
  const retrieved = bm25TopK(allChunks, plannedQueries, TOP_K);
  const touched = [...new Set(retrieved.map((r) => r.paper))].sort();
  const ragContext = retrieved
    .map((c, idx) => `\n===== CHUNK ${idx + 1} | PAPER ${c.paper} | ${c.title} (offset ${c.offset}, bm25=${c.score.toFixed(2)}) =====\n${c.text}`)
    .join('\n');
  const ragFile = path.join(PLANTED_DRAFT_DIR, '.agentic_rag_context.md');
  fs.writeFileSync(ragFile, ragContext);
  const prompt = checkPromptFor(draft, papers.length);
  const res = await callModel({
    prompt,
    files: [ragFile],
    reminder: buildCheckReminder(draft.id),
    timeoutMs: 25 * 60 * 1000,
  }, 'Arm 2 extract');
  const extract_raw_file = saveRaw('planted_check_arm2_extract_raw.txt', res.text);
  const parsed = parseJson(res.text);
  const candidates = (parsed.conflicts || []).filter(
    (c) => c.paperA?.id === draft.id || c.paperB?.id === draft.id
  );
  const { findings, proven, unproven } = verifyArm(papers, draft, candidates);
  const snap = await snapScore(findings);
  const promptTokens = (planRes.usage?.prompt_tokens || 0) + (res.usage?.prompt_tokens || 0);
  const completionTokens = (planRes.usage?.completion_tokens || 0) + (res.usage?.completion_tokens || 0);
  const cachedTokens =
    (planRes.usage?.prompt_tokens_details?.cached_tokens || 0) +
    (res.usage?.prompt_tokens_details?.cached_tokens || 0);
  return {
    arm: 'Agentic 6-Query RAG lineage check',
    method: `Savant plans 6 queries from planted draft + 80-paper digest, then BM25 Okapi top-${TOP_K} over ${CHUNK_CHARS}-char chunks from corpus-80 + exact buildCheckPrompt`,
    planned_queries: plannedQueries,
    plan_raw_file,
    extract_raw_file,
    total_chunks: allChunks.length,
    chunks_retrieved: retrieved.length,
    papers_touched: touched.length,
    papers_touched_ids: touched,
    usage: { plan: planRes.usage, extract: res.usage },
    cache_key: res.cacheKey,
    prompt_tokens: promptTokens,
    completion_tokens: completionTokens,
    total_tokens: (planRes.usage?.total_tokens || 0) + (res.usage?.total_tokens || 0),
    cached_tokens: cachedTokens,
    snap,
    candidates_returned: candidates.length,
    verified_conflicts: findings.conflicts.length,
    quotes_proven: proven,
    quotes_demoted: unproven,
    conflicts: findings.conflicts,
  };
}

async function runBm25RagArm({ papers, plantedText }) {
  const draft = buildDraftObject(plantedText);
  const allChunks = chunkPapers(papers);
  const retrieved = bm25TopK(allChunks, NEUTRAL_BM25_QUERIES, TOP_K);
  const touched = [...new Set(retrieved.map((r) => r.paper))].sort();
  const ragContext = retrieved
    .map((c, idx) => `\n\n===== CHUNK ${idx + 1} | PAPER ${c.paper} | offset ${c.offset} =====\n${c.text}`)
    .join('');
  const ragFile = path.join(PLANTED_DRAFT_DIR, '.bm25_rag_context.md');
  fs.writeFileSync(ragFile, ragContext);
  const prompt = checkPromptFor(draft, papers.length);
  const res = await callModel({
    prompt,
    files: [ragFile],
    reminder: buildCheckReminder(draft.id),
    timeoutMs: 25 * 60 * 1000,
  }, 'Arm 3');
  const raw_file = saveRaw('planted_check_arm3_bm25_raw.txt', res.text);
  const parsed = parseJson(res.text);
  const candidates = (parsed.conflicts || []).filter(
    (c) => c.paperA?.id === draft.id || c.paperB?.id === draft.id
  );
  const { findings, proven, unproven } = verifyArm(papers, draft, candidates);
  const snap = await snapScore(findings);
  return {
    arm: `BM25 Top-${TOP_K} RAG lineage check (6 neutral draft-derived queries)`,
    method: `BM25 Okapi (k1=1.5, b=0.75), ${CHUNK_CHARS}-char chunks, top-${TOP_K} across 6 neutral queries derived only from draft title/headings/keywords + exact buildCheckPrompt`,
    queries: NEUTRAL_BM25_QUERIES,
    total_chunks: allChunks.length,
    chunks_retrieved: retrieved.length,
    papers_touched: touched.length,
    papers_touched_ids: touched,
    raw_file,
    cache_key: res.cacheKey,
    usage: res.usage,
    prompt_tokens: res.usage?.prompt_tokens || 0,
    completion_tokens: res.usage?.completion_tokens || 0,
    total_tokens: res.usage?.total_tokens || 0,
    cached_tokens: res.usage?.prompt_tokens_details?.cached_tokens || 0,
    snap,
    candidates_returned: candidates.length,
    verified_conflicts: findings.conflicts.length,
    quotes_proven: proven,
    quotes_demoted: unproven,
    conflicts: findings.conflicts,
  };
}

function validateWarmCachePack(packed, files) {
  if (packed.files.length !== 1) throw new Error(`expected 1 pack file, got ${packed.files.length}`);
  const generated = files[0];
  if (path.basename(generated) !== 'context_1.md') throw new Error('pack basename is not context_1.md');
  if (!fs.existsSync(EXISTING_CHECK_PACK)) {
    console.log('warm-cache pack reference not found; skipping byte comparison');
    return;
  }
  const existingBytes = fs.statSync(EXISTING_CHECK_PACK).size;
  const generatedBytes = fs.statSync(generated).size;
  if (existingBytes !== generatedBytes) {
    throw new Error(`Arm 1 pack size ${generatedBytes} != warm check pack size ${existingBytes}`);
  }
  const hash = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  const existingHash = hash(EXISTING_CHECK_PACK);
  const generatedHash = hash(generated);
  if (existingHash !== generatedHash) {
    throw new Error('Arm 1 pack content hash differs from warm check-2601.07832 pack');
  }
  const existingKey = buildCacheKey([EXISTING_CHECK_PACK], '');
  const generatedKey = buildCacheKey([generated], '');
  if (existingKey !== generatedKey) throw new Error(`default cache key mismatch: ${generatedKey} != ${existingKey}`);
  console.log(`warm-cache pack: byte-identical (${generatedBytes} bytes) | default cache key ${generatedKey}`);
}

function writePartial(doc) {
  fs.mkdirSync(path.dirname(BENCHMARK_PATH), { recursive: true });
  fs.writeFileSync(BENCHMARK_PATH, JSON.stringify(doc, null, 2) + '\n');
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const gtDoc = writeOrValidateGroundTruth();
  console.log(`ground truth: ${gtDoc.errata.length} pre-registered errata -> ${path.relative(ROOT, GROUND_TRUTH_PATH)}`);

  let papers, planted, packed;
  try {
    const prep = preparePlantedDraft();
    planted = prep.text;
    validatePlanted(planted, gtDoc);
    console.log(`planted draft: ${prep.applied.length}/3 exact injections applied to copy of ${DRAFT_ID}`);
    console.log('planted snippets: 3/3 verified verbatim in planted draft');
    console.log('reference quotes: 3/3 verified verbatim in corpus-80');

    papers = loadCorpus(CORPUS_SRC);
    if (papers.length !== 80) throw new Error(`expected 80 reference papers, got ${papers.length}`);
    if (papers.some((p) => p.id === DRAFT_ID)) throw new Error('draft id unexpectedly present in corpus-80');

    packed = packPapers(papers, { budget: REF_BUDGET });
    const packDir = path.join(PLANTED_DRAFT_DIR, '.pack');
    fs.rmSync(packDir, { recursive: true, force: true });
    fs.mkdirSync(packDir, { recursive: true });
    const files = packed.files.map((f, i) => {
      const p = path.join(packDir, `context_${i + 1}.md`);
      fs.writeFileSync(p, f.text);
      return p;
    });
    validateWarmCachePack(packed, files);

    const draftObj = buildDraftObject(planted);
    const prompt = checkPromptFor(draftObj, papers.length);
    if (!prompt.includes('CANDIDATE MANUSCRIPT UNDER AUDIT') || !prompt.includes(DRAFT_ID)) {
      throw new Error('buildCheckPrompt assembly failed');
    }

    const allChunks = chunkPapers(papers);
    const neutralRetrieved = bm25TopK(allChunks, NEUTRAL_BM25_QUERIES, TOP_K);
    const neutralTouched = [...new Set(neutralRetrieved.map((r) => r.paper))].sort();
    const refsInNeutral = PLANTED.filter((p) => neutralTouched.includes(p.referencePaper)).map((p) => p.id);
    console.log(`corpus-80: ${papers.length} papers | ${allChunks.length} chunks | neutral top-${TOP_K} touches ${neutralTouched.length} papers | refs touched: ${refsInNeutral.length}/3 (${refsInNeutral.join(', ') || 'none'})`);

    if (dryRun) {
      console.log('dry-run OK: no model calls made');
      return;
    }

    let digest;
    try {
      digest = buildDigest();
      if (digest.length !== 80) throw new Error(`digest has ${digest.length} papers`);
    } catch (e) {
      throw new Error(`failed to build 80-paper digest from ${DIGEST_PATH}: ${e.message}`);
    }

    const doc = {
      status: 'running',
      started_at: new Date().toISOString(),
      model: process.env.LINEAGE_MODEL_API || 'subq-savant-1.4',
      reasoning_effort: process.env.LINEAGE_EFFORT || 'medium',
      max_tokens_env: process.env.LINEAGE_MAX_TOKENS || null,
      stream: process.env.LINEAGE_STREAM !== '0',
      draft_id: DRAFT_ID,
      draft_source: DRAFT_SRC,
      planted_draft_dir: PLANTED_DRAFT_DIR,
      corpus_dir: CORPUS_SRC,
      corpus_papers: papers.length,
      ground_truth_file: path.relative(ROOT, GROUND_TRUTH_PATH),
      arms: {},
    };
    writePartial(doc);

    console.log('\n=== Arm 1: Whole-Corpus lineage check ===');
    doc.arms.whole_corpus = await runWholeCorpusArm({ papers, plantedText: planted });
    doc.arms.whole_corpus.score = scoreArm(doc.arms.whole_corpus.conflicts, gtDoc.errata);
    console.log('Arm 1:', {
      verified_conflicts: doc.arms.whole_corpus.verified_conflicts,
      recall: doc.arms.whole_corpus.score.recall_fraction,
      precision: doc.arms.whole_corpus.score.precision,
      prompt_tokens: doc.arms.whole_corpus.prompt_tokens,
      cached_tokens: doc.arms.whole_corpus.cached_tokens,
    });
    writePartial(doc);

    console.log('\n=== Arm 2: Agentic 6-Query RAG lineage check ===');
    doc.arms.agentic_rag = await runAgenticRagArm({ papers, plantedText: planted, digest });
    doc.arms.agentic_rag.score = scoreArm(doc.arms.agentic_rag.conflicts, gtDoc.errata);
    console.log('Arm 2:', {
      papers_touched: `${doc.arms.agentic_rag.papers_touched}/80`,
      verified_conflicts: doc.arms.agentic_rag.verified_conflicts,
      recall: doc.arms.agentic_rag.score.recall_fraction,
      precision: doc.arms.agentic_rag.score.precision,
      prompt_tokens: doc.arms.agentic_rag.prompt_tokens,
    });
    writePartial(doc);

    console.log('\n=== Arm 3: Neutral BM25 Top-60 RAG lineage check ===');
    doc.arms.bm25_rag = await runBm25RagArm({ papers, plantedText: planted });
    doc.arms.bm25_rag.score = scoreArm(doc.arms.bm25_rag.conflicts, gtDoc.errata);
    console.log('Arm 3:', {
      papers_touched: `${doc.arms.bm25_rag.papers_touched}/80`,
      verified_conflicts: doc.arms.bm25_rag.verified_conflicts,
      recall: doc.arms.bm25_rag.score.recall_fraction,
      precision: doc.arms.bm25_rag.score.precision,
      prompt_tokens: doc.arms.bm25_rag.prompt_tokens,
    });

    doc.hit_matrix = gtDoc.errata.map((gt) => ({
      id: gt.id,
      referencePaper: gt.referencePaper,
      type: gt.type,
      topic: gt.topic,
      whole_corpus: doc.arms.whole_corpus.score.details.find((d) => d.id === gt.id),
      agentic_rag: doc.arms.agentic_rag.score.details.find((d) => d.id === gt.id),
      bm25_rag: doc.arms.bm25_rag.score.details.find((d) => d.id === gt.id),
    }));
    doc.summary = {
      total_errata: gtDoc.errata.length,
      whole_corpus: {
        hits: doc.arms.whole_corpus.score.hits,
        recall: doc.arms.whole_corpus.score.recall,
        recall_fraction: doc.arms.whole_corpus.score.recall_fraction,
        precision: doc.arms.whole_corpus.score.precision,
        verified_conflicts: doc.arms.whole_corpus.verified_conflicts,
        prompt_tokens: doc.arms.whole_corpus.prompt_tokens,
        cached_tokens: doc.arms.whole_corpus.cached_tokens,
      },
      agentic_rag: {
        hits: doc.arms.agentic_rag.score.hits,
        recall: doc.arms.agentic_rag.score.recall,
        recall_fraction: doc.arms.agentic_rag.score.recall_fraction,
        precision: doc.arms.agentic_rag.score.precision,
        verified_conflicts: doc.arms.agentic_rag.verified_conflicts,
        prompt_tokens: doc.arms.agentic_rag.prompt_tokens,
        cached_tokens: doc.arms.agentic_rag.cached_tokens,
      },
      bm25_rag: {
        hits: doc.arms.bm25_rag.score.hits,
        recall: doc.arms.bm25_rag.score.recall,
        recall_fraction: doc.arms.bm25_rag.score.recall_fraction,
        precision: doc.arms.bm25_rag.score.precision,
        verified_conflicts: doc.arms.bm25_rag.verified_conflicts,
        prompt_tokens: doc.arms.bm25_rag.prompt_tokens,
        cached_tokens: doc.arms.bm25_rag.cached_tokens,
      },
    };
    doc.status = 'complete';
    doc.completed_at = new Date().toISOString();
    writePartial(doc);
    console.log('\nSaved benchmark ->', path.relative(ROOT, BENCHMARK_PATH));
    console.log('Summary:', JSON.stringify(doc.summary, null, 2));
  } finally {
    fs.rmSync(PLANTED_DRAFT_DIR, { recursive: true, force: true });
  }
}

await main();
