#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { execFileSync } from 'node:child_process';
import { jsonrepair } from 'jsonrepair';
import { loadCorpus } from '../src/corpus.mjs';
import { packPapers } from '../src/pack.mjs';
import { buildPrompt, buildReminder, buildConflictPrompt, buildConflictReminder, buildCheckPrompt, buildCheckReminder } from '../src/prompt.mjs';
import { verifyFindings, demoteUnproven } from '../src/verify.mjs';
import { readiness, grid, citationDag } from '../src/compute.mjs';
import { renderReport } from '../src/report.mjs';
import { renderHtmlReport } from '../src/report-html.mjs';
import { runModel, runModelApi } from '../src/model.mjs';
import { verifySemanticWithSnap } from '../src/snap.mjs';
import { renderCheckMarkdown } from '../src/erratum.mjs';
import { buildRepairFeedback } from '../src/repair.mjs';

const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  strict: false,
  options: {
    out: { type: 'string', default: 'out' },
    budget: { type: 'string', default: '3000000' },
    backend: { type: 'string' },
    timeout: { type: 'string', default: String(20 * 60 * 1000) },
    tokens: { type: 'string' },
    'no-snap': { type: 'boolean', default: false },
    repairs: { type: 'string', default: '1' },
    'cache-key': { type: 'string', default: '' },
  },
});

const cmd = positionals[0] || 'help';
const dir = positionals[1] || 'corpus';
const outDir = flags.out || 'out';

function parseJson(text) {
  const t = String(text || '')
    .trim()
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/, '')
    .trim();
  const candidates = [t];
  const start = t.indexOf('{');
  if (start >= 0) {
    let depth = 0, inStr = false, esc = false, end = -1;
    for (let i = start; i < t.length; i++) {
      const ch = t[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) { end = i; break; }
      }
    }
    candidates.push(end >= 0 ? t.slice(start, end + 1) : t.slice(start));
  }
  for (const c of candidates) {
    try { return JSON.parse(c); } catch {}
    try { return JSON.parse(jsonrepair(c)); } catch {}
  }
  throw new Error('unparseable JSON in model output');
}

function readJsonIfExists(p) {
  try { return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; } catch { return null; }
}

function resolveTokenStats(outDir, overrideTokens, overridePromptTokens) {
  const conflictUsage = readJsonIfExists(path.join(outDir, 'conflicts_usage.json'));
  const baseUsage = readJsonIfExists(path.join(outDir, 'usage.json'));
  const manifest = readJsonIfExists(path.join(outDir, 'pack', 'manifest.json'));
  const promptTokens = overridePromptTokens || conflictUsage?.prompt_tokens || baseUsage?.prompt_tokens || null;
  const tokens = overrideTokens || Number(flags.tokens || 0) || manifest?.used || 0;
  return { tokens, promptTokens };
}

function pack(dir, outDir, budget) {
  const papers = loadCorpus(dir);
  if (!papers.length) throw new Error('no papers found in ' + dir);
  const packed = packPapers(papers, { budget });
  const packDir = path.join(outDir, 'pack');
  fs.rmSync(packDir, { recursive: true, force: true });
  fs.mkdirSync(packDir, { recursive: true });
  const files = packed.files.map((f, i) => {
    const p = path.join(packDir, `context_${i + 1}.md`);
    fs.writeFileSync(p, f.text);
    return p;
  });
  fs.writeFileSync(
    path.join(packDir, 'manifest.json'),
    JSON.stringify(
      {
        budget,
        used: packed.used,
        papers: packed.entries.map((e) => ({ id: e.id, title: e.title, tokens: e.tokens, truncated: e.truncated })),
        files,
      },
      null,
      2
    )
  );
  return { papers, packed, files };
}

function materializeOutputs({ papers, findings, ledger, proven, unproven, absent, outDir, tokens, promptTokens, findingsPath }) {
  fs.mkdirSync(outDir, { recursive: true });
  const computed = { readiness: readiness(findings), grid: grid(findings), dag: citationDag(papers) };
  const stats = { proven, unproven, absent, ...resolveTokenStats(outDir, tokens, promptTokens) };
  fs.writeFileSync(findingsPath || path.join(outDir, 'findings.json'), JSON.stringify(findings, null, 2));
  fs.writeFileSync(path.join(outDir, 'ledger.json'), JSON.stringify(ledger, null, 2));
  fs.writeFileSync(path.join(outDir, 'computed.json'), JSON.stringify(computed, null, 2));
  fs.writeFileSync(path.join(outDir, 'LINEAGE.md'), renderReport({ papers, findings, computed, stats }));
  fs.writeFileSync(path.join(outDir, 'LINEAGE.html'), renderHtmlReport({ papers, findings, ledger, computed, stats }));
  return { computed, stats };
}

