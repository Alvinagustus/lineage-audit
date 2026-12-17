import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function findCli() {
  const candidates = [process.env.LINEAGE_OPENCODE_BIN];
  if (process.env.LOCALAPPDATA)
    candidates.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'ai.opencode.desktop', 'resources', 'opencode-cli.exe'));
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return 'opencode';
}

export const EFFORT_MIN_TOKENS = { low: 16384, medium: 49152, high: 65536, max: 131072 };
export function resolveMaxTokens(effort, requested) {
  const floor = EFFORT_MIN_TOKENS[String(effort || "medium").toLowerCase()] || 49152;
  const req = Number(requested);
  return Number.isFinite(req) && req > 0 ? Math.max(floor, req) : floor;
}

export function buildCacheKey(files = [], explicitKey = '') {
  if (explicitKey) return explicitKey;
  if (!files.length) return 'lineage-no-corpus-v1';
  const h = crypto.createHash('sha256');
  for (const f of files) {
    const stat = fs.statSync(f);
    h.update(path.basename(f) + ':' + stat.size + ';');
  }
  return 'lineage-corpus-' + h.digest('hex').slice(0, 16) + '-v1';
}

async function postOnce({ key, body, stream, timeoutMs, cacheKey }) {
  const headers = {
    Authorization: 'Bearer ' + key,
    'Content-Type': 'application/json',
  };
  if (cacheKey) headers['x-session-id'] = cacheKey;
  const res = await fetch('https://api.subq.ai/v1/chat/completions', {
    method: 'POST',
    headers,
    body,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const raw = await res.text();
    let msg = raw.slice(0, 400);
    try { msg = JSON.parse(raw).error?.message || msg; } catch {}
    throw new Error(`SubQ API ${res.status}: ${msg}`);
  }
  if (!stream) {
    const json = await res.json();
    const text = json.choices?.[0]?.message?.content || "";
    const usage = json.usage || null;
    if (!text.trim()) {
      const rt = usage?.completion_tokens_details?.reasoning_tokens ?? "n/a";
      const ct = usage?.completion_tokens ?? "n/a";
      throw new Error(`SubQ API returned empty content (reasoning_tokens=${rt}, completion_tokens=${ct}). Increase LINEAGE_MAX_TOKENS or lower LINEAGE_EFFORT.`);
    }
    return { text, usage };
  }
  let content = '';
  let usage = null;
  let buf = '';
  const processLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) return;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === '[DONE]') return;
    const ev = JSON.parse(payload);
    if (ev.error) throw new Error('SubQ API stream error: ' + (ev.error.message || JSON.stringify(ev.error)));
    const delta = ev.choices?.[0]?.delta?.content;
    if (delta) content += delta;
    if (ev.usage) usage = ev.usage;
  };
  const decoder = new TextDecoder();
  for await (const chunk of res.body) {
    buf += decoder.decode(chunk, { stream: true });
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      processLine(buf.slice(0, idx));
      buf = buf.slice(idx + 1);
    }
  }
  buf += decoder.decode();
  if (buf.trim()) processLine(buf);
  if (!content.trim()) {
    const rt = usage?.completion_tokens_details?.reasoning_tokens ?? "n/a";
    const ct = usage?.completion_tokens ?? "n/a";
    throw new Error(`SubQ API returned empty content (reasoning_tokens=${rt}, completion_tokens=${ct}). Increase LINEAGE_MAX_TOKENS or lower LINEAGE_EFFORT.`);
  }
  return { text: content, usage };
}

