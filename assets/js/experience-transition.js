/* experience-transition.js — reusable Earth/Galaxy transition choreography. */
(function () {
  "use strict";

  var activeRun = null;
  var motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var NORMAL_DURATION = { launch: 2550, return: 2050 };
  var REDUCED_DURATION = 420;
  var COVER_FADE_IN_END = 0.1;
  var REVEAL_START = 0.9;
  var REDUCED_COMMIT_PROGRESS = 0.5;

  function clamp(value) { return Math.max(0, Math.min(1, value)); }
  function smooth(value) {
    value = clamp(value);
    return value * value * (3 - 2 * value);
  }
  function span(value, start, end) { return smooth((value - start) / (end - start)); }
  function curtain(progress) {
    return span(progress, 0, COVER_FADE_IN_END) * (1 - span(progress, REVEAL_START, 1));
  }

  function sample(kind, progress) {
    if (kind !== "launch" && kind !== "return") throw new Error("Unknown experience transition: " + kind);
    progress = clamp(progress);
    if (kind === "launch") {
      return {
        cover: curtain(progress),
        sky: 1 - span(progress, 0.18, 0.46),
        indigo: span(progress, 0.18, 0.48) * (1 - span(progress, 0.53, 0.76)),
        space: span(progress, 0.53, 0.84),
        clouds: 1 - span(progress, 0.27, 0.66),
        cloudX: -36 * span(progress, 0.26, 0.78),
        ignition: span(progress, 0.12, 0.19) * (1 - span(progress, 0.29, 0.43)),
        rocketY: -118 * span(progress, 0.2, 0.83),
        rocketOpacity: span(progress, 0.16, 0.23) * (1 - span(progress, 0.79, 0.9)),
        glow: 0,
        wash: 0
      };
    }

    return {
      cover: curtain(progress),
      sky: span(progress, 0.43, 0.84),
      indigo: span(progress, 0.18, 0.48) * (1 - span(progress, 0.62, 0.9)),
      space: 1 - span(progress, 0.17, 0.64),
      clouds: span(progress, 0.55, 0.84),
      cloudX: 24 * span(progress, 0.61, 0.96),
      ignition: 0,
      rocketY: 0,
      rocketOpacity: 0,
      glow: span(progress, 0.12, 0.24) * (1 - span(progress, 0.48, 0.72)),
      wash: 0
    };
  }

  function sampleReduced(kind, progress) {
    if (kind !== "launch" && kind !== "return") throw new Error("Unknown experience transition: " + kind);
    progress = clamp(progress);
    var cover = progress < 0.5 ? smooth(progress * 2) : 1 - smooth((progress - 0.5) * 2);
    return {
      cover: 1,
      sky: 0,
      indigo: 0,
      space: 0,
      clouds: 0,
      cloudX: 0,
      ignition: 0,
      rocketY: 0,
      rocketOpacity: 0,
      glow: 0,
      wash: cover,
      washKind: kind
    };
  }

  function createLayer(kind) {
    var layer = document.createElement("div");
    layer.className = "experience-transition";
    layer.setAttribute("data-kind", kind);
    layer.setAttribute("aria-hidden", "true");
    layer.innerHTML =
      '<div class="experience-transition__sky"></div>' +
      '<div class="experience-transition__indigo"></div>' +
      '<div class="experience-transition__space"></div>' +
      '<div class="experience-transition__clouds"><i></i><i></i><i></i></div>' +
      '<div class="experience-transition__glow"></div>' +
      '<div class="experience-transition__rocket"><span></span><svg viewBox="0 0 48 88" focusable="false"><path d="M24 2C14 14 12 28 12 47h24C36 28 34 14 24 2Z" fill="#eef5ff"/><path d="M12 38 3 55l9-3M36 38l9 17-9-3" fill="#aebee0"/><circle cx="24" cy="31" r="6" fill="#7389b8"/><path d="M18 48h12v18H18z" fill="#d9e5ff"/><path d="M20 66 24 86l4-20" fill="#ffb766"/></svg></div>' +
      '<div class="experience-transition__wash"></div>';
    document.body.appendChild(layer);
    return layer;
  }

  function render(layer, pose) {
    layer.style.setProperty("--et-cover", String(pose.cover));
    layer.style.setProperty("--et-sky", String(pose.sky));
    layer.style.setProperty("--et-indigo", String(pose.indigo));
    layer.style.setProperty("--et-space", String(pose.space));
    layer.style.setProperty("--et-clouds", String(pose.clouds));
    layer.style.setProperty("--et-cloud-x", pose.cloudX + "vw");
    layer.style.setProperty("--et-cloud-x-far", pose.cloudX * -0.75 + "vw");
    layer.style.setProperty("--et-cloud-x-near", pose.cloudX * 0.45 + "vw");
    layer.style.setProperty("--et-ignition", String(pose.ignition));
    layer.style.setProperty("--et-rocket-y", pose.rocketY + "vh");
    layer.style.setProperty("--et-rocket-opacity", String(pose.rocketOpacity));
    layer.style.setProperty("--et-glow", String(pose.glow));
    layer.style.setProperty("--et-wash", String(pose.wash));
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
          if (reduced ? progress >= REDUCED_COMMIT_PROGRESS : progress >= REVEAL_START) commit();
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

  function init() {}

  window.ExperienceTransition = {
    init: init,
    sample: sample,
    sampleReduced: sampleReduced,
    run: run
  };
})();
