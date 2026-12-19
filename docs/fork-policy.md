---
title: dsh-unrestricted fork 维护策略
owner: ADkun
status: current
last_reviewed: 2026-12-18
---

# fork 维护策略

## 原则

结论：本仓库只从上游读取功能事实，再按本 fork 架构**按功能重实现**；禁止直接 merge 上游分支，也不向上游提交任何东西。

三条推论，逐条都要能解释：

1. **只进不出，且只按功能重实现。** 上游 `yexi-by/dsh-unrestricted` 只用于 `git fetch` 与读 diff；禁止 `git merge origin/master`、`git pull` 上游分支或把上游提交直接合进发布线。远端命名随机器而变，被禁止的始终是向原作者仓库推送与合并上游历史。
   只用于 `git fetch`。**远端命名随机器而变**：把上游配成 `origin` 的机器上，
   `origin` 即只读上游；本机的 `origin` 是自有 fork `ADkun/dsh-unrestricted`，可正常
   推送。被禁止的始终是「向原作者仓库推送」，不是「向自己的 fork 推送」。曾经设想过
   反向 PR，已明确放弃。
2. **分叉的原因不是体量，是方向。** 上游作者只接受「功能实现」方向的改动；
   本 fork 侧重「使用便利性」——设置页迁移成一节、任意预设自动适配、
   开关放进输入框内部工具栏。方向不同不构成缺陷，因此并存而不是合并。
3. **自有发布线独立演进。** 版本号、tag、README 的安装标签都指向
   `ADkun/dsh-unrestricted`；README 里的作者署名与许可证保持不变（MIT 与上游一致）。

违反第 1 条的后果是真实的：一旦向上游推了分支，两个仓库的分歧会变成公开的分叉
讨论，"只维护自己那份"的前提就没了。因此这条写进
[AGENTS.md](../AGENTS.md) 的红线，本文件只解释它。

## 分支模型

| 分支 | 角色 | 规则 |
| --- | --- | --- |
| `origin/master` 或 `upstream/master`（按机器命名，指原作者仓库） | 只读来源 | 禁止推送；同步时只 `fetch` 后合并 |
| `master`（本仓库发布线） | 用户安装的就是它 | 禁止 rebase、禁止 force-push；只接受 `--no-ff` 合并进入 |
| `sync/upstream-vX.Y.Z` | 一次性功能重实现分支 | 只承载按 fork 架构重写的新功能，不带上游提交历史；合完即打 tag |
| `feat/<主题>` | 单主题功能线 | 一个主题一条；合入 `master` 用 `--no-ff`；发布后再快进或删除 |

`master` 的上游跟踪必须指向**自有 fork 的远端**（按机器命名：本机为 `origin/master`，
即 `ADkun/dsh-unrestricted`；若某机器把原作者仓库配成 `origin`、自有 fork 配成
`fork`，则应是 `fork/master`）。每次重装或重建克隆后都要核对一次：跟踪错误会让
"顺手 push"直接落到原作者仓库上。

## 上游发布新版本时

流程见 [功能重实现技能](../skills/upstream-merge/SKILL.md)；本文件只定边界，不重复操作步骤。

1. 读上游 diff，按用户价值拆成功能项；指纹/去指纹项先询问用户是否重实现到 `dsh-adg-ptc` 的 harness-identity；未获确认前不自动合入。
2. 在 `sync/upstream-vX.Y.Z` 分支上按 fork 架构重写：逐会话开关、任意预设、模板编辑器和输入框 chip 保持原语义。
3. 不执行 `git merge` 上游分支；最终只把自有功能分支 `--no-ff` 合回 `master`。
4. 跑完整验证链，核对身份字段与 fork 独有文案，打 `vX.Y.Z-fork-sync` tag。

裁决按“这段代码归谁”：融合意图参考上游，重实现归 fork 架构；版本与身份字段归 fork；生成物只重建；去指纹不归本仓库。

## fork 独有段落登记（同步时必须逐字保留）

三份 README 的「多模式深度适配 / 多模式」小节里，紧跟「极简模式（Minimal）」
条目之后有一条本 fork 独有条目：

| 文件 | 条目标题原文 |
| --- | --- |
| `README.md` | `任意其他预设（用户自建及后续新增）` |
| `README.en.md` | `Any Other Preset (user-authored and future additions)` |
| `README.ja.md` | `その他の任意プリセット（ユーザー自作および今後の追加分）` |

内容要点：预设清单在运行时通过 `agentPresets.list()` 动态枚举，因此用户自建的、
上游后续新增的预设都会自动出现在设置面板里，无需为新预设改代码。

上游在 v0.2.4 曾改写 Minimal 条目（改为 agent 作用域注入、保留自定义角色正文）。
那次冲突的解法是标准的：**Minimal 用上游措辞，fork-only 条目原样接在其后**。
后续任何同步沿用同一解法；不要为了"减少 diff"删掉 fork 条目。

## 版本与 tag

- **版本号**表示"本 fork 发布的第几个版本"，不是上游版本号的副本。
  只同步、不含新功能 → patch +1；同步之外还合入了 fork 功能 → minor +1。
- **每次同步必须打 tag** `vX.Y.Z-fork-sync`，指向合并提交；它是对账锚点，
  也是 `git revert -m 1 <tag>` 回滚的起点。
- **发布 tag** `vX.Y.Z` 打在 `master` 上，README 三语言的安装命令引用它。
  改 `package.json` 的 `version` 与三份 README 的安装标签必须同一次提交完成。
- 已发布 tag 永不移动。发现错误就发新版本，或者用新提交回滚。

## 硬规矩

1. 发布线永不 rebase、永不 force-push（依据：已安装用户只做快进）。
2. 一个同步分支只做一次同步；不要在同一条分支上连着合两个上游版本。
3. 生成物不手改；冲突一律重建。
4. 同步后立刻核对 `package.json` 的三个身份字段。
5. 合并前先 `git merge-tree` 预演冲突，不要拿工作树当试错场。
6. 禁止把上游分支 merge 进本仓库；同步分支只装按功能重写的代码。
7. 品牌去指纹不属于本仓库，统一归 `dsh-adg-ptc` 的 harness-identity。
8. 同步后跑完整验证链（见 [AGENTS.md](../AGENTS.md) 的 Quality Gates），
   真机验收跑不了就在 `docs-work/pending.md` 登记，不要当成通过。

## 相关文件

- 合入操作步骤：[skills/upstream-merge/SKILL.md](../skills/upstream-merge/SKILL.md)
- 模块设计：[docs/design.md](design.md)
- 环境限制（无完整源码树时哪些工具跑不起来）：[AGENTS.md](../AGENTS.md)