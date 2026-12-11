// GitHub private Release IPA download helper for Surge.
// v1.1.0 — PAT is supplied only via the local module arguments.
(function () {
  "use strict";

  function fail(status, reason) {
    console.log("[GitHub Release IPA] " + reason);
    $done({response: {
      status: status,
      headers: {"Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store"},
      body: "GitHub Release IPA: " + reason
    }});
  }

  // Match only HTTPS GitHub browser download links. Do not intercept logins.
  var match = /^https:\/\/github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)\/releases\/download\/([^?#]+)\/([^/?#]+\.ipa)(?:\?[^#]*)?$/i.exec($request.url);
  if (!match || $request.method !== "GET") {
    $done({});
    return;
  }

  // The two arguments are entered locally, never committed.
  var args = (typeof $argument === "string" ? $argument : "").split("|");
  var owner = (args[0] || "").trim();
  var token = (args[1] || "").trim();
  // An owner matches all of that account's repositories; '*' opts in to any owner.
  if (args.length !== 2 || !/^(?:[A-Za-z0-9-]+|\*)$/.test(owner) ||
      match[2] === "." || match[2] === ".." ||
      (owner !== "*" && owner.toLowerCase() !== match[1].toLowerCase())) {
    $done({});
    return;
  }
  if (!/^(?:ghp_|github_pat_)[A-Za-z0-9_]{20,255}$/.test(token)) {
    fail(400, "Configure a valid PAT in the module parameters.");
    return;
  }

  var tag, name;
  try {
    tag = decodeURIComponent(match[3]);
    name = decodeURIComponent(match[4]);
    if (!tag || tag === "." || tag === ".." || /[?#\x00-\x1f]/.test(tag) || /[\/\\\x00-\x1f]/.test(name)) {
      throw new Error("invalid path");
    }
  } catch (_) {
    fail(400, "Invalid release tag or filename.");
    return;
  }

  var base = "https://api.github.com/repos/" +
    encodeURIComponent(match[1]) + "/" + encodeURIComponent(match[2]);
  var common = {
    "Authorization": "Bearer " + token,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "Surge-GitHub-Release-IPA/1.1.0"
  };
  var metadataHeaders = Object.assign({}, common, {"Accept": "application/vnd.github+json"});

  // Resolve only metadata in the script. Never buffer the IPA in JavaScript.
  $httpClient.get({
    url: base + "/releases/tags/" + encodeURIComponent(tag),
    headers: metadataHeaders,
    timeout: 15,
    "auto-redirect": false,
    "auto-cookie": false
  }, function (error, response, data) {
    if (error || !response) {
      fail(502, "GitHub metadata request failed.");
      return;
    }
    var status = Number(response.status);
    if (status !== 200) {
      fail([401, 403, 404, 429].indexOf(status) >= 0 ? status : 502,
        "GitHub metadata HTTP " + (Number.isFinite(status) ? status : "unknown") + ".");
      return;
    }
    var release;
    try {
      release = JSON.parse(data);
    } catch (_) {
      fail(502, "Invalid GitHub metadata response.");
      return;
    }
    var assets = release && Array.isArray(release.assets) ? release.assets : [];
    var matches = assets.filter(function (asset) {
      return asset && asset.name === name && Number.isSafeInteger(asset.id) && asset.id > 0;
    });
    if (matches.length !== 1) {
      fail(404, "Matching release asset not found.");
      return;
    }

    // Build the trusted API URL ourselves; never use untrusted asset URLs.
    // Fresh headers avoid forwarding browser cookies or unrelated credentials.
    var headers = Object.assign({}, common, {
      "Host": "api.github.com",
      "Accept": "application/octet-stream"
    });
    var original = $request.headers || {};
    Object.keys(original).forEach(function (key) {
      if (key.toLowerCase() === "range" && typeof original[key] === "string" &&
          /^bytes=\d*-\d*$/.test(original[key])) {
        headers.Range = original[key];
      }
    });

    // Surge forwards the request directly and the client handles GitHub's 200/302.
    // The client never receives the injected Authorization header.
    console.log("[GitHub Release IPA] Resolved asset; forwarding to GitHub API.");
    $done({url: base + "/releases/assets/" + matches[0].id, headers: headers});
  });
})();
