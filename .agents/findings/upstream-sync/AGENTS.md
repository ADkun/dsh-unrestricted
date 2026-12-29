# findings / upstream-sync

4 条 · 2026-12-30 · 由 `sediment.mjs index` 生成，别手改。

| 状态 | 结论 | 文件 |
|---|---|---|
| confirmed | 推送自有 fork 前必须先 `git fetch fork master` 确认是否快进；若远端存在独有提交，按红线 3 禁止强推/rebase，必须以 `--no-ff` 合入远端、解决冲突、重建 `lib/client.js` 与 `.map`、重跑验收后再推。 | `fork-master-non-fast-forward-merge.md` |
| confirmed | 上游 v0.2.18–v0.2.20 的非去指纹功能值得按功能重实现；中文去指纹改归 dsh-adg-ptc harness-identity，整包合并不适合，会覆盖 fork 的逐会话开关、任意预设和模板编辑器。 | `upstream-v0.2.20-merge-assessment.md` |
| confirmed | 上游 v0.2.21 只有两项功能改动（engines.dsh 放宽到 <0.5.0-0、tools/verify-live.mjs 宿主适配），没有指纹项，已按 fork 架构重实现为 v0.7.0。 | `upstream-v0.2.21-merge-assessment.md` |
| confirmed | 上游 v0.2.22 是自 v0.2.21 以来的单个 commit，没有新用户功能，全是 DSH 0.4.1 预设重组适配（ptc 优先、cordis 末位/移除、三语模式文案）与维护项；整包合并不可行且违反红线 2，值得按 fork 架构选择性重实现的只有预设顺序/文案对齐、中性 `locale/ja.json` 与 `tools/verify-live.mjs` 的 0.4.1 宿主适配。 | `upstream-v0.2.22-merge-assessment.md` |
