# GitHub 私有 Release IPA 下载

适合已获得仓库读取权限、但下载器使用 GitHub 网页附件链接而返回 404 的场景。仅处理用户指定仓库的 HTTPS IPA Release 下载；不修改登录、列表、代理策略或其他仓库的下载请求。

## 安装

在 Surge 的模块管理中添加以下 URL：

```
https://raw.githubusercontent.com/Ssiswent/Surge/main/Modules/github_private_release_ipa.sgmodule
```

打开模块参数并填写：

- `Repository`：`OWNER/REPO`（仓库所有者和名称，不含 URL）。
- `Token`：GitHub PAT 原值（不含 `Bearer `）。建议使用仅针对该仓库的 fine-grained PAT，授予 Contents: Read-only。

启用模块、MITM 及脚本功能，确认已安装并信任 Surge CA。然后返回下载器重新点击下载。模块仅追加 `github.com` 到 MITM 主机列表，不修改证书或代理策略。

## 实现

1. 从下载 URL 解析仓库、Tag 和 IPA 文件名，严格核对配置的仓库。
2. 使用 PAT 请求 GitHub release metadata，查找文件名完全匹配的附件 ID。不跟随 metadata 重定向。
3. 将下载请求透明改写为 GitHub Release Assets API，使用 `Accept: application/octet-stream`，并由 HTTP 下载器处理文件流和 GitHub 返回的下载重定向；不在 JavaScript 中缓冲 IPA。
4. 未配置正确 Token 或 metadata 失败时，返回简短的诊断信息。其他仓库及非 IPA 请求保持不变。

## 安全

- 真实 Token 不包含在公开源码中。它仅作为本地模块参数使用，但不是专门的密码保险库；不要分享包含该参数的配置、截图或抓包记录。
- Token 只用于固定的 `api.github.com` API 端点；不使用响应中提供的任意 URL，也不向下载域名注入 Token。
- 模块脚本引用固定 Git 提交，便于审查；升级模块时应审查参数和脚本变动。
- MITM 会解密匹配主机上的 HTTPS 流量。请只在可信设备启用，使用后可关闭模块。不要共享含 PAT 或临时签名下载地址的 Surge 请求记录。

## 验证和故障排查

已用模拟 Surge API 验证成功解析、请求隔离、缺失 Token、GitHub 404、重定向拦截、JSON 异常、附件缺失、网络错误及非 GET 请求。

尚未在真实 Surge/iOS 和私有仓库上进行端到端下载验证。实际下载时检查 Surge 日志：应出现 metadata API 和 assets API 请求；最终可能返回 200 或 302，下载器应跟随重定向。若仍失败，检查 Token 权限、MITM、脚本执行和下载器重定向行为，勿分享敏感请求头。

官方文档：

- https://manual.nssurge.com/profile/module.html
- https://manual.nssurge.com/scripting/http-request.html
- https://docs.github.com/en/rest/releases/assets
