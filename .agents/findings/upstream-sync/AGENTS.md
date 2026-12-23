# findings / upstream-sync

2 条 · 2026-12-24 · 由 `sediment.mjs index` 生成，别手改。

| 状态 | 结论 | 文件 |
|---|---|---|
| confirmed | 上游 v0.2.18–v0.2.20 的非去指纹功能值得按功能重实现；中文去指纹改归 dsh-adg-ptc harness-identity，整包合并不适合，会覆盖 fork 的逐会话开关、任意预设和模板编辑器。 | `upstream-v0.2.20-merge-assessment.md` |
| confirmed | 上游 v0.2.21 只有两项功能改动（engines.dsh 放宽到 <0.5.0-0、tools/verify-live.mjs 宿主适配），没有指纹项，已按 fork 架构重实现为 v0.7.0。 | `upstream-v0.2.21-merge-assessment.md` |
