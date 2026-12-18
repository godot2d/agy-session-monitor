import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, 'dist');
fs.mkdirSync(distDir, { recursive: true });

const result = await esbuild.build({
  entryPoints: [path.join(__dirname, 'src', 'app.js')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  minify: true,
  write: false,
});

const bundledJs = result.outputFiles[0].text;

const css = `
:root { color-scheme: light dark; }
* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 10px;
  background: var(--color-background-primary, #121316);
  color: var(--color-text-primary, #e8eaed);
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
  font-size: 12px;
  line-height: 1.45;
}
.topbar { margin-bottom: 10px; }
.top-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}
.time-text {
  font-size: 11px;
  color: var(--color-text-secondary, #9aa0a6);
}
.top-btns { display: flex; gap: 6px; }
.btn-mini {
  padding: 3px 8px;
  border-radius: 5px;
  border: 1px solid var(--color-border-primary, #3c4043);
  background: var(--color-background-secondary, #1e2025);
  color: var(--color-text-primary, #e8eaed);
  font-size: 11px;
  cursor: pointer;
}
.btn-on {
  background: rgba(26, 115, 232, 0.22);
  border-color: rgba(59, 130, 246, 0.55);
  color: var(--color-text-info, #8ab4f8);
}
.tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  background: var(--color-background-secondary, #1a1c20);
  padding: 3px;
  border-radius: 7px;
  border: 1px solid var(--color-border-primary, #2e3138);
}
.tab {
  border: none;
  background: transparent;
  color: var(--color-text-secondary, #9aa0a6);
  padding: 4px 2px;
  border-radius: 5px;
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
}
.tab.active {
  background: var(--color-background-tertiary, #2c3038);
  color: var(--color-text-primary, #fff);
  font-weight: 600;
}
.card {
  background: var(--color-background-secondary, #1a1c20);
  border: 1px solid var(--color-border-primary, #2e3138);
  border-radius: 8px;
  padding: 10px 11px;
  margin-bottom: 8px;
}
.featured { border-color: rgba(59, 130, 246, 0.5); }
.cur-title {
  margin: 0 0 6px;
  font-size: 14px;
  font-weight: 600;
  word-break: break-word;
}
.badge-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-bottom: 5px;
}
.pill {
  display: inline-block;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}
.pill-ok, .pill-hot {
  background: rgba(52, 168, 83, 0.16);
  color: var(--color-text-success, #81c995);
  border: 1px solid rgba(52, 168, 83, 0.35);
}
.pill-warn, .pill-warm {
  background: rgba(251, 188, 4, 0.14);
  color: var(--color-text-warning, #fdd663);
  border: 1px solid rgba(251, 188, 4, 0.35);
}
.pill-danger, .pill-cold {
  background: rgba(234, 67, 53, 0.16);
  color: var(--color-text-danger, #f28b82);
  border: 1px solid rgba(234, 67, 53, 0.35);
}
.idle-line {
  font-size: 11px;
  color: var(--color-text-secondary, #9aa0a6);
  margin-bottom: 8px;
}
.kv-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  margin-bottom: 9px;
}
.kv {
  background: var(--color-background-tertiary, #22252b);
  border-radius: 6px;
  padding: 6px 8px;
}
.kv-wide { grid-column: 1 / -1; }
.k {
  display: block;
  font-size: 10px;
  color: var(--color-text-secondary, #9aa0a6);
}
.v {
  display: block;
  font-size: 12px;
  font-weight: 600;
  margin-top: 1px;
}
.bar-wrap { margin-bottom: 8px; }
.bar-head {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--color-text-secondary, #bdc1c6);
  margin-bottom: 4px;
}
.bar-track {
  height: 6px;
  border-radius: 999px;
  background: var(--color-background-tertiary, #2c2f36);
  overflow: hidden;
}
.bar-fill { height: 100%; border-radius: 999px; }
.fill-ok { background: #34a853; }
.fill-warn { background: #fbbc04; }
.fill-danger { background: #ea4335; }
.bar-hint {
  margin-top: 4px;
  font-size: 11px;
  color: var(--color-text-secondary, #9aa0a6);
}
.compact-row {
  padding-top: 8px;
  border-top: 1px solid var(--color-border-primary, #2e3138);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.btn-compact {
  width: 100%;
  padding: 6px 10px;
  border-radius: 6px;
  border: 1px solid var(--color-border-primary, #3c4043);
  background: var(--color-background-tertiary, #22252b);
  color: var(--color-text-primary, #e8eaed);
  font-size: 12px;
  cursor: pointer;
}
.btn-compact-hot {
  border-color: rgba(251, 188, 4, 0.6);
  color: var(--color-text-warning, #fdd663);
}
.confirm-msg, .sent-msg {
  font-size: 11px;
  color: var(--color-text-secondary, #bdc1c6);
}
.sec-h {
  margin: 10px 0 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary, #9aa0a6);
}
.list { list-style: none; padding: 0; margin: 0; }
.item { padding: 8px 10px; }
.item-title {
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 5px;
  word-break: break-word;
}
.item-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-bottom: 4px;
}
.item-sub {
  font-size: 11px;
  color: var(--color-text-secondary, #9aa0a6);
}
.empty-tip {
  font-size: 11px;
  color: var(--color-text-secondary, #9aa0a6);
  padding: 6px 2px;
}
.err-box {
  padding: 7px 10px;
  border-radius: 6px;
  margin-bottom: 8px;
  background: rgba(234, 67, 53, 0.16);
  color: var(--color-text-danger, #f28b82);
}
`;

const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>会话与缓存监控</title>
  <style>${css}</style>
</head>
<body>
  <div id="app">加载中…</div>
  <script type="module">${bundledJs}</script>
</body>
</html>
`;

fs.writeFileSync(path.join(distDir, 'app.html'), html, 'utf8');
fs.copyFileSync(path.join(__dirname, 'src', 'stats.mjs'), path.join(distDir, 'stats.mjs'));
fs.copyFileSync(path.join(__dirname, 'src', 'server.mjs'), path.join(distDir, 'server.mjs'));
console.log('Rebuilt dist/app.html (' + (html.length / 1024).toFixed(1) + ' KB)');
