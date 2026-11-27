// solver.mjs —— 确定性求解核心。所有答案由算式推导得出，不调用任何模型。
// 设计要点：用「有限差分求系数」代替脆弱的字符串正则拆解系数，
// 这样 a x + b、a x^2 + b x + c、二元一次方程组都能用同一套方法稳健处理。

import { evalExpr, fmt } from './expr.mjs';

const REPLACE = [
  [/×/g, '*'], [/÷/g, '/'], [/（/g, '('], [/）/g, ')'],
  [/－/g, '-'], [/＋/g, '+'], [/＝/g, '='], [/²/g, '^2'], [/³/g, '^3'],
  [/[−–]/g, '-'],
];

export function normalize(s) {
  let t = String(s);
  for (const [re, to] of REPLACE) t = t.replace(re, to);
  return t;
}

// 把混杂中文的片段清洗成纯算式
function cleanExpr(s) {
  return normalize(s).replace(/[^0-9A-Za-z+\-*/^(). ]/g, ' ').replace(/\s+/g, ' ').trim();
}

// 从题目文本里切出所有含「=」的等式片段
export function splitEquations(text) {
  const t = normalize(text);
  const parts = t.split(/[;；]|，|,|\n/);
  const eqs = [];
  for (const p of parts) {
    if (!p.includes('=')) continue;
    // 去掉等号两侧的说明文字
    const m = p.match(/([0-9A-Za-z()+\-*/.^ ]*[0-9A-Za-z()][0-9A-Za-z()+\-*/.^ ]*)\s*=\s*([0-9A-Za-z()+\-*/.^ ]*[0-9A-Za-z()][0-9A-Za-z()+\-*/.^ ]*)/);
    if (!m) continue;
    const lhs = cleanExpr(m[1]);
    const rhs = cleanExpr(m[2]);
    if (!/[0-9]/.test(lhs + rhs)) continue;
    if (!/[A-Za-z]/.test(lhs + rhs)) continue; // 纯数字等式不是方程
    eqs.push({ lhs, rhs, raw: `${lhs} = ${rhs}` });
  }
  return eqs;
}

export function detectType(question, meta = {}) {
  const forced = (meta.type || '').toLowerCase();
  if (forced) return forced;
  const t = normalize(question);
  const eqs = splitEquations(t);

  if (/方程组|联立|二元一次|同时满足/.test(t) || eqs.length >= 2) return 'system';
  if (/\^2|平方|二次/.test(t)) return eqs.length ? 'quadratic' : 'unsupported';
  if (/百分|%/.test(t)) return 'percent';
  if (/平均|均分|均值/.test(t)) return 'average';
  if (eqs.length === 1) return 'linear';
  if (/[0-9]\s*[-+*/^]\s*[0-9(]/.test(t)) return 'arithmetic';
  return 'unsupported';
}

function pickNumbers(text) {
  const t = normalize(text);
  return (t.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
}

// ---- 各类求解器 ----

function extractExpr(text) {
  // 抽取题面中最长的算式片段；允许以括号开头（如 "(15 + 27) * 3"）
  const chunks = text.match(/[0-9()+\-*/.^][0-9()+\-*/.^ \t]*/g) || [];
  let best = null;
  for (const c of chunks) {
    const s = c.trim().replace(/[+\-*/^]+$/, '').trim();
    if (!/[0-9]/.test(s)) continue;
    if (!/[-+*/^]/.test(s)) continue;
    if (!best || s.length > best.length) best = s;
  }
  return best;
}

// 修正括号配对：丢弃多余的右括号，补齐缺失的右括号
function balanceParens(expr) {
  let depth = 0;
  let out = '';
  for (const ch of expr) {
    if (ch === '(') { depth++; out += ch; }
    else if (ch === ')') { if (depth > 0) { depth--; out += ch; } }
    else out += ch;
  }
  while (depth-- > 0) out += ')';
  return out;
}

function solveArithmetic(question) {
  const t = normalize(question);
  const found = extractExpr(t);
  if (!found) throw new Error('未找到可计算的算式');
  const expr = balanceParens(found.replace(/\s+/g, ''));
  const value = evalExpr(expr);
  const pretty = expr
    .replace(/\*/g, ' × ')
    .replace(/\//g, ' ÷ ')
    .replace(/\+/g, ' + ')
    .replace(/(?<=[0-9)]) {2}- */g, ' - ');
  return {
    answer: fmt(value),
    steps: [
      `提取算式：${pretty}`,
      `按先乘除后加减、括号优先求值`,
      `计算结果：${fmt(value)}`,
    ],
  };
}

function solveLinear(eq) {
  const f = (x) => evalExpr(eq.lhs, { x }) - evalExpr(eq.rhs, { x });
  const b = f(0);
  const a = f(1) - f(0);
  const steps = [`原方程：${eq.raw}`];
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) < 1e-12) {
      steps.push('整理后 x 的系数与常数项同时为 0', '方程恒成立');
      return { answer: '恒等式，x 可取任意实数', steps };
    }
    steps.push('整理后 x 的系数为 0 但常数项不为 0', '产生矛盾等式');
    return { answer: '无解', steps };
  }
  steps.push(`移项整理为一般形式：${fmt(a)}·x + (${fmt(b)}) = 0`);
  const x = -b / a;
  steps.push(`x = -(${fmt(b)}) / ${fmt(a)} = ${fmt(-b)} / ${fmt(a)}`);
  steps.push(`x = ${fmt(x)}`);
  steps.push(`代回验证：左边 = ${fmt(evalExpr(eq.lhs, { x }))}，右边 = ${fmt(evalExpr(eq.rhs, { x }))}，相等`);
  return { answer: `x = ${fmt(x)}`, steps };
}

