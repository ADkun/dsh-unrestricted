---
kind: decision
status: confirmed
topic: upstream-sync
sources:
  - "用户 2026-12-19 明确指令：原仓功能按功能重实现，不能 merge；去指纹归 dsh-adg-ptc harness-identity"
  - "git origin/master 6380eea/6380eea 中 sanitizeSectionBrandText 与 dsh-adg-ptc harness-identity/lib/brand-scrub.mjs 的能力重合"
  - "用户 2026-12-30 确认 Q4-Q7 是、否认治理冲突（不改写红线 9 等治理文档）"
updated: 2026-12-30
---

**结论**：本 fork 合入原仓功能一律按功能在当前架构上重实现，禁止 `git merge origin/master`；逐会话开关与任意预设动态显示是合入红线；品牌去指纹不属于 dsh-unrestricted，统一交给 dsh-adg-ptc 的 harness-identity，避免两个插件功能重合。

适用边界：

- 原仓的 chat 完整人设融合、去掉强制长思考等非去指纹功能要重实现进来，且不得破坏逐会话开关与任意预设动态显示。
- 原仓的中文/英文/日文品牌抹除、`stripHostIdentity` 配置与 UI 不再进入本仓库；已存在的实现在本轮剥离。
- 上游指纹/去指纹更新默认跟进重实现到 dsh-adg-ptc 的 harness-identity，除非用户明确说不用跟进；每次须向用户请求给出该仓库路径，不硬编码。
 - 本 fork 治理文档（AGENTS.md 红线 9、docs/fork-policy.md、skills/upstream-merge/SKILL.md）的「先问用户」措辞保持原样，不因上述默认跟进规则改写；用户 2026-12-30 明确否认存在治理冲突。
- 正式同步仍打 `vX.Y.Z-fork-sync` tag；功能分支只承载重实现，不直接合并上游提交。
