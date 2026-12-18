import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { collectActiveSessions } from './stats.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = 'ui://agy-session-monitor/app.html';
const APP_HTML_PATH = process.env.AGY_MONITOR_HTML || path.join(__dirname, 'app.html');

const server = new McpServer({
  name: 'agy-session-monitor',
  version: '1.0.0',
});

function formatTextSummary(data) {
  if (!data.sessions.length) return '未找到活跃的 Antigravity 会话。';
  const top = data.sessions[0];
  const mins = Math.floor(top.idleSec / 60);
  const lines = [
    `当前/最近活跃会话：${top.title}`,
    `- 对话正文：${top.msgKB} KB（约 ${top.estTokensK}K tokens，${top.ctxStatus.label}）`,
    `- 步数与模型：${top.steps} 步 / ${top.llmCalls} 次调用 / ${top.shortModel}`,
    `- 缓存状态：${top.cache.label}（距上次活动 ${mins} 分钟）`,
    `- 建议：${top.ctxStatus.advice}`,
  ];
  return lines.join('\n');
}

server.registerResource(
  'session-monitor-app',
  APP_URI,
  {
    title: '会话与缓存监控面板',
    description: '实时展示当前与最近活跃 Antigravity 会话的步数、上下文体积、模型及 5 分钟/1 小时缓存状态。',
    mimeType: 'text/html;profile=mcp-app',
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => {
    const html = fs.readFileSync(APP_HTML_PATH, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: 'text/html;profile=mcp-app',
          text: html,
        },
      ],
    };
  },
);

server.registerTool(
  'open_session_monitor',
  {
    title: '会话与缓存监控',
    description: '打开当前与最近活跃 Antigravity 会话监控面板，查看步数、上下文体积、模型及 5 分钟/1 小时缓存状态。',
    inputSchema: {
      limit: z.number().int().min(1).max(30).optional().describe('显示的最近活跃会话数量，默认 8'),
      includeSideQuestions: z.boolean().optional().describe('是否包含 Side Question 侧边提问，默认 false'),
    },
    _meta: {
      ui: {
        resourceUri: APP_URI,
      },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: '会话监控' },
          { type: 'global', title: '会话监控' },
        ],
      },
    },
  },
  async (args = {}) => {
    const limit = typeof args.limit === 'number' ? args.limit : 8;
    const includeSideQuestions = Boolean(args.includeSideQuestions);
    const data = collectActiveSessions(limit, includeSideQuestions);
    return {
      content: [{ type: 'text', text: formatTextSummary(data) }],
      structuredContent: data,
    };
  },
);

server.registerTool(
  'refresh_session_stats',
  {
    title: '刷新会话状态',
    description: '仅限面板内部调用的零 Token 刷新工具。',
    inputSchema: {
      limit: z.number().int().min(1).max(30).optional(),
      includeSideQuestions: z.boolean().optional(),
    },
    _meta: {
      ui: {
        visibility: ['app'],
      },
    },
  },
  async (args = {}) => {
    const limit = typeof args.limit === 'number' ? args.limit : 8;
    const includeSideQuestions = Boolean(args.includeSideQuestions);
    const data = collectActiveSessions(limit, includeSideQuestions);
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: data,
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
