import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'agy-session-monitor', version: '1.2.0' }, {});

let state = {
  data: null,
  loading: true,
  error: '',
  mode: 'active', // 'current' | 'active' (<=1h) | 'recent5'
  autoRefresh: true,
  confirmCompact: false,
  compactSentMsg: '',
  canSendMessage: false,
};

let refreshTimer = null;

function formatIdle(sec) {
  if (sec < 60) return '刚刚';
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins} 分钟前`;
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  if (hrs < 24) return remMin > 0 ? `${hrs} 小时 ${remMin} 分前` : `${hrs} 小时前`;
  return `${Math.floor(hrs / 24)} 天前`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function kbPct(kb) {
  return Math.min(100, Math.round((kb / 600) * 100));
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;

  const allSessions = state.data?.sessions || [];
  const current = allSessions[0] || null;
  let others = [];
  if (state.mode === 'active') {
    others = allSessions.slice(1).filter((s) => s.idleSec < 3600);
  } else if (state.mode === 'recent5') {
    others = allSessions.slice(1, 5);
  }

  const updatedText = state.data?.generatedAt
    ? new Date(state.data.generatedAt).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : '--:--';

  root.innerHTML = `
    <header class="topbar">
      <div class="top-row">
        <span class="time-text">更新 ${escapeHtml(updatedText)}</span>
        <div class="top-btns">
          <button id="btn-refresh" class="btn-mini" type="button">刷新</button>
          <button id="btn-auto" class="btn-mini ${state.autoRefresh ? 'btn-on' : ''}" type="button" aria-pressed="${state.autoRefresh}">
            ${state.autoRefresh ? '自动:开' : '自动:关'}
          </button>
        </div>
      </div>
      <div class="tabs" role="tablist" aria-label="视图范围">
        <button class="tab ${state.mode === 'current' ? 'active' : ''}" data-mode="current" role="tab" aria-selected="${state.mode === 'current'}">仅当前</button>
        <button class="tab ${state.mode === 'active' ? 'active' : ''}" data-mode="active" role="tab" aria-selected="${state.mode === 'active'}">1小时内活跃</button>
        <button class="tab ${state.mode === 'recent5' ? 'active' : ''}" data-mode="recent5" role="tab" aria-selected="${state.mode === 'recent5'}">最近5个</button>
      </div>
    </header>

    ${state.error ? `<div class="err-box" role="alert">读取失败：${escapeHtml(state.error)}</div>` : ''}

    <main>
      ${!current ? `
        <div class="card">暂未检测到活跃会话。</div>
      ` : `
        <section class="card featured" aria-labelledby="cur-title">
          <div class="cur-header">
            <h2 id="cur-title" class="cur-title">${escapeHtml(current.title)}</h2>
            <div class="badge-row">
              <span class="pill pill-${current.ctxStatus.level}">${current.msgKB} KB · ${escapeHtml(current.ctxStatus.label)}</span>
              <span class="pill pill-${current.cache.level}">${escapeHtml(current.cache.label)}</span>
            </div>
            <div class="idle-line">距上次活动：${escapeHtml(formatIdle(current.idleSec))} · ${escapeHtml(current.cache.detail)}</div>
          </div>

          <div class="kv-grid">
            <div class="kv">
              <span class="k">对话正文（核心指标）</span>
              <strong class="v">${current.msgKB} KB（约 ${current.estTokensK}K tok）</strong>
            </div>
            <div class="kv">
              <span class="k">步数 / 调用</span>
              <strong class="v">${current.steps} 步 / ${current.llmCalls} 次</strong>
            </div>
            <div class="kv kv-wide">
              <span class="k">当前模型</span>
              <strong class="v">${escapeHtml(current.shortModel)}</strong>
            </div>
          </div>

          <div class="bar-wrap">
            <div class="bar-head">
              <span>正文警戒线</span>
              <span>${current.msgKB} / 600 KB</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill fill-${current.ctxStatus.level}" style="width:${kbPct(current.msgKB)}%"></div>
            </div>
            <div class="bar-hint">350 KB 黄灯提醒 · 600 KB 红灯爆炸（${escapeHtml(current.ctxStatus.advice)}）</div>
          </div>

          ${state.canSendMessage ? `
            <div class="compact-row">
              ${!state.confirmCompact ? `
                <button id="btn-compact" class="btn-compact ${current.ctxStatus.level !== 'ok' || current.cache.level === 'cold' ? 'btn-compact-hot' : ''}" type="button">
                  发送 /compact 压缩当前会话
                </button>
              ` : `
                <span class="confirm-msg">确认发送 /compact？</span>
                <button id="btn-compact-yes" class="btn-mini btn-on" type="button">确认</button>
                <button id="btn-compact-no" class="btn-mini" type="button">取消</button>
              `}
              ${state.compactSentMsg ? `<span class="sent-msg" aria-live="polite">${escapeHtml(state.compactSentMsg)}</span>` : ''}
            </div>
          ` : ''}
        </section>
      `}

      ${state.mode !== 'current' ? `
        <section class="others-sec" aria-labelledby="others-h">
          <h3 id="others-h" class="sec-h">
            ${state.mode === 'active' ? `1 小时内其他活跃会话（${others.length}）` : `其他最近会话（${others.length}）`}
          </h3>
          ${others.length === 0 ? `
            <div class="empty-tip">1 小时内没有其他活跃会话。</div>
          ` : `
            <ul class="list">
              ${others.map((s) => `
                <li class="card item">
                  <div class="item-title">${escapeHtml(s.title)}</div>
                  <div class="item-badges">
                    <span class="pill pill-${s.ctxStatus.level}">${s.msgKB} KB · ${escapeHtml(s.ctxStatus.label)}</span>
                    <span class="pill pill-${s.cache.level}">${escapeHtml(s.cache.shortLabel)} · ${escapeHtml(formatIdle(s.idleSec))}</span>
                  </div>
                  <div class="item-sub">${escapeHtml(s.shortModel)} · ${s.steps} 步 · ${s.llmCalls} 次调用</div>
                </li>
              `).join('')}
            </ul>
          `}
        </section>
      ` : ''}
    </main>
  `;

  document.getElementById('btn-refresh')?.addEventListener('click', () => doRefresh());
  document.getElementById('btn-auto')?.addEventListener('click', () => {
    state.autoRefresh = !state.autoRefresh;
    setupTimer();
    render();
  });
  document.querySelectorAll('.tab').forEach((el) => {
    el.addEventListener('click', () => {
      state.mode = el.getAttribute('data-mode') || 'active';
      render();
    });
  });
  document.getElementById('btn-compact')?.addEventListener('click', () => {
    state.confirmCompact = true;
    state.compactSentMsg = '';
    render();
  });
  document.getElementById('btn-compact-no')?.addEventListener('click', () => {
    state.confirmCompact = false;
    render();
  });
  document.getElementById('btn-compact-yes')?.addEventListener('click', async () => {
    state.confirmCompact = false;
    try {
      await app.sendMessage({
        role: 'user',
        content: [{ type: 'text', text: '/compact' }],
      });
      state.compactSentMsg = '已发送 /compact';
    } catch (err) {
      state.compactSentMsg = `失败：${err?.message || String(err)}`;
    }
    render();
  });
}

async function doRefresh() {
  state.loading = true;
  state.error = '';
  try {
    const res = await app.callServerTool({
      name: 'refresh_session_stats',
      arguments: { limit: 8, includeSideQuestions: false },
    });
    if (res?.structuredContent) {
      state.data = res.structuredContent;
    }
  } catch (err) {
    state.error = err?.message || String(err);
  } finally {
    state.loading = false;
    render();
  }
}

function setupTimer() {
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
  if (state.autoRefresh) {
    refreshTimer = setInterval(() => {
      if (!state.loading && !state.confirmCompact && document.visibilityState === 'visible') doRefresh();
    }, 10000);
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !state.loading) {
    doRefresh();
  }
});

window.addEventListener('focus', () => {
  if (!state.loading) {
    doRefresh();
  }
});

app.ontoolinput = () => {
  state.loading = true;
};

app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    state.data = result.structuredContent;
  }
  state.loading = false;
  render();
};

app.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

async function init() {
  render();
  await app.connect();
  const ctx = app.getHostContext();
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);

  state.canSendMessage = Boolean(app.getHostCapabilities()?.message);
  setupTimer();
  render();
  if (!state.data) {
    await doRefresh();
  }
}

init().catch((err) => {
  state.loading = false;
  state.error = err?.message || String(err);
  render();
});