export async function runModelApi({
  prompt,
  files = [],
  reminder = '',
  timeoutMs = 20 * 60 * 1000,
  cacheKey = '',
  extraMessages = [],
}) {
  const key = process.env.SUBQ_API_KEY;
  if (!key) throw new Error('SUBQ_API_KEY not set (needed for the api backend)');
  const resolvedCacheKey = buildCacheKey(files, cacheKey);

  // Pin frozen corpus in the first user message so follow-up checks & closed-loop repair turns hit ~99% prompt cache.
  const messages = [
    {
      role: 'system',
      content:
        'You are a meticulous research-paper auditor. Read the entire attached corpus, including tables, footnotes and appendices, and return exactly the JSON object requested. No prose. No code fences.',
    },
  ];
  if (files.length > 0) {
    let corpusBlock = 'FROZEN ATTACHED CORPUS (all following audit, check, and repair turns refer to these exact LaTeX sources):';
    for (const f of files) {
      corpusBlock += `\n\n===== ATTACHED FILE: ${path.basename(f)} =====\n` + fs.readFileSync(f, 'utf8');
    }
    messages.push({ role: 'user', content: corpusBlock });
  }
  const taskMsg = reminder ? `${prompt}\n\n${reminder}` : prompt;
  messages.push({ role: 'user', content: taskMsg });
  for (const m of extraMessages) messages.push(m);

  const stream = process.env.LINEAGE_STREAM !== '0';
  const payload = {
    model: process.env.LINEAGE_MODEL_API || 'subq-savant-1.4',
    messages,
    reasoning_effort: process.env.LINEAGE_EFFORT || 'medium',
    max_tokens: resolveMaxTokens(process.env.LINEAGE_EFFORT || 'medium', process.env.LINEAGE_MAX_TOKENS),
    prompt_cache_key: resolvedCacheKey,
    stream,
    ...(stream ? { stream_options: { include_usage: true } } : {}),
  };
  const body = JSON.stringify(payload);
  const rawRetries = Number(process.env.LINEAGE_RETRIES);
  const attempts = Number.isFinite(rawRetries) && rawRetries >= 1 ? Math.floor(rawRetries) : 1;
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      const out = await postOnce({ key, body, stream, timeoutMs, cacheKey: resolvedCacheKey });
      return { ...out, cacheKey: resolvedCacheKey };
    } catch (e) {
      lastErr = e;
      const transient = /ECONNRESET|ETIMEDOUT|EPIPE|fetch failed/i.test(String(e.code || '') + ' ' + e.message);
      if (!transient || i === attempts - 1) throw e;
      console.error('retrying after:', e.message);
      await new Promise((r) => setTimeout(r, 15000));
    }
  }
  throw lastErr;
}

export function runModel({ prompt, files = [], cwd = process.cwd(), timeoutMs = 20 * 60 * 1000, logPath = null }) {
  const cli = findCli();
  const args = ['run', '--archived', '--format', 'json'];
  if (process.env.LINEAGE_AGENT !== 'none') args.push('--agent', process.env.LINEAGE_AGENT || 'lineage-extract');
  for (const f of files) args.push('--file', f);
  if (process.env.LINEAGE_MODEL) args.push('--model', process.env.LINEAGE_MODEL);
  args.push(prompt);
  if (logPath) fs.writeFileSync(logPath, '');
  return new Promise((resolve, reject) => {
    const child = spawn(cli, args, { cwd, shell: false });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('model call timed out after ' + timeoutMs + 'ms (partial events kept)'));
    }, timeoutMs);
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(new Error(`opencode CLI (${cli}) failed to start: ${e.message}. Set LINEAGE_OPENCODE_BIN or use --backend api.`));
    });
    child.stdout.on('data', (d) => {
      out += d;
      if (logPath) fs.appendFileSync(logPath, d);
    });
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error('opencode exited ' + code + ': ' + err.slice(0, 2000)));
      const texts = [];
      let usage = null;
      for (const line of out.split(/\r?\n/)) {
        if (!line.trim().startsWith('{')) continue;
        try {
          const ev = JSON.parse(line);
          if (ev.type === 'text' && ev.part?.text) texts.push(ev.part.text);
          if (ev.type === 'step_finish' && ev.part?.tokens) usage = ev.part.tokens;
        } catch {}
      }
      resolve({ text: texts.join('\n') || out, usage });
    });
  });
}
