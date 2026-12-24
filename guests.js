/* 필보드 '예약현황' — 손님 현황판 (12-14, 원장 261214-76·77·78·79 · 설계 twowings/philboard/예약현황_설계_1214.md)
   사장님 목표: "딱 이것만 보면 이 손님의 모든 상황, 특히 금액·예약 진행을 바로 알 수 있게".
   - 자료는 Supabase 표 pb_guests 한 곳. data = 클실장 몫(PC 의 estimate/작업파일/guest.py 가 올림), owner = 사장님 몫(이 화면의 버튼·메모).
   - 로그인한 사장님 계정(내부 자료 권한)만 읽힌다(RLS). 기기에 저장하지 않는다(바우처 목록과 같게) — 화면을 열 때마다 서버에서 받는다.
   - 상태 4칸: 견적진행중 / 확정(입금) / 캔슬(사장님이 정한 것만) / 종료(확정 + 마지막 일정 날짜가 지나면 자동). guest.py eff_status 와 같은 규칙.
   - app.js 와는 window.PB(api·fresh·toast·render·esc·syncBox·go·sync) 와 VIEWS.guest 한 줄로만 이어진다. 버튼 이름은 모두 data-g… 로 app.js 와 겹치지 않게. */
(function () {
  "use strict";
  var PB = window.PB; if (!PB || !PB.api) return;
  var esc = PB.esc, ASK_DAYS = 5, HI_DAYS = 3;
  var STEPS = ["견적", "손님OK", "입금", "업체전달", "업체확정", "안내"];
  var STATS = ["전체", "견적진행중", "확정", "종료", "캔슬"];
  var G = { rows: null, at: 0, loading: false, err: "", q: "", st: "전체", mode: "list", open: {}, mon: "", memo: {}, busy: false };

  var css = document.createElement("style");
  css.textContent = [
    ".gx-miss{background:#FBEDEA;border:1.5px solid #EBCFC9;border-radius:var(--r);padding:12px 14px;margin-top:10px}",
    ".gx-miss h2{color:var(--red);margin:0 0 6px;font-size:16px}",
    ".gx-miss .gx-mrow{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 0;border-top:1px dashed #EBCFC9;font-size:14px}",
    ".gx-miss .gx-mrow:first-of-type{border-top:0}",
    ".gx-tag{display:inline-block;font-size:11px;font-weight:800;border-radius:6px;padding:2px 7px;color:#fff;background:var(--red)}",
    ".gx-tag.t2{background:#C77700}.gx-tag.t3{background:var(--navy2)}.gx-tag.t4{background:#7A4FB5}.gx-tag.t5{background:#0F7B5F}",
    ".gx-name{border:0;background:none;padding:0;font-weight:800;color:var(--navy);text-decoration:underline;font-size:14px}",
    ".gx-st{display:inline-block;font-size:12px;font-weight:800;border-radius:999px;padding:2px 9px}",
    ".gx-st.s1{background:#FFF3D6;color:#8A5A00}.gx-st.s2{background:var(--greenbg);color:var(--green)}.gx-st.s3{background:#EEF1F7;color:var(--mute)}.gx-st.s4{background:#F2E1DD;color:var(--red);text-decoration:line-through}",
    ".gx-card{padding:14px}.gx-card.gx-dim{opacity:.72}",
    ".gx-hd{display:flex;gap:10px;align-items:flex-start;width:100%;background:none;border:0;padding:0;text-align:left;color:inherit}",
    ".gx-hd .gx-nm{font-size:18px;font-weight:800}",
    ".gx-dd{font-weight:800;color:var(--red);font-size:14px}",
    ".gx-money{display:flex;gap:8px;margin-top:8px}",
    ".gx-money div{flex:1;background:var(--cream);border-radius:12px;padding:8px 10px}",
    ".gx-money small{display:block;font-size:12px;color:var(--mute);font-weight:700}",
    ".gx-money b{font-size:19px;color:var(--navy)}",
    ".gx-sec{margin-top:12px;border-top:1px solid var(--line);padding-top:10px}",
    ".gx-sec h3{font-size:15px;margin:0 0 6px}",
    ".gx-hi{background:#FFF7C2;border-radius:10px;padding:8px;margin-left:-8px;margin-right:-8px}",
    ".gx-upd{white-space:nowrap;display:inline-block;font-size:11px;font-weight:800;color:#8A6D00;background:#FFF0A3;border-radius:6px;padding:1px 6px;margin-left:4px}",
    ".gx-steps{width:100%;border-collapse:collapse;font-size:13px}",
    ".gx-steps th,.gx-steps td{border:1px solid var(--line);padding:4px 3px;text-align:center}",
    ".gx-steps td:first-child,.gx-steps th:first-child{text-align:left;padding-left:6px}",
    ".gx-ok{color:var(--green);font-weight:800}.gx-no{color:var(--red);font-weight:800;background:#FBEDEA}.gx-na{color:#BBB}",
    ".gx-hist{max-height:220px;overflow:auto;font-size:13px;margin:0;padding-left:0;list-style:none}",
    ".gx-hist li{padding:3px 0;border-bottom:1px dotted var(--line)}",
    ".gx-hist b{color:var(--mute);font-weight:700;margin-right:6px}",
    ".gx-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}",
    ".gx-cal{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:8px}",
    ".gx-cal th{font-size:12px;color:var(--mute);padding:4px 0}",
    ".gx-cal td{border:1px solid var(--line);vertical-align:top;height:64px;padding:2px;font-size:11px;background:#fff}",
    ".gx-cal td.gx-out{background:#F7F5F0;color:#BBB}.gx-cal td.gx-today{outline:2px solid var(--gold);outline-offset:-2px}",
    ".gx-cal .gx-dn{font-weight:800;font-size:12px}",
    ".gx-cal button{display:block;width:100%;border:0;border-radius:5px;margin-top:2px;padding:1px 2px;font-size:10.5px;line-height:1.15;font-weight:700;text-align:left;word-break:break-all;overflow:hidden;max-height:2.4em}",
    ".gx-cal button.gx-start{border-left:3px solid currentColor}",
    ".gx-cal .s1{background:#FFF3D6;color:#8A5A00}.gx-cal .s2{background:var(--greenbg);color:var(--green)}.gx-cal .s3{background:#EEF1F7;color:var(--mute)}.gx-cal .s4{background:#F2E1DD;color:var(--red)}",
    ".gx-memo{width:100%;min-height:60px;border:1.5px solid var(--line);border-radius:10px;padding:8px;font-size:14px}"
  ].join("\n");
  document.head.appendChild(css);

  /* ---------- 날짜·상태(guest.py 와 같은 규칙) ---------- */
  function tdy() { return new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10); } // 필리핀 오늘
  function isD(d) { return /^\d{4}-\d\d-\d\d$/.test(d || ""); }
  function days(a, b) { return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5); }
  function addD(d, n) { return new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10); }
  var WD = "일월화수목금토";
  function md(d) { if (!isD(d)) return d || ""; return +d.slice(5, 7) + "/" + +d.slice(8, 10) + "(" + WD[new Date(d + "T00:00:00Z").getUTCDay()] + ")"; }
  function effSt(r, td) {
    var c = r.data || {}, o = r.owner || {}, st = c.status || "견적진행중";
    if (o.status && (o.st_at || "") > (c.st_at || "")) st = o.status;
    if (st === "확정") { var end = c.last || c.first; if (isD(end) && end < td) return "종료"; }
    return st;
  }
  function lastAct(r) {
    var c = r.data || {}, o = r.owner || {}, ds = [c.last_contact || ""];
    (c.history || []).forEach(function (h) { ds.push(h.d || ""); });
    ds.push((o.alive_at || "").slice(0, 10), (o.st_at || "").slice(0, 10));
    ds = ds.filter(isD).sort();
    return ds.length ? ds[ds.length - 1] : (c.created || "");
  }
  var SCLS = { "견적진행중": "s1", "확정": "s2", "종료": "s3", "캔슬": "s4" };
  function stBadge(st) { return '<span class="gx-st ' + (SCLS[st] || "s1") + '">' + esc(st === "확정" ? "확정(입금)" : st) + "</span>"; }
  function dday(c, td, st) {
    if (!isD(c.first)) return "날짜미정";
    var n = days(td, c.first), end = isD(c.last) ? c.last : c.first;
    if (n > 0) return "D-" + n;
    if (n === 0) return "오늘 시작";
    if (td <= end && st !== "캔슬") return "여행 중";
    return md(c.first) + " 지남";
  }
  function itemsOf(c) { var it = (c.items || []).map(function (x) { return x.name; }).filter(Boolean); return it.length ? it : (c.kinds || []); }
  function needAsk(r, td) { if (r.st !== "견적진행중") return false; var la = lastAct(r); return !la || days(la, td) >= ASK_DAYS; }

  /* ---------- 놓치면 안 되는 것 ---------- */
  function misses(rows, td) {
    var out = [];
    rows.forEach(function (r) {
      var c = r.data || {}, st = r.st, it = c.items || [], m = c.money || {};
      if (st === "캔슬" || st === "종료") return;
      var n = isD(c.first) ? days(td, c.first) : null;
      if (n != null && n >= 0 && n <= 7) out.push({ r: r, k: 1, t: "이번 주 출발", d: (n === 0 ? "오늘" : "D-" + n + " " + md(c.first)) + (st === "견적진행중" ? " · 아직 견적진행중" : "") });
      if (st === "견적진행중" && it.some(function (x) { var s = x.steps || {}; return s["손님OK"] && !s["입금"]; })) out.push({ r: r, k: 2, t: "입금 대기", d: (m.now_pay ? "지금 낼 돈 " + m.now_pay : "손님 OK, 입금 전") });
      if (st === "확정") {
        var nd = it.filter(function (x) { var s = x.steps || {}; return !s["업체전달"] || !s["업체확정"]; }).map(function (x) { return x.name; });
        if (nd.length) out.push({ r: r, k: 3, t: "업체 미전달·미확정", d: nd.join(", ") });
        if (m.later_pay && n != null && n >= 0 && n <= 14) out.push({ r: r, k: 4, t: "잔금 남음", d: "나중에 낼 돈 " + m.later_pay + (m.due && m.due[0] && m.due[0].when ? " · " + m.due[0].when : "") });
      }
      if (needAsk(r, td)) { var la = lastAct(r); out.push({ r: r, k: 5, t: "확인 필요", d: "마지막 소식 " + (la ? md(la) + " (" + days(la, td) + "일 전)" : "모름") + " — 진행중인가요? 캔슬인가요?", ask: true }); }
    });
    return out.sort(function (a, b) { return a.k - b.k || (a.r.data.first || "9").localeCompare(b.r.data.first || "9"); });
  }
  function missBox(rows, td) {
    var ms = misses(rows, td);
    if (!ms.length) return '<div class="card" style="margin-top:10px"><b>✅ 놓치면 안 되는 것 없음</b><p class="note" style="margin:4px 0 0">이번 주 출발·입금 대기·업체 미전달·잔금·확인 필요 손님이 없습니다.</p></div>';
    return '<div class="gx-miss" data-key="gx-miss"><h2>🔴 놓치면 안 되는 것 ' + ms.length + "건</h2>" + ms.map(function (x) {
      var c = x.r.data;
      return '<div class="gx-mrow"><span class="gx-tag t' + x.k + '">' + esc(x.t) + '</span><button class="gx-name" data-gjump="' + esc(c.id) + '">' + esc(c.name || "(이름 없음)") + "</button><span>" + esc(x.d) + "</span>" +
        (x.ask ? '<span style="margin-left:auto;display:flex;gap:6px"><button class="btn sm" data-galive="' + esc(c.id) + '">진행중</button><button class="btn sm danger" data-gset="' + esc(c.id) + '|캔슬">캔슬</button></span>' : "") + "</div>";
    }).join("") + "</div>";
  }

  /* ---------- 카드 ---------- */
  function recent(c, prefixes, td) {
    var best = "";
    Object.keys(c.chg || {}).forEach(function (k) { if (prefixes.some(function (p) { return k === p || k.indexOf(p + ".") === 0; })) { var d = c.chg[k]; if (isD(d) && days(d, td) <= HI_DAYS && d > best) best = d; } });
    return best;
  }
  function sec(c, td, icon, title, prefixes, body) {
    var hi = recent(c, prefixes, td);
    return '<div class="gx-sec' + (hi ? " gx-hi" : "") + '"><h3>' + icon + " " + title + (hi ? '<span class="gx-upd">' + md(hi) + " 클실장 갱신</span>" : "") + "</h3>" + body + "</div>";
  }
  function moneySec(c, td) {
    var m = c.money || {}, h = "";
    var line = function (k, v) { return v ? '<div class="row"><span class="note" style="min-width:84px">' + k + "</span><b>" + esc(v) + "</b></div>" : ""; };
    h += line("총액", m.total) + line("환율", m.rate);
    if ((m.paid || []).length) h += '<div class="note" style="margin-top:6px">받은 돈</div><ul class="gx-hist">' + m.paid.map(function (p) { return "<li><b>" + esc(md(p.date)) + "</b>" + esc(p.amt) + (p.what ? " · " + esc(p.what) : "") + "</li>"; }).join("") + "</ul>";
    if ((m.due || []).length) h += '<div class="note" style="margin-top:6px">받을 돈</div><ul class="gx-hist">' + m.due.map(function (p) { return "<li><b>" + esc(p.what || "") + "</b>" + esc(p.amt || "") + (p.when ? " · " + esc(p.when) : "") + (p.where ? " · " + esc(p.where) : "") + "</li>"; }).join("") + "</ul>";
    if (m.note) h += '<p class="note" style="margin:6px 0 0">' + esc(m.note) + "</p>";
    return h || '<p class="note" style="margin:0">아직 금액이 안 들어갔습니다(견적 폴더를 읽으면 클실장이 채웁니다).</p>';
  }
  function stepsSec(c, st) {
    var it = c.items || [];
    if (!it.length) return '<p class="note" style="margin:0">상품 없음</p>';
    var must = st === "확정" || st === "종료"; // 확정 손님은 빠진 칸을 빨갛게
    return '<div class="scroll"><table class="gx-steps"><tr><th>상품</th>' + STEPS.map(function (s) { return "<th>" + s + "</th>"; }).join("") + "</tr>" + it.map(function (x) {
      var s = x.steps || {}, sub = [x.date ? md(x.date) : "", x.time || "", x.price || ""].filter(Boolean).join(" · ");
      return "<tr><td><b>" + esc(x.name) + "</b>" + (sub ? '<div class="note">' + esc(sub) + "</div>" : "") + (x.note ? '<div class="note">' + esc(x.note) + "</div>" : "") + "</td>" + STEPS.map(function (k) { return s[k] ? '<td class="gx-ok">✓</td>' : must ? '<td class="gx-no">✗</td>' : '<td class="gx-na">–</td>'; }).join("") + "</tr>";
    }).join("") + "</table></div>";
  }
  function srcSec(c) {
    var s = c.source || {};
    if (!s.via && !s.first_msg && !s.date) return '<p class="note" style="margin:0">아직 모름</p>';
    return '<div><b>' + esc(s.via || "경로 모름") + "</b>" + (s.date ? ' <span class="note">' + esc(md(s.date)) + "</span>" : "") + (s.ref ? ' <span class="note">' + esc(s.ref) + "</span>" : "") + "</div>" + (s.first_msg ? '<p class="note" style="margin:4px 0 0">“' + esc(s.first_msg) + "”</p>" : "");
  }
  /* '어디서 보고 오셨나'(12-24, 원장 261224-196) — 사장님 몫 owner.src·src_at 에 저장, 홍보현황 5번 칸에 합산. 같은 버튼을 다시 누르면 지움 */
  var SEEN = ["카페", "블로그", "인스타", "쇼츠", "세백", "카톡 채널", "지인", "모름"];
  function seenSec(r) {
    var v = (r.owner || {}).src || "";
    return '<div class="note" style="margin-top:8px"><b>어디서 보고 오셨나</b>' + (v ? " · " + esc(v) : " · 아직 안 고름") + '</div><div class="gx-btns" style="margin-top:6px">' + SEEN.map(function (s) { return '<button class="btn sm ' + (v === s ? "" : "ghost") + '" aria-pressed="' + (v === s) + '" data-gsrc="' + esc(r.data.id) + "|" + s + '">' + s + "</button>"; }).join("") + "</div>";
  }
  function histSec(c) {
    var h = (c.history || []).slice().sort(function (a, b) { return (b.d || "").localeCompare(a.d || ""); });
    return h.length ? '<ul class="gx-hist">' + h.map(function (x) { return "<li><b>" + esc(md(x.d)) + "</b>" + esc(x.t) + "</li>"; }).join("") + "</ul>" : '<p class="note" style="margin:0">변경 이력 없음</p>';
  }
  function notesSec(r) {
    var c = r.data, o = r.owner || {}, id = c.id, v = G.memo[id] != null ? G.memo[id] : (o.memo || "");
    return ((c.notes || []).length ? '<ul class="gx-hist">' + c.notes.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") + "</ul>" : "") +
      '<div class="note" style="margin:6px 0 4px">사장님 메모' + (o.memo_at ? " · " + esc(md(String(o.memo_at).slice(0, 10))) + " 저장" : "") + ' (클실장이 다음 날 아침 읽습니다)</div><textarea class="gx-memo" data-gmemobox="' + esc(id) + '" placeholder="예: 2/12 픽업 시간 바뀜, 잔금은 현장에서">' + esc(v) + '</textarea><div class="gx-btns"><button class="btn sm" data-gmemo="' + esc(id) + '">메모 저장</button></div>';
  }
  function linksSec(c) {
    var ls = (c.links || []).filter(function (l) { return l && /^https?:\/\//.test(l.u || ""); });
    return (ls.length ? ls.map(function (l) { return '<a class="btn sm ghost" style="display:inline-block;margin:0 6px 6px 0;text-decoration:none" target="_blank" rel="noopener" href="' + esc(l.u) + '">' + esc(l.t || l.u) + "</a>"; }).join("") : "") +
      (c.folder ? '<p class="note" style="margin:4px 0 0">PC 폴더: 바탕화면\\' + esc(String(c.folder).replace(/\//g, "\\")) + "</p>" : "") || '<p class="note" style="margin:0">없음</p>';
  }
  function card(r, td) {
    var c = r.data, st = r.st, m = c.money || {}, open = !!G.open[c.id], dd = dday(c, td, st), any = recent(c, Object.keys(c.chg || {}), td);
    var la = lastAct(r), sub = [c.biz, c.pax, c.stay, isD(c.first) ? md(c.first) + (isD(c.last) && c.last !== c.first ? "~" + md(c.last) : "") : ""].filter(Boolean).join(" · ");
    var h = '<div class="card gx-card' + (st === "종료" || st === "캔슬" ? " gx-dim" : "") + '" data-key="gc-' + esc(c.id) + '" id="gc-' + esc(c.id) + '">' +
      '<button class="gx-hd" data-gopen="' + esc(c.id) + '"><div style="flex:1;min-width:0"><div><span class="gx-nm">' + esc(c.name || "(이름 없음)") + "</span>" + (c.nick ? ' <span class="note">' + esc(c.nick) + "</span>" : "") + " " + stBadge(st) + (st !== "종료" && st !== "캔슬" ? ' <span class="gx-dd">' + esc(dd) + "</span>" : "") + (any ? '<span class="gx-upd">' + md(any) + " 클실장 갱신</span>" : "") + "</div>" +
      '<div class="note">' + esc(sub) + '</div><div class="note">' + esc(itemsOf(c).join(" · ")) + "</div>" +
      (m.now_pay || m.later_pay ? '<div class="gx-money"><div><small>💰 지금 낼 돈</small><b>' + esc(m.now_pay || "-") + "</b></div><div><small>나중에 낼 돈</small><b>" + esc(m.later_pay || "-") + "</b></div></div>" : m.total ? '<div class="gx-money"><div><small>💰 총 견적</small><b style="font-size:16px">' + esc(m.total) + "</b></div></div>" : "") +
      '</div><span class="note" style="flex:none">' + (open ? "▲" : "▼") + "</span></button>";
    if (open) {
      h += sec(c, td, "💰", "돈", ["money"], moneySec(c, td)) +
        sec(c, td, "✅", "예약 체크", ["items", "kinds"], stepsSec(c, st)) +
        sec(c, td, "📍", "첫 문의", ["source"], srcSec(c) + seenSec(r)) +
        sec(c, td, "🕒", "변경 이력 · 마지막 소식 " + (la ? md(la) : "모름"), ["history", "last_contact"], histSec(c)) +
        sec(c, td, "📝", "특이사항", ["notes"], notesSec(r)) +
        sec(c, td, "🔗", "바로가기", ["links", "folder"], linksSec(c)) +
        '<div class="gx-sec"><h3>상태 바꾸기</h3><div class="gx-btns">' + ["견적진행중", "확정", "캔슬"].map(function (s) { return '<button class="btn sm ' + (st === s ? "" : s === "캔슬" ? "danger" : "ghost") + '" data-gset="' + esc(c.id) + "|" + s + '">' + (s === "확정" ? "확정(입금)" : s) + "</button>"; }).join("") +
        (needAsk(r, td) ? '<button class="btn sm gold" data-galive="' + esc(c.id) + '">아직 진행중</button>' : "") + "</div>" +
        '<p class="note" style="margin:6px 0 0">종료는 확정 손님의 마지막 일정 날짜가 지나면 자동으로 바뀝니다. 캔슬은 사장님이 누른 손님만 캔슬이 됩니다.</p></div>';
    }
    return h + "</div>";
  }

  /* ---------- 달력 ---------- */
  function calView(rows, td) {
    var mon = G.mon || td.slice(0, 7), y = +mon.slice(0, 4), mo = +mon.slice(5, 7), first = mon + "-01";
    var start = addD(first, -new Date(first + "T00:00:00Z").getUTCDay()), nd = rows.filter(function (r) { return !isD(r.data.first); });
    var h = '<div class="card" style="margin-top:10px"><div class="row"><button class="btn sm ghost" data-gmon="-1">◀</button><div class="grow" style="text-align:center"><b>' + y + "년 " + mo + '월</b> <span class="note">왼쪽 줄 = 출발일</span></div><button class="btn sm ghost" data-gmon="1">▶</button></div>' +
      '<table class="gx-cal"><tr>' + WD.split("").map(function (w) { return "<th>" + w + "</th>"; }).join("") + "</tr>";
    for (var w = 0; w < 6; w++) {
      var wk = addD(start, w * 7); if (w > 3 && wk.slice(0, 7) !== mon) break;
      h += "<tr>";
      for (var i = 0; i < 7; i++) {
        var d = addD(start, w * 7 + i), on = rows.filter(function (r) { var c = r.data, a = c.first, b = isD(c.last) && c.last > a ? c.last : a; return isD(a) && d >= a && d <= b; });
        h += '<td class="' + (d.slice(0, 7) !== mon ? "gx-out" : "") + (d === td ? " gx-today" : "") + '"><div class="gx-dn">' + +d.slice(8) + "</div>" + on.map(function (r) { return '<button class="' + (SCLS[r.st] || "s1") + (r.data.first === d ? " gx-start" : "") + '" data-gjump="' + esc(r.data.id) + '" title="' + esc(r.data.name + " " + itemsOf(r.data).join(", ")) + '">' + esc(r.data.name) + "</button>"; }).join("") + "</td>";
      }
      h += "</tr>";
    }
    h += "</table>";
    if (nd.length) h += '<p class="note" style="margin:8px 0 0">날짜 미정 ' + nd.length + "명: " + nd.map(function (r) { return '<button class="gx-name" data-gjump="' + esc(r.data.id) + '">' + esc(r.data.name) + "</button>"; }).join(" · ") + "</p>";
    return h + "</div>";
  }

  /* ---------- 화면 ---------- */
  function load() {
    if (G.loading) return G.loading;
    G.err = "";
    return G.loading = PB.fresh().then(function () { return PB.api("/rest/v1/pb_guests?select=id,data,owner,updated_at", { auth: true }); }).then(function (rows) {
      G.rows = (rows || []).filter(function (r) { return r && r.id && r.data; }).map(function (r) { r.data.id = r.data.id || r.id; r.owner = r.owner || {}; return r; });
      G.at = Date.now();
    }, function (e) { G.err = "불러오지 못했습니다: " + (e.message || e); G.at = Date.now(); }).then(function () { G.loading = false; if (!PB.sync.user) G.rows = null; if (PB.state.view === "guest" || PB.state.view === "promo") PB.render(); else PB.badge(); });
  }
  function match(r, q) {
    var c = r.data, s = c.source || {};
    var blob = [c.name, c.nick, c.phone4, c.first, c.last, c.biz, c.stay, c.folder, s.via, s.ref, itemsOf(c).join(" "), (c.kinds || []).join(" "), r.st].join(" ").toLowerCase();
    return q.split(/\s+/).every(function (w) { return !w || blob.indexOf(w) >= 0 || (/^\d{1,2}[\/.]\d{1,2}$/.test(w) && blob.indexOf("-" + ("0" + w.split(/[\/.]/)[0]).slice(-2) + "-" + ("0" + w.split(/[\/.]/)[1]).slice(-2)) >= 0); });
  }
  var ORDER = { "확정": 0, "견적진행중": 0, "종료": 1, "캔슬": 2 };
  function view() {
    var h = "<h1>예약현황</h1>";
    if (!PB.sync.user) { G.rows = null; G.memo = {}; return h + '<p class="note">손님 금액·예약 진행이 들어 있어 로그인한 사장님 계정에서만 보입니다.</p>' + PB.syncBox(); }
    if (!G.rows || Date.now() - G.at > 60000) load();
    if (!G.rows) return h + (G.err ? '<p class="warn big">' + esc(G.err) + '</p><button class="btn sm" data-greload="1">다시 불러오기</button>' : '<div class="empty">손님 현황을 받는 중…</div>');
    var td = tdy(), all = G.rows.map(function (r) { r.st = effSt(r, td); return r; }), cnt = {};
    all.forEach(function (r) { cnt[r.st] = (cnt[r.st] || 0) + 1; });
    var q = G.q.trim().toLowerCase(), list = all.filter(function (r) { return q ? match(r, q) : (G.st === "전체" || r.st === G.st); });
    list.sort(function (a, b) {
      var oa = ORDER[a.st] || 0, ob = ORDER[b.st] || 0; if (oa !== ob) return oa - ob;
      var fa = a.data.first || "", fb = b.data.first || "";
      if (oa === 0) return (fa || "9999").localeCompare(fb || "9999") || (a.data.name || "").localeCompare(b.data.name || "", "ko");
      return fb.localeCompare(fa);
    });
    h += missBox(all, td);
    h += '<div class="card" style="margin-top:10px"><input class="search" id="gQ" placeholder="찾기: 이름·카톡 닉네임·전화 뒤 4자리·날짜(2/12)·상품" value="' + esc(G.q) + '">' +
      '<div class="chips">' + STATS.map(function (s) { var n = s === "전체" ? all.length : (cnt[s] || 0); return '<button class="chip' + (!q && G.st === s ? " on" : "") + '" data-gst="' + s + '">' + (s === "확정" ? "확정(입금)" : s) + " " + n + "</button>"; }).join("") + "</div>" +
      '<div class="row" style="margin-top:6px"><div class="grow note">' + (q ? "찾기 " + list.length + "명(상태 상관없이)" : list.length + "명") + " · " + new Date(G.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) + ' 받음</div><button class="btn sm ' + (G.mode === "list" ? "" : "ghost") + '" data-gmode="list">목록</button><button class="btn sm ' + (G.mode === "cal" ? "" : "ghost") + '" data-gmode="cal">달력</button><button class="btn sm ghost" data-greload="1">새로</button></div></div>';
    if (G.err) h += '<p class="warn">' + esc(G.err) + "</p>";
    if (G.mode === "cal") h += calView(list, td);
    else h += '<div class="list">' + (list.length ? list.map(function (r) { return card(r, td); }).join("") : '<div class="empty">' + (all.length ? "조건에 맞는 손님이 없습니다." : "아직 올라온 손님이 없습니다.") + "</div>") + "</div>";
    return h + '<p class="note" style="margin:10px 2px 0">견적진행중 = 견적 보냄·답 기다림 · 확정(입금) = 입금 확인 · 종료 = 확정 손님의 일정이 끝남(자동) · 캔슬 = 사장님이 캔슬로 누른 손님. 노란 칸 = 클실장이 최근 ' + HI_DAYS + "일 안에 고친 곳.</p>";
  }

  /* ---------- 사장님 버튼 → pb_guest_owner ---------- */
  function rowOf(id) { return (G.rows || []).filter(function (r) { return r.data.id === id || r.id === id; })[0]; }
  function ownerPut(id, patch, msg) {
    var r = rowOf(id); if (!r || G.busy) return;
    G.busy = true;
    PB.fresh().then(function () { return PB.api("/rest/v1/rpc/pb_guest_owner", { method: "POST", auth: true, body: { p_id: r.id, p_patch: patch } }); }).then(function (o) {
      r.owner = o && typeof o === "object" ? o : Object.assign(r.owner || {}, patch); G.busy = false; PB.toast(msg); PB.render();
    }, function (e) { G.busy = false; PB.toast("저장하지 못했습니다: " + (e.message || e)); });
  }
  function rerenderKeep() { var el = document.getElementById("gQ"), pos = el ? el.selectionStart : 0; PB.render(); el = document.getElementById("gQ"); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) { } } }
  function jump(id) {
    G.mode = "list"; G.open[id] = true;
    var r = rowOf(id); if (r && !(G.q.trim() ? match(r, G.q.trim().toLowerCase()) : (G.st === "전체" || r.st === G.st))) { G.q = ""; G.st = "전체"; }
    PB.render(); var el = document.getElementById("gc-" + id); if (el) el.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("button"); if (!t || PB.state.view !== "guest") return; var d = t.dataset;
    if (d.gst) { G.st = d.gst; G.q = ""; return PB.render(); }
    if (d.gmode) { G.mode = d.gmode; return PB.render(); }
    if (d.greload) { G.at = 0; load(); return PB.render(); }
    if (d.gopen) { G.open[d.gopen] = !G.open[d.gopen]; return PB.render(); }
    if (d.gjump) return jump(d.gjump);
    if (d.gmon) { var m = G.mon || tdy().slice(0, 7), y = +m.slice(0, 4), mo = +m.slice(5, 7) + +d.gmon; if (mo < 1) { mo = 12; y--; } if (mo > 12) { mo = 1; y++; } G.mon = y + "-" + ("0" + mo).slice(-2); return PB.render(); }
    if (d.gset) {
      var p = d.gset.split("|"), r = rowOf(p[0]); if (!r) return;
      if (p[1] === "캔슬" && !confirm("'" + (r.data.name || "") + "' 손님을 캔슬로 바꿀까요? (나중에 [견적진행중]·[확정]으로 되돌릴 수 있습니다)")) return;
      return ownerPut(p[0], { status: p[1], st_at: new Date().toISOString() }, (r.data.name || "") + " → " + p[1]);
    }
    if (d.galive) { var ra = rowOf(d.galive); return ownerPut(d.galive, { alive_at: new Date().toISOString() }, ((ra && ra.data.name) || "") + " — 진행중으로 기록했습니다"); }
    if (d.gsrc) {
      var sp = d.gsrc.split("|"), rs = rowOf(sp[0]); if (!rs) return;
      var nv = (rs.owner || {}).src === sp[1] ? "" : sp[1];
      return ownerPut(sp[0], { src: nv, src_at: new Date().toISOString() }, (rs.data.name || "") + (nv ? " — " + nv + " 보고 오심" : " — 고른 것을 지웠습니다"));
    }
    if (d.gmemo) {
      var box = Array.prototype.filter.call(document.querySelectorAll("textarea[data-gmemobox]"), function (x) { return x.dataset.gmemobox === d.gmemo; })[0], v = box ? box.value : (G.memo[d.gmemo] || "");
      return ownerPut(d.gmemo, { memo: v, memo_at: new Date().toISOString() }, "메모를 저장했습니다");
    }
  });
  document.addEventListener("input", function (ev) {
    var t = ev.target; if (PB.state.view !== "guest") return;
    if (t.dataset && t.dataset.gmemobox) { G.memo[t.dataset.gmemobox] = t.value; return; }
    if (t.id !== "gQ") return;
    G.q = t.value; if (ev.isComposing || ev.inputType === "insertCompositionText") return; // 한글 조합 중에는 다시 그리지 않는다(자모가 떨어짐 — app.js 검색 칸과 같게)
    rerenderKeep();
  });
  document.addEventListener("compositionend", function (ev) { if (ev.target && ev.target.id === "gQ" && PB.state.view === "guest") { G.q = ev.target.value; rerenderKeep(); } });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && PB.state.view === "guest" && PB.sync.user && Date.now() - G.at > 60000) { load(); } });
  function urgent() { if (!G.rows) return 0; var td = tdy(); return misses(G.rows.map(function (r) { r.st = effSt(r, td); return r; }), td).length; }
  function clear() { G.rows = null; G.memo = {}; G.at = 0; }
  window.PBG = { view: view, G: G, effSt: effSt, misses: misses, load: load, urgent: urgent, clear: clear, warm: function () { return G.rows ? null : load(); }, SEEN: SEEN };
})();
