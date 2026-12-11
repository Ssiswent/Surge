# GitHub 私有 Release IPA 下载

适合已获得仓库读取权限、但下载器使用 GitHub 网页附件链接而返回 404 的场景。v1.2.1 支持指定 GitHub 账号（默认 Ssiswent）下所有仓库的 HTTPS IPA Release 下载；不修改 GitHub 网页、登录、API 列表、代理策略或其他账号的下载请求。模块不会改变 GitHub 仓库的权限。

## 安装

在 Surge 的模块管理中添加以下 URL：

```
https://raw.githubusercontent.com/Ssiswent/Surge/main/Modules/github_private_release_ipa.sgmodule
```

打开模块参数并填写：

- `Owner`：GitHub 用户名或组织名，默认 `Ssiswent`，覆盖此账号名下所有仓库。填 `*` 可处理任意账号的 IPA Release 链接，实际访问权限仍由 PAT 决定（仅在确有需要时启用）。
- `Token`：GitHub PAT 原值（不含 `Bearer `）。建议使用 fine-grained PAT，Resource owner 选择目标账号，Repository access 选择 All repositories（或所需仓库），授予 Contents: Read-only。Classic PAT 需要具备相应私有仓库 `repo` 权限；其权限范围较广。

刷新模块后检查 Owner 和 Token 参数。旧 Repository 和 BrowserView 参数无需保留。

启用模块、MITM 及脚本功能，确认已安装并信任 Surge CA。然后返回下载器重新点击下载。模块仅追加 `github.com` 到 MITM 主机列表，不修改证书或代理策略。

## 实现

1. 从下载 URL 解析仓库、Tag 和 IPA 文件名，核对配置的 Owner（或显式启用的通配模式）；仓库名自动从 URL 解析。
2. 使用 PAT 请求 GitHub release metadata，查找文件名完全匹配的附件 ID。不跟随 metadata 重定向。
3. 将下载请求透明改写为 GitHub Release Assets API，使用 `Accept: application/octet-stream`，并由 HTTP 下载器处理文件流和 GitHub 返回的下载重定向；不在 JavaScript 中缓冲 IPA。
4. 未配置正确 Token 或 metadata 失败时，返回简短的诊断信息。不匹配 Owner 的请求和非 IPA 请求保持不变。匹配 Owner 的公开仓库 IPA 也会走 API；不会让浏览器使用 PAT 登录 GitHub 网页。

## GitHub 原生网页

GitHub PAT 用于 API 和 Git 命令行认证，不能直接建立 GitHub 网站登录会话。原生私有仓库网页必须由浏览器正常登录并保持自身的会话。按用户要求，v1.2.1 移除了 v1.2.0 的替代 Releases 网页功能；模块不再拦截网页响应。原有 v1.1.0 IPA 下载脚本保持不变。

## 安全

- 真实 Token 不包含在公开源码中。它仅作为本地模块参数使用，但不是专门的密码保险库；不要分享包含该参数的配置、截图或抓包记录。
- Token 只用于固定的 `api.github.com` API 端点；不使用响应中提供的任意 URL，也不向下载域名注入 Token。
- 模块脚本引用固定 Git 提交，便于审查；升级模块时应审查参数和脚本变动。
- MITM 会解密匹配主机上的 HTTPS 流量。请只在可信设备启用，使用后可关闭模块。不要共享含 PAT 或临时签名下载地址的 Surge 请求记录。

## 验证和故障排查

v1.1.0 已用模拟 Surge API 通过 18 项测试，包括同一账号下多个仓库、大小写匹配、其他账号隔离、通配模式、Fine-grained PAT、编码 Tag、非 IPA 请求、缺失 Token、GitHub 404、重定向拦截、JSON 异常、附件缺失、网络错误及非 GET 请求。

v1.1.0 IPA 下载已获用户反馈可用；v1.2.1 保持同一下载脚本及参数，仅移除网页替代入口。尚未在真实 Surge/iOS 上重新验证。实际下载时检查 Surge 日志：应出现 metadata API 和 assets API 请求；最终可能返回 200 或 302，下载器应跟随重定向。若仍失败，检查 Token 权限、MITM、脚本执行和下载器重定向行为，勿分享敏感请求头。

官方文档：

- https://manual.nssurge.com/profile/module.html
- https://manual.nssurge.com/scripting/http-request.html
- https://docs.github.com/en/rest/releases/assets
