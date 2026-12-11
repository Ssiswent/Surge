// Read-only private Release browser fallback for Surge (v1.2.0).
// Replaces only matching GitHub 404 pages after an authorized API lookup.
(function () {
  "use strict";

  function pass() { $done({}); }
  if ($request.method !== "GET" || Number($response.status) !== 404) {
    pass();
    return;
  }
  var args = (typeof $argument === "string" ? $argument : "").split("|");
  var owner = (args[0] || "").trim();
  var token = (args[1] || "").trim();
  if (args.length !== 3 || args[2].trim().toLowerCase() !== "true" ||
      !/^(?:[A-Za-z0-9-]+|\*)$/.test(owner) ||
      !/^(?:ghp_|github_pat_)[A-Za-z0-9_]{20,255}$/.test(token)) {
    pass();
    return;
  }

  var m = /^https:\/\/github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)\/releases(?:\/(latest|tag\/([^?#]+?)))?\/?(?:\?([^#]*))?$/i.exec($request.url);
  if (!m || m[2] === "." || m[2] === ".." ||
      (owner !== "*" && owner.toLowerCase() !== m[1].toLowerCase())) {
    pass();
    return;
  }

  function header(headers, field) {
    headers = headers || {};
    var key = Object.keys(headers).find(function (k) { return k.toLowerCase() === field; });
    return key ? String(headers[key]) : "";
  }
  var accept = header($request.headers, "accept");
  if (accept && !/text\/html|application\/xhtml\+xml|\*\/\*/i.test(accept)) {
    pass();
    return;
  }
  var mode = !m[3] ? "list" : (m[3].toLowerCase() === "latest" ? "latest" : "tag");
  var page = 1, tag = "";
  try {
    if (mode === "tag") {
      tag = decodeURIComponent(m[4]);
      if (!tag || tag === "." || tag === ".." || /[?#\x00-\x1f]/.test(tag)) throw new Error();
    }
    if (mode === "list" && m[5]) {
      var p = /(?:^|&)page=(\d+)(?:&|$)/.exec(m[5]);
      if (p) page = Number(p[1]);
      if (!Number.isSafeInteger(page) || page < 1 || page > 10000) throw new Error();
    }
  } catch (_) {
    pass();
    return;
  }

  var repo = m[1] + "/" + m[2];
  var path = "/" + encodeURIComponent(m[1]) + "/" + encodeURIComponent(m[2]) + "/releases";
  var base = "https://api.github.com/repos" + path;
  var api = mode === "list" ? base + "?per_page=10&page=" + page :
    mode === "latest" ? base + "/latest" : base + "/tags/" + encodeURIComponent(tag);

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }
  function size(bytes) {
    if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) return "";
    return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : (bytes / 1024).toFixed(1) + " KB";
  }
  function safeTag(value) {
    return typeof value === "string" && value !== "." && value !== ".." && value.length > 0 && !/[?#\x00-\x1f]/.test(value);
  }
  function assetHTML(asset, releaseTag, draft) {
    if (!asset || typeof asset.name !== "string") return "";
    var name = asset.name;
    var label = esc(name);
    var info = esc(size(asset.size));
    if (!draft && safeTag(releaseTag) && /\.ipa$/i.test(name) && !/[\/\\\x00-\x1f]/.test(name)) {
      var href = path + "/download/" + encodeURIComponent(releaseTag) + "/" + encodeURIComponent(name);
      return '<li><a class="download" href="' + esc(href) + '">' + label + '</a><small>' + info + '</small></li>';
    }
    return '<li><span>' + label + '</span><small>' + info + ' · 暂不支持直接下载</small></li>';
  }
  function card(r) {
    if (!r || typeof r !== "object" || !safeTag(r.tag_name)) return "";
    var name = esc(r.name || r.tag_name);
    var detail = path + "/tag/" + encodeURIComponent(r.tag_name);
    var title = mode === "list" && !r.draft ? '<a href="' + esc(detail) + '">' + name + '</a>' : name;
    var date = esc(String(r.published_at || r.created_at || "").slice(0, 10));
    var notes = typeof r.body === "string" ? r.body : "";
    var truncated = notes.length > 16000;
    notes = notes.slice(0, 16000);
    var assets = Array.isArray(r.assets) ? r.assets : [];
    return '<article><h2>' + title + '</h2><p class="meta">' + esc(r.tag_name) + ' · ' + date +
      (r.prerelease ? " · 预发布" : "") + (r.draft ? " · 草稿" : "") + '</p>' +
      (notes ? '<details' + (mode !== "list" ? ' open' : '') + '><summary>版本说明</summary><pre>' + esc(notes) +
      (truncated ? "\n…（已截断）" : "") + '</pre></details>' : "") +
      '<h3>附件 (' + assets.length + ')</h3><ul>' +
      (assets.map(function (a) { return assetHTML(a, r.tag_name, r.draft); }).join("") || '<li>无附件</li>') +
      '</ul></article>';
  }
  function render(releases, hasNext) {
    var nav = '<a href="' + esc(path) + '">所有版本</a> <a href="' + esc(path + "/latest") + '">最新正式版</a>';
    var paging = mode === "list" ? '<nav>' +
      (page > 1 ? '<a href="' + esc(path + "?page=" + (page - 1)) + '">上一页</a>' : "") +
      '<span>第 ' + page + ' 页</span>' +
      (hasNext && page < 10000 ? '<a href="' + esc(path + "?page=" + (page + 1)) + '">下一页</a>' : "") +
      '</nav>' : "";
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + esc(repo) + ' · Release Reader</title><style>' +
      'html{color-scheme:light dark}*{box-sizing:border-box}body{font:16px -apple-system,BlinkMacSystemFont,system-ui,sans-serif;margin:0;background:#f3f5f9;color:#172033}main{max-width:820px;margin:auto;padding:24px 16px 48px}header{padding:8px 0 22px}h1{font-size:25px;overflow-wrap:anywhere;margin:10px 0}h2{font-size:20px;margin:0 0 8px;overflow-wrap:anywhere}h3{font-size:14px;margin:20px 0 8px}small,.meta,footer{color:#526079;font-size:13px}.label{background:#e1ebff;color:#204ba7;font-size:12px;padding:5px 9px;border-radius:6px;display:inline-block}a{color:#2156b9;text-decoration:none}a:hover{text-decoration:underline}nav{display:flex;gap:16px;flex-wrap:wrap;align-items:center;margin:12px 0}article{background:#fff;border:1px solid #d8deeb;border-radius:14px;padding:19px;margin:0 0 14px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:14px;line-height:1.6;margin:10px 0 0}summary{cursor:pointer}ul{list-style:none;padding:0;margin:0}li{display:flex;justify-content:space-between;gap:12px;border-top:1px solid #e0e5ed;padding:12px 0;overflow-wrap:anywhere}li a,li span{min-width:0}li small{flex-shrink:0;max-width:40%;text-align:right}.download{font-weight:600}footer{margin-top:24px}' +
      '@media(prefers-color-scheme:dark){body{background:#101722;color:#e7ecf7}article{background:#192332;border-color:#34445b}li{border-color:#34445b}small,.meta,footer{color:#a9b7cb}a{color:#8ab4ff}.label{background:#253c62;color:#c1d7ff}}' +
      '</style></head><body><main><header><span class="label">Surge · 私有 Release 只读视图</span><h1>' + esc(repo) +
      '</h1><p class="meta">数据来自已授权的 GitHub API，并非 GitHub 登录会话</p><nav>' + nav + '</nav></header>' +
      (releases.map(card).join("") || '<article>此页没有 Release。</article>') + paging +
      '<footer>仅 IPA 附件支持自动认证下载。此页面不包含 Token、不执行脚本。</footer></main></body></html>';
  }

  // This request is scoped to GitHub's API, with no automatic redirect or cookies.
  $httpClient.get({
    url: api,
    headers: {"Authorization":"Bearer " + token,"Accept":"application/vnd.github+json",
      "X-GitHub-Api-Version":"2022-11-28","User-Agent":"Surge-GitHub-Release-Reader/1.2.0"},
    timeout: 15,
    "auto-redirect": false,
    "auto-cookie": false
  }, function (error, response, data) {
    if (error || !response || Number(response.status) !== 200) {
      console.log("[GitHub Release Reader] API unavailable; keeping original 404.");
      pass();
      return;
    }
    try {
      var decoded = JSON.parse(data);
      var releases = mode === "list" ? decoded : [decoded];
      if (!Array.isArray(releases) || releases.some(function (r) { return !r || !safeTag(r.tag_name); })) throw new Error();
      var html = render(releases, /rel\s*=\s*"next"/i.test(header(response.headers, "link")));
      console.log("[GitHub Release Reader] Authorized fallback rendered.");
      $done({status: 200, headers: {
        "Content-Type":"text/html; charset=utf-8",
        "Cache-Control":"private, no-store, max-age=0",
        "Pragma":"no-cache",
        "Referrer-Policy":"no-referrer",
        "X-Content-Type-Options":"nosniff",
        "X-Frame-Options":"DENY",
        "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
      }, body:html});
    } catch (_) {
      pass();
    }
  });
})();
