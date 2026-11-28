// monoapp.uk. Everything here is an enhancement: without it the page reads the same, with a
// still dot grid.

(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Dot grid --------------------------------------------------------------------------
  // The app's cursorGrid.js: dots near the pointer are pushed aside and warm towards the
  // accent, then ease back. Resting dots are drawn as one path, so a frame costs a fill
  // per moving dot rather than one per dot on the screen.
  function initDotGrid() {
    if (reduceMotion || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    var GRID = 18;
    var RADIUS = 1;
    var REACH = 84;
    var PUSH = 16;
    var RETURN_EASE = 0.16;
    var POINTER_EASE = 0.28;
    var TAU = Math.PI * 2;

    var canvas = document.createElement("canvas");
    var context = canvas.getContext("2d");
    if (!context) return;
    canvas.className = "dot-grid";
    canvas.setAttribute("aria-hidden", "true");
    document.body.prepend(canvas);
    document.body.setAttribute("data-grid", "");

    var dots = [];
    var cols = 0;
    var rows = 0;
    var awake = new Set();
    var frame = 0;
    var active = false;
    var pointer = { x: -1e4, y: -1e4, tx: -1e4, ty: -1e4 };
    var base = [0, 0, 0];
    var accent = [252, 57, 57];

    function channels(css) {
      return (css.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
    }

    // The dots are the text colour at 14%, like --line.
    function readColours() {
      var probe = document.createElement("span");
      probe.style.color = "var(--accent)";
      document.body.append(probe);
      accent = channels(getComputedStyle(probe).color);
      probe.remove();
      base = channels(getComputedStyle(document.body).color);
    }

    function colour(glow) {
      var mix = function (n) { return Math.round(base[n] + (accent[n] - base[n]) * glow); };
      return "rgba(" + mix(0) + "," + mix(1) + "," + mix(2) + "," + (0.14 + 0.86 * glow) + ")";
    }

    function layout() {
      var ratio = Math.min(window.devicePixelRatio || 1, 2);
      var width = window.innerWidth;
      var height = window.innerHeight;
      canvas.width = Math.ceil(width * ratio);
      canvas.height = Math.ceil(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);

      cols = Math.ceil(width / GRID) + 1;
      rows = Math.ceil(height / GRID) + 1;
      dots = new Array(cols * rows);
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var x = 1 + c * GRID;
          var y = 1 + r * GRID;
          dots[r * cols + c] = { x: x, y: y, cx: x, cy: y, glow: 0 };
        }
      }
      awake.clear();
      draw();
    }

    function draw() {
      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
      context.fillStyle = colour(0);
      context.beginPath();
      for (var i = 0; i < dots.length; i++) {
        var dot = dots[i];
        if (awake.has(dot)) continue;
        context.moveTo(dot.x + RADIUS, dot.y);
        context.arc(dot.x, dot.y, RADIUS, 0, TAU);
      }
      context.fill();
      awake.forEach(function (dot) {
        context.fillStyle = colour(dot.glow);
        context.beginPath();
        context.arc(dot.cx, dot.cy, RADIUS * (1 + dot.glow * 1.4), 0, TAU);
        context.fill();
      });
    }

    // Wakes the dots within reach of the pointer. They sleep again once they're home.
    function wake() {
      var c0 = Math.max(0, Math.floor((pointer.x - REACH) / GRID));
      var c1 = Math.min(cols - 1, Math.ceil((pointer.x + REACH) / GRID));
      var r0 = Math.max(0, Math.floor((pointer.y - REACH) / GRID));
      var r1 = Math.min(rows - 1, Math.ceil((pointer.y + REACH) / GRID));
      for (var r = r0; r <= r1; r++) {
        for (var c = c0; c <= c1; c++) {
          var dot = dots[r * cols + c];
          if (Math.hypot(dot.x - pointer.x, dot.y - pointer.y) < REACH) awake.add(dot);
        }
      }
    }

    function tick() {
      frame = 0;
      if (document.hidden) return;
      pointer.x += (pointer.tx - pointer.x) * POINTER_EASE;
      pointer.y += (pointer.ty - pointer.y) * POINTER_EASE;
      var moving = active && (Math.abs(pointer.tx - pointer.x) > 0.05 || Math.abs(pointer.ty - pointer.y) > 0.05);
      if (active) wake();

      awake.forEach(function (dot) {
        var tx = dot.x;
        var ty = dot.y;
        var glow = 0;
        if (active) {
          var dx = dot.x - pointer.x;
          var dy = dot.y - pointer.y;
          var distance = Math.hypot(dx, dy);
          if (distance < REACH) {
            var force = Math.pow(1 - distance / REACH, 2);
            var angle = Math.atan2(dy, dx);
            tx += Math.cos(angle) * force * PUSH;
            ty += Math.sin(angle) * force * PUSH;
            glow = force;
          }
        }
        dot.cx += (tx - dot.cx) * RETURN_EASE;
        dot.cy += (ty - dot.cy) * RETURN_EASE;
        dot.glow += (glow - dot.glow) * POINTER_EASE;

        var settled = Math.abs(tx - dot.cx) < 0.05 && Math.abs(ty - dot.cy) < 0.05 && Math.abs(glow - dot.glow) < 0.01;
        if (!settled) moving = true;
        else if (glow === 0) awake.delete(dot);
      });

      draw();
      if (moving) frame = requestAnimationFrame(tick);
    }

    function request() {
      if (!frame) frame = requestAnimationFrame(tick);
    }

    window.addEventListener("pointermove", function (event) {
      active = true;
      pointer.tx = event.clientX;
      pointer.ty = event.clientY;
      request();
    }, { passive: true });

    document.documentElement.addEventListener("pointerleave", function () {
      active = false;
      request();
    });

    window.addEventListener("resize", layout);

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) return;
      active = false;
      layout();
    });

    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
      readColours();
      draw();
    });

    readColours();
    layout();
  }

  // Cascade ---------------------------------------------------------------------------
  // A grid below the fold hides its cards, then brings them in in reading order once it's
  // scrolled to. A grid already on screen is left as it is.
  function initCascade(grids) {
    if (reduceMotion || !("IntersectionObserver" in window)) return;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var grid = entry.target;
        if (!entry.isIntersecting) {
          grid.setAttribute("data-cascade", "");
          return;
        }
        if (grid.hasAttribute("data-cascade")) grid.setAttribute("data-shown", "");
        observer.unobserve(grid);
      });
    }, { rootMargin: "0px 0px -15% 0px" });

    grids.forEach(function (grid) {
      Array.prototype.forEach.call(grid.children, function (child, n) {
        child.style.setProperty("--i", n);
      });
      observer.observe(grid);
    });
  }

  initDotGrid();
  initCascade(document.querySelectorAll(".grid, .points"));
})();
