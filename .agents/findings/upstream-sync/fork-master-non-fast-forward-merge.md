---
kind: finding
status: confirmed
topic: upstream-sync
sources:
  - "2026-12-30 git push fork master 被拒：fork/master 独有 811f02b fix(dock): 输入框开关改用原生 Button 并改文案为「破」"
  - "2026-12-30 合并提交 acf9506 与本地 node_modules symlink 修复 @deepseek-ai/dsh-client-ui-primitives 类型解析"
updated: 2026-12-30
---

**结论**：推送自有 fork 前必须先 `git fetch fork master` 确认是否快进；若远端存在独有提交，按红线 3 禁止强推/rebase，必须以 `--no-ff` 合入远端、解决冲突、重建 `lib/client.js` 与 `.map`、重跑验收后再推。

本次实况与处理：

- 远端独有 `811f02b` 改了输入框开关为原生 Button、文案「破 关 / 破 开」、`package.json` inject 与 README；与本地 v0.8.0 同步提交在 `.agents/AGENTS.md`、`.dk/map.txt`、README、`.map` 冲突。
- 冲突裁决：README 与 dock 文案取远端现状（用户更早的真机反馈），dk 卡合并两侧事实，`sediment.mjs index` 重建工作记录索引，`pnpm build` 重建生成物，未手改 `.map`。
- 环境限制：本机 `node_modules/@deepseek-ai` 缺 `dsh-client-ui-primitives` 类型，需在 `node_modules` 内符号链接到全局 dsh 安装中的同名包才能通过 `pnpm typecheck`；该链接不进版本控制。
- 验收：合入后 `pnpm typecheck` 0 错、`pnpm test` 86/86、`v0.8.0` 与 `v0.8.0-fork-sync` 指向最终合入提交并已推至 `fork`。
