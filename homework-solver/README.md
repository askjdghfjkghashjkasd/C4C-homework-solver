# homework-solver（交付入口）

这是 C4C 挑战所要求的 `homework-solver` 交付物的**入口目录**。它本身不含求解逻辑，
只负责把调用转交给 `../src/cli.mjs`，实现与入口分离，避免两份代码走偏。

## 快速开始

```bash
# 看帮助
node homework-solver/homework-solver.mjs --help

# 跑内置样例，输出到 output/
node homework-solver/homework-solver.mjs samples/homework.md --out output --md
```

## 会产出什么

| 文件 | 内容 |
|---|---|
| `output/homework.html` | 排版后的可打印结果页，浏览器直接打印即为 PDF |
| `output/homework.md` | Markdown 版答案册（加 `--md` 才有） |
| `output/homework.json` | 结构化求解记录，含每题类型、答案、回代校验结果 |

## 三条硬约束

1. **确定性**：求解不依赖大模型即兴发挥，同样的输入永远同样的输出。
2. **可核验**：每个答案都做回代校验，代回原式不成立就不报成功。
3. **不编答案**：题型未覆盖（例如几何定理简述）时显式标 `未覆盖`，绝不生成猜测值。

## 完整说明

实现细节、模块职责、题型覆盖范围与测试方式见项目根目录 `README.md`、
`docs/方案设计.md`；踩坑与改进记录见 `docs/AAR.md`、`docs/AI日志.md`。
