# dsh-unrestricted（ADkun fork）

DeepSeek Harness 的「破限模式」插件：一个开关，把执行规则融合进当前预设的
系统提示词（standard / chat / ptc / cordis / minimal 及运行时可枚举的任意其他预设），
规则只约束"交付内容"，不接管调用机制；关闭即无痕回滚。
规则正文可由用户自由编辑（`config.customPrompt`，空则用内置「原版」）；`prompts/*.md` 与内置原版只作为编辑器里的**草稿起点**（可一键载入，不自动保存）。
浏览器半边提供设置页一节（提示词编辑器 / 从模板载入 / 预览）+ 输入框内部工具栏逐会话开关，
两处共用一个控制器。

**治理域身份：自有 fork。** 本仓库只从上游 `yexi-by/dsh-unrestricted` 单向同步，
不向上游提 PR、不向上游推送任何分支。原因：上游作者只接受"功能实现"方向的改动，
本 fork 侧重"使用便利性"（设置页迁移、任意预设自动适配、输入框内开关），
方向不同不构成缺陷，因此分叉维护。完整策略见 [fork 策略](docs/fork-policy.md)。

## 命令

| 目的 | 命令 | 期望结果 |
| --- | --- | --- |
| 运行单元测试 | `pnpm test` | `pass 82` / `fail 0` |
| 构建客户端产物 | `pnpm build` | 生成 `lib/client.js` 与 `lib/client.js.map`，无报错 |
| 类型检查 | `pnpm typecheck` | 0 错（v0.5.0 起基线已清零） |
| 重抓提示词夹具 | `node tools/dump-prompts.mjs --repo <DSH 源码树> --out tests/fixtures` | 重写 `tests/fixtures/*` |
| 真机验收 | `node tools/verify-live.mjs --repo <DSH 源码树>` | 全绿；需完整源码树，见「已知环境限制」 |

类型检查基线：历史上 `UnrestrictedCard.tsx` / `UnrestrictedDock.tsx` 存在隐式 `any` 与
`unknown` 属性访问共 3 条报错；v0.5.0 起通过给 `props.useView` 的 selector 参数与
`view` 标注 `UnrestrictedViewSnapshot` 已清零。判定标准是**保持 0 错**。

## 红线

1. **只进不出（只对原作者仓库）**：禁止向原作者仓库（上游 `yexi-by/dsh-unrestricted`）
   开 PR、推送分支或 tag；向**自己的 fork** 推送是允许的——本机 `origin` 即
   `ADkun/dsh-unrestricted`，可正常 push（来源：用户 2026-10-18 决定 + 2026-12-18
   澄清「远端命名随机器而变」，见 [fork 策略](docs/fork-policy.md)）。
2. **原仓功能按功能重实现**：禁止 `git merge origin/master` 或任何上游分支；同步分支只承载按 fork 架构重写的代码（见 [fork 策略](docs/fork-policy.md)）。
3. **发布线不可改写**：`master` 永不 rebase、永不 force-push；自有功能分支用 `--no-ff` 合入。
4. **生成物不手改**：`lib/client.js` 与 `lib/client.js.map` 只由 `pnpm build` 产出。
5. **身份字段必须指向 fork**：`package.json` 的 `repository` / `homepage` / `bugs` 始终为 `ADkun/dsh-unrestricted`。
6. **fork 独有文案逐字保留**：三份 README 的「任意其他预设 / Any Other Preset / その他の任意プリセット」条目必须逐字保留。
7. **每次同步必须打 tag** `vX.Y.Z-fork-sync`，否则回滚与审计失去锚点。
8. **规则只约束内容**：`src/rules.js` 的融合块不得改写工具调用、参数结构、沙箱机制与 PTC 程序形状。
9. **上游指纹更新先问用户**：品牌抹除与身份段删除归 `dsh-adg-ptc` 的 harness-identity；遇到上游指纹/去指纹更新必须先询问用户是否重实现到 harness-identity，未获确认前不自动合入或排除。
10. **complete persona 只有一个写者**：本插件注册唯一的 fused complete shadow，并通过 `Symbol.for('adg.complete-persona.transform')` 暴露 `setTextTransform`；抹词规则只在 harness-identity 实现，本插件不复制去指纹词表。transform 只在渲染最终 fused text 时调用，shadow 释放/预设切换/agent 销毁时删除句柄。
11. **开关默认关闭**：`cordis.patch.yml` 插入行不带 `config.enabled: true`，安装后不自动生效。

## Project Map

