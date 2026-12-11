# GitHub 私有 Release IPA 下载

适合已获得仓库读取权限、但下载器使用 GitHub 网页附件链接而返回 404 的场景。v1.2.0 支持指定 GitHub 账号（默认 Ssiswent）下所有仓库的 HTTPS IPA Release 下载；增加 GitHub Releases 网页 404 只读浏览视图，不修改登录、API 列表、代理策略或其他账号的下载请求。模块不会改变 GitHub 仓库的权限。

## 安装

在 Surge 的模块管理中添加以下 URL：

```
https://raw.githubusercontent.com/Ssiswent/Surge/main/Modules/github_private_release_ipa.sgmodule
```

打开模块参数并填写：

- `Owner`：GitHub 用户名或组织名，默认 `Ssiswent`，覆盖此账号名下所有仓库。填 `*` 可处理任意账号的 IPA Release 链接，实际访问权限仍由 PAT 决定（仅在确有需要时启用）。
- `Token`：GitHub PAT 原值（不含 `Bearer `）。建议使用 fine-grained PAT，Resource owner 选择目标账号，Repository access 选择 All repositories（或所需仓库），授予 Contents: Read-only。Classic PAT 需要具备相应私有仓库 `repo` 权限；其权限范围较广。

- `BrowserView`：默认 `true`，仅在 Releases 网页返回 404 且 API 授权成功时显示浏览视图。设为 `false` 可保持网页原样，IPA 下载仍然生效。

从 v1.0.0 升级：刷新模块后检查 Owner 和 Token 参数，旧 Repository 参数无需保留。

启用模块、MITM 及脚本功能，确认已安装并信任 Surge CA。然后返回下载器重新点击下载。模块仅追加 `github.com` 到 MITM 主机列表，不修改证书或代理策略。

## 实现

1. 从下载 URL 解析仓库、Tag 和 IPA 文件名，核对配置的 Owner（或显式启用的通配模式）；仓库名自动从 URL 解析。
2. 使用 PAT 请求 GitHub release metadata，查找文件名完全匹配的附件 ID。不跟随 metadata 重定向。
3. 将下载请求透明改写为 GitHub Release Assets API，使用 `Accept: application/octet-stream`，并由 HTTP 下载器处理文件流和 GitHub 返回的下载重定向；不在 JavaScript 中缓冲 IPA。
4. 未配置正确 Token 或 metadata 失败时，返回简短的诊断信息。不匹配 Owner 的请求和非 IPA 请求保持不变。匹配 Owner 的公开仓库 IPA 也会走 API；不会让浏览器使用 PAT 登录 GitHub 网页。

## 网页浏览视图（v1.2.0）

- 支持 `/OWNER/REPO/releases`、`/releases/latest` 和 `/releases/tag/TAG`。
- 原始 GitHub 网页正常返回时保持原样；网页 404 时通过 API 尝试只读查询，只有取得授权数据才返回替代 HTML。
- 展示 Release 名称、Tag、日期、版本说明（纯文本）、附件及大小，支持分页、版本详情和 IPA 下载。
- 不模拟完整 GitHub 网站，不建立网页登录状态，不支持代码、Issues、PR 或非 IPA 附件认证下载。
- 页面由本机 Surge 生成，采用独立视觉样式，无外部资源、无脚本，所有 API 文本均做 HTML 转义；响应设置 no-store 和 CSP。Token 不会出现在 HTML 或链接中。
- 该功能由独立脚本实现，原有 v1.1.0 IPA 下载脚本及其参数不变。

## 安全

- 真实 Token 不包含在公开源码中。它仅作为本地模块参数使用，但不是专门的密码保险库；不要分享包含该参数的配置、截图或抓包记录。
- Token 只用于固定的 `api.github.com` API 端点；不使用响应中提供的任意 URL，也不向下载域名注入 Token。
- 模块脚本引用固定 Git 提交，便于审查；升级模块时应审查参数和脚本变动。
- MITM 会解密匹配主机上的 HTTPS 流量。请只在可信设备启用，使用后可关闭模块。不要共享含 PAT 或临时签名下载地址的 Surge 请求记录。

## 验证和故障排查

v1.1.0 已用模拟 Surge API 通过 18 项测试，包括同一账号下多个仓库、大小写匹配、其他账号隔离、通配模式、Fine-grained PAT、编码 Tag、非 IPA 请求、缺失 Token、GitHub 404、重定向拦截、JSON 异常、附件缺失、网络错误及非 GET 请求。

v1.1.0 IPA 下载已获用户反馈可用；新增 v1.2.0 网页浏览视图通过 21 项模拟测试，包括分页、详情、最新版、跨仓库、HTML 注入防护、404 授权失败回退、关闭开关和正常网页保持不变。新增网页功能尚未进行真实 Surge/iOS 端到端验证。实际下载时检查 Surge 日志：应出现 metadata API 和 assets API 请求；最终可能返回 200 或 302，下载器应跟随重定向。若仍失败，检查 Token 权限、MITM、脚本执行和下载器重定向行为，勿分享敏感请求头。

官方文档：

- https://manual.nssurge.com/profile/module.html
- https://manual.nssurge.com/scripting/http-request.html
- https://docs.github.com/en/rest/releases/assets