async function callBackend({ prompt, files, reminder, cacheKey = '', extraMessages = [] }) {
  const backend = flags.backend || (process.env.SUBQ_API_KEY ? 'api' : 'opencode');
  const timeoutMs = Number(flags.timeout || 20 * 60 * 1000);
  console.log(`backend: ${backend}`);
  return backend === 'api'
    ? runModelApi({ prompt, files, reminder, timeoutMs, cacheKey: cacheKey || flags['cache-key'] || '', extraMessages })
    : runModel({ prompt, files, timeoutMs, logPath: path.join(outDir, 'events.jsonl') });
}

async function audit() {
  const budget = Number(flags.budget || 3_000_000);
  const { papers, packed, files } = pack(dir, outDir, budget);
  const prompt = buildPrompt({ papers: packed.entries, chunkCount: files.length });
  fs.writeFileSync(path.join(outDir, 'prompt.txt'), prompt);
  console.log(`packed ${papers.length} papers | ~${packed.used} tokens | ${files.length} file(s)`);
  const { text: raw, usage } = await callBackend({ prompt, files, reminder: buildReminder() });
  fs.writeFileSync(path.join(outDir, 'raw.txt'), raw);
  if (usage) fs.writeFileSync(path.join(outDir, 'usage.json'), JSON.stringify(usage, null, 2));
  const findings = parseJson(raw);
  const { ledger, proven, unproven, absent } = verifyFindings(papers, findings);
  demoteUnproven(findings, ledger);
  materializeOutputs({ papers, findings, ledger, proven, unproven, absent, outDir, tokens: packed.used, promptTokens: usage?.prompt_tokens });
  console.log(`proven ${proven} | unproven ${unproven} | absent ${absent}`);
  console.log('wrote ' + path.join(outDir, 'LINEAGE.md') + ' and ' + path.join(outDir, 'LINEAGE.html'));
}

function verify() {
  const findingsPath = positionals[2] || path.join(outDir, 'findings.json');
  const papers = loadCorpus(dir);
  const findings = JSON.parse(fs.readFileSync(findingsPath, 'utf8'));
  const { ledger, proven, unproven, absent } = verifyFindings(papers, findings);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'ledger.json'), JSON.stringify(ledger, null, 2));
  console.log(`proven ${proven} | unproven ${unproven} | absent ${absent}`);
}

function report() {
  const findingsPath = positionals[2] || path.join(outDir, 'findings.json');
  const papers = loadCorpus(dir);
  const findings = JSON.parse(fs.readFileSync(findingsPath, 'utf8'));
  const { ledger, proven, unproven, absent } = verifyFindings(papers, findings);
  demoteUnproven(findings, ledger);
  materializeOutputs({ papers, findings, ledger, proven, unproven, absent, outDir, findingsPath });
  console.log('wrote ' + path.join(outDir, 'LINEAGE.md') + ' and ' + path.join(outDir, 'LINEAGE.html'));
}

function packOnly() {
  const budget = Number(flags.budget || 3_000_000);
  const { papers, packed, files } = pack(dir, outDir, budget);
  console.log(`packed ${papers.length} papers | ~${packed.used} tokens | files: ${files.join(', ')}`);
}

function parseRaw() {
  const rawPath = positionals[2] || path.join(outDir, 'raw.txt');
  const findings = parseJson(fs.readFileSync(rawPath, 'utf8'));
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'findings.json'), JSON.stringify(findings, null, 2));
  console.log('parsed -> ' + path.join(outDir, 'findings.json'), '| tombstones:', (findings.tombstones || []).length, '| conflicts:', (findings.conflicts || []).length);
}

