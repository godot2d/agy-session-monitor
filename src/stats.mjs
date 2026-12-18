import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const AGY_DIR = path.join(os.homedir(), '.gemini', 'antigravity');
const CONV_DIR = path.join(AGY_DIR, 'conversations');
const ANNOT_DIR = path.join(AGY_DIR, 'annotations');
const SUMMARIES_DB = path.join(AGY_DIR, 'conversation_summaries.db');

export const WARN_KB = 350;
export const DANGER_KB = 600;

function findFocusedConversationId() {
  if (!fs.existsSync(ANNOT_DIR)) return '';
  try {
    const files = fs.readdirSync(ANNOT_DIR)
      .filter((f) => f.endsWith('.pbtxt'))
      .map((f) => {
        const full = path.join(ANNOT_DIR, f);
        try {
          const st = fs.statSync(full);
          return { id: f.slice(0, -6), full, mtimeMs: st.mtimeMs };
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => b.mtimeMs - a.mtimeMs)
      .slice(0, 8);

    let bestId = '';
    let bestSec = 0;
    for (const f of files) {
      try {
        const txt = fs.readFileSync(f.full, 'utf8');
        const m = txt.match(/last_user_view_time:\{seconds:(\d+)/);
        const sec = m ? Number(m[1]) : Math.floor(f.mtimeMs / 1000);
        if (sec > bestSec) {
          bestSec = sec;
          bestId = f.id;
        }
      } catch {
        // ignore
      }
    }
    return bestId;
  } catch {
    return '';
  }
}

function readVarint(buf, offset) {
  let val = 0;
  let shift = 0;
  let i = offset;
  while (i < buf.length) {
    const b = buf[i++];
    val += (b & 0x7f) * (2 ** shift);
    if ((b & 0x80) === 0) break;
    shift += 7;
    if (shift > 53) break;
  }
  return [val, i];
}

function parseTopFields(buf) {
  const fields = [];
  let i = 0;
  const n = buf.length;
  while (i < n) {
    const [tag, nextI] = readVarint(buf, i);
    i = nextI;
    const fnum = Math.floor(tag / 8);
    const wtype = tag & 7;
    if (wtype === 0) {
      const [val, ni] = readVarint(buf, i);
      i = ni;
      fields.push({ fnum, wtype, val });
    } else if (wtype === 1) {
      if (i + 8 > n) break;
      fields.push({ fnum, wtype, buf: buf.subarray(i, i + 8) });
      i += 8;
    } else if (wtype === 5) {
      if (i + 4 > n) break;
      fields.push({ fnum, wtype, buf: buf.subarray(i, i + 4) });
      i += 4;
    } else if (wtype === 2) {
      const [len, ni] = readVarint(buf, i);
      i = ni;
      if (i + len > n) break;
      fields.push({ fnum, wtype, buf: buf.subarray(i, i + len) });
      i += len;
    } else {
      break;
    }
  }
  return fields;
}

function isPrintableAscii(str) {
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c < 32 || c > 126) return false;
  }
  return str.length > 0;
}

function shortenModel(name) {
  if (!name) return '未知';
  return name.replace(/^Gemini 4 /, '').trim();
}

function extractGenInfo(blob) {
  let model = '';
  let modelRaw = '';
  let contextWindow = 0;
  let messageBytes = 0;

  if (!blob || blob.length === 0) {
    return { model: '未知', shortModel: '未知', contextWindow: 0, messageBytes: 0 };
  }

  const buf = Buffer.from(blob);
  const top = parseTopFields(buf);

  for (const f of top) {
    if (f.fnum === 1 && f.wtype === 2) {
      const inner = parseTopFields(f.buf);
      for (const sf of inner) {
        if (sf.fnum === 2 && sf.wtype === 2) {
          messageBytes += sf.buf.length;
        } else if (sf.fnum === 21 && sf.wtype === 2 && sf.buf.length < 100) {
          const s = sf.buf.toString('utf8');
          if (isPrintableAscii(s)) model = s;
        } else if (sf.fnum === 19 && sf.wtype === 2 && sf.buf.length < 100) {
          const s = sf.buf.toString('utf8');
          if (isPrintableAscii(s)) modelRaw = s;
        }
      }
    } else if (f.fnum === 3 && f.wtype === 2) {
      const inner = parseTopFields(f.buf);
      for (const sf of inner) {
        if (sf.fnum === 6 && sf.wtype === 0 && sf.val > 1000) {
          contextWindow = sf.val;
        } else if (sf.fnum === 28 && sf.wtype === 2 && sf.buf.length < 100 && !modelRaw) {
          const s = sf.buf.toString('utf8');
          if (isPrintableAscii(s)) modelRaw = s;
        }
      }
    }
  }

  const fullModel = model || modelRaw || '未知';
  return {
    model: fullModel,
    shortModel: shortenModel(fullModel),
    contextWindow,
    messageBytes,
  };
}

function extractStepTimestamp(metaBlob) {
  if (!metaBlob || metaBlob.length === 0) return 0;
  const buf = Buffer.from(metaBlob);
  const top = parseTopFields(buf);
  for (const f of top) {
    if ((f.fnum === 1 || f.fnum === 6 || f.fnum === 32) && f.wtype === 2 && f.buf.length <= 20) {
      const inner = parseTopFields(f.buf);
      for (const sf of inner) {
        if (sf.fnum === 1 && sf.wtype === 0 && sf.val > 1_700_000_000 && sf.val < 2_500_000_000) {
          return sf.val;
        }
      }
    }
  }
  return 0;
}

function loadTitlesMap() {
  const map = new Map();
  if (!fs.existsSync(SUMMARIES_DB)) return map;
  let db;
  try {
    db = new DatabaseSync(SUMMARIES_DB, { open: true, readOnly: true });
    const rows = db.prepare('SELECT conversation_id, title FROM conversation_summaries').all();
    for (const r of rows) {
      map.set(r.conversation_id, r.title || '');
    }
  } catch {
    // ignore
  } finally {
    if (db) {
      try { db.close(); } catch {}
    }
  }
  return map;
}

function classifyCache(idleSec) {
  if (idleSec < 300) {
    return {
      level: 'hot',
      shortLabel: '热缓存 (<5m)',
      label: '5 分钟内 · 缓存热',
      detail: 'Prompt 缓存活跃，继续聊最省额度',
    };
  }
  if (idleSec < 3600) {
    return {
      level: 'warm',
      shortLabel: '超 5 分钟',
      label: '已超 5 分钟 · 短期缓存可能失效',
      detail: '长会话续聊可能触发缓存重建',
    };
  }
  return {
    level: 'cold',
    shortLabel: '超 1 小时',
    label: '已超 1 小时 · 缓存已冷',
    detail: '长会话建议先 /compact 或新开会话',
  };
}

function classifyContext(msgKB) {
  if (msgKB >= DANGER_KB) {
    return {
      level: 'danger',
      label: 'Token 爆炸区',
      advice: `正文已达 ${msgKB} KB（≥${DANGER_KB} KB），强烈建议立刻 /compact 或新开会话`,
    };
  }
  if (msgKB >= WARN_KB) {
    return {
      level: 'warn',
      label: '偏重提醒',
      advice: `正文已达 ${msgKB} KB（≥${WARN_KB} KB），阶段完成后建议 /compact`,
    };
  }
  return {
    level: 'ok',
    label: '健康',
    advice: '上下文适中，可正常继续',
  };
}

export function collectActiveSessions(limit = 8, includeSideQuestions = false) {
  const nowSec = Math.floor(Date.now() / 1000);
  const titles = loadTitlesMap();

  if (!fs.existsSync(CONV_DIR)) {
    return {
      generatedAt: new Date().toISOString(),
      nowSec,
      sessions: [],
    };
  }

  const focusedId = findFocusedConversationId();

  const entries = fs.readdirSync(CONV_DIR)
    .filter((f) => f.endsWith('.db'))
    .map((f) => {
      const full = path.join(CONV_DIR, f);
      try {
        const st = fs.statSync(full);
        return { id: f.slice(0, -3), path: full, mtimeSec: Math.floor(st.mtimeMs / 1000), sizeBytes: st.size };
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => b.mtimeSec - a.mtimeSec);

  const candidates = entries.slice(0, Math.max(limit * 3, 24));
  if (focusedId && !candidates.some((c) => c.id === focusedId)) {
    const focusedEntry = entries.find((e) => e.id === focusedId);
    if (focusedEntry) candidates.unshift(focusedEntry);
  }
  const sessions = [];

  for (const item of candidates) {
    if (sessions.length >= limit) break;
    let db;
    try {
      db = new DatabaseSync(item.path, { open: true, readOnly: true });
      const metaRow = db.prepare('SELECT trajectory_type FROM trajectory_meta LIMIT 1').get();
      const ttype = metaRow ? metaRow.trajectory_type : 4;
      const isSideQuestion = ttype === 22;
      if (isSideQuestion && !includeSideQuestions) continue;

      const stepCount = db.prepare('SELECT count(*) AS c FROM steps').get()?.c ?? 0;
      const userTurns = db.prepare('SELECT count(*) AS c FROM steps WHERE step_type = 14').get()?.c ?? 0;
      const llmCalls = db.prepare('SELECT count(*) AS c FROM gen_metadata').get()?.c ?? 0;

      const lastStep = db.prepare('SELECT metadata FROM steps ORDER BY idx DESC LIMIT 1').get();
      const stepTs = lastStep ? extractStepTimestamp(lastStep.metadata) : 0;
      const lastActivitySec = stepTs > 0 ? Math.max(stepTs, item.mtimeSec) : item.mtimeSec;
      const idleSec = Math.max(0, nowSec - lastActivitySec);

      // Detect if user just sent /compact or a compact checkpoint (step_type=23) is in progress
      const recentSteps = db.prepare('SELECT step_type, step_payload FROM steps ORDER BY idx DESC LIMIT 5').all();
      let isCompacting = false;
      for (const rs of recentSteps) {
        if (rs.step_type === 23) {
          isCompacting = true;
          break;
        }
        if (rs.step_type === 14 && rs.step_payload) {
          const txt = Buffer.from(rs.step_payload).toString('utf8');
          if (txt.includes('/compact')) {
            isCompacting = true;
          }
          break;
        }
      }

      const lastGen = db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx DESC LIMIT 1').get();
      const genInfo = extractGenInfo(lastGen?.data);

      const title = titles.get(item.id) || (isSideQuestion ? `侧边提问 (${item.id.slice(0, 8)})` : `未命名会话 (${item.id.slice(0, 8)})`);

      const msgKB = Math.round(genInfo.messageBytes / 1024);
      const estTokensK = Math.round((genInfo.messageBytes / 3.2) / 1000);
      const cache = classifyCache(idleSec);
      const ctxStatus = classifyContext(msgKB);

      sessions.push({
        id: item.id,
        title,
        isSideQuestion,
        isCompacting,
        steps: stepCount,
        userTurns,
        llmCalls,
        lastGenIdx: lastGen?.idx ?? 0,
        model: genInfo.model,
        shortModel: genInfo.shortModel,
        contextWindow: genInfo.contextWindow,
        msgKB,
        estTokensK,
        lastActivitySec,
        idleSec,
        cache,
        ctxStatus,
      });
    } catch {
      // skip
    } finally {
      if (db) {
        try { db.close(); } catch {}
      }
    }
  }

  sessions.sort((a, b) => {
    if (focusedId && a.id === focusedId) return -1;
    if (focusedId && b.id === focusedId) return 1;
    return b.lastActivitySec - a.lastActivitySec;
  });

  return {
    generatedAt: new Date().toISOString(),
    nowSec,
    focusedId,
    thresholds: { warnKB: WARN_KB, dangerKB: DANGER_KB },
    sessions,
  };
}
