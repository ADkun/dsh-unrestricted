---
kind: knowledge
status: confirmed
topic: dsh-upgrade
sources:
  - "2026-12-30 真机（DSH 0.4.1-alpha.1，web 127.0.0.1:3080）：POST /api/dsh-unrestricted/status 200，modes 五个 ptc/chat/standard/minimal/adg-ptc 全 state active issues []，enabledSessionCount 3，templateProblems []，templates [original, armor-en]"
  - "同次真机：POST /api/dsh-unrestricted/preview ×5 → available:true source:standing hasBlock:true（ptc 151884B、chat 9924、standard 49142、minimal 9917、adg-ptc 142974）"
  - "同次真机：设置页「破限模式」section 可打开无报错；dock 有「开启破限模式」按钮；docs-work/pending.md:9 的 v0.8.0 DSH 0.4.1 真机验收条目"
updated: 2026-12-30
---

**结论**：dsh-unrestricted 0.8.0 在 DSH 0.4.1-alpha.1 真机上没有静默失效：五个预设的 startup 检查全 active（issues 空），五个预设的 preview 全部 available 并含融合块，设置页与输入框 dock 正常。

- 覆盖待办：docs-work/pending.md:9「v0.8.0（上游 0.2.22）DSH 0.4.1 宿主适配与模式术语真机验收未跑」已验；:8 的 0.4.0-alpha.1 条由本次 0.4.1-alpha.1（engines 上界）覆盖。
- 无回归：npm 对比 0.4.0-rc.2 → 0.4.1-alpha.1 的 dsh-client-connection 与 dsh-host-authentication-token，只有 fiber.uid → fiber.isDisposed 的机械替换。
- 仍未跑 tools/verify-live.mjs（无完整 DSH 源码树）；本次是经运行中 web 服务的 HTTP 实测。
