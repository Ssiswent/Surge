# GitHub API 认证与私有 Release IPA 下载

这个模块包含两项相互独立的功能：

1. **私有 Release IPA 下载**：把 GitHub 网页附件形式的 IPA 下载链接解析到 GitHub Release Assets API，适合下载器直接访问网页附件链接返回 404 的场景。
2. **条件 API 认证**：只为未携带 `Authorization`、且不属于官方 GitHub Mobile 的 `api.github.com` 请求补充本地 PAT。

模块不会覆盖客户端已有的 `Authorization`，不会修改 GitHub 原生网页、登录会话或代理策略，也不会改变 GitHub 仓库本身的权限。

## 安装

在 Surge 的模块管理中添加以下 URL：

```
https://raw.githubusercontent.com/Ssiswent/Surge/main/Modules/github_private_release_ipa.sgmodule
```

打开模块参数并填写：

- `Owner`：GitHub 用户名或组织名，默认 `Ssiswent`，覆盖此账号名下所有仓库。填 `*` 可处理任意账号的 IPA Release 链接，实际访问权限仍由 PAT 决定；仅在确有需要时启用。
- `Token`：GitHub PAT 原值，不包含 `Bearer ` 前缀。建议使用 fine-grained PAT，Resource owner 选择目标账号，Repository access 选择 All repositories 或所需仓库，并授予 Contents: Read-only。Classic PAT 需要具备相应私有仓库的 `repo` 权限，权限范围较广。

启用模块、MITM 及脚本功能，确认已安装并信任 Surge CA。模块会向 MITM 主机列表追加 `github.com` 和 `api.github.com`，但不会修改证书或代理策略。

## 条件 API 认证行为

`api.github.com` 请求按以下顺序处理：

1. 已经携带非空 `Authorization` 的请求完全保持不变，因此 GitHub App、GitHub CLI 或其他已经登录的客户端继续使用自己的认证信息。
2. User-Agent 或 Apollo Client 标识属于官方 GitHub Mobile 的请求完全跳过，避免影响登录、刷新令牌或其他未携带认证信息的边缘请求。
3. 其余未认证的 `api.github.com` 请求会复制原始请求头，并补充 `Authorization: Bearer <Token>`。
4. 脚本内部还会再次确认 URL 主机是精确的 `api.github.com`，避免未来误改 pattern 后把 PAT 注入其他域名。

这个设计是“补认证，不抢认证”。它不会像简单的 Header Rewrite 那样删除或覆盖客户端已有的 Token。

## 私有 Release IPA 下载行为

1. 从下载 URL 解析仓库、Tag 和 IPA 文件名，核对配置的 Owner，或使用显式启用的 `*` 通配模式；仓库名自动从 URL 解析。
2. 使用 PAT 请求 GitHub release metadata，查找文件名完全匹配的附件 ID，不跟随 metadata 重定向。
3. 将下载请求透明改写为 GitHub Release Assets API，使用 `Accept: application/octet-stream`，并由 HTTP 下载器处理文件流和 GitHub 返回的下载重定向；不在 JavaScript 中缓冲 IPA。
4. 未配置正确 Token 或 metadata 失败时，返回简短的诊断信息。不匹配 Owner 的请求和非 IPA 请求保持不变。匹配 Owner 的公开仓库 IPA 也会走 API；不会让浏览器使用 PAT 登录 GitHub 网页。

## GitHub App 兼容性

GitHub App 使用的是自己的登录令牌。强制把所有 `api.github.com` 请求的 `Authorization` 替换成 PAT，会导致 App 内大量接口的认证状态、权限或 Token 类型不匹配，因此可能造成 App 完全不可用。

当前模块不会覆盖已有认证，并额外跳过官方 GitHub Mobile 标识。正常情况下，GitHub App 应继续直接使用自己的令牌，而浏览器、快捷指令或其他匿名 API 请求会自动补充 PAT。

如果 GitHub App 仍然异常，请先临时从 `[MITM]` 中移除 `api.github.com` 进行对照测试。如果移除后恢复，说明该客户端不接受当前环境下的 HTTPS 解密；这种情况下无法通过同一个按主机名启用的 MITM 配置，既解密浏览器 API 请求又完全排除该 App。

## GitHub 原生网页

GitHub PAT 用于 API 和 Git 命令行认证，不能直接建立 GitHub 网站登录会话。原生私有仓库网页必须由浏览器正常登录并保持自身会话。模块不拦截、不替代 GitHub 网页响应。

## 安全

- 真实 Token 不包含在公开源码中。它仅作为本地模块参数使用，但不是专门的密码保险库；不要分享包含该参数的配置、截图或抓包记录。
- Token 只注入到精确的 `api.github.com`。脚本不会使用响应中提供的任意 URL，也不会向 Release 最终跳转到的下载域名注入 Token。
- 模块脚本引用固定 Git 提交，便于审查；升级模块时应审查参数、MITM 主机和脚本变动。
- MITM 会解密匹配主机上的 HTTPS 流量。请只在可信设备启用，使用后可关闭模块。不要共享含 PAT、GitHub App 自有 Token 或临时签名下载地址的 Surge 请求记录。
- 条件注入会提高匿名 API 请求的权限。任何经过这台设备且未自带认证的 `api.github.com` 请求，都可能以你的 PAT 身份访问有权限的数据。

## 验证和故障排查

1. 填写 Owner 与 Token 后刷新模块。
2. 打开 GitHub App 刷新通知或仓库页面；App 应继续使用自己的认证信息并保持可用。
3. 在浏览器访问 `https://api.github.com/user`。如果请求本身没有认证信息，脚本应补充 PAT 并返回当前 Token 用户的 JSON；Surge 日志会显示 `Added PAT to an unauthenticated api.github.com request`，日志不包含 Token。
4. 重新点击私有仓库的 IPA Release 下载链接。Surge 日志应出现 metadata API 请求以及 `Resolved asset; forwarding to GitHub API.`，最终下载可能返回 200 或 302，下载器应跟随重定向。
5. 如果 IPA 下载失败，检查 Token 权限、Owner 是否匹配、MITM、脚本执行和下载器重定向行为；不要分享敏感请求头。

原有 IPA 下载脚本已用模拟 Surge API 通过 18 项测试，包括同一账号下多个仓库、大小写匹配、其他账号隔离、通配模式、Fine-grained PAT、编码 Tag、非 IPA 请求、缺失 Token、GitHub 404、重定向拦截、JSON 异常、附件缺失、网络错误及非 GET 请求。条件注入脚本已通过 JavaScript 语法检查和 8 项模拟行为测试，覆盖匿名请求注入、保留已有认证、跳过 GitHub Mobile、清理空 Authorization、拒绝错误域名和无效 Token；真实 Surge/iOS 行为仍建议在启用后按上述步骤验证。

官方文档：

- https://manual.nssurge.com/profile/module.html
- https://manual.nssurge.com/scripting/http-request.html
- https://manual.nssurge.com/http/header-rewrite.html
- https://docs.github.com/en/rest/releases/assets
