/*!
 * scroll_snake.js — wide pink gradient scroll-driven ribbon (SVG + GSAP ScrollTrigger)
 *
 * - Injects a fixed SVG layer behind content (z-index: -1, pointer-events: none).
 * - Smooth round-capped strokes with a soft #FF99D2 -> #FF80C6 gradient and subtle
 *   #E58EBE inner fold shading, moving across the page strictly with scroll.
 */
export function initScrollSnake({ signal } = {}) {
  if (signal?.aborted) return;

  /* ───────────── CONFIG ───────────── */
  var CONFIG = {
    FOLD_SHADOW: "#E58EBE",
    BEHIND: true,
    REDUCED_MOTION: "static",
    GSAP_URL: "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js",
    ST_URL: "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js"
  };

  var LIGHT_STOPS = [
    { offset: "0%",   color: "#FFB3E0", opacity: "0.92" },
    { offset: "40%",  color: "#FF99D2", opacity: "0.98" },
    { offset: "75%",  color: "#FF91CE", opacity: "1" },
    { offset: "100%", color: "#FF7FC6", opacity: "1" }
  ];

  /* ───────────── TRAJECTORY (deterministic wandering sweeps) ───────────── */
  var PTS = [
    // 1: enters from the LEFT edge low on screen, sweeps smoothly across & bends up on the right
    [-0.45, 0.80], [-0.10, 0.72], [0.22, 0.84], [0.54, 0.96], [0.84, 0.86],
    [1.02, 0.58], [0.98, 0.30],
    // 2: wide graceful S-sweep across the upper half
    [0.76, 0.16], [0.46, 0.32], [0.20, 0.18], [-0.04, 0.36],
    // 3: glides off the left edge and sweeps below the viewport
    [-0.22, 0.68], [-0.45, 1.10], [-0.28, 1.52], [0.14, 1.74],
    [0.74, 1.70], [1.22, 1.44], [1.40, 1.04],
    // 4: re-enters from the RIGHT edge, meanders leftwards, then sweeps out the top
    [1.24, 0.68], [0.96, 0.50], [0.68, 0.62], [0.42, 0.50], [0.18, 0.64],
    [0.02, 0.44], [-0.04, 0.18], [0.22, -0.02], [0.54, -0.18], [0.86, -0.46],
    [1.14, -0.88], [1.34, -1.34]
  ];

  /* ───────────── HELPERS ───────────── */
  var NS = "http://www.w3.org/2000/svg";
  var state = { W: 0, H: 0, L: 0, body: 0, p: 0 };
  var svg, measurePath, grad, layers = [], foldLayers = [], tween;
  var LAYERS = 12, TAIL_WIDTH = 0.24;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // Uniform Catmull-Rom -> cubic Bézier path string, scaled to current viewport
  function buildD(W, H) {
    var n = PTS.length, d = "";
    function P(i) { i = clamp(i, 0, n - 1); return [PTS[i][0] * W, PTS[i][1] * H]; }
    var s = P(0);
    d = "M" + s[0].toFixed(1) + " " + s[1].toFixed(1);
    for (var i = 0; i < n - 1; i++) {
      var p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      d += "C" +
        (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + " " + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + " " +
        (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + " " + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + " " +
        p2[0].toFixed(1) + " " + p2[1].toFixed(1);
    }
    return d;
  }

  function layout() {
    var W = window.innerWidth, H = window.innerHeight;
    state.W = W; state.H = H;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);

    var d = buildD(W, H);
    var base = clamp(W * 0.19 + 20, 80, 320);

    measurePath.setAttribute("d", d);
    state.L = measurePath.getTotalLength();
    state.body = 1.6 * W + 0.9 * H;

    for (var i = 0; i < layers.length; i++) {
      layers[i].el.setAttribute("d", d);
      layers[i].el.setAttribute("stroke-width", (base * layers[i].w).toFixed(1));
    }
    for (var j = 0; j < foldLayers.length; j++) {
      foldLayers[j].el.setAttribute("d", d);
      foldLayers[j].el.setAttribute("stroke-width", (base * foldLayers[j].w).toFixed(1));
    }

    render(state.p);
  }

  function render(p) {
    state.p = p;
    if (document.documentElement.dataset.theme === "dark") return;
    var total = state.L + state.body;
    var head = p * total;
    var b = Math.min(state.L, head);
    var aMin = Math.max(0, head - state.body);

    if (b - aMin < 2) {
      for (var h = 0; h < layers.length; h++) layers[h].el.style.visibility = "hidden";
      for (var f = 0; f < foldLayers.length; f++) foldLayers[f].el.style.visibility = "hidden";
      return;
    }

    // Orient the pink gradient along the visible ribbon from trailing tail to leading curve
    var pTail = measurePath.getPointAtLength(aMin);
    var pHead = measurePath.getPointAtLength(b);
    grad.setAttribute("x1", pTail.x.toFixed(1));
    grad.setAttribute("y1", pTail.y.toFixed(1));
    grad.setAttribute("x2", pHead.x.toFixed(1));
    grad.setAttribute("y2", pHead.y.toFixed(1));

    for (var i = 0; i < layers.length; i++) {
      var ly = layers[i];
      var a = Math.max(0, head - state.body * ly.c);
      var len = b - a;
      if (len < 1) { ly.el.style.visibility = "hidden"; continue; }
      ly.el.style.visibility = "visible";
      ly.el.style.strokeDasharray = len + " " + (state.L + 1000);
      ly.el.style.strokeDashoffset = -a;
    }

    // Soft inner-fold shadow sits along the trailing section beneath the leading curve
    for (var j = 0; j < foldLayers.length; j++) {
      var fl = foldLayers[j];
      var fa = Math.max(0, head - state.body * fl.cStart);
      var fb = Math.min(state.L, Math.max(0, head - state.body * fl.cEnd));
      var flen = fb - fa;
      if (flen < 1) { fl.el.style.visibility = "hidden"; continue; }
      fl.el.style.visibility = "visible";
      fl.el.style.strokeDasharray = flen + " " + (state.L + 1000);
      fl.el.style.strokeDashoffset = -fa;
    }
  }

  function svgEl(tag, attrs) {
    var el = document.createElementNS(NS, tag);
    if (attrs) {
      for (var k in attrs) el.setAttribute(k, attrs[k]);
    }
    return el;
  }

  function syncThemeVisibility() {
    if (!svg) return;
    var isDark = document.documentElement.dataset.theme === "dark";
    svg.style.display = isDark ? "none" : "block";
    if (!isDark && state.L > 0) render(state.p);
  }

  function injectSVG() {
    layers = [];
    foldLayers = [];
    state = { W: 0, H: 0, L: 0, body: 0, p: 0 };
    tween = null;

    svg = svgEl("svg", {
      "aria-hidden": "true",
      "focusable": "false",
      "preserveAspectRatio": "none",
      "data-scroll-snake": ""
    });
    var s = svg.style;
    s.position = "fixed"; s.top = "0"; s.left = "0";
    s.width = "100%"; s.height = "100%";
    s.overflow = "hidden"; s.pointerEvents = "none";
    s.zIndex = CONFIG.BEHIND ? "-1" : "2147483000";
    s.display = "block"; s.margin = "0"; s.padding = "0"; s.border = "0";
    s.contain = "strict";

    var defs = svgEl("defs");
    grad = svgEl("linearGradient", {
      id: "scroll-ribbon-grad",
      gradientUnits: "userSpaceOnUse"
    });
    LIGHT_STOPS.forEach(function (stop) {
      grad.appendChild(svgEl("stop", {
        offset: stop.offset,
        "stop-color": stop.color,
        "stop-opacity": stop.opacity
      }));
    });
    defs.appendChild(grad);
    svg.appendChild(defs);

    measurePath = svgEl("path", { fill: "none", stroke: "none" });
    svg.appendChild(measurePath);

    // Tapered ribbon body layers (widest near head, smooth taper to tail)
    for (var i = LAYERS - 1; i >= 0; i--) {
      var t = i / (LAYERS - 1);
      var el = svgEl("path", {
        fill: "none",
        stroke: "url(#scroll-ribbon-grad)",
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      });
      el.style.visibility = "hidden";
      svg.appendChild(el);
      layers.push({
        el: el,
        w: 1 - (1 - TAIL_WIDTH) * t,
        c: Math.pow((i + 1) / LAYERS, 0.85)
      });
    }

    // Subtle tapered fold shading along the mid-ribbon curve
    for (var f = 0; f < 4; f++) {
      var ft = f / 3;
      var fel = svgEl("path", {
        fill: "none",
        stroke: CONFIG.FOLD_SHADOW,
        "stroke-opacity": (0.14 + ft * 0.10).toFixed(2),
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      });
      fel.style.visibility = "hidden";
      svg.appendChild(fel);
      foldLayers.push({
        el: fel,
        w: 0.14 - ft * 0.03,
        cStart: 0.56 - ft * 0.06,
        cEnd: 0.18 + ft * 0.03
      });
    }

    syncThemeVisibility();
    if (typeof MutationObserver !== "undefined") {
      var obs = new MutationObserver(syncThemeVisibility);
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      signal?.addEventListener("abort", function () { obs.disconnect(); }, { once: true });
    }

    document.body.appendChild(svg);
  }

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var el = document.createElement("script");
      el.src = src; el.async = false;
      el.onload = res; el.onerror = function () { rej(new Error("Failed to load " + src)); };
      document.head.appendChild(el);
    });
  }

  function ensureGSAP() {
    var p = window.gsap ? Promise.resolve() : loadScript(CONFIG.GSAP_URL);
    return p.then(function () {
      return window.ScrollTrigger ? null : loadScript(CONFIG.ST_URL);
    });
  }

  /* ───────────── INIT ───────────── */
  function start() {
    if (signal?.aborted) return;
    var mq = window.matchMedia("(prefers-reduced-motion: reduce)");

    if (mq.matches) {
      if (CONFIG.REDUCED_MOTION === "hide") return;
      injectSVG(); layout();
      render(0.42);
      var rt;
      window.addEventListener("resize", function () {
        clearTimeout(rt); rt = setTimeout(function () { layout(); render(0.42); }, 120);
      }, { signal });
      signal?.addEventListener("abort", function () {
        clearTimeout(rt);
        if (svg) svg.remove();
      }, { once: true });
      return;
    }

    ensureGSAP().then(function () {
      if (signal?.aborted) return;
      var gsap = window.gsap, ScrollTrigger = window.ScrollTrigger;
      gsap.registerPlugin(ScrollTrigger);
      injectSVG();
      layout();

      var proxy = { p: 0 };
      tween = gsap.to(proxy, {
        p: 1,
        ease: "none",
        onUpdate: function () { render(proxy.p); },
        scrollTrigger: {
          trigger: document.documentElement,
          start: 0,
          end: "max",
          scrub: true,
          invalidateOnRefresh: false
        }
      });

      var timer, lastW = window.innerWidth, lastH = window.innerHeight;
      window.addEventListener("resize", function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
          var w = window.innerWidth, h = window.innerHeight;
          if (w === lastW && Math.abs(h - lastH) < 150) return;
          lastW = w; lastH = h;
          layout();
        }, 120);
      }, { signal });

      var onChange = function (e) {
        if (e.matches) {
          if (tween && tween.scrollTrigger) tween.scrollTrigger.kill();
          if (tween) tween.kill();
          render(0.42);
        }
      };
      if (mq.addEventListener) mq.addEventListener("change", onChange, { signal });
      else if (mq.addListener) mq.addListener(onChange);

      signal?.addEventListener("abort", function () {
        clearTimeout(timer);
        if (tween && tween.scrollTrigger) tween.scrollTrigger.kill();
        if (tween) tween.kill();
        if (svg) svg.remove();
      }, { once: true });
    }).catch(function (err) {
      if (window.console) console.warn("[scroll-snake]", err.message);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true, signal });
  } else {
    start();
  }
}
