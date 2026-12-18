/**
 * Track 4 ("Count the Hay" Level 3 Empirical Census).
 * Deterministic ground-truth counting and scoring helpers for whole-corpus
 * document-frequency and term-occurrence questions.
 */

export const COUNT_TASKS = [
  {
    id: 'wikitext103',
    kind: 'doc_freq',
    regex: /WikiText[\s-]?103/i,
    description: "papers containing 'WikiText-103' or 'WikiText 103' (case-insensitive)",
  },
  {
    id: 'long_range_arena',
    kind: 'doc_freq',
    regex: /Long Range Arena/i,
    description: "papers containing the spelled-out phrase 'Long Range Arena' (case-insensitive); standalone 'LRA' does not count",
  },
  {
    id: 'flash_attention',
    kind: 'doc_freq',
    regex: /FlashAttention/i,
    description: "papers containing the substring 'FlashAttention' (case-insensitive), including 'FlashAttention-2', 'FlashAttention2', etc.",
  },
  {
    id: 'niah',
    kind: 'doc_freq',
    regex: /\bNIAH\b|Needle[\s-]+in[\s-]+a[\s-]+Haystack/i,
    description: "papers containing standalone 'NIAH' or 'Needle-in-a-Haystack' / 'Needle in a Haystack' (case-insensitive)",
  },
  {
    id: 'swiglu_occurrences',
    kind: 'term_freq',
    regex: /SwiGLU/gi,
    description: "total occurrences of the substring 'SwiGLU' (case-insensitive) across all attached papers combined",
  },
];

function freshRegex(regex, forceGlobal = false) {
  let flags = regex.flags.replace(/[gy]/g, '');
  if (forceGlobal) flags += 'g';
  return new RegExp(regex.source, flags);
}

function countMatches(text, regex) {
  const matches = String(text || '').match(freshRegex(regex, true));
  return matches ? matches.length : 0;
}

const sortedUnique = (arr) => [...new Set(arr)].sort();

export function computeGroundTruth(entries = []) {
  const list = Array.isArray(entries) ? entries : [];
  const out = {};

  for (const task of COUNT_TASKS) {
    if (task.kind === 'doc_freq') {
      const matchRe = freshRegex(task.regex);
      const ids = [];
      for (const entry of list) {
        if (!entry || entry.id == null) continue;
        if (matchRe.test(String(entry.text ?? ''))) ids.push(String(entry.id));
      }
      const paper_ids = sortedUnique(ids);
      out[task.id] = { count: paper_ids.length, paper_ids };
    } else if (task.kind === 'term_freq') {
      const per_paper = {};
      let total = 0;
      for (const entry of list) {
        if (!entry || entry.id == null) continue;
        const n = countMatches(entry.text, task.regex);
        if (n > 0) {
          const id = String(entry.id);
          per_paper[id] = (per_paper[id] || 0) + n;
          total += n;
        }
      }
      const paper_ids = Object.keys(per_paper).sort();
      out[task.id] = {
        total_occurrences: total,
        paper_count: paper_ids.length,
        paper_ids,
        per_paper,
      };
    }
  }

  return out;
}

export function buildCountPrompt(paperCount) {
  return `Read the ${paperCount} research papers in the previous user message (marked with "===== PAPER <id> | <title> =====" headers) and answer these 5 counting questions across the entire corpus.

Rules:
- All matching is case-insensitive.
- Use the exact paper IDs from the "===== PAPER <id> | <title> =====" headers without any "arXiv:" prefix.
- Deduplicate and sort every paper_ids array.

Questions:
1. wikitext103: Which papers mention "WikiText-103" or "WikiText 103" (case-insensitive)? Give count and sorted paper_ids.
2. long_range_arena: Which papers contain the exact spelled-out phrase "Long Range Arena" (case-insensitive; exclude papers that only write "LRA" without spelling out "Long Range Arena")? Give count and sorted paper_ids.
3. flash_attention: Which papers contain the substring "FlashAttention" (case-insensitive, including FlashAttention-2, FlashAttention2, etc.)? Give count and sorted paper_ids.
4. niah: Which papers mention standalone "NIAH" or "Needle-in-a-Haystack" / "Needle in a Haystack" (case-insensitive)? Give count and sorted paper_ids.
5. swiglu_occurrences: Count every occurrence of the substring "SwiGLU" (case-insensitive) across all ${paperCount} papers combined, and list the paper_ids and per-paper counts.

Return ONLY a valid JSON object matching this exact schema (no prose, no markdown fences):
{
  "wikitext103": { "count": 0, "paper_ids": [] },
  "long_range_arena": { "count": 0, "paper_ids": [] },
  "flash_attention": { "count": 0, "paper_ids": [] },
  "niah": { "count": 0, "paper_ids": [] },
  "swiglu_occurrences": { "total_occurrences": 0, "paper_count": 0, "paper_ids": [], "per_paper": {} }
}`;
}

