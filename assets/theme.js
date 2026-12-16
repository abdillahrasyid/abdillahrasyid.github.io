/* Light / dark toggle (sun / moon icon). First visit follows the system setting; a manual choice is saved in this browser. */
(function () {
  var KEY = "ra-mode", root = document.documentElement, mq = window.matchMedia && matchMedia("(prefers-color-scheme: dark)");
  function saved() { try { var v = localStorage.getItem(KEY); return v === "light" || v === "dark" ? v : null; } catch (e) { return null; } }
  function current() { return saved() || (mq && mq.matches ? "dark" : "light"); }
  function apply() { root.setAttribute("data-mode", current()); }
  apply();
  if (mq && mq.addEventListener) mq.addEventListener("change", apply);
  var SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  document.addEventListener("DOMContentLoaded", function () {
    var top = document.querySelector(".awards") || document.querySelector(".top"); if (!top) return;
    var b = document.createElement("button"); b.type = "button"; b.className = "modebtn";
    function paint() { var d = current() === "dark"; b.innerHTML = d ? SUN : MOON; b.setAttribute("aria-label", d ? "Switch to light mode" : "Switch to dark mode"); }
    b.addEventListener("click", function () {
      try { localStorage.setItem(KEY, current() === "dark" ? "light" : "dark"); } catch (e) {}
      var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!document.startViewTransition || reduce) { apply(); paint(); return; }
      // pixel reveal: the new theme spreads from the icon as a circle whose edge breaks up into fading square pixels
      var r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      var CELL = 7, S = 4, BAND = 170, FADE = 70, DUR = 3600, start = null;
      var cols = Math.ceil(innerWidth / CELL), rows = Math.ceil(innerHeight / CELL);
      var end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + BAND + FADE;
      var cv = document.createElement("canvas"); cv.width = cols * S; cv.height = rows * S; var cx = cv.getContext("2d");
      var seed = []; for (var q = 0; q < cols * rows; q++) seed.push(Math.random());
      function ease(p) { return p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; }
      function draw(p) {
        var R = end * ease(p);
        cx.clearRect(0, 0, cv.width, cv.height);
        for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++) {
          var d = Math.hypot((i + .5) * CELL - x, (j + .5) * CELL - y);
          var a = (R - seed[j * cols + i] * BAND - d) / FADE;
          if (a <= 0) continue;
          cx.globalAlpha = a >= 1 ? 1 : Math.round(a * 4) / 4;   // stepped fade reads as pixel particles, not a blur
          cx.fillRect(i * S, j * S, S, S);
        }
        root.style.setProperty("--mask", "url(" + cv.toDataURL() + ")");
      }
      function frame(now) {
        if (start === null) start = now;
        var p = Math.min(1, (now - start) / DUR);
        draw(p);
        if (p < 1) requestAnimationFrame(frame);
      }
      draw(0);
      var t = document.startViewTransition(function () { apply(); paint(); });
      t.ready.then(function () {
        // a no-op animation on the snapshot keeps the transition alive for the whole ripple
        root.animate({ opacity: [1, 1] }, { duration: DUR + 60, pseudoElement: "::view-transition-new(root)" });
        requestAnimationFrame(frame);
      }, function () {});
      t.finished.then(function () { root.style.removeProperty("--mask"); }, function () { root.style.removeProperty("--mask"); });
    });
    paint(); top.appendChild(b);
  });
})();
