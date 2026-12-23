/* Spiral text cover: 30 concentric rings of text turning slowly in alternating directions.
   Canvas2D port of the scene on contentarchitecture.dev (ring layout, speeds, dot size, hover dissolve,
   entrance ripple, click-and-hold glitch + release ripple). Font = the site's mono (same as the copyright line).
   window.mountSpiral(container, { text, bg, fg }) -> { setText, dispose } */
(function () {
  var RINGS = 30, TAU = Math.PI * 2, DESIGN_H = 1080;
  // constants lifted from the original shader
  var RIPPLE_DURATION = 1.8, RIPPLE_MAX_R = 1.6, RIPPLE_WIDTH = 0.85, RIPPLE_PUSH = 0.045, RIPPLE_BOOST = 0.5;
  var DOT_SIZE = 5, ENTRANCE_FADE = 0.5, HOLD_GATHER = 0.12, HOLD_SHAKE_AMP = 0.002, HOLD_SHAKE_FRAC = 0.18;
  var HOP_HZ = 2.5, HOP_WORDS = 0.06;                      // ticks per second; share of words that have a hopping gap
  var HOLD_GLITCH_RATE = 9, HOLD_GLITCH_FRAC = 0.15, MOUSE_RADIUS = 0.35;

  function smooth(e0, e1, x) { var t = Math.min(1, Math.max(0, (x - e0) / ((e1 - e0) || 1e-6))); return t * t * (3 - 2 * t); }
  function wrap(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
  function fract(x) { return x - Math.floor(x); }
  function invSmooth(y) { y = Math.min(1, Math.max(0, y)); return 0.5 - Math.sin(Math.asin(1 - 2 * y) / 3); }

  function layout(text) {
    var seq = text.toUpperCase().replace(/\s+/g, " ").trim().split("");
    var firstDot = seq.indexOf(".");
    if (firstDot > -1) seq.splice(firstDot, 1);          // the first "." is the round dot glyph, not part of the repeating text
    if (!seq.length) seq = ["·"];
    var rings = [], wordId = 1;
    for (var e = 0; e < RINGS; e++) {
      var i = e / (RINGS - 1);
      var s = 0.06 + 1.39 * i;
      var size = 14 + 16 * i;
      var count = Math.max(8, Math.floor(TAU * s / (0.6 * size * (2 / DESIGN_H))));
      var speed = (e % 2 === 0 ? 1 : -1) * (0.006 + (1 - i) * (0.035 - 0.006));   // radians per second
      var bandCenter = Math.random() < 0.15 ? Math.random() * TAU : 0.25 + (Math.random() - 0.5) * 0.65 * Math.PI;
      var bandHalf = Math.min(0.98, Math.random() < 0.1 ? 0.05 + 0.15 * Math.random() : 0.25 + 0.35 * i + 0.3 * Math.random()) * Math.PI;
      var bandSoft = Math.PI * (0.07 + 0.13 * Math.random());
      // slots: the text repeated over and over, then 1-3 skipped slots (those become dots)
      var slot = [], n = 0;
      while (n < count) {
        for (var a = 0; a < seq.length && n < count; a++) slot[n++] = seq[a];
        var gap = 1 + Math.floor(3 * Math.random());
        for (var g = 0; g < gap && n < count; g++) slot[n++] = null;
      }
      var step = TAU / count, base = Math.random() * TAU, outer = bandHalf + bandSoft, inner = Math.max(0, bandHalf - bandSoft);
      var glyphs = [];
      for (var k = 0; k < count; k++) {
        var th = base + k * step;
        var x = 1 - smooth(inner, outer, Math.abs(wrap(th - bandCenter)));
        var ch = slot[k];
        var letter = ch !== null && (x > 0.7 || (!(x < 0.3) && Math.random() < x));
        var seed = th * 7.13 + s * 13.97;
        glyphs.push({
          th: th, ch: letter ? ch : null, sz: letter ? size * (0.85 + 0.15 * x) : DOT_SIZE,
          thr: fract(Math.sin(seed * 12.9898) * 43758.5453), seed: seed,
          shake: fract(Math.sin(th * 91.17 + s * 47.91) * 24634.6345)
        });
      }
      // group consecutive letters into words (a space, a gap or a dot ends a word)
      var run = [];
      var flush = function () {
        run.forEach(function (gl, wi) { gl.wid = wordId; gl.wi = wi; gl.wl = run.length; });
        if (run.length) wordId++;
        run = [];
      };
      glyphs.forEach(function (gl) { if (gl.ch !== null && gl.ch !== " ") run.push(gl); else flush(); });
      flush();
      rings.push({ s: s, speed: speed, glyphs: glyphs, arrival: RIPPLE_DURATION * invSmooth(Math.min(1, Math.max(0, s - 0.425) / 1.6)), charge: 0, gather: 0, sRaw: 0, aRaw: 0, hold: 0, td: 0, tc: 0 });
    }
    return rings;
  }

  window.mountSpiral = function (host, opts) {
    opts = opts || {};
    var cv = document.createElement("canvas");
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    host.appendChild(cv);
    var ctx = cv.getContext("2d");
    if (!ctx) { cv.remove(); return null; }

    var label = document.createElement("div");
    label.setAttribute("aria-hidden", "true");
    label.style.cssText = "position:absolute;left:0;top:0;z-index:2;pointer-events:none;transform:translate(20px,20px);padding:2px;background:#fff;color:#000;font:400 10px/10px var(--mono);letter-spacing:-.2px;text-transform:uppercase;white-space:nowrap;opacity:0;transition:opacity .15s;user-select:none";
    label.textContent = "Click & hold";
    host.appendChild(label);

    var text = opts.text || "THE CONTENT ARCHITECTURE.", bg = opts.bg || "#232323", fg = opts.fg || "#ffffff";
    var rings = layout(text), atlas = null, CELL = 64, W = 0, H = 0, dpr = 1;
    var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    var last = performance.now(), time = reduce ? 20 : 0, raf = 0, visible = true, alive = true;
    var mouse = { x: 0, y: 0, tx: 0, ty: 0, infl: 0, target: 0 };
    var ripples = reduce ? [] : [{ start: 0, strength: 1 }];   // entrance ripple starts immediately
    var holding = false, holdT = 0, tv = 0, slow = 0, charged = false, releaseAt = -1, scrollV = 0, spin = 0, lastY = window.scrollY, lastYT = performance.now();

    function fontStr() {
      var fam = getComputedStyle(document.documentElement).getPropertyValue("--mono").trim() || "ui-monospace, monospace";
      return "400 " + Math.floor(CELL * 0.9) + "px " + fam;
    }
    function buildAtlas() {
      var set = { ".": 1 }; text.toUpperCase().split("").forEach(function (c) { if (c !== " ") set[c] = 1; });
      var keys = Object.keys(set), cols = Math.max(1, Math.min(keys.length, 16)), rows = Math.ceil(keys.length / cols);
      var a = document.createElement("canvas"); a.width = cols * CELL; a.height = rows * CELL;
      var c = a.getContext("2d");
      c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = fontStr();
      var map = {};
      keys.forEach(function (k, i) {
        var x = (i % cols) * CELL + CELL / 2, y = Math.floor(i / cols) * CELL + CELL * 0.55;
        if (k === ".") { c.beginPath(); c.arc(x, y, CELL * 0.09, 0, TAU); c.fill(); } else c.fillText(k, x, y);
        map[k] = { sx: (i % cols) * CELL, sy: Math.floor(i / cols) * CELL };
      });
      atlas = { img: a, map: map };
    }

    function resize() {
      var r = host.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      draw();
    }

    function draw() {
      if (!atlas) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      var unit = Math.max(H, 600), k = unit / DESIGN_H, half = unit / 2;   // 1.0 ring radius = half the design height
      var cx = W / 2, cy = H / 2, reach = Math.hypot(W, H) / 2 + 40 * k;
      var mr = MOUSE_RADIUS * half, tick = Math.floor(time * HOLD_GLITCH_RATE);
      var dotD = 0.18 * DOT_SIZE * k;                                       // the dot glyph covers 18% of its cell
      ctx.fillStyle = fg;
      for (var ri = 0; ri < rings.length; ri++) {
        var R = rings[ri];
        var fade = Math.min(1, Math.max(0, (time - R.arrival) / ENTRANCE_FADE));
        if (fade <= 0) continue;
        // ripple influence depends on the ring's radius
        var rip = 0;
        for (var q = 0; q < ripples.length; q++) {
          var el = time - ripples[q].start;
          if (el < 0 || el >= RIPPLE_DURATION) continue;
          var t = el / RIPPLE_DURATION, wr = smooth(0, 1, t) * RIPPLE_MAX_R;
          var bell = 1 - smooth(0, RIPPLE_WIDTH * 0.5, Math.abs(R.s - wr));
          rip = Math.max(rip, bell * smooth(0, 0.22, t) * (1 - smooth(0.78, 1, t)));
        }
        var effR = R.s * (1 - R.gather * HOLD_GATHER) + rip * RIPPLE_PUSH;
        var rad = effR * half;
        if (rad - 40 * k > reach) continue;
        var ringT = Math.min(1.2, Math.max(0, R.s));
        ctx.globalAlpha = fade * (0.85 + 0.15 * smooth(0, 0.85, ringT));
        var ch = R.charge, gl = R.glyphs;
        for (var gi = 0; gi < gl.length; gi++) {
          var g = gl[gi], th = g.th + time * R.speed + R.tc + R.hold;                       // counter-clockwise, y up
          var x = cx + rad * Math.cos(th), y = cy - rad * Math.sin(th);
          if (ch > 0.001 && g.shake <= HOLD_SHAKE_FRAC) {
            x += Math.sin(time * (38 + g.shake * 14) + g.shake * 271) * ch * HOLD_SHAKE_AMP * half;
            y += Math.cos(time * (34 + g.shake * 17) + g.shake * 113) * ch * HOLD_SHAKE_AMP * half;
          }
          if (x < -40 || y < -40 || x > W + 40 || y > H + 40) continue;
          var strength = rip;
          if (mouse.infl > 0.001) {
            var d = Math.hypot(x - mouse.x, y - mouse.y);
            strength = Math.max(strength, (1 - smooth(0, mr, d)) * mouse.infl * 2.5);
          }
          var isDot = g.ch === null || g.thr <= strength;
          // ambient hop: in each word one letter drops to a dot, and the gap jumps to another letter every tick
          if (!isDot && !reduce && g.wl > 1 && fract(Math.sin(g.wid * 5.17) * 43758.5453) < HOP_WORDS) {
            var tk = Math.floor(time * HOP_HZ + fract(Math.sin(g.wid * 3.31) * 4375.5453) * 7);
            if (Math.floor(fract(Math.sin(g.wid * 12.9898 + tk * 78.233) * 43758.5453) * g.wl) === g.wi) isDot = true;
          }
          if (!isDot && ch > 0.001) isDot = fract(Math.sin(g.seed * 91.7 + tick * 7.31) * 43758.5453) <= ch * HOLD_GLITCH_FRAC;
          if (isDot) {
            var dd = dotD * (1 + rip * RIPPLE_BOOST);
            ctx.beginPath(); ctx.arc(x, y, dd / 2, 0, TAU); ctx.fill();
            continue;
          }
          var cell = atlas.map[g.ch]; if (!cell) continue;
          var size = g.sz * k * (1 + rip * RIPPLE_BOOST), rot = -th - Math.PI / 2, co = Math.cos(rot), si = Math.sin(rot);
          ctx.setTransform(dpr * co, dpr * si, -dpr * si, dpr * co, dpr * x, dpr * y);
          ctx.drawImage(atlas.img, cell.sx, cell.sy, CELL, CELL, -size / 2, -size / 2, size, size);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
      }
      ctx.globalAlpha = 1;
    }

    function setLabel() {
      label.textContent = !holding ? "Click & hold" : (charged ? "Release" : "Keep holding");
    }

    function frame(now) {
      raf = 0;
      if (!alive) return;
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      time += dt;
      mouse.infl += (mouse.target - mouse.infl) * (1 - Math.exp(-6 * dt));
      var f = 1 - Math.exp(-14 * dt);
      mouse.x += (mouse.tx - mouse.x) * f; mouse.y += (mouse.ty - mouse.y) * f;
      // hold dynamics (same curves as the original)
      if (holding) {
        holdT += dt;
        tv = Math.min(1, tv + dt / 0.9);
        slow = 1 - (1 - slow) * Math.exp(-dt / 4);
        if (!charged && tv >= 1) { charged = true; }
        setLabel();
      } else { tv *= Math.exp(-10 * dt); slow *= Math.exp(-10 * dt); }
      var h = Math.exp(-10 * dt), n = time - releaseAt, releasing = releaseAt >= 0 && n < RIPPLE_DURATION;
      var front = releasing ? RIPPLE_MAX_R * smooth(0, 1, n / RIPPLE_DURATION) + 0.425 : Infinity;
      // scroll velocity spins the rings
      scrollV *= Math.exp(-5 * dt);
      spin += (Math.min(40, Math.abs(scrollV)) - spin) * (1 - Math.exp(-4 * dt));
      var fz = 1 - Math.exp(-14 * dt), ft = 1 - Math.exp(-3 * dt);
      for (var i = 0; i < rings.length; i++) {
        var Rg = rings[i];
        if (holding) { Rg.sRaw += (tv - Rg.sRaw) * fz; Rg.aRaw += (smooth(0, 1, tv) * slow - Rg.aRaw) * fz; }
        else if (!releasing || front >= Rg.s) { Rg.sRaw *= h; Rg.aRaw *= h; }
        var r = smooth(0, 1, Rg.sRaw);
        Rg.charge = r; Rg.gather = Rg.aRaw;
        Rg.hold -= r * Rg.speed * dt;                                    // the spiral freezes while holding
        // ripple twist: rings are pushed along their own direction as the wave passes
        var tw = 0;
        for (var q = 0; q < ripples.length; q++) {
          var el = time - ripples[q].start;
          if (el < 0 || el >= RIPPLE_DURATION) continue;
          var tt = el / RIPPLE_DURATION, wr = RIPPLE_MAX_R * smooth(0, 1, tt);
          var b = (1 - smooth(0, 0.425, Math.abs(Rg.s - wr))) * (smooth(0, 0.22, tt) * (1 - smooth(0.78, 1, tt))) * ripples[q].strength;
          if (b > tw) tw = b;
        }
        Rg.td += (0.55 * tw * (Math.sign(Rg.speed) || 1) + Rg.speed * spin) * dt;
        Rg.tc += (Rg.td - Rg.tc) * ft;
      }
      if (releaseAt >= 0 && n >= RIPPLE_DURATION) releaseAt = -1;
      ripples = ripples.filter(function (r) { return time - r.start < RIPPLE_DURATION; });
      draw();
      schedule();
    }
    function schedule() { if (!raf && alive && visible && !reduce && !document.hidden) raf = requestAnimationFrame(frame); }

    function local(e) { var r = host.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function place(e) { var p = local(e); mouse.tx = p[0]; mouse.ty = p[1]; label.style.left = p[0] + "px"; label.style.top = p[1] + "px"; return p; }
    function onEnter(e) {
      if (e.pointerType === "touch") return;
      var p = place(e); mouse.x = p[0]; mouse.y = p[1]; mouse.target = 1; label.style.opacity = 1;
    }
    function onMove(e) { if (e.pointerType !== "touch") place(e); }
    function release() {
      if (!holding) return;
      holding = false;
      if (charged) {                                  // only a fully charged hold sends a wave
        releaseAt = time;
        ripples.push({ start: time, strength: 0.7 + 0.6 * slow });
        while (ripples.length > 16) ripples.shift();
      }
      charged = false; holdT = 0; setLabel();
      schedule();
    }
    function onLeave() { mouse.target = 0; label.style.opacity = 0; release(); }
    function onDown(e) { if (e.button !== 0 || reduce) return; place(e); holding = true; holdT = 0; charged = false; setLabel(); schedule(); }
    host.addEventListener("pointerenter", onEnter);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointerup", release);
    host.addEventListener("pointercancel", release);

    function onScroll() {
      var now = performance.now(), y = window.scrollY, dtm = Math.max(1, now - lastYT);
      scrollV = Math.max(scrollV, Math.min(40, Math.abs(y - lastY) / dtm * 8)); lastY = y; lastYT = now;
      schedule();
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    var ro = new ResizeObserver(resize); ro.observe(host);
    var io = new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) { last = performance.now(); schedule(); } });
    io.observe(host);
    function onVis() { if (!document.hidden) { last = performance.now(); schedule(); } }
    document.addEventListener("visibilitychange", onVis);

    function fontsThen() {
      if (!document.fonts || !document.fonts.load) return;
      document.fonts.load(fontStr(), text).then(function () { if (alive) { buildAtlas(); draw(); } }, function () {});
    }
    buildAtlas(); resize(); schedule(); fontsThen();

    return {
      setText: function (t) { text = t || text; rings = layout(text); buildAtlas(); time = reduce ? 20 : 0; ripples = reduce ? [] : [{ start: 0, strength: 1 }]; draw(); fontsThen(); },
      dispose: function () {
        alive = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
        document.removeEventListener("visibilitychange", onVis); window.removeEventListener("scroll", onScroll);
        ["pointerenter:onEnter", "pointermove:onMove", "pointerleave:onLeave", "pointerdown:onDown", "pointerup:release", "pointercancel:release"].forEach(function (p) {
          var a = p.split(":"); host.removeEventListener(a[0], { onEnter: onEnter, onMove: onMove, onLeave: onLeave, onDown: onDown, release: release }[a[1]]);
        });
        cv.remove(); label.remove();
      }
    };
  };
})();
