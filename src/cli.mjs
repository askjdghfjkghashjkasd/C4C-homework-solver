#!/usr/bin/env node
// cli.mjs —— 命令行入口
// 用法：node src/cli.mjs <作业文件.md> [--out output] [--title 标题] [--md]

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, basename, extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseHomework } from './parser.mjs';
import { solveAll } from './solver.mjs';
import { renderHtml, renderMarkdown } from './renderer.mjs';

function parseArgs(argv) {
  const args = { _: [], out: 'output', md: false, title: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') { args.out = argv[++i]; continue; }
    if (a === '--title') { args.title = argv[++i]; continue; }
    if (a === '--md') { args.md = true; continue; }
    if (a === '-h' || a === '--help') { args.help = true; continue; }
    args._.push(a);
  }
  return args;
}

const HELP = `homework-solver —— 作业自动求解与排版

用法:
  node src/cli.mjs <作业文件.md> [--out 输出目录] [--title 标题] [--md]

说明:
  作业文件用 Markdown 编写，## 或 ### 标题即一道题的起点。
  可选元信息（标题下一行）：- type: arithmetic|linear|quadratic|system|percent|average
  不写 type 时由题型判定器自动识别。

输出:
  <out>/<文件名>.html   排版后的可打印结果页（浏览器可直接打印为 PDF）
  <out>/<文件名>.md     Markdown 版答案册（需加 --md）
  <out>/<文件名>.json   结构化求解记录（供复算与审计）
`;

export function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help || args._.length === 0) {
    process.stdout.write(HELP);
    process.exit(args.help ? 0 : 1);
  }

  const inputPath = resolve(args._[0]);
  const raw = readFileSync(inputPath, 'utf8');
  const questions = parseHomework(raw);
  if (!questions.length) {
    console.error('未在文件中找到题目（请用 ## 或 ### 作为题目标题）。');
    process.exit(2);
  }

  const results = solveAll(questions);
  const outDir = resolve(args.out);
  mkdirSync(outDir, { recursive: true });

  const stem = basename(inputPath, extname(inputPath));
  const meta = { title: args.title || `${stem} · 求解结果`, generatedAt: new Date().toISOString() };

  const htmlPath = join(outDir, `${stem}.html`);
  writeFileSync(htmlPath, renderHtml(results, meta), 'utf8');

  const jsonPath = join(outDir, `${stem}.json`);
  writeFileSync(jsonPath, JSON.stringify({ meta, results }, null, 2), 'utf8');

  let mdPath = null;
  if (args.md) {
    mdPath = join(outDir, `${stem}.md`);
    writeFileSync(mdPath, renderMarkdown(results, meta), 'utf8');
  }

  const ok = results.filter((r) => r.supported).length;
  console.log(`题目总数: ${results.length}`);
  console.log(`求解成功: ${ok}`);
  if (ok < results.length) {
    console.log('未完成题目:');
    results.filter((r) => !r.supported).forEach((r) => {
      console.log(`  - ${r.id}: ${r.error || '题型未覆盖'}`);
    });
  }
  console.log(`HTML: ${htmlPath}`);
  console.log(`JSON: ${jsonPath}`);
  if (mdPath) console.log(`MD  : ${mdPath}`);
}

// 仅在直接执行本文件时运行；被 import 时只导出 main，避免副作用
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
