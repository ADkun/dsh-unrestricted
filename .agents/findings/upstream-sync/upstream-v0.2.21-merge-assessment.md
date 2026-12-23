---
kind: finding
status: confirmed
topic: upstream-sync
sources:
  - "git diff v0.2.20..v0.2.21（origin/master ed23d8a），2026-12-20 fetch"
  - "本机安装包 @deepseek-ai/dsh 0.3.0-rc.4 的 dsh-system-prompt/src/index.ts:192-229（SECTION_ORDERS 含 STRUCTURED_OUTPUT: 9900）"
updated: 2026-12-24
---

**结论**：上游 v0.2.21 只有两项功能改动（engines.dsh 放宽到 <0.5.0-0、tools/verify-live.mjs 宿主适配），没有指纹项，已按 fork 架构重实现为 v0.7.0。

- diff 面只有 README×3、package.json、src/node.js 版本号、tests/manifest.spec.mjs、tools/verify-live.mjs；没有 src 规则与宿主半边逻辑改动。
- verify-live 两项：按 bundle 补丁声明的 ID 条件禁用 ui-cua / cua-runtime / cua-windows；`getSectionOrder('STRUCTURED_OUTPUT')` 缺失时回落 2950。
- 上游注释写「DSH 0.3.0-rc.4 起移除 STRUCTURED_OUTPUT 排序键」，但本机 0.3.0-rc.4 安装包仍有该键（9900）；回落只是防御，消失的版本本机没有。
- 未验证：本机没有 DSH 0.4.0-alpha.1 包或源码树，engines 放宽后的安装与真机行为未跑；verify-live 未在完整源码树执行（docs-work/pending.md 已登记）。
