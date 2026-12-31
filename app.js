/* 필보드 — 계산·문안 로직(Calc, Text, Stay)은 화면(View)과 분리해 두었다. 나중에 투윙스 사이트에 그대로 옮길 수 있다. */
(function () {
  "use strict";
  var D = window.PB_DATA, S = D.settings, ST = D.stay, H = window.PB_HOTELS || { date: "", hotels: [] }, B = S.brand;
  /* 내부 자료(넷가·숙소 원가·계좌)가 이미 들어 있으면(이 PC 개발용) 잠금 없음. 공개 주소에서는 로그인 뒤 data/private.enc 를 연다(아래 '내부 자료') */
  var PRIV = { ok: !!(S.accounts && window.PB_HOTELS), loading: false, msg: "" }; PRIV.remote = !PRIV.ok;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var num = function (n) { return Number(n || 0).toLocaleString("ko-KR"); };
  var won = function (n) { return num(n) + "원"; }, peso = function (n) { return num(n) + "페소"; }, usd = function (n) { return num(n) + "달러"; };
  var shopById = function (id) { return id === "villa" ? D.stay.villaShop : D.shops.filter(function (s) { return s.id === id; })[0]; }; // 풀빌라는 업체 목록이 아니라 숙소 화면에서만 쓴다(원장 261130-45)
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var today = function () { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); };

  /* ---------- 저장소 ---------- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem("pb_" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("pb_" + k, JSON.stringify(v)); } catch (e) { } }
  };
  var stayDefault = { tab: "resort", cust: { name: "", contact: "" }, resort: { hotel: "", name: "", checkin: "", nights: 1, adults: 2, kids: 0, kidAges: "", ebn: 0, cur: "PHP", margin: "", picks: [], rows: [] }, villa: { idx: 0, checkin: "", nights: 1, profit: ST.villaProfit, adults: "", kids: "", ages: "", flight: "", lateReq: "", late: "", note: "" }, vtab: "ask", sol: { tier: "promo", key: "in", checkin: "", rooms: 1, nights: 1, addAdult: 0, addKid: 0, addBaby: 0, kidBed: 0, kidBf: 0, bfPax: 0, totalPax: "", flight: "", pax: "", ename: "", t1: "", t2: "", note: "", mIn: "", mDays: 30, mRooms: 1, mPax: 2 }, viv: { key: "in", checkin: "", outDate: "", rooms: 1, adults: 2, kids: 0, bed: "", flight: "", pax: "", ename: "", note: "" } };
  var state = {
    view: "home", shopId: null, q: "", cat: "전체", tab: "ask", libOpen: {}, libQ: "",
    cart: store.get("cart", []), cust: store.get("cust", { name: "", contact: "" }),
    rate: store.get("rate2", S.pesoRate), fx: store.get("fx2", S.usdRate), fxInfo: store.get("fxInfo", { manual: false, mid: 0, date: "" }), bookings: store.get("bookings", []), tomb: store.get("tomb", []), edited: store.get("edited", {}), editedBase: store.get("editedBase", {}), openId: store.get("openId", ""), stayOpenId: store.get("stayOpenId", ""),
    stay: (function () { var d = clone(stayDefault), v = store.get("stay3", {}); Object.keys(d).forEach(function (k) { if (v[k] != null) d[k] = typeof d[k] === "object" ? Object.assign(d[k], v[k]) : v[k]; }); if (!store.get("mig_sol1125", 0)) { if (d.sol.tier === "double" && !d.sol.checkin && !d.sol.ename) d.sol.tier = "promo"; store.set("mig_sol1125", 1); } return d; })(), // 11-25 솔타나 기본 = 프로모(원장 261125-69) — 빈 솔타나 칸만 한 번 바꾼다
    led: { q: "", sort: "new", status: "전체", shop: "전체" }
  };
  function save() { store.set("cart", state.cart); store.set("cust", state.cust); store.set("rate2", state.rate); store.set("fx2", state.fx); store.set("fxInfo", state.fxInfo); store.set("bookings", state.bookings); store.set("tomb", state.tomb); store.set("stay3", state.stay); store.set("edited", state.edited); store.set("editedBase", state.editedBase); store.set("openId", state.openId); store.set("stayOpenId", state.stayOpenId); }
  /* 손으로 고친 글: 칸을 바꿔도 지우지 않고 남긴다. 그 뒤 계산이 바뀌면 '계산이 바뀌었습니다' 표시만 하고, [원래대로]를 눌러야 새 계산 글로 바뀐다(감사 PB-A-10·D-14). 새 견적·불러오기 때만 비운다 */
  function clearEdited(test) { Object.keys(state.edited).forEach(function (k) { if (!test || test(k)) { delete state.edited[k]; delete state.editedBase[k]; } }); }
  /* '어디서 보고 오셨나요?' 줄은 예약폼 전부에서 뺐다(원장 261127-97·105·112) — 손으로 고쳐 저장해 둔 옛 글·장부에서 불러온 글에서도 그 줄을 지운다 */
  function dropWhere(t) { return typeof t === "string" ? t.replace(/^[☝\s]*어디서\s*보고\s*오셨나요[^\n]*(\n|$)/gm, "") : t; }
  Object.keys(state.edited).forEach(function (k) { state.edited[k] = dropWhere(state.edited[k]); });
  var isStayOut = function (k) { return /^(stay_|sol_)/.test(k); };
  function newEntry(id) { var e = { shopId: id, date: "", time: "", start: "", q: {}, ages: "", pickup: "", drop: "", luggage: "", option: "", roster: "", note: "", sitter: "", sitterN: "", paxText: "", depDate: "" }, s = shopById(id); return s && s.rent ? Object.assign(e, rcDefaults()) : s && s.villa ? Object.assign(e, { vName: "", vNights: "1박", vProfit: (+ST.villaProfit || 50) + "달러", vAdults: "", vKids: "", vLate: "", vLateReq: "", vMap: "" }) : e; } // 렌트카 기본값(결제 방식·1대·자동 판정) / 풀빌라 기본값(수익 50달러, 원장 261130-40)
  function kidIn(s, e) { return s.items.some(function (it) { return (e.q[it.key] || 0) > 0 && /아동|키즈|어린이|kid/i.test(it.label + " " + it.key); }); } // 아동 코스·아동권을 담았나(감사 PB-B-20)

  /* ---------- 요금 표기 ---------- */
  var ZERO = function () { return { dep: 0, on: 0, usd: 0, pre: 0 }; };
  function add(t, p, n) { if (!p) return; ["dep", "on", "usd", "pre"].forEach(function (k) { t[k] += (p[k] || 0) * n; }); }
  /* 요금 한 칸을 글로: 예약금 10,000원 + 현장결제 2,700페소 */
  function priceStr(p) {
    if (!p) return "상담 시 안내";
    if (p.txt) return p.txt; // 금액 없는 칸(비원 현장주문 등, 12-05)
    var a = [], onsite = p.on || p.usd;
    if (p.pre) a.push("예약 시 " + usd(p.pre));
    if (p.dep) a.push((onsite ? "예약금 " : "") + won(p.dep));
    if (p.on) a.push((p.allPre ? "예약 시 결제 " : "현장결제 ") + peso(p.on));
    if (p.usd) a.push("현장결제 " + usd(p.usd));
    return a.length ? a.join(" + ") : "무료";
  }
  function onsiteStr(p) { var a = []; if (p.on) a.push(peso(p.on)); if (p.usd) a.push(usd(p.usd)); return a.join(" + "); }
  function nowStr(p) { var a = []; if (p.dep) a.push(won(p.dep)); if (p.pre) a.push(usd(p.pre)); return a.join(" + ") || "0원"; }
  function dateKoPlain(v) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ""); return m ? m[1] + "년 " + (+m[2]) + "월 " + (+m[3]) + "일" : v; }
  function dateKo(v) { if (!v) return ""; var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); if (!m) return v; var d = new Date(+m[1], +m[2] - 1, +m[3]); return m[1] + "년 " + (+m[2]) + "월 " + (+m[3]) + "일(" + "일월화수목금토"[d.getDay()] + ")"; }
  function unitOf(it) { return it.unit || "명"; }
  /* 픽업 없음: 원래 픽업 없는 업체(위오션) 또는 픽업 확인 업체(워프라운지)에서 '불포함'을 고른 경우 — 원장 261204-39 */
  function noPick(shop, e) { return !!(shop.noPickup || (shop.pickupCheck && e && e.pickInc === "불포함")); }
  /* 조사: 받침 있으면 '을', 없으면 '를'(괄호로 끝나는 이름은 괄호 앞 글자 기준) — 손님 글의 '한바다 호핑을(를)' 꼬리 없애기(감사 PB-A-23) */
  function eul(w) { var t = String(w || "").replace(/\([^)]*\)\s*$/, "").trim(), c = t.charCodeAt(t.length - 1); return w + (c >= 0xAC00 && c <= 0xD7A3 ? ((c - 0xAC00) % 28 ? "을" : "를") : "을(를)"); }
  /* 요금 한 칸을 원화로 어림(참고 공식 요금이 스페셜보다 쌀 때 '참고' 줄을 빼려고 — 감사 PB-B-18) */
  function krwOf(p) { return (p.dep || 0) + (p.on || 0) * (+state.rate || S.pesoRate) + ((p.usd || 0) + (p.pre || 0)) * (+state.fx || S.usdRate); }
  /* 숙소 손님 글 이름: TMJ 내부 꼬리 '(MIN. 2N)'·'(ROOM ONLY)'를 떼고, 아는 숙소는 한글 이름(영문) — 감사 PB-D-15. 한글 표기는 카페 글에서 가장 많이 쓴 것 */
  var HOTEL_KO = { "SHANGRILA MACTAN": "샹그릴라 막탄", "JPARK ISLAND RESORT": "제이파크 아일랜드 리조트", "DUSIT THANI": "두짓타니 막탄", "SHERATON MACTAN": "쉐라톤 막탄", "MOVENPICK HOTEL": "뫼벤픽 호텔", "MARIBAGO BLUEWATER": "마리바고 블루워터", "THE REEF": "더리프", "SOLEA MACTAN": "솔레아 막탄", "CEBU WHITE SANDS": "화이트샌즈", "PLANTATION BAY": "플랜테이션 베이", "CRIMSON RESORT & SPA": "크림슨 리조트", "COSTABELLA": "코스타벨라", "TAMBULI RESORT": "탐불리 리조트", "SOTO GRANDE": "소토그란데", "WATERFRONT CEBU": "워터프론트 세부", "WATERFRONT MACTAN": "워터프론트 막탄", "BAI HOTEL": "바이 호텔", "NUSTAR HOTEL": "누스타 호텔", "RADISSON BLU": "래디슨 블루", "ARTERRA": "아테라", "MERCURE": "머큐어", "CUBE 9": "큐브9", "SAVOY HOTEL": "사보이 호텔" };
  function ebKo(l) { var m = [[/^extra person with extra bed$/i, "추가 인원(엑스트라베드 포함)"], [/^extra person$/i, "추가 인원"], [/^extra bed$/i, "엑스트라베드"], [/^extra mattress only$/i, "추가 매트리스"], [/^extra mattress$/i, "추가 매트리스"], [/^extra futon$/i, "추가 요(이불 매트)"], [/^roll ?away bed$/i, "롤어웨이 베드"], [/^sofa bed$/i, "소파 베드"]].filter(function (x) { return x[0].test(String(l).trim()); })[0]; return m ? m[1] : l; }
  function hotelShow(n) {
    var raw = String(n || ""), mm = /\(?\s*MIN\.?\s*(\d+)\s*N\s*\)?/i.exec(raw), en = raw.replace(/\s*\(?\s*MIN\.?\s*\d+\s*N\s*\)?/i, "").replace(/\s*\(ROOM ONLY\)/i, "").trim();
    if (!/^[A-Z0-9 &'().,\-]+$/.test(en)) return { name: raw, min: 0 }; // 사장님이 직접 쓴 이름(한글 등)은 그대로
    var ko = HOTEL_KO[en.toUpperCase()];
    return { name: ko ? ko + " (" + en + ")" : en, min: mm ? +mm[1] : 0 };
  }
  /* 달러 금액을 원화로 안내할 때 붙이는 글 — 환율 칸 값(견적마다 사장님 환율)으로 천 원 단위 올림 */
  function fxKrw(n) { return Math.ceil(n * (+state.fx || S.usdRate) / 1000) * 1000; }
  /* 원장 261120-47(261119-92): 사장님이 견적마다 준 환율로 한화 입금액을 계산해 적는다 — '약'·'입금 당일 현찰 살 때 환율로 다시 안내' 문구는 쓰지 않는다(감사 PB-D-17·A-14·C-16) */
  /* 11-30 원장 261130-38·40: 한화는 무조건 현찰 살 때 환율 — 환율 줄에 그 기준임을 밝혀 적는다('약'·'다시 안내'는 여전히 쓰지 않음) */
  function fxLine(n) { return "→ 원화로 입금하실 경우: " + won(fxKrw(n)) + " (현찰 살 때 환율 1달러 = " + num(+state.fx || S.usdRate) + "원 기준)"; }
  function fxNote() { return " (현찰 살 때 1달러 = " + num(+state.fx || S.usdRate) + "원)"; }
  function fxInput() {
    var f = state.fxInfo, why = f.manual ? "직접 넣은 값(이 환율로 손님 글의 원화 금액을 계산합니다)" : f.mid ? "임시 자동값: " + f.date + " 기준환율 " + num(Math.round(f.mid)) + "원 + " + (Math.round(S.usdSpread * 10000) / 100) + "% — 견적마다 사장님 환율로 바꿔 넣으세요" : "자동 환율을 아직 못 받아 기본값 사용 — 견적마다 사장님 환율로 바꿔 넣으세요";
    return '<div><label>달러 → 원 환산(현찰 살 때 환율, 1달러당 원 — 견적마다 사장님 환율)</label><input id="fx" type="number" value="' + esc(state.fx) + '"><small class="note" style="display:block;margin-top:4px">' + esc(why) + (f.manual ? ' <button class="btn sm ghost" id="fxAuto">자동 환율로</button>' : "") + "</small></div>";
  }
  /* 하루 한 번 기준환율을 받아 임시 기본값(기준환율 × 1.0175)을 채운다. 견적 때는 사장님 환율을 직접 넣는다(원장 261120-47). 직접 넣은 값이 있으면 건드리지 않는다 */
  function fxFetch(force) {
    var f = state.fxInfo; if (!force && f.date === today() && f.mid) return;
    fetch("https://open.er-api.com/v6/latest/USD").then(function (r) { return r.json(); }).then(function (j) {
      var mid = j && j.rates && j.rates.KRW; if (!mid) return;
      f.mid = mid; f.date = today(); if (!f.manual) state.fx = Math.ceil(mid * (1 + S.usdSpread)); save();
      if (state.view === "stay" || state.view === "quote") render();
    }).catch(function () { });
  }
  /* 업체가 손님께 직접 연락하는 곳(vendor_contacts)은 연락처 칸을 늘 보인다(사장님 11-25, 원장 261125-71) */
  function needsContact(shop) { return !!(shop && (shop.needContact || shop.after === "vendor_contacts")); }
  function showContact(shop) { return !!(state.cust.useContact || state.cust.contact || needsContact(shop));}
  /* 수익 표기: 원 + 페소 + 달러 (넷가가 다른 통화면 '− 1,200페소'처럼 뺄 금액으로 나온다) */
  function profitStr(k, p, u) {
    var a = []; [[k, won], [p, peso], [u, usd]].forEach(function (x) { if (x[0]) a.push((x[0] < 0 ? "− " : a.length ? "+ " : "") + x[1](Math.abs(x[0]))); });
    return a.join(" ") || "0원";
  }

  /* ---------- 계산 ---------- */
  var MEMBER_RATE = 0.3; // 카페 회원 혜택 예약금 할인율(원장 261120-108·261125-72)
  var MAX_CART = 5; // 견적에 한 번에 담는 업체 수(12-05 사장님: 3곳 → 5곳, index.html 의 '/5' 와 같이)
  var MEMBER_CAP = 20000; // 12-05 재설계(원장 261205-55): 팀당 할인 상한 2만원 — 견적 한 건(한 팀)의 회원 할인 합계
  var Calc = {
    entry: function (e) {
      if (shopById(e.shopId).rent) return rentEntry(shopById(e.shopId), e); // 렌트카는 차종·시간으로 따로 계산(원장 261128-28)
      if (shopById(e.shopId).villa) return villaEntry(shopById(e.shopId), e); // 풀빌라는 박수·수익·예약금 규칙으로 따로(원장 261130-40)
      var shop = shopById(e.shopId), r = { lines: [], sp: ZERO(), off: ZERO(), net: ZERO(), cost: ZERO(), offKnown: true, noPrice: false, pax: 0, shop: shop };
      /* 골프 라운드(원장 261125-70): 라운드마다 날짜·인원으로 요금 칸을 골라 한 줄씩. 라운드가 없는 옛 기록은 e.q 그대로 */
      var src = isRounds(shop, e) ? e.rounds.map(function (rd, j) { var it = roundItem(shop, rd), n = +rd.pax || 0; return it && n ? { it: it, n: n, rd: j, date: rd.date || "", time: rd.time || "" } : null; }).filter(Boolean)
        : shop.items.map(function (it) { var n = Number(e.q[it.key] || 0); return n ? { it: it, n: n } : null; }).filter(Boolean);
      src.forEach(function (l) {
        var it = l.it, n = l.n;
        r.pax += n; r.lines.push(l);
        if (!it.sp) { r.noPrice = true; r.offKnown = false; return; }
        add(r.sp, it.sp, n);
        /* payFull(오션·오아시스): 손님이 업체에 손님가 전액을 현장결제하고 업체가 커미션을 쌓아 준다 — 업체폼 금액은 손님가, 수익은 메뉴별 넷가로(원장 261125-61·62) */
        add(r.net, shop.commission || shop.payFull ? it.sp : (it.net || { on: it.sp.on, usd: it.sp.usd }), n);
        if (shop.payFull) add(r.cost, it.net || it.sp, n);
        if (it.off) add(r.off, it.off, n); else r.offKnown = false;
      });
      var st = sitterOf(shop, e); // 보모(시터) 추가 — 현장결제에 더하고 업체 몫(수익 0)으로 계산
      if (st) { r.sitter = st; var sp = { on: st.amt }; add(r.sp, sp, st.n); add(r.net, sp, st.n); add(r.off, sp, st.n); add(r.cost, sp, st.n); }
      var cmBase = clone(r.sp); // 커미션 업체는 조건 추가금(업체 몫)을 빼고 수익을 잡는다
      applyRules(shop, e, r);
      r.profitKnown = !shop.noNet;
      var cm = shop.commission || 0;
      var pf = shop.payFull;
      r.profitKrw = !r.profitKnown ? 0 : cm ? Math.round(cmBase.dep * cm) : pf ? cmBase.dep - r.cost.dep : r.sp.dep - r.net.dep;
      r.profitPhp = !r.profitKnown ? 0 : cm ? Math.round(cmBase.on * cm) : pf ? cmBase.on - r.cost.on : r.sp.on - r.net.on;
      r.profitUsd = !r.profitKnown ? 0 : cm ? Math.round(cmBase.usd * cm) : pf ? (cmBase.pre + cmBase.usd) - (r.cost.pre + r.cost.usd) : (r.sp.pre + r.sp.usd) - (r.net.pre + r.net.usd);
      r.prepayKrw = shop.prepayOnsite ? Math.ceil(r.sp.on * state.rate / 1000) * 1000 : 0; // 현장결제분 원화 사전결제(천 원 단위 올림)
      /* 카페 회원 혜택(원장 261125-72): 손님 정보 '카페 회원'을 체크했을 때만, 대상 업체(memberPerk) 한 줄의 예약금 합계 × 30% 에서 천 원 아래 버림.
         예약금이 전부 투윙스 몫인 곳만 대상이라 할인액만큼 수익이 준다. 클럽세부는 예약금만(현장결제분 사전결제는 그대로)
         12-05 재설계(원장 261205-55): 그 업체 줄의 '추가 예약'(처음 상담 때 안 고르고 나중에 더한 협력업체)을 체크한 줄만 — 팀당 상한 2만원은 Calc.cart 에서 */
      r.member = state.cust && state.cust.member && shop.memberPerk && e.addOn ? Math.floor(cmBase.dep * MEMBER_RATE / 1000) * 1000 : 0;
      r.payNow = r.sp.dep - r.member + r.prepayKrw;
      if (r.member && r.profitKnown) r.profitKrw -= r.member;
      return r;
    },
    cart: function () {
      var t = { rows: state.cart.map(Calc.entry), payNow: 0, pre: 0, on: 0, usd: 0, later: 0, profitKrw: 0, profitPhp: 0, profitUsd: 0, member: 0, unknown: [] };
      var left = MEMBER_CAP; // 팀당 회원 할인 상한 2만원(원장 261205-55) — 담은 순서대로 채우고 넘는 만큼은 할인을 되돌린다
      t.rows.forEach(function (r) { if (!r.member) return; var m = Math.min(r.member, left), back = r.member - m; if (back) { r.memberCut = back; r.member = m; r.payNow += back; if (r.profitKnown) r.profitKrw += back; } left -= m; });
      t.rows.forEach(function (r) { t.later += r.later || 0; t.payNow += r.payNow; t.member += r.member; t.pre += r.sp.pre; t.usd += r.sp.usd; t.profitKrw += r.profitKrw; t.profitPhp += r.profitPhp; t.profitUsd += r.profitUsd; if (!r.shop.prepayOnsite && !r.allPrepay) t.on += r.sp.on; if (!r.profitKnown) t.unknown.push(r.shop.name); });
      return t;
    }
  };
  /* ---------- 골프 여러 라운드(사장님 11-25, 원장 261125-70) ----------
     골프 한 건 안에 라운드마다 한 줄 e.rounds = [{date, course, pax, time}]. 요금 칸은 날짜(토·일·공휴일=주말)와 인원(2~3인/4~7인)으로 앱이 고른다.
     라운드가 없는 옛 기록(e.q)은 그대로 계산되고, 견적 화면을 열면 라운드로 옮겨진다(golfNorm) */
  function isRounds(shop, e) { return !!(shop && shop.rounds && e && Array.isArray(e.rounds) && e.rounds.length); }
  function rdFilled(rd) { return !!(rd && (rd.date || rd.course || +rd.pax || rd.time)); }
  function roundItem(shop, rd) {
    if (!rd || !rd.course) return null;
    var px = +rd.pax || 0, di = dayOf(rd.date), band = px >= 4 ? "47" : "23", f = function (k) { return shop.items.filter(function (it) { return it.key === k; })[0]; };
    return f(rd.course + band + (di && di.weekend ? "we" : "wd")) || f(rd.course + band + "wd") || null; // 릴로안은 주중·주말 같은 요금(wd 한 칸)
  }
  function courseName(shop, k) { var g = (shop.rounds || []).filter(function (x) { return x[0] === k; })[0]; return g ? g[1] : ""; }
  function entryDates(e) { var s = shopById(e.shopId); return (isRounds(s, e) ? e.rounds.map(function (x) { return x.date; }) : s && s.villa && e.date ? [e.date, addDays(e.date, Math.max(1, parseInt(e.vNights, 10) || 1))] : [e.date]).filter(Boolean).sort(); } // 풀빌라는 체크인·체크아웃(장부 첫 날·마지막 날)
  function golfNorm(e) {
    var shop = shopById(e.shopId); if (!shop || !shop.rounds) return false;
    var ch = !Array.isArray(e.rounds), rs = ch ? [] : e.rounds, fromQ = [];
    Object.keys(e.q || {}).forEach(function (k) { var n = +e.q[k] || 0, g = n && shop.rounds.filter(function (x) { return k.indexOf(x[0]) === 0; })[0]; if (g) fromQ.push({ date: e.date || "", course: g[0], pax: String(n), time: e.time || "" }); });
    if (fromQ.length) { rs = rs.filter(rdFilled).concat(fromQ); e.q = {}; ch = true; }
    if (!rs.length) { rs.push({ date: e.date || "", course: "", pax: "", time: e.time || "" }); ch = true; }
    e.rounds = rs;
    var d = entryDates(e)[0] || e.date || ""; if (e.date !== d) { e.date = d; ch = true; }
    return ch;
  }
  function roundHead(l) { return (l.rd + 1) + "라운드" + (l.date ? " " + dateKo(l.date).replace(/^\d{4}년 /, "") : ""); }
  /* 보모 추가(라움스파 등 shop.sitter = [[분, 페소], ...]): e.sitter = "60분 · 100페소", e.sitterN = "1명" */
  /* 분이 0인 줄([[0, 700]])은 시간과 상관없이 보모 1명당 금액(암스테르담 영아 전담 — 12-31): e.sitter = "영아 전담 · 700페소" */
  function sitterOpts(shop) { return (shop.sitter || []).map(function (x) { return (x[0] ? x[0] + "분" : "영아 전담") + " · " + num(x[1]) + "페소"; }); }
  function sitterFlat(shop) { return !!shop.sitter && !shop.sitter[0][0]; }
  function sitterMax(shop) { return sitterFlat(shop) ? 5 : 3; }
  function sitterOf(shop, e) {
    if (!shop.sitter || !e.sitter) return null;
    var mn = parseInt(e.sitter, 10) || 0, row = shop.sitter.filter(function (x) { return x[0] === mn; })[0]; if (!row) return null;
    return { min: mn, amt: row[1], n: Math.max(1, parseInt(e.sitterN, 10) || 1) };
  }
  function sitterStr(st) { return st ? "보모 " + (st.min ? st.min + "분 " : "") + st.n + "명" : ""; }
  function pickupTimeShop(shop) { return shop.cat === "마사지" || !!shop.pickupTime; } // 시간 칸 = 픽업 시간인 업체(마사지·에이스크랩)
  /* 업체 전달폼 인원 줄 — 사람 구분(성인·아동 등)만, 코스·상품 이름은 빼고(원장 261130-55·58). 상품 칸이 사람 구분이 아니면(위오션 입장권·로컬페이지 투어) 총 인원만 */
  var PAX_WHO = /^(성인|어른|대인|아동|아이|소아|어린이|유아|영아|청소년|중고생|학생|초등|현장주문)/;
  function paxWho(e, r) {
    var tn = (r.shop.timeItems || []).map(function (t) { return t[0] + " "; });
    var parts = r.lines.map(function (l) { var x = lab(l.it, e).replace(/\(.*\)/, "").trim(); tn.forEach(function (t) { if (x.indexOf(t) === 0) x = x.slice(t.length); }); x = x.replace(/권$/, ""); return { x: x, n: l.n, u: unitOf(l.it) }; });
    return parts.length && parts.every(function (p) { return PAX_WHO.test(p.x); }) ? parts.map(function (p) { return p.x + " " + p.n + p.u; }).join(" + ") : "";
  }
  /* 총인원(원장 261203-11): 사람 수 칸(단위 '명')을 2개 이상 고르면 합계를 붙인다. 골프 라운드·차량(대)·건·시간은 빼고 */
  function paxTotal(shop, e) {
    if (isRounds(shop, e)) return 0;
    var L = shop.items.filter(function (it) { return +e.q[it.key] > 0; });
    if (L.length < 2 || L.some(function (it) { return unitOf(it) !== "명"; })) return 0;
    return L.reduce(function (a, it) { return a + (+e.q[it.key]); }, 0);
  }
  function paxVendor(e, r) { var w = paxWho(e, r), ag = e.ages ? "아동 만 나이: " + e.ages : ""; var tt = w && paxTotal(r.shop, e); return w ? w + (tt ? " (총 " + tt + "명)" : "") + (ag ? " (" + ag + ")" : "") : r.pax + "명" + (ag ? " (" + ag + ")" : ""); }

  /* ---------- 업체별 조건 규칙(감사 P4, 11-24) ----------
     혼자 예약 추가금·불가, 패키지 2인 기준, 나이, 휴무 요일, 골프 주말·공휴일 요금, 할인 시간대, 픽드랍 추가금·무료 조건·불가 지역.
     값은 모두 data/shops.js 의 업체 칸(solo·pair·ageRule·closedDays·weekendRate·discountWindow·timeItems·pickupFee·zones·pick)에만 둔다.
     r.extra = 금액에 더하는 줄(업체 몫 — 수익 0), r.warns = 화면 경고(hard 면 복사 전에 한 번 더 묻는다), r.notes = 손님 견적에 넣는 안내 */
  function lab(it, e) { var l = it.label; if (it.labelFrom && e && e.date) Object.keys(it.labelFrom).sort().forEach(function (d) { if (e.date >= d) l = it.labelFrom[d]; }); return l; }
  function reHit(src, txt) { return !!(src && txt && new RegExp(src, "i").test(txt)); }
  /* 공항픽업 항공 일정(원장 261225-125): 날짜 칸(e.date)=막탄공항 도착 날짜, e.depDate=한국 출발 날짜(비우면 자동).
     자동: 한국→세부 비행 약 4시간 반 - 시차 1시간이라 새벽 4시 전 도착이면 전날 출발, 그 밖은 같은 날 출발. 도착 시간을 모르면 출발일을 짐작하지 않는다 */
  function airMin(t) {
    t = String(t || ""); var m = /(\d{1,2})\s*(?::|시)\s*(\d{1,2}|반)?/.exec(t) || /^\s*(\d{1,2})\s*$/.exec(t); if (!m) return null;
    var h = +m[1], mi = m[2] === "반" ? 30 : +(m[2] || 0);
    if (h === 12 && /오전|새벽|밤|자정|am/i.test(t)) h = 0; else if (h < 12 && (/오후|저녁|pm/i.test(t) || (/밤/.test(t) && h >= 6))) h += 12;
    return h > 23 || mi > 59 ? null : h * 60 + mi;
  }
  function airInfo(e) {
    var op = /\d{1,2}:\d{2}/.exec(e.option || ""), raw = String(e.time || "").trim() || (op ? op[0] : ""), mn = airMin(raw), ok = /^\d{4}-\d{2}-\d{2}$/.test(e.date || ""), prev = ok ? addDays(e.date, -1) : "";
    var dep = e.depDate || (ok && mn != null ? (mn < 240 ? prev : e.date) : ""), tm = mn != null ? (mn < 360 ? "새벽 " : "") + hhmm(mn) : raw;
    return { min: mn, prev: prev, dep: dep, depKo: dateKo(dep), arrKo: [dateKo(e.date), tm].filter(Boolean).join(" "), bad: !!(e.depDate && ok && e.depDate !== e.date && e.depDate !== prev) };
  }
  function airLine(e) { var a = airInfo(e); return a.dep && e.date && a.min != null ? "한국 " + a.depKo.replace(/^\d{4}년 /, "") + " 출발 → 막탄공항 " + a.arrKo.replace(/^\d{4}년 /, "") + " 도착" : ""; }
  function isAirport(t) { t = t || ""; return /공항|airport/i.test(t) && !/공항 ?(인근|근처)/.test(t); }
  function dayOf(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); if (!m) return null;
    var w = new Date(+m[1], +m[2] - 1, +m[3]).getDay(), hol = (S.holidays || {})[iso] || "";
    return { dow: w, hol: hol, weekend: w === 0 || w === 6 || !!hol, unknownHol: !hol && iso > (S.holidaysUntil || "9999") && w > 0 && w < 6 };
  }
  function agesList(e) { return String(e.ages || "").split(/[,，\/·]|\s+(?=\d)|및|와|과/).map(function (x) { var m = /(\d+)\s*(개월|년생|년)?/.exec(x); return m && !m[2] && m[1].length <= 2 ? +m[1] : null; }).filter(function (x) { return x != null; }); }
  function hm(t) { t = String(t || ""); var m = /(\d{1,2})\s*(?::|시)\s*(\d{1,2})?/.exec(t) || /^\s*(\d{1,2})\s*$/.exec(t); if (!m) return null; var h = +m[1], mi = +(m[2] || 0); if (/오후|저녁|밤|pm/i.test(t) && h < 12) h += 12; return h > 24 || mi > 59 ? null : h * 60 + mi; }
  function applyRules(shop, e, r) {
    r.extra = []; r.warns = []; r.notes = [];
    if (!r.pax) return;
    var W = function (t, hard) { if (!r.warns.some(function (w) { return w.t === t; })) r.warns.push({ t: t, hard: !!hard }); };
    var N = function (t) { if (t && r.notes.indexOf(t) < 0) r.notes.push(t); };
    var X = function (label, p, n, unit) { r.extra.push({ label: label, p: p, n: n, unit: unit }); add(r.sp, p, n); add(r.net, p, n); add(r.off, p, n); };
    var main = r.lines.reduce(function (a, l) { return a + (l.it.key === "infant" ? 0 : l.n); }, 0), rdm = isRounds(shop, e);
    /* 날짜·시간 확인(감사 PB-B-14·B-21) — 복사 전 확인창 */
    if (rdm) { // 골프 라운드마다(원장 261125-70): 날짜·골프장·인원(2~7인)·공휴일 목록 밖·같은 날 두 라운드
      var seen = {};
      e.rounds.forEach(function (rd, j) {
        var nm = (j + 1) + "라운드", px = +rd.pax || 0, rdi = dayOf(rd.date);
        if (!rdFilled(rd)) return W(nm + "가 비었습니다 — 날짜·골프장·인원을 넣거나 [이 라운드 빼기]를 누르세요.", true);
        if (!rd.date) W(nm + " 날짜가 비었습니다 — 날짜를 넣어야 주중/주말 요금이 맞습니다.", true);
        else if (rd.date < today()) W(nm + " 날짜(" + rd.date + ")가 오늘보다 앞입니다 — 날짜를 확인하세요.", true);
        if (!rd.course) W(nm + " 골프장을 고르세요.", true);
        if (!px) W(nm + " 인원을 고르세요.", true);
        else if (px < 2 || px > 7) W(nm + " " + px + "명 — 골프 요금은 2~7인만 있습니다(1인·8인 이상은 직접 견적).", true);
        if (rdi && rdi.unknownHol && rd.course) W(nm + " " + mdKo(rd.date) + "이 필리핀 공휴일인지 확인해 주세요(" + (S.holidaysUntil || "") + " 이후 공휴일 목록은 아직 안 넣었습니다). 공휴일이면 주말 요금입니다.", false);
        (String(rd.time || "").match(/\d{1,2}:\d{2}/g) || []).forEach(function (t) { var p = t.split(":"); if (+p[0] > 23 || +p[1] > 59) W(nm + " 티업 '" + t + "'이(가) 맞지 않습니다 — 24시간 표기(예: 07:30)로 고치세요.", true); });
        if (rd.date && seen[rd.date]) W(seen[rd.date] + "와 " + nm + "가 같은 날(" + mdKo(rd.date) + ")입니다 — 27홀 이상은 차량 추가금이 있어 상담 때 안내하세요(원장 261120-79).", false);
        if (rd.date && !seen[rd.date]) seen[rd.date] = nm;
      });
    } else if (!e.date) W("이용 날짜가 비었습니다 — 날짜를 넣어야 요금·휴무일·예약 가능 여부가 맞습니다.", true);
    else if (e.date < today()) W("이용 날짜(" + e.date + ")가 오늘보다 앞입니다 — 날짜를 확인하세요.", true);
    [e.time, e.start].forEach(function (v) { (String(v || "").match(/\d{1,2}:\d{2}/g) || []).forEach(function (hm) { var p = hm.split(":"); if (+p[0] > 23 || +p[1] > 59) W("시간 '" + hm + "'이(가) 맞지 않습니다 — 24시간 표기(예: 19:30)로 고치세요.", true); }); });
    /* 공항: 인원에 맞는 차량(1~3명 이노바, 4명 이노바·밴 둘 다 가능, 5~8명 밴, 9명+ 2대 — 원장 261225-129, 감사 PB-C-13). 넷가는 고른 차종 그대로 */
    if (shop.paxText && shop.form !== "airport" && !String(e.paxText || "").trim()) W(shop.paxText + " 칸이 비었습니다 — 인원을 넣어야 업체폼에 인원이 나갑니다(원장 261202-55).");
    if (shop.paxText && shop.form === "airport") {
      var air = airInfo(e);
      if (air.min == null) W("막탄공항 도착 시간이 비었거나 읽지 못했습니다 — 00:40처럼 24시간으로 넣어야 한국 출발일·도착 시각이 손님 글과 업체폼에 나갑니다.");
      else if (e.date && !e.depDate && air.min < 300) W("새벽 도착편입니다 — 날짜 칸이 '도착 날짜'가 맞는지 항공권과 확인해 주세요. 지금은 " + airLine(e) + "으로 나갑니다.");
      if (air.bad) W("한국 출발 날짜(" + e.depDate + ")와 막탄공항 도착 날짜(" + e.date + ")가 맞지 않습니다 — 같은 날이거나 하루 전이어야 합니다.", true);
      var pxs = String(e.paxText || "").replace(/\([^)]*\)/g, ""), pxm = pxs.match(/\d+(?=\s*명)/g) || (/명/.test(pxs) ? [] : pxs.match(/\d+/g) || []), pn = pxm.reduce(function (a, x) { return a + (+x); }, 0), inn = e.q.innova || 0, van = e.q.van || 0, k14 = e.q.krw14 || 0, k58 = e.q.krw58 || 0;
      if (!pn) W("공항 인원 칸이 비었습니다 — 인원을 넣어야 업체에 전달되고 차량이 맞는지 확인됩니다.");
      else {
        var inns = inn + k14, vans = van + k58, cars = [inn ? "이노바 " + inn + "대" : "", van ? "밴 " + van + "대" : "", k14 ? "원화 이노바 " + k14 + "대" : "", k58 ? "원화 밴 " + k58 + "대" : ""].filter(Boolean).join("·");
        if (pn > 8 * vans + 4 * inns || (pn >= 5 && pn <= 8 && !vans) || (pn <= 3 && vans)) W("인원 " + pn + "명인데 차량이 " + cars + "입니다 — 1~3명은 이노바, 5~8명은 밴, 4명은 이노바·밴 둘 다 가능, 9명 이상은 2대입니다.", true);
        else if (pn === 4) W("4명은 이노바·밴 둘 다 됩니다(지금 " + cars + ") — 짐 개수·체구를 손님께 확인하고, 짐이 많거나 더 여유롭게 가고 싶어 하시면 밴으로 해 주세요.");
      }
      if (k14 + k58 && inn + van) W("달러 요금과 원화 요금이 같이 담겼습니다 — 손님께는 한 가지로만 안내하세요.");
    }
    /* 혼자 예약 */
    if (shop.solo && main === 1) { if (shop.solo === "block") W(shop.name + "은(는) 1인 단독 예약이 안 됩니다 — 2명 이상이거나 다른 호핑을 권해 주세요.", true); else X(shop.solo.label, { dep: shop.solo.dep, on: shop.solo.on, usd: shop.solo.usd }, 1, "명"); }
    /* 패키지 2인 기준(엘스파) — 한 패키지를 1명만 쓰면 싱글차지 */
    if (shop.pair) {
      var singles = shop.pair.keys.filter(function (k) { return Number(e.q[k] || 0) === 1; }).length;
      if (singles) X(shop.pair.label, shop.pair.fee, singles, "명");
      if (shop.pair.keys.some(function (k) { var n = Number(e.q[k] || 0); return n > 1 && n % 2; })) W("패키지 인원이 홀수입니다 — 혼자 쓰는 분이 있으면 싱글차지(" + won(shop.pair.fee.dep) + ")를 더해야 합니다(성인 2인 기준).", false);
    }
    /* 나이(빅보스: 만 10세 미만 불가, 만 10~15세 주니어 추가) */
    if (shop.ageRule) {
      var ar = shop.ageRule, ag = agesList(e);
      if (ag.some(function (a) { return a < ar.min; })) W(ar.minMsg, true);
      var jn = ag.filter(function (a) { return a >= ar.junior[0] && a <= ar.junior[1]; }).length;
      if (ar.juniorKey && jn > Number(e.q[ar.juniorKey] || 0)) W("만 " + ar.junior[0] + "~" + ar.junior[1] + "세가 " + jn + "명 있습니다 — '주니어 추가'를 넣어 주세요.", true);
      if (!ar.juniorKey && jn) W("만 " + ar.junior[0] + "~" + ar.junior[1] + "세 주니어가 " + jn + "명 있습니다 — 주니어 추가 요금은 상담 때 업체 금액 그대로 안내하세요(수익 0, 원장 261125-63).", false);
    }
    /* 수익 0이라 견적 상품으로 팔지 않는 것 — '가능합니다, 원하시면 상담 때 안내' 한 줄(빅보스 주니어·숙박 추가, 원장 261125-63) */
    if (shop.askLine) N(shop.askLine);
    /* 아동 나이 상한(클럽세부: 만 11세까지, 원장 261125-66 · 골드: 초등학생까지, 원장 261228-135) — 넘는 아이는 성인 요금 */
    if (shop.kidMax != null) {
      var kag = agesList(e), ovr = kag.filter(function (a) { return a > shop.kidMax; }).length, kin = kag.length - ovr;
      if (ovr && Number(e.q.child || 0) > kin) W("만 " + (shop.kidMax + 1) + "세 이상 " + ovr + "명은 성인 요금입니다(아동은 " + (shop.kidTxt || "만 " + shop.kidMax + "세") + "까지) — 성인 칸으로 옮겨 주세요.", true);
      if (shop.kidTxt && kag.some(function (a) { return a === shop.kidMax; })) W("만 " + shop.kidMax + "세가 있습니다 — " + shop.kidTxt + "이면 아동, 중학생이면 성인 요금입니다. 손님께 확인해 주세요.", false);
    }
    /* 날짜: 휴무 요일, 골프 주말·공휴일 요금 */
    var di = dayOf(e.date);
    if (di && shop.closedDays && shop.closedDays.indexOf(di.dow) >= 0) W(shop.closedMsg || "휴무일입니다.", true);
    if (di && shop.weekendRate && !rdm) { // 라운드 견적은 날짜로 요금 칸을 고르니 바꾸기 버튼이 필요 없다
      var has = function (k) { return shop.items.some(function (it) { return it.key === k; }); };
      var wd = r.lines.filter(function (l) { return /wd$/.test(l.it.key) && has(l.it.key.replace(/wd$/, "we")); });
      var we = r.lines.filter(function (l) { return /we$/.test(l.it.key); });
      if (di.weekend && wd.length) { W(mdKo(e.date) + "(" + (di.hol || "주말") + ")은 주말 요금입니다 — 주중 상품을 주말 상품으로 바꿔 주세요.", true); r.weekFix = "we"; }
      if (!di.weekend && we.length) { W(mdKo(e.date) + "은 주중(평일)입니다 — 주말 상품을 주중 상품으로 바꿔 주세요.", true); r.weekFix = "wd"; }
      if (di.unknownHol && r.lines.length) W(mdKo(e.date) + "이 필리핀 공휴일인지 확인해 주세요(" + (S.holidaysUntil || "") + " 이후 공휴일 목록은 아직 안 넣었습니다). 공휴일이면 주말 요금입니다.", false);
    }
    /* 최소 인원(워프라운지 바나나보트 4인부터, 4인 미만도 4인 요금 — 원장 261204-39) */
    r.lines.forEach(function (l) { if (l.it.minN && l.n > 0 && l.n < l.it.minN) W("'" + l.it.label + "'은(는) " + l.it.minN + "인부터입니다 — " + l.n + "명이어도 " + l.it.minN + "인 요금이니 인원을 " + l.it.minN + "으로 고쳐 주세요.", true); });
    /* 상품별 인원 범위(골프 2~3인·4~7인) */
    if (!rdm) r.lines.forEach(function (l) { if (l.it.pax && (l.n < l.it.pax[0] || l.n > l.it.pax[1])) W("'" + l.it.label + "'은(는) " + l.it.pax[0] + "~" + l.it.pax[1] + "명 요금입니다(지금 " + l.n + "명) — 인원에 맞는 상품인지 확인해 주세요.", false); });
    /* 시간: 할인 시간대(씨엘로), 고른 시간과 상품 칸(블루웨이브), 조인/단독(로컬페이지), 예약일 기준 이벤트(위오션) */
    if (shop.discountWindow) {
      var tm = hm(e.start || e.time);
      if (tm == null) W("씨엘로 할인가는 " + shop.discountWindow.join("~") + " 예약만 됩니다 — 픽업 시간을 넣어 확인하세요.", false);
      else if (tm < hm(shop.discountWindow[0]) || tm > hm(shop.discountWindow[1])) W(shop.discountMsg, true);
    }
    if (shop.timeItems && e.time) shop.timeItems.forEach(function (ti) { if (e.time.indexOf(ti[0]) >= 0 && r.lines.some(function (l) { return !new RegExp(ti[1]).test(l.it.key); })) W("'" + ti[0] + "'을(를) 골랐는데 다른 시간대 요금 칸에 인원이 있습니다 — 상품 칸을 확인해 주세요.", true); });
    if (shop.timeNotes && e.time) Object.keys(shop.timeNotes).forEach(function (k) { if (e.time.indexOf(k) >= 0) N(shop.timeNotes[k]); });
    if (shop.timeWarn && e.time && shop.timeWarn[e.time]) W(shop.timeWarn[e.time], true);
    if (shop.bookUntil && today() <= shop.bookUntil[0]) W(shop.bookUntil[1], false);
    /* 픽업·드랍 */
    var legs = [["픽업", e.pickup], ["드랍", e.drop]].filter(function (x) { return String(x[1] || "").trim(); });
    if (shop.pickupFee) { // 암스테르담: 팀당 편도 추가금을 계산해 현장결제에 넣는다(견적마다 반드시 — 원장 261114-13)
      var pf = shop.pickupFee, sum = 0, parts = [], unk = !legs.length;
      legs.forEach(function (lg) { var row = pf.legs.filter(function (z) { return reHit(z[1], lg[1]); })[0]; if (!row) { unk = true; return; } if (row[0]) { sum += row[0]; parts.push(lg[0] + " " + String(lg[1]).trim() + " " + num(row[0])); } });
      if (sum) X("픽업·드랍 추가금(팀당 · " + parts.join(" + ") + "페소)", { on: sum }, 1, "팀");
      if (unk) N(pf.unknown);
    }
    if (shop.zones) shop.zones.forEach(function (z) { if (legs.some(function (lg) { return reHit(z[0], lg[1]); })) N(z[1]); });
    if (shop.meet) N(shop.meet);
    /* 픽업 포함/불포함 확인(워프라운지 — 한국분 시간이 될 때만 픽드랍, 원장 261204-39) */
    if (shop.pickupCheck) {
      if (!e.pickInc) W("픽업·드랍 포함/불포함을 골라 주세요 — " + shop.name + "은(는) 한국분 시간이 될 때만 픽드랍이 됩니다. 업체에 먼저 확인하세요.", true);
      else if (e.pickInc === "불포함") N("이번 예약은 픽업·드랍이 포함되지 않아, 이용 당일 마리바고 항구 쪽 " + shop.name + "로 직접 와 주셔야 합니다.");
      else W("픽업·드랍 포함: 막탄 안은 무료, 막탄 외곽·세부시티는 추가 요금이 있습니다 — 금액은 업체에 확인하세요.", false);
    }
    /* 픽드랍 요금 안내(감사 PB-C-21): 에이스크랩은 한 번만 무료, 비원은 라움과 함께면 무료·4인 이상 1회 무료 */
    if (shop.legNote && legs.length) N(shop.legNote);
    if (shop.legRule && legs.length) { var lr = shop.legRule; N(state.cart.some(function (x) { return x.shopId === lr.freeWith; }) ? lr.freeWithMsg : r.pax >= lr.groupMin ? lr.groupMsg : lr.smallMsg); }
    /* 단체 혜택(어메이징쇼 성인 6인 이상 2시간 렌트카 무료 — 원장 261121-19, 감사 PB-C-18) */
    if (shop.groupPerk && (e.q[shop.groupPerk.key] || 0) >= shop.groupPerk.min) N(shop.groupPerk.text);
    var pk = shop.pick;
    if (pk) { // 마사지: 무료 픽업 조건·차량비·불가 지역·공항 드랍(감사 PB-B-02·08)
      var mins = r.lines.map(function (l) { var m = /(\d+)분/.exec(l.it.label); return m ? +m[1] : null; }).filter(function (x) { return x != null; });
      var mm = mins.length ? Math.min.apply(null, mins) : null, bk = mm == null ? null : mm < 90 ? 60 : 90;
      var dropAir = isAirport(e.drop) && !!(pk.airport || pk.airportFree || pk.airportNote);
      var plain = legs.filter(function (lg) { return !(lg[0] === "드랍" && dropAir); }), told = false;
      if (pk.no && legs.some(function (lg) { return reHit(pk.no, lg[1]); })) W(pk.noMsg, true);
      if (pk.noAirportPickup && isAirport(e.pickup)) W(shop.name + "은(는) 공항 픽업이 안 됩니다.", true);
      if (pk.zones) pk.zones.forEach(function (z) { if (plain.some(function (lg) { return reHit(z[0], lg[1]); })) { N(z[1]); told = true; } });
      if (pk.freeAt) pk.freeAt.forEach(function (z) { if (r.pax < z[1] && plain.some(function (lg) { return reHit(z[0], lg[1]); })) { N(z[2]); told = true; } });
      if (plain.length && bk) {
        if (pk.free) { if (r.pax < pk.free[bk]) N("픽업·드랍 차량비가 따로 있습니다(무료 픽업은 " + pk.freeText + "): " + (pk.fee || "금액은 예약 때 안내해 드립니다") + "."); }
        else if (r.pax === 1 && !told) N("1인 픽업·드랍은 차량비가 따로 있습니다 — 금액은 예약 때 안내해 드립니다.");
      }
      if (dropAir && bk) {
        if (pk.airport && r.pax < pk.airport[bk]) W("출국일 공항 드랍은 " + pk.airportText + "부터 됩니다(지금 " + r.pax + "명 · " + mm + "분) — 드랍 장소나 코스를 확인해 주세요.", true);
        if (pk.airportFree && r.pax < pk.airportFree[bk]) {
          /* 라움: 2~3명은 공항 드랍 추가금(팀당 500페소, 현장)을 금액에 넣는다 — 원장 261127-76 */
          if (pk.airportFee && r.pax >= pk.airportFee.min) { X(pk.airportFee.label, { on: pk.airportFee.on }, 1, "팀"); N(pk.airportFee.text); }
          else { N(pk.airportFeeText); if (pk.airportAsk) W(pk.airportAsk, false); }
        } else if (pk.airportFree && pk.airportOkText) N(pk.airportOkText);
      }
      if (dropAir && pk.airportNote) N(pk.airportNote);
    }
  }
  function hardWarns(onlyShop) { return Calc.cart().rows.filter(function (r) { return !onlyShop || r.shop === onlyShop; }).reduce(function (a, r) { return a.concat((r.warns || []).filter(function (w) { return w.hard; }).map(function (w) { return r.shop.name + ": " + w.t; })); }, []); }

  /* ---------- 렌트카(내맘대로 시티투어) — 사장님 11-28(원장 261128-28) ----------
     일정이 이미 정해진 건을 넣어 ①~④ 글을 만든다(시티투어 계산기 기능은 넣지 않음). 칸: 날짜·출발 시각(e.time)·출발 장소(e.pickup)·성인/아동(rcAdults·rcKids)·짐(e.luggage)
     ·들를 곳(rcStops)·도착 장소(e.drop)·도착 예정 시각(rcArrive)·차종(rcCar)·대수(rcCars)·이용 시간(rcHours — '자동'이면 출발~도착 시각, 시간 단위 올림, 최소 2시간)
     ·산 위(rcMtn)·시라오(rcSirao) — '자동'이면 장소 낱말로 판정·결제 방식(rcPay)·영어 메모(rcEn)·특이사항(e.note).
     결제 방식: 사장님이 업체에 결제(기본) = 손님가 달러(예약 시 결제, 원장 261104-29 사전결제) / 손님이 업체에 직접 결제 = 넷가 페소 그대로(수익 0, 지인·가족용).
     손님 요금은 시라오만 가도 산 위 10 + 시라오 10달러(원장 261118-63).
     넷가는 업체별 넷가 묶음 shop.rentNet(내부 자료, 로그인해야 열림 — 업체 이름·금액은 data/shops.js 머리말과 rentNet 에만 적는다. 이 파일은 공개 저장소에 그대로 올라간다).
     시내 시간제는 기본 시간 + 초과(10시간 요금이 있는 업체는 더 싼 쪽) · 산 위·시라오는 rcHillNet · 왕복 고정 요금(요금 종류 rcTrip — 고른 업체가 가진 코스만)은 손님가 = 넷가 + tripAdd, 사장님 결제면 예약 때 원화로 */
  var RC_PAY = ["사장님이 업체에 결제(투윙스 요금)", "손님이 업체에 직접 결제(넷가 · 지인·가족용)"], RC_AUTO = "자동", RC_HAUTO = "자동(출발~도착 시각)", RC_CITY = "시내(시간제)";
  var MON_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], DOW_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function rcDefaults() { return { rcPay: RC_PAY[0], rcTrip: RC_CITY, rcVendor: "", rcCar: "", rcCars: "1대", rcAdults: "", rcKids: "0명", rcStops: "", rcArrive: "", rcHours: RC_HAUTO, rcMtn: RC_AUTO, rcSirao: RC_AUTO, rcEn: "" }; }
  function rcGuest(e) { return /^손님/.test(e.rcPay || ""); }
  function rcItem(shop, k) { return shop.items.filter(function (it) { return it.key === k; })[0] || { sp: {}, net: {} }; }
  function rcCar(shop, e) { return (shop.cars || []).filter(function (c) { return c[1] === e.rcCar || c[0] === e.rcCar; })[0] || null; }
  function rcTrip(shop, e) { return (shop.trips || []).filter(function (t) { return t[1] === e.rcTrip || t[0] === e.rcTrip; })[0] || null; } // 없으면 시내 시간제
  /* 렌트카 업체 넷가 묶음 — 업체가 둘 이상이면 견적 칸 '렌트카 업체'(e.rcVendor = 이름)로 고르고, 비었으면 기본(rentNet.use) */
  function rcVendors(shop) { var v = (shop.rentNet || {}).vendors || {}; return Object.keys(v).map(function (k) { return Object.assign({ id: k }, v[k]); }); }
  function rcVendor(shop, e) {
    var vs = rcVendors(shop), pick = function (f) { return vs.filter(f)[0]; };
    return pick(function (v) { return e.rcVendor && (v.name === e.rcVendor || v.id === e.rcVendor); }) || pick(function (v) { return v.id === (shop.rentNet || {}).use; }) || vs[0] || null;
  }
  /* 업체가 가진 왕복 코스(업체 넷가 trips 순서 = 그 업체 요금표 순서). 업체를 모르면(로그인 전) 전체 목록 */
  /* 편도(업체 넷가 oneway — 그 업체를 골랐을 때만 '요금 종류'에 '편도: 구간'). 손님가는 그 차 2시간 기본요금, 넷가는 업체 편도 요금(원장 261129-48 ②·261129-56) */
  var RC_OW = "편도: ";
  function rcOneways(vn) { return ((vn && vn.oneway) || []).map(function (o) { return { name: RC_OW + o[0], place: o[0], net: o[1] || {}, en: o[2] || "", memo: o[3] || "" }; }); }
  function rcTripsOf(shop, vn) { var all = shop.trips || []; if (!vn) return all; return Object.keys(vn.trips || {}).map(function (k) { return all.filter(function (t) { return t[0] === k; })[0]; }).filter(Boolean); }
  /* 시내 시간제 넷가(차 1대): 기본 2시간 + 1시간 초과마다. 10시간 요금(dayHrs)이 있는 업체는 10시간 이상이면 10시간 요금 + 초과와 비교해 더 싼 쪽(사장님 확정 — 원장 261129-07 ①) */
  function rcCityNet(vn, car, hrs) {
    var c = vn && vn.cars && car ? vn.cars[car] : null; if (!c || !hrs) return null;
    var bh = vn.baseHrs || 2, h = { amt: c.base + Math.max(0, hrs - bh) * c.hr, day: false, from: bh, fromAmt: c.base, ex: Math.max(0, hrs - bh), hr: c.hr };
    if (vn.dayHrs && c.day && hrs >= vn.dayHrs) { var d = { amt: c.day + (hrs - vn.dayHrs) * c.hr, day: true, from: vn.dayHrs, fromAmt: c.day, ex: hrs - vn.dayHrs, hr: c.hr }; if (d.amt < h.amt) return d; }
    return h;
  }
  /* 산 위·시라오 넷가(차 1대) → { mtn, sir, spot } — 두 줄을 더하면 그 업체 요금표 금액이 되게 나눈다.
     산 위 = mtn(차종별 금액)이 있으면 그 금액, 없으면 그 차 mtnHrs 시간 · spots(요금표에 따로 값이 있는 산 위 장소)에 걸리면 그 금액(더 큰 쪽)
     시라오만 = sirao · 산 위 + 시라오 = siraoMtn 이 있으면 그 합계(시라오 줄 = 합계 − 산 위), 없으면 산 위 + sirao */
  function rcHillNet(vn, car, mtnOn, sirOn, place) {
    var c = vn && vn.cars && car ? vn.cars[car] : null; if (!c) return { mtn: 0, sir: 0, spot: null };
    var A = function (v) { return v && typeof v === "object" ? v[car] || 0 : v || 0; };
    var m = vn.mtn ? A(vn.mtn) : (vn.mtnHrs || 1) * c.hr, spot = (vn.spots || []).filter(function (sp) { return mtnOn && new RegExp(sp[0], "i").test(place || ""); })[0] || null;
    if (spot) m = Math.max(m, A(spot[1]));
    if (mtnOn && sirOn && vn.siraoMtn) return { mtn: m, sir: Math.max(0, A(vn.siraoMtn) - m), spot: spot };
    return { mtn: mtnOn ? m : 0, sir: sirOn ? A(vn.sirao) : 0, spot: spot };
  }
  function rcStops(e) { return String(e.rcStops || "").split(/\s*(?:[,，、\/\n]|→|->|>)\s*/).map(function (x) { return x.trim(); }).filter(Boolean); }
  /* '감'·'안 감'은 그대로, '자동'(또는 빈칸)은 출발·들를 곳·도착 장소 낱말로 판정 */
  function rcAuto(v, words, e) {
    if (v === "감") return { on: true, auto: false, hit: "" };
    if (v === "안 감") return { on: false, auto: false, hit: "" };
    var m = words ? new RegExp(words, "i").exec([e.pickup, e.drop].concat(rcStops(e)).join(" / ")) : null;
    return { on: !!m, auto: true, hit: m ? m[0] : "" };
  }
  function rcInfo(e) {
    var shop = shopById(e.shopId), ad = parseInt(e.rcAdults, 10) || 0, kd = parseInt(e.rcKids, 10) || 0, dep = hm(e.time), arr = hm(e.rcArrive);
    var span = dep != null && arr != null ? (arr - dep <= 0 ? arr - dep + 1440 : arr - dep) : null, manual = parseInt(e.rcHours, 10) || 0; // 도착이 출발보다 이르면 다음 날 도착
    var vn = rcVendor(shop, e), isOw = String(e.rcTrip || "").indexOf(RC_OW) === 0, ow = isOw ? rcOneways(vn).filter(function (o) { return o.name === e.rcTrip; })[0] || null : null;
    return { shop: shop, car: rcCar(shop, e), trip: rcTrip(shop, e), vendor: vn, ow: ow, owMiss: isOw && !ow, cars: Math.max(1, parseInt(e.rcCars, 10) || 1), adults: ad, kids: kd, pax: ad + kd, dep: dep, arr: arr, span: span, manual: manual,
      hrs: manual || (span != null ? Math.max(2, Math.ceil(span / 60)) : 0), mtn: rcAuto(e.rcMtn, shop.mtnWords, e), sir: rcAuto(e.rcSirao, shop.siraoWords, e), guest: rcGuest(e), stops: rcStops(e) };
  }
  function spanKo(m) { return Math.floor(m / 60) + "시간" + (m % 60 ? " " + (m % 60) + "분" : ""); }
  function rentEntry(shop, e) {
    var x = rcInfo(e), r = { lines: [], sp: ZERO(), off: ZERO(), net: ZERO(), cost: ZERO(), offKnown: false, noPrice: false, pax: x.pax, shop: shop, extra: [], warns: [], notes: [], rent: x };
    var W = function (t, hard) { if (!r.warns.some(function (w) { return w.t === t; })) r.warns.push({ t: t, hard: !!hard }); }, N = function (t) { if (t && r.notes.indexOf(t) < 0) r.notes.push(t); };
    var L = function (label, short, spv, netv) { var it = { key: "rc" + r.lines.length, label: label, short: short, unit: "대", off: null, sp: spv, net: netv }; r.lines.push({ it: it, n: x.cars }); add(r.sp, spv, x.cars); add(r.net, netv, x.cars); };
    var base = x.car ? rcItem(shop, x.car[0]) : null, hr = x.car ? rcItem(shop, x.car[4]) : null, mt = x.car ? rcItem(shop, x.car[5]) : null, sr = rcItem(shop, "sirao");
    var vn = x.vendor, cn = rcCityNet(vn, x.car && x.car[0], x.hrs); r.rcNet = cn;
    var hill = rcHillNet(vn, x.car && x.car[0], x.mtn.on, x.sir.on, [e.pickup, e.drop, e.rcStops].join(" / ")); r.rcHill = hill;
    var tripNet = x.trip && vn && x.car ? ((vn.trips || {})[x.trip[0]] || {})[x.car[0]] || 0 : 0;
    if (x.trip) { // 왕복 고정 요금 — 손님가 = 넷가 + tripAdd(1,000페소), 사장님 결제면 예약 때 원화로(원장 261129-07 ③·261129-06)
      if (!x.car || !tripNet) r.noPrice = true;
      else if (x.guest) {
        L(x.car[1] + " " + x.trip[1] + " (왕복 고정 요금)", x.car[1] + " " + x.trip[1], { on: tripNet }, { on: tripNet });
        N("요금은 이용 당일 기사님께 페소로 직접 결제해 주세요.");
      } else {
        L(x.car[1] + " " + x.trip[1] + " (왕복 고정 요금)", x.car[1] + " " + x.trip[1], { on: tripNet + (vn.tripAdd || 0), allPre: true }, { on: tripNet });
        r.allPrepay = true; // 페소 요금을 예약 때 원화로 전액(비원레스토랑과 같은 꼴)
      }
      if (x.mtn.on || x.sir.on) W("왕복 고정 요금에는 산 위·시라오 추가를 넣지 않았습니다 — 함께 들르면 업체에 금액을 확인하세요.", false);
      if (vn && x.car && !tripNet) {
        var oth = rcVendors(shop).filter(function (v) { return v.id !== vn.id && ((v.trips || {})[x.trip[0]] || {})[x.car[0]]; }).map(function (v) { return v.name; });
        W(vn.name + " 요금표에 '" + x.trip[1] + "' " + x.car[1] + " 요금이 없습니다 — 업체에 금액을 확인하세요." + (oth.length ? " (이 코스·차종 요금이 있는 업체: " + oth.join("·") + ")" : ""), true);
      }
    } else if (x.ow || x.owMiss) { // 편도 — 손님가는 그 차 2시간 기본요금(달러, 예약 시 결제), 넷가는 업체 편도 요금(원장 261129-48 ②·261129-56)
      var owNet = x.ow && x.car ? x.ow.net[x.car[0]] || 0 : 0;
      if (!x.car || !owNet) r.noPrice = true;
      else if (x.guest) {
        L(x.car[1] + " 편도 (" + x.ow.place + ")", x.car[1] + " 편도", { on: owNet }, { on: owNet });
        N("요금은 이용 당일 기사님께 페소로 직접 결제해 주세요.");
      } else L(x.car[1] + " 편도 (" + x.ow.place + ")", x.car[1] + " 편도", { pre: base.sp.pre }, { on: owNet });
      if (x.mtn.on || x.sir.on) W("편도 요금에는 산 위·시라오 추가를 넣지 않았습니다 — 들르면 업체에 금액을 확인하세요.", false);
      if (x.owMiss) W((vn ? vn.name + " 요금표에" : "고른 업체에") + " '" + e.rcTrip + "' 요금이 없습니다 — 렌트카 업체나 요금 종류를 다시 고르세요.", true);
      else if (vn && x.car && !owNet) W(vn.name + " 요금표에 '" + x.ow.name + "' " + x.car[1] + " 요금이 없습니다 — 업체에 금액을 확인하세요.", true);
    } else if (!x.car || !x.hrs || (x.guest && !cn)) r.noPrice = true;
    else if (x.guest) { // 손님 직접 결제: 업체 넷가(페소) 그대로 — 현장결제·수익 0
      L(x.car[1] + " " + x.hrs + "시간 (" + (cn.day ? cn.from + "시간 요금 " : "기본 " + cn.from + "시간 ") + peso(cn.fromAmt) + (cn.ex ? " + 추가 " + cn.ex + "시간 × " + peso(cn.hr) : "") + ")", x.car[1] + " " + x.hrs + "시간", { on: cn.amt }, { on: cn.amt });
      /* 산 위·시라오는 고른 업체 요금표대로(rcHillNet — 시라오만 가면 시라오 몫만, 원장 261129-07 ②·261129-50 ①) */
      if (x.mtn.on) L(hill.spot ? hill.spot[2] + " 추가" : "산 위(탑스·마운틴뷰·부사이 등) " + (vn.mtn ? "" : (vn.mtnHrs || 1) + "시간 ") + "추가", "산 위", { on: hill.mtn }, { on: hill.mtn });
      if (x.sir.on) L("시라오가든 추가", "시라오가든", { on: hill.sir }, { on: hill.sir });
      N("요금은 이용 당일 기사님께 페소로 직접 결제해 주세요.");
      N("예정보다 시간이 늘어나면 차량 1대당 1시간마다 " + peso(cn.hr) + "씩 추가됩니다(기사님께 직접).");
    } else { // 사장님이 업체에 결제(지캐시): 손님가 달러, 예약 시 결제
      var ex = Math.max(0, x.hrs - 2);
      L(x.car[1] + " " + x.hrs + "시간 (기본 2시간 " + usd(base.sp.pre) + (ex ? " + 추가 " + ex + "시간 × " + usd(hr.sp.pre) : "") + ")", x.car[1] + " " + x.hrs + "시간", { pre: base.sp.pre + ex * hr.sp.pre }, { on: cn ? cn.amt : 0 });
      /* 손님가는 시라오만 가도 산 위 10달러(원장 261118-63). 넷가는 고른 업체 요금표대로(rcHillNet — 산 위 줄은 탑스 등에 갈 때만) */
      if (x.mtn.on || x.sir.on) L("산 위 이동 추가", "산 위", { pre: mt.sp.pre }, { on: hill.mtn });
      if (x.sir.on) L("시라오가든 추가", "시라오가든", { pre: sr.sp.pre }, { on: hill.sir });
      N("예정보다 시간이 늘어나면 차량 1대당 1시간마다 " + usd(hr.sp.pre) + "씩 추가됩니다.");
    }
    N("입장료·톨비·주차비·식사 등 개인 지출은 요금에 포함되지 않습니다."); // 원장 261118-64
    r.profitKnown = true;
    r.profitKrw = r.sp.dep - r.net.dep; r.profitPhp = r.sp.on - r.net.on; r.profitUsd = (r.sp.pre + r.sp.usd) - (r.net.pre + r.net.usd);
    r.prepayKrw = r.allPrepay ? Math.ceil(r.sp.on * state.rate / 1000) * 1000 : 0; // 왕복 손님가(페소)를 원화로(천 원 단위 올림)
    r.member = 0; r.payNow = r.sp.dep + r.prepayKrw;
    /* 확인(빨간 경고는 복사 전에 한 번 더 묻는다) */
    if (!e.date) W("이용 날짜가 비었습니다 — 날짜를 넣어야 업체에 예약할 수 있습니다.", true);
    else if (e.date < today()) W("이용 날짜(" + e.date + ")가 오늘보다 앞입니다 — 날짜를 확인하세요.", true);
    if (!x.car) W("차종을 고르세요(밴 11인승 / 프리미엄밴 14인승 / 이노바 SUV 7인승).", true);
    if (!x.pax) W("인원(성인·아동)을 넣으세요.", true);
    else if (x.car && x.car[6]) { // 밴 정원: 짐 있으면 1대 최대 8명, 없으면 10명(원장 261113-44)
      var bag = /있/.test(e.luggage || ""), cap = x.car[6][bag ? 0 : 1];
      if (x.pax > cap * x.cars) W("인원 " + x.pax + "명인데 " + x.car[1] + " " + x.cars + "대입니다 — 밴은 " + (bag ? "짐이 있으면" : "짐이 없어도") + " 1대 최대 " + cap + "명입니다(원장 261113-44). 대수나 차종을 바꿔 주세요" + (bag && x.pax <= 10 * x.cars ? "(9~10명+짐이면 밴 1대+SUV 1대로 반씩 — 견적·업체폼은 손으로 고쳐 주세요)" : "") + ".", true);
    } else if (x.car && x.pax > x.car[2] * x.cars) W("인원 " + x.pax + "명인데 " + x.car[1] + " " + x.cars + "대(" + x.car[2] * x.cars + "석)입니다 — 차종이나 대수를 바꿔 주세요.", true);
    if (String(e.time || "").trim() && x.dep == null) W("출발 시각 '" + e.time + "'을(를) 읽지 못했습니다 — 12:00처럼 24시간으로 적어 주세요.", true);
    if (String(e.rcArrive || "").trim() && x.arr == null) W("도착 예정 시각 '" + e.rcArrive + "'을(를) 읽지 못했습니다 — 21:00처럼 24시간으로 적어 주세요.", true);
    if (!String(e.time || "").trim()) W("출발 시각이 비었습니다 — 업체 전달폼에 들어가야 합니다.", true);
    var fixed = x.trip || x.ow || x.owMiss; // 왕복·편도 = 시간과 상관없는 고정 요금
    if (!x.hrs && !fixed) W("이용 시간을 정할 수 없습니다 — 도착 예정 시각을 넣거나 이용 시간을 고르세요(왕복이면 '요금 종류'에서 고르세요).", true);
    if (!fixed && x.manual && x.span != null && Math.max(2, Math.ceil(x.span / 60)) !== x.manual) W("이용 시간을 " + x.manual + "시간으로 골랐는데 출발~도착 시각으로는 " + spanKo(x.span) + "입니다 — 맞는지 확인하세요.", false);
    if (!String(e.pickup || "").trim()) W("출발 장소가 비었습니다 — 업체 전달폼에 들어가야 합니다.", false);
    if (x.car && !vn) W("넷가가 아직 안 열렸습니다(로그인 필요) — 업체 금액" + (x.guest || x.trip ? "을" : "·수익을") + " 계산하지 못했습니다.", !!(x.guest || x.trip));
    if (hill.spot && !fixed) W(vn.name + " 요금표의 " + hill.spot[2] + " 금액(" + peso(hill.mtn) + ")으로 산 위를 계산했습니다 — 다른 산 위 장소도 함께 들르면 업체에 금액을 확인하세요.", false);
    var src = [e.pickup, e.drop, e.rcStops].join(" / ");
    (shop.outWords || []).forEach(function (o) { if ((!fixed || o[2] !== "city") && reHit(o[0], src)) W(o[1], false); }); // "city" = 시내 시간제일 때만(왕복·편도를 고르면 안 냄)
    var ko = [e.pickup, e.drop].concat(x.stops).filter(function (p) { return enPlace(p).ko; });
    if (ko.length) W("업체 전달폼(영어)에 한글 장소가 남았습니다: " + ko.join(", ") + " — ④ 업체 전달폼에서 영어로 고쳐 주세요.", false);
    return r;
  }
  /* 업체별 넷가 비교(원장 261129-59) — 같은 일정(차종·대수·시간·산 위·시라오·왕복·편도)을 업체마다 계산한 최종 넷가(차 전부 합계)와 제일 싼 곳.
     사장님 화면(견적 칸 rentCard — 넷가가 열렸을 때만)에만 쓴다. 손님 글·업체폼·요금 안내에는 넣지 않는다.
     → { rows: [{ v: 업체, st: "ok" | "none"(요금표에 없음) | "ask"(구간·목적지를 몰라 못 맞춤), amt, how: 비교한 코스·구간, pick: 그 업체로 넣을 때 '요금 종류' }], cur: 지금 고른 업체 줄 }
     · 시내 = rcCityNet + rcHillNet · 왕복 = 그 업체 trips[코스] → 없으면 그 코스를 덮는 묶음 코스(trips[].covers) → 고른 코스가 묶음이면 출발·들를 곳·도착 장소 낱말(shop.trips 4번째)로
       지역별 코스를 찾아 그 값(여러 곳이면 가장 비싼 코스, 업체 확인) · 편도 = 같은 구간(이름이 같거나 rentNet.owSame 짝, 후보가 여럿이면 출발·도착 장소에 이름이 하나만 있을 때) */
  function rcCompare(shop, e) {
    var x = rcInfo(e), vs = rcVendors(shop); if (vs.length < 2 || !x.car || !x.vendor) return null;
    var car = x.car[0], place = [e.pickup, e.drop, e.rcStops].join(" / "), all = shop.trips || [], rows;
    var tr = function (k) { return all.filter(function (t) { return t[0] === k; })[0] || [k, k]; };
    var no = function (v, how) { return { v: v, st: "none", amt: null, how: how || "", pick: "" }; }, ask = function (v, how) { return { v: v, st: "ask", amt: null, how: how, pick: "" }; };
    var ok = function (v, amt, how, pick) { return amt ? { v: v, st: "ok", amt: amt * x.cars, how: how || "", pick: pick } : no(v, how); };
    if (x.trip) { // 왕복
      var k = x.trip[0], bundle = vs.map(function (v) { return (v.trips || {})[k]; }).filter(function (o) { return o && o.covers; })[0];
      var hits = bundle ? bundle.covers.filter(function (c) { var t = tr(c); return t[3] && new RegExp(t[3], "i").test(place); }) : [];
      rows = vs.map(function (v) {
        var T = v.trips || {};
        if (T[k]) return ok(v, T[k][car], "", x.trip[1]);
        var cov = Object.keys(T).filter(function (b) { return (T[b].covers || []).indexOf(k) >= 0; })[0];
        if (cov) return ok(v, T[cov][car], tr(cov)[1] + " 값", tr(cov)[1]);
        var has = bundle ? bundle.covers.filter(function (c) { return T[c]; }) : [];
        if (!has.length) return no(v); // 그 지역 코스가 하나도 없는 업체
        if (!hits.length) return ask(v, "지역별 요금 — 들를 곳·도착 장소에 목적지(예: " + tr(has[0])[1].replace(/ 왕복$/, "") + ")를 넣으면 비교");
        var miss = hits.filter(function (h) { return !T[h] || !T[h][car]; });
        if (miss.length) return no(v, miss.map(function (h) { return tr(h)[1]; }).join("·") + " 요금 없음");
        var top = hits.slice().sort(function (a, b) { return T[b][car] - T[a][car]; })[0];
        return ok(v, T[top][car], tr(top)[1] + (hits.length > 1 ? " — 여러 곳이라 가장 비싼 코스 값, 업체 확인" : ""), tr(top)[1]);
      });
    } else if (x.ow || x.owMiss) { // 편도
      var pl = x.ow ? x.ow.place : String(e.rcTrip || "").slice(RC_OW.length), same = [pl];
      ((shop.rentNet || {}).owSame || []).forEach(function (p) { if (p[0] === pl) same.push(p[1]); else if (p[1] === pl) same.push(p[0]); });
      var reOf = function (s) { return new RegExp(s.split("").map(function (c) { return c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("\\s*"), "i"); };
      rows = vs.map(function (v) {
        var os = rcOneways(v).filter(function (o) { return same.indexOf(o.place) >= 0; });
        if (os.length > 1) {
          var hit = os.filter(function (o) { return reOf(o.place).test([e.pickup, e.drop].join(" / ")); });
          if (hit.length !== 1) return ask(v, os.map(function (o) { return o.place + " " + (o.net[car] ? peso(o.net[car] * x.cars) : "없음"); }).join(" / ") + " — 구간 확인");
          os = hit;
        }
        return os[0] ? ok(v, os[0].net[car], os[0].place === pl ? "" : os[0].place, os[0].name) : no(v);
      });
    } else { // 시내 시간제
      if (!x.hrs) return null;
      rows = vs.map(function (v) {
        var cn = rcCityNet(v, car, x.hrs); if (!cn) return no(v);
        var h = rcHillNet(v, car, x.mtn.on, x.sir.on, place);
        return ok(v, cn.amt + h.mtn + h.sir, h.spot ? h.spot[2] + " 포함" : "", RC_CITY);
      });
    }
    var good = rows.filter(function (r) { return r.st === "ok"; }), min = good.length ? Math.min.apply(null, good.map(function (r) { return r.amt; })) : null;
    rows.forEach(function (r) { r.best = r.st === "ok" && r.amt === min; });
    return { rows: rows, cur: rows.filter(function (r) { return r.v.id === x.vendor.id; })[0], cars: x.cars, min: min, same: good.length > 1 && good.every(function (r) { return r.best; }) };
  }
  /* 비교 두 줄(사장님 화면): ① 업체마다 최종 넷가 ② 제일 싼 곳과 지금 고른 업체와의 차액, 그 업체로 넣을 때 고를 칸 */
  function rcCompareText(c, e) {
    if (!c) return null;
    var line = "업체별 최종 넷가(같은 일정" + (c.cars > 1 ? ", 차 " + c.cars + "대 합계" : "") + "): " + c.rows.map(function (r) {
      return r.v.name + " " + (r.st === "ok" ? peso(r.amt) : r.st === "none" ? "없음" : "비교 못 함") + (r.how ? "(" + r.how + ")" : "") + (r.best && !c.same ? " ← 제일 쌈" : "");
    }).join(" / ");
    var best = c.rows.filter(function (r) { return r.best; }), cur = c.cur, tip;
    if (!best.length) tip = "어느 업체 요금표에도 맞는 요금이 없습니다 — 업체에 금액을 확인하세요.";
    else if (c.same) tip = "값이 모두 같습니다.";
    else if (cur && cur.best) tip = "지금 고른 업체(" + cur.v.name + ")가 제일 쌉니다" + (best.length > 1 ? "(같은 값: " + best.map(function (r) { return r.v.name; }).join("·") + ")" : "") + ".";
    else {
      var b = best[0];
      tip = "제일 쌈: " + best.map(function (r) { return r.v.name; }).join("·") + " — " + (cur && cur.st === "ok" ? "지금 고른 " + cur.v.name + "보다 " + peso(cur.amt - b.amt) + " 쌉니다." : "지금 고른 " + (cur ? cur.v.name : "업체") + " 요금표에는 없습니다.") +
        " 그 업체로 넣으려면 '렌트카 업체' 칸: " + b.v.name + (b.pick && b.pick !== (e.rcTrip || RC_CITY) ? " · '요금 종류' 칸: " + b.pick : "");
    }
    return { line: line, tip: tip, cheaper: !!(best.length && !c.same && !(cur && cur.best)) };
  }
  /* 렌트카 요금 한 줄 요약: 밴(11인승) 9시간 100달러 + 산 위 10달러 + 시라오가든 10달러 = 120달러 */
  function rcTotalStr(r) {
    var g = r.rent.guest || r.allPrepay, m = function (p, n) { return g ? peso((p.on || 0) * n) : usd((p.pre || 0) * n); }, tot = g ? peso(r.sp.on) : usd(r.sp.pre);
    var parts = r.lines.map(function (l) { return l.it.short + (l.n > 1 ? " " + l.n + "대" : "") + " " + m(l.it.sp, l.n); });
    return (parts.length > 1 ? parts.join(" + ") + " = " + tot : tot) + (r.rent.guest ? " (이용 당일 기사님께 직접 결제)" : r.allPrepay ? " (예약 때 원화 " + won(r.payNow) + "으로 결제, 1페소 = " + state.rate + "원 기준)" : "");
  }
  /* 장소 영어 이름(업체폼) — settings.placesEn. 영어로 쓴 곳은 그대로, 사전에 없는 한글이 남으면 ko:true */
  var PLACE_EN = (function () { var o = {}, P = S.placesEn || {}; Object.keys(P).forEach(function (k) { o[k.replace(/\s+/g, "").toLowerCase()] = P[k]; }); return o; })();
  var PLACE_KEYS = Object.keys(PLACE_EN).sort(function (a, b) { return b.length - a.length; });
  function enPlace(t) {
    t = String(t || "").trim(); if (!t) return { v: "", ko: false };
    var k = t.replace(/\s+/g, "").toLowerCase(); if (PLACE_EN[k]) return { v: PLACE_EN[k], ko: false };
    var v = t; PLACE_KEYS.forEach(function (key) { v = v.replace(new RegExp(key.split("").map(function (c) { return c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("\\s*"), "ig"), PLACE_EN[key]); });
    return { v: v, ko: /[가-힣]/.test(v) };
  }
  function enTime(m, short) { var h = Math.floor(m / 60) % 24, mi = m % 60, h12 = h % 12 || 12; return h12 + (short && !mi ? "" : ":" + ("0" + mi).slice(-2)) + (h < 12 ? "am" : "pm"); }
  function enDate(iso) { var p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); if (!p) return iso || ""; return MON_EN[+p[2] - 1] + " " + (+p[3]) + " (" + DOW_EN[new Date(+p[1], +p[2] - 1, +p[3]).getDay()] + ")"; }
  var Rent = {
    /* ④ 업체 전달폼 — 현지 업체라 영어(사장님이 보내던 꼴 그대로, 원장 261128-28) */
    vendor: function (e) {
      var x = rcInfo(e), en = x.car ? x.car[3] : "van", P = function (t) { return enPlace(t).v; }, out = [];
      out.push("booking " + (x.cars > 1 ? x.cars + " " + en + "s" : en) + " plz");
      out.push("for " + (e.date ? enDate(e.date) : "(date)") + ". " + (x.dep != null ? enTime(x.dep) : e.time || "(time)") + " pick up @ " + (P(e.pickup) || "(pick up place)"));
      if (x.trip) out.push((((x.vendor || {}).trips || {})[x.trip[0]] || {}).en || x.trip[2]); // 왕복 고정 요금 — 시간 줄 대신 코스(원장 261129-07 ③), 업체 요금표 이름(넷가 코스의 en)이 따로 있으면 그것
      else if (x.ow) out.push("one way" + (x.ow.en ? " (" + x.ow.en + ")" : "")); // 편도(원장 261129-56)
      else if (x.hrs) out.push("open time " + x.hrs + "hours");
      if (x.stops.length) out.push("(estimate itinerary: " + x.stops.map(P).join(", ") + ")");
      if (String(e.drop || "").trim() || x.arr != null) out.push("drop off @ " + (P(e.drop) || "(drop off place)") + (x.arr != null ? " (around " + enTime(x.arr, true) + ")" : ""));
      out.push("request clean " + en + ". " + x.pax + "guests" + (x.kids ? " (" + x.adults + " adults + " + x.kids + " kids)" : "") + (/있/.test(e.luggage || "") ? " with luggages" : /없/.test(e.luggage || "") ? ", no luggage" : ""));
      if (String(e.rcEn || "").trim()) out.push(String(e.rcEn).trim());
      out.push(x.guest ? "guest will pay you directly" : "I will send money thru gcash"); // 손님 직접 결제면 업체폼 끝에 영어로(원장 261128-28)
      return out.join("\n");
    },
    /* 손님께 바로 보내기 — 요금 안내 */
    price: function (shop) {
      var t = "[" + shop.name + " 요금 안내]\n기사님이 운전하는 전용 차량 요금입니다(기사·유류비 포함, 가이드 없음).\n\n"; // 원장 260909-12
      shop.cars.forEach(function (c) { var b = rcItem(shop, c[0]), h = rcItem(shop, c[4]); t += "· " + c[1] + ": 기본 2시간 " + usd(b.sp.pre) + ", 1시간 추가마다 " + usd(h.sp.pre) + "\n"; });
      t += "\n· 막탄·만다우에·세부시티 안은 추가 요금이 없습니다.\n· 산 위(탑스·레아 신전 등)로 올라가면 차량 1대당 " + usd(rcItem(shop, "mtn").sp.pre) + "가 붙고, 시라오가든에 가면 " + usd(rcItem(shop, "sirao").sp.pre) + "가 한 번 더 붙습니다(시라오만 가도 " + usd(rcItem(shop, "mtn").sp.pre + rcItem(shop, "sirao").sp.pre) + ").\n";
      /* 시외 왕복 고정 요금(차량 1대) — 기본 업체 코스만. 손님가 = 넷가 + tripAdd 라 넷가가 열려야(로그인) 나온다(원장 261129-07 ③·261129-06) */
      var vn = rcVendor(shop, {}), tl = vn ? rcTripsOf(shop, vn).map(function (tr) { return "  - " + tr[1] + ": " + shop.cars.map(function (c) { var n = ((vn.trips || {})[tr[0]] || {})[c[0]]; return n ? c[1].replace(/\s*\(.*\)$/, "") + " " + peso(n + (vn.tripAdd || 0)) : ""; }).filter(Boolean).join(" / "); }).filter(function (l) { return /페소/.test(l); }) : [];
      t += tl.length ? "· 시외 왕복은 차량 1대 고정 요금이며, 예약 때 원화로 결제합니다(1페소 = " + state.rate + "원 기준).\n" + tl.join("\n") + "\n· 그 밖의 시외는 상담 때 안내해 드립니다.\n" : "· 그 밖의 지역(시외)은 상담 때 안내해 드립니다.\n";
      t += "\n※ 입장료·톨비·주차비·식사 등 개인 지출은 포함되지 않습니다.\n※ " + D.priceDate + " 기준 요금이며, 금액은 상담을 진행할 때 한 번 더 확인해 드립니다.";
      return t;
    },
    /* ③ 입금 확인·완료 */
    after: function (shop, e) {
      var x = rcInfo(e), r = Calc.entry(e), trip = [String(e.pickup || "").trim()].concat(x.stops, [String(e.drop || "").trim()]).filter(Boolean).join(" → ");
      var t = "★ " + shop.name + " 예약이 완료되었습니다.\n";
      t += "· 일정: " + [e.date ? dateKo(e.date).replace(/^\d{4}년 /, "") : "", String(e.time || "").trim() ? e.time + " 출발" : ""].filter(Boolean).join(" ") + (trip ? " (" + trip + ")" : "") + (String(e.rcArrive || "").trim() ? ", " + e.rcArrive + " 도착 예정" : "") + "\n";
      if (x.car) t += "· 차량: " + x.car[1] + " " + x.cars + "대" + (x.trip ? " · " + x.trip[1] : x.ow ? " · 편도(" + x.ow.place + ")" : x.hrs ? " · " + x.hrs + "시간" : "") + "\n";
      t += "이용 하루 전 또는 당일 오전까지 픽업 차량 정보를 이 대화창으로 보내 드리겠습니다.";
      if (x.guest && !r.noPrice) t += "\n요금(" + peso(r.sp.on) + ")은 이용 당일 기사님께 직접 결제해 주세요.";
      /* 내맘대로 시티투어 안내 문구(원문 유지 — 원장 260909-17, hyeonjang 3절). 손님께 보내는 글이라 끝만 존댓말로 */
      t += "\n\n[이용 안내]\n· 하차하실 때 내린 장소에서 몇 시에 다시 만날지 기사님과 정해 주세요. 기사님이 대기하지 못하는 장소가 많으니 다시 만날 장소에 1분 먼저 와 주세요.\n· 돈·장신구 등 귀중품은 꼭 소지하고 하차해 주세요.\n· 시간이 바뀌거나 문제가 생기면 이 대화창(카카오톡 채널)으로 연락해 주세요.";
      return t;
    }
  };

  /* ---------- 풀빌라 — 사장님 11-30(원장 261130-40) ----------
     견적 칸 e: date(체크인)·vName(풀빌라 이름)·vNights("3박")·vProfit("50달러"/"40달러")·vAdults·vKids("6명")·ages·option(도착 항공편·시간)·vLate(레이트체크아웃 달러)·vLateReq(손님이 원한다고 적은 말)·vMap(구글맵 직접)·note.
     금액: 손님 1박 = 넷가 + 수익(50·40). 예약금 — 더 포트(dep "half"): 총액의 50%, 잔금 50%는 체크인 한 달 전까지 투윙스로(그 날이 지났으면 전액 한 번에) / 그 밖: 1박 넷가 + 수익×박수(1박이면 전액), 잔금(넷가×(박수−1))은 체크인 때 풀빌라에 직접.
     업체에 사장님이 입금하는 금액 — 더 포트: 총 넷가의 50% / 그 밖: 1박 넷가. 레이트체크아웃 요금은 예약금·업체 입금액에 넣지 않고 손님이 풀빌라에 현장 결제(원장 261210-16). 한화는 현찰 살 때 환율(원장 261130-38·40), 나중에 내는 잔금은 그때 환율(261130-34) */
  function villaUsdNum(v) { var n = parseFloat(String(v == null ? "" : v).replace(/,/g, "").replace(/[^0-9.]/g, "")); return n > 0 ? Math.round(n) : 0; } // '100'·'100달러'·'$100' → 100
  /* 구글맵 링크가 자료에 없는 풀빌라: 사장님이 견적 칸에 한 번 넣으면 이 기기에 저장해 다음 견적에도 나온다(원장 261130-43) */
  function villaSavedMap(name) { return (store.get("villaMaps", {}) || {})[name] || ""; }
  function villaSaveMap(name, url) { var m = store.get("villaMaps", {}) || {}; url = String(url || "").trim(); if (/^https?:\/\/\S+$/.test(url)) m[name] = url; else if (!url) delete m[name]; else return; store.set("villaMaps", m); }
  function villaLabel(v) { return v.name + " (" + v.rooms + ")"; }
  /* 손님 글의 끝 줄: 조식 포함 요금(에델로)·방 수에 따라 요금이 다른 곳(d.part)은 말이 달라진다(원장 261228-173·175) */
  function villaFoot(d, w) { d = d || {}; return (d.part ? "방 사용 수(" + d.rooms + ") 기준" + w : "빌라 한 채 전체" + w) + "이며 " + (d.bf ? d.bf + "." : "조식은 포함되지 않습니다."); }
  function villaFind(name) { return (ST.villas || []).filter(function (v) { return villaLabel(v) === name || v.name === name; })[0] || null; }
  function villaProfitOf(p) { var n = parseInt(p, 10), ok = ST.villaProfits || [50, 40]; return ok.indexOf(n) >= 0 ? n : (+ST.villaProfit || 50); }
  function monthBefore(iso) { // 체크인 한 달 전 같은 날(그 달에 없는 날이면 그 달 마지막 날)
    var p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); if (!p) return "";
    var y = +p[1], m = +p[2] - 1; if (m < 1) { m = 12; y--; }
    var last = new Date(y, m, 0).getDate(), d = Math.min(+p[3], last);
    return y + "-" + ("0" + m).slice(-2) + "-" + ("0" + d).slice(-2);
  }
  /* o = { d: 풀빌라 자료, nights, profit, checkin, late } → 금액 전부 */
  function villaCalc(o) {
    var d = o.d, n = Math.max(1, parseInt(o.nights, 10) || 1), p = villaProfitOf(o.profit), late = villaUsdNum(o.late);
    var sell = d.net + p, room = sell * n, netAll = d.net * n, half = d.dep === "half", due = "", full = false, dep, vDep;
    if (half) { due = monthBefore(o.checkin); full = !!(due && due <= today()); dep = full ? room : Math.ceil(room / 2); vDep = full ? netAll : Math.ceil(netAll / 2); }
    else { dep = Math.min(room, d.net + p * n); vDep = d.net; }
    return { d: d, nights: n, profit: p, sell: sell, direct: d.net + (+ST.villaDirectAdd || 100), room: room, late: late, total: room + late, half: half, due: due, full: full,
      dep: dep, bal: room - dep, vDep: vDep, vBal: netAll - vDep, netAll: netAll, profitTotal: p * n, checkin: o.checkin || "" };
  }
  function villaInfo(e) {
    var d = villaFind(e.vName), ad = parseInt(e.vAdults, 10) || 0, kd = parseInt(e.vKids, 10) || 0;
    var c = d ? villaCalc({ d: d, nights: e.vNights, profit: e.vProfit, checkin: e.date, late: e.vLate }) : null;
    return { d: d, c: c, nights: Math.max(1, parseInt(e.vNights, 10) || 1), adults: ad, kids: kd, pax: ad + kd, map: String(e.vMap || "").trim() || (d && (d.map || villaSavedMap(d.name))) || "" };
  }
  function villaPax(x, e) { return x.pax ? "성인 " + x.adults + "명" + (x.kids ? " + 아동 " + x.kids + "명" + (String(e.ages || "").trim() ? "(만 " + String(e.ages).replace(/세/g, "").trim() + "세)" : "") : "") : ""; }
  function villaEntry(shop, e) {
    var x = villaInfo(e), c = x.c, r = { lines: [], sp: ZERO(), off: ZERO(), net: ZERO(), cost: ZERO(), offKnown: false, noPrice: !c, pax: x.pax || (c ? 1 : 0), shop: shop, extra: [], warns: [], notes: [], villa: x };
    var W = function (t, hard) { if (!r.warns.some(function (w) { return w.t === t; })) r.warns.push({ t: t, hard: !!hard }); };
    if (!(ST.villas || []).length) W("풀빌라 목록·넷가가 아직 안 열렸습니다(로그인 필요).", true);
    else if (!x.d) W("풀빌라를 고르세요.", true);
    if (c) {
      var it = { key: "villa", label: c.d.name + " 1박", short: c.d.name, unit: "박", off: { pre: c.direct }, sp: { pre: c.sell }, net: { pre: c.d.net } };
      r.lines.push({ it: it, n: c.nights });
      r.sp.pre = c.dep; r.sp.usd = (c.half ? 0 : c.bal) + c.late; // 지금 입금 = 예약금 / 현장 = 다른 풀빌라 잔금 + 레이트체크아웃(풀빌라에 직접)
      r.net.pre = c.vDep; r.later = c.half ? c.bal : 0; // 더 포트 잔금은 나중에 투윙스로
      r.profitKnown = true; r.profitKrw = 0; r.profitPhp = 0; r.profitUsd = c.profitTotal;
      r.refund = c.half ? "예약금을 입금하시면 바로 예약이 확정되며, 예약금과 잔금은 환불되지 않고 취소·변경도 되지 않습니다(풀빌라 규정). 일정이 확정되신 뒤에 예약해 주세요." : "예약금을 입금하시면 바로 예약이 확정되며, 확정 후에는 환불·취소가 되지 않습니다. 일정이 확정되신 뒤에 예약해 주세요.";
      if (c.full) W("체크인(" + dateKo(c.checkin) + ")까지 한 달이 안 남아 잔금 기한(" + dateKo(c.due) + ")이 지났습니다 — 손님 전액·업체 총 넷가 전부를 지금 받도록 계산했습니다. 업체 규정이 다르면 글을 손으로 고쳐 주세요.", true);
    } else r.profitKnown = true;
    r.profitUsd = r.profitUsd || 0; r.profitKrw = r.profitKrw || 0; r.profitPhp = r.profitPhp || 0;
    r.prepayKrw = 0; r.member = 0; r.payNow = 0;
    if (!e.date) W("체크인 날짜가 비었습니다 — 날짜를 넣어야 풀빌라에 예약할 수 있습니다.", true);
    else if (e.date < today()) W("체크인 날짜(" + e.date + ")가 오늘보다 앞입니다 — 날짜를 확인하세요.", true);
    if (!x.pax) W("인원(성인·아동)을 넣으세요 — 업체 전달폼에 들어갑니다.", false);
    if (String(e.vLateReq || "").trim() && !(villaUsdNum(e.vLate) > 0)) W("손님이 레이트체크아웃을 적었습니다('" + e.vLateReq + "') — 풀빌라에 요금을 확인해 '레이트체크아웃(달러)' 칸에 넣으세요.", false);
    return r;
  }
  var Villa = {
    /* 손님 글·업체폼에 같이 쓰는 예약 내용 줄(입금 확인·완료 = 업체 전달폼, 금액 줄만 다름) */
    rows: function (e) {
      var x = villaInfo(e), L = [], A = function (k, v) { if (String(v || "").trim()) L.push("· " + k + ": " + String(v).trim()); };
      A("풀빌라", x.d ? villaLabel(x.d) : "");
      A("체크인", dateKo(e.date)); A("체크아웃", e.date ? dateKo(addDays(e.date, x.nights)) + " — " + x.nights + "박" : x.nights + "박");
      A("대표자", state.cust.name); if (showContact(shopById(e.shopId))) A("카카오톡 ID 또는 연락처", state.cust.contact);
      A("인원", villaPax(x, e)); A("도착 항공편·시간", e.option); A("요청 사항", e.note);
      return L;
    },
    /* ② 견적·입금 안내의 [요금] 줄 — Stay(숙소 화면) 풀빌라 견적도 같이 쓴다 */
    price: function (c) {
      var t = "· 공식 요금(업체에 직접 예약하실 때): 1박 " + usd(c.direct) + "\n· " + B + " 스페셜: 1박 " + usd(c.sell) + (c.nights > 1 ? " × " + c.nights + "박 = " + usd(c.room) : "") + "\n";
      if (c.late) t += "· 레이트체크아웃: " + usd(c.late) + "\n";
      t += "→ 총 금액 " + usd(c.total) + "\n";
      if (c.half && !c.full) t += "→ 예약금(지금 입금): " + usd(c.dep) + " — 숙박 금액의 50%\n→ 잔금: " + usd(c.bal) + " — " + (c.due ? dateKo(c.due) + "(체크인 한 달 전)" : "체크인 한 달 전") + "까지 입금\n  ※ 잔금 한화 금액은 결제하실 때의 현찰 살 때 환율로 다시 안내해 드립니다(오늘 환율 기준 약 " + won(fxKrw(c.bal)) + ").\n"; // 문구는 원장 261130-34 그대로(나중에 내는 잔금만 '약'·'다시 안내')
      else if (c.half) t += "→ 체크인까지 한 달이 남지 않아 전액(" + usd(c.dep) + ")을 한 번에 입금해 주셔야 예약이 확정됩니다.\n";
      else if (c.bal) t += "→ 예약금(지금 입금): " + usd(c.dep) + "\n→ 잔금: " + usd(c.bal) + " — 체크인하실 때 풀빌라에 직접 결제\n";
      else t += "→ 1박 예약이라 " + (c.late ? "숙박 요금 " : "") + "전액(" + usd(c.dep) + ")을 예약금으로 입금하시면 예약이 확정됩니다.\n";
      if (c.late) t += "→ 레이트체크아웃: " + usd(c.late) + " — 현장에서 풀빌라에 직접 결제\n";
      return t + "  ※ " + villaFoot(c.d, " 요금") + "\n";
    },
    /* ③ 입금 확인·완료 — 예약 내용 전부 + 구글맵 위치 */
    after: function (shop, e) {
      var x = villaInfo(e), c = x.c, t = "★ " + (x.d ? x.d.name : "풀빌라") + " 예약이 완료되었습니다.\n" + Villa.rows(e).join("\n") + "\n";
      if (c) {
        if (c.late) t += "· 레이트체크아웃 요금: " + usd(c.late) + " — 현장에서 풀빌라에 직접 결제해 주세요.\n";
        t += "· 입금 확인: " + usd(c.dep) + (c.bal ? "" : c.late ? " (숙박 요금 전액)" : " (전액)") + "\n";
        if (c.bal && c.half) t += "· 잔금: " + usd(c.bal) + " — " + (c.due ? dateKo(c.due) : "체크인 한 달 전") + "까지 입금해 주세요(잔금 한화 금액은 결제하실 때의 현찰 살 때 환율로 다시 안내해 드립니다).\n";
        else if (c.bal) t += "· 잔금: " + usd(c.bal) + " — 체크인하실 때 풀빌라에 직접 결제해 주세요.\n";
      }
      if (x.map) t += "· 위치(구글맵): " + x.map + "\n";
      return t + "※ " + villaFoot(x.d, x.d && x.d.part ? " 예약" : "") + "\n※ 공항 ↔ 풀빌라 이동 차량은 포함되어 있지 않습니다(필요하시면 공항 픽업도 함께 예약해 드립니다).";
    },
    /* ④ 업체 전달폼 — ③과 같은 내용, 금액은 사장님이 업체에 입금하는 것만(손님가·수익·위치 없음) */
    vendor: function (e) {
      var x = villaInfo(e), c = x.c, t = "[" + B + " 풀빌라 예약]\n" + Villa.rows(e).join("\n");
      if (!c) return t;
      if (c.late) t += "\n· 레이트체크아웃 요금: " + usd(c.late) + " — 손님이 현장에서 풀빌라에 직접 결제";
      t += "\n· 예약금(" + B + " 입금): " + usd(c.vDep) + (c.half ? (c.full ? " — 총 " + usd(c.netAll) + " 전액" : " — 총 " + usd(c.netAll) + "의 50%") : " — 1박 요금");
      // 잔금 줄(원장 261130-43): 포트는 사장님이 한 달 전에 업체로 보내는 잔금, 그 밖은 손님이 체크인 때 현장 결제
      if (c.vBal && c.half) t += "\n· 잔금(" + B + " 입금): " + usd(c.vBal) + " — " + (c.due ? dateKo(c.due) + "(체크인 한 달 전)" : "체크인 한 달 전") + "까지 입금";
      else if (c.vBal) t += "\n· 잔금: " + usd(c.vBal) + " — 손님이 체크인하실 때 현장에서 결제";
      return t;
    }
  };

  /* ---------- 손님용·업체용 문안 ---------- */
  var Text = {
    intro: function (shop, e) {
      if (shop.villa && e) { var vd = villaFind(e.vName); if (vd) return "[" + villaLabel(vd) + "]\n" + (vd.bf ? shop.tagline.replace("(조식 불포함)", "(조식 포함)") + " " + vd.bf + "." : shop.tagline) + (vd.note ? " " + vd.note + "." : "") + "\n▶ 상세 안내: " + (vd.post ? "https://cafe.naver.com/freetourincebu/" + vd.post : shop.post); } // 고른 풀빌라의 카페 상세 글(없으면 통합버전)
      return "[" + shop.name + "]\n" + shop.tagline + (shop.special ? "\n★ " + B + " 스페셜 혜택: " + shop.special : "") + (shop.post ? "\n▶ " + (shop.postLabel || "상세 안내") + ": " + shop.post : ""); },
    price: function (shop) {
      if (shop.rent) return Rent.price(shop);
      var t = "[" + shop.name + " 요금 안내]\n", hasOff = shop.items.some(function (it) { return it.off; }), hasSp = shop.items.some(function (it) { return it.sp; });
      if (!hasSp) return t + "\n요금은 상품과 인원에 따라 달라 상담 때 정확히 안내해 드립니다." + (shop.post ? "\n▶ 상세 안내: " + shop.post : "");
      if (hasOff) { t += "\n■ 공식 요금 (업체에 직접 예약하실 때)\n"; shop.items.forEach(function (it) { if (it.off) t += "· " + it.label + ": " + priceStr(it.off) + "\n"; }); }
      t += "\n■ " + B + " 스페셜\n";
      shop.items.forEach(function (it) { if (it.sp) t += "· " + it.label + ": " + priceStr(it.sp) + "\n"; });
      t += "\n※ " + D.priceDate + " 기준 요금이며, 금액은 상담을 진행할 때 한 번 더 확인해 드립니다.";
      if (shop.prepayOnsite) t += "\n※ 이 상품은 현장결제 금액도 예약 시 원화로 함께 결제합니다(1페소 = " + state.rate + "원 기준). 입금하실 때 정확한 금액을 다시 확인해 드립니다.";
      return t;
    },
    ask: function () {
      var t = "안녕하세요, " + B + "입니다. 문의해 주셔서 감사합니다.\n\n";
      t += state.cart.map(function (e) { return Text.intro(shopById(e.shopId), e); }).join("\n\n");
      t += "\n\n정확한 견적과 예약 가능 여부를 확인해 드릴 수 있도록, 아래 빈칸을 채워서 보내 주시기 바랍니다.\n";
      // '어디서 보고 오셨나요?' 줄은 예약폼 전부에서 뺌(원장 261127-97 업체·261127-105 숙소·풀빌라·솔타나·비비안)
      state.cart.forEach(function (e, i) {
        var shop = shopById(e.shopId);
        t += "\n■ " + Text.head(e) + "\n" + Text.rows(e, i).filter(function (w) { return w.only !== "quote"; }).map(function (w) { return w.l == null ? w.h + "\n" : w.h + ": " + w.v + "\n"; }).join("");
      });
      return t.trim();
    },
    /* 업체 한 곳의 예약 칸 — 문의 답변(빈칸 양식)과 견적·입금 안내(손님이 채운 예약 내용)가 같은 칸을 쓴다(원장 261127-97).
       한 칸 = { l: 이름, v: 값, h: 문의 답변에 나가는 이름(예시 포함), q: 견적에 나가는 값(채운 것만 나감), only: "ask"(문의 답변에만)·"quote"(견적에만) } */
    /* ■ 머리줄 이름 — 풀빌라는 고른 풀빌라 이름(룸 수) */
    head: function (e) { var s = shopById(e.shopId), vd = s.villa ? villaFind(e.vName) : null; return vd ? villaLabel(vd) : s.name; },
    rows: function (e, i) {
      var shop = shopById(e.shopId), mas = shop.cat === "마사지", pt = pickupTimeShop(shop), R = [];
      var A = function (l, v, h, qv, only) { v = v == null ? "" : String(v); R.push({ l: l, v: v, h: h || l, q: qv == null ? v : String(qv), only: only }); };
      if (shop.villa) { // 풀빌라: 체크인·체크아웃·대표자·인원·아동 나이·항공편·레이트체크아웃·요청 사항(원장 261130-40)
        var vx = villaInfo(e);
        if (!vx.d) A("원하시는 풀빌라", "", null, "", "ask");
        A("체크인 날짜", dateKo(e.date));
        A("체크아웃 날짜", e.date ? dateKo(addDays(e.date, vx.nights)) + " (" + vx.nights + "박)" : "", "체크아웃 날짜(또는 박수)", e.date ? null : vx.nights + "박");
        if (!i) { A("대표자 성함", state.cust.name); if (state.cart.some(function (y) { return showContact(shopById(y.shopId)); })) A("카카오톡 ID 또는 연락처", state.cust.contact); }
        A("인원", vx.pax ? "성인 " + vx.adults + "명" + (vx.kids ? " + 아동 " + vx.kids + "명" : "") : "", "인원(성인 / 아동)");
        A("아동 만 나이", e.ages, vx.kids || !vx.pax ? null : "아동 만 나이(아이가 있으면)");
        A("도착 항공편·시간", e.option);
        A("레이트체크아웃", e.vLateReq || (+e.vLate > 0 ? "원함" : ""), "레이트체크아웃 원하시는지(요금은 풀빌라마다 달라 따로 안내해 드립니다)", null, "ask");
        A("요청 사항", e.note, "요청 사항(조식·바비큐·공항 픽업 등)");
        return R;
      }
      if (shop.rent) { // 렌트카: 날짜·출발·인원·짐·들를 곳·도착·차종·시간·요청 사항(원장 261128-28). 예상 요금은 문의 답변에만(견적엔 [요금]으로)
        var x = rcInfo(e), rr = Calc.entry(e);
        A("이용 날짜", dateKo(e.date));
        if (!i) { A("대표자 성함", state.cust.name); if (state.cart.some(function (y) { return showContact(shopById(y.shopId)); })) A("카카오톡 ID 또는 연락처", state.cust.contact); }
        A("출발 시각", e.time); A("출발 장소", e.pickup);
        A("인원", x.pax ? "성인 " + x.adults + "명" + (x.kids ? " + 아동 " + x.kids + "명" : "") : "", "인원(성인·아동)");
        A("짐(캐리어)", e.luggage, "짐(캐리어) 있으신지");
        A("들를 곳", x.stops.join(" → "), "들를 곳(순서대로)");
        A("도착 장소", e.drop); A("도착 예정 시각", e.rcArrive);
        A("차종", x.car ? x.car[1] + " " + x.cars + "대" : "", "차종(" + shop.cars.map(function (c) { return c[1].replace(/\((\d+인승)\)/, " $1"); }).join(" / ") + ")");
        if (x.trip) A("코스", x.trip[1]); else if (x.ow) A("코스", "편도(" + x.ow.place + ")"); else A("이용 시간", x.hrs ? x.hrs + "시간" : "");
        A("요청 사항", e.note);
        if (!rr.noPrice && rr.lines.length) A("예상 요금", rcTotalStr(rr), null, "", "ask");
        return R;
      }
      var rdAsk = shop.rounds && (isRounds(shop, e) || !shop.items.some(function (it) { return e.q[it.key] > 0; })); // 골프: 라운드마다 한 줄(원장 261125-70)
      if (rdAsk) {
        A(null, "", "라운드마다 한 줄씩 적어 주세요(날짜 / 골프장 / 인원 / 희망 티업 시간 — 여러 번 치시면 2라운드·3라운드 줄을 더해 주세요)", "", "ask");
        (isRounds(shop, e) ? e.rounds : [{}]).forEach(function (rd, j) { A((j + 1) + "라운드", [rd.date ? dateKo(rd.date) : "", courseName(shop, rd.course), +rd.pax ? rd.pax + "명" : "", rd.time || ""].filter(Boolean).join(" / ")); });
      } else A("이용 날짜", dateKo(e.date));
      // 대표자 성함(+연락처)은 첫 업체의 이용 날짜와 인원·코스 사이(원장 261127-97)
      if (!i) { A("대표자 성함", state.cust.name); if (state.cart.some(function (x) { return showContact(shopById(x.shopId)); })) A("카카오톡 ID 또는 연락처", state.cust.contact); }
      if (mas) {
        if (shop.needStart) A("마사지 시작 희망 시간", e.start);
        var mt = paxTotal(shop, e); A("인원과 코스", (mt ? "총 " + mt + "명 → " : "") + Text.courses(e), "인원과 코스(예: 아로마 90분 2명)");
        if (kidIn(shop, e)) A("아동 만 나이", e.ages);
        if (shop.optionLabel) A(shop.optionLabel, e.option);
        if (shop.sitter) A("보모 추가", sitterOf(shop, e) ? sitterStr(sitterOf(shop, e)).replace("보모 ", "") : "", "보모 추가(필요하실 때만 — " + shop.sitter.map(function (x) { return x[0] + "분 " + num(x[1]) + "페소"; }).join(" / ") + ")");
      } else {
        if (shop.timeOptions) A("선택", e.time, "선택(" + shop.timeOptions.join(" / ") + ")");
        else if (!pt && !rdAsk) A("시간", "", null, e.time, "quote"); // '시간(필요 시)' 칸 — 문의 답변엔 없고 견적엔 넣었을 때만
        if (shop.optionLabel) A(shop.optionLabel, e.option);
        // 상품이 많은 업체(골프 18·모뉴멘트 8)는 고른 상품만, 아직 안 골랐으면 빈칸 한 줄(감사 PB-C-14). 견적에는 고른 상품만
        var many = shop.items.length > 6, picked = shop.items.filter(function (it) { return e.q[it.key] > 0; }), pv = picked.map(function (it) { return lab(it, e) + " " + e.q[it.key] + unitOf(it); }).join(" / "), pt2 = paxTotal(shop, e);
        if (pt2) pv += " (총 " + pt2 + "명)";
        if (!rdAsk) { if (many) A("상품·인원", pv); else A("인원", shop.items.map(function (it) { return lab(it, e) + " " + (e.q[it.key] || "") + unitOf(it); }).join(" / ") + (pt2 ? " (총 " + pt2 + "명)" : ""), null, pv); }
        if (shop.paxText) A(shop.paxText, e.paxText);
        if (!shop.noAges) A("아동 만 나이", e.ages);
        if (sitterFlat(shop)) A("보모 추가", sitterOf(shop, e) ? sitterStr(sitterOf(shop, e)).replace("보모 ", "") : "", "보모 추가(영아 전담, 필요하실 때만 — 1명당 " + num(shop.sitter[0][1]) + "페소)");
      }
      if (!noPick(shop, e)) { A("픽업 장소", e.pickup); if (pt) A("픽업 희망 시간", e.time); A("드랍 장소", e.drop); }
      A("요청 사항", e.note);
      if (shop.form === "clubcebu" || shop.form === "lokal") A("예약자 전원 영문 이름·생년월일" + (shop.form === "clubcebu" ? "·성별" : ""), e.roster);
      if (shop.askNote) A(null, "", "\n" + shop.askNote, "", "ask");
      if (shop.infoNote) A(null, "", "\n" + shop.infoNote, "", "ask"); // 문의 답변·견적 두 곳에 같이 나가는 안내(견적은 Text.quote 에서 ※ 줄로 — 원장 261215-46)
      return R;
    },
    /* 견적·입금 안내에 넣는 예약 내용 — 문의 답변 칸 가운데 채운 것만(원장 261127-97) */
    filled: function (e, i) { return Text.rows(e, i).filter(function (w) { return w.only !== "ask" && w.l != null && w.q.trim(); }).map(function (w) { return w.l + ": " + w.q.trim() + "\n"; }).join(""); },
    courses: function (e) { var shop = shopById(e.shopId); if (isRounds(shop, e)) return Calc.entry(e).lines.map(function (l) { return roundHead(l) + " " + courseName(shop, e.rounds[l.rd].course) + " " + l.n + "명" + (l.time ? " (희망 티업 " + l.time + ")" : ""); }).join(" / "); return shop.items.filter(function (it) { return e.q[it.key] > 0; }).map(function (it) { return lab(it, e) + " " + e.q[it.key] + unitOf(it); }).join(", "); },
    quote: function () {
      var c = Calc.cart(), t = "안녕하세요, " + B + "입니다. 요청하신 내용으로 견적을 안내해 드립니다.\n";
      c.rows.forEach(function (r, i) {
        var e = state.cart[i], rdq = isRounds(r.shop, e), shownNote = {};
        // 머리줄 아래에 문의 답변의 예약 내용(날짜·대표자·인원·코스·픽업·요청 사항 등 채운 칸)을 그대로, 그 아래 [요금](원장 261127-97). 날짜·픽업·마사지 시작 시간은 예약 내용 줄로 옮김(감사 PB-B-15)
        var fd = Text.filled(e, i);
        t += "\n■ " + Text.head(e) + (rdq ? " — " + r.lines.length + "라운드" : "") + "\n" + (fd ? fd + "[요금]\n" : "");
        if (r.villa) { t += r.villa.c ? Villa.price(r.villa.c) : "→ 풀빌라를 고르면 요금이 나옵니다.\n"; return; } // 풀빌라 요금·예약금·잔금(원장 261130-40)
        r.lines.forEach(function (l) { // 골프 라운드는 줄 앞에 'N라운드 날짜', 뒤에 희망 티업(원장 261125-70). 같은 안내(카트·캐디피 불포함)는 한 번만
          var nt1 = l.it.note && (!rdq || !shownNote[l.it.note]) ? (shownNote[l.it.note] = 1, "  └ " + l.it.note + "\n") : "";
          t += "· " + (l.rd != null ? roundHead(l) + " " : "") + lab(l.it, e) + " " + l.n + unitOf(l.it) + (l.it.sp ? (l.it.sp.txt ? " — " + l.it.sp.txt : " × (" + priceStr(l.it.sp) + ")") : "") + (l.time ? " · 희망 티업 " + l.time : "") + "\n" + nt1;
        });
        if (r.sitter) t += "· " + sitterStr(r.sitter) + " × (" + priceStr({ on: r.sitter.amt }) + ")\n";
        (r.extra || []).forEach(function (x) { t += "· " + x.label + (x.unit === "팀" ? ": " + priceStr(x.p) : " " + x.n + x.unit + " × (" + priceStr(x.p) + ")") + "\n"; });
        var nt = (r.notes || []).map(function (x) { return "  ※ " + x + "\n"; }).join("");
        if (r.shop.payback) nt += "  ※ " + r.shop.payback + "\n";
        if (r.shop.infoNote) nt += r.shop.infoNote.split("\n").map(function (x) { return "  " + x + "\n"; }).join(""); // 어메이징쇼 티켓 구매·전달 안내(원장 261215-46) // 세친구 페이백(원장 261116-59, 감사 PB-C-12)
        if (r.noPrice) { t += "→ " + (r.shop.quoteNote || "요금은 업체에서 상품·인원에 맞춰 직접 안내해 드립니다.") + "\n" + nt; return; }
        if ((r.shop.allPrepay || r.allPrepay) && !r.sp.on && !r.sp.dep && !r.sp.pre && !r.sp.usd) t += "→ 사전결제 없음 — 이용 당일 식당에서 메뉴 보고 주문하시고 직접 결제해 주세요.\n"; // 비원 현장주문만(12-05)
        else if (r.shop.allPrepay || r.allPrepay) t += "→ 예약 시 전액 결제: " + won(r.payNow) + " (" + peso(r.sp.on) + " 원화 환산, 1페소 = " + state.rate + "원 기준)\n  ※ 환율에 따라 달라질 수 있어, 입금하실 때 정확한 금액을 다시 확인해 드립니다.\n";
        else if (r.shop.prepayOnsite) t += "→ 예약 시 결제: " + won(r.payNow) + " (예약금 " + won(r.sp.dep) + (r.member ? " − 카페 회원 할인 " + won(r.member) : "") + " + 현장결제분 " + peso(r.sp.on) + " 원화 환산 " + won(r.prepayKrw) + ", 1페소 = " + state.rate + "원 기준)\n  ※ 환율에 따라 달라질 수 있어, 입금하실 때 정확한 금액을 다시 확인해 드립니다.\n";
        else t += "→ " + (r.sp.dep || r.sp.pre ? "예약 시 결제 " + nowStr(r.member ? Object.assign({}, r.sp, { dep: r.sp.dep - r.member }) : r.sp) + (r.member ? " (예약금 " + won(r.sp.dep) + "에서 카페 회원 할인 " + won(r.member) + ")" : "") : "예약금 없음") + (onsiteStr(r.sp) ? " / 현장결제 " + onsiteStr(r.sp) : "") + "\n";
        if (r.offKnown && r.lines.length && krwOf(r.off) > krwOf(r.sp)) t += "  (참고: 업체 공식 요금은 " + priceStr(r.off) + "입니다.)\n"; // 공식이 더 싸 보이면 빼기(감사 PB-B-18)
        t += nt;
      });
      var noPay = !c.payNow && !c.pre; // 입금할 금액이 없는 견적(에이스크랩만 등) — 계좌 안내 대신 진행 의사만 받는다(원장 261124-34)
      t += "\n━━━━━━━━━━\n지금 입금하실 금액: " + (noPay ? "없음" : [c.payNow ? won(c.payNow) : "", c.pre ? usd(c.pre) : ""].filter(Boolean).join(" + ")) + "\n"; // 달러만이면 '0원 + 720달러' 대신 '720달러'
      // 12-05(원장 261205-55): 손님 견적에는 회원 혜택 홍보·닉네임 안내 줄을 넣지 않는다 — 할인을 적용한 업체 줄의 '카페 회원 할인 N원'만 남긴다
      if (c.pre) t += fxLine(c.pre).replace("→ 원화로 입금하실 경우", "→ 달러분(" + usd(c.pre) + ")을 원화로 입금하실 경우") + "\n" + (c.payNow ? "→ 원화 합계: " + won(c.payNow + fxKrw(c.pre)) + "\n" : "");
      if (c.later) t += "나중에 입금하실 잔금: " + usd(c.later) + " (체크인 한 달 전까지 — 잔금 한화 금액은 결제하실 때의 현찰 살 때 환율로 다시 안내)\n"; // 더 포트 풀빌라 잔금(원장 261130-40·261130-34)
      if (c.on || c.usd) t += "현장에서 결제하실 금액: " + onsiteStr({ on: c.on, usd: c.usd }) + " (" + (c.rows.some(function (r) { return r.villa; }) && c.rows.every(function (r) { return r.villa || (!r.sp.on && !r.sp.usd) || r.shop.prepayOnsite || r.allPrepay; }) ? (c.rows.some(function (r) { return r.villa && r.villa.c && r.villa.c.late; }) ? "풀빌라에 직접 결제" : "체크인하실 때 풀빌라에 직접 결제") : "이용 당일 업체에 직접 결제") + ")\n";
      t += "━━━━━━━━━━\n\n현재 기준 예약 가능합니다.\n";
      var vp = c.rows.filter(function (r) { return r.shop.vendorPays; }).map(function (r) { return r.shop.name; }); // 결제를 업체가 직접 받는 곳(세친구 — 감사 PB-C-12)
      if (noPay) t += vp.length ? "진행을 원하시면 말씀해 주세요. 업체에 예약을 전달해 드리고, " + vp.join("·") + " 결제는 업체에서 직접 안내해 드립니다.\n" : "진행을 원하시면 말씀해 주세요. 바로 예약을 확정해 드립니다.\n";
      else t += "예약을 진행하시려면 아래 계좌로 입금하신 뒤 입금자 성함을 알려 주세요. 입금이 확인되면 예약을 확정해 드립니다.\n\n[한화 입금] " + S.accounts.krw + "\n[페소 입금] " + S.accounts.php.join(" / ") + "\n";
      var refunds = c.rows.map(function (r, i) { var rf = r.refund || r.shop.refund; return rf ? "· " + Text.head(state.cart[i]) + ": " + rf : ""; }).filter(Boolean); // 풀빌라는 고른 풀빌라 규정(r.refund)
      if (refunds.length) t += "\n[취소·환불 규정]\n" + refunds.join("\n") + "\n";
      if (c.rows.some(function (r) { return !r.noPrice && r.lines.length; })) t += "\n※ " + D.priceDate + " 기준 요금입니다."; // 요금을 안 낸 견적(세친구·에이스크랩만)에는 기준일을 붙이지 않는다(감사 PB-C-19)
      return t.replace(/\n+$/, "");
    },
    after: function (shop, name, e) {
      var who = name || "고객";
      if (shop.rent && e) return Rent.after(shop, e);
      if (shop.villa && e) return Villa.after(shop, e); // 풀빌라: 예약 내용 전부 + 구글맵 위치(원장 261130-40)
      if (shop.afterBy) return reHit(shop.afterBy.match, e && e.option) ? shop.afterBy.yes : shop.afterBy.no; // 어메이징쇼: 솔타나 투숙이면 객실 테이블, 아니면 따로 안내(감사 PB-C-18)
      if (shop.afterOnsite && e && +(e.q || {}).onsite > 0) return (shop.items.some(function (it) { return it.key !== "onsite" && +e.q[it.key] > 0; }) ? shop.afterOnsite.mix : shop.afterOnsite.only); // 비원 현장주문(12-05)
      if (shop.form === "airport" && e && e.date) { // 공항픽업: 한국 출발일·막탄공항 도착 날짜와 시각(원장 261225-125)
        var air = airInfo(e);
        return shop.afterText.replace("\n\n", function () { return "\n\n[항공 일정]\n" + (air.depKo ? "· 한국 출발: " + air.depKo + "\n" : "") + "· 막탄국제공항 도착: " + air.arrKo + (air.min != null ? " (세부 현지 시각)" : "") + "\n\n"; });
      }
      if (shop.afterText) return shop.afterText;
      if (shop.after === "customer_channel") return "★ " + shop.name + " 예약이 완료되었습니다.\n아래 " + (shop.channelName || shop.name) + " 카카오톡 채널로 연락하셔서 \"" + B + "를 통해 " + eul(shop.name) + " 예약한 " + who + "\"이라고 말씀해 주세요. " + (shop.noPickup ? "이용 시간과 준비물" : "픽업 시간과 준비물") + " 등 상세 내용을 업체에서 바로 안내해 드립니다.\n" + (shop.channel || "(업체 채널 주소 확인 필요)") + (shop.meet ? "\n" + shop.meet : "");
      if (shop.after === "vendor_contacts") return "★ " + shop.name + " 예약이 완료되었습니다.\n알려 주신 카카오톡 ID(연락처)로 " + shop.name + "에서 직접 연락드려 " + (shop.vendorPays ? "일정·결제와 " : "") + "픽업 시간과 상세 내용을 안내해 드립니다. 카카오톡 ID 검색 허용과 친구 추가 차단 해제를 꼭 확인해 주세요." + (shop.payback ? "\n" + shop.payback : "");
      if (shop.after === "owner_relays") return "★ " + shop.name + " 예약이 완료되었습니다.\n이용 하루 전에 업체의 상세 안내(" + (shop.relayWhat || (noPick(shop, e) ? "이용 시간·준비물" : "픽업 시간·준비물")) + ")를 이 대화창으로 전달해 드리겠습니다.";
      return "★ " + shop.name + " 예약이 완료되었습니다.\n이용 하루 전 또는 당일 오전까지 픽업 차량 정보를 이 대화창으로 보내 드리겠습니다.";
    },
    done: function () {
      var c = Calc.cart(), paid = c.payNow > 0 || c.pre > 0; // 입금받지 않는 견적(세친구·에이스크랩만)은 '입금 확인' 대신 '접수'(감사 PB-C-12)
      var t = paid ? "입금 확인되었습니다. 감사합니다.\n\n" : "예약 요청이 잘 접수되었습니다. 감사합니다.\n\n";
      t += state.cart.map(function (e) { return Text.after(shopById(e.shopId), state.cust.name ? state.cust.name + "님" : "", e); }).join("\n\n");
      if (state.cart.some(function (e) { var s = shopById(e.shopId); return s && s.cat === "마사지"; })) t += "\n\n※ 마사지 팁은 강제가 아니에요. 드리고 싶으시면 인당 50~100페소면 충분하고, 테라피스트들은 달러보다 페소를 더 좋아합니다."; // 아이디어 ④(원장 261125-74·260909-35)
      t += "\n\n여행 준비 중에 궁금하신 점이 있으면 언제든지 편하게 문의해 주세요.\n항상 최선을 다하는 " + B + "가 되겠습니다. 감사합니다.";
      return t;
    },
    vendorValue: function (key, e, r) {
      var c = state.cust, shop = r.shop;
      /* 클럽세부처럼 현장결제분을 투윙스가 미리 받아 사장님이 업체에 바로 송금하는 곳 — 업체가 현장에서 또 받지 않게(원장 261125-60) */
      var pay = shop.vendorPay || [onsiteStr(r.net) ? (shop.prepayOnsite ? "현장결제분 " + onsiteStr(r.net) + " — 투윙스 선결제 완료, 손님께 받지 마세요" : "현장결제 " + onsiteStr(r.net)) : "", r.net.dep ? "예약금 " + won(r.net.dep) : ""].filter(Boolean).join(", ");
      var extra = e.note ? ". " + e.note : ""; // 짐 보관은 따로 한 줄(원장 261130-58)
      if (key.charAt(0) === "=") return key.slice(1);
      switch (key) {
        case "rounds": // 골프 라운드마다 한 줄(원장 261125-70) — 옛 기록(라운드 없음)은 날짜·티업·골프장 한 줄
          if (!isRounds(shop, e)) return dateKo(e.date) + (e.time ? " · 희망 티업 " + e.time : "") + " · " + Text.courses(e);
          return r.lines.map(function (l) { return "\n" + (l.rd + 1) + ") " + dateKo(l.date) + " " + courseName(shop, e.rounds[l.rd].course) + " " + l.n + "명" + (l.time ? " · 희망 티업 " + l.time : ""); }).join("");
        case "date": return dateKo(e.date);
        case "date+time": return dateKo(e.date) + (e.time ? " (" + e.time + ")" : "");
        case "date+start": return dateKo(e.date) + " / " + e.start;
        case "name": return c.name;
        case "contact": return c.contact;
        case "phone": return /^[\d\s+-]+$/.test(c.contact) ? c.contact : "";
        case "name+contact": return c.name + (c.contact ? " / " + c.contact : "");
        case "name+total": return c.name + " / " + r.pax + "명";
        case "total": return r.pax + "명";
        case "total+pax": var pw = paxWho(e, r); return "총 " + r.pax + "명" + (pw || e.ages ? " (" + [pw, e.ages ? (pw ? "(아동 만 나이: " + e.ages + ")" : "아동 만 나이: " + e.ages) : ""].filter(Boolean).join(" ") + ")" : "");
        case "paxline": return paxVendor(e, r);
        case "pickup": return e.pickup;
        case "drop": return e.drop;
        case "drop+after": return e.drop + " / 끝나고 바로";
        case "pickup/drop": return e.pickup + " / " + e.drop;
        case "pickup+time": return e.pickup + (e.time ? " " + e.time : "");
        case "pickup+time/": return e.pickup + " / " + e.time;
        case "time": return e.time;
        case "airDep": return airInfo(e).depKo; // 공항픽업 한국 출발일(원장 261225-125)
        case "airArr": return airInfo(e).arrKo;
        case "time-": return (e.time || "").replace(/\s*\(.*\)\s*$/, ""); // 괄호 속 출발 시각 빼고 코스만(블루웨이브, 원장 261130-55)
        case "luggage": return e.luggage;
        case "pickInc": return e.pickInc || "(포함/불포함 확인 필요)"; // 워프라운지 픽업 포함 여부(원장 261204-39)
        case "option": return e.option || (shop.form === "weocean" ? "현장에서 선택" : "");
        case "roster": return e.roster;
        case "ages": return e.ages ? "만 " + e.ages : ""; // 아동 나이(헬멧·파라세일링·빅보스 주니어·마사지 아동 코스 — 감사 PB-A-12·B-20)
        case "flight": return shop.flightOpt ? e.option : ""; // 엘스파 웰컴·굿바이팩 항공편(PB-B-13)
        case "paxText": return e.paxText; // 공항 인원(PB-C-13)
        case "courses": return (shop.cat === "마사지" ? "총 " + r.pax + "명 → " : "") + Text.courses(e) + (r.sitter ? " / " + sitterStr(r.sitter) : "");
        case "sitter": return r.sitter ? sitterStr(r.sitter).replace("보모 ", "") : ""; // 호핑 업체폼 '보모 추가' 줄(암스테르담 — 12-31), 없으면 줄이 빠진다
        case "onsite": return onsiteStr(r.net);
        case "pay": return pay;
        case "note": return e.note; // 짐 보관은 따로 한 줄(원장 261130-58)
        case "pay+note": return pay + (pay ? extra : extra.replace(/^\. /, ""));
        case "showpay+note": return r.lines.map(function (l) { return lab(l.it, e) + " " + won(l.it.sp.dep) + "×" + l.n + "명"; }).join(" + ") + " = " + won(r.sp.dep) + extra;
      }
      if (key.indexOf("q:") === 0) { var k = key.slice(2).replace("+ages", ""), n = e.q[k] || 0; return n ? n + "명" + (key.indexOf("+ages") > 0 && e.ages ? " (만 " + e.ages + ")" : "") : "0명"; }
      return "";
    },
    vendor: function (e) {
      if (shopById(e.shopId).rent) return Rent.vendor(e); // 렌트카는 현지 업체 — 영어 한 덩어리(원장 261128-28)
      if (shopById(e.shopId).villa) return Villa.vendor(e); // 풀빌라: 입금 확인·완료와 같은 내용 + 사장님이 업체에 입금하는 금액만(원장 261130-40)
      var shop = shopById(e.shopId), f = D.forms[shop.form], r = Calc.entry(e);
      var sc = showContact(shop);
      return f.title.replace("{shop}", shop.name) + "\n" + f.lines.filter(function (l) { return (sc || (l[1] !== "contact" && l[1] !== "phone")) && !(noPick(shop, e) && /^(pickup|drop)/.test(l[1])) && !(l[1] === "pickInc" && !shop.pickupCheck) && !((l[1] === "ages" || l[1] === "flight" || l[1] === "paxText" || l[1] === "sitter") && !Text.vendorValue(l[1], e, r)) && !(l[1] === "luggage" && shop.noPickup && !e.luggage); }).map(function (l) { return l[0].replace(sc ? "" : " & 연락처", "") + ": " + Text.vendorValue(l[1], e, r); }).join("\n");
    }
  };

  /* ---------- 숙소 계산·문안 ---------- */
  function addDays(iso, n) { var p = iso.split("-"), d = new Date(+p[0], +p[1] - 1, +p[2] + n); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function mdKo(iso) { var p = iso.split("-"); return (+p[1]) + "월 " + (+p[2]) + "일"; }
  // 침실 수(마크업 배수): 2·3·4베드룸·커넥팅·어드조이닝은 침실 수만큼, 이름으로 모르면 1(원장 261009-25·261010-31·261029-140)
  // 이름에 안 드러나는 예외: 제이파크 세부 스위트(침실 2개, 261111-41·261124-23), 큐브9 투베드 스위트·풀빌라 3종(+20달러 고정, 261010-16)
  function bedsOf(h, type) {
    var u = String(type || "").toUpperCase(), n = String(h && h.name || "").toUpperCase();
    if (h && h.bedsFix && h.bedsFix[type] != null) return h.bedsFix[type];
    if (/ADJOINING|CONNECTING/.test(u)) return 2;
    if (/\b(FOUR|4)[ -]?(BEDROOM|BR)\b/.test(u)) return 4;
    if (/\b(THREE|3)[ -]?(BEDROOM|BR)\b/.test(u)) return 3;
    if (/\b(TWO|2)[ -]?(BEDROOM|BR)\b/.test(u)) return 2;
    if (/^JPARK ISLAND/.test(n) && /CEBU SUITE/.test(u)) return 2;
    if (/^CUBE ?9/.test(n) && /TWO BED SUITE|POOL VILLA/.test(u)) return 2;
    return 1;
  }
  // 특별요금(ST.specialRates — 제이파크 3박 특별요금 등, 감사 PB-D-20): 견적 날짜(td)가 판매기간 안, 투숙일(dt)이 투숙기간 안, minN 박 이상일 때 그 객실의 마크업 전 1박 요금
  // 써차지 면제(ST.surWaivers — 마리바고 12/20~24 등 TMJ 업체 공지, 원장 261127-66): TMJ 요금표(hotels.js)는 그대로 두고, 그 숙소·그 써차지·그 날짜면 써차지와 최소박 조건만 빼고 본다
  //   sell = 예약(견적) 날짜 조건 [시작, 끝] — 제이파크 겨울 써차지 $30 은 12/31까지 예약분만 면제(원장 261202-26). td(견적 날짜)를 안 넘기면 sell 있는 면제는 적용하지 않는다
  //   cust = 면제가 들어간 객실 줄에 손님 글로 붙일 말(없으면 손님 글엔 안 나감)
  function sellOk(w, td) { return !w.sell || (!!td && td >= w.sell[0] && td <= w.sell[1]); }
  function surWaiver(h, x, dt, td) { var o = null; (ST.surWaivers || []).forEach(function (w) { if (!o && h.name.indexOf(w.match) >= 0 && (!w.sur || String(x.name || "").toUpperCase().indexOf(w.sur) >= 0) && dt >= w.from && dt <= w.to && sellOk(w, td)) o = w; }); return o; }
  function surWaived(h, x, dt, td) { return !!surWaiver(h, x, dt, td); }
  function spRule(h) { var o = null; if (h) (ST.specialRates || []).forEach(function (x) { if (h.name.indexOf(x.match) === 0) o = x; }); return o; }
  function spRate(h, type, dt, nights, td) {
    var x = spRule(h); if (!x || x.rates[type] == null || nights < (x.minN || 1) || !(td >= x.sell[0] && td <= x.sell[1])) return null;
    if (dt && !(dt >= x.stay[0] && dt <= x.stay[1])) return null;
    return x.rates[type];
  }
  var Stay = {
    hotel: function () {
      var r = state.stay.resort, i = r.hotel; if (i === "" || i == null) return null;
      var h = H.hotels[+i] || null, want = r.hotelName || "";
      if (!want && h && r.name && h.name !== r.name && (r.picks || []).length && !h.rooms.some(function (x) { return x.type === r.picks[0].type; })) want = r.name; // 옛 저장본: 목록 순서가 바뀌어 번호가 다른 숙소를 가리키면 이름으로 다시 찾는다
      if (want && (!h || h.name !== want)) { for (var j = 0; j < H.hotels.length; j++) if (H.hotels[j].name === want) { r.hotel = String(j); return H.hotels[j]; } }
      return h;
    },
    money: function (n, cur) { return cur === "USD" ? usd(n) : cur === "KRW" ? won(n) : peso(n); },
    resort: function () {
      var r = state.stay.resort, h = Stay.hotel(), nights = Math.max(1, +r.nights || 1), cur = h ? h.rooms[0].cur : r.cur;
      var margin = r.margin === "" || r.margin == null ? (ST.resortMargin[cur] || 0) : +r.margin, adults = Math.max(0, +r.adults || 0), kids = Math.max(0, +r.kids || 0);
      var dates = []; if (r.checkin) for (var i = 0; i < nights; i++) dates.push(addDays(r.checkin, i));
      var td = today(), src, all = false;
      if (h) { src = r.picks.length ? r.picks.map(function (p) { var d = h.rooms.filter(function (x) { return x.type === p.type; })[0]; return d ? { def: d, rooms: Math.max(1, +p.rooms || 1) } : null; }).filter(Boolean) : h.rooms.filter(function (x) { return x.cur === cur; }).map(function (d) { return { def: d, rooms: 1 }; }); all = !r.picks.length; }
      else src = r.rows.filter(function (x) { return +x.tmj > 0; }).map(function (x) { return { def: { type: x.type, rate: +x.tmj }, rooms: Math.max(1, +x.rooms || 1) }; });
      var promoSell = h && h.sell && td >= h.sell[0] && td <= h.sell[1];
      var lines = src.map(function (s) {
        var d = s.def, base = 0, sur = 0, surN = 0, promoN = 0, nextN = 0, dynN = 0, spN = 0, surNames = [], wvN = 0, wvC = [], pkN = d.pkgN || 1, minOk = !d.promoMinN || nights >= d.promoMinN, bd = h ? bedsOf(h, d.type) : 1, mg = margin * bd;
        for (var i = 0; i < nights; i++) {
          var dt = dates[i], promo = d.promo && minOk && promoSell && dt && h.stay && dt >= h.stay[0] && dt <= h.stay[1];
          var nx = !promo && h && h.next && dt && dt >= h.next[0] && dt <= h.next[1] && (d.next != null || d.nextDyn);
          var rv = promo ? d.promo : nx ? (d.next || 0) : (d.rate || 0), dy = !promo && (nx ? d.nextDyn : d.dyn), sp = h && dt && !d.pkgN ? spRate(h, d.type, dt, nights, td) : null;
          if (sp != null && (dy || sp < rv)) { rv = sp; spN++; promo = false; nx = false; dy = false; } // 특별요금이 그 날 요금보다 쌀 때만(써차지는 아래에서 그대로 붙음)
          if (dy) dynN++;
          base += rv / pkN + mg; if (promo) promoN++; if (nx) nextN++;
          if (h && dt) h.sur.forEach(function (x) { if (dt >= x.from && dt <= x.to && x.amt[d.type] && (!x.dow || x.dow.indexOf(new Date(dt + "T00:00:00Z").getUTCDay()) >= 0)) { var wv = surWaiver(h, x, dt, td); if (wv) { wvN++; if (wv.cust && wvC.indexOf(wv.cust) < 0) wvC.push(wv.cust); return; } sur += x.amt[d.type] / pkN; surN++; if (surNames.indexOf(x.name) < 0) surNames.push(x.name); } });
        }
        base = Math.round(base); sur = Math.round(sur);
        return { type: d.type, rooms: s.rooms, beds: bd, night1: Math.round((d.rate || 0) / pkN) + mg, base: base * s.rooms, sur: sur * s.rooms, surN: surN, surNames: surNames, promoN: promoN, nextN: nextN, dynN: dynN, spN: spN, wvN: wvN, wvC: wvC, pkgN: d.pkgN || 0, total: (base + sur) * s.rooms, profit: mg * nights * s.rooms };
      });
      var philco = { rows: [], hot: "", early: "" }, PC = window.PB_PHILCO && h ? window.PB_PHILCO.hotels[h.name] : null;
      if (PC && dates.length) {
        philco.hot = PC.hot || "";
        src.forEach(function (sx) {
          var d = sx.def, pr = PC.rooms[d.type]; if (pr == null) return;
          var tm = 0, pp = 0, tsur = 0, anySur = false;
          dates.forEach(function (dt) {
            var promo = d.promo && promoSell && h.stay && dt >= h.stay[0] && dt <= h.stay[1], tv = promo ? d.promo : d.rate, sp = spRate(h, d.type, dt, nights, td);
            tm += sp != null && sp < tv ? sp : tv; pp += pr;
            var ts = 0; h.sur.forEach(function (x) { if (dt >= x.from && dt <= x.to && x.amt[d.type] && (!x.dow || x.dow.indexOf(new Date(dt + "T00:00:00Z").getUTCDay()) >= 0) && !surWaived(h, x, dt, td)) ts += x.amt[d.type]; });
            var ps = ts; if (PC.sur) { ps = 0; PC.sur.forEach(function (x) { if (dt >= x.from && dt <= x.to) ps += x.amt; }); }
            tm += ts; pp += ps; if (ts || ps) anySur = true;
          });
          var row = { type: d.type, rooms: sx.rooms, tmj: tm * sx.rooms, philco: pp * sx.rooms, diff: (tm - pp) * sx.rooms };
          var dd = r.checkin ? Math.round((new Date(r.checkin) - new Date(td)) / 86400000) : -1;
          if (PC.early && PC.early[d.type] != null && dd >= (PC.earlyDays || 45) && !anySur) { var pe = PC.early[d.type] * dates.length * sx.rooms; row.early = pe; row.earlyDiff = row.tmj - pe; }
          if (row.diff > 0 || row.earlyDiff > 0) philco.rows.push(row);
        });
        if (philco.rows.some(function (x) { return x.early; })) philco.early = PC.earlyNote;
      }
      var extras = [], infos = [];
      var ages = String(r.kidAges || "").split(/[^0-9]+/).filter(Boolean).map(Number), agesKnown = kids > 0 && ages.length === kids, ageUnknown = kids > 0 && !agesKnown;
      function cnt(lo, hi) { if (!kids) return 0; if (!agesKnown) return kids; return ages.filter(function (a) { return a >= lo && a <= hi; }).length; }
      // 숙소 아동 연령 상한을 넘는 아이는 성인 요금(마리바고 만 12세 = 성인 261115-60, 솔레아 CHD 5-12Y) — 감사 PB-D-05
      function over(hi) { return agesKnown && hi != null ? ages.filter(function (a) { return a > hi; }).length : 0; }
      function overNote(hi) { var o = agesKnown && hi != null ? ages.filter(function (a) { return a > hi; }) : []; return o.length ? " ※ 만 " + o.join("·") + "세 아동은 성인 요금으로 계산했습니다" : ""; }
      if (h && dates.length) {
        h.gala.forEach(function (g) {
          // 월-일로 맞추되, 같은 월-일 갈라가 연도별로 여럿이면(예 2026-12-31·2027-12-31) 투숙 날짜와 연도까지 같은 것만 쓴다 — 12-14 중복 합산 사고
          var hit = g.to ? dates.filter(function (dt) { return dt >= g.date && dt <= g.to; })[0] : dates.filter(function (dt) { return dt.slice(5) === g.date.slice(5) && (dt === g.date || !h.gala.some(function (o) { return o !== g && !o.to && o.date === dt; })); })[0];
          if (!hit) return;
          var ga = [0, 17], gn = [];
          (ST.galaAge || []).forEach(function (x) { if (h.name.indexOf(x.match) >= 0) ga = [x.lo, x.hi]; });
          (ST.galaNotes || []).forEach(function (x) { if (h.name.indexOf(x.match) >= 0) gn.push(x.note); });
          var kc = cnt(ga[0], ga[1]), ov = over(ga[1]);
          extras.push({ name: "갈라 디너(" + (g.to ? mdKo(g.date) + "~" + mdKo(g.to) + " 지나는 숙박" : mdKo(hit)) + ", 의무)", adult: g.adult, child: g.child, total: (adults + ov) * g.adult + kc * g.child, note: gn.join(" / ") + (kids && ga[0] > 0 ? " ※ 아동 요금 대상: 만 " + ga[0] + "~" + ga[1] + "세" : "") + overNote(ga[1]) });
        });
      }
      var kidCap = h && h.cbfAge ? h.cbfAge[1] : null; if (h) (ST.galaAge || []).forEach(function (x) { if (h.name.indexOf(x.match) >= 0) kidCap = x.hi; });
      var ovK = over(kidCap);
      // 아동 추가(2+3 투숙) — 제이파크: 객실당 아동 2명을 넘는 1명은 엑스트라 베드+조식 1박 40달러, 막내로 계산하고 그 아이는 아동 조식 의무 수에서 뺀다(예약처 12-02, 원장 261202-39)
      var kx = null, xKids = 0, xAges = [], kxChecks = [], kxRooms = (r.picks || []).reduce(function (a, q) { return a + Math.max(1, +q.rooms || 1); }, 0) || 1;
      if (h && kids) (ST.kidExtra || []).forEach(function (x) { if (h.name.indexOf(x.match) >= 0) kx = x; });
      if (kx) {
        var kIn = agesKnown ? ages.filter(function (a) { return kidCap == null || a <= kidCap; }) : null, kN = kIn ? kIn.length : kids;
        xKids = Math.max(0, kN - kx.baseKids * kxRooms);
        if (xKids && (r.picks || []).some(function (q) { return (kx.exceptRooms || []).indexOf(q.type) >= 0; })) { kxChecks.push("아동 " + kN + "명: 고른 객실이 특수 객실(세부 스위트·풀빌라 패밀리)이라 아동 추가 요금을 자동으로 넣지 않았습니다 — 투숙 가능 인원과 추가 요금을 예약처에 확인하세요."); xKids = 0; }
        else if (xKids) {
          if (kIn) xAges = kIn.slice().sort(function (a, b) { return a - b; }).slice(0, xKids);
          if (xKids > kxRooms) kxChecks.push("객실당 아동 추가는 1명까지(성인 2명+아동 3명)입니다 — 아동 " + kN + "명 · " + kxRooms + "객실이라 객실을 늘리거나 예약처에 확인하세요.");
          if (adults + ovK > 2 * kxRooms) kxChecks.push("성인 3명 이상+아동 3명은 확인된 조합이 아닙니다(예약처 확인은 성인 2명+아동 3명) — 예약처에 확인하세요.");
          if (kIn && kIn.some(function (a) { return a >= kx.under; })) kxChecks.push("성인 2명+아동 3명은 아동 모두 만 " + kx.under + "세 미만일 때만 됩니다 — 만 " + kIn.filter(function (a) { return a >= kx.under; }).join("·") + "세 아이가 있어 예약처에 확인하세요.");
          if (+r.ebn > 0) kxChecks.push("3번째 아동 추가분은 자동으로 넣었습니다 — '엑스트라 베드 사용 인원' " + (+r.ebn) + "명이 성인 추가분이 맞는지 확인하세요(아이 몫이면 0으로 두세요).");
        }
      }
      if (h) (ST.mandatory || []).forEach(function (m) { if (h.name.indexOf(m.match) >= 0 && nights >= m.minNights) m.items.forEach(function (it) { var kc = it.ageLo != null ? cnt(it.ageLo, it.ageHi) : kids, ov = it.ageHi != null ? over(it.ageHi) : 0; if (xKids && it.child && it.name.indexOf("아동 조식") >= 0) kc = Math.max(0, kc - (agesKnown ? xAges.filter(function (a) { return a >= it.ageLo && a <= it.ageHi; }).length : xKids)); extras.push({ name: it.name, adult: it.adult, child: it.child, total: ((adults + ov) * it.adult + kc * it.child) * (m.perNight ? nights : 1), note: m.note + (it.adult ? overNote(it.ageHi) : "") }); }); });
      if (xKids) { var kxAmt = function (a) { var v = kx.tiers[0][2]; kx.tiers.forEach(function (t) { if (a >= t[0] && a <= t[1]) v = t[2]; }); return v; }, kxPer = xAges.length ? xAges.reduce(function (a, g) { return a + kxAmt(g); }, 0) : xKids * kx.tiers[0][2]; extras.push({ name: kx.name + " " + xKids + "명 × " + nights + "박", adult: 0, child: Math.round(kxPer / xKids), total: kxPer * nights, note: kx.note }); }
      var pk = h && r.picks && r.picks[0] ? h.rooms.filter(function (x) { return x.type === r.picks[0].type; })[0] : null, ebn = Math.max(0, +r.ebn || 0);
      var checks = []; if (r.reqNote) infos.push("손님 요청사항: " + r.reqNote);
      kxChecks.forEach(function (x) { checks.push(x); }); if (xKids && xAges.length) infos.push("아동 추가(2+3) " + xKids + "명은 막내(만 " + xAges.join("·") + "세) 기준으로 계산했습니다 — TMJ 비고: 3번째 아동 만 7~12세 35달러·만 0~6세 25달러(조식 포함), 1·2번째 아이 중 만 7세 이상은 아동 조식 10달러.");
      if (ageUnknown) checks.push("아동 나이가 입력되지 않았습니다 — 갈라·의무식·아동 조식은 아동 나이로 대상이 갈립니다. 지금은 아동 전원 대상으로 계산했으니 나이를 넣어 확인하세요.");
      if (h) (ST.internalNotes || []).forEach(function (x) { if (h.name.indexOf(x.match) >= 0 && (!x.rooms || ((r.picks || []).length ? r.picks : h.rooms).some(function (q) { return x.rooms.indexOf(q.type) >= 0; }))) checks.push(x.note); }); // rooms: 그 객실을 고른 견적에만(객실을 안 고르면 전체 객실이 나가므로 그 숙소에 해당 객실이 있으면)
      if (h && dates.length) (ST.surWaivers || []).forEach(function (w) { if (w.note && h.name.indexOf(w.match) >= 0 && dates.some(function (dt) { return h.sur.some(function (x) { return dt >= x.from && dt <= x.to && surWaiver(h, x, dt, td) === w; }); }) && checks.indexOf(w.note) < 0) checks.push(w.note); }); // 실제로 면제된 밤이 있을 때만
      if (h && dates.length) (ST.dateChecks || []).forEach(function (x) { if (h.name.indexOf(x.match) >= 0 && sellOk(x, td) && (!x.minN || nights >= x.minN) && (!x.rooms || ((r.picks || []).length ? r.picks : h.rooms).some(function (q) { return x.rooms.indexOf(q.type) >= 0; })) && x.ranges.some(function (rg) { return dates.some(function (dt) { return dt >= rg[0] && dt <= rg[1]; }); })) checks.push(x.note); });
      if (h && extras.some(function (x) { return x.name.indexOf("갈라 디너") === 0; })) {
        if (/TBA|TO BE ADVIS/i.test(h.remark || "")) checks.push("갈라 디너 체크요망: TMJ 비고에 금액·내용이 미정(TBA)으로 표기돼 있습니다. 갈라디너 내용을 숙소에 확인하세요.");
        if (kids && h.gala.some(function (g) { return !g.child; })) checks.push("갈라 디너 체크요망: 아동 갈라 금액이 표에 없습니다(0으로 계산됨). 아동 갈라 요금을 숙소에 확인하세요.");
        if (h.gala.some(function (g) { return g.child > 0 && g.child > g.adult; })) checks.push("갈라 디너 체크요망: 아동 금액이 성인보다 큽니다. 자료 오류일 수 있어 확인하세요.");
      }
      var roomOnly = !!(h && /ROOM ONLY/i.test(h.name));
      if (ovK) checks.push("만 " + ages.filter(function (a) { return a > kidCap; }).join("·") + "세 아동은 이 숙소에서 성인으로 봅니다(아동은 만 " + kidCap + "세까지) — 갈라·의무 식사는 성인 요금으로 넣었습니다. 객실 인원·엑스트라 베드(성인 추가)도 성인 기준으로 확인하세요.");
      if (h && !h.notRoom) {
        var roomCap = (r.picks || []).reduce(function (a, q) { return a + Math.max(1, +q.rooms || 1); }, 0) || 1, adE = adults + ovK;
        if (adE > 2 * roomCap && ebn < adE - 2 * roomCap) checks.push("성인 " + adults + "명" + (ovK ? "(+ 성인으로 보는 아동 " + ovK + "명)" : "") + " · " + roomCap + "객실인데 엑스트라 베드(추가 인원)를 " + ebn + "명으로 넣었습니다 — 객실당 성인 3번째부터 추가 인원 요금(엑스트라 베드 요금과 같음)이 붙습니다. '엑스트라 베드 사용 인원'을 확인하세요.");
      }
      var lock = []; // 복사를 막는 것(손님 글이 틀린 금액으로 나가는 경우) — 감사 PB-D-03·D-07
      if (!h && !src.length) lock.push((r.name ? "'" + r.name + "'은(는) " : "") + "요금표에서 고른 숙소도, 직접 넣은 객실 요금도 없습니다 — 위 목록에서 숙소를 고르거나(요금표에 없으면 '직접 입력') 객실 요금을 넣으세요.");
      if (margin < 0) lock.push("1박당 붙이는 금액이 " + margin + "입니다 — 0보다 작으면 넷가보다 싸게 나갑니다. 칸을 비우면 기본값(" + (ST.resortMargin[cur] || 0) + ")이 들어갑니다.");
      if (h && pk && !h.notRoom) {
        var pkcbf = pk.cbf; if (pkcbf == null) (ST.cbfDefault || []).forEach(function (x) { if (h.name.indexOf(x.match) >= 0) pkcbf = x.cbf; });
        if (h.cbfAge && kids && !extras.some(function (x) { return x.name.indexOf("아동 조식") >= 0; })) {
          if (pkcbf != null) {
            // 숙소별 아동 조식 예외(샹그릴라: 만 6세 이하는 1명만 포함·둘째부터 아동 조식, 2027-01-01~03-31 890페소 — TMJ 비고, 감사 PB-D-06)
            var cr = null; (ST.cbfRules || []).forEach(function (x) { if (h.name.indexOf(x.match) >= 0) cr = x; });
            var undN = cr && cr.under != null && agesKnown ? ages.filter(function (a) { return a <= cr.under; }).length : 0, extraU = cr ? Math.max(0, undN - (cr.freeN || 0)) : 0;
            var cc = cnt(h.cbfAge[0], h.cbfAge[1]) + extraU;
            var perN = (dates.length ? dates : Array.apply(null, Array(nights))).map(function (dt) { var v = pkcbf; if (dates.length) ((cr && cr.byDate) || []).forEach(function (b) { if (dt >= b[0] && dt <= b[1]) v = b[2]; }); return v; });
            var cbfSum = perN.reduce(function (a, v) { return a + v; }, 0), mixed = perN.some(function (v) { return v !== perN[0]; });
            if (pkcbf > 0 && cc) extras.push({ name: "아동 조식(만 " + h.cbfAge[0] + "~" + h.cbfAge[1] + "세" + (extraU ? " + 만 " + cr.under + "세 이하 둘째부터" : "") + ", 사전결제) " + cc + "명 × " + nights + "박", adult: 0, child: perN[0], total: cc * cbfSum, note: "아동 조식은 엑스트라 베드와 별도 요금" + (extraU ? ". 만 " + cr.under + "세 이하 아동은 " + cr.freeN + "명만 조식이 포함됩니다" : "") + (mixed ? ". 1박 아동 조식 요금이 날짜에 따라 다릅니다(" + perN.map(function (v) { return Stay.money(v, cur); }).join(" / ") + ")" : "") });
            else if (pkcbf === 0) { if (roomOnly || /ALA ?CART|A LA CARTE/i.test(h.remark || "")) checks.push("아동 조식: TMJ 표에 0으로 되어 있지만 " + (roomOnly ? "룸온리 요금이라" : "비고에 '알라카르트(현장 주문)'로 적혀 있어") + " 무료가 아닙니다 — 아동 조식이 필요하면 숙소에 금액을 확인하세요."); else infos.push("아동 조식(만 " + h.cbfAge[0] + "~" + h.cbfAge[1] + "세)은 무료입니다(TMJ 표 0)."); }
          } else checks.push("이 객실은 TMJ에 아동 조식 요금 표기가 없어 합계에 넣지 못했습니다 — 숙소에 확인하세요.");
        }
        if (ebn) {
          var ebPN = pk.ebStay && pk.pkgN ? pk.eb / pk.pkgN : pk.eb, ebTxt = (pk.ebNote || "") + " " + (h.ebLabel || ""), ebNotes = [];
          var epOnly = /extra (person|pax) only/i.test(ebTxt);
          if (epOnly) ebNotes.push("침대 없이 인원만 추가되는 요금입니다(엑스트라 베드 없음)");
          else if (/sofa/i.test(ebTxt)) ebNotes.push("소파베드로 제공됩니다");
          else if (/W\/ ?EB|W\/ ?EXTRA ?BED|WITH EXTRA BED/i.test(ebTxt)) ebNotes.push("엑스트라 베드가 포함된 요금입니다");
          if (/subject (to|upon) avail/i.test(ebTxt)) ebNotes.push("엑스트라 베드는 객실 사정에 따라 가능 여부를 확인해 드립니다");
          ebNotes.push(roomOnly ? "룸온리 요금이라 조식은 포함되지 않습니다" : epOnly ? "추가 인원 요금에는 조식이 포함됩니다" : "성인 엑스트라 베드 요금에는 조식이 포함됩니다");
          if (!epOnly && !/subject (to|upon) avail/i.test(ebTxt)) ebNotes.push("침대 가능 여부는 예약 시 확인해 드립니다");
          if (pk.ebNA) checks.push("이 객실은 TMJ 표에 엑스트라 베드·추가 인원이 '불가(N/A)'로 되어 있어 합계에 넣지 않았습니다 — 다른 객실을 고르거나 숙소에 확인하세요.");
          else if (pk.eb > 0) extras.push({ name: (epOnly ? "추가 인원(침대 없음)" : ebKo((h.ebLabel || "엑스트라 베드").replace(/\s*\(.*$/, ""))) + " " + ebn + "명 × " + nights + "박", adult: Math.round(ebPN), child: 0, total: Math.round(ebn * ebPN * nights), note: ebNotes.join(". ") });
          else checks.push("이 객실은 TMJ 표에 엑스트라 베드 요금이 " + (pk.eb === 0 ? "0으로" : "없게") + " 표기돼 합계에 넣지 못했습니다 — 숙소에 확인하세요.");
        }
      }
      var exTotal = extras.reduce(function (a, x) { return a + x.total; }, 0), minWarn = [], MIN = /MIN\.?\s*(?:OF\s*)?(\d+)\s*N/i, mm;
      if (h) {
        if ((mm = MIN.exec(h.name)) && nights < +mm[1]) minWarn.push("이 숙소는 최소 " + mm[1] + "박부터 예약됩니다(지금 " + nights + "박).");
        h.sur.forEach(function (x) { var m2 = MIN.exec(x.name); if (m2 && nights < +m2[1] && dates.some(function (dt) { return dt >= x.from && dt <= x.to && !surWaived(h, x, dt, td); })) minWarn.push(x.name.replace(/\s*\(.*$/, "") + " 기간(" + x.from + " ~ " + x.to + ")은 최소 " + m2[1] + "박입니다(지금 " + nights + "박)."); });
      }
      var hardWarn = [], remarkLines = [];
      lines.forEach(function (x) {
        if (x.dynN) checks.push("다이나믹 요금 체크요망: '" + x.type + "'은(는) TMJ에 정해진 요금이 없습니다 — " + x.dynN + "박분 객실 요금이 합계에 빠져 있습니다. TMJ에 로그인해 그 날짜 요금을 확인하고 견적에 넣으세요(손님 글에는 '요금 확인 후 안내'로 나갑니다).");
        if (x.pkgN && x.pkgN !== nights) hardWarn.push("'" + x.type + "'은(는) " + x.pkgN + "박 패키지 요금입니다(지금 " + nights + "박) — 합계는 1박 환산값이라 맞지 않습니다. 박수를 " + x.pkgN + "박으로 맞추거나 다른 객실을 고르세요.");
        if (x.nextN) infos.push(x.type + ": " + x.nextN + "박은 다음 요금 기간(" + h.next[0] + " ~ " + h.next[1] + ") 요금을 적용했습니다.");
      });
      var spr = spRule(h);
      if (spr && td >= spr.sell[0] && td <= spr.sell[1]) {
        if (lines.some(function (x) { return x.spN; })) infos.push(spr.name + "(" + spr.sell[1].slice(5).replace("-", "/") + "까지 예약, " + spr.stay[1] + " 투숙분까지, " + spr.minN + "박 이상)을 적용했습니다 — 써차지는 그대로 붙습니다. " + (spr.note || ""));
        else if (nights < spr.minN && src.some(function (s) { return spr.rates[s.def.type] != null; })) infos.push(spr.minN + "박 이상이면 " + spr.name + "이 적용됩니다(" + spr.sell[1].slice(5).replace("-", "/") + "까지 예약) — 지금 " + nights + "박이라 정상 요금으로 계산했습니다.");
      }
      if (h && dates.length) {
        var first = dates[0], last = dates[dates.length - 1], rng = function (a) { return a && a.length === 2 && (first < a[0] || last > a[1]); };
        var vm = (h.valid || "").match(/(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/), vrng = vm ? [vm[1], h.next ? h.next[1] : vm[2]] : null;
        // 정상가 유효기간(vrng)이 있으면 Sell·Stay 는 프로모 기간일 뿐 — 그 밖의 날짜는 정상가로 맞게 계산되므로 경고하지 않고 안내만(사장님 2026-11-19, 원장 261119-33)
        if (rng(h.stay) && !vrng) hardWarn.push("이 요금표는 " + h.stay[0] + " ~ " + h.stay[1] + " 투숙분만 해당합니다. 선택한 날짜(" + first + " ~ " + last + ")가 범위를 벗어나 요금과 서차지·갈라가 맞지 않을 수 있습니다.");
        else if (rng(h.stay) && !rng(vrng) && src.some(function (s) { return s.def.promo; })) infos.push("프로모 요금은 " + h.stay[0] + " ~ " + h.stay[1] + " 투숙분만 적용됩니다 — 그 밖의 날짜는 정상가로 계산했습니다.");
        if (rng(vrng)) hardWarn.push("이 요금표의 유효기간은 " + vrng[0] + " ~ " + vrng[1] + "입니다. 선택한 날짜(" + first + " ~ " + last + ")가 범위를 벗어나 새 요금표가 필요합니다.");
        var peak = dates.some(function (dt) { var md = dt.slice(5); return md >= "12-20" || md <= "01-05"; });
        if (peak && !h.sur.length && !h.gala.length) hardWarn.push("연말연시(12/20~1/5) 날짜인데 이 요금표에는 서차지·갈라 디너 자료가 없습니다. 아래 TMJ 비고를 확인하고, 필요하면 TMJ에서 연말 요금을 다시 확인하세요.");
        if (/TBA|TO BE ADVISE|BEST AVAILABLE RATE|BAR\b/i.test(h.remark || "") && peak) hardWarn.push("TMJ 비고에 '정해지지 않음(TBA)·성수기 별도(BAR)' 표시가 있습니다. 연말 날짜는 TMJ에서 정확한 금액을 확인하세요.");
        var fam = (h.name || "").replace(/\s*\(.*$/, "").replace(/\s+(PKG|PACKAGE|BUFFET|\(.*)$/i, "").trim().toUpperCase().split(/\s+/), alts = [];
        fam = (/^(THE|BE|LA|BEST|CASA|CROWN|COPENHAGEN|HENANN|COSTABELLA)$/.test(fam[0]) && fam.length > 1 ? fam[0] + " " + fam[1] : fam[0]);
        // 대안 요금표는 같은 지역만(보홀 솔레아 코스트를 막탄 솔레아 대안으로 내지 않게, 감사 PB-D-21)
        if (hardWarn.length) H.hotels.forEach(function (o, oi) { if (o === h || o.region !== h.region || o.name.toUpperCase().indexOf(fam) !== 0) return; var ok = true, ms = (o.valid || "").match(/(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/); if (o.stay) ok = !(first < o.stay[0] || last > o.stay[1]); else if (ms) ok = !(first < ms[1] || last > ms[2]); if (ok && (o.sur.length || o.gala.length)) alts.push(o.name); });
        if (alts.length) hardWarn.push("같은 숙소의 다른 요금표 중 이 날짜를 포함하고 서차지·갈라 자료가 있는 것: " + alts.join(" / "));
      }
      if (h) (h.remark || "").split(/\n/).forEach(function (ln) { if (/EXTRA|ADDITIONAL|CHILD|BREAKFAST|BFAST|B\/F|ADULT|SURCHARGE|CHARGE|MANDATORY|GALA/i.test(ln) && ln.trim().length > 6) remarkLines.push(ln.trim()); });
      var rr = state.stay.resort, sig = [rr.hotel, rr.checkin, rr.nights, rr.adults, rr.kids, rr.kidAges, rr.ebn, (rr.picks || []).map(function (q) { return q.type + "x" + q.rooms; }).join(",")].join("|"), needOk = !!(h && (checks.length || hardWarn.length || remarkLines.length || h.sur.length || h.gala.length || (dates.length && dates.some(function (dt) { var md = dt.slice(5); return md >= "12-20" || md <= "01-05"; })))); var peakAsk = dates.some(function (dt) { var mo = dt.slice(5, 7); return mo === "12" || mo === "01"; }) || (r.checkin && /-(12|01)-/.test(addDays(r.checkin, nights))) || lines.some(function (x) { return x.sur > 0; }); // 원장 261118-68: 12~1월 견적 전부 + 써차지 붙는 다른 달
      return { philco: philco, lock: lock, peakAsk: !!peakAsk, overKids: ovK, checks: checks, galaHit: extras.some(function (x) { return x.name.indexOf("갈라 디너") === 0; }), infos: infos, hardWarn: hardWarn, remarkLines: remarkLines, needOk: needOk, sig: sig, okDone: needOk && rr.okSig === sig, h: h, lines: lines, all: all, nights: nights, margin: margin, cur: cur, adults: adults, kids: kids, extras: extras, exTotal: exTotal, minWarn: minWarn, dated: !!dates.length,
        total: lines.reduce(function (a, x) { return a + x.total; }, 0) + exTotal, profit: lines.reduce(function (a, x) { return a + x.profit; }, 0) };
    },
    resortText: function () {
      var r = state.stay.resort, c = Stay.resort(), m = function (n) { return Stay.money(n, c.cur); };
      var hs = hotelShow(r.name); // TMJ 내부 이름 대신 한글 이름(영문)·'최소 N박'(감사 PB-D-15)
      var t = "안녕하세요, " + B + "입니다. 문의하신 숙소 요금을 안내해 드립니다.\n\n■ " + (hs.name || "(숙소명)") + "\n" + (r.checkin ? "체크인 " + dateKo(r.checkin) + " · " : "") + c.nights + "박" + (c.adults || c.kids ? " · 성인 " + c.adults + "명" + (c.kids ? " + 아동 " + c.kids + "명" : "") : "") + (hs.min > 1 ? " (최소 " + hs.min + "박부터 예약되는 숙소입니다)" : "") + "\n";
      var dynAny = c.lines.some(function (x) { return x.dynN; });
      c.lines.forEach(function (x) {
        if (x.dynN) { t += "· " + (x.type || "객실") + (x.rooms > 1 ? " " + x.rooms + "객실" : "") + ": " + c.nights + "박 요금은 확인 후 다시 안내해 드립니다\n"; return; }
        t += "· " + (x.type || "객실") + (x.rooms > 1 ? " " + x.rooms + "객실" : "") + ": " + c.nights + "박 " + m(x.total);
        var d = [];
        var wkN = x.surNames.filter(function (n) { return /WEEKEND/i.test(n); }).length;
        if (x.sur) d.push("객실 요금 " + m(x.base) + " + " + (wkN && wkN === x.surNames.length ? "주말(금·토 숙박) 추가 요금 " : wkN ? "성수기·주말 추가 요금 " : "성수기 추가 요금 ") + m(x.sur) + "(" + x.surN + "박 해당)");
        else if (c.nights > 1 || x.rooms > 1) d.push("1박 " + m(Math.round(x.base / c.nights / x.rooms)) + " 기준");
        if (x.promoN) d.push("프로모션 요금 적용");
        if (x.spN) d.push((spRule(c.h) || {}).name + " 적용" + (x.spN < c.nights ? "(" + x.spN + "박)" : ""));
        if (x.wvN && x.wvC.length) d.push(x.wvC.join(", "));
        t += (d.length ? " (" + d.join(", ") + ")" : "") + "\n";
      });
      c.extras.forEach(function (x) { var ch = c.kids ? x.child : 0; if (!x.adult && !ch) return; t += "· " + x.name + ": " + (x.adult ? "성인 1인 " + m(x.adult) : "") + (ch ? (x.adult ? " / " : "") + "아동 1인 " + m(ch) : "") + (x.total ? " → " + m(x.total) : "") + (x.note ? " ※ " + x.note : "") + "\n"; });
      if (!c.all && c.lines.length && !dynAny) t += "\n→ 합계 " + m(c.total) + "\n" + (c.cur === "USD" ? fxLine(c.total) + "\n" : "");
      t += "\n※ 객실당 요금이며 " + (c.h && /ROOM ONLY/i.test(c.h.name) ? "조식은 포함되어 있지 않습니다(룸온리)" : "조식이 포함되어 있습니다") + ".\n" + (c.peakAsk ? "※ 성수기 기간이라 예약 확정 전에 리조트 금액(성수기 추가요금 포함)을 한 번 더 확인해 드립니다.\n" : "") + (c.dated ? "" : "※ 성수기·연휴에는 추가 요금이 붙을 수 있어, 날짜가 정해지면 정확한 금액을 다시 안내해 드립니다.\n") + "※ " + (c.h && H.date ? dateKoPlain(H.date) : D.priceDate) + " 기준 요금이며, 예약을 진행할 때 정확한 금액을 한 번 더 확인해 드립니다.\n\n" + ST.resortSteps; // 기준일 = TMJ 요금표 날짜(감사 PB-D-18)
      return t;
    },
    resortAsk: function () {
      var r = state.stay.resort, c = Stay.resort(), picked = r.picks.length || !c.h;
      return "안녕하세요, " + B + "입니다. 문의해 주셔서 감사합니다.\n정확한 요금과 예약 가능 여부를 확인해 드릴 수 있도록, 아래 빈칸을 채워서 보내 주시기 바랍니다.\n\n" +
        ["숙소: " + (r.name || ""), "체크인 날짜: " + dateKo(r.checkin), "체크아웃 날짜(또는 박수): " + (r.checkin ? dateKo(addDays(r.checkin, c.nights)) + " (" + c.nights + "박)" : ""),
          "객실 타입: " + (picked ? c.lines.map(function (x) { return x.type; }).join(", ") : ""), "객실 수: " + (picked ? c.lines.map(function (x) { return x.rooms + "객실"; }).join(", ") : ""),
          "인원(성인 / 아동): " + (r.checkin || picked ? "성인 " + c.adults + "명" + (c.kids ? " / 아동 " + c.kids + "명" : "") : ""),
          "아동 나이(만 나이, 아동별로 · 없으면 '없음'): " + (r.kidAges ? r.kidAges.split(/[^0-9]+/).filter(Boolean).map(function (n) { return n + "세"; }).join(", ") : ""),
          "대표자 영문 성함(여권과 동일): ", "카카오톡 ID 또는 연락처: " + (state.stay.cust.contact || ""), "요청 사항(침대 타입·공항 픽업 등): "].join("\n");
    },
    /* 풀빌라 탭(원장 261130-45): 옵션샵 목록이 아니라 숙소 화면 풀빌라 탭에서 견적·예약 작성과 똑같은 ①~④ 글을 만든다.
       숙소 칸·숙소 손님 정보로 견적 한 건(e)을 잠깐 만들어 같은 글 함수(Text·Villa)에 넘긴다 — 계산·문구가 한 곳에만 있게 */
    villaEntry: function () {
      var v = state.stay.villa, d = (ST.villas || [])[+v.idx] || (ST.villas || [])[0], n = function (x) { return +x > 0 ? +x + "명" : ""; };
      return { shopId: "villa", date: v.checkin || "", time: "", start: "", q: {}, ages: v.ages || "", pickup: "", drop: "", luggage: "", option: v.flight || "", roster: "", note: v.note || "", sitter: "", sitterN: "", paxText: "",
        vName: d ? villaLabel(d) : "", vNights: Math.max(1, parseInt(v.nights, 10) || 1) + "박", vProfit: villaProfitOf(v.profit) + "달러", vAdults: n(v.adults), vKids: n(v.kids), vLate: v.late || "", vLateReq: v.lateReq || "", vMap: "" };
    },
    villaRun: function (fn, withContact) { // withContact: ① 문의 답변에만 연락처 줄(업체폼·완료 글엔 안 넣음 — 견적 쪽 기본과 같게)
      var kc = state.cart, ku = state.cust, sc = state.stay.cust, e = Stay.villaEntry();
      state.cart = [e]; state.cust = { name: sc.name || "", contact: withContact ? sc.contact || "" : "", useContact: !!withContact, member: false, nick: "" };
      try { return fn(e); } finally { state.cart = kc; state.cust = ku; }
    },
    villaAsk: function () { return Stay.villaRun(function () { return Text.ask(); }, true); },
    villaText: function () { return Stay.villaRun(function () { return Text.quote(); }); },
    villaDone: function () { return Stay.villaRun(function () { return Text.done(); }); },
    villaVendor: function () { return Stay.villaRun(function (e) { return Text.vendor(e); }); },
    villaWarns: function () { return Stay.villaRun(function (e) { return Calc.entry(e).warns || []; }); },
    /* 풀빌라 금액 — 1박 수익은 50·40 중 사장님이 고르고(원장 261130-40), 예약금은 더 포트 50% / 그 밖 1박치 */
    villa: function () {
      var v = state.stay.villa, d = ST.villas[+v.idx] || ST.villas[0];
      var c = villaCalc({ d: d, nights: v.nights, profit: v.profit, checkin: v.checkin, late: v.late }), warn = [];
      if (c.full) warn.push("체크인까지 한 달이 안 남아 더 포트 잔금 기한(" + dateKo(c.due) + ")이 지났습니다 — 전액을 한 번에 받도록 계산했습니다.");
      if (v.checkin && v.checkin < today()) warn.push("체크인 날짜(" + v.checkin + ")가 오늘보다 앞입니다 — 날짜를 확인하세요.");
      c.lock = []; c.warn = warn; c.blank = false;
      return c;
    },
    sol: function () {
      var s = state.stay.sol, p = ST.soltana.filter(function (x) { return x.key === s.key; })[0] || ST.soltana[0], tier = ST.soltanaTiers.filter(function (x) { return x.key === s.tier; })[0] || ST.soltanaTiers[0], off = ST.soltanaTiers[0], A = ST.soltanaAdd;
      var rooms = Math.max(1, +s.rooms || 1), nights = p.room ? Math.min(ST.soltanaMaxNights, Math.max(1, +s.nights || 1)) : 0, aA = +s.addAdult || 0, aK = +s.addKid || 0, aB = +s.addBaby || 0, kB = +s.kidBed || 0, kF = +s.kidBf || 0, bfPax = nights ? (+s.bfPax || 0) : 0;
      var hasIn = p.pack === "in" || p.pack === "inout", hasOut = p.pack === "out" || p.pack === "inout";
      var one = function (t) { return (p.pack ? t.price[p.pack] : 0) + nights * t.price.room; };
      var ex = []; // 추가 요금 줄: [설명, 금액]
      if (aA && hasIn) ex.push(["입국팩 성인 추가 " + aA + "명 × " + usd(A.in.adult) + " (조식·엑스트라베드 포함)", aA * A.in.adult]);
      if (aK && hasIn) ex.push(["입국팩 아동 추가(만 7~11세) " + aK + "명 × " + usd(A.in.kid) + " (조식·엑스트라베드 포함)", aK * A.in.kid]);
      if (aA && nights) ex.push(["룸온리 성인 추가 " + aA + "명 × " + usd(A.room.adult) + " × " + nights + "박 (엑스트라베드 포함, 조식 불포함)", aA * A.room.adult * nights]);
      if (bfPax) ex.push(["룸온리 조식 추가 " + bfPax + "명 × " + usd(A.room.breakfast) + " × " + nights + "박", bfPax * A.room.breakfast * nights]);
      if (aA && hasOut) ex.push(["출국팩 성인 추가 " + aA + "명 × " + usd(A.out.adult) + " (엑스트라베드 포함)", aA * A.out.adult]);
      if (kB && hasIn) ex.push(["입국팩 아이 엑스트라베드 요청(만 6세 이하) " + kB + "개 × " + usd(A.in.kidBed), kB * A.in.kidBed]);
      if (kF && hasIn) ex.push(["입국팩 아이 조식 요청(만 6세 이하) " + kF + "인분 × " + usd(A.in.kidBf), kF * A.in.kidBf]);
      if (kB && hasOut) ex.push(["출국팩 아이 엑스트라베드 요청 " + kB + "개 × " + usd(A.out.kidBed), kB * A.out.kidBed]);
      var extra = ex.reduce(function (a, x) { return a + x[1]; }, 0), total = +s.totalPax || 0, warn = [];
      if (total > rooms * ST.soltanaMaxPax) warn.push("객실당 최대 " + ST.soltanaMaxPax + "명까지입니다. 총 " + total + "명이면 객실이 " + Math.ceil(total / ST.soltanaMaxPax) + "개 이상 필요합니다.");
      else if (total > rooms * ST.soltanaStdPax) warn.push("객실 기준 인원은 최대 " + ST.soltanaStdPax + "명입니다. " + ST.soltanaMaxPax + "명은 손님이 좁아도 괜찮다고 할 때만 받습니다.");
      /* 엑베는 객실당 무조건 1개(원장 261110-36). 퀸사이즈라 한 개에 성인 2명 또는 아동 2명까지 — 만 7세+ 아동 2명이어도 엑베 1개(사장님 11-25, 원장 261125-68).
         추가 인원 요금은 지금처럼 인당. 필요한 엑베 = 추가 인원 2명당 1개 + 아이 엑베 요청 수, 이게 객실 수를 넘으면 잠금 */
      var lock = [], exP = aA + (hasIn ? aK : 0), needBeds = Math.ceil(exP / 2) + kB;
      if ((kB || aA) && needBeds > rooms) lock.push("엑스트라베드는 객실당 1개까지입니다(퀸사이즈 — 한 개에 성인 2명 또는 아동 2명까지). 지금 추가 인원 " + exP + "명" + (kB ? " + 아이 엑스트라베드 요청 " + kB + "개" : "") + "이면 엑스트라베드가 " + needBeds + "개 필요해 객실 수(" + rooms + "개)를 넘습니다 — 객실을 늘리거나 인원 구성을 바꿔 주세요.");
      if (kF && !hasIn) warn.push("아이 조식 6달러는 입국팩에만 있습니다(룸온리 조식은 아래 '룸온리 조식 추가'로).");
      if (kF > aB) warn.push("아이 조식 요청(" + kF + "인분)이 만 7세 미만 아동 수(" + aB + "명)보다 많습니다 — 인원을 확인해 주세요.");
      if (kB && !hasIn && !hasOut) warn.push("아이 엑스트라베드 10달러는 입국팩·출국팩에만 있습니다(룸온리만이면 고르지 않습니다).");
      if (nights >= 7 && ST.soltanaMonth) warn.push("룸온리 " + nights + "박이면 객실당 " + usd(nights * tier.price.room) + "(약 " + won(fxKrw(nights * tier.price.room)) + ")입니다 — 한달살기는 객실당 " + won(ST.soltanaMonth.krw) + "(30일 미만 기준, 첫날 공항 픽업·마지막 날 드랍·청소 포함). 아래 '한달살기 계산'으로 비교해 같이 안내해 보세요(아이디어 ③, 원장 261125-74).");
      var parts = []; if (p.pack) parts.push(ST.soltana.filter(function (x) { return x.key === p.pack; })[0].name + " " + usd(tier.price[p.pack])); if (nights) parts.push("룸온리 " + nights + "박 × " + usd(tier.price.room));
      var c = { p: p, tier: tier, price: one(tier), official: one(off), parts: parts.join(" + "), rooms: rooms, nights: nights, hasIn: hasIn, hasOut: hasOut, aA: aA, aK: aK, aB: aB, kB: kB, bfPax: bfPax, ex: ex, extra: extra,
        beds: Math.min(rooms, exP + ((hasIn || hasOut) ? kB : 0)), freeKid: (aK && (nights || hasOut)) || aB, room: one(tier) * rooms, warn: warn, lock: lock, rate: +state.fx || S.usdRate };
      c.total = c.room + extra; c.krw = fxKrw(c.total);
      return c;
    },
    /* 솔타나 한달살기 계산(아이디어 ③, 원장 261120-58·261125-74·261125-147): 객실당 110만원(30일까지) + 30일 넘긴 날(며칠이면 하루 50달러, 보름 55만원, 두 달 가까이 110만원 — 원장 261227-57, 구간은 shops.js overSteps)
       + 객실당 3~4명이면 엑베 한 달 50달러 + 30일 넘긴 날 엑베 박당 10달러 */
    month: function () {
      var m = Stay.monthBase(); if (!m) return null;
      var M = m.M, over = Math.min(m.over, M.maxDays - M.days), step = M.overSteps.filter(function (x) { return over >= x.from; }).pop() || { krw: 0, covers: 0 };
      m.rest = m.over - over; m.over = over; m.overKrw = step.krw; m.overBlock = Math.min(over, step.covers); m.overDays = over - m.overBlock; m.bedOver = m.bed ? over * M.overBedUsd : 0; // overBlock = 묶음 금액에 든 날, overDays = 하루씩 더하는 날
      m.krw = (M.krw + m.overKrw) * m.rooms; m.usdAdd = (m.overDays * M.overUsd + m.bed + m.bedOver) * m.rooms;
      if (m.rest) m.warn.push(M.maxDays + "일을 넘는 " + m.rest + "일은 정해진 요금이 없습니다 — 아래 합계는 " + M.maxDays + "일까지의 금액이고, 손님 글에는 '날짜에 맞춰 따로 안내'로 적힙니다. 나머지 금액은 직접 정해 주세요.");
      return m;
    },
    monthBase: function () { // 한 달 요금·엑베·같은 기간 룸온리. 30일 넘긴 날의 금액은 위 month 가 구간표로 다시 계산한다
      var s = state.stay.sol, M = ST.soltanaMonth; if (!M) return null;
      var days = Math.max(1, Math.min(120, Math.round(+s.mDays || M.days))), rooms = Math.max(1, +s.mRooms || 1), pax = Math.max(1, Math.min(M.maxPax, +s.mPax || 2));
      var over = Math.max(0, days - M.days), bed = pax >= M.bedFrom ? M.bedUsd : 0, bedOver = bed && over ? over * (M.overBedUsd || 0) : 0, krw = M.krw * rooms, usdAdd = (over * M.overUsd + bed + bedOver) * rooms;
      var ro = days * ST.soltanaTiers[0].price.room * rooms, warn = []; // 같은 기간 룸온리(1박 50달러, 청소·공항 픽드랍 없음) 비교
      if (days < M.days) warn.push(days + "일도 한달살기 요금은 30일과 같은 " + won(M.krw) + "입니다(30일 미만 기준). 같은 기간 룸온리는 " + usd(ro) + "(약 " + won(fxKrw(ro)) + ")" + (fxKrw(ro) < krw ? " — 룸온리가 더 쌉니다. 청소·공항 픽드랍 포함 여부를 같이 말씀드리세요." : "입니다."));
      return { days: days, rooms: rooms, pax: pax, over: over, bed: bed, bedOver: bedOver, krw: krw, usdAdd: usdAdd, roomOnly: ro, warn: warn, M: M };
    },
    monthText: function () {
      var s = state.stay.sol, m = Stay.month(); if (!m) return "";
      var M = m.M, per = m.rooms > 1 ? " × " + m.rooms + "객실" : "", man = function (n) { return (n / 10000).toLocaleString("ko-KR") + "만원"; };
      var t = "안녕하세요, 솔타나콘도텔입니다. 한달살기 요금을 안내해 드립니다.\n\n■ 솔타나콘도텔 한달살기" + (s.mIn ? " — " + dateKo(s.mIn) + " 입실" : "") + "\n";
      t += "· " + m.days + "일 · " + m.rooms + "객실 · 객실당 " + m.pax + "명\n";
      t += "· 한 달(30일까지) 정상가 " + man(M.official) + " → 투윙스 프로모 " + man(M.krw) + per + (m.rooms > 1 ? " = " + won(M.krw * m.rooms) : "") + "\n";
      if (m.overKrw) t += "· 30일을 넘긴 " + m.overBlock + "일 추가 " + man(m.overKrw) + per + (m.rooms > 1 ? " = " + won(m.overKrw * m.rooms) : "") + "\n";
      if (m.overDays) t += "· " + (m.overKrw ? "그 뒤 " : "30일을 넘긴 ") + m.overDays + "일 × " + usd(M.overUsd) + per + " = " + usd(m.overDays * M.overUsd * m.rooms) + "\n";
      if (m.bed) t += "· 엑스트라베드(객실당 3~4명) 한 달 " + usd(M.bedUsd) + per + " = " + usd(M.bedUsd * m.rooms) + "\n";
      if (m.bedOver) t += "· 30일을 넘긴 " + m.over + "일 엑스트라베드 × " + usd(M.overBedUsd) + per + " = " + usd(m.bedOver * m.rooms) + "\n";
      t += "→ " + (m.rest ? M.maxDays + "일까지 합계 " : "합계 ") + won(m.krw) + (m.usdAdd ? " + " + usd(m.usdAdd) + "\n" + fxLine(m.usdAdd).replace("→ 원화로 입금하실 경우", "→ 달러분(" + usd(m.usdAdd) + ")을 원화로 입금하실 경우") + "\n→ 원화 합계: " + won(m.krw + fxKrw(m.usdAdd)) : "") + "\n";
      if (m.rest) t += "· " + M.maxDays + "일을 넘는 " + m.rest + "일 요금은 날짜에 맞춰 따로 안내해 드리겠습니다.\n";
      if (m.over) t += "※ " + M.flex + "\n";
      t += "\n[포함] " + M.incl.join(" · ") + "\n[불포함] " + M.excl.join(" · ") + "\n";
      t += "\n※ 한 객실에 성인 2명 + 아동 2명 또는 성인 3명 + 아동 1명까지 묵으실 수 있습니다.\n※ " + ST.soltanaNote + "\n※ " + D.priceDate + " 기준 요금입니다.\n[한화 입금] " + S.accounts.krw + "\n\n원하시는 입실 날짜와 인원 구성을 알려 주시면 예약 가능 여부를 바로 확인해 드리겠습니다.";
      return t;
    },
    solNote: function () { var s = state.stay.sol, c = Stay.sol(); return [ST.soltanaNote, c.beds ? "퀸사이즈 엑스트라베드 " + c.beds + "개 포함" : "", s.note].filter(Boolean).join(". "); },
    solAsk: function () {
      var s = state.stay.sol, c = Stay.sol(), L = [[c.hasIn ? "☝투숙타입&한국 출발 날짜(입국팩은 세부 도착일이 아니라 한국에서 출발하는 날)" : "☝투숙타입&체크인날짜", c.p.name + (s.checkin ? " / " + dateKo(s.checkin) : "")], ["☝이용항공편명", s.flight], ["☝각방당 인원구성(아동은 만 나이)", s.pax], ["☝대표자 영문성함", s.ename]];
      c.p.times.forEach(function (label, i) { L.push(["☝" + label, i ? s.t2 : s.t1]); });
      L.push(["☝특이사항", Stay.solNote()]);
      return "안녕하세요, 솔타나콘도텔입니다. 문의해 주셔서 감사합니다.\n예약을 도와드릴 수 있도록 아래 내용을 채워서 보내 주시기 바랍니다.\n\n" + L.map(function (l) { return l[0] + ": " + (l[1] || ""); }).join("\n");
    },
    solText: function () {
      var s = state.stay.sol, c = Stay.sol(), per = c.rooms + "객실";
      var t = "안녕하세요, 솔타나콘도텔입니다. 요청하신 내용으로 안내해 드립니다.\n\n■ " + c.p.name + (s.checkin ? " — " + dateKo(s.checkin) : "") + "\n";
      t += "· 구성(객실당): " + c.parts + (c.parts.indexOf("+") > 0 ? " = " + usd(c.price) : "") + "\n";
      if (c.price !== c.official) t += "· 공식 요금: 객실당 " + usd(c.official) + " → " + c.tier.name + " 적용 " + usd(c.price) + "\n";
      t += "· " + per + " × " + usd(c.price) + " = " + usd(c.room) + "\n";
      c.ex.forEach(function (x) { t += "· " + x[0] + " = " + usd(x[1]) + "\n"; });
      if (c.aK && (c.nights || c.hasOut)) t += "· 룸온리·출국팩은 만 11세 이하 아동 추가 요금이 없습니다.\n";
      if (c.aB) t += "· 만 7세 미만 아동 " + c.aB + "명: 무료 (엑스트라베드·조식 미포함)\n";
      if (c.beds) t += "· 퀸사이즈 엑스트라베드 " + c.beds + "개 포함\n";
      t += "→ 합계 " + usd(c.total) + "\n" + fxLine(c.total) + "\n";
      if (s.pax) t += "· 인원: " + s.pax + "\n";
      if (s.flight) t += "· 항공편: " + s.flight + "\n";
      t += "\n※ " + ST.soltanaNote + "\n※ " + D.priceDate + " 기준 요금입니다.\n[한화 입금] " + S.accounts.krw + "\n\n예약이 확정되면 바우처를 보내 드리겠습니다. 감사합니다.";
      return t;
    },
    /* 비비안 호텔 입국팩·출국팩(솔타나 만실 때, 원장 261124-64·74·261125-38) — 객실당 달러 + 추가 인원 페소. 원가(vivienNet)는 내부 자료에만 */
    viv: function () {
      var s = state.stay.viv, V = ST.vivien, N = ST.vivienNet || {}, p = V.packs.filter(function (x) { return x.key === s.key; })[0] || V.packs[0];
      var hasIn = p.key === "in" || p.key === "inout", hasOut = p.key === "out" || p.key === "inout", packs = (hasIn ? 1 : 0) + (hasOut ? 1 : 0);
      var rooms = Math.max(1, +s.rooms || 1), adults = Math.max(0, +s.adults || 0), kids = Math.max(0, +s.kids || 0);
      var exA = Math.max(0, adults - V.stdAdult * rooms), exK = Math.max(0, kids - V.stdKid * rooms), exN = exA + exK; // 객실마다 성인 2 + 아동 2 까지 같은 요금, 넘는 인원만 추가
      var price = (hasIn ? V.price.in : 0) + (hasOut ? V.price.out : 0), room = price * rooms, addPhp = exN * V.addPhp * packs;
      var inDate = hasIn ? s.checkin : "", outDate = hasOut ? (p.key === "inout" ? s.outDate : s.checkin) : "";
      var lock = [], warn = [], md = function (d) { return d.slice(5).replace("-", "/"); }, dates = [];
      if (hasIn) dates.push(["입국팩(한국 출발)", inDate, true]); if (hasOut) dates.push(["출국팩(체크인)", outDate, false]);
      if (!adults) lock.push("성인 인원이 0명입니다 — 인원을 넣어 주세요.");
      dates.forEach(function (d) {
        if (!d[1]) return;
        V.closed.forEach(function (r) {
          if (d[1] >= r[0] && d[1] <= r[1]) lock.push(d[0] + " " + dateKo(d[1]) + "은 비비안 이용 불가일(" + md(r[0]) + "~" + md(r[1]) + ")입니다 — 날짜를 바꾸거나 다른 숙소로 안내하세요.");
          else if (d[2] && d[1] === addDays(r[0], -1)) warn.push(d[0] + " " + dateKo(d[1]) + "은 이용 불가일(" + md(r[0]) + "~" + md(r[1]) + ") 바로 전날이라 세부 도착이 이용 불가일 새벽입니다 — 예약되는지 먼저 확인하세요(손님 글에는 '상담 때 확인').");
        });
        if (d[1] > V.validTo) warn.push(d[0] + " 날짜가 " + V.validTo + " 뒤입니다 — 2027년 요금이 아직 없어 손님 글에 '요금 확인 후 확정'이 들어갑니다.");
      });
      if (p.key === "inout" && inDate && outDate && outDate <= inDate) lock.push("출국팩 체크인 날짜가 입국팩(한국 출발) 날짜보다 빠르거나 같습니다 — 날짜를 확인하세요.");
      if (exN > rooms) warn.push("추가 인원이 객실당 1명을 넘습니다(" + exN + "명 / " + rooms + "객실) — 비비안 객실당 추가 인원(엑스트라베드)이 몇 명까지 되는지 확인된 기록이 없으니 예약 전에 확인하세요.");
      var cost = (N.pack || 0) * packs * rooms + (N.add || 0) * exN * packs;
      return { p: p, V: V, N: N, hasIn: hasIn, hasOut: hasOut, packs: packs, rooms: rooms, adults: adults, kids: kids, exA: exA, exK: exK, exN: exN, price: price, room: room, addPhp: addPhp, inDate: inDate, outDate: outDate,
        lock: lock, warn: warn, y2027: dates.some(function (d) { return d[1] && d[1] > V.validTo; }), profitUsd: room, profitPhp: addPhp - cost, krw: fxKrw(room) };
    },
    vivAsk: function () {
      var s = state.stay.viv, c = Stay.viv(), L = [["☝투숙타입", "비비안 호텔 " + c.p.name]];
      if (c.hasIn) L.push(["☝입국팩 한국 출발 날짜(세부 도착일이 아니라 한국에서 출발하는 날)", c.inDate ? dateKo(c.inDate) : ""]);
      if (c.hasOut) L.push(["☝출국팩 체크인 날짜", c.outDate ? dateKo(c.outDate) : ""]);
      L.push(["☝이용 항공편명" + (c.p.key === "inout" ? "(도착편·출발편 둘 다)" : ""), s.flight], ["☝객실 수·침대(퀸 침대 1개 / 트윈 침대 2개)", c.rooms + "객실" + (s.bed ? " / " + s.bed : "")], ["☝각방당 인원구성(아동은 만 나이)", s.pax], ["☝묵으실 분 영문 성함", s.ename], ["☝특이사항", s.note]);
      return "안녕하세요, " + B + "입니다. 문의해 주셔서 감사합니다.\n비비안 호텔 예약을 도와드릴 수 있도록 아래 내용을 채워서 보내 주시기 바랍니다.\n\n" + L.map(function (l) { return l[0] + ": " + (l[1] || ""); }).join("\n");
    },
    vivText: function () {
      var s = state.stay.viv, c = Stay.viv(), V = c.V;
      var t = "안녕하세요, " + B + "입니다. 요청하신 내용으로 비비안 호텔 금액을 안내해 드립니다(객실 확인 후 확정).\n\n■ 비비안 호텔 " + c.p.name + "\n";
      if (c.hasIn) t += "· 입국팩: " + (c.inDate ? dateKo(c.inDate) + " 한국 출발" : "날짜 미정") + " — 공항 픽업 포함, 자정(밤 12시) 체크인 → 오전 10시 체크아웃\n";
      if (c.hasOut) t += "· 출국팩: " + (c.outDate ? dateKo(c.outDate) + " 체크인" : "날짜 미정") + " — 오후 3시 체크인 → 밤 10시 체크아웃 후 공항 드랍\n";
      t += "· 객실당 " + (c.packs > 1 ? "입국팩 " + usd(V.price.in) + " + 출국팩 " + usd(V.price.out) + " = " + usd(c.price) : usd(c.price)) + "\n";
      t += "· " + c.rooms + "객실 × " + usd(c.price) + " = " + usd(c.room) + "\n";
      if (c.exN) t += "· 추가 인원 " + c.exN + "명 × " + peso(V.addPhp) + (c.packs > 1 ? " × 2팩" : "") + " (엑스트라베드 포함, 조식 불포함) = " + peso(c.addPhp) + "\n";
      t += "→ 합계 " + usd(c.room) + (c.addPhp ? " + " + peso(c.addPhp) : "") + "\n";
      if (s.pax) t += "· 인원: " + s.pax + "\n";
      if (s.bed) t += "· 침대: " + s.bed + "\n";
      if (s.flight) t += "· 항공편: " + s.flight + "\n";
      t += "\n※ 슈페리어 객실(퀸 침대 1개 또는 트윈 침대 2개 중 요청)이고, 성인 2명 + 만 " + V.kidMaxAge + "세 이하 아이 2명까지 같은 요금이에요." + (c.exN ? "" : " 추가 인원은 1명 " + peso(V.addPhp) + "(엑스트라베드 포함, 조식 불포함)예요.");
      if (c.hasIn) t += "\n※ 입국팩은 자정 넘어~새벽에 도착하는 항공편용이에요(밤 10~11시대 도착편은 상담 때 안내해 드려요). 입국장으로 나오시면 바로 앞에 비비안 직원이 피켓을 들고 있어요. 조식은 포함되지 않고 추가도 안 돼요. 날짜는 한국에서 출발하는 날 기준이고, 체크아웃 뒤 짐 보관이 돼요(늦은 체크아웃은 안 돼요).";
      if (c.hasOut) t += "\n※ 출국팩은 저녁 출발편이면 밤 10시보다 일찍 공항으로 모셔다 드려요. 오후 3시 전에 오시면 짐을 먼저 맡겨 두실 수 있어요.";
      t += "\n※ 리조트↔비비안 이동 차량은 요금에 포함되지 않아요. 내맘대로 시티투어·호핑투어·마사지를 함께 예약하시면 픽드랍 차량을 무료로 이용하실 수 있어요(업체·인원에 따라 조건이 있어 상담 때 안내해 드려요).";
      t += "\n※ 12월 24~25일, 30~31일은 이용할 수 없어요(앞뒤 날짜는 상담 때 확인해 드려요).";
      t += "\n※ " + V.priceDate + " 기준, 2026년 12월 31일까지 요금이에요." + (c.y2027 ? " 2027년 날짜는 요금 확인 후 확정해 드려요." : "");
      t += "\n※ 결제 방법, 비행기가 늦어질 때 픽업 등은 상담 때 안내해 드려요.";
      return t + "\n\n예약을 원하시면 항공편명, 묵으실 분 영문 이름, 아이 만 나이를 알려 주세요. 객실을 확인한 뒤 바로 안내해 드리겠습니다.";
    },
    /* 장부에 넣을 요약 */
    booking: function () {
      var st = state.stay, tab = st.tab, o;
      if (tab === "resort") { var c = Stay.resort(), r = st.resort, dyn = c.lines.some(function (x) { return x.dynN; }), noP = c.all || dyn; o = { label: (r.name || "숙소") + " " + c.nights + "박", date: r.checkin, nights: c.nights, payText: c.all ? "객실 미정" : dyn ? "요금 확인 중" : Stay.money(c.total, c.cur), profitPhp: noP || c.cur !== "PHP" ? 0 : c.profit, profitUsd: noP || c.cur !== "USD" ? 0 : c.profit }; } // 다이나믹 요금은 장부에 '요금 확인 중'·수익 0(감사 PB-D-11)
      else if (tab === "villa") { var v = Stay.villa(); o = { label: v.d.name + " " + v.nights + "박", date: st.villa.checkin, nights: v.nights, payText: usd(v.total), profitPhp: 0, profitUsd: v.profitTotal }; }
      else if (tab === "viv") { var w = Stay.viv(); o = { label: "비비안 " + w.p.name + " " + w.rooms + "객실", date: w.inDate || w.outDate, nights: 1, payText: usd(w.room) + (w.addPhp ? " + " + peso(w.addPhp) : ""), profitPhp: w.profitPhp, profitUsd: w.profitUsd }; } // 수익 = 손님가(달러) − 원가(페소), 다른 통화는 '− ○페소'로(profitStr)
      else { var s = Stay.sol(); o = { label: "솔타나 " + s.p.name + " " + s.rooms + "객실", date: st.sol.checkin, nights: s.nights || 1, payText: usd(s.total), profitPhp: 0, profitUsd: 0, own: true }; }
      return o;
    }
  };

  /* ---------- 손님이 채워 보낸 폼 읽기 ---------- */
  function parseDate(s) {
    var m, now = new Date(), pad = function (n) { return ("0" + n).slice(-2); };
    if ((m = /(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/.exec(s))) return m[1] + "-" + pad(m[2]) + "-" + pad(m[3]);
    if ((m = /(\d{1,2})\s*월\s*(\d{1,2})\s*일?/.exec(s)) || (m = /(?:^|\D)(\d{1,2})[./](\d{1,2})(?:\D|$)/.exec(s))) {
      var y = now.getFullYear(); if (new Date(y, +m[1] - 1, +m[2]) < new Date(now.getFullYear(), now.getMonth(), now.getDate())) y++;
      return y + "-" + pad(m[1]) + "-" + pad(m[2]);
    }
    if ((m = /(?:^|\D)(\d{2})(\d{2})(\d{2})(?:\D|$)/.exec(s))) return "20" + m[1] + "-" + m[2] + "-" + m[3];
    /* 월일 붙여쓰기: "1120", "1120일", "120일"(=1월 20일) — 월 1~12·일 1~31 이 맞을 때만 */
    if ((m = /(?:^|\D)(\d{2})(\d{2})\s*일?(?:\D|$)/.exec(s)) || (m = /(?:^|\D)(\d)(\d{2})\s*일(?:\D|$)/.exec(s))) {
      var mo = +m[1], dd = +m[2];
      if (mo >= 1 && mo <= 12 && dd >= 1 && dd <= 31) {
        var y2 = now.getFullYear(); if (new Date(y2, mo - 1, dd) < new Date(now.getFullYear(), now.getMonth(), now.getDate())) y2++;
        return y2 + "-" + pad(mo) + "-" + pad(dd);
      }
    }
    return "";
  }
  /* 손님 글에서 메뉴·수량 읽기: "아로마 90분 2명, 키즈 60분 1명" → 메뉴 이름의 낱말과 분(시간)이 맞는 품목에 수량을 넣는다 */
  function parseMenu(shop, e, v) {
    var hits = 0, sq = function (t) { return t.replace(/\s+/g, "").toLowerCase(); };
    v.split(/[,，+\/]|그리고|\s및\s/).forEach(function (chunk) {
      var c = sq(chunk); if (!c) return;
      var mins = /(\d+)분/.exec(c), cnt = /(\d+)(?:명|인(?!\d)|대|건|매|장)/.exec(c.replace(/\d+~\d+인/g, "")), best = null, bs = 0;
      shop.items.forEach(function (it) {
        var im = /(\d+)분/.exec(it.label), base = it.label.replace(/\d+분/, "").replace(/\([^)]*\)/g, " ");
        if (im && mins && im[1] !== mins[1]) return;
        var toks = base.split(/[\s·\/~+]+/).filter(function (t) { return t.length >= 2; }), sc = 0;
        toks.forEach(function (t) { if (c.indexOf(sq(t)) >= 0) sc += t.length; });
        var paren = /\(([^)]*)\)/.exec(it.label); if (sc && paren && c.indexOf(sq(paren[1])) >= 0) sc += 3;
        if (im && mins) sc += 1; if (im && !mins) sc -= 0.5;
        if (sc > bs) { bs = sc; best = it; }
      });
      if (best && bs >= 2) { e.q[best.key] = cnt ? +cnt[1] : (e.q[best.key] || 1); hits++; }
    });
    return hits;
  }
  /* ---- 숙소 견적: 손님이 채워 보낸 글 읽기 (양식 읽기 + AI 읽기가 같은 적용 함수를 쓴다) ---- */
  var HOTEL_ALIAS = [["샹그릴라", "SHANGRILA MACTAN"], ["제이파크", "JPARK ISLAND RESORT (MIN. 2N)"], ["jpark", "JPARK ISLAND RESORT (MIN. 2N)"], ["솔레아", "SOLEA MACTAN"], ["뫼벤픽", "MOVENPICK HOTEL"], ["모벤픽", "MOVENPICK HOTEL"], ["마리바고", "MARIBAGO BLUEWATER"], ["더리프", "THE REEF"], ["크림슨", "CRIMSON RESORT & SPA"], ["바이호텔", "BAI HOTEL"],
    ["두짓", "DUSIT THANI (MIN.2N)"], ["쉐라톤", "SHERATON MACTAN"], ["누스타", "NUSTAR HOTEL"], ["래디슨레드", "RADISSON RED"], ["래디슨", "RADISSON BLU"], ["플랜테이션", "PLANTATION BAY(MIN. 2N)"], ["코스타벨라", "COSTABELLA"], ["화이트샌드", "CEBU WHITE SANDS"], ["머큐어", "MERCURE"], ["큐브9", "CUBE 9"], ["큐브나인", "CUBE 9"], ["아테라", "ARTERRA"], ["비마막탄", "BE MACTAN"], ["워터프론트막탄", "WATERFRONT MACTAN"], ["애플톤", "APPLETON"], ["소토그란데", "SOTO GRANDE"], ["비스타마", "VISTAMAR"], ["탐불리", "TAMBULI RESORT"], ["골드베리막탄", "GOLDBERRY MACTAN"]]; // 별명 추가(감사 PB-D-03)
  var ROOM_KO = [["디럭스", "DELUXE"], ["프리미어", "PREMIER"], ["스위트", "SUITE"], ["스윗", "SUITE"], ["오션", "OCEAN"], ["씨뷰", "SEAVIEW"], ["시뷰", "SEAVIEW"], ["가든", "GARDEN"], ["패밀리", "FAMILY"], ["풀빌라", "POOL VILLA"], ["주니어", "JUNIOR"], ["스튜디오", "STUDIO"], ["스탠다드", "STANDARD"], ["슈페리어", "SUPERIOR"], ["클럽", "CLUB"], ["파노라마", "PANORAMA"], ["엑제큐티브", "EXECUTIVE"], ["이그제큐티브", "EXECUTIVE"], ["막탄", "MACTAN"], ["세부", "CEBU"], ["뽀로로", "PORORO"]];
  function normTxt(t) { return String(t || "").toUpperCase().replace(/[^A-Z0-9가-힣]/g, ""); }
  function roomTokens(t) {
    var u = String(t || "").toUpperCase();
    ROOM_KO.forEach(function (x) { u = u.split(x[0]).join(" " + x[1] + " "); });
    u = u.replace(/OCEAN\s*VIEW/g, "OCEAN").replace(/SEA\s*VIEW/g, "SEAVIEW").replace(/GARDEN\s*VIEW|G\/V/g, "GARDEN");
    return u.split(/[^A-Z0-9]+/).filter(function (w) { return w.length >= 2 && w !== "ROOM" && w !== "VIEW" && w !== "THE"; });
  }
  function applyStayParsed(o) {
    var st = state.stay, r = st.resort, n = 0, notes = [], H = window.PB_HOTELS || { hotels: [] };
    if (o.ename && !st.sol.ename) st.sol.ename = o.ename;
    if (!o.name && o.ename) o.name = o.ename; // 예약폼엔 '대표자 영문 성함'만 있으니 손님 이름 칸에도(감사 PB-D-25)
    if (o.name) { st.cust.name = o.name; n++; }
    if (o.contact) { st.cust.contact = o.contact; n++; }
    var nights = +o.nights || 0;
    if (!nights && o.checkin && o.checkout) { var a = new Date(o.checkin + "T00:00:00"), b = new Date(o.checkout + "T00:00:00"), dd = Math.round((b - a) / 86400000); if (dd > 0 && dd < 90) nights = dd; }
    if (o.checkin) { r.checkin = o.checkin; st.villa.checkin = o.checkin; st.sol.checkin = o.checkin; n++; }
    /* 풀빌라(원장 261130-45): '풀빌라:' 줄·머리글, 또는 '숙소:'에 풀빌라 이름 → 풀빌라 탭으로. 인원·나이·항공편·요청 사항도 풀빌라 칸에 */
    var vName = o.villa || (o.hotel && villaMatch(o.hotel) >= 0 ? o.hotel : ""), vi = vName ? villaMatch(vName) : -1;
    if (vi >= 0) { st.villa.idx = vi; st.tab = "villa"; n++; if (o.hotel === vName) o.hotel = ""; }
    else if (o.villa) notes.push("풀빌라 '" + o.villa + "'를 목록에서 못 찾았습니다 — 풀빌라를 직접 골라 주세요");
    if (o.adults) st.villa.adults = String(+o.adults);
    if (o.kids != null && String(o.kids) !== "") st.villa.kids = String(+o.kids || 0);
    if (o.kidAges) st.villa.ages = String(o.kidAges).split(/[^0-9]+/).filter(Boolean).join(", ");
    if (o.flight) { st.villa.flight = o.flight; n++; }
    if (o.lateReq) { st.villa.lateReq = o.lateReq; n++; }
    if (o.note) st.villa.note = o.note;
    if (nights) { r.nights = nights; st.villa.nights = nights; st.sol.nights = nights; n++; }
    if (o.hotel) {
      var nh = normTxt(o.hotel), idx = -1;
      HOTEL_ALIAS.forEach(function (al) { if (idx < 0 && nh.indexOf(normTxt(al[0])) >= 0) idx = H.hotels.findIndex(function (h) { return h.name === al[1]; }); });
      if (idx < 0 && nh.length >= 4) { var cand = H.hotels.map(function (h, i) { return [i, normTxt(h.name)]; }).filter(function (x) { return x[1] && (nh.indexOf(x[1]) >= 0 || x[1].indexOf(nh) >= 0); }); if (cand.length === 1) idx = cand[0][0]; }
      if (idx >= 0) { if (String(r.hotel) !== String(idx)) r.picks = []; r.hotel = String(idx); r.hotelName = H.hotels[idx].name; r.name = o.hotel; st.tab = "resort"; n++; }
      else { r.hotel = ""; r.hotelName = ""; r.picks = []; r.rows = []; r.name = o.hotel; st.tab = "resort"; notes.push("숙소 '" + o.hotel + "'를 요금표에서 못 찾아 숙소 선택을 비웠습니다 — 숙소를 직접 골라 주세요(고르기 전에는 견적 복사가 막힙니다)"); } // 전에 고른 숙소 요금이 남아 다른 숙소 이름으로 나가지 않게(감사 PB-D-03)
    }
    if (o.adults) { r.adults = +o.adults; n++; }
    if (o.kids != null && String(o.kids) !== "") { r.kids = +o.kids || 0; n++; }
    if (o.kidAges) { r.kidAges = String(o.kidAges).split(/[^0-9]+/).filter(Boolean).join(","); n++; if (!+r.kids) r.kids = r.kidAges.split(",").length; }
    if (o.note) { r.reqNote = o.note; n++; }
    var hh = r.hotel !== "" && r.hotel != null ? H.hotels[+r.hotel] : null;
    if (hh && (o.rooms || []).length) {
      var picks = [];
      o.rooms.forEach(function (rm) {
        var cnt = Math.max(1, +rm.count || 1), tk = roomTokens(rm.type), best = null, bs = 0, tie = false;
        hh.rooms.forEach(function (x) {
          var rt = roomTokens(x.type), sc = tk.filter(function (w) { return rt.indexOf(w) >= 0; }).length - 0.1 * Math.abs(rt.length - tk.length);
          if (!tk.length) return;
          if (sc > bs) { bs = sc; best = x; tie = false; } else if (sc === bs && sc > 0) tie = true;
        });
        if (best && bs >= 1 && !tie) { picks.push({ type: best.type, rooms: cnt }); var bt = roomTokens(best.type); if (tk.some(function (w) { return bt.indexOf(w) < 0; })) notes.push("객실 '" + rm.type + "' → '" + best.type + "'로 가장 가깝게 맞췄습니다 — 맞는지 확인해 주세요"); } else notes.push("객실 '" + (rm.type || "(타입 없음)") + "'를 정확히 못 맞췄습니다 — 객실을 직접 골라 주세요");
      });
      if (picks.length) { r.picks = picks; n++; }
    }
    return { n: n, notes: notes };
  }
  function parseStayPaste(text) {
    var o = { rooms: [] }, types = [], counts = [];
    text.split(/\r?\n/).forEach(function (line) {
      var hv = /^\s*[■\[]\s*([^\]]+)\]?\s*$/.exec(line); if (hv && !o.villa && villaMatch(hv[1]) >= 0) { o.villa = hv[1]; return; } // '■ 포트 풀빌라 (6룸)' 머리글(원장 261130-45)
      var m = /^([^:：]+)[:：]\s*(.*)$/.exec(line); if (!m) return; var k = m[1], v = m[2].trim(); if (!v) return;
      if (/영문/.test(k)) { o.ename = v; return; }
      if (/레이트/.test(k)) { if (!/^(없음|없어요|아니요|아니오|x|no)$/i.test(v)) o.lateReq = v; return; } // '레이트체크아웃'이 체크아웃 줄로 읽히지 않게 먼저
      if (/풀빌라/.test(k)) { o.villa = v; return; }
      if (/항공|편명|도착/.test(k)) { o.flight = v; return; }
      if (/성함|대표자|예약자/.test(k)) { o.name = v; return; }
      if (/카카오|카톡|연락처|전화|휴대폰/.test(k)) { o.contact = v; return; }
      if (/체크인/.test(k)) { o.checkin = parseDate(v); return; }
      if (/체크아웃|박수/.test(k)) { var d = parseDate(v), nn = /(\d+)\s*박/.exec(v); if (d) o.checkout = d; if (nn) o.nights = +nn[1]; else if (!d && /^\d+$/.test(v)) o.nights = +v; return; }
      if (/객실\s*타입|룸\s*타입|객실\s*종류/.test(k)) { types = v.split(/[,，/、]|\s및\s/).map(function (t) { return t.trim(); }).filter(Boolean); return; }
      if (/객실\s*수|룸\s*수/.test(k)) { counts = (v.match(/\d+/g) || []).map(Number); return; }
      if (/아동\s*나이|나이/.test(k)) { if (!/없음|해당\s*없/.test(v)) o.kidAges = (v.match(/\d+/g) || []).join(","); return; }
      if (/인원/.test(k)) { var ad = /성인\s*(\d+)/.exec(v), kd = /아동\s*(\d+)/.exec(v); if (ad) o.adults = +ad[1]; if (kd) o.kids = +kd[1]; else if (ad) o.kids = 0; return; }
      if (/숙소|호텔|리조트/.test(k)) { o.hotel = v; return; }
      if (/요청|특이|기타|비고/.test(k)) { o.note = v; return; }
    });
    types.forEach(function (t, i) { o.rooms.push({ type: t, count: counts[i] != null ? counts[i] : (counts.length === 1 ? counts[0] : 1) }); });
    return applyStayParsed(o);
  }
  /* ---- 통합 붙여넣기: 손님 글 하나로 숙소 + 업체를 한 번에 채운다 ---- */
  var STAY_KEY = /체크인|객실\s*타입|객실\s*수|숙소|호텔|리조트/;
  function shopByHead(txt) {
    var hd = String(txt).replace(/[(（].*$/, "").replace(/[—–-].*$/, "").replace(/ /g, ""), best = null;
    D.shops.forEach(function (sh) { var nb = sh.name.replace(/[(（].*$/, "").replace(/ /g, ""); if (!best && (txt.indexOf(sh.name) >= 0 || (hd.length >= 2 && (nb.indexOf(hd) >= 0 || hd.indexOf(nb) >= 0)))) best = sh; });
    return best;
  }
  /* 카페 회원을 켠 견적에 두 번째 업체부터 더하면, 대상 업체는 '추가 예약'을 자동 체크(12-05) — 처음 상담 때 고른 업체면 칸에서 체크를 풀면 된다 */
  function memberAddOn(e) { if (state.cust && state.cust.member && state.cart.length && (shopById(e.shopId) || {}).memberPerk) e.addOn = true; return e; }
  function ensureInCart(id) { if (inCart(id)) return true; if (state.cart.length >= MAX_CART) return false; state.cart.push(memberAddOn(newEntry(id))); return true; }
  function syncCust() {
    var n = state.stay.cust.name || state.cust.name, c = state.stay.cust.contact || state.cust.contact;
    state.stay.cust.name = state.cust.name = n || ""; state.stay.cust.contact = state.cust.contact = c || "";
  }
  function parseUnified(text) {
    var stayL = [], shopL = [], mode = "pre", notes = [], added = [];
    text.split(/\r?\n/).forEach(function (line) {
      var hm = /^\s*■\s*(.+)$/.exec(line);
      if (hm) {
        var sh = shopByHead(hm[1]);
        if (sh) { mode = "shop"; if (ensureInCart(sh.id)) { if (added.indexOf(sh.name) < 0) added.push(sh.name); shopL.push(line); } else notes.push("업체 '" + sh.name + "'는 " + MAX_CART + "곳이 넘어 담지 못했습니다"); return; }
        mode = STAY_KEY.test(hm[1]) ? "stay" : "other"; if (mode === "other") notes.push("'" + hm[1].trim() + "' 구역은 어느 업체인지 못 찾았습니다"); return;
      }
      if (mode === "stay") stayL.push(line); else if (mode === "shop") shopL.push(line); else if (mode === "pre") { var kv = /^([^:：]+)[:：]/.exec(line), kk = kv ? kv[1] : ""; if (/성함|대표자|예약자|카카오|카톡|연락처|전화|휴대폰/.test(kk) && !/영문/.test(kk)) { stayL.push(line); shopL.push(line); } else if (STAY_KEY.test(kk) || /인원|아동|나이|객실|요청|박수|체크아웃/.test(kk)) stayL.push(line); else shopL.push(line); }
    });
    var sr = { n: 0, notes: [] };
    if (stayL.some(function (l) { return STAY_KEY.test(l.split(/[:：]/)[0]); })) sr = parseStayPaste(stayL.join("\n"));
    var shopHits = state.cart.length ? parsePaste(shopL.join("\n")) : 0;
    syncCust();
    return { stay: sr.n, shops: shopHits, added: added, notes: sr.notes.concat(notes) };
  }
  /* AI 결과를 견적 칸에 넣는다(통합·견적 화면이 같이 쓴다). 서버 AI 함수(pb-parse)에는 공항 '인원' 칸이 없어서(P5 에서 새로 생김),
     AI 가 메모에 적은 '성인 2명 아이 1명'이나 같은 글의 숙소 인원으로 채운다 — 비면 P5 경고가 그대로 뜬다(감사 P7) */
  function paxFrom(t) { return (String(t || "").match(/(성인|어른|대인|아동|아이|소아|유아)\s*\d+\s*명?/g) || []).map(function (s) { return /명$/.test(s) ? s : s + "명"; }).join(" "); }
  /* AI(pb-parse)에 보낼 업체 목록 — 견적 화면 [AI로 읽기]·통합 [AI로 읽기]·답장 [견적 담기]가 같이 쓴다.
     렌트카(원장 261128-42 아이디어 → 261205-136): 서버 함수는 그대로 두고, 렌트카 칸 이름을 기존 칸(option·paxText)에 실어 보낸다.
       option  = '들를 곳(순서대로 쉼표) | 도착 예정 시각 HH:MM [| 차종 | 대수]' → rcStops·rcArrive·rcCar·rcCars(차는 손님이 말했을 때만, 원장 261205-190),  paxText = '성인 N명 아동 N명' → rcAdults·rcKids
       time = 출발 시각, pickup = 출발 장소, drop = 도착 장소, luggage = 짐. 요금 계산은 기존 렌트카 로직 그대로(읽기는 칸 채우기만) */
  var RC_AI_OPT = "들를 곳과 도착 시각: '들를 곳1, 들를 곳2, … | 도착 예정 시각 HH:MM(24시간)' 한 줄. 들를 곳은 출발·도착 장소를 빼고 순서대로 쉼표로. 도착 시각은 출발 뒤 시각으로(낮 12시 출발에 '9시쯤'이면 21:00). 모르는 쪽은 비워 둔다(예: '시라오가든, 아얄라몰 | '). 손님이 차를 직접 말했을 때만 뒤에 ' | 차종 | 대수'를 붙인다 — 차종은 hint 의 차종 목록 이름 그대로, 대수는 'N대'(예: '시라오가든 | 21:00 | 밴(11인승) | 2대'). 차 말이 없으면 붙이지 않는다";
  var RC_AI_HINT = "렌트카(차량+기사) 하루 일정이다. time = 출발 시각 HH:MM(24시간, '12시'면 12:00), pickup = 출발 장소, drop = 마지막 도착 장소, luggage = 캐리어(짐) 있으면 유·없으면 무·말이 없으면 빈 값. 장소 이름은 오타·줄임말이 분명할 때만 세부의 실제 이름으로 고친다(예: 아알라몰→아얄라몰, 파크물→파크몰, 시라오→시라오가든). places 목록에 같은 곳이 있으면 그 이름으로 적고(예: 솔타나→솔타나콘도텔), 글자가 비슷한 다른 곳으로 바꾸지 않는다(솔타나≠솔레아). 확실하지 않으면 글에 적힌 그대로 둔다. 인원은 paxText 에 '성인 N명 아동 N명'으로(아동 없으면 '성인 N명'), 글에 인원이 없으면 빈 값. items 는 빈 배열.";
  /* 차종·대수(원장 261205-190 "차종도 자동으로 채우게 해줘") — 차종 목록을 hint 에 붙여 보낸다. 인원만 보고 차를 고르지 않는다 */
  function rcAiHint(s) {
    return RC_AI_HINT + " 차종 목록: " + (s.cars || []).map(function (c) { return c[1]; }).join(" / ") + ". 손님이 차를 직접 말했을 때만 option 셋째 칸에 이 목록 이름 그대로 적는다(밴·승합차·스타렉스·11인승 → 밴(11인승) / 프리미엄밴·14인승·큰 밴 → 프리미엄밴(14인승) / 이노바·SUV·7인승 → 이노바 SUV(7인승)). 넷째 칸 대수는 손님이 '2대'처럼 말했을 때만 'N대'. 인원만 보고 차종·대수를 고르지 않는다. 어느 차인지 확실하지 않으면 비운다.";
  }
  function aiShopsIn() {
    return state.cart.map(function (e) { var s = shopById(e.shopId);
      if (s.rent) return { id: s.id, name: s.name, cat: s.cat, needStart: false, timeOptions: [], optionLabel: RC_AI_OPT, paxText: "인원(성인·아동)", hint: rcAiHint(s), places: S.places || [], items: [] };
      return { id: s.id, name: s.name, cat: s.cat, needStart: !!s.needStart, timeOptions: s.timeOptions || [], optionLabel: s.optionLabel || "", rounds: s.rounds ? s.rounds.map(function (g) { return { key: g[0], name: g[1] }; }) : undefined, paxText: s.paxText || "", items: s.items.map(function (it) { return { key: it.key, label: it.label }; }) }; });
  }
  function hhmm(m) { return m == null ? "" : ("0" + Math.floor(m / 60) % 24).slice(-2) + ":" + ("0" + m % 60).slice(-2); }
  /* AI 가 option 셋째 칸에 적은 차 → shop.cars 한 줄(목록 이름 그대로면 그것, 아니면 낱말로 하나만 맞을 때). 둘 이상·없음이면 null — 비워 둔다 */
  function rcAiCar(shop, t) {
    t = String(t || "").trim(); if (!t) return null;
    var cs = shop.cars || [], ex = cs.filter(function (c) { return c[1] === t || c[0] === t; })[0]; if (ex) return ex;
    var pm = /프리미엄|14\s*인승|premium/i.test(t), hit = cs.filter(function (c) { return c[0] === "premium" ? pm : c[0] === "innova" ? /이노바|innova|suv|7\s*인승/i.test(t) : c[0] === "van" ? !pm && /밴|승합|스타렉스|11\s*인승|van/i.test(t) : false; });
    return hit.length === 1 ? hit[0] : null;
  }
  /* 렌트카 AI 결과 → 렌트카 칸. 돌려줌: 채운 칸 수 */
  function applyRentParsed(e, x) {
    var n = 0, set = function (k, v) { if (v) { e[k] = v; n++; } };
    if (/^\d{4}-\d{2}-\d{2}$/.test(x.date || "")) set("date", x.date);
    var dep = hm(x.time); set("time", hhmm(dep) || "");
    set("pickup", String(x.pickup || "").trim()); set("drop", String(x.drop || "").trim());
    if (x.luggage === "유") set("luggage", "있음"); else if (x.luggage === "무") set("luggage", "없음");
    var op = String(x.option || "").split("|"), stops = (op[0] || "").trim(), at = (op[1] || "").trim();
    var car = rcAiCar(shopById(e.shopId), op[2]); if (car) set("rcCar", car[1]); // 차 말이 없으면 사장님이 고른 차종 그대로(원장 261205-190)
    var nc = /^\s*(\d+)\s*대?\s*$/.exec(op[3] || ""); if (nc && +nc[1] >= 1 && +nc[1] <= 4) set("rcCars", +nc[1] + "대");
    set("rcStops", stops.replace(/\s*[,，、]\s*/g, ", ").replace(/,\s*$/, ""));
    var arr = hm(at); if (arr != null && dep != null && arr <= dep && arr < 720 && !/오전|새벽|am/i.test(at)) arr += 720; // '9시쯤'이 출발(12시)보다 이르면 저녁 9시
    set("rcArrive", hhmm(arr));
    var px = String(x.paxText || "") + " " + (x.paxText ? "" : paxFrom(x.note)), ad = /(?:성인|어른|대인)\s*(\d+)/.exec(px), kd = /(?:아동|아이|소아|유아|어린이)\s*(\d+)/.exec(px), tot = !ad && /(\d+)\s*(?:명|인)/.exec(px);
    if (ad || tot) { set("rcAdults", +(ad || tot)[1] + "명"); e.rcKids = (kd ? +kd[1] : 0) + "명"; }
    var nt = [String(x.note || "").trim(), x.ages ? "아동 만 " + x.ages + "세" : ""].filter(Boolean).join(". ");
    if (nt && (e.note || "").indexOf(nt) < 0) { e.note = (e.note ? e.note + ". " : "") + nt; n++; }
    return n;
  }
  function applyShopsParsed(r, stayRes) {
    var n = 0;
    (r.entries || []).forEach(function (x) {
      var e = state.cart.filter(function (c) { return c.shopId === x.shopId; })[0]; if (!e) return; var shop = shopById(e.shopId);
      if (shop.rent) { n += applyRentParsed(e, x); return; } // 렌트카는 전용 칸으로(원장 261205-136)
      ["date", "time", "start", "ages", "pickup", "drop", "luggage", "option", "roster", "note", "sitter", "sitterN", "paxText"].forEach(function (k) { if (x[k] && (k !== "date" || /^\d{4}-\d{2}-\d{2}$/.test(x[k]))) { e[k] = x[k]; n++; } });
      (x.items || []).forEach(function (it) { if (it.qty > 0 && shop.items.some(function (s2) { return s2.key === it.key; })) { e.q[it.key] = it.qty; n++; } });
      if (shop.rounds && Array.isArray(x.rounds) && x.rounds.length) { // 골프 라운드(AI 함수가 라운드마다 돌려줌 — 원장 261125-70)
        e.rounds = x.rounds.map(function (rd) { var g = shop.rounds.filter(function (y) { return y[0] === rd.course || new RegExp(y[2], "i").test(rd.course || ""); })[0]; return { date: /^\d{4}-\d{2}-\d{2}$/.test(rd.date || "") ? rd.date : "", course: g ? g[0] : "", pax: +rd.pax ? String(+rd.pax) : "", time: rd.time || "" }; });
        e.q = {}; e.date = entryDates(e)[0] || e.date; n += e.rounds.length;
      }
      if (shop.paxText && !e.paxText) {
        var px = paxFrom(x.note) || (stayRes && +stayRes.adults ? "성인 " + stayRes.adults + "명" + (+stayRes.kids ? " 아동 " + stayRes.kids + "명" + (stayRes.kidAges ? "(만 " + stayRes.kidAges + "세)" : "") : "") : "");
        if (px) { e.paxText = px; n++; }
      }
    });
    return n;
  }
  function viewPaste() {
    return '<div class="card"><h2 style="margin:0 0 6px">통합 붙여넣기</h2><p class="note" style="margin:0 0 8px">손님이 보낸 카톡 글을 한 번에 붙여넣으면 숙소 견적과 업체 견적 칸을 같이 채웁니다. 숙소 줄(숙소·체크인·객실…)은 숙소 견적으로, <b>■ 업체이름</b> 아래 줄은 그 업체 견적으로 들어갑니다.</p>' +
      '<textarea id="upaste" style="min-height:200px" placeholder="손님이 채워 보낸 예약폼 전체를 그대로 붙여넣으세요"></textarea>' +
      '<div class="row" style="margin-top:6px;flex-wrap:wrap"><button class="btn sm" id="doUniParse">내용 읽기</button><button class="btn sm gold" id="doUniAi">AI로 읽기(자유롭게 쓴 글)</button></div>' +
      '<p class="note" id="uMsg" style="margin:6px 0 0">[내용 읽기]는 양식대로 채운 글을 바로 읽습니다(무료). [AI로 읽기]는 양식 없이 쓴 글도 읽지만 로그인이 필요하고 건당 소액의 AI 사용료가 듭니다. 읽은 뒤 [숙소]·[견적] 화면에서 날짜·인원·금액을 꼭 확인하세요.</p></div>';
  }
  /* 골프 한 라운드 줄 읽기: "12월 6일(토) / 알타비스타 / 4명 / 07:00" 또는 "12/6 알타 4명 7시" — 낱말 순서는 상관없다 */
  function parseRound(shop, e, idx, v) {
    golfNorm(e);
    while (e.rounds.length <= idx) e.rounds.push({ date: "", course: "", pax: "", time: "" });
    var rd = e.rounds[idx], n = 0, d = parseDate(v), g = shop.rounds.filter(function (x) { return new RegExp(x[2], "i").test(v); })[0], pm = /(\d+)\s*(?:명|인(?!\d))/.exec(v),
      tm = /\d{1,2}:\d{2}/.exec(v) || /(?:(?:오전|오후|새벽)\s*)?\d{1,2}\s*시(?:\s*\d{1,2}\s*분|\s*반)?/.exec(v);
    if (d) { rd.date = d; n++; } if (g) { rd.course = g[0]; n++; } if (pm) { rd.pax = pm[1]; n++; } if (tm) { rd.time = tm[0].trim(); n++; }
    e.date = entryDates(e)[0] || e.date;
    return n;
  }
  /* 풀빌라 칸 읽기(원장 261130-40) — ① 문의 답변 양식 줄: 풀빌라·체크인 날짜·체크아웃 날짜(또는 박수)·인원·아동 만 나이·도착 항공편·레이트체크아웃·요청 사항 */
  function villaMatch(txt) { var q = String(txt || "").replace(/\s+/g, "").toUpperCase(), vs = ST.villas || [], i;
    for (i = 0; i < vs.length; i++) if (!vs[i].off && q.indexOf(villaLabel(vs[i]).replace(/\s+/g, "").toUpperCase()) >= 0) return i;
    for (i = 0; i < vs.length; i++) { var kk = vs[i].off ? "" : villaKey(vs[i].name); if (kk.length >= 2 && q.indexOf(kk) >= 0) return i; }
    return -1; }
  function villaKey(name) { return String(name || "").replace(/\(.*?\)/g, "").replace(/풀빌라/g, "").replace(/\s+/g, "").toUpperCase(); }
  function parsePaste(text) {
    var cur = null, hits = 0;
    text.split(/\r?\n/).forEach(function (line) {
      var head = /^\s*■\s*(.+)$/.exec(line);
      if (head) { var hd = head[1].replace(/[(（].*$/, '').replace(/[—–-].*$/, '').replace(/ /g, ''); cur = state.cart.filter(function (e) { var nm = shopById(e.shopId).name, nb = nm.replace(/[(（].*$/, '').replace(/ /g, ''); return head[1].indexOf(nm) >= 0 || (hd.length >= 2 && (nb.indexOf(hd) >= 0 || hd.indexOf(nb) >= 0)); })[0] || null;
        return; }
      var m = /^((?:[^:：(]|\([^)]*\))+)[:：]\s*(.*)$/.exec(line) || /^([^:：]+)[:：]\s*(.*)$/.exec(line); // 칸 이름 괄호 안의 콜론('메뉴(예: 세트A …)')은 건너뛴다
      if (!m) { if (line.trim()) (cur ? [cur] : state.cart).forEach(function (e) { var sh = shopById(e.shopId); if (sh.items.length > 5 || sh.cat === "마사지") hits += parseMenu(sh, e, line); }); return; }
      var k = m[1], v = m[2].trim(); if (!v) return;
      var targets = cur ? [cur] : state.cart;
      if (/성함|대표자|예약자(?! 전원)/.test(k) && !/영문/.test(k)) { state.cust.name = v; hits++; return; }
      if (/카카오|카톡|연락처|전화|휴대폰/.test(k)) { state.cust.contact = v; hits++; return; }
      targets.forEach(function (e) {
        var shop = shopById(e.shopId);
        if (shop.rounds && /^\s*\d+\s*라운드/.test(k)) { hits += parseRound(shop, e, Math.max(0, parseInt(k, 10) - 1), v); return; } // 골프 'N라운드: 날짜 / 골프장 / 인원 / 티업'(원장 261125-70)
        if (/보모|시터/.test(k)) { if (!shop.sitter) return;
          if (sitterFlat(shop)) { var fn = /(\d+)\s*명/.exec(v) || /^(\d)$/.exec(v); if (/없|불필요|필요\s*없|안\s*함|아니/.test(v) || (fn && !+fn[1])) return; e.sitter = sitterOpts(shop)[0]; e.sitterN = (fn ? Math.min(sitterMax(shop), +fn[1]) : 1) + "명"; hits++; return; }
          var sm = /(\d{2,3})\s*분/.exec(v), sn = /(\d+)\s*명/.exec(v), so = sm ? sitterOpts(shop).filter(function (o) { return parseInt(o, 10) === +sm[1]; })[0] : null; if (so) { e.sitter = so; e.sitterN = (sn ? Math.min(3, Math.max(1, +sn[1])) : 1) + "명"; hits++; } }
        else if (shop.form === "airport" && /출발/.test(k)) { var dd = parseDate(v); if (dd) { e.depDate = dd; hits++; } } // 한국 출발 날짜를 도착 날짜로 읽지 않게(원장 261225-125)
        else if (shop.form === "airport" && /도착/.test(k) && !/항공|편명/.test(k)) { var ad = parseDate(v), at = /(?:(?:오전|오후|새벽|밤|저녁|자정)\s*)?\d{1,2}(?::\d{2}|\s*시(?:\s*\d{1,2}\s*분|\s*반)?)/.exec(v); if (ad) { e.date = ad; hits++; } if (at) { var am = airMin(at[0]); e.time = am == null ? at[0] : hhmm(am); hits++; } }
        else if (/날짜|일정/.test(k)) { var d = parseDate(v); if (d) { e.date = d; hits++; } }
        else if (/나이/.test(k)) { e.ages = v; hits++; }
        else if (/영문/.test(k)) { e.roster = v; hits++; }
        else if (/인원|코스|메뉴|마사지|상품|골프장|차량/.test(k) && (shop.items.length > 5 || shop.cat === "마사지")) { hits += parseMenu(shop, e, v); }
        else if (/인원/.test(k)) {
          shop.items.forEach(function (it) {
            var word = it.key === "adult" ? "성인|입장권|어른" : it.key === "child" ? "아동|소인|아이|어린이" : it.key === "infant" ? "영아|유아" : it.label.replace(/\(.*\)/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            var mm = new RegExp("(?:" + word + ")[^\\d/+,]*?(\\d+)").exec(v.replace(/\([^)]*\)/g, "")); if (mm) { e.q[it.key] = +mm[1]; hits++; }
          });
          var ag = /만\s*([\d,\s·세]+)/.exec(v); if (ag && !e.ages) e.ages = ag[1].replace(/세/g, "").trim();
          if (shop.paxText && /\d/.test(v) && !/대/.test(v)) { e.paxText = v; hits++; } // 공항: "인원: 성인 3명" — 차량 대수가 아니라 사람 수(감사 PB-C-13)
        }
        else if (/시작/.test(k)) { e.start = v; hits++; }
        else if (/시간|선택/.test(k)) { e.time = v; hits++; }
        else if (/픽업/.test(k)) { e.pickup = v; hits++; }
        else if (/드랍|드롭/.test(k)) { e.drop = v; hits++; }
        else if (/요청|특이|기타|비고/.test(k)) { e.note = v; hits++; }
        else if (/짐|캐리어/.test(k)) { e.luggage = /무|없|x|no/i.test(v) ? "무" : "유"; if (!/^(유|무|있음|없음)$/.test(v)) e.note = (e.note ? e.note + ". " : "") + "짐: " + v; hits++; }
        else if (/항공|편명/.test(k)) { e.option = v; hits++; }
        else if (shop.optionLabel && k.indexOf(shop.optionLabel.replace(/\(.*\)/, "").trim()) >= 0) { e.option = v; hits++; }
      });
    });
    return hits;
  }

  /* ---------- 화면 ---------- */
  function toast(m) { var t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove("on"); }, 1600); }
  function copy(text) {
    var done = function () { toast("복사했습니다"); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() { var ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (e) { toast("복사 실패 — 직접 선택해 복사해 주세요"); } ta.remove(); }
  }
  function go(view, shopId) { if (view === "hub") view = hubLast(); if (isHub(view)) store.set("hub", view); state.view = view; if (shopId !== undefined) state.shopId = shopId; render(); window.scrollTo(0, 0); }
  function inCart(id) { return state.cart.some(function (e) { return e.shopId === id; }); }
  function toggleCart(id) {
    if (inCart(id)) state.cart = state.cart.filter(function (e) { return e.shopId !== id; });
    else if (state.cart.length >= MAX_CART) return toast("한 번에 " + MAX_CART + "곳까지 담을 수 있습니다");
    else state.cart.push(memberAddOn(newEntry(id)));
    save(); render();
  }
  function minPrice(shop) { if (shop.minLabel) return shop.minLabel; var it = shop.items.filter(function (x) { return x.sp; })[0]; return it ? priceStr(it.sp).replace("예약금 ", "").replace(/현장결제 /g, "") + "~" : "상담 안내"; }
  function chips(list, cur, attr) { return '<div class="chips">' + list.map(function (c) { return '<button class="chip' + (c === cur ? " on" : "") + '" data-' + attr + '="' + esc(c) + '">' + esc(c) + "</button>"; }).join("") + "</div>"; }

  /* 마사지 7곳 비교표(아이디어 ⑥, 원장 261125-74) — 수익 칸은 로그인 뒤 내부 자료(S.massageProfit)가 열렸을 때만 */
  function massageTable() {
    var M = S.massageCmp, P = S.massageProfit; if (!M || !M.length) return "";
    var hd = ["업체", "픽업·드랍", "아동", "출국일 공항 드랍"].concat(P ? ["수익(내부)"] : []);
    return '<details class="card" data-key="mascmp" style="margin-top:8px"><summary><b>마사지 ' + M.length + '곳 한눈에 비교</b> <span class="note">픽업·드랍 · 아동 · 출국일 공항 드랍' + (P ? " · 수익" : "") + '</span></summary><div class="scroll"><table><tr>' + hd.map(function (x) { return "<th>" + x + "</th>"; }).join("") + "</tr>" +
      M.map(function (x) { var s = shopById(x[0]); return "<tr><td><b>" + esc(s ? s.name : x[0]) + "</b></td><td>" + esc(x[1]) + "</td><td>" + esc(x[2]) + "</td><td>" + esc(x[3]) + "</td>" + (P ? "<td>" + esc(P[x[0]] || "") + "</td>" : "") + "</tr>"; }).join("") +
      "</table></div>" + (P ? '<p class="note">수익 칸은 사장님 화면에만 보입니다(손님·업체 글에는 나가지 않습니다).</p>' : '<p class="note">수익 칸은 로그인하면 보입니다.</p>') + "</details>";
  }
  /* 남부투어 로컬페이지 vs 세친구 수익 비교(아이디어 ⑤, 원장 261116-53~59). 투윙스 순수익 = 로컬 (예약금 − 넷가) / 세친구 (커미션 − 페이백 5,000) — 둘 다 인당 */
  function southBox(c) {
    var SC = S.southCmp, lk = shopById("lokal"); if (!SC || !lk) return "";
    var rows = [], cmp = function (name, n, lp, fname, fp) {
      rows.push(name + " " + n + "명: 로컬페이지 " + won(lp) + " vs 세친구 " + fname + " " + won(fp) + " → " + (lp > fp ? "로컬페이지가 " + won(lp - fp) + " 이득" : fp > lp ? "세친구가 " + won(fp - lp) + " 이득" : "같음(손님 총액이 낮은 쪽·손님이 원한 쪽)"));
    }, lprof = function (it) { return (it.sp.dep || 0) - ((it.net || {}).dep || 0); };
    c.rows.forEach(function (r, i) {
      var e = state.cart[i];
      if (r.shop.id === "lokal") r.lines.forEach(function (l) { var m = SC[l.it.key]; if (m) cmp(lab(l.it, e), l.n, lprof(l.it) * l.n, m[0], (m[1] - 5000) * l.n); else rows.push(lab(l.it, e) + " " + l.n + "명: 로컬페이지 " + won(lprof(l.it) * l.n) + " — 세친구에 같은 상품이 없습니다"); });
      if (r.shop.id === "friends") {
        var o = String(e.option || "").replace(/\s+/g, ""), k = Object.keys(SC).filter(function (x) { return SC[x] && new RegExp(SC[x][2]).test(o); })[0], it = k && lk.items.filter(function (x) { return x.key === k; })[0];
        if (!r.pax) return;
        if (it) cmp(SC[k][0], r.pax, lprof(it) * r.pax, SC[k][0], (SC[k][1] - 5000) * r.pax);
        else rows.push("세친구 투어 종류(오캐모·오캐·오투·오모·모캐·캐녀닝)를 적으면 로컬페이지와 수익을 비교합니다" + (/모알보알\s*단품|^모알보알$/.test(String(e.option || "")) ? " — 모알보알 단품은 로컬페이지에 없습니다" : ""));
      }
    });
    if (!rows.length) return "";
    return '<div class="card" data-key="southcmp" style="margin-top:8px;border-left:4px solid #c9a227"><b>남부투어 수익 비교(내부용)</b><div class="note">• ' + rows.map(esc).join("<br>• ") + '</div><p class="note" style="margin:4px 0 0">인당 투윙스 순수익(손님 5,000원 혜택을 뺀 값). 단독은 세친구로(로컬페이지 단독은 할인 없음). 손님·업체 글에는 나가지 않습니다.</p></div>';
  }
  function viewHome() {
    var q = state.q.trim().toLowerCase();
    // 상품 이름으로도 찾는다(임산부·키즈·포핸즈·핫스톤 — 감사 PB-B-17, P9). 띄어쓰기는 무시
    var qn = q.replace(/\s+/g, "");
    var shops = D.shops.filter(function (s) { return (state.cat === "전체" || s.cat === state.cat) && (!q || (s.name + s.cat + s.tagline + " " + s.items.map(function (it) { return it.label; }).join(" ")).toLowerCase().replace(/\s+/g, "").indexOf(qn) >= 0); })
      .sort(function (a, b) { return a.name.localeCompare(b.name, "ko"); });
    return '<input class="search" id="q" placeholder="업체명·상품 검색 (예: 호핑, 라움)" value="' + esc(state.q) + '">' + chips(["전체"].concat(D.categories), state.cat, "cat") +
      '<p class="note" style="margin:6px 2px 0">업체 ' + shops.length + "곳 · [담기]를 누르면 견적에 들어갑니다(한 번에 " + MAX_CART + "곳까지).</p>" + (state.cat === "마사지" ? massageTable() : "") +
      '<div class="list">' + (shops.length ? shops.map(function (s) {
        return '<div class="row"><button class="shop grow" data-shop="' + s.id + '"><div class="grow" style="min-width:0"><div class="cat">' + s.cat + '</div><div class="nm">' + esc(s.name) + '</div><div class="tg">' + esc(s.tagline) + '</div></div><div class="pr">' + esc(minPrice(s)) + "</div></button>" +
          '<button class="btn sm ' + (inCart(s.id) ? "gold" : "ghost") + '" data-cart="' + s.id + '">' + (inCart(s.id) ? "담김 ✓" : "담기") + "</button></div>";
      }).join("") : '<div class="empty">검색 결과가 없습니다.</div>') + "</div>";
  }
  var LASTGEN = {}; // 마지막으로 화면에 그린 자동 글(손으로 고치기 시작한 때의 글을 기억하는 데 쓴다)
  function outStale(id) { return state.edited[id] != null && state.editedBase[id] != null && LASTGEN[id] != null && state.editedBase[id] !== LASTGEN[id]; }
  function outBox(id, title, text) {
    LASTGEN[id] = text;
    var ed = state.edited[id] != null, v = ed ? state.edited[id] : text;
    return '<div class="out" data-key="out_' + id + '"><div class="hd"><b>' + title + (ed ? ' <span class="badge">손으로 고침</span>' : "") + '</b><span><button class="btn sm ghost" data-reset="' + id + '">원래대로</button> <button class="btn sm gold" data-copy="' + id + '">복사</button></span></div>' +
      (outStale(id) ? '<p class="warn" data-key="stale_' + id + '">⚠ 손으로 고친 뒤에 금액·인원·날짜 등 계산이 바뀌었습니다. 고친 글은 그대로 두었습니다 — 새 계산으로 다시 만들려면 [원래대로]를 누르세요.</p>' : "") +
      '<textarea data-key="ta_' + id + '" data-out="' + id + '" rows="' + Math.min(18, Math.max(4, v.split("\n").length + 1)) + '">' + esc(v) + "</textarea></div>";
  }
  function viewShop() {
    var s = shopById(state.shopId); if (!s) return viewHome();
    var nv = state.showNet && PRIV.ok, rows = s.items.map(function (it) {
      var cm = s.commission || 0, net = it.sp && !s.rent ? (cm ? it.sp : (it.net || { on: it.sp.on, usd: it.sp.usd })) : null, g = function (o, k) { return (o && o[k]) || 0; };
      var pk = !it.sp ? 0 : cm ? Math.round(g(it.sp, "dep") * cm) : g(it.sp, "dep") - g(net, "dep"), pp = !it.sp ? 0 : cm ? Math.round(g(it.sp, "on") * cm) : g(it.sp, "on") - g(net, "on"), pu = !it.sp ? 0 : cm ? Math.round(g(it.sp, "usd") * cm) : g(it.sp, "pre") + g(it.sp, "usd") - g(net, "pre") - g(net, "usd");
      return "<tr><td>" + esc(it.label) + '</td><td class="off">' + (it.off ? priceStr(it.off) : "-") + '</td><td class="sp">' + priceStr(it.sp) + "</td>" + (nv ? "<td>" + (s.rent ? "아래 표" : s.noNet || !net ? "미입력" : cm ? "커미션 " + (cm * 100) + "%" : priceStr(net)) + "</td><td><b>" + (s.noNet || !net ? "-" : profitStr(pk, pp, pu)) + "</b></td>" : "") + "</tr>";
    }).join("");
    return '<button class="btn sm ghost" data-view="home">← 목록</button>' +
      '<div class="card" style="margin-top:10px"><div class="cat">' + s.cat + "</div><h1>" + esc(s.name) + "</h1><p>" + esc(s.tagline) + '</p><div class="row"><button class="btn ' + (inCart(s.id) ? "ghost" : "gold") + ' grow" data-cart="' + s.id + '">' + (inCart(s.id) ? "견적에서 빼기" : "견적에 담기") + '</button>' + (state.cart.length ? '<button class="btn grow" data-view="quote">견적 작성으로 →</button>' : "") + "</div></div>" +
      '<div class="card" style="margin-top:10px"><div class="row"><h2 class="grow">요금</h2>' + (PRIV.ok ? '<button class="btn sm ' + (nv ? "" : "ghost") + '" id="toggleNet">' + (nv ? "넷가 숨기기" : "넷가 보기") + "</button>" : '<span class="note">🔒 넷가는 로그인 후</span>') + '</div><div class="scroll"><table><tr><th>구분</th><th>공식 요금</th><th>' + B + " 스페셜</th>" + (nv ? "<th>넷가(내부)</th><th>1인 수익</th>" : "") + "</tr>" + rows + "</table></div>" + (nv && s.rent ? rentNetTable(s) : "") +
      (nv ? '<p class="warn">넷가·수익은 이 화면에서만 보이고, 복사되는 글에는 들어가지 않습니다.</p>' : "") +
      (s.refund ? '<p class="note">환불: ' + esc(s.refund) + "</p>" : "") + (s.memo ? '<p class="note">메모(내부용): ' + esc(s.memo) + "</p>" : "") + "</div>" +
      '<div class="card" style="margin-top:10px"><h2>손님께 바로 보내기</h2>' + (s.oneBox ? outBox("intro_" + s.id, s.oneBox, Text.intro(s)) : outBox("intro_" + s.id, "업체 소개 + 상세 글 링크", Text.intro(s)) + outBox("price_" + s.id, s.rent ? "요금 안내" : "요금 안내(공식 요금 / " + B + " 스페셜)", Text.price(s))) + "</div>"; // '예약 완료 후 안내' 칸은 뺌 — 견적 작성 ③ 입금 확인·완료 글로 보낸다(원장 261127-97)
  }
  function field(e, i, key, label, type, opts) {
    var v = esc(e[key] || ""), at = 'data-e="' + i + '" data-k="' + key + '"', dk = ' data-key="f_' + e.shopId + "_" + key + '"';
    if (opts) return "<div" + dk + "><label>" + label + "</label><select " + at + '><option value="">선택</option>' + opts.map(function (o) { return "<option" + (o === e[key] ? " selected" : "") + ">" + o + "</option>"; }).join("") + "</select></div>";
    return "<div" + dk + "><label>" + label + "</label><input " + at + (key === "pickup" || key === "drop" ? ' list="places"' : "") + ' type="' + (type || "text") + '" value="' + v + '"></div>';
  }
  /* 메뉴가 많은 업체(6개 이상): 메뉴를 고르고 수량을 정해 [추가] — 고른 메뉴만 아래에 나온다 */
  function menuPick(s, e, i) {
    if (s.items.length <= 5) return "";
    var any = s.items.some(function (it) { return e.q[it.key] > 0; }), qn = []; for (var n = 1; n <= 20; n++) qn.push(n);
    return '<label>메뉴 고르기 → 수량 → [추가]</label><div class="pick"><select id="msel' + i + '">' + s.items.map(function (it) { return '<option value="' + it.key + '">' + esc(it.label + " · " + priceStr(it.sp).replace("예약금 ", "").replace(/현장결제 /g, "")) + "</option>"; }).join("") + '</select><select id="mqty' + i + '">' + qn.map(function (n) { return '<option value="' + n + '">' + n + "</option>"; }).join("") + '</select><button class="btn sm gold" data-madd="' + i + '">추가</button></div>' +
      (any ? '<p class="note" style="margin:8px 0 2px">고른 메뉴 (수량을 0으로 바꾸면 빠집니다)</p>' : '<p class="note" style="margin:8px 0 0">아직 고른 메뉴가 없습니다.</p>');
  }
  /* 렌트카 업체 넷가 표(내부 — 업체 상세 '넷가 보기'일 때만, 원장 261129-02·45). 업체마다 시내 시간제 표 + 그 업체 왕복 코스 표 + 편도(참고) 표 */
  function rentNetTable(s) {
    var P = function (n) { return n ? peso(n) : "-"; }, ch = s.cars.map(function (c) { return "<th>" + esc(c[1]) + "</th>"; }).join("");
    var tbl = function (h, rows) { return '<div class="scroll"><table>' + h + rows + "</table></div>"; };
    return rcVendors(s).map(function (v, n) {
      var city = tbl("<tr><th>차종</th><th>기본 " + (v.baseHrs || 2) + "시간</th><th>1시간 초과</th>" + (v.dayHrs ? "<th>" + v.dayHrs + "시간(시내)</th>" : "") + "<th>산 위(탑스 등)</th><th>시라오만</th><th>산 위+시라오</th></tr>",
        s.cars.map(function (c) {
          var k = (v.cars || {})[c[0]] || {}, m = rcHillNet(v, c[0], true, false), sr = rcHillNet(v, c[0], false, true), b = rcHillNet(v, c[0], true, true);
          return "<tr><td>" + esc(c[1]) + "</td><td>" + P(k.base) + "</td><td>" + P(k.hr) + "</td>" + (v.dayHrs ? "<td>" + P(k.day) + "</td>" : "") + "<td>" + P(m.mtn) + "</td><td>" + P(sr.sir) + "</td><td>" + P(b.mtn + b.sir) + "</td></tr>";
        }).join(""));
      var tr = rcTripsOf(s, v), trips = tr.length ? tbl("<tr><th>왕복 코스(넷가)</th>" + ch + "</tr>", tr.map(function (t) {
        var o = (v.trips || {})[t[0]] || {}; return "<tr><td>" + esc(t[1]) + (o.en ? ' <span class="note">(' + esc(o.en.replace(/ round trip$/, "")) + ")</span>" : "") + "</td>" + s.cars.map(function (c) { return "<td>" + P(o[c[0]]) + "</td>"; }).join("") + "</tr>";
      }).join("")) : "";
      var one = (v.oneway || []).length ? tbl("<tr><th>편도(넷가 — 손님가는 그 차 2시간 기본요금)</th>" + ch + "</tr>", rcOneways(v).map(function (o) { return "<tr><td>" + esc(o.place) + (o.memo ? ' <span class="note">(' + esc(o.memo) + ")</span>" : "") + "</td>" + s.cars.map(function (c) { return "<td>" + P(o.net[c[0]]) + "</td>"; }).join("") + "</tr>"; }).join("")) : "";
      return '<p class="note" style="margin:12px 0 4px"><b>렌트카 넷가 — 업체' + (n + 1) + " " + esc(v.name) + (v.src ? " " + esc(v.src) : "") + (v.id === (s.rentNet || {}).use ? " (기본 업체)" : "") + "</b> · " +
        (v.dayHrs ? v.dayHrs + "시간 이상은 시간 계산과 " + v.dayHrs + "시간 요금 + 초과 중 더 싼 쪽 · " : "") + (v.mtn ? "" : "산 위는 그 차 " + (v.mtnHrs || 1) + "시간 · ") +
        (v.spots || []).map(function (sp) { return sp[2] + " " + P(sp[1]) + " · "; }).join("") + "왕복 손님가 = 넷가 + " + P(v.tripAdd) + "</p>" + city + trips + one;
    }).join("");
  }
  /* 렌트카 견적 칸(원장 261128-28) — 정해진 일정을 넣는다. 선택 칸 '자동'은 출발~도착 시각·장소 낱말로 앱이 정한다 */
  function rentCard(s, e, i, r) {
    var x = r.rent, nn = function (a, b, u) { var o = []; for (var k = a; k <= b; k++) o.push(k + u); return o; }, info = [];
    if (x.hrs && !x.trip && !x.ow) info.push("이용 시간 " + x.hrs + "시간" + (x.manual ? "(직접 고름)" : x.span != null ? "(출발~도착 " + spanKo(x.span) + (x.span % 60 || x.span < 120 ? " → " + x.hrs + "시간으로 계산" : "") + ")" : ""));
    if (!e.rcTrip) e.rcTrip = RC_CITY; // 11-29 전 기록은 '요금 종류' 칸이 없다 — 시내 시간제
    if (x.trip) info.push("요금 종류: " + x.trip[1] + " — 왕복 고정 요금(시간·산 위·시라오 추가 없음)");
    else if (x.ow) info.push("요금 종류: " + x.ow.name + " — 손님가는 그 차 2시간 기본요금, 넷가는 업체 편도 요금(시간·산 위·시라오 추가 없음)");
    else {
      info.push("산 위 추가: " + (x.mtn.on || x.sir.on ? "있음" : "없음") + (x.mtn.on && x.mtn.auto ? "(장소에 '" + x.mtn.hit + "')" : !x.mtn.on && x.sir.on ? "(시라오에 따라 — 넷가는 시라오 " + (r.rcHill && r.rcHill.sir ? peso(r.rcHill.sir) : "몫") + "만)" : ""));
      info.push("시라오 추가: " + (x.sir.on ? "있음" : "없음") + (x.sir.on && x.sir.auto ? "(장소에 '" + x.sir.hit + "')" : ""));
    }
    if (x.vendor) info.push("넷가: " + x.vendor.name + (x.vendor.src ? " " + x.vendor.src : "") + (r.rcNet && r.rcNet.day && !x.trip ? " · " + r.rcNet.from + "시간 요금 + 초과 시간이 더 싸서 그것으로 계산" : ""));
    var sum = r.noPrice ? (s.quoteNote || "") : x.guest ? "손님이 이용 당일 기사님께 직접 " + peso(r.sp.on) + " (넷가 그대로 · 수익 0)"
      : r.allPrepay ? "손님 예약 시 " + peso(r.sp.on) + " → 원화 " + won(r.payNow) + "(1페소 = " + state.rate + "원) · 업체 넷가 " + peso(r.net.on) + "(사장님 지캐시 송금) · 수익 " + profitStr(r.profitKrw, r.profitPhp, r.profitUsd)
      : "손님 예약 시 " + usd(r.sp.pre) + " · 업체 넷가 " + peso(r.net.on) + "(사장님 지캐시 송금) · 수익 " + usd(r.profitUsd) + " − " + peso(-r.profitPhp);
    var vs = rcVendors(s), tops = [RC_CITY].concat(rcTripsOf(s, x.vendor).map(function (t) { return t[1]; }), rcOneways(x.vendor).map(function (o) { return o.name; }));
    if (e.rcTrip && tops.indexOf(e.rcTrip) < 0) tops.push(e.rcTrip); // 업체를 바꿔 그 업체에 없는 코스·편도가 남았으면 보이게 두고 빨간 경고로 알린다
    var cmp = rcCompareText(rcCompare(s, e), e); // 업체별 넷가 비교(원장 261129-59) — 넷가가 열렸고 업체가 둘 이상일 때만, 이 카드(사장님 화면)에만
    return '<div class="card" data-key="cart_' + s.id + '" style="margin-top:10px"><div class="row"><div class="grow"><div class="cat">' + s.cat + "</div><h2>" + esc(s.name) + '</h2></div><button class="btn sm danger" data-cart="' + s.id + '">빼기</button></div>' +
      '<p class="note">★ 견적 필수: 날짜·차종·인원·출발 시각 + 도착 예정 시각(또는 이용 시간). 정해진 일정을 넣으면 ①~④ 글이 만들어집니다. 손님 카톡은 아래 [손님이 채워 보낸 내용 붙여넣기]에 넣고 <b>[AI로 읽기]</b>를 누르면 날짜·출발 시각·장소·들를 곳·도착 시각·인원·짐이 채워집니다(손님이 차를 말하면 차종·대수도 채워집니다).</p>' +
      '<div class="grid2">' + field(e, i, "rcPay", "업체 결제 방식 ★", "", RC_PAY) + field(e, i, "date", "이용 날짜 ★", "date") +
      (vs.length > 1 ? field(e, i, "rcVendor", "렌트카 업체(넷가 기준 — 안 고르면 " + ((vs.filter(function (v) { return v.id === (s.rentNet || {}).use; })[0] || vs[0]).name) + ")", "", vs.map(function (v) { return v.name; })) : "<div></div>") + // 업체가 둘 이상일 때만 — 업체를 먼저 고르면 요금 종류에 그 업체 왕복 코스만 나온다(원장 261129-45·50)
      field(e, i, "rcTrip", "요금 종류 (시내 시간제 / 시외 왕복 / 편도)", "", tops) +
      field(e, i, "rcCar", "차종 ★", "", s.cars.map(function (c) { return c[1]; })) + field(e, i, "rcCars", "대수", "", nn(1, 4, "대")) +
      field(e, i, "rcAdults", "성인 ★", "", nn(1, 30, "명")) + field(e, i, "rcKids", "아동", "", nn(0, 20, "명")) +
      field(e, i, "time", "출발 시각 ★ (예: 12:00)") + field(e, i, "pickup", "출발 장소") +
      field(e, i, "rcArrive", "도착 예정 시각 (예: 21:00)") + field(e, i, "drop", "도착 장소") +
      field(e, i, "rcHours", "이용 시간", "", [RC_HAUTO].concat(nn(2, 16, "시간"))) + field(e, i, "luggage", "짐(캐리어)", "", ["있음", "없음"]) +
      field(e, i, "rcMtn", "산 위(탑스·레아 신전 등)", "", [RC_AUTO, "감", "안 감"]) + field(e, i, "rcSirao", "시라오가든", "", [RC_AUTO, "감", "안 감"]) + "</div>" +
      '<div style="margin-top:10px">' + field(e, i, "rcStops", "들를 곳 (순서대로, 쉼표로 — 예: 시라오가든, 아얄라몰, 파크몰)") + "</div>" +
      '<div style="margin-top:10px"><label>특이사항(손님 글에 들어감)</label><textarea data-e="' + i + '" data-k="note" style="min-height:60px">' + esc(e.note) + "</textarea></div>" +
      '<div style="margin-top:10px">' + field(e, i, "rcEn", "업체에 보낼 영어 메모(선택 — ④ 업체 전달폼 끝에 그대로 붙음)") + "</div>" +
      '<div data-key="rules_' + s.id + '">' + (r.warns || []).map(function (w) { return '<p class="warn' + (w.hard ? " big" : "") + '">' + (w.hard ? "🚨 " : "⚠ ") + esc(w.t) + "</p>"; }).join("") + "</div>" +
      '<p class="note" style="margin:8px 0 0">' + esc(info.join(" · ")) + "</p>" +
      '<p class="note" style="margin:4px 0 0"><b>' + esc(sum) + "</b></p>" +
      (cmp ? '<div data-key="rccmp_' + s.id + '" style="margin-top:8px;background:var(--greenbg);border-radius:10px;padding:8px 10px"><p class="note" style="margin:0">' + esc(cmp.line) + '</p><p class="note" style="margin:3px 0 0;color:var(--green);font-weight:700">' + (cmp.cheaper ? "💰 " : "") + esc(cmp.tip) + "</p></div>" : "") + "</div>";
  }
  /* 골프 라운드 칸: data-rd="견적번호.라운드번호.칸" (원장 261125-70) */
  function setRd(path, v) { var p = path.split("."), e = state.cart[+p[0]]; if (!e || !e.rounds || !e.rounds[+p[1]]) return; e.rounds[+p[1]][p[2]] = v; e.date = entryDates(e)[0] || ""; }
  function roundsBox(s, e, i, r) {
    var px = []; for (var n = 1; n <= 10; n++) px.push(n);
    return '<div data-key="rounds_' + s.id + '" style="margin:10px 0"><p class="note" style="margin:0 0 6px">라운드마다 한 줄 — 날짜·골프장·인원을 넣으면 주중/주말(토·일·필리핀 공휴일)과 2~3인/4~7인 요금을 앱이 고릅니다.</p>' + e.rounds.map(function (rd, j) {
      var l = r.lines.filter(function (x) { return x.rd === j; })[0], at = function (k) { return 'data-rd="' + i + "." + j + "." + k + '"'; };
      return '<div class="card" data-key="rd_' + j + '" style="margin:6px 0;padding:10px"><div class="row"><b class="grow">' + (j + 1) + "라운드</b>" + (e.rounds.length > 1 ? '<button class="btn sm ghost" data-rddel="' + i + "." + j + '">이 라운드 빼기</button>' : "") + '</div><div class="grid2">' +
        '<div data-key="rdf_' + j + '_date"><label>날짜 ★</label><input type="date" ' + at("date") + ' value="' + esc(rd.date || "") + '"></div>' +
        '<div data-key="rdf_' + j + '_course"><label>골프장 ★</label><select ' + at("course") + '><option value="">선택</option>' + s.rounds.map(function (g) { return '<option value="' + g[0] + '"' + (rd.course === g[0] ? " selected" : "") + ">" + esc(g[1]) + "</option>"; }).join("") + "</select></div>" +
        '<div data-key="rdf_' + j + '_pax"><label>인원 ★</label><select ' + at("pax") + '><option value="">선택</option>' + px.map(function (x) { return '<option value="' + x + '"' + (String(rd.pax) === String(x) ? " selected" : "") + ">" + x + "명" + (x < 2 || x > 7 ? " (직접 견적)" : "") + "</option>"; }).join("") + "</select></div>" +
        '<div data-key="rdf_' + j + '_time"><label>희망 티업 시간</label><input ' + at("time") + ' value="' + esc(rd.time || "") + '" placeholder="예: 07:00"></div></div>' +
        (l ? '<p class="note" style="margin:6px 0 0">' + esc(lab(l.it, e)) + " · 1인 " + priceStr(l.it.sp) + " × " + l.n + "명</p>" : "") + "</div>";
    }).join("") + '<button class="btn sm gold" data-rdadd="' + i + '">+ 라운드 추가</button></div>';
  }
  function viewQuote() {
    if (!PRIV.ok) return "<h1>견적·예약 작성</h1>" + lockCard();
    var gch = false; state.cart.forEach(function (e) { if (golfNorm(e)) gch = true; }); if (gch) save(); // 골프 옛 기록·새로 담은 골프 → 라운드 줄로(원장 261125-70)
    if (!state.cart.length) return '<div class="empty"><p>견적에 담긴 업체가 없습니다.</p><p class="note">업체 목록에서 [담기]를 누르면 여기에 들어옵니다. 한 번에 ' + MAX_CART + '곳까지 함께 견적을 낼 수 있습니다.</p><button class="btn gold" data-view="home">업체 고르기</button></div>';
    var c = Calc.cart(), nums = []; for (var n = 0; n <= 20; n++) nums.push(n);
    var h = '<h1>견적·예약 작성</h1><div class="card"><h2>손님 정보</h2><div class="grid2"><div><label>대표자 성함</label><input data-c="name" value="' + esc(state.cust.name) + '"></div>' + (state.cust.useContact || state.cust.contact || state.cart.some(function (e) { return needsContact(shopById(e.shopId)); }) ? '<div><label>카카오톡 ID 또는 연락처</label><input data-c="contact" value="' + esc(state.cust.contact) + '"></div>' : "") + '</div>' +
      '<label class="chk"><input type="checkbox" id="useContact"' + (state.cust.useContact ? " checked" : "") + '> 카카오톡 ID·연락처 칸 쓰기(업체가 손님께 직접 연락하는 곳 등 필요할 때만)</label>' +
      '<label class="chk"><input type="checkbox" id="isMember"' + (state.cust.member ? " checked" : "") + '><span><b>카페 회원 혜택 적용</b><br><small style="font-weight:400">조건: 가입인사 1 + 댓글 2 · 입금 전 닉네임 확인<br>할인: 처음 상담 뒤에 더한 업체만 예약금 30%(팀당 최대 2만원) — 두 번째 업체부터 [추가 예약]이 자동 체크됩니다(처음 상담 때 고른 업체면 풀어 주세요)</small></span></label>' + // 원장 261205-55 · 12-05 문구 정리
      (state.cust.member ? '<div data-key="nickrow" style="margin-top:6px"><label>카페 닉네임</label><input data-c="nick" value="' + esc(state.cust.nick || "") + '" placeholder="입금 전에 받은 닉네임"></div>' : "") +
      '<details style="margin-top:10px"><summary class="note">손님이 채워 보낸 내용 붙여넣기</summary><textarea id="paste" placeholder="손님이 보낸 글을 그대로 붙여넣고 [내용 읽기]를 누르세요"></textarea><div class="row" style="margin-top:6px;flex-wrap:wrap"><button class="btn sm" id="doParse">내용 읽기</button><button class="btn sm gold" id="doAi">AI로 읽기(자유롭게 쓴 글)</button></div><p class="note" id="aiMsg" style="margin:6px 0 0">[내용 읽기]는 양식대로 채운 글을 바로 읽습니다(무료). [AI로 읽기]는 양식 없이 쓴 글도 읽지만 로그인이 필요하고 건당 소액의 AI 사용료가 듭니다.</p></details></div>';
    state.cart.forEach(function (e, i) {
      var s = shopById(e.shopId), r = c.rows[i], mas = s.cat === "마사지", pt = pickupTimeShop(s), noAge = (mas && !kidIn(s, e)) || s.noAges; // 마사지도 아동 코스를 담으면 나이 칸(감사 PB-B-20)
      if (s.rent) { h += rentCard(s, e, i, r); return; } // 렌트카 전용 칸(원장 261128-28)
      h += '<div class="card" data-key="cart_' + s.id + '" style="margin-top:10px"><div class="row"><div class="grow"><div class="cat">' + s.cat + "</div><h2>" + esc(s.name) + '</h2></div><button class="btn sm danger" data-cart="' + s.id + '">빼기</button></div>' +
        '<p class="note">★ 견적 필수: 날짜·인원' + (mas ? "·코스" : "") + ". 나머지는 예약 확정 때 채워도 됩니다.</p>" +
        (state.cust.member && s.memberPerk ? '<label class="chk" data-key="addon_' + s.id + '"><input type="checkbox" data-addon="' + i + '"' + (e.addOn ? " checked" : "") + '><span>추가 예약 (처음 상담 뒤에 더한 업체 → 카페 회원 할인)</span></label>' : "") +
        (isRounds(s, e) ? roundsBox(s, e, i, r) :
        '<div class="grid2">' + field(e, i, "date", s.form === "airport" ? "막탄공항 도착 날짜 ★(세부 날짜)" : "이용 날짜 ★", "date") + (mas ? (s.needStart ? field(e, i, "start", "마사지 시작 시간") : "") : pt ? "" : (s.timeOptions ? field(e, i, "time", "선택", "", s.timeOptions) : field(e, i, "time", s.form === "airport" ? "막탄공항 도착 시간 ★ (예: 00:40)" : "시간(필요 시)"))) + (s.form === "airport" ? field(e, i, "depDate", "한국 출발 날짜(비우면 자동)", "date") : "") + "</div>" +
        '<div style="margin:10px 0">' + menuPick(s, e, i) + (s.items.length > 5 ? s.items.filter(function (it) { return e.q[it.key] > 0; }) : s.items).map(function (it) {
          return '<div class="qty" data-key="q_' + s.id + "_" + it.key + '"><span>' + esc(lab(it, e)) + "<small>" + priceStr(it.sp) + '</small></span><select data-e="' + i + '" data-q="' + it.key + '">' + nums.map(function (x) { return "<option" + (x === Number(e.q[it.key] || 0) ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select></div>";
        }).join("") + "</div>") +
        (s.sitter ? '<div class="grid2" style="margin-bottom:10px">' + field(e, i, "sitter", "보모 추가(" + (sitterFlat(s) ? "영아 전담, 1명당" : "아이 돌봄") + ", " + (s.prepayOnsite ? "사전입금에 포함" : "현장결제") + ")", "", sitterOpts(s)) + field(e, i, "sitterN", "보모 인원", "", ["1명", "2명", "3명", "4명", "5명"].slice(0, sitterMax(s))) + "</div>" : "") +
        '<div class="grid2">' + (noAge ? "" : field(e, i, "ages", "아동 만 나이")) + (s.pickupCheck ? field(e, i, "pickInc", "픽업·드랍(한국분 가능할 때만)", "", ["포함", "불포함"]) : "") + (noPick(s, e) ? "" : field(e, i, "pickup", "픽업 장소") + (pt ? field(e, i, "time", "픽업 시간") : "") + field(e, i, "drop", "드랍 장소") + field(e, i, "luggage", "짐 보관", "", ["유", "무"])) + (s.optionLabel ? field(e, i, "option", s.optionLabel) : "") + (s.paxText ? field(e, i, "paxText", s.paxText) : "") + "</div>" +
        (s.form === "clubcebu" || s.form === "lokal" ? '<div style="margin-top:10px"><label>예약자 전원 영문이름·생년월일' + (s.form === "clubcebu" ? "·성별" : "") + '</label><textarea data-e="' + i + '" data-k="roster" style="min-height:70px">' + esc(e.roster) + "</textarea></div>" : "") +
        '<div style="margin-top:10px"><label>특이사항(직접 입력)</label><textarea data-e="' + i + '" data-k="note" style="min-height:60px">' + esc(e.note) + "</textarea></div>" +
        (needsContact(s) && !state.cust.contact ? '<p class="warn">이 업체는 손님 카카오톡 ID 또는 한국 연락처가 꼭 필요합니다.</p>' : "") +
        '<div data-key="rules_' + s.id + '">' + (r.warns || []).map(function (w) { return '<p class="warn' + (w.hard ? " big" : "") + '">' + (w.hard ? "🚨 " : "⚠ ") + esc(w.t) + "</p>"; }).join("") +
        (r.weekFix ? '<button class="btn sm gold" data-weekfix="' + i + '">' + (r.weekFix === "we" ? "주말 요금 상품으로 바꾸기" : "주중 요금 상품으로 바꾸기") + "</button>" : "") +
        ((r.extra || []).length || (r.notes || []).length ? '<p class="note" style="margin:8px 0 0">손님 견적에 자동으로 들어가는 줄: ' + (r.extra || []).map(function (x) { return esc(x.label + " " + priceStr(x.p)); }).concat((r.notes || []).map(esc)).join(" / ") + "</p>" : "") + (s.form === "airport" && airLine(e) ? '<p class="note" style="margin:8px 0 0"><b>✈ ' + esc(airLine(e)) + "</b></p>" : "") + "</div>" +
        '<p class="note" style="margin:8px 0 0">' + (r.noPrice ? (s.quoteNote || "요금은 업체가 직접 안내합니다.") : "예약 시 " + nowStr(r.sp) + (onsiteStr(r.sp) ? (s.allPrepay ? " · 예약 시 결제 " : " · 현장결제 ") + onsiteStr(r.sp) : "") + (s.prepayOnsite ? " (원화 사전결제 " + won(r.prepayKrw) + ")" : "")) + "</p></div>";
    });
    if (c.pre) h += '<div class="card" data-key="fxcard" style="margin-top:10px">' + fxInput() + "</div>";
    if (c.rows.some(function (r) { return r.shop.prepayOnsite || r.allPrepay; })) h += '<div class="card" data-key="ratecard" style="margin-top:10px"><label>페소 → 원 환산(클럽세부·렌트카 왕복 등 페소 요금 사전결제용, 1페소당 원)</label><input id="rate" type="number" step="0.1" value="' + state.rate + '"></div>';
    h += '<div class="total" style="margin-top:12px"><small>손님이 지금 입금할 금액</small><div class="big">' + ([c.payNow ? won(c.payNow) : "", c.pre ? usd(c.pre) : ""].filter(Boolean).join(" + ") || "0원") + "</div>" + (c.pre ? "<small>달러분 원화 " + won(fxKrw(c.pre)) + fxNote() + "</small>" : "") + "<small>현장결제 합계 " + (onsiteStr({ on: c.on, usd: c.usd }) || "없음") + "</small>" + (state.cust.member ? "<small>카페 회원 할인 " + (c.member ? won(c.member) + " 적용(추가 예약만 예약금 30%, 천 원 단위 버림" + (c.rows.some(function (r) { return r.memberCut; }) ? ", 팀당 상한 2만원에 걸려 줄임" : "") + ")" : "0원 — 처음 상담 때 고른 업체는 할인이 없습니다. 나중에 더한 업체면 그 업체 칸 맨 위 [추가 예약]을 체크하세요(숙소·골드·엘스파·오션·오아시스·비원·골프·공항픽업 등은 대상 아님)") + "</small>" : "") + '</div>' +
      '<div class="profit" style="margin-top:8px">예상 수익: ' + profitStr(c.profitKrw, c.profitPhp, c.profitUsd) + (c.unknown.length ? " · 수익 미계산: " + esc(c.unknown.join(", ")) : "") + " (손님·업체용 글에는 나가지 않습니다)</div>" + southBox(c);
    var tabs = [["ask", "① 문의 답변"], ["quote", "② 견적·입금 안내"], ["done", "③ 입금 확인·완료"], ["vendor", "④ 업체 전달폼"]];
    h += '<div class="card" data-key="outcard" style="margin-top:12px"><div class="tabs">' + tabs.map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (state.tab === t[0] ? "on" : "") + '">' + t[1] + "</button>"; }).join("") + "</div>";
    if (state.tab === "ask") h += outBox("ask", "손님께 보낼 문의 답변(빈칸 채워 달라는 안내)", Text.ask());
    if (state.tab === "quote") h += outBox("quote", "견적과 입금 안내", Text.quote());
    if (state.tab === "done") h += outBox("done", "입금 확인 + 마무리 인사", Text.done());
    if (state.tab === "vendor") h += state.cart.map(function (e) { return outBox("vendor_" + e.shopId, shopById(e.shopId).name + "에 보낼 예약폼 (" + B + " 수익은 빠져 있습니다)", Text.vendor(e)); }).join("");
    var ob = openBk(state.openId);
    h += '</div>' + (ob ? '<p class="note" data-key="openNote" style="margin:12px 0 0">📂 장부에서 불러온 기록: <b>' + esc(ob.name || "(이름 없음)") + "</b> · " + esc(ob.created) + " · " + esc(ob.status) + " — [이 기록 고쳐 저장]은 그 기록을 바꾸고(실적이 두 번 잡히지 않음), 다른 손님이면 [새 기록으로 저장]을 누르세요.</p>" : "") +
      '<div class="row" data-key="saverow" style="margin-top:12px;flex-wrap:wrap">' + (ob ? '<button class="btn gold grow" id="saveBooking">이 기록 고쳐 저장</button><button class="btn" id="saveBookingNew">새 기록으로 저장</button>' : '<button class="btn gold grow" id="saveBooking">장부에 저장</button>') + '<button class="btn ghost" id="clearCart">새 견적</button></div>';
    return h;
  }

  /* ---------- 솔타나 → 비비안 같은 조건 넘기기 (💡 idea-1125-vivien-philboard, 사장님 '진행' 11-25 → 원장 261126-21 ⑥) ----------
     솔타나 만실 때 날짜·객실·인원·항공편·영문 이름·인원 구성을 비비안 탭으로 옮긴다. 비비안은 입국팩·출국팩만 있어 룸온리 박은 빠진다.
     인원: 솔타나는 객실당 성인 2명 기준 + '추가' 칸(성인·만 7~11세·만 7세 미만 아동 모두 추가로 적음, 여행업지식 Y1-0358)이라
     성인 = 객실 × 2 + 성인 추가, 아동 = 만 7~11세 + 만 7세 미만(둘 다 비비안 '만 11세 이하'). 총 인원을 적었으면 그 수에 맞춘다. 화면에 '확인' 안내를 남긴다 */
  var vivFromSol = null; // 옮긴 직후 비비안 탭에 띄울 안내(저장하지 않음 — 탭을 바꾸거나 새 견적이면 사라짐)
  function solToVivPlan() {
    var s = state.stay.sol, p = ST.soltana.filter(function (x) { return x.key === s.key; })[0] || ST.soltana[0];
    if (!p.pack) return null; // 룸온리만 — 비비안엔 룸온리가 없다
    var rooms = Math.max(1, +s.rooms || 1), aA = +s.addAdult || 0, aK = +s.addKid || 0, aB = +s.addBaby || 0, tot = Math.max(0, +s.totalPax || 0);
    var adults = 2 * rooms + aA, kids = aK + aB;
    if (tot) { adults = Math.min(adults, tot); kids = Math.max(0, tot - adults); }
    var nights = p.room ? Math.min(ST.soltanaMaxNights, Math.max(1, +s.nights || 1)) : 0, notes = [];
    var key = p.pack, checkin = "", outDate = "";
    if (key === "in") checkin = s.checkin || "";
    else if (key === "out") { if (!p.room) checkin = s.checkin || ""; else notes.push("출국팩 체크인 날짜를 넣어 주세요(솔타나 칸의 날짜는 룸온리 시작일이라 옮기지 않았습니다)."); }
    else { checkin = s.checkin || ""; notes.push("출국팩 체크인 날짜를 넣어 주세요(솔타나 입국팩+출국팩은 날짜가 하나라 출국팩 날짜는 비워 두었습니다)."); }
    if (nights) notes.push("솔타나 룸온리 " + nights + "박은 비비안에 없어 빠졌습니다 — 그 밤들은 다른 숙소로 따로 안내하세요.");
    if (s.tier !== "official") notes.push("솔타나 '" + ((ST.soltanaTiers.filter(function (t) { return t.key === s.tier; })[0] || {}).name || s.tier) + "' 요금은 비비안에 없습니다 — 비비안은 객실당 " + usd(ST.vivien.price.in) + " 한 가지입니다.");
    if (+s.kidBf) notes.push("솔타나 '아이 조식 따로 요청'은 비비안에 조식이 없어 옮기지 않았습니다.");
    if (+s.kidBed) notes.push("솔타나 '아이 엑스트라베드 따로 요청'은 비비안에 없는 항목이라 옮기지 않았습니다.");
    notes.push("인원은 솔타나 추가 인원 칸으로 계산했습니다(성인 " + adults + "명 = 객실당 2명" + (aA ? " + 추가 " + aA + "명" : "") + (tot ? ", 총 " + tot + "명에 맞춤" : "") + " / 만 11세 이하 아동 " + kids + "명) — 실제 손님 구성과 맞는지 한 번 확인하세요.");
    return { key: key, checkin: checkin, outDate: outDate, rooms: rooms, adults: adults, kids: kids, notes: notes, name: p.name };
  }

  /* ---------- 숙소 화면 ---------- */
  function sInput(path, label, type, extra) { var o = state.stay[path[0]]; return '<div data-key="s_' + path.join("_") + '"><label>' + label + '</label><input data-s="' + path.join(".") + '" type="' + (type || "text") + '" value="' + esc(o[path[1]]) + '"' + (extra || "") + "></div>"; }
  function sSelect(path, label, opts) { var cur = String(state.stay[path[0]][path[1]]); return '<div data-key="s_' + path.join("_") + '"><label>' + label + '</label><select data-s="' + path.join(".") + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === cur ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></div>"; }
  function range(a, b) { var o = []; for (var i = a; i <= b; i++) o.push([i, i ? i + "명" : "없음"]); return o; }
  function viewStay() {
    if (!PRIV.ok) return "<h1>숙소 견적</h1>" + lockCard();
    var st = state.stay, tabs = [["resort", "리조트·호텔"], ["villa", "풀빌라"], ["sol", "솔타나"], ["viv", "비비안"]];
    var h = "<h1>숙소 견적</h1>" + '<div class="tabs">' + tabs.map(function (t) { return '<button data-stab="' + t[0] + '" class="' + (st.tab === t[0] ? "on" : "") + '">' + t[1] + "</button>"; }).join("") + "</div>" +
      '<div class="card"><div class="grid2">' + sInput(["cust", "name"], "손님 성함(장부 저장용)") + sInput(["cust", "contact"], "카카오톡 ID 또는 연락처") + fxInput() + "</div>" +
        '<details style="margin-top:10px"><summary class="note">손님이 채워 보낸 내용 붙여넣기</summary><textarea id="spaste" placeholder="손님이 채워 보낸 예약폼(또는 자유롭게 쓴 글)을 그대로 붙여넣으세요"></textarea><div class="row" style="margin-top:6px;flex-wrap:wrap"><button class="btn sm" id="doStayParse">내용 읽기</button><button class="btn sm gold" id="doStayAi">AI로 읽기(자유롭게 쓴 글)</button></div><p class="note" id="saiMsg" style="margin:6px 0 0">[내용 읽기]는 우리가 보낸 예약폼 양식대로 채운 글을 바로 읽습니다(무료). [AI로 읽기]는 양식 없이 쓴 글도 읽지만 로그인이 필요하고 건당 소액의 AI 사용료가 듭니다. 읽은 뒤 날짜·인원·객실·금액을 꼭 한 번 확인하세요.</p></details></div>';
    if (st.tab === "resort") {
      var r = st.resort, c = Stay.resort(), hh = c.h, regions = {}, m = function (n) { return Stay.money(n, c.cur); };
      if (c.galaHit) h += '<div style="margin:8px 0;padding:10px 14px;border-radius:10px;background:#7a1f1f;color:#fff;font-weight:700">🎉 갈라 디너 포함 견적 — 아래 갈라 금액이 합계에 들어 있습니다</div>';
      H.hotels.forEach(function (x, i) { (regions[x.region] = regions[x.region] || []).push([i, x.name]); });
      h += '<div class="card" style="margin-top:10px"><h2>리조트·호텔</h2>' +
        '<div><label>숙소 — TMJ 요금 ' + esc(H.date || "없음") + " 기준 " + H.hotels.length + '곳</label><select id="hotelSel"><option value="">직접 입력</option>' + Object.keys(regions).map(function (g) { return '<optgroup label="' + esc(g) + '">' + regions[g].map(function (x) { return '<option value="' + x[0] + '"' + (String(x[0]) === String(r.hotel) ? " selected" : "") + ">" + esc(x[1]) + "</option>"; }).join("") + "</optgroup>"; }).join("") + "</select></div>" +
        '<div class="grid2" style="margin-top:10px">' + sInput(["resort", "name"], "손님 글에 쓸 숙소 이름") + sInput(["resort", "checkin"], "체크인 ★(성수기 요금 계산)", "date") + sInput(["resort", "nights"], "박수", "number", ' min="1"') +
        sSelect(["resort", "adults"], "성인(갈라·의무 요금 계산)", range(0, 12)) + sSelect(["resort", "kids"], "아동", range(0, 10)) + (r.kids > 0 ? sInput(["resort", "kidAges"], "아동 나이(쉼표로, 예: 5,8) — 연령별 요금 계산", "text", ' placeholder="예: 5,8"') : "") + sSelect(["resort", "ebn"], "엑스트라 베드 사용 인원(성인·아동 합계)", range(0, 6)) +
        (hh ? "" : sSelect(["resort", "cur"], "통화", [["PHP", "페소"], ["USD", "달러"], ["KRW", "원화(트리셰이드 등)"]])) +
        sInput(["resort", "margin"], "1박당 붙이는 금액(비우면 " + (ST.resortMargin[c.cur] || 0) + (c.cur === "USD" ? "달러" : c.cur === "KRW" ? "원" : "페소") + ")", "number") + "</div>";
      if (hh) {
        h += '<div style="margin-top:12px"><label>객실 타입 고르기 → 객실 수 → [추가]</label><div class="pick"><select id="roomSel">' + hh.rooms.map(function (x) { var mb = c.margin * bedsOf(hh, x.type); return '<option value="' + esc(x.type) + '">' + esc(x.type + (x.dyn ? " · 다이나믹 요금(TMJ 확인)" : x.pkgN ? " · " + x.pkgN + "박 패키지 " + Stay.money(x.rate + mb * x.pkgN, x.cur) : " · 1박 " + Stay.money(x.rate + mb, x.cur)) + (x.promo ? " (프로모 " + num(x.promo + mb) + ")" : "") + (spRate(hh, x.type, "", 99, today()) != null ? " (" + spRule(hh).minN + "박+ 특별 " + num(spRate(hh, x.type, "", 99, today()) + mb) + ")" : "") + (x.next != null && hh.next ? " (" + hh.next[0].slice(5).replace("-", "/") + "~ " + num(x.next + mb) + ")" : "") + (mb !== c.margin ? " · 침실 " + bedsOf(hh, x.type) + "개" : "")) + "</option>"; }).join("") + '</select><select id="roomQty">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (n) { return "<option value=\"" + n + '">' + n + "객실</option>"; }).join("") + '</select><button class="btn sm gold" id="addPick">추가</button></div>' +
          (r.picks.length ? r.picks.map(function (p, i) { return '<div class="picked"><span class="grow">' + esc(p.type) + " · <b>" + p.rooms + '객실</b></span><button class="btn sm danger" data-pdel="' + i + '">빼기</button></div>'; }).join("") : '<p class="note">고른 객실이 없으면 전체 객실 타입의 요금이 한꺼번에 나갑니다.</p>') + "</div>";
        var info = [];
        if (!r.checkin) info.push("체크인 날짜를 넣어야 성수기 추가 요금·갈라 디너가 계산됩니다.");
        c.lines.forEach(function (x) { if (x.sur) info.push(x.type + ": 성수기 추가 요금 " + m(x.sur) + " (" + x.surNames.join(", ") + ", " + x.surN + "박)"); if (x.promoN) info.push(x.type + ": 프로모 요금 " + x.promoN + "박 적용"); if (x.spN) info.push(x.type + ": " + (spRule(c.h) || {}).name + " " + x.spN + "박 적용"); });
        c.extras.forEach(function (x) { info.push(x.name + ": " + (x.adult ? "성인 " + m(x.adult) : "") + (x.child ? (x.adult ? " / " : "") + "아동 " + m(x.child) : "") + (x.total ? " → " + m(x.total) : " (인원을 넣으면 계산)")); });
        if (c.philco && (c.philco.rows.length || c.philco.hot)) h += '<div class="card" style="margin-top:12px;border:2px solid #0a8a5a;background:#eafbf3"><b style="color:#0a8a5a">💰 ' + (c.philco.rows.length ? "필코가 TMJ보다 더 쌉니다 — 예약은 필코로 (차액이 투윙스 수익)" : "필코 안내") + '</b><span style="color:#066"> (마크업 전 원가 · ' + c.nights + '박 기준 · 손님 글에는 나가지 않음)</span>' +
          c.philco.rows.map(function (x) { return "<br>• " + esc(x.type) + (x.rooms > 1 ? " ×" + x.rooms + "객실" : "") + ": TMJ " + m(x.tmj) + " / 필코 " + m(x.philco) + (x.diff > 0 ? " → <b>" + m(x.diff) + " 절감</b>" : " → 같거나 TMJ가 쌈") + (x.early ? "<br>&nbsp;&nbsp;&nbsp;필코 얼리버드 적용 시 " + m(x.early) + " → <b>" + m(x.earlyDiff) + " 절감</b>" : ""); }).join("") +
          (c.philco.early ? "<br><span style='font-size:12px'>※ " + esc(c.philco.early) + "</span>" : "") + (c.philco.hot ? "<br><b>" + esc(c.philco.hot) + "</b>" : "") + "<br><span style='font-size:12px'>※ 비교값은 TMJ 자료(" + esc(window.PB_HOTELS.date) + ")와 필코 표(" + esc(window.PB_PHILCO.date) + ") 기준 — 예약 전에 두 곳 현행가를 한 번 더 확인하세요.</span></div>";
        if (c.hardWarn.length) h += '<p class="warn big" style="margin-top:10px">🚨 ' + c.hardWarn.map(esc).join("<br>🚨 ") + "</p>";
        if (c.infos.length) h += '<p class="warn" style="margin-top:10px">ℹ ' + c.infos.map(esc).join("<br>ℹ ") + "</p>";
        if (c.minWarn.length) h += '<p class="warn big" style="margin-top:10px">⚠ ' + c.minWarn.map(esc).join("<br>⚠ ") + "</p>";
        if (c.remarkLines.length) h += '<div class="warn" style="margin-top:10px"><b>추가 인원·조식·아동 요금 등 TMJ 비고(자동 계산되지 않으니 직접 확인해 합산)</b><br>' + c.remarkLines.map(esc).join("<br>") + "</div>";
        if (info.length) h += '<p class="warn" style="margin-top:10px">' + info.map(esc).join("<br>") + "</p>";
        h += '<details style="margin-top:8px"><summary class="note">TMJ 비고 원문(내부 참고 — 최소 숙박·픽업·조식 인원 등)</summary><div class="note pre">' + esc(hh.remark || "없음") + (hh.sur.length ? "\n\n[써차지]\n" + hh.sur.map(function (x) { return x.name + " " + x.from + " ~ " + x.to; }).join("\n") : "") + "</div></details>";
      } else {
        h += '<div style="margin-top:10px">' + r.rows.map(function (x, i) {
          return '<div class="rrow"><input data-rr="' + i + '.type" placeholder="객실 타입" value="' + esc(x.type) + '"><input data-rr="' + i + '.tmj" type="number" placeholder="TMJ 1박" value="' + esc(x.tmj) + '"><input data-rr="' + i + '.rooms" type="number" min="1" placeholder="객실 수" value="' + esc(x.rooms || 1) + '"><button class="btn sm danger" data-rdel="' + i + '">빼기</button></div>';
        }).join("") + '<button class="btn sm ghost" id="addRow" style="margin-top:6px">+ 객실 줄 추가</button></div>';
      }
      h += "</div>" + (c.lock.length ? '<div class="warn big" data-key="lockbox" style="margin-top:12px;border:2px solid #d00;color:#d00">⛔ 견적 복사를 막았습니다 — 먼저 고치세요<br>• ' + c.lock.map(esc).join("<br>• ") + "</div>" : "") + '<div class="total" style="margin-top:12px"><small>' + (c.all ? "전체 객실 타입 안내(객실을 고르면 합계가 나옵니다)" : "손님 견적 합계(" + c.nights + "박)") + '</small><div class="big">' + (c.all ? "객실 " + c.lines.length + "종" : m(c.total)) + "</div>" + (c.exTotal ? "<small>이 중 갈라·의무 요금 " + m(c.exTotal) + "</small>" : "") + "</div>" +
        '<div class="profit" style="margin-top:8px">' + (c.all ? "객실 1개(침실 1개)·1박당 수익 " + m(c.margin) : "예상 수익 " + m(c.profit)) + " (손님 글에는 나가지 않습니다)</div>" +
        (c.needOk ? '<label class="warn big" style="display:flex;gap:10px;align-items:center;margin-top:12px;cursor:pointer"><input type="checkbox" id="okChk" style="width:24px;height:24px"' + (c.okDone ? " checked" : "") + '><span>서차지·갈라 디너·성인/아동 추가금·조식 추가금·연말 날짜를 모두 확인했습니다 (체크해야 견적 복사가 됩니다)</span></label>' : "") +
        '<div class="card" data-key="outcard" style="margin-top:12px">' + outBox("stay_resort_ask", "① 손님께 보낼 예약폼(빈칸 채워 달라는 안내)", Stay.resortAsk()) + outBox("stay_resort", "② 숙소 견적", Stay.resortText()) + "</div>" + (c.checks.length ? '<div class="card" data-key="chkcard" style="margin-top:12px;border:2px solid #d00"><b style="color:#d00">🔴 체크요망 — 확실하지 않거나 애매한 내용(손님 글에는 나가지 않습니다)</b><br><span style="color:#d00">• ' + c.checks.map(esc).join("<br>• ") + "</span></div>" : "");
    }
    if (st.tab === "villa") {
      var v = st.villa; ["adults", "kids", "ages", "flight", "lateReq", "late", "note"].forEach(function (k) { if (v[k] == null) v[k] = ""; }); // 11-30 전 저장분에는 새 칸이 없다
      var vc = Stay.villa(), vd = vc.d, vw = Stay.villaWarns(), vt = st.vtab || "ask", vmap = vd.map ? "" : villaSavedMap(vd.name);
      h += '<div class="card" style="margin-top:10px"><h2>풀빌라 (공식 = 넷가+' + ST.villaDirectAdd + "달러, 손님가 = 넷가+수익)</h2>" +
        '<p class="note">★ 풀빌라·체크인·박수를 넣으면 아래 ①~④ 글이 만들어집니다. 더 포트는 총액의 50%가 예약금(잔금은 체크인 한 달 전까지), 다른 풀빌라는 1박치(1박 넷가 + 수익×박수)가 예약금입니다.</p>' +
        sSelect(["villa", "idx"], "풀빌라 ★", ST.villas.map(function (x, i) { return [i, villaLabel(x) + (x.dep === "half" ? " · 예약금 50%" : "") + (x.off ? " · 판매 안 함" : ""), ST.villas.findIndex(function (y) { return y.name === x.name; }), x.off]; }).filter(function (o) { return !o[3] || o[0] === +v.idx; }).sort(function (a, b) { return a[2] - b[2] || a[0] - b[0]; }).map(function (o) { return [o[0], o[1]]; })) +
        '<div class="grid2" style="margin-top:10px">' + sInput(["villa", "checkin"], "체크인 날짜 ★", "date") + sInput(["villa", "nights"], "박수 ★", "number", ' min="1"') +
        sSelect(["villa", "profit"], "1박 수익(사장님이 고름)", (ST.villaProfits || [50, 40]).map(function (n) { return [n, n + "달러"]; })) + "<div></div>" +
        sSelect(["villa", "adults"], "성인", [["", "선택"]].concat(range(1, 40))) + sSelect(["villa", "kids"], "아동", [["", "선택"]].concat(range(0, 20))) +
        sInput(["villa", "ages"], "아동 만 나이 (예: 5, 8)") + sInput(["villa", "flight"], "도착 항공편·시간 (예: 7C2405 22:30)") +
        sInput(["villa", "lateReq"], "손님 레이트체크아웃 요청(있으면)") + sInput(["villa", "late"], "레이트체크아웃 요금(달러 숫자 — 풀빌라에 확인한 금액)") + "</div>" +
        (vd.map ? "" : '<div data-key="s_villa_map" style="margin-top:10px"><label>구글맵 위치 링크(선택 — ' + (vmap ? "저장된 링크 있음, 바꿀 때만 넣기" : "넣으면 저장돼 다음 견적에도 나오고 ③ 입금 확인·완료 글에 들어감") + ')</label><input data-vmap="1" value="' + esc(vmap) + '"></div>') + // 자료에 구글맵이 없는 풀빌라만(원장 261130-43)
        '<div data-key="s_villa_note" style="margin-top:10px"><label>요청 사항(손님 글·업체폼에 들어감)</label><textarea data-s="villa.note" style="min-height:60px">' + esc(v.note) + "</textarea></div>" +
        '<div class="scroll" style="margin-top:10px"><table><tr><th>구분</th><th>1박</th></tr><tr><td>넷가(내부)</td><td>' + usd(vd.net) + "</td></tr><tr><td>공식 요금(직세일)</td><td class=\"off\">" + usd(vc.direct) + '</td></tr><tr><td>손님가(' + B + ' 스페셜)</td><td class="sp">' + usd(vc.sell) + "</td></tr></table></div>" +
        (vd.note ? '<p class="note">' + esc(vd.note) + "</p>" : "") + "</div>" +
        (vw.length ? '<div data-key="s_villa_warn" style="margin-top:12px">' + vw.map(function (w) { return '<p class="warn' + (w.hard ? " big" : "") + '">' + (w.hard ? "🚨 " : "⚠ ") + esc(w.t) + "</p>"; }).join("") + "</div>" : "") +
        '<div class="total" style="margin-top:12px"><small>손님 총 금액(' + vc.nights + '박' + (vc.late ? " + 레이트체크아웃" : "") + ')</small><div class="big">' + usd(vc.total) + "</div><small>지금 받을 예약금 " + usd(vc.dep) + " · 원화 " + won(fxKrw(vc.dep)) + fxNote() + "</small>" + (vc.late ? "<small>레이트체크아웃 " + usd(vc.late) + " — 현장에서 풀빌라에 직접</small>" : "") + "<small>" + (vc.bal ? "잔금 " + usd(vc.bal) + (vc.half ? " — " + (vc.due ? dateKo(vc.due) : "체크인 한 달 전") + "까지 " + B + "로" : " — 체크인 때 풀빌라에 직접") : (vc.late ? "숙박 요금 전액 예약금" : "전액 예약금")) + "</small><small>사장님이 업체에 보낼 돈 " + usd(vc.vDep) + (vc.half ? " (총 넷가 " + usd(vc.netAll) + "의 50%" + (vc.full ? " → 전액" : "") + ")" + (vc.vBal ? " · 잔금 받은 뒤 업체 잔금 " + usd(vc.vBal) + " 더" : "") : " (1박 넷가)") + "</small></div>" +
        '<div class="profit" style="margin-top:8px">예상 수익 ' + usd(vc.profitTotal) + " (1박 " + usd(vc.profit) + " × " + vc.nights + "박 · 손님·업체 글에는 나가지 않습니다)</div>" +
        '<div class="card" data-key="outcard" style="margin-top:12px"><div class="tabs">' + [["ask", "① 문의 답변"], ["quote", "② 견적·입금 안내"], ["done", "③ 입금 확인·완료"], ["vendor", "④ 업체 전달폼"]].map(function (t) { return '<button data-svt="' + t[0] + '" class="' + (vt === t[0] ? "on" : "") + '">' + t[1] + "</button>"; }).join("") + "</div>" +
        (vt === "quote" ? outBox("stay_villa", "견적과 입금 안내", Stay.villaText()) : vt === "done" ? outBox("stay_villa_done", "입금 확인 + 마무리 인사", Stay.villaDone()) : vt === "vendor" ? outBox("stay_villa_vendor", vd.name + "에 보낼 예약폼 (" + B + " 수익은 빠져 있습니다)", Stay.villaVendor()) : outBox("stay_villa_ask", "손님께 보낼 문의 답변(빈칸 채워 달라는 안내)", Stay.villaAsk())) + "</div>";
    }
    if (st.tab === "sol") {
      var s = st.sol, sc = Stay.sol();
      h += '<div class="card" style="margin-top:10px"><h2>솔타나콘도텔</h2>' +
        '<div class="scroll"><table><tr><th>요금</th>' + [["in", "입국팩"], ["out", "출국팩"], ["inout", "입국팩+출국팩"], ["room", "룸온리 1박"]].map(function (x) { return "<th>" + x[1] + "</th>"; }).join("") + "</tr>" + ST.soltanaTiers.map(function (t) { return "<tr><td>" + (t.key === sc.tier.key ? "<b>" + t.name + " ✓</b>" : t.name) + "</td>" + [["in", "입국팩"], ["out", "출국팩"], ["inout", "입국팩+출국팩"], ["room", "룸온리 1박"]].map(function (x) { return '<td class="' + (t.key === sc.tier.key && (x[0] === sc.p.pack || (x[0] === "room" && sc.p.room)) ? "sp" : "off") + '">' + t.price[x[0]] + "</td>"; }).join("") + "</tr>"; }).join("") + '</table></div><p class="note">단위: 달러, 객실당(룸온리는 1박당). 기준 인원 성인 2 + 아동 2.</p>' +
        '<div class="grid2">' + sSelect(["sol", "tier"], "적용 요금", ST.soltanaTiers.map(function (t) { return [t.key, t.name]; })) + sSelect(["sol", "key"], "투숙 타입", ST.soltana.map(function (x) { return [x.key, x.name]; })) +
        sInput(["sol", "checkin"], sc.hasIn ? "한국 출발 날짜(입국팩 날짜 — 세부 도착일 아님)" : "체크인 날짜", "date") + sSelect(["sol", "rooms"], "객실 수", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (n) { return [n, n + "객실"]; })) + (sc.p.room ? sSelect(["sol", "nights"], "룸온리 박수", range(1, ST.soltanaMaxNights).map(function (n) { return [n[0], n[0] + "박"]; })) : "") + 
        sSelect(["sol", "addAdult"], "성인 추가(입국팩 20·룸온리 1박 15·출국팩 20달러)", range(0, 10)) + sSelect(["sol", "addKid"], "아동 추가 만 7~11세(입국팩만 15달러, 그 외 무료)", range(0, 10)) + sSelect(["sol", "addBaby"], "만 7세 미만 아동(무료, 엑베·조식 미포함)", range(0, 10)) + sSelect(["sol", "kidBed"], "아이 엑스트라베드 따로 요청(입국팩 만 6세 이하·출국팩 아동, 팩마다 10달러)", range(0, 10)) + sSelect(["sol", "kidBf"], "아이 조식 따로 요청(입국팩 만 6세 이하, 1인분 " + ST.soltanaAdd.in.kidBf + "달러)", range(0, 10)) +
        (sc.p.room ? sSelect(["sol", "bfPax"], "룸온리 조식 추가(1인 1박 " + ST.soltanaAdd.room.breakfast + "달러)", range(0, 10)) : "") + sInput(["sol", "totalPax"], "총 인원(객실당 최대 " + ST.soltanaMaxPax + "명 확인용)", "number", ' min="1"') +
        sInput(["sol", "flight"], "이용 항공편명") + sInput(["sol", "pax"], "각 방 인원 구성(아동 만 나이)") + sInput(["sol", "ename"], "대표자 영문 성함") + sc.p.times.map(function (label, i) { return sInput(["sol", i ? "t2" : "t1"], label); }).join("") + "</div>" +
        '<div style="margin-top:10px"><label>특이사항(추가로 적을 내용)</label><input data-s="sol.note" value="' + esc(s.note) + '"></div>' +
        '<p class="note">특이사항에 자동으로 들어가는 글: ' + esc(Stay.solNote()) + "</p>" +
        (sc.lock.length ? '<div class="warn big" data-key="lockbox" style="margin-top:12px;border:2px solid #d00;color:#d00">⛔ 견적 복사를 막았습니다 — 먼저 고치세요<br>• ' + sc.lock.map(esc).join("<br>• ") + "</div>" : "") + (sc.warn.length ? '<p class="warn big">⚠ ' + sc.warn.map(esc).join("<br>⚠ ") + "</p>" : "") +
        '<p class="note">엑스트라베드 ' + sc.beds + "개 포함(객실 " + sc.rooms + "개 — 엑스트라베드는 객실당 1개까지). 조식은 입국팩 추가 인원에만 포함되고, 룸온리는 조식 추가를 고른 인원만, 출국팩은 조식이 없습니다.</p></div>" +
        '<div class="total" style="margin-top:12px"><small>합계 (' + sc.tier.name + ')</small><div class="big">' + usd(sc.total) + "</div><small>객실 " + usd(sc.room) + (sc.extra ? " + 추가 인원 " + usd(sc.extra) : "") + " · 원화 " + won(sc.krw) + fxNote() + "</small></div>" +
        '<div class="card" data-key="outcard" style="margin-top:12px">' + outBox("sol_ask", "① 손님께 보낼 예약폼(빈칸 채워 달라는 안내)", Stay.solAsk()) + outBox("sol_quote", "② 금액 안내", Stay.solText()) + "</div>";
      var vp = solToVivPlan(); // 솔타나 만실 때 비비안으로 한 번에 넘기기
      h += '<div class="card" data-key="sol2viv" style="margin-top:12px;border:2px solid #c9a227;background:#fffaf0"><b>🏨 솔타나가 만실이면 — 비비안으로 같은 조건 견적</b>' +
        (vp ? '<p class="note" style="margin:6px 0 8px">위에 넣은 날짜·객실 수·인원·항공편·영문 성함·인원 구성을 비비안 탭으로 그대로 옮깁니다(솔타나 칸은 그대로 남습니다). 비비안 ' + esc(ST.vivien.packs.filter(function (x) { return x.key === vp.key; })[0].name) + '으로 넘어갑니다.</p><button class="btn gold" id="solToViv">비비안으로 같은 조건 견적</button>'
          : '<p class="note" style="margin:6px 0 0">룸온리만 고르면 넘길 수 없습니다 — 비비안은 입국팩·출국팩만 있습니다.</p>') + "</div>";
      var mo = Stay.month(); // 한달살기 계산(아이디어 ③) — 위 견적과 따로 쓰는 계산·안내 글
      if (mo) h += '<details class="card" data-key="solmonth" style="margin-top:12px"' + (sc.nights >= 7 || s.mIn ? " open" : "") + '><summary><b>한달살기 계산</b> <span class="note">객실당 ' + won(mo.M.krw) + '(30일까지) · 며칠 넘으면 하루 ' + usd(mo.M.overUsd) + ' · 한 달+15일 ' + won(mo.M.krw + mo.M.overSteps[1].krw) + ' · 두 달 가까이 ' + won(mo.M.krw + mo.M.overSteps[2].krw) + ' · 객실당 3~4명이면 엑베 한 달 ' + usd(mo.M.bedUsd) + (mo.M.overBedUsd ? '(30일 넘긴 날은 엑베 박당 ' + usd(mo.M.overBedUsd) + ')' : '') + '</span></summary>' +
        '<div class="grid2" style="margin-top:8px">' + sInput(["sol", "mIn"], "입실 날짜", "date") + sInput(["sol", "mDays"], "투숙 일수(일)", "number", ' min="1" max="120"') + sSelect(["sol", "mRooms"], "객실 수", [1, 2, 3, 4, 5].map(function (n) { return [n, n + "객실"]; })) + sSelect(["sol", "mPax"], "객실당 인원(성인2+아동2 또는 성인3+아동1까지)", [1, 2, 3, 4].map(function (n) { return [n, n + "명"]; })) + "</div>" +
        (mo.warn.length ? '<p class="warn">⚠ ' + mo.warn.map(esc).join("<br>⚠ ") + "</p>" : "") +
        '<div class="total" style="margin-top:8px"><small>한달살기 합계</small><div class="big">' + won(mo.krw) + (mo.usdAdd ? " + " + usd(mo.usdAdd) : "") + "</div><small>" + (mo.usdAdd ? "원화 합계 " + won(mo.krw + fxKrw(mo.usdAdd)) + fxNote() + " · " : "") + "같은 기간 룸온리 " + usd(mo.roomOnly) + "</small></div>" +
        outBox("sol_month", "③ 한달살기 안내(손님께)", Stay.monthText()) + "</details>";
    }
    if (st.tab === "viv") {
      var wv = st.viv, wc = Stay.viv(), VV = wc.V;
      if (vivFromSol) h += '<div class="warn big" data-key="vivfromsol" style="margin-top:10px">🏨 솔타나 ' + esc(vivFromSol.name) + ' 칸에서 옮겼습니다.<br>• ' + vivFromSol.notes.map(esc).join("<br>• ") + "</div>";
      h += '<div class="card" style="margin-top:10px"><h2>비비안 호텔 — 솔타나 만실 때</h2>' +
        '<div class="scroll"><table><tr><th>상품</th><th>포함·시간</th><th>손님가(객실당)</th></tr>' + VV.packs.map(function (x) { var on = x.key === wc.p.key; return "<tr><td>" + (on ? "<b>" + esc(x.name) + " ✓</b>" : esc(x.name)) + "</td><td>" + esc(x.desc) + '</td><td class="' + (on ? "sp" : "off") + '">' + usd(x.key === "inout" ? VV.price.in + VV.price.out : VV.price[x.key]) + "</td></tr>"; }).join("") + "</table></div>" +
        '<p class="note">단위: 달러, 객실당. 객실마다 성인 ' + VV.stdAdult + "명 + 만 " + VV.kidMaxAge + "세 이하 아동 " + VV.stdKid + "명까지 같은 요금, 넘는 인원은 1명 " + peso(VV.addPhp) + "(엑스트라베드, 조식 불포함, 팩마다). 이용 불가 12/24~25·12/30~31, 요금은 " + VV.validTo + "까지(2027년은 확인 후 확정).</p>" +
        '<div class="grid2">' + sSelect(["viv", "key"], "투숙 타입", VV.packs.map(function (x) { return [x.key, x.name]; })) +
        sInput(["viv", "checkin"], wc.hasIn ? "입국팩 한국 출발 날짜(세부 도착일 아님)" : "출국팩 체크인 날짜", "date") + (wc.p.key === "inout" ? sInput(["viv", "outDate"], "출국팩 체크인 날짜", "date") : "") +
        sSelect(["viv", "rooms"], "객실 수", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (n) { return [n, n + "객실"]; })) + sSelect(["viv", "adults"], "성인(만 12세 이상) 전체 인원", range(0, 20)) + sSelect(["viv", "kids"], "만 " + VV.kidMaxAge + "세 이하 아동 전체 인원", range(0, 10)) +
        sSelect(["viv", "bed"], "침대", [["", "상관없음"], ["퀸 침대 1개", "퀸 침대 1개"], ["트윈 침대 2개", "트윈 침대 2개"]]) +
        sInput(["viv", "flight"], "이용 항공편명") + sInput(["viv", "pax"], "각 방 인원 구성(아동 만 나이)") + sInput(["viv", "ename"], "묵으실 분 영문 성함") + "</div>" +
        '<div style="margin-top:10px"><label>특이사항(예약폼에 들어감)</label><input data-s="viv.note" value="' + esc(wv.note) + '"></div>' +
        (wc.lock.length ? '<div class="warn big" data-key="lockbox" style="margin-top:12px;border:2px solid #d00;color:#d00">⛔ 견적 복사를 막았습니다 — 먼저 고치세요<br>• ' + wc.lock.map(esc).join("<br>• ") + "</div>" : "") + (wc.warn.length ? '<p class="warn big">⚠ ' + wc.warn.map(esc).join("<br>⚠ ") + "</p>" : "") +
        '<p class="note">추가 인원 ' + wc.exN + "명 자동 계산(성인 " + wc.exA + "명 + 아동 " + wc.exK + "명) — 객실 " + wc.rooms + "개 × (성인 " + VV.stdAdult + " + 아동 " + VV.stdKid + ") 기준.</p></div>" +
        '<div class="total" style="margin-top:12px"><small>합계 (' + esc(wc.p.name) + ")</small><div class=\"big\">" + usd(wc.room) + (wc.addPhp ? " + " + peso(wc.addPhp) : "") + "</div><small>객실 " + usd(wc.room) + " · 원화 " + won(wc.krw) + fxNote() + (wc.addPhp ? " · 추가 인원 페소는 따로" : "") + "</small></div>" +
        '<div class="profit" style="margin-top:8px">예상 수익 ' + profitStr(0, wc.profitPhp, wc.profitUsd) + (wc.N.pack ? " (원가 객실당 팩마다 " + peso(wc.N.pack) + " · 추가 인원은 받은 그대로 " + peso(wc.N.add) + ")" : "") + " (손님 글에는 나가지 않습니다)</div>" +
        '<div class="card" data-key="outcard" style="margin-top:12px">' + outBox("stay_viv_intro", "⓪ 솔타나 만실 안내문(카톡 확정본 — 처음 안내할 때)", VV.intro) + outBox("stay_viv_ask", "① 손님께 보낼 예약폼(빈칸 채워 달라는 안내)", Stay.vivAsk()) + outBox("stay_viv_quote", "② 금액 안내", Stay.vivText()) + "</div>";
    }
    var so = openBk(state.stayOpenId); if (so && so.stayTab !== st.tab) so = null;
    return h + (so ? '<p class="note" data-key="openNote" style="margin:12px 0 0">📂 장부에서 불러온 기록: <b>' + esc(so.name || "(이름 없음)") + "</b> · " + esc(so.created) + " · " + esc(so.status) + " — [이 기록 고쳐 저장]은 그 기록을 바꾸고, 다른 손님이면 [새 기록으로 저장]을 누르세요.</p>" : "") +
      '<div class="row" data-key="saverow" style="margin-top:12px;flex-wrap:wrap">' + (so ? '<button class="btn gold grow" id="saveStay">이 기록 고쳐 저장</button><button class="btn" id="saveStayNew">새 기록으로 저장</button>' : '<button class="btn gold grow" id="saveStay">이 숙소 견적을 장부에 저장</button>') + '<button class="btn ghost" id="newStay">새 숙소 견적</button></div>' + '<div class="row" style="margin-top:10px"><button class="btn grow" data-view="philco">💰 필코가 더 싼 숙소 목록 (연말 문의용)</button></div>';
  }

  /* ---------- 자료실 ---------- */
  function libCard(x) {
    var body = x.text || ("[" + x.title + "]\n" + (x.desc ? x.desc + "\n" : "") + "▶ " + x.url);
    return '<div class="lib"><div class="grow" style="min-width:0"><div class="nm">' + esc(x.title) + "</div>" + (x.desc ? '<div class="note">' + esc(x.desc) + "</div>" : "") + (x.url ? '<a class="note" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.url) + "</a>" : '<div class="note pre">' + esc(x.text) + "</div>") + '</div><button class="btn sm gold" data-copytext="' + esc(body) + '">복사</button></div>';
  }
  function viewLib() {
    var cats = [], q = state.libQ.trim().toLowerCase();
    var all = D.library.concat(D.shops.filter(function (s) { return s.post; }).map(function (s) { return { cat: "업체 상세글", title: s.name, desc: s.tagline, url: s.post }; }));
    all.forEach(function (x) { if (cats.indexOf(x.cat) < 0) cats.push(x.cat); });
    var h = "<h1>상담 자료실</h1>" + '<input class="search" id="libQ" placeholder="자료 검색 (예: 풀빌라, 골프, 환불)" value="' + esc(state.libQ) + '">';
    if (q) {
      var items = all.filter(function (x) { return (x.title + x.cat + (x.desc || "") + (x.text || "")).toLowerCase().indexOf(q) >= 0; });
      return h + '<p class="note" style="margin:8px 2px">검색 결과 ' + items.length + "건</p>" + '<div class="card">' + (items.length ? items.map(libCard).join("") : '<div class="empty">자료가 없습니다.</div>') + "</div>";
    }
    h += '<p class="note" style="margin:8px 2px">분류를 누르면 펼쳐집니다. 다시 누르면 접힙니다.</p>';
    cats.forEach(function (c) {
      var items = all.filter(function (x) { return x.cat === c; }), open = state.libOpen[c];
      h += '<div class="card fold"><button class="foldhd" data-libfold="' + esc(c) + '"><b>' + esc(c) + '</b><span class="badge">' + items.length + "</span><span class=\"arrow\">" + (open ? "▲" : "▼") + "</span></button>" + (open ? items.map(libCard).join("") : "") + "</div>";
    });
    return h + '<p class="note" style="margin-top:14px">넣을 글 주소나 문장을 알려 주시면 바로 추가하겠습니다.</p>';
  }

  /* ---------- 장부 동기화(Supabase 로그인) — 외부 라이브러리 없이 직접 통신 ---------- */
  var CFG = window.PB_CONFIG, sb = !!(CFG && CFG.url && CFG.key && window.fetch), sess = store.get("sess", null), sync = { user: sess ? sess.user : null, msg: "", busy: false, timer: 0 };
  function api(path, opt) {
    opt = opt || {};
    var h = { apikey: CFG.key, "Content-Type": "application/json" }; if (opt.auth && sess) h.Authorization = "Bearer " + sess.access_token; if (opt.prefer) h.Prefer = opt.prefer;
    var lim = opt.timeout || 15000, ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, lim);
    return fetch(CFG.url + path, { method: opt.method || "GET", headers: h, body: opt.body ? JSON.stringify(opt.body) : undefined, signal: ctl ? ctl.signal : undefined }).then(function (r) {
      clearTimeout(tm);
      return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { } if (!r.ok) { var er = new Error((j && (j.msg || j.error_description || j.message || j.error)) || ("오류 " + r.status)); er.status = r.status; throw er; } return j; });
    }, function (e) { clearTimeout(tm); throw new Error(e && e.name === "AbortError" ? "응답이 없습니다(" + Math.round(lim / 1000) + "초). 인터넷 연결을 확인하고 다시 눌러 주세요." : "연결 실패: " + (e.message || e)); });
  }
  function setSess(j) { if (j && j.access_token) { j.expires_at = j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600); sess = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at, user: { id: j.user.id, email: j.user.email } }; } else sess = null; store.set("sess", sess); sync.user = sess ? sess.user : null; }
  function fresh() { // 로그인 유지: 만료가 가까우면 새로 받는다
    if (!sess) return Promise.reject(new Error("로그인이 필요합니다."));
    if (sess.expires_at * 1000 - Date.now() > 60000) return Promise.resolve();
    return api("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: sess.refresh_token } }).then(setSess, function (e) { if (e.status === 400 || e.status === 401) { setSess(null); if (state.view === "ledger") render(); } throw e; });
  }
  function koErr(m) { return /Invalid login/i.test(m) ? "이메일 또는 비밀번호가 맞지 않습니다." : /not confirmed/i.test(m) ? "아직 메일 확인이 안 됐습니다. 받은 메일의 링크를 누른 뒤 다시 로그인해 주세요." : /already registered/i.test(m) ? "이미 만든 계정입니다. [로그인]을 눌러 주세요." : /rate limit/i.test(m) ? "확인 메일을 너무 자주 요청했습니다. 한 시간쯤 뒤에 다시 해 주세요." : /at least/i.test(m) ? "비밀번호는 6자 이상이어야 합니다." : /not authorized|sending.*email|confirmation email/i.test(m) ? "계정은 접수됐지만 확인 메일을 보내지 못했습니다. 클실장에게 '계정 만들었어'라고 알려 주시면 바로 승인해 드립니다. (" + m + ")" : m; }
  /* 장부 칸별 합치기(2026-11-25 감사 P3 — PB-D-01·02·13): 기록마다 u(마지막 저장), fu{칸: 고친 시각}, ub(fu 에 없는 칸의 시각).
     두 기기가 같은 기록의 다른 칸을 고치면 둘 다 남고, 같은 칸이면 나중에 고친 쪽이 남는다. 지운 기록은 30일 동안 내용을 품은 '지움 표시'로 남아 되살릴 수 있다. */
  var META = { u: 1, fu: 1, ub: 1 }, KEEP_DEL = 30 * 864e5;
  function stab(o) { return JSON.stringify(o, function (k, v) { return v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v).sort().reduce(function (a, kk) { a[kk] = v[kk]; return a; }, {}) : v; }); }
  function fuMax(x) { var m = x.ub != null ? x.ub : 0; Object.keys(x.fu || {}).forEach(function (k) { if (x.fu[k] > m) m = x.fu[k]; }); return m; }
  function legacyEdit(x) { return x.ub != null && (x.u || 0) > fuMax(x); } // 칸 시각을 모르는 옛 앱이 고친 기록 — 모든 칸을 u 시각으로 본다
  function fTime(x, k) { if (legacyEdit(x)) return x.u || 0; return x.fu && x.fu[k] != null ? x.fu[k] : x.ub != null ? x.ub : (x.u || 0); }
  function fixLegacy(x) { if (legacyEdit(x)) { x.ub = x.u; delete x.fu; } if (x.ub == null) x.ub = x.u || 0; x.fu = x.fu || {}; }
  function setF(x, obj) { // 값이 바뀐 칸만 시각을 남긴다
    var t = Date.now(), ch = Object.keys(obj).filter(function (k) { return !META[k] && stab(x[k]) !== stab(obj[k]); });
    if (!ch.length) return x;
    fixLegacy(x); if (t <= x.u) t = x.u + 1;
    ch.forEach(function (k) { x[k] = obj[k]; x.fu[k] = t; }); x.u = t; return x;
  }
  function normRec(m, T) { var ks = Object.keys(T), lo = Infinity, hi = 0, fu = {}; ks.forEach(function (k) { if (T[k] < lo) lo = T[k]; if (T[k] > hi) hi = T[k]; }); if (!ks.length) lo = hi = 0; ks.forEach(function (k) { if (T[k] > lo) fu[k] = T[k]; }); m.u = hi; if (Object.keys(fu).length) { m.ub = lo; m.fu = fu; } return m; }
  function mergeRec(l, r) {
    var keys = {}, m = {}, T = {};
    [l, r].forEach(function (o) { Object.keys(o).forEach(function (k) { if (!META[k] && o[k] !== undefined) keys[k] = 1; }); });
    Object.keys(keys).forEach(function (k) {
      var hl = l[k] !== undefined, hr = r[k] !== undefined, tl = fTime(l, k), tr = fTime(r, k), useR;
      if (!hr) useR = false; else if (!hl) useR = true;
      else useR = tr !== tl ? tr > tl : (r.u || 0) !== (l.u || 0) ? (r.u || 0) > (l.u || 0) : stab(r[k]) > stab(l[k]); // 같은 시각이면 어느 기기에서든 같은 쪽을 고르게
      m[k] = useR ? r[k] : l[k]; T[k] = !hr ? tl : !hl ? tr : Math.max(tl, tr);
    });
    return normRec(m, T);
  }
  function tombOf(t) { var o = { id: t.id, u: t.u || 0, deleted: true }; if (t.data) o.data = t.data; return o; }
  function cleanTomb(t) { t = tombOf(t); if (t.data && Date.now() - t.u > KEEP_DEL) delete t.data; return t; } // 30일 지나면 내용만 비운다(지움 표시는 남아 다른 기기에서 되살아나지 않게)
  function pickDel(l, r) {
    if (l.deleted && r.deleted) return (r.u || 0) > (l.u || 0) || ((r.u || 0) === (l.u || 0) && r.data && !l.data) ? r : l;
    var del = l.deleted ? l : r, rec = l.deleted ? r : l;
    if ((rec.u || 0) > (del.u || 0)) return rec; // 지운 뒤에 다른 기기에서 고친 기록 → 고친 쪽
    return del.data ? del : { id: del.id, u: del.u, deleted: true, data: rec }; // 같으면 지움(내용은 30일 동안 품는다)
  }
  function autoDone() { // 확정 건은 이용일이 지나면 완료 — 저장 시각(u)은 건드리지 않는다(다른 기기에서 지운 기록이 되살아나지 않게, PB-D-02)
    var td = today(), ch = 0;
    state.bookings.forEach(function (x) { var d = x.lastDate || x.firstDate; if (x.status === "확정" && d && d < td) { var t = Math.max(fTime(x, "status"), fTime(x, "auto")) + 1; fixLegacy(x); x.status = "완료"; x.auto = true; x.fu.status = t; x.fu.auto = t; ch++; } });
    var n0 = stab(state.tomb); state.tomb = state.tomb.map(cleanTomb); if (ch || stab(state.tomb) !== n0) save(); return ch;
  }
  // 백업 파일로 되살리기: 장부에 없는 기록만 더한다(있는 기록은 지금 장부가 최신이라 그대로). 지운 기록이면 물어보고 되살린다(PB-D-13)
  function importBk(list) {
    if (!Array.isArray(list)) return toast("필보드 백업 파일이 아닙니다(philboard-backup-날짜.json 을 고르세요)");
    var add = 0, back = 0, keep = 0, now = Date.now();
    list.forEach(function (r) {
      if (!r || typeof r !== "object" || !r.id || r.deleted || !Array.isArray(r.shops)) return;
      if (openBk(r.id)) { keep++; return; }
      var tb = state.tomb.filter(function (x) { return x.id === r.id; })[0], x = clone(r);
      if (tb) { if (!confirm("'" + (r.name || "이름 없음") + "' 기록은 장부에서 지운 기록입니다. 백업 파일에서 되살릴까요?")) return; delete x.fu; delete x.ub; x.u = Math.max(now, (tb.u || 0) + 1); state.tomb = state.tomb.filter(function (y) { return y !== tb; }); back++; }
      else add++; // 처음 보는 기록은 원래 저장 시각 그대로(서버에 더 새 내용이 있으면 그쪽이 남는다)
      state.bookings.push(x);
    });
    state.bookings.sort(function (a, b) { return a.id.localeCompare(b.id); });
    save(); syncSoon(); render();
    toast("백업에서 " + (add + back) + "건을 더했습니다" + (back ? "(지운 기록 " + back + "건 되살림)" : "") + (keep ? " · 이미 있는 " + keep + "건은 지금 장부 그대로" : ""));
  }
  function openBk(id) { return id ? state.bookings.filter(function (x) { return x.id === id; })[0] || null : null; }
  function emptyEntries() { return state.cart.filter(function (e) { return !Calc.entry(e).pax; }).map(function (e) { return shopById(e.shopId).name; }); }
  function pickEdited(test) { var o = {}, b = {}; Object.keys(state.edited).forEach(function (k) { if (test(k)) { o[k] = state.edited[k]; if (state.editedBase[k] != null) b[k] = state.editedBase[k]; } }); return Object.keys(o).length ? { t: o, b: b } : null; }
  function putEdited(x) { if (!x || !x.t) return; Object.keys(x.t).forEach(function (k) { state.edited[k] = dropWhere(x.t[k]); if (x.b && x.b[k] != null) state.editedBase[k] = x.b[k]; }); }
  var isQuoteOut = function (k) { return !isStayOut(k); };
  function syncSoon() { if (!sb || !sync.user) return; clearTimeout(sync.timer); sync.timer = setTimeout(doSync, 800); }
  function syncMsg(m) { sync.msg = m; var el = $("#syncMsg"); if (el) el.textContent = m; }
  function doSync() {
    if (!sb || !sync.user) return Promise.resolve();
    if (sync.busy) { sync.again = true; return Promise.resolve(); } // 도는 중에 또 고치면 끝난 뒤 한 번 더
    sync.busy = true; syncMsg("동기화 중…");
    var next = function () { sync.busy = false; if (sync.again) { sync.again = false; doSync(); return true; } return false; };
    return fresh().then(function () { return api("/rest/v1/pb_bookings?select=id,data", { auth: true }); }).then(function (rows) {
      autoDone();
      var R = {}, L = {}, ups = [], changed = 0, nb = [], nt = [];
      (rows || []).forEach(function (r) { if (r && r.id && r.data) R[r.id] = r.data; });
      state.tomb.forEach(function (t) { L[t.id] = tombOf(t); });
      state.bookings.forEach(function (x) { L[x.id] = x; });
      Object.keys(Object.assign({}, R, L)).forEach(function (id) {
        var l = L[id], r = R[id], m = !r ? l : !l ? r : (l.deleted || r.deleted) ? pickDel(l, r) : mergeRec(l, r);
        if (m.deleted) m = cleanTomb(m);
        var ms = stab(m);
        if (l && ms !== stab(l)) changed++; else if (!l) changed++;
        if (!r || ms !== stab(r)) ups.push({ id: id, data: m, updated_at: new Date().toISOString() });
        (m.deleted ? nt : nb).push(m);
      });
      state.bookings = nb.sort(function (a, b) { return a.id.localeCompare(b.id); }); state.tomb = nt;
      save();
      var done = function () { loadVouchers(); if (next()) return; syncMsg("동기화 완료 " + new Date().toLocaleTimeString("ko-KR") + " · 받은 것 " + changed + "건, 올린 것 " + ups.length + "건"); if (changed && state.view === "ledger") render(); };
      if (!ups.length) return done();
      return api("/rest/v1/pb_bookings?on_conflict=user_id,id", { method: "POST", auth: true, prefer: "resolution=merge-duplicates,return=minimal", body: ups }).then(done);
    }).catch(function (e) { sync.again = false; sync.busy = false; syncMsg("동기화 실패: " + koErr(e.message || String(e))); });
  }
  /* 투윙스 바우처 목록(12-05 바우처 연결 1단계, 원장 261205-122) — 사장님 PC 의 estimate/voucher_sync.py 가 바탕화면 투윙스견적\ 폴더 이름만 읽어 pb_vouchers 에 올린다.
     로그인한 계정(내부 자료 권한)만 읽힌다(RLS). 장부 동기화가 끝날 때 10분에 한 번 받아 [답장] 장부 연결 후보(REPLY.vouchers)로만 쓴다 — 기기에 저장하지 않는다.
     이름·첫 이용일·상품·진행/완료·바우처 파일 유무뿐(연락처·금액·파일 내용 없음). '이름미상'은 ledgerCands 가 이름 대조에서 뺀다. */
  var VOU = { at: 0 };
  function loadVouchers() {
    if (!sb || !sync.user || Date.now() - VOU.at < 6e5) return Promise.resolve();
    VOU.at = Date.now();
    return api("/rest/v1/pb_vouchers?select=name,first_date,items,has_voucher,done&order=first_date.asc.nullslast", { auth: true }).then(function (rows) {
      REPLY.vouchers = (rows || []).map(function (r) { return { src: "투윙스 바우처", name: String(r.name || ""), first: r.first_date || "", last: "", items: String(r.items || ""), status: (r.done ? "완료" : "진행 중") + (r.has_voucher ? " · 바우처 있음" : "") }; });
    }, function () { }); // 못 받으면 필보드 장부만으로 찾는다(10분 뒤 다시)
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) syncSoon(); }); // 폰에서 앱으로 돌아오면 바로 합친다
  function syncBox() {
    if (!sb) return '<div class="card" style="margin-top:10px"><p class="note">기기 간 동기화를 쓸 수 없는 상태입니다(인터넷 연결 또는 설정 파일 확인). 장부는 이 기기에만 저장됩니다.</p></div>';
    if (!sync.user) return '<div class="card" style="margin-top:10px"><h2>폰·PC 장부 동기화</h2><p class="note">로그인하면 이 기기의 장부가 다른 기기와 합쳐지고, 넷가·숙소 원가·계좌가 열립니다. 로그인하지 않으면 장부는 이 기기에만 저장됩니다.</p>' + loginForm() + "</div>";
    return '<div class="card" style="margin-top:10px"><div class="row" style="flex-wrap:wrap"><div class="grow"><b>동기화 켜짐</b> <span class="note">' + esc(sync.user.email || "") + '</span></div><button class="btn sm" id="sbSync">지금 동기화</button><button class="btn sm ghost" id="sbLogout">로그아웃</button></div><p class="note" id="syncMsg" style="margin:6px 0 0">' + esc(sync.msg) + "</p></div>";
  }
  if (sb && sync.user) setTimeout(doSync, 300);

  /* ---------- 내부 자료(넷가·숙소 원가·수익 메모·계좌) — 로그인한 뒤에만 연다 (2026-11-24 P1, 원장 261124-42 추천안 ②) ----------
     공개 주소에는 손님가만 든 data/shops.js 와 잠긴 data/private.enc 만 올라간다(tools/split_private.js 가 배포 때 만든다).
     열쇠는 Supabase pb_private(사장님 계정만 읽기, RLS)에서 받아 이 기기에 간직한다 — 한 번 열면 인터넷이 끊겨도 열린다. */
  function b64Bytes(t) { var bin = atob(String(t).trim()), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
  function openPriv(keyB64, encB64) {
    if (!window.crypto || !crypto.subtle) return Promise.reject(new Error("이 브라우저에서는 잠긴 자료를 열 수 없습니다(https 주소로 열어 주세요)."));
    var raw = b64Bytes(encB64);
    return crypto.subtle.importKey("raw", b64Bytes(keyB64), "AES-GCM", false, ["decrypt"]).then(function (k) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, k, raw.slice(12)); })
      .then(function (buf) { return JSON.parse(new TextDecoder().decode(buf)); }, function () { throw new Error("내부 자료를 열지 못했습니다(열쇠가 맞지 않음)."); });
  }
  function mergePriv(P) {
    Object.keys(P.shops || {}).forEach(function (id) { var s = shopById(id), x = P.shops[id]; if (!s) return; ["commission", "memo", "vendorPay", "rentNet"].forEach(function (k) { if (x[k] != null) s[k] = x[k]; }); if (x.nets) s.items.forEach(function (it) { if (x.nets[it.key]) it.net = x.nets[it.key]; }); });
    Object.keys(P.settings || {}).forEach(function (k) { S[k] = P.settings[k]; });
    Object.keys(P.stay || {}).forEach(function (k) { ST[k] = P.stay[k]; });
    (P.library || []).slice().sort(function (a, b) { return a.i - b.i; }).forEach(function (x) { D.library.splice(x.i, 0, x.item); });
    window.PB_HOTELS = H = P.hotels || { date: "", hotels: [] }; window.PB_PHILCO = P.philco || { date: "", hotels: {} };
    stayDefault.villa.profit = ST.villaProfit; if (state.stay.villa.profit == null || state.stay.villa.profit === "") state.stay.villa.profit = ST.villaProfit;
    PRIV.ok = true; PRIV.version = P.version; PRIV.stale = P.version !== D.version;
  }
  function getKey(fromServer) {
    var k = store.get("pkey", null); if (k && !fromServer) return Promise.resolve(k);
    if (!sb || !sess) return Promise.reject(new Error("로그인이 필요합니다."));
    return fresh().then(function () { return api("/rest/v1/pb_private?select=v&k=eq.key", { auth: true }); }).then(function (rows) { var v = rows && rows[0] && rows[0].v; if (!v) throw new Error("이 계정에는 내부 자료(넷가·원가) 권한이 없습니다. 클실장에게 알려 주세요."); return v; });
  }
  function loadPrivate(fromServer) {
    if (PRIV.ok) return Promise.resolve(true);
    var key; PRIV.loading = true;
    return getKey(fromServer).then(function (k) { key = k; return fetch("data/private.enc?v=" + (window.PB_V || Date.now())).then(function (r) { if (!r.ok) throw new Error("내부 자료 파일을 받지 못했습니다(" + r.status + ")."); return r.text(); }); })
      .then(function (enc) { return openPriv(key, enc); })
      .then(function (P) { mergePriv(P); store.set("pkey", key); PRIV.loading = false; PRIV.msg = ""; render(); return true; })
      .catch(function (e) { if (!fromServer && sess && store.get("pkey", null)) { store.set("pkey", null); return loadPrivate(true); } PRIV.loading = false; PRIV.msg = (e && e.message) || String(e); render(); return false; });
  }
  function loginForm() { return '<div class="grid2"><div><label>이메일</label><input id="sbEmail" type="email" autocomplete="username"></div><div><label>비밀번호</label><input id="sbPw" type="password" autocomplete="current-password"></div></div><div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="btn sm gold" id="sbLogin">로그인</button></div><p class="note" id="syncMsg">' + esc(sync.msg) + "</p>"; }
  function lockCard() {
    if (PRIV.ok) return PRIV.stale ? '<p class="warn">⚠ 내부 자료(' + esc(PRIV.version) + ")와 공개 자료(" + esc(D.version) + ")의 버전이 다릅니다. 새로고침해도 그대로면 클실장에게 '필보드 다시 배포'라고 알려 주세요.</p>" : "";
    if (PRIV.loading) return '<div class="card"><p class="note">🔒 내부 자료(넷가·숙소 원가·계좌)를 여는 중…</p></div>';
    return '<div class="card" style="border:2px solid #b8860b"><h2>🔒 로그인하면 지금처럼 견적을 낼 수 있습니다</h2><p class="note">넷가·숙소 원가(TMJ·필코)·수익·입금 계좌는 공개 주소에 두지 않고, 사장님 계정으로 로그인한 기기에서만 엽니다. 한 번 로그인하면 이 기기에서는 인터넷이 끊겨도 그대로 열립니다.' + (PRIV.msg ? '<br><b style="color:#d00">' + esc(PRIV.msg) + "</b>" : "") + "</p>" + (sync.user ? '<button class="btn gold" id="privRetry">내부 자료 다시 받기</button>' : loginForm()) + "</div>";
  }

  /* ---------- 장부 ---------- */
  var STATUS = { "견적": "견적만 보낸 상태(아직 입금 전)", "확정": "입금을 받고 업체에 예약을 넣은 상태", "완료": "손님이 이용을 마쳐 끝난 건" };
  function viewLedger() {
    var L = state.led, months = {}, shopsAll = {};
    state.bookings.forEach(function (x) { x.shops.forEach(function (s) { shopsAll[s] = 1; }); if (x.status === "견적") return; var m = (x.firstDate || x.created).slice(0, 7), o = months[m] = months[m] || { n: 0, krw: 0, php: 0, shops: {} }; o.n++; o.krw += x.profitKrw || 0; o.php += x.profitPhp || 0; o.usd = (o.usd || 0) + (x.profitUsd || 0); x.shops.forEach(function (s) { o.shops[s] = (o.shops[s] || 0) + 1; }); });
    var q = L.q.trim().toLowerCase();
    var b = state.bookings.filter(function (x) {
      return (L.status === "전체" || (L.status === "확인 필요" ? !!(x.checks && x.checks.length && !x.checkDone) : x.status === L.status)) && (L.shop === "전체" || x.shops.indexOf(L.shop) >= 0) &&
        (!q || ((x.name || "") + " " + ((x.cust && x.cust.contact) || "") + " " + x.shops.join(" ") + " " + (x.firstDate || "") + " " + x.created).toLowerCase().indexOf(q) >= 0);
    });
    var far = "9999-99-99";
    b.sort(L.sort === "date" ? function (a, c) { return (a.firstDate || far).localeCompare(c.firstDate || far); } :
      L.sort === "dateDesc" ? function (a, c) { return (c.firstDate || "").localeCompare(a.firstDate || ""); } :
        L.sort === "shop" ? function (a, c) { return a.shops.join().localeCompare(c.shops.join(), "ko") || (a.firstDate || far).localeCompare(c.firstDate || far); } :
          L.sort === "name" ? function (a, c) { return (a.name || "").localeCompare(c.name || "", "ko"); } :
            function (a, c) { return c.id.localeCompare(a.id); });
    var h = "<h1>예약 장부</h1>" + syncBox(), keys = Object.keys(months).sort().reverse();
    if (keys.length) h += '<div class="card"><h2>월별 실적(확정·완료 건, 이용일 기준)</h2><div class="scroll"><table><tr><th>월</th><th>건수</th><th>수익</th><th>많이 판 업체</th></tr>' + keys.map(function (k) { var o = months[k], top = Object.keys(o.shops).sort(function (a, c) { return o.shops[c] - o.shops[a]; }).slice(0, 3).map(function (s) { return s + " " + o.shops[s]; }).join(", "); return "<tr><td>" + k + "</td><td>" + o.n + "</td><td>" + profitStr(o.krw, o.php, o.usd) + '</td><td style="text-align:left">' + esc(top) + "</td></tr>"; }).join("") + "</table></div></div>";
    var sorts = [["new", "최근 저장순"], ["date", "이용일 빠른 순"], ["dateDesc", "이용일 늦은 순"], ["shop", "옵션샵 이름순"], ["name", "손님 이름순"]];
    h += '<div class="card" style="margin-top:10px"><input class="search" id="ledQ" placeholder="검색: 손님 이름·연락처·업체·날짜(예: 2026-12)" value="' + esc(L.q) + '">' +
      '<div class="grid2" style="margin-top:8px"><div><label>정렬</label><select id="ledSort">' + sorts.map(function (s) { return '<option value="' + s[0] + '"' + (L.sort === s[0] ? " selected" : "") + ">" + s[1] + "</option>"; }).join("") + "</select></div>" +
      '<div><label>옵션샵</label><select id="ledShop"><option>전체</option>' + Object.keys(shopsAll).sort(function (a, c) { return a.localeCompare(c, "ko"); }).map(function (s) { return "<option" + (L.shop === s ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("") + "</select></div></div>" +
      chips(["전체", "확인 필요", "견적", "확정", "완료"], L.status, "ledst") +
      '<p class="note" style="margin:6px 0 0">견적 = ' + STATUS["견적"] + " · 확정 = " + STATUS["확정"] + " · 완료 = " + STATUS["완료"] + ". 견적→확정은 입금을 확인하고 직접 눌러 주세요. 확정 건은 이용일이 지나면 자동으로 완료로 바뀝니다. 월별 실적에는 확정·완료만 들어갑니다.</p></div>";
    h += '<p class="note" style="margin:10px 2px 0">' + b.length + "건 / 전체 " + state.bookings.length + '건</p><div class="list">' + (b.length ? b.map(function (x) {
      return '<div class="card"><div class="row"><div class="grow"><b>' + esc(x.name || "(이름 없음)") + '</b> <span class="badge' + (x.status !== "견적" ? " ok" : "") + '">' + x.status + '</span>' + (x.checks && x.checks.length && !x.checkDone ? ' <span class="badge" style="background:#d00;color:#fff">🔴 확인 필요</span>' : "") + '<div class="note">' + esc(x.shops.join(" · ")) + " · 이용일 " + (x.firstDate || "미정") + " · 저장 " + x.created + '</div><div class="note">' + (x.kind === "stay" ? "견적 " + esc(x.payText) : "입금 " + won(x.payNow)) + " · 수익 " + (x.own ? "직영(따로 계산)" : profitStr(x.profitKrw, x.profitPhp, x.profitUsd)) + (x.auto ? " · 이용일이 지나 자동 완료" : "") + "</div>" + (x.checks && x.checks.length && !x.checkDone ? '<div class="note" style="color:#d00">• ' + x.checks.map(esc).join("<br>• ") + "</div>" : "") + "</div></div>" +
        '<div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="btn sm ghost" data-open="' + x.id + '">불러오기</button>' + ["견적", "확정", "완료"].map(function (st) { return '<button class="btn sm ' + (x.status === st ? "" : "ghost") + '" data-st="' + x.id + "|" + st + '">' + st + "</button>"; }).join("") + (x.checks && x.checks.length && !x.checkDone ? '<button class="btn sm gold" data-chk="' + x.id + '">확인 완료</button>' : "") + '<button class="btn sm danger" data-del="' + x.id + '">삭제</button></div></div>';
    }).join("") : '<div class="empty">' + (state.bookings.length ? "조건에 맞는 예약이 없습니다." : "저장된 예약이 없습니다.") + "</div>") + "</div>" +
      '<p class="note" style="margin-top:14px">장부는 이 기기의 브라우저에 저장되고, 로그인하면 다른 기기와 합쳐집니다(두 기기에서 서로 다른 칸을 고치면 둘 다 남고, 같은 칸은 나중에 고친 쪽이 남습니다). <button class="btn sm ghost" id="exportBk">백업 파일 내려받기</button> <label class="btn sm ghost" style="display:inline-block;cursor:pointer">백업 파일로 되살리기<input type="file" id="importBk" accept=".json,application/json" hidden></label></p>';
    var tbs = state.tomb.filter(function (x) { return x.data; }).sort(function (a, c) { return (c.u || 0) - (a.u || 0); });
    if (tbs.length) h += '<details class="card" data-key="tombs" style="margin-top:10px"><summary>최근 지운 기록 ' + tbs.length + '건 — 30일 동안 되살릴 수 있습니다</summary>' + tbs.map(function (t) {
      var x = t.data, dd = new Date(t.u), dk = dd.getFullYear() + "-" + ("0" + (dd.getMonth() + 1)).slice(-2) + "-" + ("0" + dd.getDate()).slice(-2);
      return '<div class="row" style="margin-top:8px;border-top:1px solid #eee;padding-top:8px"><div class="grow"><b>' + esc(x.name || "(이름 없음)") + '</b> <span class="badge">' + esc(x.status || "") + '</span><div class="note">' + esc((x.shops || []).join(" · ")) + " · 이용일 " + esc(x.firstDate || "미정") + " · 지운 날 " + dk + '</div></div><button class="btn sm" data-restore="' + esc(t.id) + '">되살리기</button></div>';
    }).join("") + "</details>";
    return h;
  }
  /* ---------- 필코가 더 싼 숙소 목록 (연말 문의용 한 페이지) ---------- */
  function viewPhilco() {
    if (!PRIV.ok) return "<h1>필코가 더 싼 숙소 목록</h1>" + lockCard();
    var P = window.PB_PHILCO, td = today(), cheap = [], same = [];
    Object.keys(P.hotels).forEach(function (name) {
      var pc = P.hotels[name], h = H.hotels.filter(function (x) { return x.name === name; })[0]; if (!h) return;
      var promoNow = h.sell && td >= h.sell[0] && td <= h.sell[1], rows = [];
      Object.keys(pc.rooms).forEach(function (t) {
        var d = h.rooms.filter(function (x) { return x.type === t; })[0]; if (!d) return;
        var tm = promoNow && d.promo ? d.promo : d.rate, diff = tm - pc.rooms[t];
        rows.push({ type: t, tmj: tm, philco: pc.rooms[t], diff: diff, promo: promoNow && d.promo, early: pc.early && pc.early[t] != null ? pc.early[t] : null, cur: d.cur });
      });
      var win = rows.filter(function (x) { return x.diff > 0; }), rest = rows.filter(function (x) { return x.diff <= 0; });
      if (win.length) cheap.push({ name: name, ko: pc.ko || name, rows: win, rest: rest, hot: pc.hot, early: pc.earlyNote, surNote: pc.sur ? "필코 서차지가 TMJ와 달라(바이: 12/23~25 추가) 날짜별 비교는 견적 화면에서 확인" : "", max: Math.max.apply(null, win.map(function (x) { return x.diff; })), cur: rows[0].cur });
      else same.push({ ko: pc.ko || name, rows: rest });
    });
    cheap.sort(function (a, b) { return (b.cur === "USD" ? 0 : 1) - (a.cur === "USD" ? 0 : 1) || b.max - a.max; });
    var m = function (n, c) { return c === "USD" ? usd(n) : peso(n); };
    var h = '<h1 style="margin:6px 0">필코가 더 싼 숙소 목록</h1><p class="note">1박 룸+조식 · 성인 2인 · 마크업 전 원가 · TMJ ' + esc(H.date) + ' / 필코 ' + esc(P.date) + ' 기준. 연말 서차지·갈라는 대부분 TMJ와 같아 객실 요금 차이가 그대로 총액 차이입니다(날짜별 정확한 차액은 숙소 견적 화면의 초록 박스). 손님에게는 보이지 않는 내부용입니다.</p>';
    h += '<div class="card" style="margin-top:10px"><b>한눈에 — 필코로 넣으면 이득인 숙소</b><br>' + cheap.map(function (c) { return esc(c.ko) + " <b>최대 " + m(c.max, c.cur) + "↓</b>"; }).join(" · ") + "</div>";
    cheap.forEach(function (c) {
      h += '<div class="card" style="margin-top:12px;border:2px solid #0a8a5a"><b style="font-size:17px">' + esc(c.ko) + "</b>" +
        '<table style="width:100%;margin-top:8px;border-collapse:collapse;font-size:14px"><tr style="text-align:left;color:#666"><th>객실</th><th>TMJ</th><th>필코</th><th>차액/박</th></tr>' +
        c.rows.map(function (x) { return '<tr style="border-top:1px solid #ddd"><td>' + esc(x.type) + "</td><td>" + m(x.tmj, x.cur) + "</td><td>" + m(x.philco, x.cur) + '</td><td style="color:#0a8a5a"><b>' + m(x.diff, x.cur) + "↓</b></td></tr>" + (x.early != null ? '<tr><td colspan="4" style="font-size:12px;color:#066">└ 얼리버드(체크인 45일 전·비수기 날짜) ' + m(x.early, x.cur) + " → " + m(x.tmj - x.early, x.cur) + "↓</td></tr>" : ""); }).join("") + "</table>" +
        (c.rest.length ? '<details style="margin-top:6px"><summary class="note">같거나 TMJ가 싼 객실 ' + c.rest.length + "개</summary><div class='note'>" + c.rest.map(function (x) { return esc(x.type) + ": TMJ " + m(x.tmj, x.cur) + " / 필코 " + m(x.philco, x.cur); }).join("<br>") + "</div></details>" : "") +
        (c.hot ? '<p class="warn" style="margin-top:8px"><b>' + esc(c.hot) + "</b></p>" : "") + (c.early ? '<p class="note">※ ' + esc(c.early) + "</p>" : "") + (c.surNote ? '<p class="note">※ ' + esc(c.surNote) + "</p>" : "") + "</div>";
    });
    h += '<div class="card" style="margin-top:12px"><b>TMJ가 같거나 더 싼 숙소(필코로 넣지 않음)</b><br>' + same.map(function (c) { return esc(c.ko); }).join(", ") + '<p class="note">크림슨·필리·누스타·솔레아 프리미어(프로모)·제이파크 디럭스도 TMJ 쪽이 같거나 싸서 목록에서 뺐습니다(상세는 비교 문서 B절).</p></div>';
    h += '<div class="card" style="margin-top:12px"><b>필코에만 있는 상품</b><p class="note">• 비비안(VIVIEN\'S): TMJ에 없음, 룸온리 2,100 / 룸+조식 2,450페소 · • 샹그릴라 코리안 패키지(3~5박, 다이닝 크레딧 5,000/7,500/10,000) · • 바이 밤 12시 체크인 요금(첫날만) · • 제이파크 갈라 밤 도착 웨이버(항공편명 필수)</p></div>';
    h += '<p class="note" style="margin-top:10px">조건 차이(서차지·갈라·아동 연령)는 references/필코_TMJ_요금비교_2026-11-16.md D절. 예약 전에는 필코·TMJ 현행가를 한 번 더 확인하세요.</p>';
    return '<button class="btn sm ghost" data-view="stay">← 숙소 견적</button>' + h;
  }
  /* 손님 글 하나로 숙소 + 업체를 AI(pb-parse)로 채운다 — 통합 [AI로 읽기]와 답장의 [이 내용으로 견적 담기]가 같이 쓴다.
     extraIds: 글에 이름이 안 나와도 담을 업체(답장 AI 가 고른 업체). 돌려줌: 결과 안내 문장(Promise) */
  function aiFill(utx, extraIds) {
      var mentioned = D.shops.filter(function (sh) { return utx.indexOf(sh.name.replace(/[(（].*$/, "").trim()) >= 0 || (extraIds || []).indexOf(sh.id) >= 0; });
      var addedN = [], fullN = [];
      mentioned.forEach(function (sh) { if (ensureInCart(sh.id)) addedN.push(sh.name); else fullN.push(sh.name); });
      var shopsIn2 = aiShopsIn();
      var call = function (body) { return api("/functions/v1/pb-parse", { method: "POST", auth: true, timeout: 90000, body: body }); };
      return fresh().then(function () { return Promise.all([call({ text: utx, mode: "stay", today: today() }), shopsIn2.length ? call({ text: utx, shops: shopsIn2, today: today() }) : Promise.resolve(null)]); }).then(function (js) {
        var sj = js[0], hj = js[1], sres = sj && sj.result; if (!sres) throw new Error((sj && sj.error) || "결과가 비어 있습니다.");
        var sr3 = { n: 0, notes: [] }, hasStay = !!(sres.hotel || sres.checkin || (sres.rooms || []).length);
        if (hasStay) sr3 = applyStayParsed(sres); else { if (sres.name) { state.stay.cust.name = sres.name; } if (sres.contact) { state.stay.cust.contact = sres.contact; } }
        var hn = 0; if (hj && hj.result) { if (hj.result.name) state.cust.name = hj.result.name; if (hj.result.contact) state.cust.contact = hj.result.contact; hn = applyShopsParsed(hj.result, sres); }
        syncCust(); save();
        var msg = "AI가 숙소 " + sr3.n + "개 · 업체 " + hn + "개 항목을 채웠습니다" + (addedN.length ? " (견적에 담은 업체: " + addedN.join(", ") + ")" : "") + (hasStay ? "" : " (숙소 내용은 글에서 찾지 못했습니다)") + (!shopsIn2.length ? " (업체 이름이 글에 없어 업체는 읽지 않았습니다 — 업체를 먼저 담으면 같이 읽습니다)" : "") + ". [숙소]·[견적] 화면에서 날짜·인원·금액을 꼭 확인하세요." + (sr3.notes.length ? " 확인 필요: " + sr3.notes.join(" / ") : "") + (fullN.length ? " 견적이 " + MAX_CART + "곳으로 차서 못 담은 업체: " + fullN.join(", ") : "");
        if (state.view !== "paste") render();
        return msg;
      });
  }
  /* ---------- AI 답장 초안(Supabase 함수 pb-reply — 원장 261201-116·120, 261204-12) ----------
     손님 메시지(투윙스 카톡 상담 / 솔타나 에어비앤비·아고다 게스트)를 붙여 넣으면 손님 언어로 답장 초안을 만든다.
     자동으로 보내는 것은 없다 — 사장님이 읽고 고쳐 [복사]해서 직접 보낸다. 로그인한 계정만 부를 수 있다.
     만든 초안은 이 탭을 닫을 때까지 간직한다(카톡으로 복사하러 다녀와도 남게 — sessionStorage). */
  /* 12-05 v3(원장 261205-97·98): '투윙스 카톡 손님/솔타나 게스트' 두 버튼을 없앴다 — 같은 손님이 솔타나↔협력업체 손님으로 오간다.
     달라지는 것은 '보낼 곳'(카톡 / 에어비앤비·아고다)뿐: 메시지로 짐작해 배지로 보여 주고, 사장님이 누르면 바뀐다(dest = 직접 고른 값, 없으면 자동).
     장부 연결: 필보드 장부 + 투윙스 바우처 목록(REPLY.vouchers — loadVouchers, 로그인 뒤 pb_vouchers)에서 이름·날짜가 맞는 예약을 골라 AI에 같이 준다. */
  var REPLY = { dest: null, busy: false, msg: "", res: null, vouchers: [] };
  try { REPLY.res = JSON.parse(sessionStorage.getItem("pb_reply_res") || "null"); REPLY.dest = sessionStorage.getItem("pb_reply_dest") || null; } catch (e) { }
  var DEST_NAME = { kakao: "카톡", ota: "에어비앤비·아고다" };
  /* 보낼 곳 짐작 — 서버 supabase/pb-reply/retrieve.js guessDest 와 같은 규칙(고치면 두 곳 같이, check_ai.py R9 가 비교) */
  function guessDest(message) {
    var m = String(message || "");
    var letters = (m.match(/[A-Za-z\u00C0-\u024F\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF\u0E00-\u0E7F]/g) || []).length;
    var hangul = (m.match(/[\uAC00-\uD7A3]/g) || []).length;
    if (/airbnb|agoda|booking\.com|\bhost\b|\bHM[A-Z0-9]{8}\b|reservation (code|number)|booking (id|number)|self[- ]check|check-?in instructions/i.test(m)) return { dest: "ota", why: "에어비앤비·아고다 말이 있음" };
    if (/호스트님|에어비앤비에서 예약|아고다에서 예약|에어비앤비로 예약|아고다로 예약/.test(m)) return { dest: "ota", why: "에어비앤비·아고다 예약 손님 말투" };
    if (letters + hangul >= 8 && hangul < (letters + hangul) * 0.3) return { dest: "ota", why: "한국어가 아닌 메시지" };
    return { dest: "kakao", why: "한국어 메시지" };
  }
  function replyDest(text) {
    if (REPLY.dest) return { dest: REPLY.dest, why: "직접 고름", auto: false };
    var att = REPLY.att || [];
    if (att.some(function (x) { return x.kind === "chat" && x.info && x.info.kakao; })) return { dest: "kakao", why: "카톡 대화 TXT 첨부", auto: true }; // 카톡 내보내기 파일이면 카톡 손님(영어로 써도)
    if (!String(text || "").trim() && att.length) return { dest: "kakao", why: "첨부만 있음 — 기본값 카톡", auto: true };
    var g = guessDest(text); return { dest: g.dest, why: g.why, auto: true };
  }
  function destChips(text) {
    var d = replyDest(text);
    return '<b style="font-size:14px">보낼 곳</b> ' + ["kakao", "ota"].map(function (k) { return '<button class="btn sm ' + (d.dest === k ? "gold" : "ghost") + '" data-rdest="' + k + '">' + DEST_NAME[k] + "</button>"; }).join(" ") +
      ' <span class="note">' + (d.auto ? "자동 판별 — " + esc(d.why) + (String(text || "").trim() || (REPLY.att || []).length ? "" : "(메시지를 붙여 넣으면 다시 봅니다)") : '직접 고름 <button class="btn sm ghost" data-rdest="auto">자동으로</button>') + "</span>" +
      (d.dest === "kakao" ? '<div class="note" style="margin-top:2px">카톡: 솔타나 에어비앤비·아고다 판매 언급 안 함 · 솔타나 예약처는 스마트스토어</div>' : '<div class="note" style="margin-top:2px">에어비앤비·아고다: 솔타나 호스트로 답함 · 게시글 링크 넣을 수 있음 · 카톡·계좌 등 플랫폼 밖 연락은 안 권함</div>');
  }
  /* 장부 후보 — 메시지·메모에 손님 이름이 나오거나 이용일(12/20·12월 20일·2026-12-20)이 나오는 예약, 이름 맞는 것 먼저, 많아야 5건.
     AI 에는 이름·날짜·업체·상태만 보낸다(연락처·금액·수익 메모는 보내지 않는다). */
  function dateForms(dt) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dt || ""); if (!m) return []; var mo = +m[2], da = +m[3]; return [dt, mo + "/" + da, m[2] + "/" + m[3], mo + "월 " + da + "일", mo + "월" + da + "일", mo + "." + da + ".", m[2] + "." + m[3]]; }
  function ledgerCands(text) {
    var t = String(text || ""), flat = t.replace(/\s+/g, ""), out = [];
    var all = state.bookings.map(function (x) { return { src: "필보드 장부", name: x.name || "", first: x.firstDate || "", last: x.lastDate || "", items: (x.shops || []).join(", "), status: x.status || "" }; }).concat(REPLY.vouchers || []);
    all.forEach(function (x) {
      var nm = String(x.name || "").replace(/\s+/g, ""), sc = 0;
      if (nm.length >= 2 && !/미상|없음/.test(nm) && flat.indexOf(nm) >= 0) sc += 10;
      if (dateForms(x.first).some(function (f) { return f.length >= 4 ? t.indexOf(f) >= 0 : new RegExp("(^|[^0-9])" + f.replace(/[./]/g, "\\$&") + "([^0-9]|$)").test(t); })) sc += 3;
      if (sc) out.push({ x: x, sc: sc });
    });
    out.sort(function (a, b) { return b.sc - a.sc || String(a.x.first).localeCompare(String(b.x.first)); });
    return out.slice(0, 5).map(function (o) { return o.x; });
  }
  /* 답장에 나온 업체 이름 → 필보드 업체(D.shops) */
  function shopsFromNames(names) {
    var ids = [];
    (names || []).forEach(function (nm) {
      var n = String(nm || "").trim(); if (!n) return;
      var sh = shopByHead(n) || D.shops.filter(function (s2) { var nb = s2.name.replace(/[(（].*$/, "").replace(/ /g, ""), nn = n.replace(/ /g, ""); return nb.length >= 2 && (nn.indexOf(nb) >= 0 || nb.indexOf(nn) >= 0); })[0];
      if (sh && ids.indexOf(sh.id) < 0) ids.push(sh.id);
    });
    return ids;
  }
  function replyKeep() { try { if (REPLY.res) sessionStorage.setItem("pb_reply_res", JSON.stringify(REPLY.res)); else sessionStorage.removeItem("pb_reply_res"); } catch (e) { } }
  function replyMsg(m) { REPLY.msg = m; var el = $("#rMsg"); if (el) el.textContent = m; }
  /* ── [📎 첨부] 1단계(12-05 원장 261205-144·153) — 카톡 대화 TXT · 캡처 이미지(최대 8장) · PDF 를 답장 AI 에 같이 보낸다.
     첨부는 이 화면의 메모리에만 둔다(sessionStorage·장부·서버 어디에도 저장하지 않음 — 새로고침·[비우기]·로그아웃하면 사라짐).
     대화 TXT·CSV: 형식을 맞추지 않고 대화 전체를 보낸다(원장 261205-158 — 말한 사람·맥락은 AI 가 스스로 파악). 6만 자를 넘을 때만 앞부분을 덜고 알린다.
     보내기 전 전화·이메일·여권·주민번호 모양을 가린다(maskPII — 서버 retrieve.js 와 같은 규칙, check_ai.py RA 가 비교).
     이미지: canvas 로 긴 변 2,000px·JPEG 0.85 로 줄인다(위치 정보 같은 사진 속 숨은 정보도 빠짐). 아주 긴 캡처는 위아래로 나눠 보낸다.
     PDF: 4MB·10쪽까지, 암호 걸린 PDF 는 못 읽는다. 첨부 합계 8MB 까지. 캡처·PDF 속 글자는 폰에서 못 가린다 → 서버 규칙으로 '답장에 다시 쓰지 않기'. */
  var ATT = { max: 8 * 1024 * 1024, chat: 60000, img: 8, pdf: 3, pdfMB: 4, pdfPages: 10, busy: false };
  REPLY.att = [];
  /* 개인정보 모양 가리기 — 서버 supabase/pb-reply/retrieve.js maskPII 와 같은 규칙(고치면 두 곳 같이) */
  function maskPII(s) {
    var n = 0, t = String(s || "");
    var sub = function (re, label) { t = t.replace(re, function (all, pre) { n++; return pre + label; }); };
    sub(/(^|[^A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g, "[이메일]");
    sub(/(^|[^0-9])\d{6}[ -]?[1-4]\d{6}(?![0-9])/g, "[주민번호]");
    sub(/(^|[^0-9+])\+\d{1,3}[ .-]?\(?\d{1,4}\)?(?:[ .-]?\d{2,4}){2,4}(?![0-9])/g, "[전화번호]");
    sub(/(^|[^0-9])01[016789][ .-]?\d{3,4}[ .-]?\d{4}(?![0-9])/g, "[전화번호]");
    sub(/(^|[^0-9])09\d{2}[ .-]?\d{3}[ .-]?\d{4}(?![0-9])/g, "[전화번호]");
    sub(/(^|[^0-9])0\d{1,2}[ )-]\d{3,4}[ .-]\d{4}(?![0-9])/g, "[전화번호]");
    t = t.replace(/(^|[^0-9])(\d[\d-]{8,}\d)(?![0-9])/g, function (all, pre, num) { if (num.replace(/-/g, "").length < 10 || /--/.test(num)) return all; n++; return pre + "[긴 숫자]"; }); // 계좌·지캐시 등 10자리 넘는 숫자(원장 261205-158 다음 지시)
    sub(/(^|[^A-Za-z0-9])(?!HM)[A-Za-z]{1,2}\d{7,8}[A-Za-z]?(?![A-Za-z0-9])/gi, "[여권번호]");
    sub(/(^|[^A-Za-z0-9])[A-Za-z]\d{3}[A-Za-z]\d{4}(?![A-Za-z0-9])/g, "[여권번호]");
    return { text: t, n: n };
  }
  /* 카톡 대화 내보내기 형식 읽기 — ① PC '[이름] [오후 3:12] 내용' + 날짜 줄 '----- 2026년 12월 5일 금요일 -----'
     ② 폰 '2026. 12. 5. 오후 3:12, 이름 : 내용' ③ '2026년 12월 5일 오후 3:12, 이름 : 내용' ④ 영어 'Dec 5, 2026, 3:12 PM, Name : 내용'.
     메시지 수·마지막 말한 사람·날짜만 본다(화면 표시용). 형식이 달라도 글자는 그대로 AI 에 간다. */
  var KT = {
    day: /^-{3,}\s*(\d{4})년 (\d{1,2})월 (\d{1,2})일/,
    a: /^\[([^\]]+)\] \[(?:오전|오후|AM|PM) ?\d{1,2}:\d{2}(?: ?(?:AM|PM))?\] /,
    b: /^(\d{4})\. ?(\d{1,2})\. ?(\d{1,2})\.? (?:오전|오후) \d{1,2}:\d{2}, (.+?) : /,
    c: /^(\d{4})년 (\d{1,2})월 (\d{1,2})일 (?:오전|오후) \d{1,2}:\d{2}, (.+?) : /,
    e: /^([A-Z][a-z]{2}) (\d{1,2}), (\d{4}),? \d{1,2}:\d{2} ?(?:AM|PM), (.+?) : /,
    csv: /^(\d{4})-(\d{2})-(\d{2}) \d{1,2}:\d{2}(?::\d{2})?,("(?:[^"]|"")*"|[^,]*),/
  };
  var MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
  function ymd(y, m, d) { return y + "-" + ("0" + m).slice(-2) + "-" + ("0" + d).slice(-2); }
  function chatInfo(t) {
    var n = 0, last = null, day = "";
    String(t || "").split(/\r?\n/).forEach(function (l) {
      var m;
      if ((m = KT.day.exec(l))) { day = ymd(m[1], m[2], m[3]); return; }
      if ((m = KT.a.exec(l))) { n++; last = { name: m[1], day: day }; return; }
      if ((m = KT.b.exec(l) || KT.c.exec(l))) { n++; last = { name: m[4], day: ymd(m[1], m[2], m[3]) }; return; }
      if ((m = KT.e.exec(l))) { n++; last = { name: m[4], day: ymd(m[3], MON[m[1]] || 1, m[2]) }; return; }
      if ((m = KT.csv.exec(l))) { n++; last = { name: m[4].replace(/^"|"$/g, "").replace(/""/g, '"'), day: ymd(m[1], m[2], m[3]) }; }
    });
    return { n: n, last: last, kakao: n >= 2 };
  }
  /* 대화의 최근 부분 — 끝에서 max 자, 줄 처음에서 자른다. PC 형식이면 잘린 곳 앞의 마지막 날짜 줄을 앞에 붙여 날짜를 잃지 않게 */
  function chatTail(t, max) {
    t = String(t || ""); if (t.length <= max) return t;
    var cut = t.length - max, nl = t.indexOf("\n", cut); cut = nl >= 0 && nl < t.length - 1 ? nl + 1 : cut;
    var before = t.slice(0, cut), dl = "", re = /^-{3,}\s*\d{4}년 \d{1,2}월 \d{1,2}일.*$/gm, m;
    while ((m = re.exec(before))) dl = m[0];
    return "(…앞부분 생략…)\n" + (dl ? dl + "\n" : "") + t.slice(cut);
  }
  function readAs(blob, how) { return new Promise(function (ok, no) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = function () { no(new Error("파일을 읽지 못했습니다")); }; if (how === "url") fr.readAsDataURL(blob); else if (how === "buf") fr.readAsArrayBuffer(blob); else fr.readAsText(blob, "utf-8"); }); }
  /* TXT — 큰 대화 파일도 빨리: 머리 600바이트 + 끝 256KB 만 읽는다.
     맨 위 '○○ 님과 카카오톡 대화'·'저장한 날짜' 줄(손님 이름 — 장부 연결에 씀)은 최근 부분만 남길 때도 늘 앞에 붙인다(head) */
  var KT_HEAD = /카카오톡 대화|KakaoTalk|저장한 날짜|Date Saved|^DATE,USER,MESSAGE/i;
  function readChat(file) {
    var big = file.size > 300 * 1024;
    return Promise.all([readAs(file.slice(0, 600)), readAs(big ? file.slice(file.size - 256 * 1024) : file)]).then(function (r) {
      var nl = function (x) { return String(x || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"); };
      var hl = nl(r[0]).split("\n").slice(0, 2).filter(function (l) { return KT_HEAD.test(l); }), body = nl(r[1]);
      if (big) body = body.slice(body.indexOf("\n") + 1); // 중간에서 잘린 첫 줄은 버린다
      else if (hl.length) body = body.split("\n").slice(hl.length).join("\n");
      body = body.replace(/\n{3,}/g, "\n\n").replace(/^\n+/, "");
      var mh = maskPII(hl.join("\n")), mk = maskPII(body), info = chatInfo(mk.text);
      return { kind: "chat", name: file.name, head: mh.text, text: mk.text, big: big, masked: mh.n + mk.n, info: info, drop: Math.max(0, mh.text.length + 1 + mk.text.length - ATT.chat), bytes: new Blob([mh.text + chatTail(mk.text, ATT.chat)]).size };
    });
  }
  /* 대화 하나를 max 자 안으로 — 머리 줄 + 최근 부분 */
  function chatOf(x, max) {
    var hd = x.head ? x.head + "\n" : "", room = Math.max(500, max - hd.length), tail = chatTail(x.text, room);
    if (x.big && tail.indexOf("(…앞부분 생략…)") !== 0) tail = "(…앞부분 생략…)\n" + tail;
    return hd + tail;
  }
  /* 이미지 — 긴 변 2,000px JPEG. 세로가 가로의 2.4배를 넘는 긴 캡처는 위아래로 나눠(최대 4조각) 글자가 뭉개지지 않게 */
  function readImage(file) {
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight; URL.revokeObjectURL(url);
        if (!w || !h) return no(new Error("사진을 읽지 못했습니다(" + file.name + ")"));
        var parts = Math.min(4, Math.max(1, Math.ceil(h / (w * 2.4)))), ph = Math.ceil(h / parts), out = [], bytes = 0, ow = 0, oh = 0;
        for (var i = 0; i < parts; i++) {
          var sh = Math.min(ph, h - i * ph), k = Math.min(1, 2000 / Math.max(w, sh)), c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(sh * k));
          var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, i * ph, w, sh, 0, 0, c.width, c.height);
          var q = 0.85, du = c.toDataURL("image/jpeg", q);
          while (du.length > 1.5e6 && q > 0.5) { q -= 0.15; du = c.toDataURL("image/jpeg", q); }
          var b64 = du.slice(du.indexOf(",") + 1); out.push(b64); bytes += b64.length; ow = c.width; oh += c.height;
        }
        ok({ kind: "image", name: file.name, parts: out, bytes: bytes, size: w + "×" + h, out: ow + "×" + oh });
      };
      img.onerror = function () { URL.revokeObjectURL(url); no(new Error("사진을 읽지 못했습니다(" + file.name + ") — 캡처를 JPG·PNG 로 다시 저장해 넣어 주세요.")); };
      img.src = url;
    });
  }
  /* PDF — 4MB·10쪽까지(쪽 수는 PDF 안의 쪽 표시를 센다. 못 세면 1MB 까지만), 암호 PDF 는 거절 */
  function pdfPages(s) { var n = (s.match(/\/Type\s*\/Page(?![A-Za-z])/g) || []).length; if (n) return n; var m, mx = 0, re = /\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g; while ((m = re.exec(s))) mx = Math.max(mx, +(m[1] || m[2])); return mx; }
  function readPdf(file) {
    if (file.size > ATT.pdfMB * 1024 * 1024) return Promise.reject(new Error("PDF 가 너무 큽니다(" + mb(file.size) + " — " + ATT.pdfMB + "MB 까지). 필요한 쪽만 캡처해서 넣어 주세요."));
    return readAs(file, "buf").then(function (buf) {
      var u = new Uint8Array(buf), s = "", CH = 32768;
      for (var i = 0; i < u.length; i += CH) s += String.fromCharCode.apply(null, u.subarray(i, i + CH));
      if (s.slice(0, 1024).indexOf("%PDF") < 0) throw new Error("PDF 파일이 아닙니다(" + file.name + ")");
      if (/\/Encrypt\b/.test(s)) throw new Error("암호가 걸린 PDF 는 읽지 못합니다(" + file.name + "). 필요한 쪽을 캡처해서 넣어 주세요.");
      var pg = pdfPages(s);
      if (pg > ATT.pdfPages) throw new Error("PDF 가 " + pg + "쪽입니다(" + ATT.pdfPages + "쪽까지). 필요한 쪽만 캡처해서 넣어 주세요.");
      if (!pg && file.size > 1024 * 1024) throw new Error("쪽 수를 알 수 없는 큰 PDF 입니다(" + file.name + "). 필요한 쪽만 캡처해서 넣어 주세요.");
      return readAs(file, "url").then(function (du) { var b64 = String(du).slice(String(du).indexOf(",") + 1); return { kind: "pdf", name: file.name, data: b64, bytes: b64.length, pages: pg }; });
    });
  }
  function mb(b) { return b < 100 * 1024 ? Math.max(1, Math.round(b / 1024)) + "KB" : (b / 1024 / 1024).toFixed(b < 1024 * 1024 ? 2 : 1) + "MB"; }
  function attBytes(list) { return (list || REPLY.att).reduce(function (a, x) { return a + x.bytes; }, 0); }
  function attKind(f) { var n = String(f.name || "").toLowerCase(), t = String(f.type || ""); return /\.(txt|csv)$/.test(n) || t === "text/plain" || t === "text/csv" ? "chat" : /\.pdf$/.test(n) || t === "application/pdf" ? "pdf" : /^image\//.test(t) || /\.(jpe?g|png|gif|webp|heic|heif|bmp)$/.test(n) ? "image" : ""; }
  function attMsg(m) { var el = $("#rattMsg"); if (el) el.textContent = m; }
  /* 고른 파일을 차례로 읽어 REPLY.att 에 더한다 — 장 수·쪽 수·합계 8MB 를 넘는 것은 빼고 까닭을 알린다 */
  function addAttach(files, fromShare) {
    files = Array.prototype.slice.call(files || []); if (!files.length) return;
    if (!fromShare) REPLY.share = "";
    ATT.busy = true; ATT.skip = []; render(); attMsg("첨부 읽는 중… (" + files.length + "개)");
    var skip = [], cut = 0, seq = Promise.resolve();
    files.forEach(function (f) {
      seq = seq.then(function () {
        var k = attKind(f), cnt = REPLY.att.filter(function (x) { return x.kind === k; }).length;
        if (!k) { skip.push(f.name + " — TXT·사진·PDF 만 넣을 수 있습니다"); return; }
        if (k === "image" && cnt >= ATT.img) { skip.push(f.name + " — 캡처는 " + ATT.img + "장까지"); return; }
        if (k === "pdf" && cnt >= ATT.pdf) { skip.push(f.name + " — PDF 는 " + ATT.pdf + "개까지"); return; }
        return (k === "chat" ? readChat(f) : k === "pdf" ? readPdf(f) : readImage(f)).then(function (a) {
          if (attBytes() + a.bytes > ATT.max) { skip.push(f.name + " — 첨부 합계가 8MB 를 넘습니다"); return; }
          REPLY.att.push(a); if (a.kind === "chat" && (a.big || a.drop)) cut++;
        }, function (e) { skip.push(e.message || String(e)); });
      });
    });
    return seq.then(function () { ATT.busy = false; ATT.skip = skip; render(); if (skip.length) toast("넣지 못한 첨부 " + skip.length + "개 — 아래 안내를 봐 주세요"); else if (cut) toast("대화가 길어 최근 " + num(ATT.chat) + "자만 보냅니다(앞부분 덜어 냄)"); });
  }
  /* 보낼 때 — 대화 TXT 가 여러 개면 합쳐 15,000자 안에서 파일마다 최근 부분 */
  function attPayload() {
    var chats = REPLY.att.filter(function (x) { return x.kind === "chat"; }), per = chats.length ? Math.floor(ATT.chat / chats.length) : 0;
    var chat = chats.map(function (x, i) { return (chats.length > 1 ? "=== 대화 " + (i + 1) + " ===\n" : "") + chatOf(x, per); }).join("\n\n");
    var images = []; REPLY.att.forEach(function (x) { if (x.kind === "image") x.parts.forEach(function (p) { images.push({ media_type: "image/jpeg", data: p }); }); });
    var pdfs = REPLY.att.filter(function (x) { return x.kind === "pdf"; }).map(function (x) { return { data: x.data }; });
    return { chat: chat, images: images, pdfs: pdfs, shots: REPLY.att.filter(function (x) { return x.kind === "image"; }).length };
  }
  /* ── 안드로이드 '공유하기' → 필보드(Web Share Target, 12-05 원장 261205-184) ──
     폰 공유 메뉴에서 카톡 대화 TXT·캡처·PDF 를 '필보드'로 보내면 sw.js 가 잠깐 보관함(philboard-share)에 두고 ./?share=1 로 연다.
     여기서 ① 로그인(sb && sess)을 확인하고 ② 위의 addAttach(📎 첨부와 같은 길 — 가리기 maskPII·장 수·8MB 상한 그대로)로 넣은 뒤 ③ 보관함을 바로 지운다.
     로그인 전이면 파일을 읽지 않고 바로 지우고 안내만 한다. 10분 넘은 보관본·주소에 share=1 없이 남은 보관본도 쓰지 않고 지운다.
     글만 공유하면(파일 없이) 그 글을 대화 TXT 처럼 넣는다(같은 가리기). 어디에도 저장하지 않는다(첨부는 이 화면 메모리에만). */
  var SHARE_C = "philboard-share";
  function shareNote(m) { REPLY.share = m; }
  function takeShare() {
    var q = /[?&]share=(1|fail)/.exec(location.search), drop = function () { return window.caches ? caches.delete(SHARE_C).catch(function () { }) : Promise.resolve(); };
    if (q) try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { } // 새로고침해도 다시 받지 않게 주소에서 share 를 뺀다
    if (!window.caches) { if (q) { shareNote("공유한 파일을 받지 못했습니다 — 이 브라우저는 공유 받기를 지원하지 않습니다. [📎 첨부]로 넣어 주세요."); go("reply"); } return Promise.resolve(); }
    return caches.has(SHARE_C).then(function (has) {
      if (!q) return has ? drop() : null; // 공유로 연 게 아닌데 남은 보관본 — 쓰지 않고 지움
      if (q[1] === "fail" || !has) { shareNote("공유한 파일을 받지 못했습니다. 다시 공유하거나 [📎 첨부]로 넣어 주세요."); go("reply"); return drop(); }
      return caches.open(SHARE_C).then(function (c) {
        return c.keys().then(function (ks) {
          var key = function (nm) { return ks.filter(function (k) { return new URL(k.url).pathname.slice(-("/__share__/" + nm).length) === "/__share__/" + nm; })[0]; }, mk = key("meta");
          return (mk ? c.match(mk).then(function (r) { return r.json(); }) : Promise.resolve(null)).then(function (meta) {
            var n = meta ? meta.files.length + (meta.text ? 1 : 0) : 0, over = meta && meta.over && meta.over.length ? " (너무 커서 못 받은 것: " + meta.over.join(", ") + ")" : "";
            if (!meta || Date.now() - (+meta.t || 0) > 10 * 60 * 1000 || !n) { shareNote("공유한 파일을 받지 못했습니다" + over + ". 다시 공유하거나 [📎 첨부]로 넣어 주세요."); go("reply"); return drop(); }
            if (!sb || !sess) { shareNote("공유한 파일 " + n + "개는 로그인한 뒤에만 넣을 수 있어 넣지 않고 지웠습니다. [장부] 화면에서 로그인한 뒤 다시 공유해 주세요."); go("reply"); toast("로그인한 뒤에 공유해 주세요"); return drop(); }
            return Promise.all(meta.files.map(function (f) { var k = key("f" + f.i); return k ? c.match(k).then(function (r) { return r.blob(); }).then(function (b) { return new File([b], f.name, { type: f.type || b.type || "" }); }) : null; })).then(function (fs) {
              fs = fs.filter(Boolean);
              if (meta.text) fs.push(new File([meta.text], "공유한 글.txt", { type: "text/plain" }));
              shareNote("공유로 받은 " + fs.length + "개를 첨부에 넣었습니다" + over + ". 질문 칸을 비우면 대화의 마지막 손님 말에 답합니다.");
              go("reply");
              return Promise.resolve(addAttach(fs, true)).then(drop, drop);
            });
          });
        });
      });
    }).catch(function (e) { shareNote("공유한 파일을 넣지 못했습니다(" + (e && e.message || e) + "). [📎 첨부]로 넣어 주세요."); go("reply"); return drop(); });
  }
  function attList() {
    var A = REPLY.att, h = '<div data-key="ratt" style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#F6F7F9">' +
      '<div class="row" style="flex-wrap:wrap;gap:6px;align-items:center"><button class="btn sm" id="rattAdd"' + (ATT.busy ? " disabled" : "") + '>📎 첨부</button><span class="note">카톡 대화 TXT·CSV · 캡처(' + ATT.img + '장까지) · PDF(' + ATT.pdfPages + '쪽까지)</span></div>' +
      '<input type="file" id="rfile" multiple accept=".txt,.csv,text/plain,text/csv,image/*,.pdf,application/pdf" style="display:none">';
    if (A.length) h += '<ul style="margin:6px 0 0;padding:0;list-style:none;font-size:14px">' + A.map(function (x, i) {
      var d = x.kind === "chat" ? "💬 <b>대화 " + (/\.csv$/i.test(x.name) ? "CSV" : "TXT") + "</b> " + esc(x.name) + ' <span class="note">· ' + (x.info.kakao ? "메시지 약 " + num(x.info.n) + "개" + (x.info.last ? " · 마지막 " + esc((x.info.last.day ? x.info.last.day.slice(5).replace("-", "/") + " " : "") + x.info.last.name) : "") : "글자 그대로 보냄(누가 말했는지는 AI 가 봄)") + " · " + (x.big || x.drop ? "" : "전체 ") + num(chatOf(x, ATT.chat).length) + "자" + (x.masked ? " · 가린 곳 " + x.masked + "군데" : "") + "</span>" + (x.big || x.drop ? '<div class="note" style="color:#B42318">대화가 길어 앞부분을 덜어 냈습니다 — 최근 ' + num(ATT.chat) + "자만 보냅니다(맨 위 머리 줄은 남김)</div>" : "")
        : x.kind === "pdf" ? "📄 <b>PDF</b> " + esc(x.name) + ' <span class="note">· ' + (x.pages ? x.pages + "쪽" : "쪽 수 모름") + " · " + mb(x.bytes) + "</span>"
          : "🖼 <b>캡처</b> " + esc(x.name) + ' <span class="note">· ' + esc(x.size) + " → " + esc(x.out) + (x.parts.length > 1 ? " (" + x.parts.length + "조각)" : "") + " · " + mb(x.bytes) + "</span>";
      return '<li style="display:flex;gap:6px;align-items:flex-start;padding:4px 0;border-top:1px solid #E6E8EC"><span style="flex:1;min-width:0;word-break:break-all">' + d + '</span><button class="btn sm ghost" data-rattdel="' + i + '" aria-label="첨부 빼기">✕</button></li>';
    }).join("") + "</ul>";
    var sk = ATT.skip || [];
    if (REPLY.share) h += '<p class="note" id="rshare" style="margin:6px 0 0;padding:6px 8px;border-radius:8px;background:#EAF2FF;color:#1F3A5F">📲 ' + esc(REPLY.share) + "</p>";
    h += '<p class="note" id="rattMsg" style="margin:6px 0 0">' + (ATT.busy ? "첨부 읽는 중… " : "") + (A.length ? "합계 " + mb(attBytes()) + " / 8MB · " : "") +
      (A.length ? "첨부는 이 화면에만 두고 저장하지 않습니다. 긴 대화는 건당 AI 사용료가 0.1~0.3달러쯤 듭니다. 대화 속 전화·이메일·여권번호는 가려서 보냅니다. 캡처·PDF 속 글자는 가리지 못해, AI가 답장에 다시 쓰지 않게 했습니다." : "질문이 길거나 대화가 이어지면 카톡 대화 내보내기(TXT·CSV)·캡처를 넣으세요. 대화는 전체를 보내니 형식은 맞추지 않아도 됩니다. 질문 칸을 비우면 대화의 마지막 손님 말에 답합니다.") + "</p>" +
      (sk.length ? '<p class="note" style="margin:4px 0 0;color:#B42318">넣지 못한 것: ' + sk.map(esc).join(" / ") + "</p>" : "") + "</div>";
    return h;
  }
  function viewReply() {
    var R = REPLY, j = R.res, r = j && j.result, u = j && j.usage, mo = j && j.month, rate = +state.fx || S.usdRate;
    var h = '<div class="card"><h2 style="margin:0 0 6px">AI 답장 초안</h2>' +
      '<p class="note" style="margin:0 0 8px">손님 메시지를 붙여 넣으면 손님이 쓴 언어로 답장 초안을 만듭니다. <b>자동으로 보내지 않습니다 — 보내기 전에 꼭 읽고 고쳐 주세요.</b></p>' +
      '<textarea id="rmsg" style="min-height:160px" placeholder="손님이 보낸 메시지를 그대로 붙여 넣으세요 — 카톡이든 에어비앤비·아고다든, 어느 언어든(이어지는 대화면 마지막 몇 개). 대화 TXT·캡처를 첨부했으면 비워 둬도 됩니다 — 마지막 손님 말에 답합니다."></textarea>' +
      attList() +
      '<div id="rdest" data-key="rdest" style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#F6F7F9">' + destChips(draftGet("rmsg")) + "</div>" +
      '<label for="rnote" style="margin-top:8px">메모(선택) — 답장에 꼭 넣을 내용·방향</label><textarea id="rnote" style="min-height:64px" placeholder="예: 12/20 솔타나 객실 있음 · 호핑은 내일 확인해서 안내"></textarea>' +
      '<div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="btn gold" id="doReply"' + (R.busy ? " disabled" : "") + ">" + (R.busy ? "만드는 중…" : "답장 초안 만들기") + '</button><button class="btn sm ghost" id="replyClear">비우기</button></div>' +
      '<p class="note" id="rMsg" style="margin:6px 0 0">' + esc(R.msg || "로그인한 뒤에 쓸 수 있고, 건당 약 0.03~0.08달러의 AI 사용료가 듭니다(10~20초). 금액은 필보드 판매가만 쓰고, 모르는 것은 '확인해서 안내'로 씁니다.") + "</p></div>";
    if (!r) return h;
    var checks = (r.checks || []).filter(function (x) { return String(x || "").trim(); });
    h += '<div class="card" data-key="rres" style="margin-top:12px">' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px"><span class="badge" style="background:#1F3A5F;color:#fff">보낼 곳: ' + esc(DEST_NAME[j.dest] || "-") + (j.dest_auto ? " (자동)" : "") + '</span>' + (r.phase ? '<span class="badge">' + esc(r.phase) + "</span>" : "") + '<span class="badge">상담 단계: ' + esc(r.stage || "-") + '</span><span class="badge">상품: ' + esc(r.product || "-") + '</span><span class="badge">언어: ' + esc(r.lang || "-") + "</span>" + (j.att_note ? '<span class="badge">첨부: ' + esc(j.att_note) + "</span>" : "") +
        '<span class="badge' + (r.ledger_match ? " ok" : "") + '">장부: ' + (r.ledger_match ? esc(r.ledger_match) : j.ledger_n ? "후보 " + j.ledger_n + "건 — 같은 손님인지 애매" : "맞는 예약 못 찾음") + "</span></div>" +
      (r.dest_doubt ? '<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#FFF1F0;border:1.5px solid #E0A0A0;font-size:14px">보낼 곳 확인: ' + esc(r.dest_doubt) + ' <button class="btn sm" data-rredo="' + (j.dest === "ota" ? "kakao" : "ota") + '">' + DEST_NAME[j.dest === "ota" ? "kakao" : "ota"] + "용으로 다시 만들기</button></div>" : "") +
      '<div class="out"><div class="hd"><b>답장 초안' + (r.reply0 != null && r.reply !== r.reply0 ? ' <span class="badge">손으로 고침</span>' : "") + "</b><span>" + (r.reply0 != null && r.reply !== r.reply0 ? '<button class="btn sm ghost" id="replyReset">원래대로</button> ' : "") + '<button class="btn sm gold" id="replyCopy">복사</button></span></div>' +
      '<textarea id="rout" rows="' + Math.min(22, Math.max(6, String(r.reply || "").split("\n").length + 1)) + '">' + esc(r.reply || "") + "</textarea></div>" +
      (r.reply_ko && String(r.reply_ko).trim() ? '<details data-key="rko" style="margin-top:8px"><summary class="note"><b>한국어 뜻 보기</b></summary><div class="pre note" style="margin-top:6px">' + esc(r.reply_ko) + "</div></details>" : "") +
      '<div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:#FFF8E6;border:1.5px solid var(--gold2)"><b style="font-size:14px">보내기 전에 확인할 점</b>' +
      (checks.length ? '<ul style="margin:6px 0 0;padding-left:20px;font-size:14px">' + checks.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : '<p class="note" style="margin:4px 0 0">따로 짚은 것은 없습니다. 그래도 날짜·금액·이름은 한 번 읽고 보내 주세요.</p>') + "</div>" +
      '<div class="row" style="margin-top:10px;flex-wrap:wrap;gap:6px"><button class="btn sm" id="replyQuote">이 내용으로 견적 담기</button><button class="btn sm ghost" data-rredo="' + (j.dest === "ota" ? "kakao" : "ota") + '">' + DEST_NAME[j.dest === "ota" ? "kakao" : "ota"] + '용으로 다시 만들기</button></div>' +
      '<p class="note" id="rqMsg" style="margin:4px 0 0">' + ((r.shops || []).length ? "견적에 담을 것: " + esc(r.shops.join(", ")) + " — 누르면 견적 탭에 담고 손님 메시지에서 날짜·인원을 읽어 채웁니다(AI 한 번 더, 약 0.01달러)." : "견적 담기를 누르면 손님 메시지에서 업체·날짜·인원을 읽어 견적 탭에 채웁니다.") + "</p>" +
      (u ? '<p class="note" style="margin:8px 0 0">사용량: 이번 건 ' + Number(u.usd || 0).toFixed(3) + "달러(약 " + num(Math.round((u.usd || 0) * rate)) + "원) · 입력 " + num((u.input || 0) + (u.cache_write || 0) + (u.cache_read || 0)) + " · 출력 " + num(u.output) + " 토큰" + (u.ms ? " · " + (u.ms / 1000).toFixed(1) + "초" : "") +
        (mo ? " · 이번 달 답장 " + num(mo.n) + "건 합계 " + Number(mo.usd || 0).toFixed(2) + "달러(약 " + num(Math.round((mo.usd || 0) * rate)) + "원)" : "") + (j.kb && j.kb.made ? " · 지식 기준 " + esc(String(j.kb.made).slice(0, 10)) : "") + "</p>" : "") +
      "</div>";
    return h;
  }
  /* 12-24 '각종현황' 묶음(원장 261224-184·196): 윗줄 메뉴 하나에 예약현황·홍보현황·N잡현황. 마지막에 본 현황 이름만 기기에 남긴다(자료는 남기지 않음).
     숫자 = 사장님이 하실 일: 예약현황 '놓치면 안 되는 것' + 홍보현황 '정할 것' 답 전 + N잡현황 제안 답 전. 각 화면의 urgent() 가 센다. */
  var HUB = [["guest", "예약현황"], ["promo", "홍보현황"], ["njob", "N잡현황"]];
  function isHub(v) { return HUB.some(function (x) { return x[0] === v; }); }
  function hubLast() { var v = store.get("hub", "guest"); return isHub(v) ? v : "guest"; }
  function hubMod(v) { return v === "guest" ? window.PBG : v === "promo" ? window.PBP : window.PBN; }
  function hubNum(v) { var m = hubMod(v); return sync.user && m && m.urgent ? m.urgent() : 0; }
  function hubBar() { return '<div class="hubbar" data-key="hubbar">' + HUB.map(function (x) { return '<button data-view="' + x[0] + '"' + (state.view === x[0] ? ' class="on" aria-current="page"' : "") + ">" + x[1] + '<i class="hubn" data-hubn="' + x[0] + '"></i></button>'; }).join("") + "</div>"; }
  function badge() {
    var sum = 0, put = function (el, n) { if (!el) return; el.textContent = n ? (n > 99 ? "99+" : n) : ""; el.hidden = !n; };
    HUB.forEach(function (x) { var n = hubNum(x[0]); sum += n; put(document.querySelector('[data-hubn="' + x[0] + '"]'), n); });
    put($("#hubN"), sum);
  }
  /* 로그인한 기기는 현황 화면을 열기 전에도 숫자가 보이게 한 번씩 차례로 받아 둔다(메모리에만). 로그아웃하면 바로 비운다 */
  function hubWarm() {
    var mods = HUB.map(function (x) { return hubMod(x[0]); }).filter(Boolean);
    if (!sync.user) { mods.forEach(function (m) { m.clear(); }); hubWarm.on = false; return; }
    if (hubWarm.on || mods.length < HUB.length) return;
    hubWarm.on = true;
    setTimeout(function () { mods.reduce(function (p, m) { return p.then(function () { return sync.user ? m.warm() : null; }); }, Promise.resolve()); }, 2000);
  }
  var VIEWS = { philco: viewPhilco, paste: viewPaste, shop: viewShop, quote: viewQuote, ledger: viewLedger, stay: viewStay, lib: viewLib, home: viewHome, reply: viewReply, guest: function () { return window.PBG ? window.PBG.view() : '<div class="empty">예약현황을 불러오는 중…</div>'; }, promo: function () { return window.PBP ? window.PBP.view() : '<div class="empty">홍보현황을 불러오는 중…</div>'; }, njob: function () { return window.PBN ? window.PBN.view() : '<div class="empty">N잡현황을 불러오는 중…</div>'; } }; // 예약현황(손님 현황판)은 guests.js 가 그린다(12-14, 원장 261214-76~79)
  /* 붙여넣은 손님 글은 화면을 다시 그려도 지워지지 않게 따로 간직한다(이 탭을 닫을 때까지) */
  var DRAFT_IDS = ["paste", "spaste", "upaste", "rmsg", "rnote"], DRAFT = {};
  function draftGet(id) { try { var v = sessionStorage.getItem("pb_draft_" + id); if (v != null) return v; } catch (e) { } return DRAFT[id] || ""; }
  document.addEventListener("input", function (ev) { var id = ev.target && ev.target.id; if (DRAFT_IDS.indexOf(id) < 0) return; DRAFT[id] = ev.target.value; try { sessionStorage.setItem("pb_draft_" + id, ev.target.value); } catch (e) { } if (id === "rmsg") { var rd = $("#rdest"); if (rd) rd.innerHTML = destChips(ev.target.value); } });
  /* 화면 다시 그리기 — 통째로 갈아 끼우지 않고 바뀐 부분만 고친다(감사 PB-A-09·B-01·C-05).
     통째로 갈면 칸을 치고 바로 [복사]·[장부에 저장]·다음 칸을 누를 때 누른 버튼·칸이 사라져 입력이 없어지고 폰 키보드가 닫혔다.
     data-key(또는 id)가 같은 것끼리 맞춰 고치고, 지금 입력 중인 칸의 글자는 건드리지 않는다. */
  function keyOf(n) { return n.nodeType === 1 ? (n.getAttribute("data-key") || n.id || "") : ""; }
  function sig(n) { return n.nodeType === 1 ? n.nodeName + "." + (n.getAttribute("class") || "").split(" ")[0] : "#" + n.nodeType; }
  function morphNode(f, t) {
    if (f.nodeType !== 1) { if (f.nodeValue !== t.nodeValue) f.nodeValue = t.nodeValue; return; }
    var i, at;
    for (i = f.attributes.length - 1; i >= 0; i--) { at = f.attributes[i].name; if (!t.hasAttribute(at) && !(at === "open" && f.nodeName === "DETAILS")) f.removeAttribute(at); }
    for (i = 0; i < t.attributes.length; i++) { at = t.attributes[i]; if (f.getAttribute(at.name) !== at.value) f.setAttribute(at.name, at.value); }
    var tag = f.nodeName, act = f === document.activeElement;
    if (tag === "TEXTAREA") { if (!act && f.value !== t.value) f.value = t.value; return; }
    morphChildren(f, t);
    if (tag === "INPUT") { if (f.type === "checkbox" || f.type === "radio") f.checked = t.checked; else if (!act && f.value !== t.value) f.value = t.value; }
    if (tag === "SELECT" && f.value !== t.value) f.value = t.value;
  }
  function morphChildren(from, to) {
    var keys = {}, c, f, t, tn, k, m, fn;
    for (c = to.firstChild; c; c = c.nextSibling) if (keyOf(c)) keys[keyOf(c)] = 1;
    f = from.firstChild; t = to.firstChild;
    while (t) {
      tn = t.nextSibling; k = keyOf(t);
      while (f && keyOf(f) && !keys[keyOf(f)]) { fn = f.nextSibling; from.removeChild(f); f = fn; } // 없어진 칸
      if (k) { m = f; while (m && keyOf(m) !== k) m = m.nextSibling; if (m && m.nodeName === t.nodeName) { if (m !== f) from.insertBefore(m, f); else f = f.nextSibling; morphNode(m, t); } else from.insertBefore(t, f); }
      else if (f && !keyOf(f) && sig(f) === sig(t)) { fn = f.nextSibling; morphNode(f, t); f = fn; }
      else if (f && !keyOf(f) && f.nextSibling && !keyOf(f.nextSibling) && sig(f.nextSibling) === sig(t) && !(tn && sig(tn) === sig(f))) { fn = f.nextSibling; from.removeChild(f); f = fn; continue; } // 하나 빠짐
      else if (f && !keyOf(f) && tn && sig(tn) === sig(f)) from.insertBefore(t, f); // 하나 끼어듦
      else if (f && !keyOf(f) && f.nodeName === t.nodeName) { fn = f.nextSibling; morphNode(f, t); f = fn; }
      else if (f && !keyOf(f)) { fn = f.nextSibling; from.replaceChild(t, f); f = fn; }
      else from.insertBefore(t, f);
      t = tn;
    }
    while (f) { fn = f.nextSibling; from.removeChild(f); f = fn; }
  }
  function render() {
    var app = $("#app"), html = (isHub(state.view) ? hubBar() : "") + (VIEWS[state.view] || viewHome)(), vk = state.view + "|" + (state.view === "shop" ? state.shopId : state.view === "stay" ? state.stay.tab : "");
    if (render.vk !== vk || !app.firstChild) app.innerHTML = html; else { var tmp = document.createElement("div"); tmp.innerHTML = html; morphChildren(app, tmp); }
    render.vk = vk;
    DRAFT_IDS.forEach(function (id) { var el = $("#" + id), v = draftGet(id); if (el && v) { if (el !== document.activeElement) el.value = v; var dt = el.closest("details"); if (dt) dt.open = true; } });
    $("#cartCount").textContent = state.cart.length;
    document.querySelectorAll(".top nav button").forEach(function (b) { b.classList.toggle("on", b.dataset.view === state.view || (state.view === "shop" && b.dataset.view === "home") || (b.dataset.view === "hub" && isHub(state.view))); });
    hubWarm(); badge();
  }
  function rerenderKeep(id) { var el = $("#" + id), pos = el ? el.selectionStart : 0; render(); el = $("#" + id); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) { } } }
  function refreshQuote(keepFocus) { save(); if (!keepFocus) render(); }
  function draftClear(ids) { ids.forEach(function (id) { DRAFT[id] = ""; try { sessionStorage.removeItem("pb_draft_" + id); } catch (e) { } var el = $("#" + id); if (el) el.value = ""; }); }
  function loadHotel(idx) {
    var r = state.stay.resort, h = idx === "" ? null : H.hotels[+idx]; r.hotel = idx; r.hotelName = h ? h.name : ""; r.picks = []; r.margin = "";
    if (h) { r.name = h.name; r.cur = h.rooms[0].cur; }
  }

  /* ---------- 이벤트 ---------- */
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("button"); if (!t) return; var d = t.dataset;
    if (t.id === "goHome") return go("home");
    if (t.id === "toggleNet") { state.showNet = !state.showNet; return render(); }
    if (d.view) return go(d.view);
    if (d.cat) { state.cat = d.cat; return render(); }
    if (d.libfold != null) { state.libOpen[d.libfold] = !state.libOpen[d.libfold]; return render(); }
    if (t.id === "addPick") { var rs = $("#roomSel"), pk = state.stay.resort.picks, ex = pk.filter(function (x) { return x.type === rs.value; })[0]; if (ex) ex.rooms = +$("#roomQty").value; else pk.push({ type: rs.value, rooms: +$("#roomQty").value }); save(); return render(); }
    if (t.id === "fxAuto") { state.fxInfo.manual = false; if (state.fxInfo.mid) state.fx = Math.ceil(state.fxInfo.mid * (1 + S.usdSpread)); save(); render(); return fxFetch(true); }
    if (d.madd != null) { state.cart[+d.madd].q[$("#msel" + d.madd).value] = +$("#mqty" + d.madd).value; return refreshQuote(); }
    if (d.rdadd != null) { var ge = state.cart[+d.rdadd]; golfNorm(ge); var gl = ge.rounds[ge.rounds.length - 1] || {}; ge.rounds.push({ date: "", course: "", pax: gl.pax || "", time: "" }); return refreshQuote(); } // 골프 라운드 추가 — 인원만 앞 라운드와 같게(원장 261125-70)
    if (d.rddel != null) { var gp = d.rddel.split("."), gd = state.cart[+gp[0]]; gd.rounds.splice(+gp[1], 1); golfNorm(gd); return refreshQuote(); }
    if (d.pdel != null) { state.stay.resort.picks.splice(+d.pdel, 1); save(); return render(); }
    if (t.id === "saveStay" || t.id === "saveStayNew") {
      /* 'sb'(동기화 서버) 이름을 가리지 않게 sbk 로 쓴다 — 예전엔 이 줄 때문에 [AI로 읽기]가 로그인해도 '로그인한 뒤에'만 떴다(감사 PB-D-09) */
      var sbk = Stay.booking(), tab = state.stay.tab, sres0 = tab === "resort" ? Stay.resort() : null, sob = t.id === "saveStay" ? openBk(state.stayOpenId) : null; if (sob && sob.stayTab !== tab) sob = null;
      if (sob && (sob.name || "") !== (state.stay.cust.name || "") && !confirm("불러온 기록은 '" + (sob.name || "이름 없음") + "' 손님인데 지금 성함은 '" + (state.stay.cust.name || "없음") + "'입니다. 그 기록을 이 내용으로 바꿀까요?\n(다른 손님이면 [취소] 후 [새 기록으로 저장]을 누르세요)")) return;
      var srec = { kind: "stay", stayTab: tab, staySnap: clone(state.stay[tab]), name: state.stay.cust.name, cust: clone(state.stay.cust), cart: [], checks: sres0 ? sres0.checks.concat(sres0.hardWarn) : [], shops: [sbk.label], firstDate: sbk.date || "", lastDate: sbk.date ? addDays(sbk.date, sbk.nights) : "", payNow: 0, payText: sbk.payText, profitKrw: 0, profitPhp: sbk.profitPhp, profitUsd: sbk.profitUsd, own: !!sbk.own, edited: pickEdited(function (k) { return isStayOut(k) && k.indexOf(tab === "sol" ? "sol_" : "stay_" + tab) === 0; }) };
      if (sob) { if (JSON.stringify(sob.checks || []) !== JSON.stringify(srec.checks)) srec.checkDone = false; setF(sob, srec); }
      else { var sid = "b" + Date.now(); state.bookings.push(Object.assign({ u: Date.now(), id: sid, created: today(), status: "견적", checkDone: false }, srec)); state.stayOpenId = sid; }
      save(); syncSoon(); render(); return toast(sob ? "불러온 기록을 고쳐 저장했습니다" : "장부에 저장했습니다");
    }
    if (t.id === "solToViv") { // 솔타나 → 비비안 같은 조건(원장 261126-21 ⑥)
      var vpl = solToVivPlan(); if (!vpl) return toast("룸온리는 비비안에 없어 넘길 수 없습니다");
      var vs = state.stay.viv, ss = state.stay.sol, vHas = vs.checkin || vs.outDate || vs.flight || vs.pax || vs.ename || vs.note;
      if (vHas && !confirm("비비안 탭에 이미 적힌 내용이 있습니다. 솔타나 칸 내용으로 바꿀까요?")) return;
      state.stay.viv = Object.assign(clone(stayDefault.viv), { key: vpl.key, checkin: vpl.checkin, outDate: vpl.outDate, rooms: vpl.rooms, adults: vpl.adults, kids: vpl.kids, flight: ss.flight || "", pax: ss.pax || "", ename: ss.ename || "", note: ss.note || "" });
      clearEdited(function (k) { return /^stay_viv/.test(k); }); // 손으로 고친 비비안 안내글은 새 조건으로 다시 만든다
      vivFromSol = vpl; state.stay.tab = "viv"; save(); render(); window.scrollTo(0, 0); return toast("비비안 탭으로 옮겼습니다 — 위 안내를 확인하세요");
    }
    if (t.id === "newStay") {
      if (!confirm("숙소 견적 칸(세 탭 모두)과 붙여넣은 글을 비우고 새 손님 견적을 시작할까요? 장부에 저장한 기록은 그대로 남습니다.")) return;
      vivFromSol = null;
      var keepTab = state.stay.tab; state.stay = clone(stayDefault); state.stay.tab = keepTab; state.stayOpenId = ""; clearEdited(isStayOut); draftClear(["spaste"]);
      var smsg = $("#saiMsg"); if (smsg) smsg.textContent = ""; save(); render(); window.scrollTo(0, 0); return;
    }
    if (d.ledst) { state.led.status = d.ledst; return render(); }
    if (d.svt) { state.stay.vtab = d.svt; save(); return render(); } // 풀빌라 ①~④ 글 탭(원장 261130-45)
    if (d.stab) { if (d.stab !== "viv") vivFromSol = null; state.stay.tab = d.stab; save(); return render(); }
    if (d.shop) return go("shop", d.shop);
    if (d.cart) return toggleCart(d.cart);
    if (d.tab) { state.tab = d.tab; return render(); }
    if (/^stay_villa(_done|_vendor)?$/.test(d.copy || "") && state.stay.tab === "villa") { var gvw = Stay.villaWarns().filter(function (w) { return w.hard; }).map(function (w) { return w.t; }); if (gvw.length && !confirm("확인할 것이 있습니다:\n" + gvw.join("\n") + "\n\n그대로 복사할까요?")) return; }
    if (d.copy === "sol_quote" && state.stay.tab === "sol") { var gs = Stay.sol(); if (gs.lock.length) return toast("복사를 막았습니다 — 빨간 칸(엑스트라베드 수)을 먼저 고치세요"); }
    if (d.copy === "stay_viv_quote" && state.stay.tab === "viv") { var gw = Stay.viv(); if (gw.lock.length) return toast("복사를 막았습니다 — 빨간 칸(이용 불가일·날짜·인원)을 먼저 고치세요"); }
    if (d.copy === "stay_resort" && state.stay.tab === "resort") { var gc = Stay.resort(); if (gc.lock.length) return toast("복사를 막았습니다 — 빨간 칸을 먼저 고치세요"); if (gc.needOk && !gc.okDone) return toast("먼저 아래 ‘확인했습니다’ 칸을 체크하세요 (서차지·갈라·추가금)"); }
    if (d.copy) {
      render(); // 방금 친 칸까지 반영된 글로 맞춘 뒤 복사한다
      var cid = d.copy;
      if (cid === "quote" || cid === "done" || cid.indexOf("vendor_") === 0) {
        var emp = emptyEntries(), vsh = cid.indexOf("vendor_") === 0 ? shopById(cid.slice(7)) : null;
        if (vsh ? emp.indexOf(vsh.name) >= 0 : emp.length === state.cart.length) return toast("인원·수량이 0인 견적입니다 — 메뉴·인원을 먼저 고르세요");
        if (!vsh && emp.length && !confirm("인원·수량이 0인 업체가 있습니다: " + emp.join(", ") + "\n그대로 복사할까요?")) return;
        var hw = hardWarns(vsh); // 업체 규칙 경고(1인 불가·휴무일·주말 요금·할인 시간 밖·픽업 불가 등) — 감사 P4
        if (hw.length && !confirm("이 견적에 확인할 것이 있습니다:\n- " + hw.join("\n- ") + "\n\n그대로 복사할까요?")) return;
      }
      if (outStale(cid) && !confirm("이 글은 손으로 고친 뒤에 금액·인원·날짜 등 계산이 바뀌었습니다.\n고친 글(예전 계산) 그대로 복사할까요?\n\n새 계산으로 다시 만들려면 [취소] 후 [원래대로]를 누르세요.")) return;
      var ta = $('[data-out="' + cid + '"]'); return copy(ta ? ta.value : "");
    }
    if (d.copytext != null) return copy(d.copytext);
    if (d.weekfix != null) { // 골프: 날짜에 맞게 주중↔주말 상품 칸의 인원을 옮긴다
      var we0 = state.cart[+d.weekfix], ws = we0 && shopById(we0.shopId), wr = we0 && Calc.entry(we0), from = wr && wr.weekFix === "we" ? "wd" : "we", to = from === "wd" ? "we" : "wd";
      if (!wr || !wr.weekFix) return;
      Object.keys(we0.q).forEach(function (k) { var tk = k.replace(new RegExp(from + "$"), to); if (tk === k || !we0.q[k] || !ws.items.some(function (it) { return it.key === tk; })) return; we0.q[tk] = Number(we0.q[tk] || 0) + Number(we0.q[k]); we0.q[k] = 0; });
      save(); toast(to === "we" ? "주말 요금 상품으로 바꿨습니다" : "주중 요금 상품으로 바꿨습니다"); return render();
    }
    if (d.reset) { delete state.edited[d.reset]; delete state.editedBase[d.reset]; save(); return render(); }
    if (t.id === "addRow") { state.stay.resort.rows.push({ type: "", tmj: "", rooms: 1 }); save(); return render(); }
    if (d.rdel != null) { state.stay.resort.rows.splice(+d.rdel, 1); save(); return render(); }
    if (t.id === "doUniParse") {
      if (!PRIV.ok) { var um0 = $("#uMsg"); if (um0) um0.textContent = "먼저 [장부] 화면에서 로그인해 주세요(숙소 요금·넷가가 열려야 읽을 수 있습니다)."; return; }
      var ur = parseUnified($("#upaste").value), um = $("#uMsg");
      var line = "숙소 " + ur.stay + "개 · 업체 " + ur.shops + "개 항목을 읽었습니다" + (ur.added.length ? " (견적에 담은 업체: " + ur.added.join(", ") + ")" : "");
      save(); toast(ur.stay + ur.shops ? line : "읽을 수 있는 항목이 없습니다");
      if (um) um.textContent = (ur.stay + ur.shops ? line + ". [숙소]·[견적] 화면에서 확인하세요." : "읽을 수 있는 항목이 없습니다. 양식(숙소/체크인…, ■ 업체이름)을 확인하거나 [AI로 읽기]를 써 보세요.") + (ur.notes.length ? " 확인 필요: " + ur.notes.join(" / ") : "");
      return;
    }
    if (t.id === "doUniAi") {
      var utx = $("#upaste").value, uam = function (m) { var el = $("#uMsg"); if (el) el.textContent = m; };
      if (!utx.trim()) return uam("손님 글을 먼저 붙여넣어 주세요.");
      if (!sb || !sess) return uam("AI로 읽기는 로그인한 뒤에 쓸 수 있습니다. [장부] 화면에서 로그인해 주세요.");
      uam("AI가 읽는 중… (10~40초)");
      aiFill(utx, []).then(function (msg) { toast("AI가 읽었습니다"); uam(msg); }).catch(function (e) { uam("AI 읽기 실패: " + koErr(e.message || String(e))); });
      return;
    }
    if (t.id === "doStayParse") {
      var sr = parseStayPaste($("#spaste").value); save(); render(); toast(sr.n ? sr.n + "개 항목을 읽었습니다" : "읽을 수 있는 항목이 없습니다");
      if (sr.notes.length) { var el2 = $("#saiMsg"); if (el2) el2.textContent = "확인 필요: " + sr.notes.join(" / "); }
      return;
    }
    if (t.id === "doStayAi") {
      var stx = $("#spaste").value, sam = function (m) { var el = $("#saiMsg"); if (el) el.textContent = m; };
      if (!stx.trim()) return sam("손님 글을 먼저 붙여넣어 주세요.");
      if (!sb || !sess) return sam("AI로 읽기는 로그인한 뒤에 쓸 수 있습니다. [장부] 화면에서 로그인해 주세요.");
      sam("AI가 읽는 중… (10~40초)");
      fresh().then(function () { return api("/functions/v1/pb-parse", { method: "POST", auth: true, timeout: 90000, body: { text: stx, mode: "stay", today: today() } }); }).then(function (j) {
        var rr = j && j.result; if (!rr) throw new Error((j && j.error) || "결과가 비어 있습니다.");
        var sr2 = applyStayParsed(rr); save(); render(); toast("AI가 " + sr2.n + "개 항목을 채웠습니다");
        var el3 = $("#saiMsg"); if (el3) el3.textContent = "AI가 " + sr2.n + "개 항목을 채웠습니다. 날짜·인원·객실·금액을 꼭 한 번 확인하세요." + (sr2.notes.length ? " 확인 필요: " + sr2.notes.join(" / ") : "") + (j.usage ? " (사용량: 입력 " + num(j.usage.input) + " · 출력 " + num(j.usage.output) + " 토큰)" : "");
      }).catch(function (e) { sam("AI 읽기 실패: " + koErr(e.message || String(e))); });
      return;
    }
    /* AI 답장 초안 — 손님 종류 탭·만들기·복사·원래대로·비우기 */
    if (d.rdest) { REPLY.dest = d.rdest === "auto" ? null : d.rdest; try { if (REPLY.dest) sessionStorage.setItem("pb_reply_dest", REPLY.dest); else sessionStorage.removeItem("pb_reply_dest"); } catch (e) { } return render(); }
    if (d.rredo) { REPLY.dest = d.rredo; try { sessionStorage.setItem("pb_reply_dest", REPLY.dest); } catch (e) { } render(); var rb = $("#doReply"); if (rb) rb.click(); return; }
    if (t.id === "replyQuote") {
      var qr = REPLY.res && REPLY.res.result, qtx = (($("#rmsg") || {}).value || "") + ((($("#rnote") || {}).value || "").trim() ? "\n" + $("#rnote").value : ""), qm = function (m) { var el = $("#rqMsg"); if (el) el.textContent = m; };
      if (!qr) return;
      if (!(($("#rmsg") || {}).value || "").trim()) { var qch = attPayload().chat; if (qch) qtx = chatTail(qch, 6000) + "\n" + qtx; } // 질문 칸이 비면 첨부한 대화의 최근 부분으로(pb-parse 는 8,000자까지)
      if (!qtx.trim()) return qm("손님 메시지가 비어 있습니다 — 메시지를 다시 붙여 넣거나 대화 TXT 를 첨부해 주세요.");
      if (!sb || !sess) return qm("견적 담기는 로그인한 뒤에 쓸 수 있습니다. [장부] 화면에서 로그인해 주세요.");
      qm("견적에 담는 중… AI가 날짜·인원을 읽습니다(10~40초)");
      aiFill(qtx, shopsFromNames(qr.shops)).then(function (msg) { toast("견적에 담았습니다"); qm(msg); }).catch(function (e) { qm("견적 담기 실패: " + koErr(e.message || String(e))); });
      return;
    }
    if (t.id === "doReply") {
      if (REPLY.busy) return;
      if (ATT.busy) return replyMsg("첨부를 읽는 중입니다 — 끝나면 다시 눌러 주세요.");
      var rtx = $("#rmsg").value, rnt = $("#rnote").value, rdd = replyDest(rtx), ap = attPayload(), rled = ledgerCands(rtx + "\n" + rnt + (ap.chat ? "\n" + ap.chat : ""));
      if (!rtx.trim() && !REPLY.att.length) return replyMsg("손님 메시지를 붙여 넣거나 [📎 첨부]로 대화 TXT·캡처를 넣어 주세요.");
      if (rtx.length > 6000) return replyMsg("질문 칸이 너무 깁니다(6,000자까지). 긴 대화는 [📎 첨부]로 대화 TXT 를 넣고, 질문 칸에는 답할 메시지만 남겨 주세요.");
      if (!sb || !sess) return replyMsg("AI 답장은 로그인한 뒤에 쓸 수 있습니다. [장부] 화면에서 로그인해 주세요.");
      var rbody = { text: rtx, note: rnt, dest: rdd.dest, today: today(), ledger: rled };
      if (ap.chat) rbody.chat = ap.chat; if (ap.images.length) rbody.images = ap.images; if (ap.pdfs.length) rbody.pdfs = ap.pdfs;
      var withAtt = !!REPLY.att.length;
      REPLY.busy = true; REPLY.msg = "AI가 답장을 쓰는 중… (" + (withAtt ? "첨부가 있어 20~60초" : "10~30초") + ")"; render();
      fresh().then(function () { return api("/functions/v1/pb-reply", { method: "POST", auth: true, timeout: withAtt ? 140000 : 90000, body: rbody }); }).then(function (j) {
        if (!j || !j.result || typeof j.result.reply !== "string") throw new Error((j && j.error) || "결과가 비어 있습니다.");
        j.dest = j.dest || rdd.dest; j.dest_auto = rdd.auto; j.ledger_n = rled.length; j.att_note = withAtt ? [ap.chat ? "대화 TXT " + num(ap.chat.length) + "자" : "", ap.shots ? "캡처 " + ap.shots + "장" : "", ap.pdfs.length ? "PDF " + ap.pdfs.length + "개" : ""].filter(Boolean).join(" · ") : ""; j.result.reply0 = j.result.reply; REPLY.res = j; REPLY.busy = false; replyKeep();
        REPLY.msg = "답장 초안을 만들었습니다. 아래 초안을 읽고 고친 뒤 [복사]해서 보내 주세요."; render(); toast("답장 초안을 만들었습니다");
        var rc = state.view === "reply" && $('[data-key="rres"]'); if (rc) window.scrollTo(0, rc.getBoundingClientRect().top + window.pageYOffset - 70);
      }).catch(function (e) { REPLY.busy = false; REPLY.msg = "AI 답장 실패: " + koErr(e.message || String(e)); render(); });
      return;
    }
    if (t.id === "rattAdd") { var rf = $("#rfile"); if (rf) rf.click(); return; }
    if (d.rattdel != null) { REPLY.att.splice(+d.rattdel, 1); ATT.skip = []; return render(); }
    if (t.id === "replyCopy") { var rout = $("#rout"); return copy(rout ? rout.value : ""); }
    if (t.id === "replyReset") { if (REPLY.res && REPLY.res.result && REPLY.res.result.reply0 != null) { REPLY.res.result.reply = REPLY.res.result.reply0; replyKeep(); } return render(); }
    if (t.id === "replyClear") {
      if ((($("#rmsg") || {}).value || REPLY.res || REPLY.att.length) && !confirm("붙여 넣은 메시지·메모·첨부와 만든 답장 초안을 비울까요?")) return;
      draftClear(["rmsg", "rnote"]); REPLY.att = []; ATT.skip = []; REPLY.share = ""; REPLY.res = null; REPLY.msg = ""; REPLY.dest = null; try { sessionStorage.removeItem("pb_reply_dest"); } catch (e) { } replyKeep(); return render();
    }
    if (t.id === "doParse") { var n = parsePaste($("#paste").value); refreshQuote(); return toast(n ? n + "개 항목을 읽었습니다" : "읽을 수 있는 항목이 없습니다"); }
    if (t.id === "doAi") {
      var txt = $("#paste").value, am = function (m) { var el = $("#aiMsg"); if (el) el.textContent = m; };
      if (!txt.trim()) return am("손님 글을 먼저 붙여넣어 주세요.");
      if (!sb || !sess) return am("AI로 읽기는 로그인한 뒤에 쓸 수 있습니다. [장부] 화면에서 로그인해 주세요.");
      am("AI가 읽는 중… (10~40초)");
      var shopsIn = aiShopsIn();
      fresh().then(function () { return api("/functions/v1/pb-parse", { method: "POST", auth: true, timeout: 90000, body: { text: txt, shops: shopsIn, today: today() } }); }).then(function (j) {
        var r = j && j.result, n = 0; if (!r) throw new Error((j && j.error) || "결과가 비어 있습니다.");
        if (r.name) { state.cust.name = r.name; n++; } if (r.contact) { state.cust.contact = r.contact; n++; }
        n += applyShopsParsed(r); // 통합 화면과 같은 함수(공항 인원 칸 포함 — 감사 P7)
        refreshQuote(); toast("AI가 " + n + "개 항목을 채웠습니다");
        am("AI가 " + n + "개 항목을 채웠습니다. 빈 칸과 금액을 한 번 확인해 주세요." + (j.usage ? " (사용량: 입력 " + num(j.usage.input) + " · 출력 " + num(j.usage.output) + " 토큰)" : ""));
      }).catch(function (e) { am("AI 읽기 실패: " + koErr(e.message || String(e))); });
      return;
    }
    if (t.id === "clearCart") {
      if (confirm("작성 중인 견적(담은 업체·손님 정보·손으로 고친 글·붙여넣은 글)을 비우고 새 견적을 시작할까요? 장부에 저장한 기록은 그대로 남습니다.")) {
        state.cart = []; state.cust = { name: "", contact: "" }; state.openId = ""; clearEdited(isQuoteOut); draftClear(["paste", "upaste"]); save(); go("home");
      } return;
    }
    if (t.id === "saveBooking" || t.id === "saveBookingNew") {
      if (!state.cart.length) return toast("담은 업체가 없습니다");
      var emp2 = emptyEntries();
      if (emp2.length === state.cart.length) return toast("인원·수량이 0인 견적은 저장하지 않습니다 — 메뉴·인원을 먼저 고르세요");
      if (emp2.length && !confirm("인원·수량이 0인 업체가 있습니다: " + emp2.join(", ") + "\n그대로 저장할까요?")) return;
      var ob2 = t.id === "saveBooking" ? openBk(state.openId) : null;
      if (ob2 && (ob2.name || "") !== (state.cust.name || "") && !confirm("불러온 기록은 '" + (ob2.name || "이름 없음") + "' 손님인데 지금 성함은 '" + (state.cust.name || "없음") + "'입니다. 그 기록을 이 내용으로 바꿀까요?\n(다른 손님이면 [취소] 후 [새 기록으로 저장]을 누르세요)")) return;
      var c = Calc.cart(), dates = state.cart.reduce(function (a, e) { return a.concat(entryDates(e)); }, []).sort(); // 골프는 라운드 날짜 전부(첫 날·마지막 날 — 원장 261125-70)
      var rec = { name: state.cust.name, cust: clone(state.cust), cart: clone(state.cart), shops: c.rows.map(function (r) { return r.shop.name; }), firstDate: dates[0] || "", lastDate: dates[dates.length - 1] || "", payNow: c.payNow, profitKrw: c.profitKrw, profitPhp: c.profitPhp, profitUsd: c.profitUsd, edited: pickEdited(isQuoteOut) };
      if (ob2) setF(ob2, rec);
      else { var nid = "b" + Date.now(); state.bookings.push(Object.assign({ u: Date.now(), id: nid, created: today(), status: "견적" }, rec)); state.openId = nid; }
      save(); syncSoon(); render(); return toast(ob2 ? "불러온 기록을 고쳐 저장했습니다(새 기록이 생기지 않음)" : "장부에 저장했습니다");
    }
    if (d.chk) { state.bookings.forEach(function (x) { if (x.id === d.chk) setF(x, { checkDone: true }); }); save(); syncSoon(); return render(); }
    if (d.st) { var p = d.st.split("|"); state.bookings.forEach(function (x) { if (x.id === p[0]) setF(x, { status: p[1], auto: false }); }); save(); syncSoon(); return render(); }
    if (d.del) {
      var dx = openBk(d.del); if (!dx) return;
      if (confirm("'" + (dx.name || "이름 없음") + "' 예약 기록을 삭제할까요?\n30일 동안은 장부 아래 '최근 지운 기록'에서 되살릴 수 있습니다.")) { state.bookings = state.bookings.filter(function (x) { return x.id !== d.del; }); state.tomb = state.tomb.filter(function (x) { return x.id !== d.del; }); state.tomb.push({ id: d.del, u: Math.max(Date.now(), (dx.u || 0) + 1), deleted: true, data: clone(dx) }); save(); syncSoon(); render(); toast("지웠습니다 — 30일 동안 '최근 지운 기록'에서 되살릴 수 있습니다"); }
      return;
    }
    if (d.restore) { // 최근 지운 기록 되살리기 — 지금 시각으로 저장해 다른 기기의 '지움'보다 나중이 되게 한다
      var tb = state.tomb.filter(function (x) { return x.id === d.restore; })[0]; if (!tb || !tb.data) return;
      var rx = clone(tb.data); delete rx.fu; delete rx.ub; delete rx.deleted; rx.id = tb.id; rx.u = Math.max(Date.now(), (tb.u || 0) + 1);
      state.tomb = state.tomb.filter(function (x) { return x !== tb; }); state.bookings.push(rx); save(); syncSoon(); render();
      return toast("되살렸습니다 — '" + (rx.name || "이름 없음") + "' 기록이 장부에 돌아왔습니다");
    }
    if (d.open) {
      var bk = openBk(d.open); if (!bk) return;
      if (bk.kind === "stay") {
        var sdirty = state.stayOpenId !== bk.id && (state.stay.cust.name || JSON.stringify(state.stay[bk.stayTab]) !== JSON.stringify(stayDefault[bk.stayTab]));
        if (sdirty && !confirm("지금 숙소 화면에 작성 중인 견적" + (state.stay.cust.name ? "('" + state.stay.cust.name + "' 손님)" : "") + "이 이 기록으로 바뀝니다. 장부에 저장하지 않은 내용은 사라집니다. 불러올까요?")) return;
        state.stay.tab = bk.stayTab; state.stay[bk.stayTab] = Object.assign(clone(stayDefault[bk.stayTab]), clone(bk.staySnap)); state.stay.cust = clone(bk.cust || { name: "", contact: "" });
        clearEdited(isStayOut); putEdited(bk.edited); state.stayOpenId = bk.id; draftClear(["spaste"]); save(); go("stay");
      } else {
        if (state.cart.length && state.openId !== bk.id && !confirm("지금 견적 화면에 작성 중인 견적(" + state.cart.map(function (e) { return shopById(e.shopId).name; }).join(", ") + (state.cust.name ? " · '" + state.cust.name + "' 손님" : "") + ")이 이 기록으로 바뀝니다. 장부에 저장하지 않은 내용은 사라집니다. 불러올까요?")) return;
        state.cart = clone(bk.cart).filter(function (e) { return shopById(e.shopId); }); state.cust = clone(bk.cust);
        clearEdited(isQuoteOut); putEdited(bk.edited); state.openId = bk.id; draftClear(["paste", "upaste"]); save(); go("quote");
      }
      return;
    }
    if (t.id === "sbLogin") {
      var em = $("#sbEmail").value.trim(), pw = $("#sbPw").value, login = t.id === "sbLogin"; if (!em || !pw) return syncMsg("이메일과 비밀번호를 넣어 주세요.");
      syncMsg(login ? "로그인 중…" : "계정 만드는 중…");
      api(login ? "/auth/v1/token?grant_type=password" : "/auth/v1/signup", { method: "POST", body: { email: em, password: pw } }).then(function (j) {
        if (j && j.access_token) { setSess(j); sync.msg = ""; render(); loadPrivate(true); return doSync(); }
        syncMsg("계정이 접수됐습니다. 확인 메일(스팸함 포함)의 링크를 누르거나, 메일이 안 오면 클실장에게 '계정 만들었어'라고 알려 주세요. 승인 뒤 [로그인]을 누르시면 됩니다.");
      }).catch(function (e) { syncMsg((login ? "로그인 실패: " : "계정 만들기 실패: ") + koErr(e.message || String(e))); });
      return;
    }
    if (t.id === "sbLogout") {
      if (!confirm("로그아웃하면 이 기기에서 넷가·숙소 원가·계좌가 잠기고, 다시 로그인해야 견적을 낼 수 있습니다." + (state.bookings.length ? " (이 기기의 장부는 그대로 남습니다)" : "") + " 로그아웃할까요?")) return;
      var tk = sess && sess.access_token; setSess(null); sync.msg = ""; store.set("pkey", null); REPLY.vouchers = []; REPLY.att = []; VOU.at = 0;
      var bye = function () { if (PRIV.remote) location.reload(); else render(); };
      if (tk) fetch(CFG.url + "/auth/v1/logout", { method: "POST", headers: { apikey: CFG.key, Authorization: "Bearer " + tk } }).then(bye, bye); else bye(); return;
    }
    if (t.id === "privRetry") { loadPrivate(true); return render(); }
    if (t.id === "sbSync") { doSync(); return; }
    if (t.id === "exportBk") { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(state.bookings, null, 1)], { type: "application/json" })); a.download = "philboard-backup-" + today() + ".json"; a.click(); }
  });
  /* 한글 입력(조합) 중에는 화면을 다시 그리지 않는다 — 다시 그리면 입력칸이 새로 바뀌어 'ㅎㅗㅍ'처럼 자모가 낱자로 떨어진다. 조합이 끝나면(compositionend) 한 번 반영한다 */
  var SEARCH_IDS = { q: function (v) { state.q = v; }, libQ: function (v) { state.libQ = v; }, ledQ: function (v) { state.led.q = v; } };
  document.addEventListener("compositionend", function (ev) {
    var t = ev.target; if (!t || !SEARCH_IDS[t.id]) return;
    SEARCH_IDS[t.id](t.value); rerenderKeep(t.id);
  });
  document.addEventListener("input", function (ev) {
    var t = ev.target, d = t.dataset;
    if (SEARCH_IDS[t.id] && (ev.isComposing || ev.inputType === "insertCompositionText")) { SEARCH_IDS[t.id](t.value); return; }
    if (t.id === "q") { state.q = t.value; return rerenderKeep("q"); }
    if (t.id === "libQ") { state.libQ = t.value; return rerenderKeep("libQ"); }
    if (t.id === "ledQ") { state.led.q = t.value; return rerenderKeep("ledQ"); }
    if (t.id === "rout") { if (REPLY.res && REPLY.res.result) { var hadEd = REPLY.res.result.reply !== REPLY.res.result.reply0; REPLY.res.result.reply = t.value; replyKeep(); if (hadEd !== (t.value !== REPLY.res.result.reply0)) render(); } return; } // 답장 초안을 손으로 고침 — '손으로 고침'·[원래대로] 표시만 바꾼다
    if (d.out) { if (state.editedBase[d.out] == null) state.editedBase[d.out] = LASTGEN[d.out] != null ? LASTGEN[d.out] : ""; state.edited[d.out] = t.value; store.set("edited", state.edited); store.set("editedBase", state.editedBase); return; }
    if (d.c) { state.cust[d.c] = t.value; return refreshQuote(true); }
    if (d.k === "vMap") { var vme = state.cart[+d.e], vmd = vme && villaFind(vme.vName); if (vmd && !vmd.map) villaSaveMap(vmd.name, t.value); } // 풀빌라 구글맵 링크 저장(원장 261130-43)
    if (d.k && t.tagName !== "SELECT") { state.cart[+d.e][d.k] = t.value; return refreshQuote(true); }
    if (d.rd && t.tagName !== "SELECT") { setRd(d.rd, t.value); return refreshQuote(true); }
    if (d.vmap) { var vmd = Stay.villa().d; if (vmd && !vmd.map) villaSaveMap(vmd.name, t.value); return; } // 풀빌라 구글맵 링크 저장(원장 261130-43)
    if (d.s && t.tagName !== "SELECT") { var p = d.s.split("."); state.stay[p[0]][p[1]] = t.value; return save(); }
    if (d.rr) { var r = d.rr.split("."); state.stay.resort.rows[+r[0]][r[1]] = t.value; return save(); }
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target, d = t.dataset;
    if (t.id === "rfile") { var rfs = Array.prototype.slice.call(t.files || []); t.value = ""; addAttach(rfs); return; } // [답장] 첨부 — 읽은 뒤 바로 비워 같은 파일을 다시 고를 수 있게
    if (t.id === "importBk") { var bf = t.files && t.files[0]; t.value = ""; if (bf) { var fr = new FileReader(); fr.onload = function () { var j = null; try { j = JSON.parse(fr.result); } catch (e) { } importBk(j); }; fr.readAsText(bf); } return; }
    if (t.id === "okChk") { var oc = Stay.resort(); state.stay.resort.okSig = t.checked ? oc.sig : ""; save(); return render(); }
    if (d.q) { state.cart[+d.e].q[d.q] = +t.value; return refreshQuote(); }
    if (d.k && t.tagName === "SELECT") state.cart[+d.e][d.k] = t.value; /* 선택 칸(오전·오후, 짐 유무 등)은 여기서 저장한다 — input 쪽은 글자 칸만 처리 */
    if (d.rd) { setRd(d.rd, t.value); return refreshQuote(); } // 골프 라운드 칸(날짜·골프장·인원·티업) — 바뀌면 요금 칸을 다시 고른다
    if (d.k || d.c) return refreshQuote();
    if (t.id === "rate") { state.rate = +t.value || S.pesoRate; return refreshQuote(); }
    if (t.id === "fx") { state.fx = +t.value || S.usdRate; state.fxInfo.manual = true; save(); return render(); }
    if (t.id === "isMember") { state.cust.member = t.checked; if (!t.checked) state.cust.nick = ""; else state.cart.forEach(function (e, j) { if (j > 0 && (shopById(e.shopId) || {}).memberPerk) e.addOn = true; }); return render(); } // 카페 회원 혜택 스위치(원장 261125-72) — 켜면 두 번째 업체부터 대상 업체의 '추가 예약'을 자동 체크(12-05 사장님: 눌렀는데 할인 안 됨)
    if (d.addon != null && state.cart[+d.addon]) { state.cart[+d.addon].addOn = t.checked; return refreshQuote(); } // 업체 줄 '추가 예약' 체크(원장 261205-55)
    if (t.id === "useContact") { state.cust.useContact = t.checked; if (!t.checked) state.cust.contact = ""; return refreshQuote(); }
    if (t.id === "hotelSel") { loadHotel(t.value); save(); return render(); }
    if (t.id === "ledSort") { state.led.sort = t.value; return render(); }
    if (t.id === "ledShop") { state.led.shop = t.value; return render(); }
    if (d.s) { var p = d.s.split("."); state.stay[p[0]][p[1]] = t.value; if (d.s === "resort.cur") state.stay.resort.margin = ""; save(); return render(); }
    if (d.rr) { save(); return render(); }
  });
  state.cart = state.cart.filter(function (e) { return e.shopId !== "villa" && shopById(e.shopId); }); // 11-30 잠깐 있던 견적 쪽 풀빌라는 숙소 화면으로 옮김(원장 261130-45)
  autoDone();
  var dl = document.createElement("datalist"); dl.id = "places"; dl.innerHTML = (S.places || []).map(function (p) { return '<option value="' + esc(p) + '">'; }).join(""); document.body.appendChild(dl);
  var verEl = $("#ver"); if (verEl) verEl.textContent = "필보드 버전 " + (window.PB_BUILD === "dev" ? "개발용(이 PC)" : window.PB_BUILD) + " · 요금 자료 " + D.version;
  fxFetch();
  window.PB = { Calc: Calc, Text: Text, Stay: Stay, state: state, rcCompare: rcCompare, parsePaste: parsePaste, parseStayPaste: parseStayPaste, PRIV: PRIV, loadPrivate: loadPrivate, sync: sync, doSync: doSync, mergeRec: mergeRec, guessDest: guessDest, ledgerCands: ledgerCands, ensureInCart: ensureInCart, maskPII: maskPII, chatInfo: chatInfo, chatTail: chatTail, REPLY: REPLY,
    api: api, fresh: fresh, toast: toast, render: render, esc: esc, syncBox: syncBox, go: go, badge: badge, hubWarm: hubWarm }; // api~go = 예약현황(guests.js)·N잡현황(njob.js, 12-14 원장 261214-106)이 쓰는 것
  if (!PRIV.ok && (store.get("pkey", null) || (sb && sess))) { PRIV.loading = true; render(); loadPrivate(); } else render();
  PB.shareDone = takeShare(); // 안드로이드 '공유하기'로 열렸으면 [답장] 첨부에 넣는다(로그인 확인 후)
})();
