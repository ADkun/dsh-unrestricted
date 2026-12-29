---
kind: finding
status: confirmed
topic: dsh-upgrade
sources:
  - "dsh-client-connection@0.4.1-alpha.1 lib/index.js:129 isLoopbackHostname、:234 isTrustedApiRequest、:441 createSharedFetchHandler（peer.principal.kind !== owner → 403）、:715 trustedHosts z.array(String).default([])"
  - "2026-12-30 实测：curl -X POST http://127.0.0.1:3080/api/dsh-unrestricted/status 带 Host: 192.168.1.3:3080 → 403 forbidden；Origin 与 Host 不同 authority → 403；页面同源 fetch → 200"
  - "npm pack 对比 dsh-client-connection 0.4.0-rc.2 → 0.4.1-alpha.1、dsh-host-authentication-token 同：仅 fiber.uid→isDisposed，无 403 语义变更"
  - "修复：src/client/errors.ts（新增 localizeBannerError，http 403 → errorRpcForbidden）、src/client/locales.ts:70,155、tests/errors.spec.mjs"
updated: 2026-12-30
---

**结论**：设置页「操作失败：transport failure for /api/dsh-unrestricted/status: HTTP 403」来自 dsh-client-connection 的 browser-trust 栅栏（Host 不是回环/监听地址/trustedHosts，或 Origin 与 Host 不同 authority），不是 0.4.1 升级回归；插件原先只显示裸 transport 错误，现已能提示怎么改。

- 机制：isTrustedApiRequest 先判 Host（loopback 127/8、localhost、[::1]、bind host、--trusted-host 的 trustedHosts），再判 Origin 必须同 authority；sec-fetch-site: cross-site 也拒。另 createSharedFetchHandler 的 exact fetch route 要求 peer.principal.kind === owner。
- 正常路径（http://127.0.0.1:3080 同源浏览器 fetch）200，所以 403 意味着访问地址/Origin 被拒（例如经非回环域名或反向代理）：改用 127.0.0.1 打开，或把该地址加 connection.trustedHosts（--trusted-host）。
- 已修 UX：localizeBannerError 增 http 403 → errorRpcForbidden（zh/en），新增 tests/errors.spec.mjs。
