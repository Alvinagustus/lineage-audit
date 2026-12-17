import { estTokens } from './corpus.mjs';

const stripComments = (t) =>
  t.split('\n').filter((l) => !l.trim().startsWith('%')).join('\n');

const BIB_RE =
  /\\begin\{thebibliography\}[\s\S]*?\\end\{thebibliography\}|\\bibliography\{[^}]*\}|\\printbibliography(?:\[[^\]]*\])?|\\bibliographystyle\{[^}]*\}/g;

export function splitRefs(text) {
  const refs = [];
  const body = text.replace(BIB_RE, (m) => {
    refs.push(m);
    return '\n';
  });
  return { body, refs: refs.join('\n') };
}

const truncateAtSection = (body, maxChars) => {
  if (body.length <= maxChars) return body;
  let cut = body.lastIndexOf('\n\\section', maxChars);
  if (cut < maxChars * 0.5) cut = body.lastIndexOf('\n\\subsection', maxChars);
  if (cut < maxChars * 0.5) cut = maxChars;
  return body.slice(0, cut);
};

/**
 * Splits the corpus into per-paper budgeted entries and emits chunk files
 * that each stay under maxBytesPerFile (OpenCode attaches at most 10 MiB).
 */
export function packPapers(papers, { budget = 3_000_000, maxBytesPerFile = 9 * 1024 * 1024 } = {}) {
  const per = Math.floor(budget / Math.max(papers.length, 1));
  const entries = [];
  let used = 0;
  for (const p of papers) {
    const { body, refs } = splitRefs(stripComments(p.text));
    const slice = truncateAtSection(body, per * 4);
    entries.push({
      id: p.id,
      title: p.title,
      text: slice,
      refs,
      truncated: slice.length < body.length,
      tokens: estTokens(slice),
    });
    used += estTokens(slice);
  }
  const files = [];
  let cur = '';
  let curTok = 0;
  let curPapers = [];
  for (const e of entries) {
    const block = `\n\n===== PAPER ${e.id} | ${e.title} =====\n${e.text}`;
    if (Buffer.byteLength(cur) + Buffer.byteLength(block) > maxBytesPerFile && cur) {
      files.push({ text: cur, tokens: curTok, papers: curPapers });
      cur = '';
      curTok = 0;
      curPapers = [];
    }
    cur += block;
    curTok += e.tokens;
    curPapers.push(e.id);
  }
  if (cur) files.push({ text: cur, tokens: curTok, papers: curPapers });
  return { entries, files, used };
}
