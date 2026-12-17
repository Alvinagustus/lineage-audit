#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { loadCorpus } from '../src/corpus.mjs';
import { packPapers } from '../src/pack.mjs';
import { buildPrompt, buildReminder, buildConflictPrompt, buildConflictReminder } from '../src/prompt.mjs';
import { verifyFindings, demoteUnproven } from '../src/verify.mjs';
import { readiness, grid, citationDag } from '../src/compute.mjs';
import { renderReport } from '../src/report.mjs';
import { renderHtmlReport } from '../src/report-html.mjs';
import { runModel, runModelApi } from '../src/model.mjs';
import { verifySemanticWithSnap } from '../src/snap.mjs';

const args = process.argv.slice(2);
const cmd = args[0] || 'help';
const dir = args[1] && !args[1].startsWith('--') ? args[1] : 'corpus';
const flag = (name, dflt) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : dflt;
};
const outDir = flag('out', 'out');

function repairJson(s) {
  return s
    .replace(/,\s*([\]}])/g, '$1')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
}

function parseJson(text) {
  const t = String(text || '')
    .trim()
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/, '')
    .trim();
  const candidates = [t];
  const start = t.indexOf('{');
  if (start >= 0) {
    let depth = 0;
    let inStr = false;
    let esc = false;
    let end = -1;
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
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    const slice = end >= 0 ? t.slice(start, end + 1) : t.slice(start);
    candidates.push(slice, repairJson(slice));
  }
  for (const c of candidates) {
    try {
      return JSON.parse(c);
    } catch {}
    try {
      const require = createRequire(import.meta.url);
      const { jsonrepair } = require('jsonrepair');
      return JSON.parse(jsonrepair(c));
    } catch {}
  }
  throw new Error('unparseable JSON in model output');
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

async function audit() {
  const budget = Number(flag('budget', 3_000_000));
  const { papers, packed, files } = pack(dir, outDir, budget);
  const prompt = buildPrompt({ papers: packed.entries, chunkIndex: 0, chunkCount: files.length });
  fs.writeFileSync(path.join(outDir, 'prompt.txt'), prompt);
  console.log(`packed ${papers.length} papers | ~${packed.used} tokens | ${files.length} file(s)`);
  const backend = flag('backend', process.env.SUBQ_API_KEY ? 'api' : 'opencode');
  console.log(`backend: ${backend}`);
  const { text: raw, usage } =
    backend === 'api'
      ? await runModelApi({ prompt, files, reminder: buildReminder(), timeoutMs: Number(flag('timeout', 20 * 60 * 1000)) })
      : await runModel({
          prompt,
          files,
          timeoutMs: Number(flag('timeout', 20 * 60 * 1000)),
          logPath: path.join(outDir, 'events.jsonl'),
        });
  fs.writeFileSync(path.join(outDir, 'raw.txt'), raw);
  if (usage) fs.writeFileSync(path.join(outDir, 'usage.json'), JSON.stringify(usage, null, 2));
  const findings = parseJson(raw);
  const { ledger, proven, unproven, absent } = verifyFindings(papers, findings);
  demoteUnproven(findings, ledger);
  const computed = { readiness: readiness(findings), grid: grid(findings), dag: citationDag(papers) };
  fs.writeFileSync(path.join(outDir, 'findings.json'), JSON.stringify(findings, null, 2));
  fs.writeFileSync(path.join(outDir, 'ledger.json'), JSON.stringify(ledger, null, 2));
  fs.writeFileSync(path.join(outDir, 'computed.json'), JSON.stringify(computed, null, 2));
  fs.writeFileSync(
    path.join(outDir, 'LINEAGE.md'),
    renderReport({ papers, findings, computed, stats: { proven, unproven, absent, tokens: packed.used, promptTokens: usage?.prompt_tokens } })
  );
  console.log(`proven ${proven} | unproven ${unproven} | absent ${absent}`);
  fs.writeFileSync(
    path.join(outDir, 'LINEAGE.html'),
    renderHtmlReport({ papers, findings, ledger, computed, stats: { proven, unproven, absent, tokens: packed.used, promptTokens: usage?.prompt_tokens } })
  );
  console.log('wrote ' + path.join(outDir, 'LINEAGE.md') + ' and ' + path.join(outDir, 'LINEAGE.html'));
}

function verify() {
  const findingsPath = args[2] || path.join(outDir, 'findings.json');
  const papers = loadCorpus(dir);
  const findings = JSON.parse(fs.readFileSync(findingsPath, 'utf8'));
  const { ledger, proven, unproven, absent } = verifyFindings(papers, findings);
  fs.writeFileSync(path.join(outDir, 'ledger.json'), JSON.stringify(ledger, null, 2));
  console.log(`proven ${proven} | unproven ${unproven} | absent ${absent}`);
}