function normalizeIds(input) {
  const arr = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? [input]
      : [];
  const seen = new Set();
  for (const raw of arr) {
    if (raw === null || raw === undefined) continue;
    let id = String(raw).trim();
    id = id.replace(/^arxiv:\s*/i, '').trim();
    if (!id) continue;
    seen.add(id);
  }
  return [...seen].sort();
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function toFiniteNumber(v, fallback = 0) {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function prf(tp, predictedCount, gtCount) {
  const precision = predictedCount > 0 ? tp / predictedCount : 0;
  const recall = gtCount > 0 ? tp / gtCount : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  return { precision, recall, f1 };
}

export function scoreCountResults(groundTruth, modelOutput) {
  const gtAll = isPlainObject(groundTruth) ? groundTruth : {};
  const modelAll = isPlainObject(modelOutput) ? modelOutput : {};
  const tasks = {};

  for (const task of COUNT_TASKS) {
    const gtEntry = isPlainObject(gtAll[task.id]) ? gtAll[task.id] : {};
    const modelEntry = isPlainObject(modelAll[task.id]) ? modelAll[task.id] : {};

    if (task.kind === 'doc_freq') {
      const gtIds = normalizeIds(gtEntry.paper_ids);
      const modelIds = normalizeIds(modelEntry.paper_ids);
      const gtSet = new Set(gtIds);
      const modelSet = new Set(modelIds);

      const truePositives = modelIds.filter((id) => gtSet.has(id));
      const falsePositives = modelIds.filter((id) => !gtSet.has(id));
      const falseNegatives = gtIds.filter((id) => !modelSet.has(id));

      const gt_count = gtIds.length;
      const model_unique_id_count = modelIds.length;
      const model_reported_count =
        modelEntry.count !== undefined &&
        modelEntry.count !== null &&
        modelEntry.count !== '' &&
        Number.isFinite(Number(modelEntry.count))
          ? Number(modelEntry.count)
          : model_unique_id_count;

      const { precision, recall, f1 } = prf(
        truePositives.length,
        model_unique_id_count,
        gt_count
      );

      tasks[task.id] = {
        id: task.id,
        kind: task.kind,
        gt_count,
        model_reported_count,
        model_unique_id_count,
        true_positives: truePositives.length,
        false_positives: falsePositives,
        false_negatives: falseNegatives,
        precision,
        recall,
        f1,
        count_delta: model_unique_id_count - gt_count,
      };
    } else if (task.kind === 'term_freq') {
      const gtIds = normalizeIds(gtEntry.paper_ids);
      const modelIds = normalizeIds(modelEntry.paper_ids);
      const gtSet = new Set(gtIds);
      const modelSet = new Set(modelIds);

      const truePositives = modelIds.filter((id) => gtSet.has(id));
      const falsePositives = modelIds.filter((id) => !gtSet.has(id));
      const falseNegatives = gtIds.filter((id) => !modelSet.has(id));

      const gt_paper_count = gtIds.length;
      const model_paper_count = modelIds.length;
      const { precision, recall, f1 } = prf(
        truePositives.length,
        model_paper_count,
        gt_paper_count
      );

      const hasPerPaper = isPlainObject(modelEntry.per_paper);
      let perPaperSum = null;
      if (hasPerPaper) {
        perPaperSum = Object.values(modelEntry.per_paper).reduce(
          (acc, v) => acc + toFiniteNumber(v, 0),
          0
        );
      }

      const gt_total_occurrences = toFiniteNumber(gtEntry.total_occurrences, 0);
      let model_total_occurrences;
      if (
        modelEntry.total_occurrences !== undefined &&
        modelEntry.total_occurrences !== null &&
        modelEntry.total_occurrences !== '' &&
        Number.isFinite(Number(modelEntry.total_occurrences))
      ) {
        model_total_occurrences = Number(modelEntry.total_occurrences);
      } else if (hasPerPaper) {
        model_total_occurrences = perPaperSum;
      } else {
        model_total_occurrences = 0;
      }

      const occurrence_delta = model_total_occurrences - gt_total_occurrences;
      const occurrence_abs_error = Math.abs(occurrence_delta);
      const occurrence_accuracy = Math.max(
        0,
        1 - occurrence_abs_error / Math.max(gt_total_occurrences, 1)
      );

      const taskResult = {
        id: task.id,
        kind: task.kind,
        gt_paper_count,
        model_paper_count,
        true_positives: truePositives.length,
        false_positives: falsePositives,
        false_negatives: falseNegatives,
        precision,
        recall,
        f1,
        gt_total_occurrences,
        model_total_occurrences,
        occurrence_delta,
        occurrence_abs_error,
        occurrence_accuracy,
      };
      if (hasPerPaper) taskResult.per_paper_sum = perPaperSum;
      tasks[task.id] = taskResult;
    }
  }

  const docTasks = COUNT_TASKS.filter((t) => t.kind === 'doc_freq')
    .map((t) => tasks[t.id])
    .filter(Boolean);
  const avg = (key) =>
    docTasks.length
      ? docTasks.reduce((acc, t) => acc + (Number.isFinite(t[key]) ? t[key] : 0), 0) / docTasks.length
      : 0;

  const swiglu = tasks.swiglu_occurrences;

  return {
    tasks,
    summary: {
      macro_doc_f1: avg('f1'),
      macro_doc_precision: avg('precision'),
      macro_doc_recall: avg('recall'),
      swiglu_occurrence_accuracy: swiglu ? swiglu.occurrence_accuracy : 0,
    },
  };
}
