import fs from 'node:fs';
import path from 'node:path';

export function loadCorpus(dir) {
  const manifestPath = path.join(dir, 'manifest.json');
  const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
  const papers = [];
  for (const [id, meta] of Object.entries(manifest)) {
    const texPath = path.join(dir, id, 'all.tex');
    if (!fs.existsSync(texPath)) continue;
    const text = fs.readFileSync(texPath, 'utf8');
    if (!text.trim()) continue;
    papers.push({ id, title: (meta.title || id).replace(/\s+/g, ' ').trim(), text });
  }
  papers.sort((a, b) => a.id.localeCompare(b.id));
  return papers;
}

export const estTokens = (s) => Math.ceil(s.length / 4);
