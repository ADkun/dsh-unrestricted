---
kind: finding
status: confirmed
topic: upstream-sync
sources:
  - "git fetch origin --tags 2026-12-30：v0.2.22 = 386c8b6，git diff v0.2.21..v0.2.22（18 文件，+442/-156，排除 lib/client.js 与其 map 后 35.5KB）"
  - "git merge-tree --write-tree master origin/master（18 文件全部冲突）；pnpm test pass 82 fail 0；pnpm typecheck 0 错；dsh --version = 0.4.0-rc.1"
  - "src/rules.js:27,30；src/client/UnrestrictedCard.tsx:73-87,176-193；src/client/locales.ts；src/node.js:327-357；docs/design.md:168；docs-work/pending.md"
updated: 2026-12-30
---

**结论**：上游 v0.2.22 是自 v0.2.21 以来的单个 commit，没有新用户功能，全是 DSH 0.4.1 预设重组适配（ptc 优先、cordis 末位/移除、三语模式文案）与维护项；整包合并不可行且违反红线 2，值得按 fork 架构选择性重实现的只有预设顺序/文案对齐、中性 `locale/ja.json` 与 `tools/verify-live.mjs` 的 0.4.1 宿主适配。

- 无指纹/去指纹逻辑变更；但上游 `ja` 字典与 zh `stripHostDesc` 含去指纹文案更新，触发红线 9，须先问用户是否重实现到 `dsh-adg-ptc` harness-identity。
- 上游新增 `resolveVisibleModeRows` 仅按静态 5 项 `MODE_ROWS` 过滤，会丢掉 fork `UnrestrictedCard.tsx:176-193` 的动态任意预设行；不能照搬。
- 上游 `ja` UI 词典键集 69，fork zh/en 键集各 77（实测）；差集含 fork 独有的 dock/template/sessionScopeNote 等 11 键与上游 `stripHost*` 3 键，照搬会破坏 `satisfies Record<UnrestrictedLocaleKey, string>` 并带回已剥离的去指纹文案。`docs/design.md:168` 也记录 UI 词典仅 zh/en。
- 本机 `dsh --version` = 0.4.0-rc.1，无 DSH 0.4.1-alpha.1 包或完整源码树；0.4.1 预设重组（cordis→standard 别名、`ctx.agentPresets.defaultId`、`bootCtx.use`）只有上游提交与测试作证，真机未验，`docs-work/pending.md` 仍未销账。
- 上游 `tools/verify-live.mjs` 与 fork 已分叉（fork 用 `enabledBySession`）；只可挑 0.4.1 宿主适配片段，不可整文件替换。
