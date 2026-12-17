#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { jsonrepair } from 'jsonrepair';
import { loadCorpus } from '../src/corpus.mjs';
import { packPapers } from '../src/pack.mjs';
import { buildPrompt, buildReminder, buildConflictPrompt, buildConflictReminder } from '../src/prompt.mjs';
import { verifyFindings, demoteUnproven } from '../src/verify.mjs';
import { readiness, grid, citationDag } from '../src/compute.mjs';
import { renderReport } from '../src/report.mjs';
import { renderHtmlReport } from '../src/report-html.mjs';
import { runModel, runModelApi } from '../src/model.mjs';
import { verifySemanticWithSnap } from '../src/snap.mjs';

const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  strict: false,
  options: {
    out: { type: 'string', default: 'out' },
    budget: { type: 'string', default: '3000000' },
    backend: { type: 'string' },
    timeout: { type: 'string', default: String(20 * 60 * 1000) },
    tokens: { type: 'string' },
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

async function callBackend({ prompt, files, reminder }) {
  const backend = flags.backend || (process.env.SUBQ_API_KEY ? 'api' : 'opencode');
  const timeoutMs = Number(flags.timeout || 20 * 60 * 1000);
  console.log(`backend: ${backend}`);
  return backend === 'api'
    ? runModelApi({ prompt, files, reminder, timeoutMs })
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
  const merged = {
    ...(findings.snap ? { snap: findings.snap } : {}),
    tombstones: findings.tombstones || [],
    conflicts: [...(findings.conflicts || []), ...(parsed.conflicts || [])],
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

const run = { pack: packOnly, audit, verify, report, parse: parseRaw, conflicts, snap }[cmd];
if (!run) {
  console.log('usage: lineage <pack|audit|conflicts|snap|parse|verify|report> [corpusDir|findingsPath] [--budget N] [--out dir] [--backend api|opencode]');
  process.exit(1);
}
await run();
