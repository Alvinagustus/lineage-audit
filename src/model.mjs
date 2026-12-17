import { spawn } from 'node:child_process';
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

async function postOnce({ key, body, stream, timeoutMs }) {
  const res = await fetch('https://api.subq.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
    },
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
    return { text: json.choices?.[0]?.message?.content || '', usage: json.usage || null };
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
  return { text: content, usage };
}

export async function runModelApi({ prompt, files = [], reminder = '', timeoutMs = 20 * 60 * 1000 }) {
  const key = process.env.SUBQ_API_KEY;
  if (!key) throw new Error('SUBQ_API_KEY not set (needed for the api backend)');
  let text = prompt;
  for (const f of files) {
    text += `\n\n===== ATTACHED FILE: ${path.basename(f)} =====\n` + fs.readFileSync(f, 'utf8');
  }
  if (reminder) text += '\n\n' + reminder;
  const stream = process.env.LINEAGE_STREAM !== '0';
  const body = JSON.stringify({
    model: process.env.LINEAGE_MODEL_API || 'subq-savant-1.4',
    messages: [
      {
        role: 'system',
        content:
          'You are a meticulous research-paper auditor. Read the entire attached corpus, including tables, footnotes and appendices, and return exactly the JSON object requested. No prose. No code fences.',
      },
      { role: 'user', content: text },
    ],
    reasoning_effort: process.env.LINEAGE_EFFORT || 'high',
    max_tokens: Number(process.env.LINEAGE_MAX_TOKENS || 32000),
    stream,
  });
  const attempts = Math.max(1, Number(process.env.LINEAGE_RETRIES || 1));
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      return await postOnce({ key, body, stream, timeoutMs });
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
