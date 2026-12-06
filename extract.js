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
      var s = lines[i].trim().replace(/^[\[\]()·|]+|[\[\]()·|]+$/g, "");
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

  function strings(node) {
    var out = [], w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
    var t;
    while ((t = w.nextNode())) {
      var p = t.parentNode && t.parentNode.nodeName;
      if (p === "SCRIPT" || p === "STYLE" || p === "NOSCRIPT" || isHiddenText(t)) continue;
      var s = t.nodeValue.trim();
      if (s) out.push(s);
    }
    return out;
  }

  function findCards(linkPattern) {
    var rx = new RegExp(linkPattern);
    function idOf(a) { var m = rx.exec(a.getAttribute("href") || ""); return m ? m[1] : null; }
    function idsIn(node) {
      var set = {}, as = node.querySelectorAll("a[href]");
      for (var i = 0; i < as.length; i++) { var id = idOf(as[i]); if (id) set[id] = 1; }
      return set;
    }
    var cards = [], seen = {}, anchors = document.querySelectorAll("a[href]");
    for (var i = 0; i < anchors.length; i++) {
      var a = anchors[i], id = idOf(a);
      if (!id || seen[id]) continue;
      seen[id] = 1;
      var box = a;
      while (box.parentElement && box.parentElement !== document.body) {
        var ids = idsIn(box.parentElement), other = false;
        for (var k in ids) if (k !== id) { other = true; break; }
        if (other) break;
        box = box.parentElement;
      }
      var alts = [], imgs = box.querySelectorAll("img[alt]");
      for (var j = 0; j < imgs.length; j++) { var al = imgs[j].getAttribute("alt").trim(); if (al) alts.push(al); }
      var classed = {}, els = box.querySelectorAll("[class]");
      for (var e = 0; e < els.length; e++) {
        var cls = String(els[e].getAttribute("class") || "").toLowerCase();
        var txt = (els[e].textContent || "").replace(/\s+/g, " ").trim();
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
        id: id, url: a.href, lines: strings(box), alts: alts, classed: classed, meta: meta, described: described,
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
    scroll: function () { window.scrollBy(0, 4000); return document.body.scrollHeight; },
    blocked: function () {
      var t = (document.body ? document.body.innerText : "").slice(0, 20000).toLowerCase();
      for (var i = 0; i < BLOCK_WORDS.length; i++) if (t.indexOf(BLOCK_WORDS[i]) >= 0) return true;
      return false;
    },
    extract: function (linkPattern, pageGenre, limit) {
      var cards = findCards(linkPattern).slice(0, limit || 100), out = [];
      for (var i = 0; i < cards.length; i++) {
        var it = toItem(cards[i], i + 1, pageGenre || null);
        if (it.title) out.push(it);
      }
      return JSON.stringify(out);
    },
    ready: function () {
      if (!document.body) return false;
      var links = document.querySelectorAll("a[href]").length;
      var text = (document.body.innerText || "").replace(/\s+/g, "").length;
      return document.readyState !== "loading" && (links >= 10 || text >= 400);
    },
    html: function () { return "<!DOCTYPE html>" + document.documentElement.outerHTML; }
  };
})();
