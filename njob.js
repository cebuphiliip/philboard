/* 필보드 'N잡현황' (12-14, 원장 261214-82·106 · 서버 SQL supabase/pb_njob.sql)
   사장님 목표: "n잡부장이 지금까지 만들어놓은거 진행중인거 결과가 난거 수익이 잡힌거 등등 내가 월1000만원을 벌수있는걸 n잡부장이 만들고있는상황을 한눈에".
   - 자료는 Supabase 표 pb_njob 한 곳. data = N잡부장·클실장 몫(PC 의 클로드작업아이디어/작업파일/njob.py 가 현황.json 을 올림),
     owner = 사장님 몫(제안 건 [오케이][보류][안함]·메모). 다음 날 아침 N잡부장이 njob.py pull 로 받아 대장·필투두에 옮긴다.
   - 로그인한 사장님 계정(내부 자료 권한)만 읽힌다(RLS). 기기에 저장하지 않는다 — 화면을 열 때마다 서버에서 받는다.
   - app.js 와는 window.PB(api·fresh·toast·render·esc·syncBox·state·sync) 와 VIEWS.njob 한 줄로만 이어진다. 버튼 이름은 data-nj… */
(function () {
  "use strict";
  var PB = window.PB; if (!PB || !PB.api) return;
  var esc = PB.esc;
  var N = { rows: null, at: 0, loading: false, err: "", busy: false, memo: {}, mon: "", showDrop: false };
  var FL = [["views", "노출"], ["clicks", "클릭"], ["inquiries", "문의"], ["orders", "주문"], ["sales_krw", "매출"]];
  var STCLS = { "제안": "n0", "승인(준비 중)": "n1", "운영 중(수익 전)": "n2", "수익 발생": "n3", "보류": "n4", "안함": "n4" };

  var css = document.createElement("style");
  css.textContent = [
    ".nj-goal{background:var(--navy);color:#fff;border-radius:var(--r);padding:16px;margin-top:4px}",
    ".nj-goal small{color:var(--gold2);font-weight:700;font-size:12px;letter-spacing:.02em}",
    ".nj-goal .nj-big{font-size:26px;font-weight:800;margin:2px 0}",
    ".nj-bar{height:12px;background:rgba(255,255,255,.16);border-radius:999px;overflow:hidden;margin:8px 0 6px}",
    ".nj-bar i{display:block;height:100%;background:var(--gold);border-radius:999px;min-width:3px}",
    ".nj-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px}",
    ".nj-kpis div{background:rgba(255,255,255,.08);border-radius:10px;padding:6px 4px;text-align:center}",
    ".nj-kpis b{display:block;font-size:19px}.nj-kpis span{font-size:11px;color:#C9D0E0}",
    ".nj-sec{margin-top:16px}.nj-sec>h2{font-size:17px;margin:0 0 8px}",
    ".nj-fun{width:100%;border-collapse:collapse;font-size:13px;table-layout:fixed}",
    ".nj-fun th,.nj-fun td{border-bottom:1px solid var(--line);padding:7px 3px;text-align:center}",
    ".nj-fun th{font-size:12px;color:var(--mute);font-weight:700}",
    ".nj-fun td:first-child,.nj-fun th:first-child{text-align:left;width:26%}",
    ".nj-fun td.nj-stop{background:#FBEDEA;color:var(--red);font-weight:800}",
    ".nj-fun td.nj-na{color:#BBB}",
    ".nj-st{display:inline-block;font-size:12px;font-weight:800;border-radius:999px;padding:2px 9px;white-space:nowrap}",
    ".nj-st.n0{background:#F1E8FB;color:#6A3FA0}.nj-st.n1{background:#FFF3D6;color:#8A5A00}.nj-st.n2{background:#E6EEFB;color:var(--navy2)}.nj-st.n3{background:var(--greenbg);color:var(--green)}.nj-st.n4{background:#EEF1F7;color:var(--mute)}",
    ".nj-card{padding:14px}.nj-card h3{margin:0;font-size:17px}",
    ".nj-no{font-size:12px;font-weight:800;color:var(--gold);margin-right:4px}",
    ".nj-ch{border-top:1px dashed var(--line);margin-top:8px;padding-top:8px;font-size:13px}",
    ".nj-ch .nj-nums{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:3px}",
    ".nj-ch .nj-nums span b{font-size:15px}",
    ".nj-dd{font-weight:800;color:var(--red);font-size:13px;white-space:nowrap}",
    ".nj-meta{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;font-size:13px;margin-top:8px}",
    ".nj-meta dt{color:var(--mute)}.nj-meta dd{margin:0}",
    ".nj-ask{border:2px solid #D9C6F2;background:#FBF8FF}",
    ".nj-ans{margin-top:8px;font-size:13px;font-weight:700;color:#6A3FA0}",
    ".nj-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}",
    ".nj-btns .btn.on{outline:3px solid var(--gold);outline-offset:1px}",
    ".nj-memo{width:100%;min-height:52px;border:1.5px solid var(--line);border-radius:10px;padding:8px;font-size:14px;margin-top:8px}",
    ".nj-todo li{padding:6px 0;border-bottom:1px dotted var(--line);font-size:14px}",
    ".nj-todo{list-style:none;margin:0;padding:0}",
    ".nj-min{display:inline-block;font-size:11px;font-weight:800;background:#FFF0A3;color:#8A6D00;border-radius:6px;padding:1px 6px;margin-right:6px}",
    ".nj-cal{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:8px}",
    ".nj-cal th{font-size:12px;color:var(--mute);padding:4px 0}",
    ".nj-cal td{border:1px solid var(--line);vertical-align:top;height:56px;padding:2px;font-size:11px;background:#fff;text-align:left}",
    ".nj-cal td.nj-out{background:#F7F5F0;color:#BBB}.nj-cal td.nj-today{outline:2px solid var(--gold);outline-offset:-2px}",
    ".nj-cal .nj-dn{font-weight:800;font-size:12px}",
    ".nj-cal .nj-ev{display:block;border-radius:5px;margin-top:2px;padding:1px 2px;font-size:10.5px;line-height:1.15;font-weight:700;background:#FBEDEA;color:var(--red);word-break:break-all}",
    ".nj-cal .nj-ev.op{background:#E6EEFB;color:var(--navy2)}",
    ".nj-mon{width:100%;border-collapse:collapse;font-size:13px}",
    ".nj-mon th,.nj-mon td{border-bottom:1px solid var(--line);padding:6px 4px;text-align:right}",
    ".nj-mon th:first-child,.nj-mon td:first-child,.nj-mon td:last-child,.nj-mon th:last-child{text-align:left}"
  ].join("\n");
  document.head.appendChild(css);

  /* ---------- 날짜·숫자 ---------- */
  function tdy() { return new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10); } // 필리핀 오늘
  function isD(d) { return /^\d{4}-\d\d-\d\d$/.test(d || ""); }
  function days(a, b) { return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5); }
  var WD = "일월화수목금토";
  function md(d) { if (!isD(d)) return d || ""; return +d.slice(5, 7) + "/" + +d.slice(8, 10) + "(" + WD[new Date(d + "T00:00:00Z").getUTCDay()] + ")"; }
  function won(n) {
    if (n == null) return "–"; n = +n || 0;
    if (n >= 1e8) return (Math.round(n / 1e7) / 10) + "억원";
    if (n >= 1e4) return (Math.round(n / 1e3) / 10).toLocaleString("ko-KR") + "만원";
    return n.toLocaleString("ko-KR") + "원";
  }
  function num(v) { return v == null ? null : +v || 0; }

  /* ---------- 자료 ---------- */
  function load() {
    if (N.loading) return N.loading;
    N.err = "";
    return N.loading = PB.fresh().then(function () { return PB.api("/rest/v1/pb_njob?select=id,data,owner,updated_at", { auth: true }); }).then(function (rows) {
      N.rows = (rows || []).filter(function (r) { return r && r.id && r.data; }).map(function (r) { r.owner = r.owner || {}; return r; });
      N.at = Date.now();
    }, function (e) { N.err = "불러오지 못했습니다: " + (e.message || e); N.at = Date.now(); }).then(function () { N.loading = false; if (!PB.sync.user) N.rows = null; if (PB.state.view === "njob") PB.render(); else PB.badge(); });
  }
  function parts() {
    var sum = {}, jobs = [];
    (N.rows || []).forEach(function (r) { if (r.id === "_sum") sum = r.data || {}; else jobs.push(r); });
    jobs.sort(function (a, b) { return (a.data.order == null ? 999 : a.data.order) - (b.data.order == null ? 999 : b.data.order) || a.id.localeCompare(b.id); });
    return { sum: sum, jobs: jobs };
  }
  function rowOf(id) { return (N.rows || []).filter(function (r) { return r.id === id; })[0]; }
  function chans(jobs) { var out = []; jobs.forEach(function (r) { (r.data.channels || []).forEach(function (c) { out.push({ r: r, c: c }); }); }); return out; }
  function nextJudge(j, td) {
    var ds = (j.channels || []).map(function (c) { return c.judge; }).filter(function (d) { return isD(d) && d >= td; }).sort();
    return ds[0] || "";
  }

  /* ---------- ① 목표 ---------- */
  function goalBox(sum, jobs, td) {
    var g = sum.goal || {}, target = +g.month_krw || 10000000, mon = td.slice(0, 7), ms = sum.months || [];
    var cur = ms.filter(function (m) { return m.m === mon; })[0] || {}, curS = +cur.sales_krw || 0;
    var total = ms.reduce(function (a, m) { return a + (+m.sales_krw || 0); }, 0);
    var cnt = function (f) { return jobs.filter(function (r) { return f(r.data.status); }).length; };
    var pct = Math.min(100, curS / target * 100);
    var by = g.by || "2027-12", left = (+by.slice(0, 4) - +mon.slice(0, 4)) * 12 + (+by.slice(5, 7) - +mon.slice(5, 7));
    return '<div class="nj-goal"><small>목표 · ' + esc(g.text || "월 1,000만원") + "</small>" +
      '<div class="nj-big">' + (+mon.slice(5, 7)) + "월 " + esc(won(curS)) + ' <span style="font-size:15px;color:#C9D0E0">/ ' + esc(won(target)) + "</span></div>" +
      '<div class="nj-bar"><i style="width:' + pct.toFixed(2) + '%"></i></div>' +
      '<div style="font-size:13px;color:#C9D0E0">목표의 ' + (pct < 1 && pct > 0 ? pct.toFixed(2) : Math.round(pct)) + "% · 누적 " + esc(won(total)) + " · " + esc(by.replace("-", "년 ")) + "월까지 " + (left > 0 ? left + "달 남음" : "목표 달") + "</div>" +
      '<div class="nj-kpis"><div><b>' + cnt(function (s) { return s === "수익 발생"; }) + "</b><span>수익 나는 일</span></div><div><b>" + cnt(function (s) { return s === "운영 중(수익 전)"; }) + "</b><span>운영 중</span></div><div><b>" + cnt(function (s) { return s === "승인(준비 중)"; }) + "</b><span>준비 중</span></div><div><b>" + cnt(function (s) { return s === "제안"; }) + "</b><span>답 대기</span></div></div>" +
      (g.plan_note ? '<p style="font-size:12px;color:#C9D0E0;margin:10px 0 0">' + esc(g.plan_note) + "</p>" : "") + "</div>";
  }

  /* ---------- ② 손님 흐름(판매처별 합) ---------- */
  function funnelBox(jobs) {
    var by = {}, order = [];
    chans(jobs).forEach(function (x) {
      var s = x.c.site || "기타", f = x.c.f || {};
      if (!by[s]) { by[s] = { n: 0, at: "", v: {} }; order.push(s); FL.forEach(function (k) { by[s].v[k[0]] = null; }); }
      by[s].n++; if ((f.at || "") > by[s].at) by[s].at = f.at || "";
      FL.forEach(function (k) { var v = num(f[k[0]]); if (v != null) by[s].v[k[0]] = (by[s].v[k[0]] || 0) + v; });
    });
    if (!order.length) return "";
    var h = '<div class="nj-sec"><h2>손님 흐름 — 어디서 막혔나</h2><div class="card" style="padding:10px 12px"><table class="nj-fun"><tr><th>판매처</th>' + FL.map(function (k) { return "<th>" + k[1] + "</th>"; }).join("") + "</tr>";
    order.forEach(function (s) {
      var b = by[s], prev = null;
      h += "<tr><td><b>" + esc(s) + '</b><div class="note">' + b.n + "개" + (b.at ? " · " + esc(md(b.at)) : "") + "</div></td>";
      FL.forEach(function (k) {
        var v = b.v[k[0]], stop = prev != null && prev > 0 && v === 0;
        h += '<td class="' + (v == null ? "nj-na" : stop ? "nj-stop" : "") + '">' + (v == null ? "–" : k[0] === "sales_krw" ? esc(won(v)) : v) + "</td>";
        if (v != null) prev = v;
      });
      h += "</tr>";
    });
    return h + '</table><p class="note" style="margin:8px 0 0">빨간 칸 = 앞 단계는 있는데 여기서 0 — 지금 막힌 곳 · – = 그 판매처가 숫자를 안 보여 줌(크몽은 평가 문구만, KDP는 주문만)</p></div></div>';
  }

  /* ---------- ③ 사장님 할 일 ---------- */
  function todoBox(sum) {
    var t = sum.owner_todo || [];
    if (!t.length) return '<div class="nj-sec"><h2>사장님 손이 필요한 일</h2><div class="card"><b>✅ 지금 없음</b></div></div>';
    var mins = t.reduce(function (a, x) { return a + (+x.min || 0); }, 0);
    return '<div class="nj-sec"><h2>사장님 손이 필요한 일 ' + t.length + "개 · 약 " + mins + '분</h2><div class="card" style="padding:6px 14px"><ul class="nj-todo">' + t.map(function (x) {
      return "<li>" + (x.min ? '<span class="nj-min">' + esc(x.min) + "분</span>" : "") + "<b>" + esc(x.t) + "</b>" + (x.where || x.since ? '<div class="note">' + esc([x.where, x.since ? md(x.since) + "부터" : ""].filter(Boolean).join(" · ")) + "</div>" : "") + "</li>";
    }).join("") + "</ul></div></div>";
  }

  /* ---------- ④ 답 기다리는 제안 ---------- */
  function askCard(r) {
    var j = r.data, o = r.owner || {}, v = N.memo[r.id] != null ? N.memo[r.id] : (o.memo || "");
    var btn = function (a, cls) { return '<button class="btn sm ' + cls + (o.answer === a ? " on" : "") + '" data-njans="' + esc(r.id) + "|" + a + '">' + a + "</button>"; };
    return '<div class="card nj-card nj-ask" data-key="nj-' + esc(r.id) + '"><div><span class="nj-no">' + esc(j.no || r.id) + "</span><h3 style=\"display:inline\">" + esc(j.title) + "</h3></div>" +
      (j.sub ? '<p class="note" style="margin:4px 0 0">' + esc(j.sub) + "</p>" : "") +
      '<dl class="nj-meta">' + (j.owner_time ? "<dt>사장님 시간</dt><dd>" + esc(j.owner_time) + "</dd>" : "") + (j.who ? "<dt>맡는 사람</dt><dd>" + esc(j.who) + "</dd>" : "") + (j.report ? "<dt>자세히</dt><dd>N잡부장 보고 " + esc(j.report) + "</dd>" : "") + "</dl>" +
      (o.answer ? '<div class="nj-ans">사장님 답: ' + esc(o.answer) + (o.ans_at ? " · " + esc(md(String(o.ans_at).slice(0, 10))) : "") + " — N잡부장이 다음 날 아침 대장·필투두에 옮깁니다</div>" : "") +
      '<div class="nj-btns">' + btn("오케이", "") + btn("보류", "ghost") + btn("안함", "danger") + "</div>" +
      '<textarea class="nj-memo" data-njmemobox="' + esc(r.id) + '" placeholder="조건이 있으면 적어 주세요 (예: 항공권만 먼저)">' + esc(v) + '</textarea><div class="nj-btns" style="margin-top:6px"><button class="btn sm ghost" data-njmemo="' + esc(r.id) + '">메모 저장</button>' + (o.memo_at ? '<span class="note" style="align-self:center">' + esc(md(String(o.memo_at).slice(0, 10))) + " 저장</span>" : "") + "</div></div>";
  }

  /* ---------- ⑤ 건별 카드 ---------- */
  function jobCard(r, td) {
    var j = r.data, nj = nextJudge(j, td);
    var h = '<div class="card nj-card" data-key="nj-' + esc(r.id) + '"><div class="row" style="align-items:flex-start;gap:8px"><div class="grow"><span class="nj-no">' + esc(j.no || r.id) + "</span><h3 style=\"display:inline\">" + esc(j.title) + "</h3>" +
      (j.sub ? '<div class="note" style="margin-top:2px">' + esc(j.sub) + "</div>" : "") + '</div><span class="nj-st ' + (STCLS[j.status] || "n2") + '">' + esc(j.status) + "</span></div>";
    h += '<div class="row" style="margin-top:6px;gap:8px;flex-wrap:wrap"><b style="font-size:15px;color:' + ((+j.revenue_30d_krw || 0) > 0 ? "var(--green)" : "var(--navy)") + '">최근 30일 ' + esc(won(+j.revenue_30d_krw || 0)) + "</b>" +
      ((+j.revenue_total_krw || 0) > 0 ? '<span class="note">누적 ' + esc(won(+j.revenue_total_krw)) + "</span>" : "") +
      (j.first_revenue ? '<span class="note">첫 수익 ' + esc(md(j.first_revenue)) + "</span>" : "") +
      (nj ? '<span class="nj-dd">판정 ' + esc(md(nj)) + " D-" + days(td, nj) + "</span>" : "") + "</div>";
    (j.channels || []).forEach(function (c) {
      var f = c.f || {};
      h += '<div class="nj-ch"><b>' + esc(c.site) + "</b> " + esc(c.name || "") + (c.url && /^https:\/\//.test(c.url) ? ' <a href="' + esc(c.url) + '" target="_blank" rel="noopener">열기</a>' : "") +
        '<div class="nj-nums">' + FL.map(function (k) { var v = num(f[k[0]]); return "<span>" + k[1] + " <b>" + (v == null ? "–" : k[0] === "sales_krw" ? esc(won(v)) : v) + "</b></span>"; }).join("") + "</div>" +
        '<div class="note">' + esc([f.at ? md(f.at) + " 화면 기준" : "", c.open ? md(c.open) + " 공개" : "", c.judge ? "30일 판정 " + md(c.judge) : ""].filter(Boolean).join(" · ")) + "</div>" +
        (f.note ? '<div class="note">' + esc(f.note) + "</div>" : "") + "</div>";
    });
    h += '<dl class="nj-meta">' + (j.next ? "<dt>다음 한 걸음</dt><dd><b>" + esc(j.next) + "</b></dd>" : "") + (j.owner_time ? "<dt>사장님 시간</dt><dd>" + esc(j.owner_time) + "</dd>" : "") + (j.who ? "<dt>맡는 사람</dt><dd>" + esc(j.who) + "</dd>" : "") + (j.since ? "<dt>시작</dt><dd>" + esc(md(j.since)) + "</dd>" : "") + "</dl></div>";
    return h;
  }

  /* ---------- ⑥ 판정 달력 ---------- */
  function events(jobs) {
    var ev = {};
    chans(jobs).forEach(function (x) {
      var no = x.r.data.no || x.r.id, nm = no + " " + (x.c.site || "");
      if (isD(x.c.judge)) (ev[x.c.judge] = ev[x.c.judge] || []).push({ t: nm, s: no, k: "j" });
      if (isD(x.c.open)) (ev[x.c.open] = ev[x.c.open] || []).push({ t: nm, s: no, k: "op" });
    });
    return ev;
  }
  function uniq(es) { var seen = {}; return es.filter(function (e) { var k = e.k + e.s; if (seen[k]) return false; seen[k] = 1; return true; }); } // 한 건이 같은 날 두 판매처면 칸엔 번호 한 번만
  function calBox(jobs, td) {
    var ev = events(jobs), keys = Object.keys(ev).sort();
    if (!keys.length) return "";
    var up = keys.filter(function (d) { return d >= td && ev[d].some(function (e) { return e.k === "j"; }); });
    var m = N.mon || (up[0] || td).slice(0, 7); N.shown = m; var y = +m.slice(0, 4), mo = +m.slice(5, 7);
    var first = new Date(Date.UTC(y, mo - 1, 1)), start = new Date(first.getTime() - first.getUTCDay() * 864e5);
    var h = '<div class="nj-sec"><h2>판정 달력</h2><div class="card" style="padding:12px"><div class="row"><button class="btn sm ghost" data-njmon="-1">◀</button><b class="grow" style="text-align:center">' + y + "년 " + mo + '월</b><button class="btn sm ghost" data-njmon="1">▶</button></div><table class="nj-cal"><tr>' + "일월화수목금토".split("").map(function (w) { return "<th>" + w + "</th>"; }).join("") + "</tr>";
    for (var w = 0; w < 6; w++) {
      var d0 = new Date(start.getTime() + w * 7 * 864e5); if (w > 3 && d0.getUTCMonth() !== mo - 1) break;
      h += "<tr>";
      for (var i = 0; i < 7; i++) {
        var dd = new Date(start.getTime() + (w * 7 + i) * 864e5).toISOString().slice(0, 10), out = +dd.slice(5, 7) !== mo;
        h += '<td class="' + (out ? "nj-out" : "") + (dd === td ? " nj-today" : "") + '"><div class="nj-dn">' + +dd.slice(8, 10) + "</div>" + (out ? "" : uniq(ev[dd] || []).map(function (e) { return '<span class="nj-ev' + (e.k === "op" ? " op" : "") + '" title="' + esc(e.t) + '">' + esc(e.s) + "</span>"; }).join("")) + "</td>";
      }
      h += "</tr>";
    }
    h += "</table>";
    if (up.length) h += '<p class="note" style="margin:8px 0 0">다가오는 판정: ' + up.slice(0, 6).map(function (d) { return esc(md(d)) + " D-" + days(td, d) + " " + esc(ev[d].filter(function (e) { return e.k === "j"; }).map(function (e) { return e.t; }).join("·")); }).join(" / ") + "</p>";
    return h + '<p class="note" style="margin:4px 0 0">빨강 = 30일 판정(문의·주문이 없으면 문구·가격을 바꾸는 날) · 파랑 = 공개한 날</p></div></div>';
  }

  /* ---------- ⑦ 월별 결산 ---------- */
  function monthBox(sum) {
    var ms = (sum.months || []).slice().sort(function (a, b) { return b.m.localeCompare(a.m); });
    if (!ms.length) return "";
    return '<div class="nj-sec"><h2>월별 결산</h2><div class="card" style="padding:6px 14px"><ul class="nj-todo nj-mon">' + ms.map(function (m) {
      return '<li><div class="row" style="gap:10px;flex-wrap:wrap"><b>' + esc(m.m.replace("-", "년 ")) + '월</b><span>수익 낸 일 <b>' + (+m.jobs || 0) + "건</b></span><span>매출 <b>" + esc(won(+m.sales_krw || 0)) + "</b></span><span>비용 <b>" + esc(won(+m.cost_krw || 0)) + "</b></span></div>" +
        ((m.owner_time || m.memo) ? '<div class="note">' + esc([m.owner_time ? "사장님 " + m.owner_time : "", m.memo || ""].filter(Boolean).join(" · ")) + "</div>" : "") + "</li>";
    }).join("") + "</ul></div></div>";
  }
  function dropBox(sum, jobs) {
    var d = (sum.dropped || []).concat(jobs.filter(function (r) { return r.data.status === "안함" || r.data.status === "보류"; }).map(function (r) { return { title: (r.data.no || r.id) + " " + r.data.title + " (" + r.data.status + ")", at: "", why: r.data.next || "" }; }));
    if (!d.length) return "";
    return '<div class="nj-sec"><button class="btn sm ghost" data-njdrop="1">' + (N.showDrop ? "▾" : "▸") + " 안함·보류 " + d.length + "개</button>" + (N.showDrop ? '<div class="card" style="margin-top:8px;padding:6px 14px"><ul class="nj-todo">' + d.map(function (x) { return "<li><b>" + esc(x.title) + "</b>" + (x.at || x.why ? '<div class="note">' + esc([x.at ? md(x.at) : "", x.why].filter(Boolean).join(" · ")) + "</div>" : "") + "</li>"; }).join("") + "</ul></div>" : "") + "</div>";
  }

  /* ---------- 화면 ---------- */
  function view() {
    var h = "<h1>N잡현황</h1>";
    if (!PB.sync.user) { N.rows = null; N.memo = {}; return h + '<p class="note">수익·진행 자료라 로그인한 사장님 계정에서만 보입니다.</p>' + PB.syncBox(); }
    if (!N.rows || Date.now() - N.at > 60000) load();
    if (!N.rows) return h + (N.err ? '<p class="warn big">' + esc(N.err) + '</p><button class="btn sm" data-njreload="1">다시 불러오기</button>' : '<div class="empty">N잡 현황을 받는 중…</div>');
    var td = tdy(), p = parts(), sum = p.sum, jobs = p.jobs;
    var asks = jobs.filter(function (r) { return r.data.status === "제안"; });
    var live = jobs.filter(function (r) { return ["제안", "안함", "보류"].indexOf(r.data.status) < 0; });
    live.sort(function (a, b) { var o = { "수익 발생": 0, "운영 중(수익 전)": 1, "승인(준비 중)": 2 }; return (o[a.data.status] || 9) - (o[b.data.status] || 9) || (a.data.order || 0) - (b.data.order || 0); });
    h += '<div class="row" style="margin:-6px 0 8px"><div class="grow note">N잡부장 ' + esc(sum.updated ? md(sum.updated) : "?") + " 갱신 · " + new Date(N.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) + ' 받음</div><button class="btn sm ghost" data-njreload="1">새로</button></div>';
    if (N.err) h += '<p class="warn">' + esc(N.err) + "</p>";
    if (!jobs.length) return h + '<div class="empty">아직 올라온 N잡이 없습니다.</div>';
    h += goalBox(sum, jobs, td) + funnelBox(live) + todoBox(sum);
    if (asks.length) h += '<div class="nj-sec"><h2>답 기다리는 제안 ' + asks.length + '개</h2><div class="list" style="margin-top:0">' + asks.map(askCard).join("") + "</div></div>";
    h += '<div class="nj-sec"><h2>진행 중인 일 ' + live.length + '개</h2><div class="list" style="margin-top:0">' + (live.length ? live.map(function (r) { return jobCard(r, td); }).join("") : '<div class="empty">아직 없습니다.</div>') + "</div></div>";
    h += calBox(live, td) + monthBox(sum) + dropBox(sum, jobs);
    return h + '<p class="note" style="margin:12px 2px 0">숫자는 N잡부장·클실장이 판매자 화면에서 직접 본 것만 넣습니다(매일 아침 08:30). 원본: 클로드작업아이디어/대장.md · 현황.json</p>';
  }

  /* ---------- 사장님 버튼 → pb_njob_owner ---------- */
  function ownerPut(id, patch, msg) {
    var r = rowOf(id); if (!r || N.busy) return;
    N.busy = true;
    PB.fresh().then(function () { return PB.api("/rest/v1/rpc/pb_njob_owner", { method: "POST", auth: true, body: { p_id: id, p_patch: patch } }); }).then(function (o) {
      r.owner = o && typeof o === "object" ? o : Object.assign(r.owner || {}, patch); N.busy = false; PB.toast(msg); PB.render();
    }, function (e) { N.busy = false; PB.toast("저장하지 못했습니다: " + (e.message || e)); });
  }
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("button"); if (!t || PB.state.view !== "njob") return; var d = t.dataset;
    if (d.njreload) { N.at = 0; load(); return PB.render(); }
    if (d.njdrop) { N.showDrop = !N.showDrop; return PB.render(); }
    if (d.njmon) { var m = N.mon || N.shown || tdy().slice(0, 7), y = +m.slice(0, 4), mo = +m.slice(5, 7) + +d.njmon; if (mo < 1) { mo = 12; y--; } if (mo > 12) { mo = 1; y++; } N.mon = y + "-" + ("0" + mo).slice(-2); return PB.render(); }
    if (d.njans) {
      var p = d.njans.split("|"), r = rowOf(p[0]); if (!r) return;
      return ownerPut(p[0], { answer: p[1], ans_at: new Date().toISOString() }, (r.data.no || p[0]) + " → " + p[1]);
    }
    if (d.njmemo) {
      var box = Array.prototype.filter.call(document.querySelectorAll("textarea[data-njmemobox]"), function (x) { return x.dataset.njmemobox === d.njmemo; })[0], v = box ? box.value : (N.memo[d.njmemo] || "");
      return ownerPut(d.njmemo, { memo: v, memo_at: new Date().toISOString() }, "메모를 저장했습니다");
    }
  });
  document.addEventListener("input", function (ev) { var t = ev.target; if (PB.state.view === "njob" && t.dataset && t.dataset.njmemobox) N.memo[t.dataset.njmemobox] = t.value; });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && PB.state.view === "njob" && PB.sync.user && Date.now() - N.at > 60000) load(); });
  function urgent() { return (N.rows || []).filter(function (r) { return r.data.status === "제안" && !(r.owner || {}).answer; }).length; }
  function clear() { N.rows = null; N.memo = {}; N.at = 0; }
  window.PBN = { view: view, N: N, load: load, urgent: urgent, clear: clear, warm: function () { return N.rows ? null : load(); } };
})();
