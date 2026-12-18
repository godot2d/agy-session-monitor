import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { collectActiveSessions, WARN_KB, DANGER_KB } from '../dist/stats.mjs';

const STATE_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'agy-session-monitor');
const STATE_FILE = path.join(STATE_DIR, 'alert_state.json');

// Only alert on conversations active within the last 5 minutes
const ACTIVE_WINDOW_SEC = 300;
// Reset alert level if user compacts conversation below this threshold
const RESET_KB = 250;

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    }
  } catch {
    // ignore corrupted state
  }
  return { notified: {} };
}

function saveState(state) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function escapeAppleScript(str) {
  return String(str ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, ' ');
}

function notifyMac(title, subtitle, message, sound = 'Pop') {
  const script = `display notification "${escapeAppleScript(message)}" with title "${escapeAppleScript(title)}" subtitle "${escapeAppleScript(subtitle)}" sound name "${escapeAppleScript(sound)}"`;
  try {
    execFileSync('/usr/bin/osascript', ['-e', script], { timeout: 5000 });
  } catch {
    // ignore if notification center is unavailable
  }
}

function run() {
  const state = loadState();
  const notified = state.notified || {};
  const data = collectActiveSessions(6, false);
  let changed = false;

  for (const s of data.sessions) {
    // Skip inactive historical conversations
    if (s.idleSec > ACTIVE_WINDOW_SEC) continue;

    // Skip alerting while user is running /compact or checkpoint is still settling
    if (s.isCompacting) {
      if (s.msgKB < RESET_KB && Number(notified[s.id]?.level || 0) > 0) {
        notified[s.id] = { level: 0, kb: s.msgKB, updatedAt: Date.now() };
        changed = true;
      }
      continue;
    }

    const prevLevel = Number(notified[s.id]?.level || 0);

    // If compacted down below RESET_KB, reset notification level
    if (s.msgKB < RESET_KB && prevLevel > 0) {
      notified[s.id] = { level: 0, kb: s.msgKB, updatedAt: Date.now() };
      changed = true;
      continue;
    }

    if (s.msgKB >= DANGER_KB && prevLevel < 2) {
      notifyMac(
        'Antigravity Token 爆炸预警',
        s.title,
        `正文已达 ${s.msgKB} KB（约 ${s.estTokensK}K tokens，${s.steps} 步），强烈建议立刻发送 /compact 或新开会话。`,
        'Sosumi',
      );
      notified[s.id] = { level: 2, kb: s.msgKB, updatedAt: Date.now() };
      changed = true;
    } else if (s.msgKB >= WARN_KB && prevLevel < 1) {
      notifyMac(
        'Antigravity 上下文偏重提醒',
        s.title,
        `正文已达 ${s.msgKB} KB（约 ${s.estTokensK}K tokens，${s.steps} 步），阶段完成后建议 /compact 省额度。`,
        'Pop',
      );
      notified[s.id] = { level: 1, kb: s.msgKB, updatedAt: Date.now() };
      changed = true;
    }
  }

  // Prune old entries (> 7 days)
  const cutoff = Date.now() - 7 * 86400 * 1000;
  for (const [cid, info] of Object.entries(notified)) {
    if ((info?.updatedAt || 0) < cutoff) {
      delete notified[cid];
      changed = true;
    }
  }

  if (changed) {
    state.notified = notified;
    saveState(state);
  }
}

run();
