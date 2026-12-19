---
name: upstream-merge
description: 上游仓库发布新版本后的功能重实现流程：只把值得的功能按本 fork 架构重写进来，禁止直接 git merge 上游分支；遇到指纹相关更新先询问用户是否重实现到 harness-identity。
---

# 把上游功能重实现进自有 fork

## 何时用

- 上游发布新 tag/commit，需要判断哪些功能值得跟进；
- 用户明确要求“其它功能都合入”但仍需保持 fork 的逐会话、任意预设与编辑器架构；
- 担心直接合并让 fork 功能被覆盖、身份字段回退、生成物漂移。

不适用：单纯改本 fork 自己的代码（直接开 `feat/` 分支即可）。

## 硬规则

1. **禁止 `git merge origin/master` 或任何上游分支。** 本仓库的合入含义是“读上游 diff，按功能在自己的架构上重实现”。
2. **上游指纹更新先问用户。** 品牌抹除、身份段删除、`stripHostIdentity` 配置与 UI 归 `dsh-adg-ptc` 的 harness-identity；遇到上游指纹/去指纹更新先询问用户是否重实现到那里，未获确认前不自动合入或排除。
3. **fork 架构优先。** 逐会话开关、`GENERIC_RULE`、模板编辑器、任意预设与输入框 chip 不能被上游结构覆盖。
4. **生成物不手改。** `lib/client.js` 与 `.map` 只由 `pnpm build` 产出。
5. **身份字段和 fork 独有文案逐字保留。**

## 前置检查

1. `git fetch origin --tags`，确认目标 tag/commit；
2. `git status` 干净，`git rev-parse --abbrev-ref master@{upstream}` 指向自有 fork；
3. `git log --oneline <上次同步点>..origin/master` 看清范围；
4. `git merge-tree --write-tree master origin/master` 只作**风险预演**，绝不拿它指导实际合并。

## 阶段 1 · 功能拆解

把上游 diff 按功能拆开，不按文件整体取舍。每项功能写清：用户价值、是否涉及指纹、落点文件、验证用例。指纹项先报告并询问用户是否重实现到 harness-identity；未获确认前既不直接排除也不在本仓库实现。

## 阶段 2 · 建重实现分支

```sh
git switch -c sync/upstream-v<上游版本> master
```

在这条分支上手工实现选定功能。不要运行 `git merge origin/master`，也不要 `git checkout --theirs`。

## 阶段 3 · 按所有权重实现

| 位置 | 裁决 | 动作 |
| --- | --- | --- |
| 融合逻辑、锚点、装配瀑布 | 上游提供意图，fork 架构赢 | 用 fork 的配置、会话与泛化规则重写 |
| 完整人设预设（minimal / chat） | 上游提供机制，fork 提供会话条件 | shadow 条件接 `sessionOn(agent)` |
| UI / 控制器 | fork 架构赢 | 只补必要新行与新文案，不改共享控制器语义 |
| 指纹/去指纹 | 先问用户 | 报告该更新并询问是否重实现到 harness-identity；未确认前不自动合入或排除 |
| 版本、身份字段、README 独有段 | fork 赢 | 保持 `ADkun/dsh-unrestricted` 与独有条目 |

## 阶段 4 · 重建产物

确认依赖树完整（`pnpm install --force` 仅在依赖残缺时用），然后 `pnpm build`。产物只从源码生成。

## 阶段 5 · 验证链

| 顺序 | 检查 | 通过判据 |
| --- | --- | --- |
| 1 | `pnpm typecheck` | 0 错 |
| 2 | `pnpm test` | 全绿，新增用例在内 |
| 3 | `pnpm build` | 退出码 0，产物更新 |
| 4 | 身份字段 | `grep -c 'ADkun/dsh-unrestricted' package.json` 命中 3 处 |
| 5 | 真机验收 | 能跑则跑；缺源码树时登记未跑，不写通过 |

## 阶段 6 · 落地

```sh
git switch master
git merge --no-ff sync/upstream-v<版本>
git tag -a v<fork 版本>-fork-sync -m "reimplement upstream <版本> features"
```

这里的 merge 只把**自己的功能分支**合回发布线，不是合上游提交；保留 `--no-ff` 以便回滚。

## 回滚

```sh
git revert -m 1 <合并提交或同步 tag>
```

已发布 tag 永不移动。

## 不做

- 不向上游提 PR、推送或合并上游分支；
- 不在本仓库实现或移植指纹/去指纹功能，未获用户确认前不处置上游指纹项；
- 不 rebase / force-push 发布线；
- 不改测试断言迁就重实现结果；
- 不手改生成物。