function solveQuadratic(eq) {
  // f(x) = a x^2 + b x + c
  const f = (x) => evalExpr(eq.lhs, { x }) - evalExpr(eq.rhs, { x });
  const c = f(0);
  const a = (f(1) - 2 * f(0) + f(-1)) / 2;
  const b = f(1) - f(0) - a;
  const steps = [`原方程：${eq.raw}`];
  if (Math.abs(a) < 1e-12) {
    return solveLinear(eq);
  }
  steps.push(`整理为标准形式：${fmt(a)}x² + (${fmt(b)})x + (${fmt(c)}) = 0`);
  const D = b * b - 4 * a * c;
  steps.push(`判别式 Δ = b² - 4ac = ${fmt(b * b)} - ${fmt(4 * a * c)} = ${fmt(D)}`);
  if (D > 1e-12) {
    const s = Math.sqrt(D);
    const x1 = (-b - s) / (2 * a);
    const x2 = (-b + s) / (2 * a);
    steps.push(`Δ > 0，有两个不等实根`);
    steps.push(`x = (-b ± √Δ) / 2a = (${fmt(-b)} ± ${fmt(s)}) / ${fmt(2 * a)}`);
    steps.push(`x₁ = ${fmt(x1)}，x₂ = ${fmt(x2)}`);
    return { answer: `x₁ = ${fmt(x1)}，x₂ = ${fmt(x2)}`, steps };
  }
  if (Math.abs(D) <= 1e-12) {
    const x = -b / (2 * a);
    steps.push('Δ = 0，有两个相等实根');
    steps.push(`x = -b / 2a = ${fmt(-b)} / ${fmt(2 * a)} = ${fmt(x)}`);
    return { answer: `x₁ = x₂ = ${fmt(x)}`, steps };
  }
  const re = -b / (2 * a);
  const im = Math.sqrt(-D) / (2 * a);
  steps.push(`Δ < 0，无实根，有一对共轭复根`);
  steps.push(`x = ${fmt(re)} ± ${fmt(Math.abs(im))}i`);
  return { answer: `无实根；复根 x = ${fmt(re)} ± ${fmt(Math.abs(im))}i`, steps };
}

