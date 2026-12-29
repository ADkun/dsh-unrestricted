---
kind: knowledge
status: confirmed
topic: plugin-ui
sources:
  - "~/.dsh/profiles/web/package.json:39 依赖为 github:ADkun/dsh-unrestricted#e27ba14；运行进程 CommandLine 为 dsh web --no-open"
  - "~/.dsh/profiles/web/node_modules/dsh-unrestricted 为 pnpm 硬链接副本（inode 不同于 工作区 dsh-unrestricted），本次构建后已用 rm+cp 覆盖 lib/client.js 与 .map 并校验 sha256 一致"
updated: 2026-12-29
---

**结论**：本机运行的 DSH web profile 加载的是 `~/.dsh/profiles/web/node_modules/dsh-unrestricted` 里的安装副本，不是工作区；本地 `pnpm build` 后必须把 `lib/client.js` 与 `lib/client.js.map` 复制到该副本（先 rm 再 cp 以断开 pnpm 硬链接），刷新页面才会生效。

要点：

- 副本文件与 pnpm store 是硬链接（link count 2），直接覆盖会污染 store；本次用 `rm` 后 `cp`。
- dsh-client-modules 有 HMR 监听安装目录的 clientPath，替换后页面刷新即可取得新 rev，无需重启宿主。
- 该副本来自 GitHub pin，后续若通过插件管理器重装会被远端版本覆盖。
