// expr.mjs —— 安全的算式求值器（递归下降），支持变量 x / y。
// 不使用 eval / new Function，杜绝任意代码执行。

function tokenize(src) {
  const out = [];
  const s = String(src).replace(/\s+/g, '');
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const num = s.slice(i, j);
      if ((num.match(/\./g) || []).length > 1) throw new Error(`非法数字 ${num}`);
      out.push({ t: num, kind: 'num' });
      i = j;
      continue;
    }
    if (/[A-Za-z]/.test(ch)) {
      out.push({ t: ch, kind: 'var' });
      i++;
      continue;
    }
    if ('+-*/^()'.includes(ch)) {
      out.push({ t: ch, kind: 'op' });
      i++;
      continue;
    }
    if (ch === '×') { out.push({ t: '*', kind: 'op' }); i++; continue; }
    if (ch === '÷') { out.push({ t: '/', kind: 'op' }); i++; continue; }
    throw new Error(`不支持的字符 ${ch}`);
  }
  return insertImplicitMul(out);
}

// 补上省略的乘号：3x -> 3*x，2(x+1) -> 2*(x+1)，(x+1)(x-1) -> (x+1)*(x-1)
// 这是数学作业里最常见的书写习惯，不处理会导致所有方程题失败。
function insertImplicitMul(tokens) {
  const out = [];
  for (const tk of tokens) {
    if (out.length) {
      const prev = out[out.length - 1];
      const prevEndsValue = prev.kind === 'num' || prev.kind === 'var' || prev.t === ')';
      const curStartsValue = tk.kind === 'num' || tk.kind === 'var' || tk.t === '(';
      if (prevEndsValue && curStartsValue) out.push({ t: '*', kind: 'op' });
    }
    out.push(tk);
  }
  return out;
}

export function evalExpr(src, vars = {}) {
  const tokens = tokenize(src);
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];

  function parseAdd() {
    let v = parseMul();
    while (peek() && (peek().t === '+' || peek().t === '-')) {
      const op = next().t;
      const r = parseMul();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }

  function parseMul() {
    let v = parseUnary();
    while (peek() && (peek().t === '*' || peek().t === '/')) {
      const op = next().t;
      const r = parseUnary();
      if (op === '/') {
        if (r === 0) throw new Error('除以零');
        v = v / r;
      } else {
        v = v * r;
      }
    }
    return v;
  }

  function parseUnary() {
    if (peek() && peek().t === '-') { next(); return -parseUnary(); }
    if (peek() && peek().t === '+') { next(); return parseUnary(); }
    return parsePow();
  }

  function parsePow() {
    const base = parseAtom();
    if (peek() && peek().t === '^') {
      next();
      const exp = parseUnary(); // 右结合
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseAtom() {
    const tk = next();
    if (!tk) throw new Error('表达式不完整');
    if (tk.t === '(') {
      const v = parseAdd();
      const c = next();
      if (!c || c.t !== ')') throw new Error('括号不匹配');
      return v;
    }
    if (tk.kind === 'num') return parseFloat(tk.t);
    if (tk.kind === 'var') {
      if (!(tk.t in vars)) throw new Error(`未知变量 ${tk.t}`);
      return Number(vars[tk.t]);
    }
    throw new Error(`无法识别的记号 ${tk.t}`);
  }

  if (tokens.length === 0) throw new Error('空表达式');
  const val = parseAdd();
  if (i < tokens.length) throw new Error('表达式有多余内容');
  if (!Number.isFinite(val)) throw new Error('结果非有限数');
  return val;
}

// 去掉浮点尾巴：0.30000000000000004 -> 0.3
export function fmt(n, digits = 10) {
  if (!Number.isFinite(n)) return String(n);
  const r = Number(n.toFixed(digits));
  return String(Object.is(r, -0) ? 0 : r);
}
