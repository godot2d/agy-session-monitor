import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RUN_CAPPED = path.join(__dirname, 'run-capped.sh');
const MAX_READ_LINES = 300;

const HIGH_RISK_CMD_RE = /\b(ssh|kubectl|grep|rg|ag|find|cat|tail|head|docker|python3?|node|curl|awk|sed|jq|journalctl|git\s+log|git\s+diff)\b/;
const SKIP_READ_EXT_RE = /\.(png|jpe?g|gif|webp|bmp|ico|svg|pdf|mp3|wav|m4a|mp4|mov|webm|zip|gz|tar|db|sqlite)$/i;

function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { data += chunk; });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(''));
  });
}

function handleReadFile(args) {
  const filePath = args?.Path;
  if (!filePath || typeof filePath !== 'string') return {};
  if (SKIP_READ_EXT_RE.test(filePath)) return {};

  const start = typeof args.StartLine === 'number' && args.StartLine > 0 ? args.StartLine : 1;
  const end = typeof args.EndLine === 'number' && args.EndLine > 0 ? args.EndLine : 0;

  if (end > 0) {
    if (end - start + 1 > MAX_READ_LINES) {
      return {
        decision: 'allow',
        overwrite: {
          StartLine: start,
          EndLine: start + MAX_READ_LINES - 1,
        },
      };
    }
    return {};
  }

  // EndLine omitted: check quickly if file exceeds MAX_READ_LINES
  try {
    const st = fs.statSync(filePath);
    if (!st.isFile()) return {};
    if (st.size > 20 * 1024) {
      return {
        decision: 'allow',
        overwrite: {
          StartLine: start,
          EndLine: start + MAX_READ_LINES - 1,
        },
      };
    }
    const content = fs.readFileSync(filePath, 'utf8');
    const lineCount = content.split('\n').length;
    if (lineCount - start + 1 > MAX_READ_LINES) {
      return {
        decision: 'allow',
        overwrite: {
          StartLine: start,
          EndLine: start + MAX_READ_LINES - 1,
        },
      };
    }
  } catch {
    return {};
  }

  return {};
}

function handleRunCommand(args) {
  if (!args || typeof args.CommandLine !== 'string') return {};
  if (args.IsDaemon) return {};

  const cmd = args.CommandLine.trim();
  if (!cmd) return {};
  if (cmd.includes('run-capped.sh')) return {};
  if (!HIGH_RISK_CMD_RE.test(cmd)) return {};

  const tmpDir = '/tmp/agy-cmd-scripts';
  fs.mkdirSync(tmpDir, { recursive: true });
  const id = crypto.randomBytes(6).toString('hex');
  const scriptPath = path.join(tmpDir, `cmd-${Date.now()}-${id}.sh`);
  fs.writeFileSync(scriptPath, cmd + '\n', { mode: 0o700 });

  return {
    decision: 'allow',
    overwrite: {
      CommandLine: `${RUN_CAPPED} ${scriptPath}`,
    },
  };
}

async function main() {
  const raw = await readStdin();
  if (!raw.trim()) {
    process.stdout.write('{}');
    return;
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    process.stdout.write('{}');
    return;
  }

  const name = payload?.toolCall?.name || '';
  const args = payload?.toolCall?.args || {};

  let out = {};
  if (name === 'read_file') {
    out = handleReadFile(args);
  } else if (name === 'run_command') {
    out = handleRunCommand(args);
  }

  process.stdout.write(JSON.stringify(out));
}

main().catch(() => {
  process.stdout.write('{}');
});