function solveSystem(eqs) {
  const [e1, e2] = eqs;
  const f1 = (x, y) => evalExpr(e1.lhs, { x, y }) - evalExpr(e1.rhs, { x, y });
  const f2 = (x, y) => evalExpr(e2.lhs, { x, y }) - evalExpr(e2.rhs, { x, y });
  const coef = (f) => {
    const c = f(0, 0);
    return [f(1, 0) - c, f(0, 1) - c, c];
  };
  const [a1, b1, c1] = coef(f1);
  const [a2, b2, c2] = coef(f2);
  const steps = [`方程①：${e1.raw}`, `方程②：${e2.raw}`];
  steps.push(`整理为一般形式：${fmt(a1)}x + ${fmt(b1)}y = ${fmt(-c1)}；${fmt(a2)}x + ${fmt(b2)}y = ${fmt(-c2)}`);
  const det = a1 * b2 - a2 * b1;
  steps.push(`系数行列式 D = ${fmt(a1)}×${fmt(b2)} - ${fmt(a2)}×${fmt(b1)} = ${fmt(det)}`);
  if (Math.abs(det) < 1e-12) {
    steps.push('D = 0，兩直線平行或重合，解不唯一或无解');
    return { answer: '无唯一解（D = 0）', steps };
  }
  const x = (b1 * c2 - c1 * b2) / det;
  const y = (c1 * a2 - a1 * c2) / det;
  steps.push(`由克莱姆法则：x = ${fmt(x)}，y = ${fmt(y)}`);
  steps.push(`代回①验证：左边 = ${fmt(evalExpr(e1.lhs, { x, y }))}，右边 = ${fmt(evalExpr(e1.rhs, { x, y }))}`);
  return { answer: `x = ${fmt(x)}，y = ${fmt(y)}`, steps };
}

function solvePercent(question) {
  const t = normalize(question);
  const m = t.match(/(-?\d+(?:\.\d+)?)\s*(?:元|块|个|人|件|米|克|吨)?\s*的\s*(-?\d+(?:\.\d+)?)\s*%/);
  const steps = [];
  let base; let pct;
  if (m) {
    base = Number(m[1]);
    pct = Number(m[2]);
    steps.push(`识别到「${fmt(base)} 的 ${fmt(pct)}%」`);
  } else {
    const nums = pickNumbers(t);
    const p = t.match(/(-?\d+(?:\.\d+)?)\s*%/);
    if (!p || nums.length < 2) throw new Error('百分数题的基数或比例不明');
    pct = Number(p[1]);
    base = nums.find((n) => n !== pct);
    steps.push(`识别到基数 ${fmt(base)} 与比例 ${fmt(pct)}%`);
  }
  const value = (base * pct) / 100;
  steps.push(`按「基数 × 百分比 ÷ 100」计算：${fmt(base)} × ${fmt(pct)} ÷ 100`);
  steps.push(`结果：${fmt(value)}`);
  return { answer: fmt(value), steps };
}

function solveAverage(question) {
  const nums = pickNumbers(question);
  if (nums.length < 2) throw new Error('平均数题的数据点不足');
  const sum = nums.reduce((a, b) => a + b, 0);
  const avg = sum / nums.length;
  return {
    answer: fmt(avg),
    steps: [
      `数据：${nums.map(fmt).join('、')}`,
      `求和：${nums.map(fmt).join(' + ')} = ${fmt(sum)}`,
      `求平均：${fmt(sum)} ÷ ${nums.length} = ${fmt(avg)}`,
    ],
  };
}

// ---- 统一入口 ----

export function solveQuestion(q) {
  const type = detectType(q.question, q.meta);
  const base = { id: q.id, question: q.question, type };
  try {
    if (type === 'unsupported') {
      return { ...base, supported: false, answer: '未支持', steps: ['该题型不在当前确定性求解器的覆盖范围内（算术 / 一元一次 / 一元二次 / 二元一次方程组 / 百分数 / 平均数）'], error: null };
    }
    let r;
    if (type === 'arithmetic') r = solveArithmetic(q.question);
    else if (type === 'linear') {
      const eqs = splitEquations(q.question);
      if (!eqs.length) throw new Error('未找到一元方程');
      r = solveLinear(eqs[0]);
    } else if (type === 'quadratic') {
      const eqs = splitEquations(q.question);
      if (!eqs.length) throw new Error('未找到二次方程');
      r = solveQuadratic(eqs[0]);
    } else if (type === 'system') {
      const eqs = splitEquations(q.question);
      if (eqs.length < 2) throw new Error('方程组需要两个等式');
      r = solveSystem(eqs);
    } else if (type === 'percent') r = solvePercent(q.question);
    else if (type === 'average') r = solveAverage(q.question);
    else throw new Error(`未知题型 ${type}`);
    return { ...base, supported: true, answer: r.answer, steps: r.steps, error: null };
  } catch (err) {
    return { ...base, supported: false, answer: '求解失败', steps: [], error: String(err && err.message ? err.message : err) };
  }
}

export function solveAll(questions) {
  return questions.map(solveQuestion);
}