function report() {
  const findingsPath = args[2] || path.join(outDir, 'findings.json');
  const papers = loadCorpus(dir);
  const findings = JSON.parse(fs.readFileSync(findingsPath, 'utf8'));
  const { ledger, proven, unproven, absent } = verifyFindings(papers, findings);
  demoteUnproven(findings, ledger);
  const computed = { readiness: readiness(findings), grid: grid(findings), dag: citationDag(papers) };
  fs.writeFileSync(
    path.join(outDir, 'LINEAGE.md'),
    renderReport({ papers, findings, computed, stats: { proven, unproven, absent, tokens: Number(flag('tokens', 0)) } })
  );
  fs.writeFileSync(
    path.join(outDir, 'LINEAGE.html'),
    renderHtmlReport({ papers, findings, ledger, computed, stats: { proven, unproven, absent, tokens: Number(flag('tokens', 0)) } })
  );
  console.log('wrote ' + path.join(outDir, 'LINEAGE.md') + ' and ' + path.join(outDir, 'LINEAGE.html'));
}

function packOnly() {
  const budget = Number(flag('budget', 3_000_000));
  const { papers, packed, files } = pack(dir, outDir, budget);
  console.log(`packed ${papers.length} papers | ~${packed.used} tokens | files: ${files.join(', ')}`);
}

function parseRaw() {
  const rawPath = args[2] || path.join(outDir, 'raw.txt');
  const findings = parseJson(fs.readFileSync(rawPath, 'utf8'));
  fs.writeFileSync(path.join(outDir, 'findings.json'), JSON.stringify(findings, null, 2));
  console.log(
    'parsed -> ' + path.join(outDir, 'findings.json'),
    '| tombstones:', (findings.tombstones || []).length,
    '| conflicts:', (findings.conflicts || []).length
  );
}

async function conflicts() {
  const findingsPath = args[2] || path.join(outDir, 'findings.json');
  const findings = JSON.parse(fs.readFileSync(findingsPath, 'utf8'));
  const budget = Number(flag('budget', 3_000_000));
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
  const { text: raw, usage } = await runModelApi({
    prompt,
    files,
    reminder: buildConflictReminder(),
    timeoutMs: Number(flag('timeout', 20 * 60 * 1000)),
  });
  fs.writeFileSync(path.join(outDir, 'conflicts_raw.txt'), raw);
  if (usage) fs.writeFileSync(path.join(outDir, 'conflicts_usage.json'), JSON.stringify(usage, null, 2));
  const parsed = parseJson(raw);
  const merged = {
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
  fs.writeFileSync(findingsPath, JSON.stringify(merged, null, 2));
  fs.writeFileSync(path.join(outDir, 'ledger.json'), JSON.stringify(ledger, null, 2));
  const computed = { readiness: readiness(merged), grid: grid(merged), dag: citationDag(papers) };
  fs.writeFileSync(
    path.join(outDir, 'LINEAGE.md'),
    renderReport({ papers, findings: merged, computed, stats: { proven, unproven, absent, tokens: packed.used } })
  );
  fs.writeFileSync(
    path.join(outDir, 'LINEAGE.html'),
    renderHtmlReport({ papers, findings: merged, ledger, computed, stats: { proven, unproven, absent, tokens: packed.used, promptTokens: usage?.prompt_tokens } })
  );
  console.log('conflicts kept:', merged.conflicts.length, '| proven', proven, '| unproven', unproven);
}


async function snap() {
  const findingsPath = args[1] && !args[1].startsWith("--") ? args[1] : path.join(outDir, "findings.json");
  const findings = JSON.parse(fs.readFileSync(findingsPath, "utf8"));
  const { summary } = await verifySemanticWithSnap(findings);
  findings.snap = summary;
  fs.writeFileSync(findingsPath, JSON.stringify(findings, null, 2));
  fs.writeFileSync(path.join(outDir, "snap_usage.json"), JSON.stringify(summary, null, 2));
  console.log(
    "Snap 1.3 verified:",
    summary.conflictsHighConf + "/" + summary.conflictsChecked, "conflicts >=" + Math.round(summary.threshold * 100) + "% (avg " + (summary.avgConflictConf * 100).toFixed(1) + "%)",
    "|",
    summary.fieldsHighConf + "/" + summary.fieldsChecked, "fields >=" + Math.round(summary.threshold * 100) + "% (avg " + (summary.avgFieldConf * 100).toFixed(1) + "%)",
    "| requests:", summary.usage.requests, "| input_tokens:", summary.usage.input_tokens
  );
}

const run = { pack: packOnly, snap, audit, verify, report, parse: parseRaw, conflicts }[cmd];
if (!run) {
  console.log('usage: lineage <pack|audit|conflicts|snap|parse|verify|report> [corpusDir] [--budget N] [--out dir]');
  process.exit(1);
}
await run();