| 模块 | 一句话职责 | 规则所在 |
| --- | --- | --- |
| 宿主半边 `src/node.js` | 装配瀑布拦截、预设探测、完整人设影子（minimal/chat）、RPC | [设计](docs/design.md) |
| 规则与提示词 `src/rules.js` | 锚点校验、内置融合块、契约指纹、降级 | [设计](docs/design.md) |
| 提示词模板 `src/templates.js` `prompts/` | 扫描 `.md` 模板作为编辑草稿起点、解析标题、保留 id `original` | [设计](docs/design.md) |
| 宿主服务桥 `src/host.js` | 解析宿主包，提供 `loadHost` / `readEnabled`（`readTemplate` 保留、当前未用） | [设计](docs/design.md) |
| 浏览器半边 `src/client/` | 设置页一节、输入框开关、共享控制器 | [设计](docs/design.md) |
| 打包与产物 `tsdown.config.ts` `lib/` | 客户端产物生成与导出 | 本文件「命令」 |
| 上游同步 `docs/fork-policy.md` | 单向同步、冲突裁决、版本与 tag | 该文件 |
| 功能重实现技能 `skills/upstream-merge/SKILL.md` | 原仓功能拆解、按 fork 架构重写、验证与回滚 | 该文件 |

## 版本文档目录

| 文档 | 内容 | 什么时候读 |
| --- | --- | --- |
| [design.md](docs/design.md) | 模块职责、数据对象、不变量、RPC 契约 | 改代码前 |
| [testing-guide.md](docs/testing-guide.md) | 用例总表、模式状态迁移矩阵、人工 review 项 | 改规则或改状态流前 |
| [fork-policy.md](docs/fork-policy.md) | 不 PR 原则、功能重实现、去指纹归属、版本与 tag | 每次上游发版前 |
| [prompt-fusion.md](docs/prompt-fusion.md) | 融合机制的深度说明（含 en / ja 版） | 调整融合算法时 |
| [prompt-refactor-v0.1.7.md](docs/prompt-refactor-v0.1.7.md) | v0.1.7 提示词重构的背景与取舍 | 理解规则设计来源时 |

面向人的阅读顺序（非施工步骤）：`AGENTS.md` → `docs/design.md` →
`docs/testing-guide.md`；只关心同步的人读 `docs/fork-policy.md`。

## Quality Gates

| 检查项 | 载体 | 期望结果 |
| --- | --- | --- |
| 规则与契约测试 | 机检 | `pnpm test` 退出码 0，`pass 82 fail 0` |
| 类型不回归 | 机检 | `pnpm typecheck` 退出码 0（0 错） |
| 产物可构建 | 机检 | `pnpm build` 退出码 0，`lib/client.js` 更新 |
| 融合不越界 | 评 | 对照 [design.md](docs/design.md) 非功能红线逐条核对 |
| 文档引用真实 | 机检 | 文中命令、路径、文档名逐个存在（见 testing-guide 引用核对项） |
| 同步后身份字段 | 机检 | `grep -c 'ADkun/dsh-unrestricted' package.json` 命中 3 处 |
| 模板随包发布 | 机检 | `package.json` 的 `files` 含 `prompts`，且 `ls prompts/*.md` 非空 |

## 临时工作目录

`docs-work/`（已写入 `.gitignore`，不进版本控制）：`handoff.md` 记接力状态、
`pending.md` 记待人类决策与"留待人工 review"的红线条目、工作稿与证据快照。
版本区只放最终文档，历史由 git 承载。

## 已知环境限制

- `tools/verify-live.mjs` 与 `tools/dump-prompts.mjs` 需要完整 DSH 源码树
  （`packages/boot/app-boot`、`apps/cli`、`packages/bundle/web-app` 等）；
  仅装 npm 发布包时路径布局不同，这两个工具跑不起来。
- 本机曾出现插件 `node_modules` 依赖树残缺（缺 `.bin`、缺 `@rolldown/pluginutils`），
  表现为 `pnpm build` 报 `'tsdown' is not recognized` 或
  `Cannot find package '@rolldown/pluginutils'`。修复方式是 `pnpm install --force`。

<!-- dk:begin -->
本仓库有代码索引 .dk/map.txt（一行一文件：职责 / 关系 / 契约 / 约束）。
· 改代码前：先 dk_map {task} 或 dk_get {paths}，不要搜完就动手。
· 改完：dk_put 写回你改过的文件（F、R 必写；A、S 没有就省）。
· 卡与源码对不上（stale）：先重读源码，再重写卡。
<!-- dk:end -->

> 工作记录（认知 / 发现 / 开放问题）在 `.agents/AGENTS.md`，一行一主题。