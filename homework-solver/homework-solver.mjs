#!/usr/bin/env node
// homework-solver —— 规范交付入口
//
// 本文件不复制任何求解逻辑，只把请求转交给 src/cli.mjs 的 main()，
// 保证「交付物入口」与「实现」永远只有一份代码，不会出现两份逻辑不一致。
//
// 用法:
//   node homework-solver/homework-solver.mjs <作业文件.md> [--out 输出目录] [--title 标题] [--md]
//   node homework-solver/homework-solver.mjs --help

import { main } from '../src/cli.mjs';

main();
