#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: node scripts/fetch-corpus.mjs [--query "<topic>"] [--limit N] [--out dir]

Options:
  --query <q>   arXiv search topic or raw arXiv query (repeatable).
                Plain phrases are wrapped as all:"<q>".
                Default: 80-paper efficient/linear-attention preset.
  --limit <N>   Max papers to fetch (default: 80).
  --out <dir>   Output corpus directory (default: corpus).`);
  process.exit(0);
}

const getFlag = (name, dflt) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};
const getAllFlags = (name) => {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--' + name && args[i + 1]) out.push(args[i + 1]);
  }
  return out;
};

const ROOT = getFlag('out', 'corpus');
const WANT = Math.max(1, Number(getFlag('limit', 80)) || 80);
const customQueries = getAllFlags('query').map((q) => (q.includes(':') ? q : `all:"${q}"`));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const defaultKnown = ['2312.00752', '2006.04768', '2009.14794', '2006.16236', '2111.00396'];
const defaultQueries = [
  'all:"linear attention"',
  'all:"state space model" AND all:"language model"',
  'all:"efficient attention"',
  'all:"sparse attention"',
  'all:"subquadratic"',
  'all:"long context" AND all:"transformer"',
];

const seedPath = getFlag("seed", "");
const seedIds = seedPath && fs.existsSync(seedPath)
  ? (JSON.parse(fs.readFileSync(seedPath, "utf8")).tombstones || []).map((t) => t.paper).filter(Boolean)
  : [];
const known = customQueries.length ? seedIds : [...new Set([...seedIds, ...defaultKnown])];
const queries = customQueries.length ? customQueries : defaultQueries;

fs.mkdirSync(ROOT, { recursive: true });
const manifestPath = path.join(ROOT, 'manifest.json');
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};

const ids = new Map();
for (const id of known) ids.set(id, '');
const perQueryMax = Math.min(200, Math.max(50, WANT * 2));
for (const q of queries) {
  if (ids.size >= WANT * 2) break;
  const url = `http://export.arxiv.org/api/query?search_query=${encodeURIComponent(q)}&start=0&max_results=${perQueryMax}&sortBy=relevance`;
  try {
    const xml = await (await fetch(url)).text();
    const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => m[1]);
    for (const e of entries) {
      const id = (e.match(/<id>http:\/\/arxiv\.org\/abs\/([^<]+)<\/id>/) || [])[1];
      const title = ((e.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').replace(/\s+/g, ' ').trim();
      const clean = id ? id.trim().replace(/v\d+$/, '') : '';
      if (clean && !ids.has(clean)) ids.set(clean, title);
    }
    console.log('query ok:', q, '| collected:', ids.size);
  } catch (e) {
    console.log('query FAIL:', q, e.message);
  }
  if (queries.length > 1) await sleep(3000);
}

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]
  );

let done = 0;
for (const [rawId, title] of ids) {
  if (done >= WANT) break;
  const id = rawId.replace(/v\d+$/, '');
  if (manifest[id]?.chars > 0) { done++; continue; }
  const dir = path.join(ROOT, id);
  fs.mkdirSync(dir, { recursive: true });
  try {
    const res = await fetch('https://arxiv.org/e-print/' + id);
    if (!res.ok) throw new Error('http ' + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(path.join(dir, 'src.tar.gz'), buf);
    execSync('tar -xzf src.tar.gz', { cwd: dir, stdio: 'ignore' });
    const tex = walk(dir).filter((f) => f.endsWith('.tex'));
    if (!tex.length) throw new Error('no .tex files in archive');
    let text = '';
    for (const f of tex) text += '\n' + fs.readFileSync(f, 'utf8');
    text = text.split('\n').filter((l) => !l.trim().startsWith('%')).join('\n');
    fs.writeFileSync(path.join(dir, "all.tex"), text);
    for (const ent of fs.readdirSync(dir)) {
      if (ent !== "all.tex") fs.rmSync(path.join(dir, ent), { recursive: true, force: true });
    }
    manifest[id] = { title, chars: text.length };
    done++;
    console.log(done + '/' + WANT, id, '| chars:', text.length);
  } catch (e) {
    console.log('FAIL', id, '|', e.message.split('\n')[0]);
    fs.rmSync(dir, { recursive: true, force: true });
    delete manifest[id];
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  if (done < WANT) await sleep(1000);
}
console.log('DONE papers:', done, 'total chars:', Object.values(manifest).reduce((a, m) => a + (m.chars || 0), 0));
