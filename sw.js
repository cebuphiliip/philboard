/* 필보드 서비스 워커 — 항상 최신 파일을 먼저 받고(수정하면 바로 반영), 인터넷이 안 될 때만 저장해 둔 화면을 보여 준다 */
var CACHE = "philboard-v1";
/* 안드로이드 '공유하기' → 필보드(Web Share Target, 원장 261205-184).
   폰 공유 메뉴에서 보낸 파일은 manifest.json share_target 대로 POST ./share-target 으로 온다. GitHub Pages 는 POST 를 못 받으니 여기서 가로챈다.
   파일은 잠깐 보관함(SHARE)에 두고 ./?share=1 로 넘긴다 — app.js(takeShare)가 로그인을 확인한 뒤 [답장] 📎첨부에 넣고 보관함을 바로 지운다.
   로그인 전이면 읽지 않고 바로 지운다. 10분 넘은 보관본도 쓰지 않고 지운다. 손님 개인정보라 서버·장부 어디에도 보내거나 남기지 않는다. */
var SHARE = "philboard-share", SHARE_MAX = 40 * 1024 * 1024;
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
function takeShare(req) {
  var back = new URL("./?share=1", self.registration.scope).href;
  return req.formData().then(function (fd) {
    var files = fd.getAll("files").filter(function (f) { return f && typeof f !== "string" && f.size > 0; }), sum = 0, keep = [], over = [];
    files.forEach(function (f) { if (sum + f.size > SHARE_MAX) over.push(f.name || "파일"); else { sum += f.size; keep.push(f); } });
    var text = ["title", "text", "url"].map(function (k) { var v = fd.get(k); return typeof v === "string" ? v.trim() : ""; }).filter(Boolean).join("\n");
    var meta = { t: Date.now(), files: keep.map(function (f, i) { return { i: i, name: f.name || "공유파일" + (i + 1), type: f.type || "" }; }), over: over, text: keep.length ? "" : text };
    return caches.delete(SHARE).then(function () { return caches.open(SHARE); }).then(function (c) {
      var base = new URL("__share__/", self.registration.scope).href;
      return Promise.all(keep.map(function (f, i) { return c.put(base + "f" + i, new Response(f, { headers: { "Content-Type": f.type || "application/octet-stream" } })); }))
        .then(function () { return c.put(base + "meta", new Response(JSON.stringify(meta), { headers: { "Content-Type": "application/json" } })); });
    });
  }).then(function () { return Response.redirect(back, 303); }, function () { return caches.delete(SHARE).then(function () { return Response.redirect(back.replace("share=1", "share=fail"), 303); }); });
}
self.addEventListener("fetch", function (e) {
  var u0 = new URL(e.request.url);
  if (e.request.method === "POST" && u0.origin === location.origin && /\/share-target\/?$/.test(u0.pathname)) return e.respondWith(takeShare(e.request));
  if (e.request.method !== "GET" || u0.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: "no-store" }).then(function (res) {
      if (!res.ok) return res; // 오류 응답(404 등)은 저장하지 않는다
      var copy = res.clone(), u = new URL(e.request.url), base = u.origin + u.pathname;
      caches.open(CACHE).then(function (c) {
        /* 같은 파일의 옛 배포본(?v=옛번호)은 지운다 — 배포할 때마다 캐시가 쌓이지 않게 (감사 PB-D-31) */
        c.keys().then(function (ks) { ks.forEach(function (k) { var ku = new URL(k.url); if (ku.origin + ku.pathname === base && k.url !== e.request.url) c.delete(k); }); });
        c.put(e.request, copy);
      });
      return res;
    }).catch(function () { return caches.match(e.request); })
  );
});
