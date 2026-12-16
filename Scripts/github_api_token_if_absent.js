// github_api_token_if_absent.js
// Only add PAT when the request does not already carry credentials.
(function () {
  "use strict";

  function unchanged() {
    $done({});
  }

  function getHeader(headers, wanted) {
    var lower = wanted.toLowerCase();
    var keys = Object.keys(headers || {});
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].toLowerCase() === lower) {
        return headers[keys[i]];
      }
    }
    return "";
  }

  var token = (typeof $argument === "string" ? $argument : "").trim();

  if (!/^(?:ghp_|github_pat_)[A-Za-z0-9_]{20,255}$/.test(token)) {
    console.log("[GitHub API Token] Missing or invalid PAT; request unchanged.");
    unchanged();
    return;
  }

  // 防御性检查，避免未来误配 pattern 后注入到其他域名。
  if (!/^https:\/\/api\.github\.com(?:[/?]|$)/i.test($request.url || "")) {
    unchanged();
    return;
  }

  var original = $request.headers || {};

  // 1. 已经认证的请求完全不动，避免覆盖 GitHub App 或其他客户端的 Token。
  var authorization = getHeader(original, "Authorization");
  if (typeof authorization === "string" && authorization.trim()) {
    unchanged();
    return;
  }

  // 2. 官方 GitHub Mobile 整体跳过，避免影响未登录/登录过程中的边缘请求。
  var userAgent = String(getHeader(original, "User-Agent") || "");
  var apolloClient = String(getHeader(original, "Apollographql-Client-Name") || "");
  var clientIdentity = (userAgent + " " + apolloClient).toLowerCase();

  if (clientIdentity.indexOf("com.github.stormbreaker.prod") !== -1 ||
      clientIdentity.indexOf("com.github.android") !== -1 ||
      clientIdentity.indexOf("githubmobile") !== -1) {
    unchanged();
    return;
  }

  // $done({headers}) 会完整替换请求头，所以必须复制原始请求头。
  var headers = {};
  Object.keys(original).forEach(function (key) {
    // 如果原本存在空的 authorization，则移除后统一替换成有效 Token。
    if (key.toLowerCase() !== "authorization") {
      headers[key] = original[key];
    }
  });

  headers.Authorization = "Bearer " + token;

  console.log("[GitHub API Token] Added PAT to an unauthenticated api.github.com request.");
  $done({ headers: headers });
})();
