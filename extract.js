// 웹소설 순위 수집기: 폰 안의 브라우저 화면에서 순위 목록을 읽는 부분.
// PC판(wnrank/extract.py, genres.py)과 같은 규칙입니다. 로그인·본문 열기는 하지 않습니다.
(function () {
  if (window.__wnr) return;

  var COMMON = {
    "로판": ["로맨스판타지", "로맨스 판타지", "로판"],
    "현판": ["현대판타지", "현대 판타지", "현판"],
    "판타지": ["정통판타지", "퓨전판타지", "게임판타지", "판타지", "퓨전", "게임"],
    "무협": ["신무협", "정통무협", "무협"],
    "로맨스": ["현대로맨스", "로맨스"],
    "BL": ["BL", "비엘"],
    "라노벨": ["라이트노벨", "라노벨"],
    "대체역사": ["대체역사"],
    "미스터리": ["미스터리", "추리", "스릴러", "공포", "호러"],
    "스포츠": ["스포츠"],
    "SF": ["SF"]
  };
  var PAIRS = [];
  Object.keys(COMMON).forEach(function (c) {
    COMMON[c].forEach(function (a) { PAIRS.push([a.replace(/ /g, ""), c]); });
  });
  PAIRS.sort(function (x, y) { return y[0].length - x[0].length; });

  function normalize(raw) {
    if (!raw) return null;
    var t = String(raw).replace(/ /g, "");
    for (var i = 0; i < PAIRS.length; i++) if (t.indexOf(PAIRS[i][0]) >= 0) return PAIRS[i][1];
    return "기타";
  }

  function genreInLines(lines) {
    for (var i = 0; i < lines.length; i++) {
      var s = lines[i].split(/[,/]/)[0].trim().replace(/^[\[\]()·|]+|[\[\]()·|]+$/g, "");
      if (s.length > 1 && s.length <= 8) {
        var n = s.replace(/ /g, "");
        for (var j = 0; j < PAIRS.length; j++) if (n === PAIRS[j][0]) return s;
      }
    }
    return null;
  }

  var NUM = "(\\d[\\d,]*(?:\\.\\d+)?\\s*(?:만|억|천|[KkMm])?)";
  var LABELS = {
    views: ["조회수?", "누적\\s*조회", "읽음", "views?"],
    favorites: ["선호작", "선작", "관심", "구독자?", "찜"],
    recommends: ["추천수?", "좋아요", "likes?"]
  };
  var SKIP = ["UP", "NEW", "HOT", "N", "웹소설", "웹툰", "연재", "완결", "독점", "무료", "기다무",
    "19", "성인", "작가", "플래티넘", "골드", "자유연재", "플러스", "단행본", "이벤트"];
  var BLOCK_WORDS = ["captcha", "보안문자", "자동입력 방지", "비정상적인 접근", "비정상적인 요청",
    "접근이 차단", "접근이 제한", "too many requests", "access denied"];

  function parseNumber(text) {
    if (text == null) return null;
    var s = String(text).trim().replace(/[, ]/g, "");
    var m = s.match(/^(\d+(?:\.\d+)?)(만|억|천|[KkMm])?$/);
    if (!m) return null;
    var unit = { "만": 1e4, "억": 1e8, "천": 1e3, "k": 1e3, "m": 1e6 }[(m[2] || "").toLowerCase()] || 1;
    return Math.round(parseFloat(m[1]) * unit);
  }

  function labeled(text, kind) {
    var ls = LABELS[kind];
    for (var i = 0; i < ls.length; i++) {
      var m = text.match(new RegExp(ls[i] + "\\s*[:：]?\\s*" + NUM, "i"));
      if (m) return parseNumber(m[1]);
    }
    return null;
  }

  // 화면에는 안 보이고 읽어 주기 프로그램용으로만 있는 글자 상자
  var HIDDEN_CLASS = /(^|\s)(blind|sr-only|screen_out|screen-out|a11y|a11y-hidden|visually-hidden|hidden_text|offscreen|ir)(\s|$)/i;
  function isHiddenText(node) {
    for (var el = node.parentElement; el; el = el.parentElement) {
      if (HIDDEN_CLASS.test(String(el.getAttribute("class") || ""))) return true;
    }
    return false;
  }

  function visibleText(node) {
    var out = [], w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null), t;
    while ((t = w.nextNode())) {
      var p = t.parentNode && t.parentNode.nodeName;
      if (p === "SCRIPT" || p === "STYLE" || p === "NOSCRIPT" || isHiddenText(t)) continue;
      out.push(t.nodeValue);
    }
    return out.join(" ").replace(/\s+/g, " ").trim();
  }

  // 작품 이름 앞에 붙은 UP·NEW 같은 작은 표시(badge)는 noBadge 일 때 뺍니다.
  function inBadge(t, top) {
    for (var el = t.parentElement; el && el !== top; el = el.parentElement)
      if (/badge/i.test(String(el.getAttribute("class") || ""))) return true;
    return false;
  }

  function strings(node, noBadge) {
    var out = [], w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
    var t;
    while ((t = w.nextNode())) {
      var p = t.parentNode && t.parentNode.nodeName;
      if (p === "SCRIPT" || p === "STYLE" || p === "NOSCRIPT" || isHiddenText(t)) continue;
      if (noBadge && inBadge(t, node)) continue;
      var s = t.nodeValue.trim();
      if (s) out.push(s);
    }
    return out;
  }

  // 옆으로 넘기는 큰 화면(슬라이드)에서 지금 보이지 않는 칸은 빼기
  function onActiveSlide(el) {
    var outer = null;
    for (var p = el; p && p !== document.body; p = p.parentElement)
      if (/(^|\s)swiper-slide(\s|$)/.test(String(p.getAttribute("class") || ""))) outer = p;
    return !outer || /swiper-slide-active/.test(String(outer.getAttribute("class") || ""));
  }

  // 작품 표시를 찾습니다: 링크 주소(href) 또는 data-* 속성 속 주소(링크 없이 스크립트로 이동하는 사이트용).
  function findCards(linkPattern) {
    var rx = new RegExp(linkPattern);
    var BANNER = /"type"\s*:\s*"banner"|배너|"position"\s*:\s*"[^"]*배너/;
    function idOf(el) {
      if (el.tagName === "A") {
        var m = rx.exec(el.getAttribute("href") || "");
        if (m) return m[1];
      }
      var attrs = el.attributes;
      for (var i = 0; i < attrs.length; i++) {
        if (attrs[i].name.indexOf("data-") !== 0 || attrs[i].name === "data-wnr-id") continue;
        var v = attrs[i].value, m2 = rx.exec(v);
        if (m2) return BANNER.test(v) ? null : m2[1];
      }
      return null;
    }
    var all = document.body ? document.body.getElementsByTagName("*") : [], marked = [];
    for (var ai = 0; ai < all.length; ai++) {
      var wid = idOf(all[ai]);
      if (wid) { all[ai].setAttribute("data-wnr-id", wid); marked.push(all[ai]); }
      else if (all[ai].hasAttribute("data-wnr-id")) all[ai].removeAttribute("data-wnr-id");
    }
    function idsIn(node) {
      var set = {}, ms = node.querySelectorAll("[data-wnr-id]");
      for (var i = 0; i < ms.length; i++) set[ms[i].getAttribute("data-wnr-id")] = 1;
      if (node.hasAttribute && node.hasAttribute("data-wnr-id")) set[node.getAttribute("data-wnr-id")] = 1;
      return set;
    }
    var cards = [], seen = {};
    for (var i = 0; i < marked.length; i++) {
      var a = marked[i], id = a.getAttribute("data-wnr-id");
      if (seen[id]) continue;
      if (!onActiveSlide(a)) continue;
      seen[id] = 1;
      var box = a;
      while (box.parentElement && box.parentElement !== document.body) {
        var ids = idsIn(box.parentElement), other = false;
        for (var k in ids) if (k !== id) { other = true; break; }
        if (other) break;
        box = box.parentElement;
      }
      var linkEl = a.tagName === "A" ? a : (box.querySelector("a[href]") || null);
      var href = a.tagName === "A" ? a.href : null;
      if (!href) { var hm = /"href"\s*:\s*"([^"]+)"/.exec(Array.prototype.map.call(a.attributes, function (x) { return x.value; }).join(" ")); href = hm ? hm[1] : null; }
      var alts = [], imgs = box.querySelectorAll("img[alt]");
      for (var j = 0; j < imgs.length; j++) { var al = imgs[j].getAttribute("alt").trim(); if (al) alts.push(al); }
      var classed = {}, els = box.querySelectorAll("[class]");
      for (var e = 0; e < els.length; e++) {
        var cls = String(els[e].getAttribute("class") || "").toLowerCase();
        var txt = strings(els[e], true).join(" ");
        if (!txt) continue;
        ["title", "subject", "author", "writer", "genre", "tag", "rank"].forEach(function (key) {
          if (cls.indexOf(key) >= 0 && !(key in classed)) classed[key] = txt;
        });
      }
      var meta = null, metaEls = [box].concat(Array.prototype.slice.call(box.querySelectorAll("[data-t-obj]")));
      for (var mi = 0; mi < metaEls.length && !meta; mi++) {
        var raw = metaEls[mi].getAttribute && metaEls[mi].getAttribute("data-t-obj");
        if (!raw) continue;
        try { var o = JSON.parse(raw); if (o && o.eventMeta && o.eventMeta.name) meta = o.eventMeta; } catch (err) {}
      }
      var described = null, labeled = box.querySelectorAll("[aria-label]");
      for (var li = 0; li < labeled.length; li++) {
        var m2 = /^(.+?),\s*작가\s+(.+)$/.exec((labeled[li].getAttribute("aria-label") || "").trim());
        if (!m2) continue;
        var d = { title: m2[1].trim(), author: m2[2].trim() };
        // 작품 이름을 알면 그 이름과 같은 설명만 씁니다 (카드 옆 다른 배너 설명 방지)
        if (meta && meta.name && d.title !== meta.name) continue;
        described = d; break;
      }
      cards.push({
        id: id, url: href, lines: strings(box), alts: alts, classed: classed, meta: meta, described: described,
        aria: a.getAttribute("aria-label") || a.getAttribute("title") || ""
      });
    }
    return cards;
  }

  function isNoise(line) {
    var s = line.trim();
    return !s || SKIP.indexOf(s) >= 0 || parseNumber(s) !== null ||
      /^[\d.,]+\s*(위|화|%)?$/.test(s) || s.length <= 1;
  }

  function toItem(card, rank, pageGenre) {
    var lines = card.lines, c = card.classed, joined = lines.join(" ");
    var meta = card.meta || {}, described = card.described || {};
    var title = meta.name || described.title || c.title || c.subject || card.aria || null;
    if (!title) for (var i = 0; i < card.alts.length; i++)
      if (card.alts[i].length > 1 && !/(썸네일|뱃지|배지|badge|icon|아이콘|로고)/i.test(card.alts[i])) { title = card.alts[i]; break; }
    if (!title) for (var j = 0; j < lines.length; j++) if (!isNoise(lines[j])) { title = lines[j]; break; }

    var shown = c.rank || (lines.length && /^\d{1,3}$/.test(lines[0]) ? lines[0] : null);
    var r = shown ? parseInt(String(shown).replace(/\D/g, ""), 10) : rank;
    if (isNaN(r)) r = rank;

    var rawGenre = meta.subcategory || c.genre || genreInLines(lines) || pageGenre || null;
    var tags = [], tm, trx = /#\s?([^\s#,]{1,15})/g, ttext = (c.tag || "") + " " + joined;
    while ((tm = trx.exec(ttext))) if (tags.indexOf(tm[1]) < 0) tags.push(tm[1]);

    var views = labeled(joined, "views");
    if (views === null) {
      var big = joined.match(/\d[\d,]*(?:\.\d+)?\s*(?:만|억)/g) || [];
      big.forEach(function (b) { var v = parseNumber(b); if (v && (views === null || v > views)) views = v; });
    }
    return {
      rank: r, title: title ? title.trim() : null, author: described.author || c.author || c.writer || null,
      genre: rawGenre && rawGenre !== "전체" ? normalize(rawGenre) : null, genre_original: rawGenre,
      tags: tags, views: views, favorites: labeled(joined, "favorites"),
      recommends: labeled(joined, "recommends"), url: card.url, work_id: card.id
    };
  }

  function clickable(text) {
    // 링크·버튼·탭을 먼저 찾고, 없으면 글자 상자를 찾습니다. 글자가 정확히 같아야 합니다.
    var groups = ["a, button, [role=tab], [role=button]", "li, span, div, p"];
    for (var g = 0; g < groups.length; g++) {
      var cands = document.querySelectorAll(groups[g]), best = null;
      for (var i = 0; i < cands.length; i++) {
        var el = cands[i];
        if (visibleText(el) !== text && (el.getAttribute("aria-label") || "").trim() !== text) continue;
        if (el.getClientRects().length === 0) continue;
        best = el;  // 문서 순서상 뒤에 나오는 것이 더 안쪽 상자
        if (g === 0) break;
      }
      if (best) {
        var link = best.closest("a[href]");
        return { el: link || best, href: link ? link.href : null };
      }
    }
    return null;
  }


  // ── 긴 목록 모으기 ──
  // 문피아 휴대폰 화면처럼 '보이는 줄만 그리는' 목록(data-index 줄)은 스크롤하면 위쪽 줄이 사라집니다.
  // 그래서 조금씩 내리며 지나간 줄을 복사해 두었다가(stash) 읽을 때 다시 넣어 함께 읽습니다.
  var stash = [], stashKeys = {}, auto = null, listCount = 0;
  function harvest() {
    var rows = document.querySelectorAll("[data-index]");
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i], list = row.parentElement;
      if (!list) continue;
      if (!list.__wnrList) list.__wnrList = "L" + (++listCount);
      var key = list.__wnrList + ":" + row.getAttribute("data-index");
      if (stashKeys[key]) continue;
      stashKeys[key] = 1;
      stash.push({ list: list, index: row.getAttribute("data-index"), clone: row.cloneNode(true) });
    }
  }
  function scroller() {
    var se = document.scrollingElement || document.documentElement;
    if (se.scrollHeight > window.innerHeight + 50) return null;  // 문서 전체가 스크롤됨
    var best = null, all = document.querySelectorAll("div, main, section, ul");
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.scrollHeight > el.clientHeight + 200 && /(auto|scroll)/.test(getComputedStyle(el).overflowY) &&
          (!best || el.scrollHeight > best.scrollHeight)) best = el;
    }
    return best;
  }
  function stepDown() {
    var box = scroller(), h = Math.max(window.innerHeight || 0, 500) * 0.8;
    if (box) { var b0 = box.scrollTop; box.scrollTop = b0 + h; return box.scrollTop > b0; }
    var y0 = window.scrollY; window.scrollBy(0, h); return window.scrollY > y0;
  }
  // 주소 끝 #wnr-tab=이름 : 목록 위의 작은 탭(예: 문피아 '유료 투데이')을 먼저 누릅니다.
  // 앱이 setTab 으로 직접 알려 준 탭 이름이 먼저입니다 (주소 끝 # 이 사이트에서 지워져도 되도록).
  var askedTab = null;
  function wantedTab() {
    if (askedTab) return askedTab;
    var m = /wnr-tab=([^&]+)/.exec(location.hash || "");
    return m ? decodeURIComponent(m[1]) : null;
  }
  // 탭 상태: null 안 누름, "pending" 확인 중, "ok" 탭이 켜지고 목록이 바뀜,
  // "missing" 탭 글자를 못 찾음, "notactive" 눌러도 탭이 안 켜짐, "unchanged" 탭은 켜졌는데 목록이 그대로
  var tabState = null, tabTimer = null;
  function isActiveTab(el) {
    for (var e = el, d = 0; e && d < 2; e = e.parentElement, d++) {
      if (/(^|\s)(active|on|selected|is-active)(\s|$)/i.test(String(e.getAttribute("class") || ""))) return true;
      if (e.getAttribute("aria-selected") === "true") return true;
    }
    return false;
  }
  // 지금 보이는 화면 칸의 목록 맨 위 줄 3개 글자 (탭을 누른 뒤 목록이 바뀌었는지 비교용)
  // 맨 위 줄(data-index 0~2)이 그려져 있지 않으면 "" 를 돌려줍니다 (비교에 쓰지 않음).
  function rowSignature() {
    var rows = Array.prototype.filter.call(document.querySelectorAll("[data-index]"), onActiveSlide);
    rows.sort(function (a, b) { return parseInt(a.getAttribute("data-index"), 10) - parseInt(b.getAttribute("data-index"), 10); });
    if (!rows.length || parseInt(rows[0].getAttribute("data-index"), 10) > 2) return "";
    return rows.slice(0, 3).map(function (r) { return visibleText(r); }).join(" / ");
  }
  function toTop() { window.scrollTo(0, 0); var box = scroller(); if (box) box.scrollTop = 0; }
  // 손가락으로 누른 것처럼 누르기 신호를 차례로 보냅니다 (그냥 click 이 안 먹는 화면 대비).
  function pressLikeFinger(el) {
    var r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    var opt = { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window };
    try { el.dispatchEvent(new PointerEvent("pointerdown", opt)); } catch (e) {}
    el.dispatchEvent(new MouseEvent("mousedown", opt));
    try { el.dispatchEvent(new PointerEvent("pointerup", opt)); } catch (e) {}
    el.dispatchEvent(new MouseEvent("mouseup", opt));
    el.dispatchEvent(new MouseEvent("click", opt));
  }
  // 탭을 누르고 최대 12초 동안 확인합니다.
  // 1) 맨 위 줄이 그려지고 두 번 연달아 같을 때 그 글자를 '누르기 전'으로 기억
  // 2) 누른 뒤 탭이 켜지고, 맨 위 줄이 비어 있지 않고 '누르기 전'과 다르며, 두 번 연달아 같으면 "ok"
  // 처음부터 원하는 탭이 켜져 있으면(누를 필요 없음) 맨 위 줄이 자리 잡는 것만 확인하고 "ok"
  function startTab(tab) {
    tabState = "pending";
    toTop();
    var t0 = Date.now(), before = null, prev = null, pressed = 0, lastPress = 0, wasActive = null;
    function finish(state) { tabState = state; clearInterval(tabTimer); tabTimer = null; }
    tabTimer = setInterval(function () {
      var now = Date.now(), c = clickable(tab), sig = rowSignature();
      var stable = sig !== "" && sig === prev; prev = sig;
      if (!c) { if (now - t0 > 5000) finish("missing"); return; }  // 화면이 늦게 그려질 수 있어 5초까지 기다림
      if (c.href) { finish("missing"); return; }  // 다른 주소로 가는 링크는 앱의 주소 검사 없이 누르지 않습니다
      var active = isActiveTab(c.el);
      if (wasActive === null) wasActive = active;
      if (now - t0 > 12000) { finish(active ? "unchanged" : "notactive"); return; }
      if (wasActive) { if (stable) finish("ok"); return; }
      if (before === null) { if (stable) before = sig; else toTop(); return; }
      if (active && stable && sig !== before) { finish("ok"); return; }
      if (!active && pressed < 3 && (pressed === 0 || now - lastPress > 2000)) {
        if (pressed === 0) c.el.click(); else pressLikeFinger(c.el);
        pressed++; lastPress = now;
      }
    }, 300);
  }
  function startAuto() {
    if (auto) return;
    var tab = wantedTab();
    if (tab && tabState === null) startTab(tab);
    auto = { steps: 0, timer: null, done: false };
    // 탭 확인이 끝난 뒤에만 맨 위로 올려 모으기 시작합니다 (무료 목록이 섞이지 않게).
    var waiter = setInterval(function () {
      if (tabState === "pending") return;
      clearInterval(waiter);
      if (!auto) return;
      if (tab && tabState !== "ok") { auto.done = true; return; }
      setTimeout(function () {
        if (!auto) return;
        toTop();
        stash = []; stashKeys = {};
        auto.timer = setInterval(function () {
          harvest();
          auto.steps++;
          if (!stepDown() || auto.steps > 60) { harvest(); clearInterval(auto.timer); auto.done = true; }
        }, 120);
      }, 300);
    }, 150);
  }
  function resetTab() { if (tabTimer) clearInterval(tabTimer); tabTimer = null; tabState = null; askedTab = null; }
  function stopAuto() {
    if (auto && auto.timer) clearInterval(auto.timer);
    if (auto) auto.done = true;
  }
  // 지나간 줄을 원래 목록 안(같은 묶음·같은 화면 칸)에 잠시 다시 넣기
  function restoreRows() {
    harvest();
    var added = [];
    for (var i = 0; i < stash.length; i++) {
      var s = stash[i];
      if (!s.list.isConnected) continue;
      var present = false, kids = s.list.children;
      for (var k = 0; k < kids.length; k++)
        if (kids[k].getAttribute && kids[k].getAttribute("data-index") === s.index && !kids[k].__wnrCopy) { present = true; break; }
      if (present) continue;
      var c = s.clone.cloneNode(true); c.__wnrCopy = true;
      s.list.appendChild(c); added.push(c);
    }
    return added;
  }

  // ── 연독률용: 작품 소개 화면의 회차 목록에서 (회차 번호, 조회수)만 읽기 ──
  // 회차 제목·본문·댓글 글은 가져가지 않습니다. 숫자 두 개만 돌려줍니다.
  var EP_NO = [/(?<![\d,.])(?<!총\s?)(?<!전체\s?)(\d{1,4})\s*화(?![가-힣])/, /\bEP\.?\s*(\d{1,4})\b/i, /(?:^|\s)(\d{1,4})\s*회(?![가-힣])/, /^\s*(\d{1,4})\s*[.)]?\s/];
  var VIEW_KEYS = /^(view|views|view_count|viewcount|hit|hits|read_count|readcount)$/i;
  function epNoOf(text) {
    for (var i = 0; i < EP_NO.length; i++) { var m = EP_NO[i].exec(text); if (m) return parseInt(m[1], 10); }
    return null;
  }
  function viewsFromData(el) {
    var attrs = el.attributes;
    for (var i = 0; i < attrs.length; i++) {
      if (attrs[i].name.indexOf("data-") !== 0) continue;
      var v = attrs[i].value;
      if (v.charAt(0) !== "{") continue;
      try {
        var o = JSON.parse(v);
        for (var k in o) if (VIEW_KEYS.test(k)) { var n = parseNumber(String(o[k])); if (n !== null) return n; }
      } catch (e) {}
    }
    return null;
  }
  function episodes() {
    var rowsOut = {}, cands = document.querySelectorAll("li, tr, a, div[data-index], div[class*=episode], div[class*=chapter], div[class*=item]");
    for (var i = 0; i < cands.length; i++) {
      var el = cands[i], text = visibleText(el);
      if (!text || text.length > 300) continue;
      var no = epNoOf(text);
      if (no === null) continue;
      var views = viewsFromData(el);
      if (views === null) views = labeled(text, "views");
      if (views === null) continue;
      // 더 안쪽 상자가 같은 회차를 이미 담고 있으면 그것을 씁니다 (바깥 큰 상자 제외).
      var inner = el.querySelector("li, tr, a, div[data-index]");
      if (inner && inner !== el && epNoOf(visibleText(inner)) === no && labeled(visibleText(inner), "views") !== null) continue;
      if (!(no in rowsOut) || views > rowsOut[no]) rowsOut[no] = views;
    }
    var out = [];
    for (var k in rowsOut) out.push({ no: parseInt(k, 10), views: rowsOut[k] });
    out.sort(function (a, b) { return a.no - b.no; });
    return out;
  }

  window.__wnr = {
    normalize: normalize,
    parseNumber: parseNumber,
    find: function (text) {
      var c = clickable(text);
      return JSON.stringify(c ? { found: true, href: c.href } : { found: false });
    },
    click: function (text) {
      var c = clickable(text);
      if (!c) return false;
      c.el.click();
      return true;
    },
    // 앱이 1.5초 간격으로 세 번 부릅니다. 첫 번째에 '조금씩 내리며 모으기'를 시작합니다.
    scroll: function () { startAuto(); return document.body.scrollHeight; },
    blocked: function () {
      var t = (document.body ? document.body.innerText : "").slice(0, 20000).toLowerCase();
      for (var i = 0; i < BLOCK_WORDS.length; i++) if (t.indexOf(BLOCK_WORDS[i]) >= 0) return true;
      return false;
    },
    extract: function (linkPattern, pageGenre, limit) {
      // 눌러야 할 탭이 켜지고 목록이 바뀐 것을 확인하지 못했으면, 엉뚱한(무료) 목록을 읽지 않도록 비워 둡니다.
      var tab = wantedTab();
      if (tab) {
        var c = clickable(tab);
        if (tabState !== "ok" || !c || !isActiveTab(c.el)) {
          stopAuto(); stash = []; stashKeys = {}; auto = null; resetTab();
          return "[]";
        }
      }
      stopAuto();
      var added = restoreRows(), out = [];
      try {
        var cards = findCards(linkPattern);
        if (!added.length) cards = cards.slice(0, limit || 100);
        for (var i = 0; i < cards.length; i++) {
          var it = toItem(cards[i], i + 1, pageGenre || null);
          if (it.title) out.push(it);
        }
        if (added.length) {
          out.forEach(function (it, i) { it._o = i; });
          out.sort(function (x, y) { return (x.rank - y.rank) || (x._o - y._o); });
          out.forEach(function (it) { delete it._o; });
          out = out.slice(0, limit || 100);
        }
      } finally {
        added.forEach(function (c) { if (c.parentNode) c.parentNode.removeChild(c); });
        stash = []; stashKeys = {}; auto = null; resetTab();
      }
      return JSON.stringify(out);
    },
    episodes: function () {
      stopAuto();
      var added = restoreRows();
      try { return JSON.stringify(episodes()); }
      finally {
        added.forEach(function (c) { if (c.parentNode) c.parentNode.removeChild(c); });
        stash = []; stashKeys = {}; auto = null;
      }
    },
    ready: function () {
      if (!document.body) return false;
      var links = document.querySelectorAll("a[href]").length;
      var text = (document.body.innerText || "").replace(/\s+/g, "").length;
      if (!(document.readyState !== "loading" && (links >= 10 || text >= 400))) return false;
      // 주소에 #wnr-tab 이 있으면 탭을 누르고 확인이 끝날 때까지 기다리게 합니다 (앱은 최대 15초 기다림).
      var tab = wantedTab();
      if (tab && tabState === null) startTab(tab);
      return tabState !== "pending";
    },
    // 탭 확인 결과 (진단용): null / ok / missing / notactive / unchanged
    tabState: function () { return tabState; },
    // 새 앱: 목록을 읽기 전에 눌러야 할 탭 이름을 알려 주고 확인을 시작합니다. 돌려주는 값: 지금 상태
    setTab: function (name) {
      if (askedTab !== name) { resetTab(); askedTab = name; }
      if (tabState === null) startTab(name);
      return tabState;
    },
    html: function () { return "<!DOCTYPE html>" + document.documentElement.outerHTML; }
  };
})();
