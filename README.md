# agy-session-monitor

Antigravity 本地会话与缓存监控插件（MCP App + Context Guard Hooks）。

## 功能

- **实时会话监控面板（MCP App）**：查看当前与最近活跃 Antigravity 会话的对话正文体积（KB / 估算 Token）、步数、模型调用次数、当前模型以及 5 分钟 / 1 小时 Prompt 缓存状态。
- **上下文警戒线**：350 KB 黄灯提醒、600 KB 红灯预警，支持在面板内一键发送 `/compact`。
- **防上下文爆炸 Hooks（`hooks.json`）**：
  - `PreToolUse`：自动限制单次 `read_file` 行数（默认最多 300 行），并对高输出风险命令进行输出截断并落盘完整日志。
  - `PreInvocation`：单轮连续调用达到 20 / 30 次时注入收敛提醒。
- **macOS 桌面提醒脚本（可选）**：`bin/agy-alert-daemon.mjs` 可配合 `launchd` / `cron` 定时检测活跃会话体积并发送系统通知。

## 环境要求

- Node.js >= 22.5（使用了内置 `node:sqlite` 模块），且 `node` 命令在 `PATH` 中可用。

## 安装与使用

1. 将仓库克隆到 Antigravity 插件目录：

```bash
git clone https://github.com/godot2d/agy-session-monitor.git ~/.gemini/config/plugins/agy-session-monitor
cd ~/.gemini/config/plugins/agy-session-monitor
npm install
npm run build
```

2. 在 Antigravity 插件管理器中启用 `agy-session-monitor`，即可在侧栏或全局入口打开「会话监控」面板。
