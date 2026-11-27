// parser.mjs —— 把 Markdown 作业文件解析成结构化题目列表。
// 约定：## 或 ### 标题即一道题的起点；标题下可用 "- key: value" 提供元信息。

const META_RE = /^[-*]\s*([A-Za-z_]+)\s*[:：]\s*(.+)$/;

export function parseMeta(notes) {
  const meta = {};
  for (const n of notes) {
    const m = String(n).match(META_RE);
    if (m) meta[m[1].toLowerCase()] = m[2].trim();
  }
  return meta;
}

export function parseHomework(text) {
  const questions = [];
  let cur = null;
  const lines = String(text).split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    const heading = line.match(/^#{2,4}\s+(.+)$/);
    if (heading) {
      const rest = heading[1].trim();
      const idm = rest.match(/^([A-Za-z]?\d+[A-Za-z]?)\s*[.、:：)\-—]?\s*(.*)$/);
      let id = idm && idm[1] ? idm[1].toUpperCase() : `Q${questions.length + 1}`;
      if (/^\d/.test(id)) id = `Q${id}`; // "2." -> "Q2"，统一题号格式
      const title = idm && idm[1] ? (idm[2] || '').trim() : rest;
      cur = { id, title, notes: [], body: [] };
      questions.push(cur);
      continue;
    }

    if (!cur) continue;

    if (/^[-*]\s+/.test(line) && !META_RE.test(line)) {
      cur.notes.push(line.replace(/^[-*]\s+/, '').trim());
    } else if (META_RE.test(line)) {
      cur.notes.push(line);
    } else {
      cur.body.push(line);
    }
  }

  return questions.map((q) => {
    const meta = parseMeta(q.notes);
    const question = [q.title, ...q.body].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    return { id: q.id, question, meta, notes: q.notes };
  });
}
