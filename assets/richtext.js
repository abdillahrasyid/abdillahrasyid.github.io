/* Rich text helpers shared by the admin editor and the public pages.
   RT.clean(html)      -> safe HTML limited to a small whitelist (used when saving AND when rendering)
   RT.fromPlain(text)  -> old plain-text blocks (**bold**, [label](https://link), blank line = paragraph) as HTML */
(function () {
  var ALLOWED = { P: 1, BR: 1, STRONG: 1, EM: 1, U: 1, S: 1, A: 1, UL: 1, OL: 1, LI: 1, H2: 1, H3: 1, BLOCKQUOTE: 1, HR: 1, FIGURE: 1, FIGCAPTION: 1, IMG: 1 };
  var MAP = { B: "STRONG", I: "EM", STRIKE: "S", DEL: "S", DIV: "P", H1: "H2", H4: "H3", H5: "H3", H6: "H3" };
  var DROP = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, NOSCRIPT: 1, TEMPLATE: 1, SVG: 1, FORM: 1, INPUT: 1, BUTTON: 1, TEXTAREA: 1, SELECT: 1, LINK: 1, META: 1 };
  var INLINE = { STRONG: 1, EM: 1, U: 1, S: 1, A: 1, BR: 1, IMG: 1 };
  var ALIGNABLE = /^(P|H2|H3|BLOCKQUOTE|LI)$/;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function clean(html) {
    var doc = new DOMParser().parseFromString("<!doctype html><body>" + String(html || "") + "</body>", "text/html");
    var out = document.createElement("div");
    (function walk(src, dst) {
      Array.prototype.forEach.call(src.childNodes, function (n) {
        if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.nodeValue)); return; }
        if (n.nodeType !== 1) return;
        var t = n.tagName; if (DROP[t]) return;
        if (t === "DIV" && /\brt-video\b/.test(n.getAttribute("class") || "")) {          // inline video placeholder; the page turns it into a player
          var vu = (n.getAttribute("data-url") || "").trim();
          if (/^(https:\/\/|assets\/)/i.test(vu)) { var vd = document.createElement("div"); vd.className = "rt-video"; vd.setAttribute("data-url", vu); dst.appendChild(vd); }
          return;
        }
        if (t === "IMG") {
          var src = (n.getAttribute("src") || "").trim();
          if (!/^(assets\/|https:\/\/)/i.test(src)) return;                                // no data:/blob:/http: images
          var im = document.createElement("img"); im.setAttribute("src", src); im.setAttribute("alt", n.getAttribute("alt") || ""); dst.appendChild(im); return;
        }
        if (t === "DIV" && n.querySelector("p,ul,ol,li,h1,h2,h3,h4,h5,h6,blockquote,hr,div,table,figure,.rt-video")) { walk(n, dst); return; }   // a div that only wraps blocks: unwrap it
        t = MAP[t] || t;
        if (!ALLOWED[t]) { walk(n, dst); return; }              // unknown tag (span, font...): keep its content only
        var el = document.createElement(t);
        if (t === "A") {
          var h = (n.getAttribute("href") || "").trim();
          if (!/^(https?:|mailto:|tel:)/i.test(h)) { walk(n, dst); return; }
          el.setAttribute("href", h); el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener");
        }
        if (ALIGNABLE.test(t)) {
          var al = (n.style && n.style.textAlign) || n.getAttribute("align") || "", m = String(n.getAttribute("class") || "").match(/\bta-(center|right|justify)\b/);
          if (m) al = m[1];
          if (/^(center|right|justify)$/.test(al)) el.className = "ta-" + al;
        }
        if (t === "FIGURE") {
          var fc = String(n.getAttribute("class") || "").split(/\s+/).filter(function (c) { return /^rt-(s|m|l|left|center|right)$/.test(c); });
          if (fc.length) el.className = fc.join(" ");
        }
        walk(n, el);
        if (t === "FIGURE" && !el.querySelector("img")) return;
        if (t === "FIGCAPTION" && !el.textContent.trim()) return;
        dst.appendChild(el);
      });
    })(doc.body, out);
    // loose text / inline runs at the top level become paragraphs
    var res = document.createElement("div"), run = null;
    Array.prototype.slice.call(out.childNodes).forEach(function (n) {
      var inline = n.nodeType === 3 || (n.nodeType === 1 && INLINE[n.tagName]);
      if (inline) { if (!run) { run = document.createElement("p"); res.appendChild(run); } run.appendChild(n); }
      else { run = null; res.appendChild(n); }
    });
    Array.prototype.slice.call(res.querySelectorAll("p")).forEach(function (p) {
      if (!p.textContent.trim() && !p.querySelector("br,img")) p.remove();
      else if (!p.textContent.trim() && !p.querySelector("img") && p.children.length === 1) p.remove();     // only a <br>
    });
    return res.innerHTML.trim();
  }

  function fromPlain(text) {
    var r = function (t) {
      return esc(t).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');
    };
    return clean(String(text || "").split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean).map(function (p) { return "<p>" + r(p).replace(/\n/g, "<br>") + "</p>"; }).join(""));
  }

  window.RT = { clean: clean, fromPlain: fromPlain };
})();
