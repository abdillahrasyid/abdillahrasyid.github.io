(function () {
  var S = window.SITE, $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  // project detail pages: one static page, project picked with ?p=<slug>
  var slugify = function (t) { return String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "project"; };
  var projectSlugs = function () {
    var seen = {};
    return (window.FREELANCE || []).map(function (f) {
      var s = slugify(f.slug || f.title), b = s, n = 2;
      while (seen[s]) s = b + "-" + n++;
      seen[s] = 1; return s;
    });
  };
  // small safe formatter: **bold**, [label](https://link), blank line = new paragraph
  var rich = function (t) {
    return esc(t).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  };
  var paras = function (t) {
    return String(t || "").split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean).map(function (p) { return "<p>" + rich(p).replace(/\n/g, "<br>") + "</p>"; }).join("");
  };
  // video: YouTube/Vimeo load only after a click (poster + play button first); .mp4 files do not preload
  var videoHTML = function (b) {
    var u = String(b.url || "").trim(); if (!u) return "";
    var cap = b.caption ? "<figcaption>" + esc(b.caption) + "</figcaption>" : "";
    if (/\.(mp4|webm)(\?.*)?$/i.test(u))
      return b.mode === "loop"
        ? "<figure class='pvid'><video autoplay muted loop playsinline preload='metadata' disablepictureinpicture src='" + esc(u) + "'></video>" + cap + "</figure>"
        : "<figure class='pvid'><video controls preload='none' playsinline" + (b.poster ? " poster='" + esc(b.poster) + "'" : "") + " src='" + esc(u) + "'></video>" + cap + "</figure>";
    var yt = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{11})/), vm = u.match(/vimeo\.com\/(?:video\/)?(\d+)/), embed, thumb = b.poster || "";
    if (yt) { embed = "https://www.youtube-nocookie.com/embed/" + yt[1] + "?autoplay=1&rel=0"; if (!thumb) thumb = "https://i.ytimg.com/vi/" + yt[1] + "/hqdefault.jpg"; }
    else if (vm) embed = "https://player.vimeo.com/video/" + vm[1] + "?autoplay=1";
    else return "<p><a href='" + esc(u) + "' target='_blank' rel='noopener'>" + esc(u) + "</a></p>";
    return "<figure class='pvid'><button type='button' class='vid' data-embed='" + esc(embed) + "' aria-label='Play video'>" + (thumb ? "<img src='" + esc(thumb) + "' alt='' loading='lazy' decoding='async' draggable='false'>" : "") + "<span class='play' aria-hidden='true'></span></button>" + cap + "</figure>";
  };
  // photo gallery lightbox: click a photo to enlarge, arrows / swipe / Esc to navigate
  var lb = null, lbItems = [], lbIdx = 0;
  var lbShow = function (k) {
    lbIdx = (k + lbItems.length) % lbItems.length;
    var it = lbItems[lbIdx];
    lb.querySelector("img").src = it.src; lb.querySelector("img").alt = it.alt;
    lb.querySelector(".lbc").textContent = it.cap;
    lb.querySelector(".lbn2").textContent = (lbIdx + 1) + " / " + lbItems.length;
    lb.classList.toggle("single", lbItems.length < 2);
  };
  var lbClose = function () { if (!lb) return; lb.remove(); lb = null; document.documentElement.classList.remove("lb-open"); document.removeEventListener("keydown", lbKey); };
  var lbKey = function (e) { if (e.key === "Escape") lbClose(); else if (e.key === "ArrowRight") lbShow(lbIdx + 1); else if (e.key === "ArrowLeft") lbShow(lbIdx - 1); };
  document.addEventListener("click", function (e) {
    var g = e.target.closest && e.target.closest(".gal .gl");
    if (g) {
      var gal = g.closest(".gal"), figs = Array.prototype.slice.call(gal.querySelectorAll("figure"));
      lbItems = figs.map(function (f) { var im = f.querySelector("img"), c = f.querySelector("figcaption"); return { src: im.currentSrc || im.src, alt: im.alt, cap: c ? c.textContent : "" }; });
      lb = document.createElement("div"); lb.className = "lb"; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true"); lb.setAttribute("aria-label", "Photo viewer");
      lb.innerHTML = "<button type='button' class='lbx' aria-label='Close'>×</button><button type='button' class='lbp' aria-label='Previous photo'>‹</button><figure><img alt=''><figcaption><span class='lbc'></span><span class='lbn2 mono10'></span></figcaption></figure><button type='button' class='lbn' aria-label='Next photo'>›</button>";
      document.body.appendChild(lb); document.documentElement.classList.add("lb-open");
      document.addEventListener("keydown", lbKey);
      lbShow(figs.indexOf(g.closest("figure")));
      return;
    }
    if (lb && e.target.closest) {
      if (e.target.closest(".lbx") || e.target === lb) lbClose();
      else if (e.target.closest(".lbp")) lbShow(lbIdx - 1);
      else if (e.target.closest(".lbn")) lbShow(lbIdx + 1);
      return;
    }
    var b = e.target.closest && e.target.closest(".vid"); if (!b) return;
    var f = document.createElement("iframe");
    f.src = b.dataset.embed; f.title = "Video"; f.allow = "autoplay; fullscreen; picture-in-picture"; f.allowFullscreen = true; f.className = "vframe";
    b.replaceWith(f);
  });
  var scholarQ = function (t) { return "https://scholar.google.com/scholar?q=" + encodeURIComponent(t); };
  var yr = $("#year"); if (yr) yr.textContent = new Date().getFullYear();


  // ---------- menu (top right, every page) ----------
  var menu = $("#menu");
  if (menu) {
    var here = (location.pathname.split("/").pop() || "index.html");
    if (here === "project.html") here = "freelance.html";
    menu.innerHTML = window.NAV.map(function (n) {
      var cur = n.href === here ? " aria-current='page'" : "";
      return "<li><a href='" + esc(n.href) + "'" + cur + "><span class='roll' style='--h:12px;--o:22px'><span data-t='" + esc(n.label) + "'>" + esc(n.label) + "</span></span></a></li>";
    }).join("");
  }


  // ---------- editable texts (from window.TEXT / window.SITE) ----------
  var TX = window.TEXT || {}, pk = document.body.dataset.page;
  if (TX.pages && TX.pages[pk]) document.querySelectorAll("[data-t]").forEach(function (el) {
    if (el.closest("#menu") || el.closest(".roll")) return;
    var v = TX.pages[pk][el.getAttribute("data-t")]; if (v != null) el.textContent = v;
  });
  if (TX.home && $("#hHeading")) {
    [["hHeading", "heading"], ["hIntro", "intro"], ["hLead", "lead"], ["hBody", "body"]].forEach(function (p) { if (TX.home[p[1]] != null) $("#" + p[0]).textContent = TX.home[p[1]]; });
    if (TX.home.tail != null) {
      var tl = esc(TX.home.tail), L0 = S.links || {};
      tl = tl.replace("publications", "<a href='publications.html'>publications</a>");
      if (L0.scholar) tl = tl.replace("Google Scholar", "<a href='" + esc(L0.scholar) + "' target='_blank' rel='noopener'>Google Scholar</a>");
      if (L0.linkedin) tl = tl.replace("LinkedIn", "<a href='" + esc(L0.linkedin) + "' target='_blank' rel='noopener'>LinkedIn</a>");
      $("#hTail").innerHTML = tl;
    }
  }
  var ph = document.querySelector(".photo img"); if (ph && S.photo) ph.src = S.photo;

  setTimeout(function () { document.body.classList.add("settled"); }, 2500);

  // ---------- section pages ----------
  var page = document.body.dataset.page, box = $("#content");
  if (box && page && page !== "publications") {
    var sec = function (label, inner) { return "<section class='group'><h2>" + label + "</h2><div>" + inner + "</div></section>"; };
    var soon = "<p class='empty'>Coming soon.</p>";
    var rows = function (items, fn) { return items.length ? "<ol class='pubs'>" + items.map(fn).join("") + "</ol>" : soon; };
    var byYear = function (items, fn) {
      var ys = []; items.slice().sort(function (a, b) { return b.year - a.year; }).forEach(function (x) { if (ys.indexOf(x.year) < 0) ys.push(x.year); });
      return ys.map(function (y) { return "<div class='yr'><h3>" + y + "</h3>" + rows(items.filter(function (x) { return x.year === y; }), fn) + "</div>"; }).join("") || soon;
    };
    var html = "";
    if (page === "research") {
      var c = S.citationsByYear, mx = Math.max.apply(null, Object.keys(c).map(function (k) { return c[k]; }));
      html += sec("(Interests)", "<ul class='tags'>" + S.interests.map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") + "</ul>");
      html += sec("(Projects)", byYear(window.RESEARCH, function (r) { return "<li><span class='t' style='cursor:default'>" + esc(r.title) + "</span>" + (r.funding ? "<span class='v'>" + esc(r.funding) + "</span>" : "") + "</li>"; }));
      html += sec("(Scholar metrics)", "<p class='mono10' style='margin-bottom:14px'>" + S.metrics.citations + " citations / h-index " + S.metrics.hindex + " / i10-index " + S.metrics.i10 + "</p><div class='bars'>" +
        Object.keys(c).map(function (y) { return "<div><span>" + y + "</span><i style='width:" + Math.round(c[y] / mx * 100) + "%'></i><b>" + c[y] + "</b></div>"; }).join("") + "</div>");
    } else if (page === "freelance") {
      var pslugs = projectSlugs();
      // manual order (set in the admin): consecutive projects of the same year share one year heading
      var byRun = function (items, fn) {
        var out = "", k = 0;
        while (k < items.length) {
          var y = items[k].year, run = [];
          while (k < items.length && items[k].year === y) run.push(items[k++]);
          out += "<div class='yr'><h3>" + y + "</h3>" + rows(run, fn) + "</div>";
        }
        return out || soon;
      };
      html += sec("(Projects)", byRun(window.FREELANCE, function (f) {
        var hasPage = f.blocks && f.blocks.length, pu = hasPage ? "project.html?p=" + encodeURIComponent(pslugs[window.FREELANCE.indexOf(f)]) : f.url;
        var ext = hasPage ? "" : " target='_blank' rel='noopener'";
        var t = pu ? "<a class='t' href='" + esc(pu) + "'" + ext + ">" + esc(f.title) + "</a>" : "<span class='t' style='cursor:default'>" + esc(f.title) + "</span>";
        var meta = "<span class='a'>" + esc(f.kind || "") + (f.client ? " — " + esc(f.client) : "") + "</span>" + t + (f.sub ? "<span class='a psub'>" + esc(f.sub) + "</span>" : "");
        if (!f.thumb) return "<li>" + meta + "</li>";
        var img = "<img class='pt' src='" + esc(f.thumb) + "' alt='" + esc(f.title) + "' loading='lazy' draggable='false'>";
        return "<li class='prj'>" + (pu ? "<a class='ptw' href='" + esc(pu) + "'" + ext + " tabindex='-1' aria-hidden='true'>" + img + "</a>" : "<span class='ptw'>" + img + "</span>") + "<div class='pb'>" + meta + "</div></li>";
      }));
    } else if (page === "project") {
      var want = (location.search.match(/[?&]p=([^&]+)/) || [])[1], ps2 = projectSlugs(), pidx;
      try { want = want ? decodeURIComponent(want) : ""; } catch (err) { want = ""; }
      pidx = ps2.indexOf(want);
      var pj = pidx > -1 ? window.FREELANCE[pidx] : null;
      if (!pj) {
        $("#pTitle").textContent = "Not found.";
        html += "<p class='empty'>This project page does not exist. <a href='freelance.html'>← All projects</a></p>";
      } else {
        $("#pTitle").textContent = pj.title;
        $("#pMeta").textContent = pj.sub || "";
        document.title = pj.title + " — Rosyid Abdillah";
        var clean = (window.RT && window.RT.clean) || function (h) { return h; };
        var textOf = function (b) { return b.html != null ? clean(b.html) : paras(b.text); };
        var firstText = (pj.blocks || []).filter(function (b) { return b.type === "text" && (b.html || b.text); })[0];
        var md = document.querySelector("meta[name=description]");
        if (md && firstText) md.setAttribute("content", String(firstText.html != null ? firstText.html.replace(/<[^>]+>/g, " ") : firstText.text).replace(/\s+/g, " ").trim().slice(0, 160));
        var blocks = (pj.blocks || []).map(function (b) {
          var full = b.size === "full" ? " full" : (/^[sml]$/.test(b.size || "") ? " sz-" + b.size : "") + (/^(center|right)$/.test(b.align || "") ? " al-" + b.align : "");
          if (b.type === "heading") return b.text ? "<div class='pb'><h2>" + esc(b.text) + "</h2></div>" : "";
          if (b.type === "text") { var th = textOf(b); return th ? "<div class='pb pt'>" + th + "</div>" : ""; }
          if (b.type === "image") return b.src ? "<div class='pb" + full + "'><figure class='pimg'><img src='" + esc(b.src) + "' alt='" + esc(b.caption || pj.title) + "' loading='lazy' decoding='async'>" + (b.caption ? "<figcaption>" + esc(b.caption) + "</figcaption>" : "") + "</figure></div>" : "";
          if (b.type === "gallery") {
            var gi = (b.items || []).filter(function (it) { return it && it.src; });
            if (!gi.length) return "";
            var gc = /^[234]$/.test(b.cols || "") ? b.cols : "3", gl = /^(square|natural)$/.test(b.layout || "") ? b.layout : "tile";
            return "<div class='pb pg" + (b.width === "col" ? "" : " full") + "'><div class='gal gal-c" + gc + " gal-" + gl + "'>" + gi.map(function (it, k) {
              return "<figure><button type='button' class='gl' aria-label='View photo " + (k + 1) + "'><img src='" + esc(it.src) + "' alt='" + esc(it.caption || pj.title + " photo " + (k + 1)) + "' loading='lazy' decoding='async'></button>" + (it.caption ? "<figcaption>" + esc(it.caption) + "</figcaption>" : "") + "</figure>";
            }).join("") + "</div></div>";
          }
          if (b.type === "video") { var vh = videoHTML(b); return vh ? "<div class='pb" + full + "'>" + vh + "</div>" : ""; }
          return "";
        }).join("");
        var row = function (k, v) { return v ? "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>" : ""; };
        var meta = "<dl>" + row("Type", esc(pj.kind || "")) + row("Client", esc(pj.client || "")) + row("Year", esc(pj.year || "")) +
          (pj.url ? "<div><dt>Link</dt><dd><a href='" + esc(pj.url) + "' target='_blank' rel='noopener'>Visit project ↗</a></dd></div>" : "") + "</dl>";
        // previous / next in the order shown on the Project page
        var order = window.FREELANCE.map(function (f, i) { return i; });
        var pos = order.indexOf(pidx), nav = function (i, lab, cls) {
          if (i === undefined) return "<span></span>";
          return "<a class='" + cls + "' href='project.html?p=" + encodeURIComponent(ps2[i]) + "'><span class='mono10'>" + lab + "</span><b>" + esc(window.FREELANCE[i].title) + "</b></a>";
        };
        html += "<article class='pgrid'><aside class='pmeta'>" + meta + "</aside>" + blocks + "</article>" +
          "<div class='pnav' role='navigation' aria-label='Projects'>" + nav(order[pos - 1], "← Previous", "prev") + nav(order[pos + 1], "Next →", "next") + "</div>" +
          "<p class='pall'><a href='freelance.html'>All projects</a></p>";
      }
    } else if (page === "ip") {
      html += sec("(Intellectual property)", byYear(window.IP, function (r) { return "<li><span class='a'>" + esc(r.kind) + "</span><span class='t' style='cursor:default'>" + esc(r.title) + "</span></li>"; }));
    } else if (page === "lecturers") {
      html += sec("(Position)", "<p class='t' style='font-weight:500;font-size:16px'>" + esc(S.role) + "</p><p class='a' style='color:var(--gray)'>" + esc(S.affiliation) + ", " + esc(S.location) + "</p>");
      html += sec("(Courses)", rows(window.COURSES, function (k) { return "<li><span class='a'>" + esc((k.code || "") + (k.level ? " · " + k.level : "") + (k.term ? " · " + k.term : "")) + "</span><span class='t' style='cursor:default'>" + esc(k.title) + "</span></li>"; }));
    } else if (page === "updates") {
      html += "<div class='pubtools' id='ufilter'></div><div id='ulist'></div>";
    } else if (page === "beyond") {
      html += window.GALLERY.length ? "<div class='gallery' id='gallery'></div>" : soon;
    } else if (page === "students") {
      var person = function (s) {
        return "<li class='person'><img src='" + esc(s.photo) + "' alt='" + esc(s.name) + "' draggable='false'><div><p class='nm'>" + esc(s.name) + "</p>" +
          "<p class='mono10 bt'>[ Angkatan " + esc(s.batch) + " ]</p><p class='tp'>" + esc(s.topic) + "</p>" +
          (s.email ? "<a class='em' href='mailto:" + esc(s.email) + "'>" + esc(s.email) + "</a>" : "") + "</div></li>";
      };
      html += "<div class='cols'><div id='colActive'></div><div id='colAlumni'></div></div>";
      var pageStudents = function () {
        [["colActive", "active", "(Students)"], ["colAlumni", "alumni", "(Alumni)"]].forEach(function (c) {
          var el = $("#" + c[0]), list = window.STUDENTS.filter(function (s) { return s.status === c[1]; }), PER = 6, pages = Math.max(1, Math.ceil(list.length / PER)), pg = 0;
          var draw = function () {
            var inner = list.length ? "<ul class='people'>" + list.slice(pg * PER, pg * PER + PER).map(function (x, n) { return person(x).replace("<li class='person'", "<li class='person' style='--n:" + n + "'"); }).join("") + "</ul>" : soon;
            if (pages > 1) inner += "<div class='pgr'><button data-d='-1'" + (pg === 0 ? " disabled" : "") + ">← Prev</button><span class='mono10'>" + (pg + 1) + " / " + pages + "</span><button data-d='1'" + (pg >= pages - 1 ? " disabled" : "") + ">Next →</button></div>";
            el.innerHTML = sec(c[2] + " <span class='cnt'>" + list.length + "</span>", inner);
          };
          el.addEventListener("click", function (e) { var b = e.target.closest("button[data-d]"); if (b && !b.disabled) { pg += +b.dataset.d; draw(); } });
          draw();
        });
      };
    }
    box.innerHTML = html;
    box.querySelectorAll(".rt-video").forEach(function (el) { var h = videoHTML({ url: el.getAttribute("data-url") }); if (h) el.outerHTML = h; else el.remove(); });
    box.querySelectorAll(".pt img").forEach(function (im) { im.loading = "lazy"; im.decoding = "async"; });
    if (page === "students") pageStudents();
    if (page === "updates") initUpdates();
  }

  function initUpdates() {
    var all = (window.UPDATES || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var cats = []; all.forEach(function (u) { if (cats.indexOf(u.category) < 0) cats.push(u.category); });
    var cur = "All", fil = $("#ufilter"), list = $("#ulist");
    var fmt = function (d, o) { return new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", Object.assign({ timeZone: "UTC" }, o)); };
    var entry = function (u) {
      var st = u.status ? "<span class='st " + (u.status === "Ongoing" ? "on" : "") + "'>" + (u.status === "Ongoing" ? "<i></i>" : "") + esc(u.status) + "</span>" : "";
      var title = u.link ? "<a class='ut' href='" + esc(u.link) + "' target='_blank' rel='noopener'>" + esc(u.title) + "</a>" : "<span class='ut'>" + esc(u.title) + "</span>";
      var photo = u.photo ? "<img class='up' src='" + esc(u.photo) + "' alt='" + esc(u.title) + "' draggable='false'>" : "";
      return "<li class='upd'>" + photo + "<div class='ub'><span class='meta'><span>[ " + fmt(u.date, { day: "2-digit", month: "short", year: "numeric" }) + " ]</span><span>" + esc(u.category) + "</span>" + st + "</span>" + title + (u.text ? "<span class='ux'>" + esc(u.text) + "</span>" : "") + "</div></li>";
    };
    var draw = function () {
      var items = all.filter(function (u) { return cur === "All" || u.category === cur; });
      var months = []; items.forEach(function (u) { var m = u.date.slice(0, 7); if (months.indexOf(m) < 0) months.push(m); });
      list.innerHTML = months.length ? months.map(function (m) {
        return "<section class='group'><h2>(" + fmt(m + "-01", { month: "long", year: "numeric" }) + ")</h2><ol class='updates'>" + items.filter(function (u) { return u.date.slice(0, 7) === m; }).map(entry).join("") + "</ol></section>";
      }).join("") : "<p class='empty'>Coming soon.</p>";
      fil.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.c === cur); });
    };
    fil.innerHTML = ["All"].concat(cats).map(function (c) { return "<button type='button' data-c='" + esc(c) + "'>" + esc(c) + "</button>"; }).join("");
    fil.addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { cur = b.dataset.c; draw(); } });
    draw();
  }

  // ---------- side image on section pages: 35% panel, same liquid effect ----------
  var side = $("#side"), sFluid = null, setSideImage = function () {};
  var sideUrl = page === "students" ? null : (window.PAGE_IMG || {})[page];
  // cover mode: "image" (photo, default) or "spiral" (animated ring text); global setting with a per-page override
  var cover = window.COVER || {}, coverPg = (cover.pages || {})[page] || {};
  var spiralOn = !!(side && page !== "students" && window.mountSpiral && (coverPg.mode || cover.mode) === "spiral");
  if (side && (sideUrl || spiralOn)) {
    if (spiralOn) {
      side.innerHTML = "";
      side.classList.add("spiral");
      window.mountSpiral(side, { text: coverPg.text || cover.text, bg: cover.bg, fg: cover.fg });
    } else {
    var dataSrc = function (u) { return (window.IMG_DATA && window.IMG_DATA[u]) || u; };
    side.innerHTML = "<div class='stage'><div class='slide on'><img src='" + esc(sideUrl) + "' alt='' draggable='false'></div></div>" +
      (coverPg.caption ? "<div class='pshade'></div><p class='pcap mono10'>" + esc(coverPg.caption) + "</p>" : "");
    var sStage = side.firstChild, sImg = sStage.querySelector("img"), pendingUrl = null;
    // The static image behind the canvas only changes when the canvas swaps too, so both always show the same picture.
    var commit = function () { if (pendingUrl) { sImg.src = pendingUrl; pendingUrl = null; } };
    setSideImage = function (u) {
      if (!sFluid) { sImg.src = u; return; }
      pendingUrl = u; sFluid.setImage(dataSrc(u));
    };
    if (window.mountFluid && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      try {
        var sCv = document.createElement("canvas");
        sCv.style.cssText = "position:absolute;top:-10%;left:-10%;width:120%;height:120%;overflow:hidden;visibility:hidden";
        sStage.appendChild(sCv);
        sFluid = window.mountFluid(sCv, sStage, {
          src: dataSrc(sideUrl),
          onReady: function () { sCv.style.visibility = "visible"; commit(); },
          onError: function () { sCv.style.visibility = "hidden"; commit(); }
        }, 4, 0.5, 1, 0.8);
        if (!sFluid) sCv.remove();
      } catch (err) { sFluid = null; }
    }
    }
    var sCur = $("#cursor");
    if (sCur && matchMedia("(hover: hover) and (min-width: 810px)").matches) {
      var sx = 0, sy = 0, cx2 = 0, cy2 = 0, sraf = 0;
      var sLoop = function () {
        cx2 += (sx - cx2) * 0.35; cy2 += (sy - cy2) * 0.35;
        sCur.style.left = cx2 + "px"; sCur.style.top = cy2 + "px";
        sraf = (Math.abs(sx - cx2) + Math.abs(sy - cy2) > 0.3) ? requestAnimationFrame(sLoop) : 0;
      };
      side.addEventListener("mouseenter", function (e) { sx = cx2 = e.clientX; sy = cy2 = e.clientY; sCur.style.left = sx + "px"; sCur.style.top = sy + "px"; sCur.classList.add("on"); });
      side.addEventListener("mousemove", function (e) { sx = e.clientX; sy = e.clientY; if (!sraf) sraf = requestAnimationFrame(sLoop); });
      side.addEventListener("mouseleave", function () { sCur.classList.remove("on"); });
    }
  }

  // ---------- Beyond Work: hovered photo widens; the side cover image stays fixed ----------
  var gal = $("#gallery");
  if (gal) {
    var photos = window.GALLERY.slice();
    var active = 0, GAP = 12, canHover = matchMedia("(hover: hover)").matches;
    var activate2 = function (i) {
      active = i;
      gal.querySelectorAll("figure").forEach(function (f) { f.classList.toggle("on", +f.dataset.i === i); });
    };
    var build = function () {
      var w = gal.clientWidth, cols = Math.max(2, Math.floor((w + GAP) / (150 + GAP)));
      // spread the photos evenly over the rows so every row fills the full width with square tiles
      var rows = Math.max(1, Math.ceil(photos.length / cols)), out = "", r = 0;
      for (var n = 0; n < rows; n++) {
        var m = Math.floor(photos.length / rows) + (n < photos.length % rows ? 1 : 0);
        var base = Math.floor((w - GAP * (m - 1)) / m * 100) / 100;
        out += "<div class='grow' style='--base:" + base + "px;--th:" + base + "px'>" + photos.slice(r, r + m).map(function (p, k) {
          var i = r + k;
          return "<figure data-i='" + i + "'" + (i === active ? " class='on'" : "") + "><div class='tile'><img src='" + esc(p.src) + "' alt='" + esc(p.caption || "") + "' loading='lazy' draggable='false'></div><figcaption><b>" + esc(p.caption || "") + "</b>" + (p.year ? "<span>" + p.year + "</span>" : "") + "</figcaption></figure>";
        }).join("") + "</div>";
        r += m;
      }
      gal.innerHTML = out;
      if (canHover) gal.querySelectorAll("figure").forEach(function (f) {
        f.addEventListener("mouseenter", function () { activate2(+f.dataset.i); });
      });
    };
    build();
    var rt, lastW = gal.clientWidth;
    window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { if (gal.clientWidth !== lastW) { lastW = gal.clientWidth; build(); } }, 150); });
  }

  // ---------- home ----------
  if ($("#stage")) {
    var P = window.PUBLICATIONS;


    var L = S.links || {}, soc = Array.isArray(window.SOCIAL)
      ? window.SOCIAL.map(function (x) { return [x.label, x.url]; })
      : [["LinkedIn", L.linkedin], ["Google Scholar", L.scholar], ["Staff page", L.staff], ["ORCID", L.orcid], ["Scopus", L.scopus], ["SINTA", L.sinta]];
    soc = soc.filter(function (s) { return s[0] && s[1]; }).slice(0, 8);
    $("#social").innerHTML = soc.map(function (s) {
      return "<li><a href='" + s[1] + "' target='_blank' rel='noopener'><span class='roll'><span data-t='" + esc(s[0]) + "'>" + esc(s[0]) + "</span></span></a></li>";
    }).join("");

    // live clock, Western Indonesia Time
    var clock = $("#clock");
    function tick() {
      var d = new Date(), o = { timeZone: "Asia/Jakarta" };
      var wd = d.toLocaleDateString("en-US", Object.assign({ weekday: "short" }, o)).toUpperCase();
      var tm = d.toLocaleTimeString("en-US", Object.assign({ hour: "numeric", minute: "2-digit", second: "2-digit" }, o));
      clock.textContent = wd + " " + tm;
    }
    tick(); setInterval(tick, 1000);

    // selected work: stage + thumbnails
    var items = window.SELECTED;
    function art(it, sm) {
      if (it.image) return "<img src='" + esc(it.image) + "' alt='' draggable='false'>";
      return "<div class='art' style='--a:" + it.a + ";--b:" + it.b + "'></div>";
    }
    $("#stage").innerHTML = items.map(function (it, i) { return "<div class='slide" + (i ? "" : " on") + "'>" + art(it, false) + "</div>"; }).join("");
    $("#thumbs").innerHTML = items.map(function (it, i) {
      var n = ("0" + (i + 1)).slice(-2);
      return "<a class='thumb" + (i ? "" : " on") + "' style='--k:" + i + "' href='" + esc(it.url) + "' target='_blank' rel='noopener'><div class='tile'>" + art(it, true) + "</div><div class='cap'><b>" + n + "</b><b>—</b><b>" + esc(it.name) + "</b></div></a>";
    }).join("");
    var slides = document.querySelectorAll(".slide"), thumbs = document.querySelectorAll(".thumb"), stage = $("#stage");
    stage.href = items[0].url;
    var cc = $("#coverCap"); if (cc) cc.textContent = "01 — " + items[0].name;
    // liquid hover effect (WebGL). Falls back to plain slides if unavailable.
    var imgSrc = function (u) { return (window.IMG_DATA && window.IMG_DATA[u]) || u; };
    var fluid = null;
    if (window.mountFluid && items[0].image && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      try {
        var cv = document.createElement("canvas");
        cv.style.cssText = "position:absolute;top:-10%;left:-10%;width:120%;height:120%;overflow:hidden;visibility:hidden";
        stage.appendChild(cv);
        fluid = window.mountFluid(cv, stage, {
          src: imgSrc(items[0].image),
          onReady: function () { cv.style.visibility = "visible"; stage.classList.add("fx"); },
          onError: function () { fluid = null; cv.remove(); stage.classList.remove("fx"); }
        }, 4, 0.5, 1, 0.8);
        if (!fluid) cv.remove();
      } catch (err) { fluid = null; }
    }
    function activate(i) {
      if (fluid) fluid.setImage(imgSrc(items[i].image));
      slides.forEach(function (s, k) { s.classList.toggle("on", k === i); });
      thumbs.forEach(function (t, k) { t.classList.toggle("on", k === i); });
      stage.href = items[i].url;
    }
    thumbs.forEach(function (t, i) {
      t.addEventListener("mouseenter", function () { activate(i); });
      t.addEventListener("focus", function () { activate(i); });
    });

    // "View Paper" cursor: follows the pointer over the whole right panel
    var cur = $("#cursor"), panel = document.querySelector(".right");
    if (matchMedia("(hover: hover) and (min-width: 810px)").matches) {
      var tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
      function loop() {
        cx += (tx - cx) * 0.35; cy += (ty - cy) * 0.35;
        cur.style.left = cx + "px"; cur.style.top = cy + "px";
        raf = (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.3) ? requestAnimationFrame(loop) : 0;
      }
      panel.addEventListener("mouseenter", function (e) { tx = cx = e.clientX; ty = cy = e.clientY; cur.style.left = cx + "px"; cur.style.top = cy + "px"; cur.classList.add("on"); });
      panel.addEventListener("mousemove", function (e) { tx = e.clientX; ty = e.clientY; if (!raf) raf = requestAnimationFrame(loop); });
      panel.addEventListener("mouseleave", function () { cur.classList.remove("on"); });
    }
  }

  // ---------- publications ----------
  var list = $("#pubs");
  if (list) {
    var state = { type: "all", q: "" };
    var names = { journal: "(Journal articles)", conference: "(Conference papers)", service: "(Community service)" };
    var authors = function (a) { return a.map(function (n) { return /^R Abdil/.test(n) ? "<b>" + esc(n) + "</b>" : esc(n); }).join(", "); };
    function entry(p) {
      return "<li><span class='a'>" + authors(p.authors) + "</span><a class='t' href='" + scholarQ(p.title) + "' target='_blank' rel='noopener'>" + esc(p.title) + "</a><span class='v'>" + esc(p.venue) + (p.cites ? " <span class='cite'>[ cited " + p.cites + " ]</span>" : "") + "</span></li>";
    }
    function render() {
      var q = state.q.toLowerCase();
      var items = window.PUBLICATIONS.filter(function (p) {
        return (state.type === "all" || p.type === state.type) && (!q || (p.title + p.venue + p.authors.join(" ") + p.year).toLowerCase().indexOf(q) > -1);
      }).sort(function (a, b) { return b.year - a.year; });
      var html = "";
      ["journal", "conference", "service"].forEach(function (t) {
        var g = items.filter(function (p) { return p.type === t; });
        if (!g.length) return;
        var years = []; g.forEach(function (p) { if (years.indexOf(p.year) < 0) years.push(p.year); });
        html += "<section class='group'><h2>" + names[t] + " " + g.length + "</h2><div>" + years.map(function (y) {
          return "<div class='yr'><h3>" + y + "</h3><ol class='pubs'>" + g.filter(function (p) { return p.year === y; }).map(entry).join("") + "</ol></div>";
        }).join("") + "</div></section>";
      });
      list.innerHTML = html || "<p class='empty'>No matching publications.</p>";
      $("#count").textContent = "[ " + items.length + " / " + window.PUBLICATIONS.length + " ]";
    }
    $("#q").addEventListener("input", function (e) { state.q = e.target.value; render(); });
    document.querySelectorAll(".pubtools button").forEach(function (b) {
      b.addEventListener("click", function () {
        state.type = b.dataset.type;
        document.querySelectorAll(".pubtools button").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
        render();
      });
    });
    render();
  }
})();
