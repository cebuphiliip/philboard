/* 필보드 '홍보현황' (12-24, 원장 261224-184·196·197 · 설계 홍보현황_설계_1224.md · 서버 SQL supabase/pb_promo.sql)
   각종현황 묶음 안의 화면. 여섯 칸: 정할 것 / 올라가고 있나 / 채널 숫자 / 네이버 노출 / 예약 연결 / 결과 나오는 날.
   - 자료는 Supabase 표 pb_promo 한 곳. data = 클실장·홍보부장 몫(PC 의 marketing/작업파일/promo.py 가 올림), owner = 사장님 몫([진행][보류][안함]·메모).
   - '어디서 보고 오셨나'는 예약현황(window.PBG)이 이미 받은 손님 자료에서 팀 수만 센다. 손님 이름·금액은 이 화면에 쓰지 않는다.
   - 없는 숫자는 '자료 없음'. 추정해서 채우지 않는다. 기기에 저장하지 않는다. 버튼 이름은 data-pm… */
(function () {
  "use strict";
  var PB = window.PB; if (!PB || !PB.api) return;
  var esc = PB.esc;
  var P = { rows: null, at: 0, loading: false, err: "", busy: false, memo: {} };

  var css = document.createElement("style");
  css.textContent = [
    ".pm-sec{margin-top:18px}.pm-sec>h2{font-size:17px;margin:0 0 8px}",
    ".pm-sec>h2 .pm-n{display:inline-block;width:22px;height:22px;line-height:22px;border-radius:50%;background:var(--navy);color:#fff;font-size:12px;text-align:center;margin-right:6px;vertical-align:1px}",
    ".pm-box{padding:6px 14px}",
    ".pm-li{list-style:none;margin:0;padding:0}.pm-li li{padding:9px 0;border-bottom:1px dotted var(--line);font-size:14px}.pm-li li:last-child{border-bottom:0}",
    ".pm-row{display:flex;align-items:center;gap:8px}.pm-row>.pm-g{flex:1;min-width:0}",
    ".pm-st{flex:none;font-size:12px;font-weight:800;border-radius:999px;padding:2px 9px;white-space:nowrap;background:var(--greenbg);color:var(--green)}",
    ".pm-st.bad{background:var(--red);color:#fff}.pm-st.off{background:#EEF1F7;color:var(--mute)}.pm-st.soon{background:#FFF3D6;color:#8A5A00}",
    ".pm-ask{padding:14px;border:2px solid var(--gold);margin-bottom:10px}.pm-ask h3{margin:0;font-size:16px;line-height:1.4}",
    ".pm-q{margin:8px 0 0;font-size:14px;font-weight:700}",
    ".pm-ans{margin-top:8px;font-size:13px;font-weight:700;color:var(--green)}",
    ".pm-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.pm-btns .btn.on{outline:3px solid var(--gold);outline-offset:1px}",
    ".pm-memo{width:100%;min-height:48px;border:1.5px solid var(--line);border-radius:10px;padding:8px;font-size:14px;margin-top:8px}",
    ".pm-kpi{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}@media (min-width:700px){.pm-kpi{grid-template-columns:repeat(4,minmax(0,1fr))}}",
    ".pm-kpi>div{background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:0}",
    ".pm-kpi small{display:block;font-size:12px;font-weight:700;color:var(--mute)}.pm-kpi b{display:block;font-size:20px;margin:2px 0;overflow-wrap:anywhere}.pm-kpi b.pm-none{font-size:15px;color:var(--mute)}",
    ".pm-kpi .pm-d{font-size:12px;font-weight:700}.pm-up{color:var(--green)}.pm-dn{color:var(--red)}",
    ".pm-bar{display:flex;gap:2px;height:22px;margin:6px 0 8px}.pm-bar i{display:block;min-width:3px}.pm-bar i:first-child{border-radius:4px 0 0 4px}.pm-bar i:last-child{border-radius:0 4px 4px 0}",
    ".pm-c0{background:var(--green)}.pm-c1{background:var(--navy2)}.pm-c2{background:var(--gold)}.pm-c3{background:var(--red)}",
    ".pm-leg{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;font-size:12px}.pm-leg span{display:block}.pm-leg b{display:block;font-size:16px}",
    ".pm-leg em{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px}",
    ".pm-t{width:100%;border-collapse:collapse;font-size:13px}.pm-t th,.pm-t td{border-bottom:1px solid var(--line);padding:7px 4px;text-align:right}.pm-t th{color:var(--mute);font-size:12px}.pm-t th:first-child,.pm-t td:first-child{text-align:left}",
    ".pm-h3{font-size:14px;margin:12px 0 4px}",
    ".pm-day{flex:none;width:74px;font-weight:800;font-size:13px}.pm-day small{display:block;font-weight:700;font-size:12px;color:var(--mute)}"
  ].join("\n");
  document.head.appendChild(css);

  /* ---------- 날짜 ---------- */
  function tdy() { return new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10); } // 필리핀 오늘
  function isD(d) { return /^\d{4}-\d\d-\d\d$/.test(d || ""); }
  function days(a, b) { return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5); }
  function add(d, n) { return new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10); }
  function md(d) { return isD(d) ? +d.slice(5, 7) + "/" + +d.slice(8, 10) + "(" + "일월화수목금토"[new Date(d + "T00:00:00Z").getUTCDay()] + ")" : d || ""; }
  function phDay(ts) { var t = Date.parse(ts || ""); return isNaN(t) ? "" : new Date(t + 8 * 36e5).toISOString().slice(0, 10); }
  function ago(n) { return n <= 0 ? "오늘" : n + "일 전"; }
  function nf(v) { return typeof v === "number" ? v.toLocaleString("ko-KR") : String(v); }

  /* ---------- 자료 ---------- */
  function load() {
    if (P.loading) return P.loading;
    P.err = "";
    return P.loading = PB.fresh().then(function () { return PB.api("/rest/v1/pb_promo?select=id,data,owner,updated_at", { auth: true }); }).then(function (rows) {
      P.rows = (rows || []).filter(function (r) { return r && r.id && r.data; }).map(function (r) { r.owner = r.owner || {}; return r; });
      P.at = Date.now();
    }, function (e) { P.err = "불러오지 못했습니다: " + (e.message || e); P.at = Date.now(); }).then(function () { P.loading = false; if (!PB.sync.user) P.rows = null; if (PB.state.view === "promo") PB.render(); else PB.badge(); });
  }
  function sum() { var r = rowOf("_sum"); return (r && r.data) || {}; }
  function rowOf(id) { return (P.rows || []).filter(function (r) { return r.id === id; })[0]; }
  function asks() { return (P.rows || []).filter(function (r) { return r.id !== "_sum"; }).sort(function (a, b) { return (a.data.order || 0) - (b.data.order || 0); }); }
  function sec(n, title, body) { return '<div class="pm-sec" data-key="pm-s' + n + '"><h2><span class="pm-n">' + n + "</span>" + title + "</h2>" + body + "</div>"; }
  function none(t) { return '<div class="card pm-box"><p class="note" style="margin:6px 0">' + t + "</p></div>"; }

  /* ---------- 1 정할 것 ---------- */
  function askCard(r) {
    var a = r.data, o = r.owner, v = P.memo[r.id] != null ? P.memo[r.id] : (o.memo || "");
    var btn = function (x, cls) { return '<button class="btn sm ' + cls + (o.answer === x ? " on" : "") + '" aria-pressed="' + (o.answer === x) + '" data-pmans="' + esc(r.id) + "|" + x + '">' + x + "</button>"; };
    return '<div class="card pm-ask" data-key="pm-' + esc(r.id) + '"><h3>' + esc(a.title) + '</h3><p style="margin:6px 0 0;font-size:14px">' + esc(a.why) + "</p>" +
      (a.q ? '<p class="pm-q">' + esc(a.q) + "</p>" : "") +
      '<p class="note" style="margin:6px 0 0">' + esc([a.id, md(a.at) + " 제안", a.cost, a.judge ? "결과 확인 " + md(a.judge) : ""].filter(Boolean).join(" · ")) + "</p>" +
      (o.answer ? '<div class="pm-ans">사장님 답: ' + esc(o.answer) + (o.ans_at ? " · " + esc(md(phDay(o.ans_at))) : "") + " — 다음 날 아침 클실장이 받아 옮깁니다</div>" : "") +
      '<div class="pm-btns">' + btn("진행", "") + btn("보류", "ghost") + btn("안함", "danger") + "</div>" +
      '<textarea class="pm-memo" data-pmmemobox="' + esc(r.id) + '" placeholder="조건이 있으면 적어 주세요">' + esc(v) + '</textarea><div class="pm-btns" style="margin-top:6px"><button class="btn sm ghost" data-pmmemo="' + esc(r.id) + '">메모 저장</button>' + (o.memo_at ? '<span class="note" style="align-self:center">' + esc(md(phDay(o.memo_at))) + " 저장</span>" : "") + "</div></div>";
  }
  function box1() {
    var l = asks(), left = l.filter(function (r) { return !r.owner.answer; }).length;
    return sec(1, "사장님이 정할 것" + (left ? " " + left + "개" : ""), l.length ? l.map(askCard).join("") : none("<b>✅ 지금 정하실 것이 없습니다</b>"));
  }

  /* ---------- 2 올라가고 있나 ---------- */
  function promState(p, td) { // 지난 일수는 화면을 여는 날 기준으로 다시 센다(promise_watch.py 와 같은 기준: 지난 일수 ≥ 기준이면 멈춤)
    if (p.stop) return ["off", "그만", ""];
    if (!isD(p.last)) return ["bad", "멈춤", "올린 기록 없음"];
    var g = days(p.last, td);
    return g >= p.max ? ["bad", "멈춤", ""] : ["", "정상", ""];
  }
  function sebState(s, td) {
    var l = (s.slots || []).slice(-1)[0]; if (!l) return null;
    if (!l.posted) return days(l.date, td) > 0 ? ["bad", "늦음"] : ["", "준비 중"];
    return isD(s.next) && days(s.next, td) > 0 ? ["bad", "늦음"] : ["", "정상"];
  }
  function box2(S, td) {
    var ps = S.promises || [], sb = S.sebaek || {}, st = sebState(sb, td), last = (sb.slots || []).slice(-1)[0], bad = 0;
    var li = ps.map(function (p) {
      var x = promState(p, td); if (x[0] === "bad") bad++;
      return { b: x[0] === "bad" ? 0 : 1, h: '<li class="pm-row"><div class="pm-g"><b>' + esc(p.name) + '</b><div class="note">' + (x[2] || (isD(p.last) ? "마지막 " + esc(md(p.last)) + " · " + ago(days(p.last, td)) : "")) + (p.stop ? "" : " · " + esc(p.max) + "일 안에 한 번") + '</div></div><span class="pm-st ' + x[0] + '">' + x[1] + "</span></li>" };
    });
    if (st) { if (st[0] === "bad") bad++; li.push({ b: st[0] === "bad" ? 0 : 1, h: '<li class="pm-row"><div class="pm-g"><b>세백 유료 홍보 글(9일마다)</b><div class="note">' + (last.posted ? "마지막 " + esc(md(last.posted)) + " · 다음 " + esc(md(sb.next)) : esc(md(last.date)) + " 회차 준비") + '</div></div><span class="pm-st ' + st[0] + '">' + st[1] + "</span></li>" }); }
    li.sort(function (a, b) { return a.b - b.b; });
    return sec(2, "빠짐없이 올라가고 있나" + (li.length ? (bad ? ' <span class="pm-st bad">멈춤·늦음 ' + bad + "</span>" : ' <span class="pm-st">모두 정상</span>') : ""), li.length ? '<div class="card pm-box"><ul class="pm-li">' + li.map(function (x) { return x.h; }).join("") + "</ul></div>" : none("자료 없음"));
  }

  /* ---------- 3 채널 숫자 ---------- */
  function box3(S) {
    var cs = S.channels || [];
    if (!cs.length) return sec(3, "채널별 숫자", none("자료 없음"));
    return sec(3, "채널별 숫자", '<div class="pm-kpi">' + cs.map(function (c) {
      var p = c.points || [], n = p[p.length - 1], b = p[p.length - 2];
      if (!n) return "<div><small>" + esc(c.name) + '</small><b class="pm-none">자료 없음</b><span class="note">아직 잰 적 없음</span></div>';
      var d = "";
      if (!b) d = '<span class="note">지난번 자료 없음</span>';
      else if (typeof n.v === "number" && typeof b.v === "number") { var x = n.v - b.v; d = '<span class="pm-d ' + (x > 0 ? "pm-up" : x < 0 ? "pm-dn" : "") + '">' + (x > 0 ? "▲ " + nf(x) : x < 0 ? "▼ " + nf(-x) : "변화 없음") + '</span> <span class="note">' + esc(md(b.d)) + "보다</span>"; }
      else d = '<span class="note">' + esc(md(b.d)) + " " + esc(b.v) + "</span>";
      return "<div><small>" + esc(c.name) + "</small><b>" + esc(nf(n.v)) + (c.unit ? '<span style="font-size:13px">' + esc(c.unit) + "</span>" : "") + "</b>" + d + '<div class="note">' + esc(md(n.d)) + " 기준 · " + esc(n.src) + "</div></div>";
    }).join("") + "</div>");
  }

  /* ---------- 4 네이버 노출 ---------- */
  var EX = [["top1", "1위"], ["r30", "2~30위"], ["low", "밀림"], ["none", "안 보임"]];
  function box4(S) {
    var e = S.expo || {}, ks = e.kinds || {}, order = ["카페", "블로그"].filter(function (k) { return ks[k]; });
    if (!order.length) return sec(4, "네이버에서 잘 보이나", none("자료 없음"));
    return sec(4, "네이버에서 잘 보이나", '<div class="card" style="padding:12px 14px">' + order.map(function (k, i) {
      var b = ks[k];
      return '<div style="' + (i ? "margin-top:16px" : "") + '"><b>' + esc(k) + " 글 " + nf(b.total) + '편</b><div class="pm-bar" role="img" aria-label="' + esc(k + " " + EX.map(function (x) { return x[1] + " " + b[x[0]] + "편"; }).join(", ")) + '">' +
        EX.map(function (x, j) { return b[x[0]] ? '<i class="pm-c' + j + '" style="flex:' + b[x[0]] + ' 0 0" title="' + x[1] + " " + b[x[0]] + "편 (" + Math.round(b[x[0]] / b.total * 100) + '%)"></i>' : ""; }).join("") + '</div><div class="pm-leg">' +
        EX.map(function (x, j) { return '<span><em class="pm-c' + j + '"></em>' + x[1] + "<b>" + nf(b[x[0]]) + '편</b><span class="note">' + Math.round(b[x[0]] / b.total * 100) + "%</span></span>"; }).join("") + "</div>" + (b.etc ? '<p class="note" style="margin:4px 0 0">그 밖에 걸러짐·못 잰 글 ' + b.etc + "편</p>" : "") + "</div>";
    }).join("") + '<p class="note" style="margin:12px 0 0">' + esc(md(e.at)) + " 측정 · 글 제목을 그대로 검색했을 때의 순위입니다(손님이 치는 짧은 검색어 순위가 아님). 밀림 = 30위 밖</p></div>");
  }

  /* ---------- 5 예약 연결 ---------- */
  function srcCount(td) { // 손님 팀 수만 센다(이름·금액 안 씀). 취소는 뺀다
    var G = window.PBG && window.PBG.G; if (!G || !G.rows) return null;
    var by = {}, all = 0, no = 0;
    G.rows.forEach(function (r) {
      var st = window.PBG.effSt(r, td); if (st === "캔슬") return;
      all++; var s = (r.owner || {}).src; if (!s) { no++; return; }
      by[s] = by[s] || { n: 0, ok: 0 }; by[s].n++; if (st === "확정" || st === "종료") by[s].ok++;
    });
    return { by: by, all: all, no: no };
  }
  function box5(S, td) {
    var sl = ((S.sebaek || {}).slots || []).slice().reverse(), c = srcCount(td), h = '<div class="card" style="padding:12px 14px">';
    h += '<h3 class="pm-h3" style="margin-top:0">세백 회차별 예약</h3>' + (sl.length ? '<table class="pm-t"><tr><th>회차</th><th>올린 날</th><th>예약</th></tr>' + sl.map(function (x) {
      return "<tr><td>" + (x.no ? x.no + "회차" : "시작 글") + "</td><td>" + (x.posted ? esc(md(x.posted)) : "아직") + "</td><td>" + (x.teams == null ? '<span class="note">자료 없음</span>' : "<b>" + nf(x.teams) + "팀</b>" + (x.teams_at ? '<div class="note">' + esc(md(x.teams_at)) + " 기준</div>" : "")) + "</td></tr>";
    }).join("") + "</table>" : '<p class="note">자료 없음</p>');
    h += '<h3 class="pm-h3">손님이 어디서 보고 오셨나</h3>';
    if (!c) h += '<p class="note">' + (window.PBG && window.PBG.G.err ? "예약현황 자료를 불러오지 못했습니다" : "예약현황 자료를 받는 중…") + "</p>";
    else {
      var ks = Object.keys(c.by).sort(function (a, b) { return c.by[b].n - c.by[a].n; });
      h += (ks.length ? '<table class="pm-t" id="pmSrc"><tr><th>어디서</th><th>손님</th><th>그중 예약 확정</th></tr>' + ks.map(function (k) { return "<tr><td>" + esc(k) + "</td><td><b>" + c.by[k].n + "팀</b></td><td>" + c.by[k].ok + "팀</td></tr>"; }).join("") + "</table>" : '<p class="note" style="margin:4px 0">아직 고른 손님이 없습니다.</p>') +
        '<p class="note" id="pmSrcNo" style="margin:8px 0 0">아직 안 고른 손님 ' + c.no + "팀 / 전체 " + c.all + '팀(캔슬 제외). 예약현황에서 손님 카드를 펼쳐 [어디서 보고 오셨나]를 누르면 여기에 더해집니다.</p><button class="btn sm ghost" style="margin-top:8px" data-view="guest">예약현황에서 고르기</button>';
    }
    var cs = S.consult || {}, n = Object.keys(cs).reduce(function (a, k) { return a + cs[k]; }, 0);
    h += '<p class="note" style="margin:10px 0 0">글 번호로 들어온 카톡 상담 기록: ' + (n ? Object.keys(cs).map(function (k) { return esc(k) + " " + cs[k] + "건"; }).join(" · ") : "아직 0건") + "</p>";
    return sec(5, "홍보가 예약으로 이어졌나", h + "</div>");
  }

  /* ---------- 6 결과 나오는 날 ---------- */
  function judges(S) {
    var l = (S.judges || []).slice(), s = ((S.sebaek || {}).slots || []).slice(-1)[0];
    if (s && isD(s.posted)) { l.push({ d: add(s.posted, 2), t: "세백 " + s.no + "회차 글, 제목 검색에 잡히는지", ref: "세백" }, { d: add(s.posted, 7), t: "세백 " + s.no + "회차 글, 7일 순위", ref: "세백" }); }
    asks().forEach(function (r) { if (isD(r.data.judge) && r.owner.answer === "진행") l.push({ d: r.data.judge, t: r.data.title, ref: r.id }); });
    return l.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
  }
  function box6(S, td) {
    var l = judges(S).filter(function (j) { return !(j.ref === "세백" && days(j.d, td) > 3); });
    if (!l.length) return sec(6, "결과 나오는 날", none("자료 없음"));
    return sec(6, "결과 나오는 날", '<div class="card pm-box"><ul class="pm-li">' + l.map(function (j) {
      var n = days(td, j.d);
      return '<li class="pm-row"><span class="pm-day">' + esc(md(j.d)) + "<small>" + (n < 0 ? -n + "일 지남" : n === 0 ? "오늘" : n + "일 남음") + '</small></span><div class="pm-g">' + esc(j.t) + (n < 0 ? '<div class="note" style="color:var(--red);font-weight:700">결과 확인 필요</div>' : "") + "</div></li>";
    }).join("") + "</ul></div>");
  }

  /* ---------- 화면 ---------- */
  function view() {
    var h = "<h1>홍보현황</h1>";
    if (!PB.sync.user) { clear(); return h + '<p class="note">홍보 숫자와 예약 자료라 로그인한 사장님 계정에서만 보입니다.</p>' + PB.syncBox(); }
    if (Date.now() - P.at > 60000) load(); // 실패해도 at 을 남겨 1분 안에는 되풀이해 부르지 않는다
    if (window.PBG && !window.PBG.G.rows && Date.now() - window.PBG.G.at > 60000) window.PBG.load();
    if (!P.rows) return h + (P.err ? '<p class="warn big">' + esc(P.err) + '</p><button class="btn sm" data-pmreload="1">다시 불러오기</button>' : '<div class="empty">홍보현황을 받는 중…</div>');
    var S = sum(), td = tdy(), up = phDay(S.at), old = up ? days(up, td) : 0;
    h += '<div class="row" style="margin:-6px 0 8px"><div class="grow note">' + (up ? esc(md(up)) + " " + new Date(S.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) + " 자료" : "자료 날짜 모름") + '</div><button class="btn sm ghost" data-pmreload="1">새로</button></div>';
    if (P.err) h += '<p class="warn">' + esc(P.err) + "</p>";
    if (old >= 2) h += '<p class="warn">이 자료는 ' + old + "일 전 것입니다. 매일 아침 자동 갱신이 멈췄을 수 있으니 클실장에게 알려 주세요.</p>";
    if (!P.rows.length) return h + '<div class="empty">아직 올라온 홍보 자료가 없습니다.</div>';
    return h + box1() + box2(S, td) + box3(S) + box4(S) + box5(S, td) + box6(S, td);
  }

  /* ---------- 사장님 버튼 → pb_promo_owner ---------- */
  function ownerPut(id, patch, msg) {
    var r = rowOf(id); if (!r || P.busy) return;
    P.busy = true;
    PB.fresh().then(function () { return PB.api("/rest/v1/rpc/pb_promo_owner", { method: "POST", auth: true, body: { p_id: id, p_patch: patch } }); }).then(function (o) {
      r.owner = o && typeof o === "object" ? o : Object.assign(r.owner || {}, patch); P.busy = false; PB.toast(msg); PB.render();
    }, function (e) { P.busy = false; PB.toast("저장하지 못했습니다: " + (e.message || e)); });
  }
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("button"); if (!t || PB.state.view !== "promo") return; var d = t.dataset;
    if (d.pmreload) { load(); if (window.PBG) window.PBG.load(); return PB.render(); }
    if (d.pmans) { var p = d.pmans.split("|"); return ownerPut(p[0], { answer: p[1], ans_at: new Date().toISOString() }, "답을 저장했습니다 — " + p[1]); }
    if (d.pmmemo) {
      var box = Array.prototype.filter.call(document.querySelectorAll("textarea[data-pmmemobox]"), function (x) { return x.dataset.pmmemobox === d.pmmemo; })[0], v = box ? box.value : (P.memo[d.pmmemo] || "");
      return ownerPut(d.pmmemo, { memo: v, memo_at: new Date().toISOString() }, "메모를 저장했습니다");
    }
  });
  document.addEventListener("input", function (ev) { var t = ev.target; if (PB.state.view === "promo" && t.dataset && t.dataset.pmmemobox) P.memo[t.dataset.pmmemobox] = t.value; });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && PB.state.view === "promo" && PB.sync.user && Date.now() - P.at > 60000) load(); });
  function urgent() { return asks().filter(function (r) { return !r.owner.answer; }).length; }
  function clear() { P.rows = null; P.memo = {}; P.at = 0; }
  window.PBP = { view: view, P: P, load: load, urgent: urgent, clear: clear, warm: function () { return P.rows ? null : load(); } };
  PB.hubWarm(); // 세 현황 파일이 다 실린 뒤 메뉴 숫자용 자료를 받기 시작한다(첫 그리기 때는 아직 안 실려 있음)
})();