async function conflicts() {
  const findingsPath = positionals[2] || path.join(outDir, 'findings.json');
  const findings = JSON.parse(fs.readFileSync(findingsPath, 'utf8'));
  const budget = Number(flags.budget || 3_000_000);
  const { papers, packed, files } = pack(dir, outDir, budget);
  const digest = (findings.tombstones || []).map((t) => ({
    paper: t.paper,
    method: t.fields?.method?.value || '',
    dataset: t.fields?.dataset?.value || '',
    metric: t.fields?.metric?.value || '',
    baseline_setup: t.fields?.baseline_setup?.value || '',
    seeds: t.fields?.seeds?.value || '',
  }));
  const prompt = buildConflictPrompt({ digest, paperCount: papers.length });
  const { text: raw, usage } = await callBackend({ prompt, files, reminder: buildConflictReminder() });
  fs.writeFileSync(path.join(outDir, 'conflicts_raw.txt'), raw);
  if (usage) fs.writeFileSync(path.join(outDir, 'conflicts_usage.json'), JSON.stringify(usage, null, 2));
  const parsed = parseJson(raw);
  let candidateConflicts = [...(parsed.conflicts || [])];
  const maxRepairs = Math.max(0, Number(flags.repairs ?? 1));
  const repairUsage = [];
  let lastRaw = raw;
  for (let r = 0; r < maxRepairs; r++) {
    const probe = { tombstones: [], conflicts: candidateConflicts };
    const { ledger: probeLedger } = verifyFindings(papers, probe);
    const fb = buildRepairFeedback(candidateConflicts, probeLedger);
    if (!fb) break;
    console.log(`repair turn ${r + 1}/${maxRepairs}: fixing ${fb.count} quote mismatch(es) over cached prefix...`);
    const rep = await callBackend({
      prompt,
      files,
      reminder: buildConflictReminder(),
      extraMessages: [
        { role: "assistant", content: lastRaw },
        { role: "user", content: fb.prompt },
      ],
    });
    if (rep.usage) repairUsage.push(rep.usage);
    lastRaw = rep.text;
    fs.writeFileSync(path.join(outDir, `conflicts_repair_${r + 1}.txt`), rep.text);
    try {
      const repParsed = parseJson(rep.text);
      if (Array.isArray(repParsed.conflicts) && repParsed.conflicts.length) {
        const failedIdx = new Set(
          probeLedger
            .filter((row) => row.field.startsWith("conflict_") && row.status !== "proven")
            .map((row) => Number((row.field.match(/^conflict_(\d+)_/) || [])[1]))
            .filter((n) => Number.isFinite(n))
        );
        const keptGood = candidateConflicts.filter((_, idx) => !failedIdx.has(idx));
        candidateConflicts = [...keptGood, ...repParsed.conflicts];
      }
    } catch (e) {
      console.warn(`repair turn ${r + 1} returned unparseable JSON: ${e.message}`);
    }
  }
  if (repairUsage.length) {
    fs.writeFileSync(path.join(outDir, "conflicts_repair_usage.json"), JSON.stringify(repairUsage, null, 2));
  }
  const merged = {
    ...(findings.snap ? { snap: findings.snap } : {}),
    tombstones: findings.tombstones || [],
    conflicts: [...(findings.conflicts || []), ...candidateConflicts],
  };
  const { ledger, proven, unproven, absent } = verifyFindings(papers, merged);
  demoteUnproven(merged, ledger);
  const seen = new Set();
  merged.conflicts = merged.conflicts.filter((c) => {
    const k = c.type + '|' + [c.paperA?.id, c.paperB?.id].sort().join('|');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  materializeOutputs({ papers, findings: merged, ledger, proven, unproven, absent, outDir, tokens: packed.used, promptTokens: usage?.prompt_tokens, findingsPath });
  console.log('conflicts kept:', merged.conflicts.length, '| proven', proven, '| unproven', unproven);
}

async function snap() {
  const findingsPath = positionals[1] || path.join(outDir, 'findings.json');
  const findings = JSON.parse(fs.readFileSync(findingsPath, 'utf8'));
  const { summary } = await verifySemanticWithSnap(findings);
  findings.snap = summary;
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(findingsPath, JSON.stringify(findings, null, 2));
  fs.writeFileSync(path.join(outDir, 'snap_usage.json'), JSON.stringify(summary, null, 2));
  const ledger = readJsonIfExists(path.join(outDir, 'ledger.json')) || [];
  const count = (st) => ledger.filter((l) => l.status === st).length;
  const papers = (findings.tombstones || []).map((t) => ({ id: t.paper, title: t.paper, text: '' }));
  const prevComputed = readJsonIfExists(path.join(outDir, 'computed.json'));
  const computed = {
    readiness: readiness(findings),
    grid: grid(findings),
    dag: prevComputed?.dag || { edges: [], inDeg: {}, outDeg: {} },
  };
  const stats = { proven: count('proven'), unproven: count('unproven') + count('unknown_paper'), absent: count('absent'), ...resolveTokenStats(outDir) };
  fs.writeFileSync(path.join(outDir, 'LINEAGE.md'), renderReport({ papers, findings, computed, stats }));
  fs.writeFileSync(path.join(outDir, 'LINEAGE.html'), renderHtmlReport({ papers, findings, ledger, computed, stats }));
  console.log(
    'Snap 1.3 verified:',
    `${summary.conflictsHighConf}/${summary.conflictsChecked} conflicts >=${Math.round(summary.threshold * 100)}% (avg ${(summary.avgConflictConf * 100).toFixed(1)}%)`,
    '|',
    `${summary.fieldsHighConf}/${summary.fieldsChecked} fields >=${Math.round(summary.threshold * 100)}% (avg ${(summary.avgFieldConf * 100).toFixed(1)}%)`,
    '| requests:', summary.usage.requests, '| input_tokens:', summary.usage.input_tokens
  );
}


async function fetchSingleArxivPaper(rawId, destDir) {
  const id = rawId.replace(/v\d+$/, "");
  const paperDir = path.join(destDir, id);
  const texOut = path.join(paperDir, "all.tex");
  fs.mkdirSync(paperDir, { recursive: true });
  let title = id;
  try {
    const xml = await (await fetch(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}`)).text();
    const m = xml.match(/<entry>[\s\S]*?<title>([\s\S]*?)<\/title>/);
    if (m) title = m[1].replace(/\s+/g, " ").trim();
  } catch {}
  if (!fs.existsSync(texOut)) {
    const res = await fetch(`https://arxiv.org/e-print/${encodeURIComponent(id)}`, {
      headers: { "User-Agent": "lineage-audit/1.0 (https://github.com/Alvinagustus/lineage-audit)" },
    });
    if (!res.ok) throw new Error(`failed to fetch arXiv e-print ${id}: HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const tarPath = path.join(paperDir, "src.tar.gz");
    fs.writeFileSync(tarPath, buf);
    try {
      execFileSync("tar", ["-xzf", tarPath, "-C", paperDir], { stdio: "pipe" });
    } catch {
      try {
        execFileSync("tar", ["-xf", tarPath, "-C", paperDir], { stdio: "pipe" });
      } catch {
        const text = buf.toString("utf8");
        if (text.includes("\\begin{document}") || text.includes("\\section")) {
          fs.writeFileSync(texOut, text);
        } else {
          throw new Error(`arXiv e-print ${id} is not a LaTeX archive (likely PDF-only)`);
        }
      }
    }
    fs.rmSync(tarPath, { force: true });
    if (!fs.existsSync(texOut)) {
      const texFiles = [];
      const walk = (d) => {
        for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
          const p = path.join(d, ent.name);
          if (ent.isDirectory()) walk(p);
          else if (ent.name.endsWith(".tex")) texFiles.push(p);
        }
      };
      walk(paperDir);
      texFiles.sort();
      if (!texFiles.length) throw new Error(`no .tex files found in arXiv e-print ${id}`);
      const combined = texFiles.map((f) => `% === FILE: ${path.relative(paperDir, f)} ===\n` + fs.readFileSync(f, "utf8")).join("\n\n");
      fs.writeFileSync(texOut, combined);
    }
  }
  return { id, title, text: fs.readFileSync(texOut, "utf8") };
}

async function resolveDraftTarget(target, corpusPapers, outDir) {
  const arxivRe = /^\d{4}\.\d{4,5}(?:v\d+)?$/;
  if (fs.existsSync(target)) {
    const stat = fs.statSync(target);
    if (stat.isDirectory()) {
      const texPath = path.join(target, "all.tex");
      if (!fs.existsSync(texPath)) throw new Error(`no all.tex in ${target}`);
      const id = path.basename(target);
      return { draft: { id, title: id, text: fs.readFileSync(texPath, "utf8") }, mode: "local-dir", refPapers: corpusPapers.filter((p) => p.id !== id) };
    }
    const id = path.basename(target, path.extname(target));
    return { draft: { id, title: id, text: fs.readFileSync(target, "utf8") }, mode: "local-file", refPapers: corpusPapers.filter((p) => p.id !== id) };
  }
  if (arxivRe.test(target)) {
    const cleanId = target.replace(/v\d+$/, "");
    const existing = corpusPapers.find((p) => p.id === cleanId);
    if (existing) {
      return { draft: existing, mode: "held-out", refPapers: corpusPapers.filter((p) => p.id !== cleanId) };
    }
    const fetched = await fetchSingleArxivPaper(cleanId, path.join(outDir, "draft"));
    return { draft: fetched, mode: "external-arxiv", refPapers: corpusPapers };
  }
  throw new Error(`draft target not found and not a valid arXiv ID: ${target}`);
}

async function check() {
  const target = positionals[1];
  const corpusDir = positionals[2] || "corpus";
  if (!target) throw new Error("usage: lineage check <draft.tex|arxiv-id> <corpusDir> [--out dir]");
  const budget = Number(flags.budget || 3_000_000);
  const corpusPapers = loadCorpus(corpusDir);
  if (!corpusPapers.length) throw new Error("no papers found in " + corpusDir);
  fs.mkdirSync(outDir, { recursive: true });
  const { draft, mode, refPapers } = await resolveDraftTarget(target, corpusPapers, outDir);
  const ordered = [draft, ...refPapers];
  // Pack reference corpus separately so prompt_cache_key stays 100% identical across different drafts!
  const packedRef = packPapers(refPapers, { budget: Math.max(100000, budget - 80000) });
  const packed = { ...packedRef, used: packedRef.used + Math.ceil(draft.text.length / 4) };
  const packDir = path.join(outDir, "pack");
  fs.rmSync(packDir, { recursive: true, force: true });
  fs.mkdirSync(packDir, { recursive: true });
  const files = packed.files.map((f, i) => {
    const p = path.join(packDir, `context_${i + 1}.md`);
    fs.writeFileSync(p, f.text);
    return p;
  });
  const draftBlock = `===== CANDIDATE DRAFT ${draft.id} | ${draft.title || draft.id} =====\n${draft.text}`;
  const prompt = buildCheckPrompt({ draft, refCount: refPapers.length }) + "\n\n" + draftBlock;
  fs.writeFileSync(path.join(outDir, "check_prompt.txt"), prompt);
  console.log(`check [${mode}]: ${draft.id} against ${refPapers.length} reference papers | ~${packed.used} tokens`);
  const { text: raw, usage } = await callBackend({ prompt, files, reminder: buildCheckReminder(draft.id) });
  fs.writeFileSync(path.join(outDir, "check_raw.txt"), raw);
  if (usage) fs.writeFileSync(path.join(outDir, "check_usage.json"), JSON.stringify(usage, null, 2));
  const parsed = parseJson(raw);
  const findings = {
    tombstones: [],
    conflicts: (parsed.conflicts || []).filter((c) => c.paperA?.id === draft.id || c.paperB?.id === draft.id),
  };
  const { ledger, proven, unproven } = verifyFindings(ordered, findings);
  demoteUnproven(findings, ledger);
  const seen = new Set();
  findings.conflicts = findings.conflicts.filter((c) => {
    const k = c.type + "|" + [c.paperA?.id, c.paperB?.id].sort().join("|");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  let snapSummary = null;
  if (!flags["no-snap"] && process.env.SUBQ_API_KEY && findings.conflicts.length > 0) {
    const { summary } = await verifySemanticWithSnap(findings);
    snapSummary = summary;
  }
  const result = {
    draft: { id: draft.id, title: draft.title },
    mode,
    ref_papers: refPapers.length,
    usage: usage || null,
    mechanical: { proven, unproven },
    snap: snapSummary,
    conflicts: findings.conflicts,
  };
  fs.writeFileSync(path.join(outDir, "check_result.json"), JSON.stringify(result, null, 2));
  fs.writeFileSync(path.join(outDir, "CHECK.md"), renderCheckMarkdown({ draft, mode, refCount: refPapers.length, usage, snap: snapSummary, conflicts: findings.conflicts, proven, unproven }));
  console.log(`check complete: ${findings.conflicts.length} verified findings | proven ${proven} | unproven ${unproven}`);
  if (snapSummary) {
    console.log(`Snap 1.3: ${snapSummary.conflictsHighConf}/${snapSummary.conflictsChecked} >= ${Math.round(snapSummary.threshold * 100)}% (avg ${(snapSummary.avgConflictConf * 100).toFixed(1)}%)`);
  }
  console.log("wrote " + path.join(outDir, "CHECK.md") + " and " + path.join(outDir, "check_result.json"));
}

const run = { pack: packOnly, audit, verify, report, parse: parseRaw, conflicts, snap, check }[cmd];
if (!run) {
  console.log('usage: lineage <pack|audit|conflicts|snap|check|parse|verify|report> [args] [--budget N] [--out dir] [--backend api|opencode]');
  process.exit(1);
}
await run();
