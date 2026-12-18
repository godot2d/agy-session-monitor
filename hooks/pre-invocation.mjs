function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { data += chunk; });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(''));
  });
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

  const inv = Number(payload?.invocationNum ?? 0);

  if (inv === 20) {
    process.stdout.write(JSON.stringify({
      injectSteps: [
        {
          systemMessage: {
            systemMessage: '[防上下文爆炸提醒] 本轮已连续调用 20 次模型。请立刻收敛：停止继续大面积翻日志或代码，先向用户汇报阶段性结论；若仍需深度调研，请派发 research 子代理在独立上下文中完成。',
          },
        },
      ],
    }));
    return;
  }

  if (inv === 30) {
    process.stdout.write(JSON.stringify({
      injectSteps: [
        {
          systemMessage: {
            systemMessage: '[防上下文爆炸硬刹车] 本轮已连续调用 30 次模型！请立即停止调用新工具，直接基于现有信息向用户输出阶段总结，防止单轮上下文雪球式暴涨。',
          },
        },
      ],
    }));
    return;
  }

  process.stdout.write('{}');
}

main().catch(() => {
  process.stdout.write('{}');
});
