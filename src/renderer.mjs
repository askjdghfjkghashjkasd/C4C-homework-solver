// renderer.mjs —— 排版层：把求解结果渲染成可直接打印/转 PDF 的 HTML，
// 以及 Markdown 版答案册（便于复制到公众号或文档）。

const TYPE_LABEL = {
  arithmetic: '四则运算',
  linear: '一元一次方程',
  quadratic: '一元二次方程',
  system: '二元一次方程组',
  percent: '百分数',
  average: '平均数',
  unsupported: '未支持',
};

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderHtml(results, meta = {}) {
  const title = meta.title || '作业自动求解结果';
  const now = meta.generatedAt || new Date().toISOString();
  const ok = results.filter((r) => r.supported).length;
  const total = results.length;

  const items = results.map((r) => {
    const badge = `<span class="badge ${r.supported ? 'ok' : 'warn'}">${esc(TYPE_LABEL[r.type] || r.type)}</span>`;
    const steps = r.steps.length
      ? `<ol class="steps">${r.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`
      : '';
    const err = r.error ? `<p class="err">错误：${esc(r.error)}</p>` : '';
    return `
    <section class="q">
      <h2><span class="qid">${esc(r.id)}</span>${badge}</h2>
      <p class="stem">${esc(r.question)}</p>
      ${steps}
      ${err}
      <p class="answer">答案：<strong>${esc(r.answer)}</strong></p>
    </section>`;
  }).join('\n');

  const rows = results.map((r) => `
      <tr>
        <td>${esc(r.id)}</td>
        <td>${esc(TYPE_LABEL[r.type] || r.type)}</td>
        <td class="${r.supported ? '' : 'warn-cell'}">${esc(r.answer)}</td>
      </tr>`).join('');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<style>
  :root { --ink:#1a1a1a; --muted:#6b7280; --line:#e5e7eb; --accent:#1d4ed8; --ok:#047857; --warn:#b45309; }
  * { box-sizing: border-box; }
  body { margin:0; padding:48px 56px; font-family:"Noto Serif SC","Songti SC",Georgia,serif; color:var(--ink); background:#fff; line-height:1.85; font-size:15.5px; }
  header { border-bottom:2px solid var(--ink); padding-bottom:18px; margin-bottom:34px; }
  h1 { margin:0 0 8px; font-size:26px; letter-spacing:.5px; }
  .sub { color:var(--muted); font-size:13px; font-family:system-ui,sans-serif; }
  .q { margin:0 0 30px; padding-bottom:22px; border-bottom:1px solid var(--line); page-break-inside:avoid; }
  .q h2 { font-size:16px; margin:0 0 10px; display:flex; align-items:center; gap:10px; font-family:system-ui,sans-serif; }
  .qid { display:inline-block; min-width:34px; color:var(--accent); font-weight:700; }
  .badge { font-size:11.5px; font-weight:600; padding:2px 9px; border-radius:999px; border:1px solid; font-family:system-ui,sans-serif; }
  .badge.ok { color:var(--ok); border-color:#a7f3d0; background:#ecfdf5; }
  .badge.warn { color:var(--warn); border-color:#fde68a; background:#fffbeb; }
  .stem { margin:0 0 12px; }
  ol.steps { margin:0 0 12px; padding-left:22px; color:#333; }
  ol.steps li { margin:3px 0; }
  .answer { margin:0; padding:9px 14px; background:#f8fafc; border-left:3px solid var(--accent); }
  .answer strong { font-size:16px; }
  .err { color:#b91c1c; font-family:system-ui,sans-serif; font-size:13px; }
  h3 { font-size:17px; margin:38px 0 12px; padding-top:16px; border-top:2px solid var(--ink); }
  table { width:100%; border-collapse:collapse; font-family:system-ui,sans-serif; font-size:14px; }
  th, td { text-align:left; padding:8px 10px; border-bottom:1px solid var(--line); }
  th { background:#f9fafb; font-weight:600; color:var(--muted); }
  .warn-cell { color:var(--warn); }
  footer { margin-top:40px; color:var(--muted); font-size:12px; font-family:system-ui,sans-serif; border-top:1px solid var(--line); padding-top:14px; }
  @media print { body { padding:0; } .q { page-break-inside:avoid; } }
</style>
</head>
<body>
<header>
  <h1>${esc(title)}</h1>
  <div class="sub">共 ${total} 题 · 确定性求解成功 ${ok} 题 · 生成时间 ${esc(now)} · 求解引擎 homework-solver v1.0.0</div>
</header>
${items}
<h3>答案速查表</h3>
<table>
  <thead><tr><th>题号</th><th>题型</th><th>答案</th></tr></thead>
  <tbody>${rows}
  </tbody>
</table>
<footer>
  本文件由 homework-solver 自动生成：题目解析 → 题型判定 → 确定性求解 → 排版。<br>
  所有数值结果均由算式推导并代回验证，未调用生成式模型，可逐题复算。
</footer>
</body>
</html>
`;
}

export function renderMarkdown(results, meta = {}) {
  const title = meta.title || '作业自动求解结果';
  const lines = [`# ${title}`, ''];
  for (const r of results) {
    lines.push(`## ${r.id}（${TYPE_LABEL[r.type] || r.type}）`);
    lines.push('');
    lines.push(`**题目**：${r.question}`);
    lines.push('');
    if (r.steps.length) {
      r.steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
      lines.push('');
    }
    if (r.error) {
      lines.push(`> ⚠️ 求解失败：${r.error}`);
      lines.push('');
    }
    lines.push(`**答案**：${r.answer}`);
    lines.push('');
  }
  return lines.join('\n');
}
