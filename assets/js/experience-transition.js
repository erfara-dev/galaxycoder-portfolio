/* experience-transition.js — reusable Earth/Galaxy transition choreography. */
(function () {
  "use strict";

  var activeRun = null;
  var motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var NORMAL_DURATION = { launch: 2550, return: 2600 };
  var REDUCED_DURATION = 420;
  var COVER_FADE_IN_END = 0.1;
  var REVEAL_START = 0.9;
  /* The destination is committed while the layer is still fully opaque (sky/space reach 1 at 0.84),
     a little before the reveal starts, so a late frame can never expose the outgoing page. */
  var COMMIT_PROGRESS = 0.86;
  var REDUCED_COMMIT_PROGRESS = 0.5;
  var EMBER_COUNT = 10;
  var ASTEROID_PATH = { fromX: 92, fromY: -16, toX: -22, toY: 112 };   // vw / vh
  var scriptSrc = document.currentScript && document.currentScript.src ? document.currentScript.src : "";
  var preloaded = false;

  function assetUrl(name) {
    try {
      return new URL("../images/galaxy/" + name, scriptSrc || document.baseURI).href;
    } catch (err) {
      return "assets/images/galaxy/" + name;
    }
  }

  function clamp(value) { return Math.max(0, Math.min(1, value)); }
  function smooth(value) {
    value = clamp(value);
    return value * value * (3 - 2 * value);
  }
  function span(value, start, end) { return smooth((value - start) / (end - start)); }
  function lerp(from, to, amount) { return from + (to - from) * amount; }
  function fract(value) { return value - Math.floor(value); }
  function curtain(progress) {
    return span(progress, 0, COVER_FADE_IN_END) * (1 - span(progress, REVEAL_START, 1));
  }

  /* Every pose carries every field, so the renderer never has to guess. */
  function neutral(progress) {
    return {
      p: progress,
      cover: 0, sky: 0, indigo: 0, space: 0, clouds: 0, cloudX: 0, glow: 0, wash: 0,
      ignition: 0, rocketY: 0, rocketOpacity: 0, rocketScale: 1, thrust: 0, trail: 0,
      astX: ASTEROID_PATH.fromX, astY: ASTEROID_PATH.fromY, astScale: 0.4, astRot: 0,
      astOpacity: 0, heat: 0, limbRise: 0, limb: 0
    };
  }

  function sample(kind, progress) {
    if (kind !== "launch" && kind !== "return") throw new Error("Unknown experience transition: " + kind);
    progress = clamp(progress);
    var pose = neutral(progress);
    pose.cover = curtain(progress);
    if (kind === "launch") {
      pose.sky = 1 - span(progress, 0.18, 0.46);
      pose.indigo = span(progress, 0.18, 0.48) * (1 - span(progress, 0.53, 0.76));
      pose.space = span(progress, 0.53, 0.84);
      pose.clouds = 1 - span(progress, 0.27, 0.66);
      pose.cloudX = -36 * span(progress, 0.26, 0.78);
      pose.ignition = span(progress, 0.12, 0.19) * (1 - span(progress, 0.29, 0.43));
      pose.rocketY = -118 * span(progress, 0.2, 0.83);
      pose.rocketOpacity = span(progress, 0.16, 0.23) * (1 - span(progress, 0.79, 0.9));
      pose.rocketScale = 1 - 0.42 * span(progress, 0.34, 0.86);
      pose.thrust = span(progress, 0.13, 0.22) * (1 - span(progress, 0.76, 0.88));
      pose.trail = span(progress, 0.2, 0.62) * (1 - span(progress, 0.8, 0.9));
      return pose;
    }

    var travel = clamp((progress - 0.1) / 0.76);
    var eased = 0.6 * travel + 0.4 * smooth(travel);
    pose.sky = span(progress, 0.43, 0.84);
    pose.indigo = span(progress, 0.18, 0.48) * (1 - span(progress, 0.62, 0.9));
    pose.space = 1 - span(progress, 0.17, 0.64);
    pose.clouds = span(progress, 0.55, 0.84);
    pose.cloudX = 24 * span(progress, 0.61, 0.96);
    pose.glow = span(progress, 0.3, 0.5) * (1 - span(progress, 0.62, 0.82));
    pose.astX = lerp(ASTEROID_PATH.fromX, ASTEROID_PATH.toX, eased);
    pose.astY = lerp(ASTEROID_PATH.fromY, ASTEROID_PATH.toY, eased);
    pose.astScale = lerp(0.42, 2.3, Math.pow(travel, 1.5));
    pose.astRot = -52 * travel;
    pose.astOpacity = span(progress, 0.1, 0.16) * (1 - span(progress, 0.8, 0.87));
    pose.heat = span(progress, 0.2, 0.42) * (1 - span(progress, 0.74, 0.86));
    pose.limb = span(progress, 0.2, 0.45) * (1 - span(progress, 0.68, 0.86));
    pose.limbRise = 82 * span(progress, 0.2, 0.8);
    return pose;
  }

  function sampleReduced(kind, progress) {
    if (kind !== "launch" && kind !== "return") throw new Error("Unknown experience transition: " + kind);
    progress = clamp(progress);
    var pose = neutral(progress);
    pose.cover = 1;
    pose.wash = progress < 0.5 ? smooth(progress * 2) : 1 - smooth((progress - 0.5) * 2);
    pose.washKind = kind;
    return pose;
  }

  var ROCKET_SVG =
    '<svg viewBox="0 0 120 190" focusable="false">' +
      '<defs>' +
        '<linearGradient id="et-hull" x1="0" x2="1"><stop offset="0" stop-color="#9fb2cf"/><stop offset=".38" stop-color="#ffffff"/><stop offset=".72" stop-color="#dbe5f6"/><stop offset="1" stop-color="#7f93b5"/></linearGradient>' +
        '<linearGradient id="et-nose" x1="0" x2="1"><stop offset="0" stop-color="#0a7aa8"/><stop offset=".45" stop-color="#6fd4ff"/><stop offset="1" stop-color="#0a6890"/></linearGradient>' +
        '<linearGradient id="et-fin" x1="0" x2="1"><stop offset="0" stop-color="#0b7cae"/><stop offset="1" stop-color="#075a80"/></linearGradient>' +
        '<radialGradient id="et-port" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#8fdcff"/><stop offset=".45" stop-color="#12304f"/><stop offset="1" stop-color="#06101e"/></radialGradient>' +
      '</defs>' +
      '<path d="M44 112 24 150l-2 14 22-12z" fill="url(#et-fin)"/>' +
      '<path d="M76 112l20 38 2 14-22-12z" fill="url(#et-fin)"/>' +
      '<path d="M56 130h8v34h-8z" fill="#0a6890"/>' +
      '<path d="M50 156h20l5 12H45z" fill="#2a3552"/>' +
      '<path d="M60 8C45 30 41 62 42 118c0 8 2 14 5 18h26c3-4 5-10 5-18 1-56-3-88-18-110Z" fill="url(#et-hull)" stroke="#a8b8d4" stroke-width=".8"/>' +
      '<path d="M60 8C52 20 47 34 45.4 50h29.2C73 34 68 20 60 8Z" fill="url(#et-nose)"/>' +
      '<path d="M43 112h34v5H43z" fill="#0b7cae" opacity=".9"/>' +
      '<circle cx="60" cy="74" r="10.5" fill="#0b6f9a"/>' +
      '<circle cx="60" cy="74" r="8" fill="url(#et-port)" stroke="#bfeaff" stroke-width="1.2"/>' +
      '<path d="M55 71.5c1.5-2.4 4-3.4 6.4-3" stroke="#e6f8ff" stroke-width="1.3" stroke-linecap="round" fill="none" opacity=".85"/>' +
      '<text x="60" y="102" text-anchor="middle" fill="#0a5a80" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" letter-spacing="1">1246</text>' +
      '<path d="M50 136h20" stroke="#8da2c4" stroke-width="1"/>' +
    '</svg>';

  function embers(count) {
    var html = "";
    for (var i = 0; i < count; i++) html += "<b></b>";
    return html;
  }

  function createLayer(kind) {
    var layer = document.createElement("div");
    layer.className = "experience-transition";
    layer.setAttribute("data-kind", kind);
    layer.setAttribute("aria-hidden", "true");
    var html =
      '<div class="experience-transition__base"></div>' +
      '<div class="experience-transition__sky"></div>' +
      '<div class="experience-transition__indigo"></div>' +
      '<div class="experience-transition__space"></div>';
    if (kind === "return") html += '<div class="experience-transition__limb"></div>';
    html +=
      '<div class="experience-transition__clouds"><i></i><i></i><i></i></div>' +
      '<div class="experience-transition__glow"></div>';
    if (kind === "launch") {
      html +=
        '<div class="experience-transition__rocket">' +
          '<span class="experience-transition__trail"></span>' +
          '<span class="experience-transition__engine-glow"></span>' +
          '<span class="experience-transition__flame"><i></i><i></i></span>' +
          '<span class="experience-transition__embers">' + embers(EMBER_COUNT) + '</span>' +
          ROCKET_SVG +
        '</div>';
    } else {
      html +=
        '<div class="experience-transition__asteroid">' +
          '<span class="experience-transition__ast-trail">' +
            '<i class="streak"></i><i class="streak streak--core"></i>' + embers(EMBER_COUNT) +
          '</span>' +
          '<span class="experience-transition__ast-body">' +
            '<i class="plasma"></i>' +
            '<img class="rock" alt="" decoding="async" draggable="false" src="' + assetUrl("asteroid.webp") + '">' +
          '</span>' +
        '</div>';
    }
    html += '<div class="experience-transition__wash"></div>';
    layer.innerHTML = html;
    layer.__embers = Array.prototype.slice.call(layer.querySelectorAll(".experience-transition__embers b, .experience-transition__ast-trail b"));
    layer.__vars = {};
    document.body.appendChild(layer);
    return layer;
  }

  function setVar(layer, name, value) {
    if (layer.__vars[name] === value) return;
    layer.__vars[name] = value;
    layer.style.setProperty(name, value);
  }

  function renderEmbers(layer, pose, kind) {
    var list = layer.__embers;
    if (!list || !list.length) return;
    var strength = kind === "launch" ? pose.thrust * (0.35 + 0.65 * pose.trail + pose.ignition) : pose.heat;
    for (var i = 0; i < list.length; i++) {
      var phase = fract(pose.p * 4.2 + i / list.length);
      var drift = Math.sin(i * 7.3 + phase * 3.4) * (3 + phase * 22);
      var node = list[i];
      var alpha = Math.max(0, (1 - phase) * strength);
      if (kind === "launch") {
        node.style.transform = "translate3d(" + drift.toFixed(1) + "px," + (phase * 190).toFixed(1) + "px,0) scale(" + (1 - phase * 0.55).toFixed(2) + ")";
      } else {
        var along = phase * 52;                      // vmax, along the trail
        node.style.transform = "translate3d(" + along.toFixed(2) + "vmax," + (drift * 0.9).toFixed(1) + "px,0) scale(" + (1 - phase * 0.5).toFixed(2) + ")";
      }
      node.style.opacity = alpha.toFixed(3);
    }
  }

  function render(layer, pose) {
    var kind = layer.getAttribute("data-kind");
    setVar(layer, "--et-cover", String(pose.cover));
    setVar(layer, "--et-sky", String(pose.sky));
    setVar(layer, "--et-indigo", String(pose.indigo));
    setVar(layer, "--et-space", String(pose.space));
    setVar(layer, "--et-clouds", String(pose.clouds));
    setVar(layer, "--et-cloud-x", pose.cloudX + "vw");
    setVar(layer, "--et-cloud-x-far", pose.cloudX * -0.75 + "vw");
    setVar(layer, "--et-cloud-x-near", pose.cloudX * 0.45 + "vw");
    setVar(layer, "--et-glow", String(pose.glow));
    setVar(layer, "--et-wash", String(pose.wash));
    if (kind === "launch") {
      setVar(layer, "--et-ignition", String(pose.ignition));
      setVar(layer, "--et-rocket-y", pose.rocketY + "vh");
      setVar(layer, "--et-rocket-opacity", String(pose.rocketOpacity));
      setVar(layer, "--et-rocket-scale", String(pose.rocketScale));
      setVar(layer, "--et-thrust", String(pose.thrust));
      setVar(layer, "--et-trail", String(pose.trail));
      setVar(layer, "--et-flicker", (0.88 + 0.12 * Math.sin(pose.p * 170)).toFixed(3));
    } else {
      var w = window.innerWidth || 1, h = window.innerHeight || 1;
      var angle = Math.atan2((ASTEROID_PATH.toY - ASTEROID_PATH.fromY) / 100 * h, (ASTEROID_PATH.toX - ASTEROID_PATH.fromX) / 100 * w);
      setVar(layer, "--et-ast-x", pose.astX.toFixed(2) + "vw");
      setVar(layer, "--et-ast-y", pose.astY.toFixed(2) + "vh");
      setVar(layer, "--et-ast-scale", pose.astScale.toFixed(3));
      setVar(layer, "--et-ast-rot", pose.astRot.toFixed(2) + "deg");
      setVar(layer, "--et-ast-opacity", pose.astOpacity.toFixed(3));
      setVar(layer, "--et-ast-angle", (angle * 180 / Math.PI + 180).toFixed(2) + "deg");
      setVar(layer, "--et-heat", pose.heat.toFixed(3));
      setVar(layer, "--et-limb", pose.limb.toFixed(3));
      setVar(layer, "--et-limb-rise", pose.limbRise.toFixed(2) + "vh");
    }
    renderEmbers(layer, pose, kind);
    if (pose.washKind) layer.setAttribute("data-wash-kind", pose.washKind);
  }

  function run(kind, hooks) {
    if (kind !== "launch" && kind !== "return") throw new Error("Unknown experience transition: " + kind);
    if (activeRun) throw new Error("An experience transition is already running.");
    hooks = hooks || {};

    var layer = createLayer(kind);
    var reduced = !!(motionQuery && motionQuery.matches);
    var start = null;
    var reducedFadeStart = null;
    var reducedFadeFrom = 1;
    var frame = 0;
    var ended = false;
    var committed = false;
    var lastPose = null;
    var duration = reduced ? REDUCED_DURATION : NORMAL_DURATION[kind];

    function removeMotionListener() {
      if (!motionQuery || !onMotionChange) return;
      if (motionQuery.removeEventListener) motionQuery.removeEventListener("change", onMotionChange);
      else if (motionQuery.removeListener) motionQuery.removeListener(onMotionChange);
    }

    function cleanup() {
      window.cancelAnimationFrame(frame);
      removeMotionListener();
      if (layer.parentNode) layer.parentNode.removeChild(layer);
      if (activeRun === handle) activeRun = null;
    }

    function fail(error) {
      if (ended) return;
      ended = true;
      cleanup();
      if (typeof hooks.error === "function") {
        try { hooks.error(error); } catch (callbackError) {
          if (window.console) window.console.error("[ExperienceTransition] Error handler failed:", callbackError);
        }
      } else if (window.console) {
        window.console.error("[ExperienceTransition] Transition failed:", error);
      }
    }

    function commit() {
      if (committed) return;
      committed = true;
      if (typeof hooks.commit === "function") hooks.commit();
    }

    function draw(pose) {
      lastPose = pose;
      render(layer, pose);
    }

    function finish() {
      if (ended) return;
      try {
        draw(reduced ? sampleReduced(kind, 1) : sample(kind, 1));
        commit();
      } catch (error) {
        fail(error);
        return;
      }
      ended = true;
      cleanup();
      if (typeof hooks.complete === "function") {
        try { hooks.complete(); } catch (error) {
          if (window.console) window.console.error("[ExperienceTransition] Completion handler failed:", error);
        }
      }
    }

    function onMotionChange(event) {
      if (!event.matches || reduced || ended) return;
      reduced = true;
      reducedFadeStart = performance.now();
      reducedFadeFrom = lastPose ? lastPose.cover : 1;
    }

    function step(now) {
      if (ended) return;
      if (reducedFadeStart !== null) {
        var fadeProgress = clamp((now - reducedFadeStart) / REDUCED_DURATION);
        var fadePose = lastPose || sample(kind, 0);
        try {
          if (fadeProgress < 0.5) {
            fadePose.cover = reducedFadeFrom + (1 - reducedFadeFrom) * smooth(fadeProgress * 2);
          } else {
            fadePose.cover = 1 - smooth((fadeProgress - 0.5) * 2);
            commit();
          }
          draw(fadePose);
        } catch (error) { fail(error); return; }
        if (fadeProgress >= 1) { finish(); return; }
      } else {
        if (start === null) start = now;
        var progress = clamp((now - start) / duration);
        var pose = reduced ? sampleReduced(kind, progress) : sample(kind, progress);
        try {
          draw(pose);
          if (reduced ? progress >= REDUCED_COMMIT_PROGRESS : progress >= COMMIT_PROGRESS) commit();
        } catch (error) { fail(error); return; }
        if (progress >= 1) { finish(); return; }
      }
      frame = window.requestAnimationFrame(step);
    }

    var handle = {
      cancel: function () {
        if (ended) return;
        ended = true;
        cleanup();
        if (typeof hooks.cancel === "function") hooks.cancel();
      }
    };
    activeRun = handle;

    try {
      draw(reduced ? sampleReduced(kind, 0) : sample(kind, 0));
      if (motionQuery) {
        if (motionQuery.addEventListener) motionQuery.addEventListener("change", onMotionChange);
        else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
      }
      frame = window.requestAnimationFrame(step);
    } catch (error) {
      fail(error);
      throw error;
    }
    return handle;
  }

  /* Decode the Galaxy backdrop and asteroid before they are needed so neither pops in mid-flight. */
  function init() {
    if (preloaded) return;
    preloaded = true;
    var warm = function () {
      ["milky-way.webp", "asteroid.webp"].forEach(function (name) {
        var image = new Image();
        image.decoding = "async";
        image.src = assetUrl(name);
      });
    };
    if (window.requestIdleCallback) window.requestIdleCallback(warm, { timeout: 2500 });
    else window.setTimeout(warm, 600);
  }

  window.ExperienceTransition = {
    init: init,
    sample: sample,
    sampleReduced: sampleReduced,
    run: run
  };
})();
