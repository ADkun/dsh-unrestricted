---
kind: finding
status: confirmed
topic: upstream-sync
sources:
  - "git origin/master c619cf6(v0.2.20)/6380eea(v0.2.19)/a4c7c53(v0.2.18)/561a123，local master 37b879c；git merge-tree master origin/master，2026-12-19"
  - "src/rules.js:87-101（当前强制长思考条款）与 upstream src/rules.js v0.2.20 Delivery 段"
  - "src/node.js:482-523（当前 minimal-only shadow）与 upstream src/node.js v0.2.19 complete-persona 泛化"
updated: 2026-12-19
---

**结论**：上游 v0.2.18–v0.2.20 的非去指纹功能值得按功能重实现；中文去指纹改归 dsh-adg-ptc harness-identity，整包合并不适合，会覆盖 fork 的逐会话开关、任意预设和模板编辑器。

证据与裁决：

- `git merge-tree master origin/master` 在 README、package.json、UnrestrictedCard.tsx、node.js、rules.js、两个测试文件与生成物上冲突；不是干净合并。
- 上游 v0.2.19 把 minimal-only persona shadow 泛化为 minimal/chat 的 complete-persona shadow；fork 当前只覆盖 minimal，chat 若作为 complete persona 注册会漏融合。去指纹部分不进入本仓库。
- 上游 v0.2.20 删除 EXECUTION_MODE_BLOCK 的 “Internal reasoning / Never skip” 条款，改按任务复杂度自然推理；fork 当前仍保留该条款，属于对“交付内容”边界的过度约束。
- `readVolatileValue`、ToolStep capture、engines 放宽在 fork 已有等价或更稳实现；React19 devDeps、dump-prompts 路径、夹具刷新是维护项，不是用户功能。
- 建议把 chat/complete-shadow 与 v0.2.20 文案按 fork 架构重实现：shadow 条件用 `sessionOn(agent)`，规则函数保留 `block` 参数与 `GENERIC_RULE`，去指纹交给 harness-identity，身份字段和 README fork 独有条目原样保留，产物只重建。