import { spawn } from 'node:child_process';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';

export function findCli() {
  const candidates = [process.env.LINEAGE_OPENCODE_BIN];
  if (process.env.LOCALAPPDATA)
    candidates.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'ai.opencode.desktop', 'resources', 'opencode-cli.exe'));
  candidates.push('opencode');
  for (const c of candidates) {
    if (!c) continue;
    if (c === 'opencode') return c;
    if (fs.existsSync(c)) return c;
  }
  throw new Error('opencode CLI not found; set LINEAGE_OPENCODE_BIN to the executable path');
}

function postOnce({ key, body, stream, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'api.subq.ai',
        path: '/v1/chat/completions',
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + key,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        const status = res.statusCode;
        let raw = '';
        let content = '';
        let usage = null;
        let buf = '';
        res.on('data', (d) => {
          const chunk = d.toString('utf8');
          if (status < 200 || status >= 300 || !stream) {
            raw += chunk;
            return;
          }
          buf += chunk;
          let idx;
          while ((idx = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, idx).trim();
            buf = buf.slice(idx + 1);
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (payload === '[DONE]') continue;
            try {
              const ev = JSON.parse(payload);
              const delta = ev.choices?.[0]?.delta?.content;
              if (delta) content += delta;
              if (ev.usage) usage = ev.usage;
            } catch {}
          }
        });
        res.on('end', () => {
          clearTimeout(timer);
          if (status < 200 || status >= 300) {
            let msg = raw.slice(0, 400);
            try { msg = JSON.parse(raw).error?.message || msg; } catch {}
            return reject(new Error('SubQ API ' + status + ': ' + msg));
          }
          if (!stream) {
            try {
              const json = JSON.parse(raw);
              return resolve({ text: json.choices?.[0]?.message?.content || '', usage: json.usage || null });
            } catch {
              return reject(new Error('bad JSON from API: ' + raw.slice(0, 300)));
            }
          }
          resolve({ text: content, usage });
        });
        res.on('error', (e) => {
          clearTimeout(timer);
          reject(e);
        });
      }
    );
    req.setTimeout(0);
    const timer = setTimeout(() => {
      req.destroy();
      reject(new Error('api call timed out after ' + timeoutMs + 'ms'));
    }, timeoutMs);
    req.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    req.write(body);
    req.end();
  });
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
  const attempts = Number(process.env.LINEAGE_RETRIES || 2);
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      return await postOnce({ key, body, stream, timeoutMs });
    } catch (e) {
      lastErr = e;
      const transient = /ECONNRESET|socket hang up|ETIMEDOUT|EPIPE|timeout/i.test(String(e.code || '') + ' ' + e.message);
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
  return new Promise((resolve, reject) => {
    const child = spawn(cli, args, { cwd, shell: false });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('model call timed out after ' + timeoutMs + 'ms (partial events kept)'));
    }, timeoutMs);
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
