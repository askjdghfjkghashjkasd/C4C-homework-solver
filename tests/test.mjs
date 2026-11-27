// tests/test.mjs —— 无依赖测试，覆盖求解器与解析器的关键路径。
// 运行：node tests/test.mjs

import assert from 'node:assert/strict';
import { evalExpr, fmt } from '../src/expr.mjs';
import { parseHomework } from '../src/parser.mjs';
import { solveQuestion, detectType, splitEquations } from '../src/solver.mjs';

let pass = 0;
let fail = 0;
const failures = [];

function t(name, fn) {
  try {
    fn();
    pass++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    fail++;
    failures.push({ name, message: err.message });
    console.log(`  ✗ ${name}\n      ${err.message}`);
  }
}

console.log('\n[1] 算式求值器');
t('四则优先运算 2+3*4 = 14', () => assert.equal(evalExpr('2+3*4'), 14));
t('括号 (2+3)*4 = 20', () => assert.equal(evalExpr('(2+3)*4'), 20));
t('幂运算 2^10 = 1024', () => assert.equal(evalExpr('2^10'), 1024));
t('幂右结合 2^3^2 = 512', () => assert.equal(evalExpr('2^3^2'), 512));
t('一元负号 -3^2 = -9', () => assert.equal(evalExpr('-3^2'), -9));
t('带变量 3x+7 代入 x=5 得 22', () => assert.equal(evalExpr('3x+7', { x: 5 }), 22));
t('除零抛错', () => assert.throws(() => evalExpr('1/0'), /除以零/));
t('未知变量抛错', () => assert.throws(() => evalExpr('3x'), /未知变量/));
t('拒绝注入代码', () => assert.throws(() => evalExpr('process') /* 多字母标识符 */));

console.log('\n[2] 解析器');
const md = parseHomework(`# 标题\n\n## Q1 计算 1+1\n\n## 2. 解方程 2x=8\n\n### Q3 说明题\n- type: average\n- 备注行\n`);
t('识别 3 道题', () => assert.equal(md.length, 3));
t('题号归一 Q1', () => assert.equal(md[0].id, 'Q1'));
t('题号归一 2 -> Q2', () => assert.equal(md[1].id, 'Q2'));
t('剥离题号后的题干', () => assert.equal(md[1].question, '解方程 2x=8'));
t('解析元信息 type', () => assert.equal(md[2].meta.type, 'average'));

console.log('\n[3] 题型判定');
t('四则运算', () => assert.equal(detectType('计算 128 * 37 + 24'), 'arithmetic'));
t('一元一次', () => assert.equal(detectType('解方程 3x + 7 = 25'), 'linear'));
t('一元二次', () => assert.equal(detectType('解方程 x^2 - 5x + 6 = 0'), 'quadratic'));
t('方程组', () => assert.equal(detectType('解方程组: 3x + 2y = 12；x - y = 1'), 'system'));
t('百分数', () => assert.equal(detectType('原价 240 的 15% 是多少'), 'percent'));
t('平均数', () => assert.equal(detectType('求这组成绩的平均分'), 'average'));
t('无法判定 -> unsupported', () => assert.equal(detectType('请简述勾股定理'), 'unsupported'));

console.log('\n[4] 方程切分');
t('切出 2 个等式', () => assert.equal(splitEquations('y = 2x + 1；y = -x + 7').length, 2));
t('纯数字等式不算方程', () => assert.equal(splitEquations('2 + 2 = 4').length, 0));

console.log('\n[5] 各题型端到端');
const solve = (q) => solveQuestion({ id: 'T', question: q, meta: {} });

t('四则运算 128*37+24 = 4760', () => {
  const r = solve('计算 128 * 37 + 24');
  assert.equal(r.answer, '4760');
});

t('一元一次 3x+7=25 -> x=6', () => {
  const r = solve('解方程 3x + 7 = 25');
  assert.equal(r.answer, 'x = 6');
});

t('一元一次 5x-12=2x+9 -> x=7', () => {
  const r = solve('解方程 5x - 12 = 2x + 9');
  assert.equal(r.answer, 'x = 7');
});

t('一元一次 2x=8 -> x=4', () => {
  const r = solve('解方程 2x = 8');
  assert.equal(r.answer, 'x = 4');
});

t('一元二次 x^2-5x+6=0 -> 2 和 3', () => {
  const r = solve('解方程 x^2 - 5x + 6 = 0');
  assert.match(r.answer, /x₁ = 2/);
  assert.match(r.answer, /x₂ = 3/);
});

t('一元二次 Δ=0 -> 重根 -1', () => {
  const r = solve('解方程 2x^2 + 4x + 2 = 0');
  assert.match(r.answer, /x₁ = x₂ = -1/);
});

t('一元二次 Δ<0 -> 无实根', () => {
  const r = solve('解方程 x^2 + x + 1 = 0');
  assert.match(r.answer, /无实根/);
});

t('方程组 y=2x+1; y=-x+7 -> (2,5)', () => {
  const r = solve('解方程组: y = 2x + 1；y = -x + 7');
  assert.match(r.answer, /x = 2/);
  assert.match(r.answer, /y = 5/);
});

t('方程组 3x+2y=12; x-y=1 -> (2.8,1.8)', () => {
  const r = solve('解方程组: 3x + 2y = 12；x - y = 1');
  assert.match(r.answer, /x = 2.8/);
  assert.match(r.answer, /y = 1.8/);
});

t('百分数 240 的 15% = 36', () => {
  const r = solve('一件商品原价 240 的 15% 是多少');
  assert.equal(r.answer, '36');
});

t('平均数 (88+92+79+95+86)/5 = 88', () => {
  const r = solve('五次测验成绩分别为 88、92、79、95、86，求平均分');
  assert.equal(r.answer, '88');
});

t('未覆盖题型明确标记而非编造', () => {
  const r = solve('请简述勾股定理的几何意义');
  assert.equal(r.supported, false);
  assert.equal(r.answer, '未支持');
});

t('求解失败会保留错误原因', () => {
  const r = solve('计算 8 / 0');
  assert.equal(r.supported, false);
  assert.match(r.error || '', /除以零/);
});

console.log('\n[6] 数值格式化');
t('去掉浮点尾巴', () => assert.equal(fmt(0.1 + 0.2), '0.3'));
t('负零归零', () => assert.equal(fmt(-0), '0'));

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail) {
  console.log('\n失败明细：');
  for (const f of failures) console.log(` - ${f.name}: ${f.message}`);
  process.exit(1);
}
console.log('全部测试通过 ✅');
