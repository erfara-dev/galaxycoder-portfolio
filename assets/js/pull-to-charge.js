/* pull-to-charge.js — charging feedback and central Experience integration. */
(function () {
  "use strict";

  var body = document.body;
  var initialized = false;
  var indicator = null;
  var meter = null;
  var label = null;
  var value = null;
  var status = null;
  var hideTimer = null;
  var showFrame = null;
  var subscriptions = [];

  function setCharge(progress, armed) {
    if (!indicator) return;
    window.clearTimeout(hideTimer);
    hideTimer = null;
    indicator.hidden = false;
    indicator.classList.remove("is-returning");
    indicator.style.setProperty("--charge-progress", String(progress));
    indicator.style.setProperty("--charge-scale", String(0.82 + progress * 0.18));
    meter.setAttribute("aria-valuenow", String(Math.round(progress * 100)));
    label.textContent = armed ? "Release to launch" : "Pull down to charge";
    if (!indicator.classList.contains("is-visible") && showFrame === null) {
      showFrame = window.requestAnimationFrame(function () {
        showFrame = null;
        if (indicator && !indicator.hidden) indicator.classList.add("is-visible");
      });
    }
  }

  function setArmed(detail) {
    if (!indicator) return;
    indicator.classList.toggle("is-armed", detail.armed);
    if (detail.armed) status.textContent = "Ready — release to launch";
    else status.textContent = "";
    label.textContent = detail.armed ? "Release to launch" : "Pull down to charge";
  }

  function resetIndicator(detail, announce) {
    if (!indicator) return;
    if (detail && detail.armed && announce) status.textContent = "Launch canceled";
    else status.textContent = "";
    indicator.classList.remove("is-visible", "is-armed");
    indicator.classList.add("is-returning");
    indicator.style.setProperty("--charge-progress", "0");
    indicator.style.setProperty("--charge-scale", "0.82");
    meter.setAttribute("aria-valuenow", "0");
    label.textContent = "Pull down to charge";
    if (showFrame !== null) {
      window.cancelAnimationFrame(showFrame);
      showFrame = null;
    }
    window.clearTimeout(hideTimer);
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    hideTimer = window.setTimeout(function () {
      if (!indicator) return;
      indicator.hidden = true;
      indicator.classList.remove("is-returning");
      hideTimer = null;
    }, reduce ? 40 : 240);
  }

  function onRelease() {
    resetIndicator(null, false);
    if (!window.Experience || typeof window.Experience.enter !== "function") {
      throw new Error("Experience.enter() is required for Pull-to-Charge.");
    }
    if (!window.Experience.enter() && window.console) {
      window.console.warn("[PullToCharge] The Galaxy entry request was rejected.");
    }
  }

  function createIndicator() {
    indicator = document.createElement("div");
    indicator.className = "pull-charge";
    indicator.hidden = true;
    indicator.setAttribute("data-pull-charge", "");
    indicator.innerHTML =
      '<span class="pull-charge__glyph" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><circle cx="12" cy="12" r="2.5"></circle><ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(-32 12 12)"></ellipse><circle cx="20" cy="7" r="1.5"></circle></svg></span>' +
      '<span class="pull-charge__copy"><span class="pull-charge__label">Pull down to charge</span><span class="pull-charge__track"><i></i></span></span>' +
      '<span class="pull-charge__value" aria-hidden="true">0%</span>';
    meter = indicator.querySelector(".pull-charge__track");
    meter.setAttribute("role", "progressbar");
    meter.setAttribute("aria-label", "Galaxy launch charge");
    meter.setAttribute("aria-valuemin", "0");
    meter.setAttribute("aria-valuemax", "100");
    meter.setAttribute("aria-valuenow", "0");
    label = indicator.querySelector(".pull-charge__label");
    value = indicator.querySelector(".pull-charge__value");
    body.appendChild(indicator);

    status = document.createElement("span");
    status.className = "visually-hidden";
    status.setAttribute("data-pull-charge-status", "");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("aria-atomic", "true");
    body.appendChild(status);
  }

  function init() {
    if (initialized || body.getAttribute("data-page") !== "home") return;
    if (!window.PullGesture || typeof window.PullGesture.on !== "function") {
      throw new Error("PullGesture must load before PullToCharge.");
    }
    initialized = true;
    createIndicator();
    subscriptions.push(window.PullGesture.on("charge", function (detail) {
      setCharge(detail.progress, detail.armed);
      value.textContent = Math.round(detail.progress * 100) + "%";
    }));
    subscriptions.push(window.PullGesture.on("armed", setArmed));
    subscriptions.push(window.PullGesture.on("release", onRelease));
    subscriptions.push(window.PullGesture.on("cancel", function (detail) {
      resetIndicator(detail, true);
    }));
  }

  function destroy() {
    if (!initialized) return;
    subscriptions.forEach(function (unsubscribe) { unsubscribe(); });
    subscriptions = [];
    window.clearTimeout(hideTimer);
    if (showFrame !== null) window.cancelAnimationFrame(showFrame);
    if (indicator && indicator.parentNode) indicator.parentNode.removeChild(indicator);
    if (status && status.parentNode) status.parentNode.removeChild(status);
    indicator = meter = label = value = status = null;
    hideTimer = showFrame = null;
    initialized = false;
  }

  window.PullToCharge = { init: init, destroy: destroy };
})();
