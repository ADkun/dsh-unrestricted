---
kind: finding
status: confirmed
topic: plugin-ui
sources:
  - "src/client/UnrestrictedDock.tsx:39-50、src/client/styles.ts:321-379（本次删除）改动前自写 .dsh-unrestricted-chip"
  - "同级插件 dsh-arknights-skins/core/resolve.js:1-13、core/semantic.mjs:6-8：皮肤只解析 DSH 模块 CSS（data-plugin + *.module.css）里的哈希类名"
  - "同级插件 dsh-arknights-skins/skins/rhine-lab/css/01-controls.css:8-22：@@btn = rl:ui-primitives/Button.button 才有皮肤规则"
  - "用户 2026-12-29 反馈输入框「破限」按钮与皮肤割裂，要求改原生样式并把文案改为「破」"
updated: 2026-12-29
---

**结论**：第三方插件在输入框工具行自写 CSS 类的按钮，dsh-arknights-skins 皮肤识别不到，显割裂；改用 @deepseek-ai/dsh-client-ui-primitives 的 Button（ghost/sm）才能命中皮肤 @@btn 规则并随主题统一。

依据与处理：

- 皮肤选择器由 core/resolve.js 扫描页面上 DSH 模块 stylesheet（ownerNode 带 data-plugin 且路径以 .module.css 结尾）拼出真实哈希类名；本插件自写的 `<style data-plugin>` 与 `.dsh-unrestricted-chip` 不在解析范围。
- 皮肤对共享原子的规则是 `@@btn { ... }`（`[class~="…Button.button"]`），因此开关改用 `Button variant="ghost" size="sm"`，同时删掉 `.dsh-unrestricted-chip`/`chipDot` 的 58 行 CSS（含圆点状态标，状态改由「破 关 / 破 开」文案与 aria-pressed 表达）。
- package.json 的 `dsh.client.inject` 增补 `@deepseek-ai/dsh-client-ui-primitives`，tsdown 外部表原本已含该模块。
