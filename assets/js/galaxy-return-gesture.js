/* galaxy-return-gesture.js — deliberate Galaxy Home swipe-to-return adapter. */
(function () {
  "use strict";

  var root = document.documentElement;
  var body = document.body;
  var initialized = false;
  var moduleAbort = null;
  var gestureAbort = null;
  var stateObserver = null;
  var gesture = null;
  var active = false;
  var LOCK_DISTANCE = 12;
  var DIRECTION_RATIO = 1.5;
  var RETURN_DISTANCE = 120;

  function isInteractiveTarget(target) {
    if (!target || typeof target.closest !== "function") return true;
    return !!target.closest("a, button, input, select, textarea, form, [contenteditable]:not([contenteditable='false']), [role='button'], [role='link']");
  }

  function isScrollableAncestor(target) {
    for (var element = target; element && element !== body; element = element.parentElement) {
      var style = window.getComputedStyle(element);
      if ((style.overflowY === "auto" || style.overflowY === "scroll") &&
          element.scrollHeight > element.clientHeight + 1) return true;
    }
    return false;
  }

  function isAvailable() {
    return body.getAttribute("data-page") === "home" &&
      root.getAttribute("data-experience") === "galaxy" &&
      !root.hasAttribute("data-experience-transitioning") &&
      root.hasAttribute("data-galaxy-return-enabled") &&
      !document.hidden &&
      window.scrollY <= 0 &&
      !document.querySelector(".mobile-menu.is-open");
  }

  function clearGesture() {
    if (gestureAbort) {
      gestureAbort.abort();
      gestureAbort = null;
    }
    gesture = null;
  }

  function cancel() {
    clearGesture();
  }

  function touchById(list, identifier) {
    for (var i = 0; list && i < list.length; i++) {
      if (list[i].identifier === identifier) return list[i];
    }
    return null;
  }

  function onTouchMove(event) {
    if (!gesture) return;
    if (!isAvailable()) {
      cancel();
      return;
    }
    if (event.touches.length !== 1) {
      cancel();
      return;
    }

    var touch = touchById(event.touches, gesture.identifier);
    if (!touch) {
      cancel();
      return;
    }

    var dx = touch.clientX - gesture.startX;
    var dy = touch.clientY - gesture.startY;
    var absX = Math.abs(dx);

    if (!gesture.locked) {
      if (dy <= -LOCK_DISTANCE && -dy >= absX * DIRECTION_RATIO) {
        gesture.locked = true;
      } else if (Math.abs(dy) >= LOCK_DISTANCE || absX >= LOCK_DISTANCE) {
        cancel();
        return;
      } else {
        return;
      }
    } else if (dy > 0 || (absX >= LOCK_DISTANCE && -dy < absX * DIRECTION_RATIO)) {
      cancel();
      return;
    }

    if (event.cancelable) event.preventDefault();
    gesture.armed = -dy - LOCK_DISTANCE >= RETURN_DISTANCE;
  }

  function onTouchEnd(event) {
    if (!gesture) return;
    var endedTouch = touchById(event.changedTouches, gesture.identifier);
    var stillTracked = touchById(event.touches, gesture.identifier);
    if (!endedTouch || stillTracked || event.touches.length !== 0 || !isAvailable() ||
        !gesture.locked || !gesture.armed) {
      cancel();
      return;
    }

    clearGesture();
    if (!window.Experience || typeof window.Experience.exit !== "function") {
      throw new Error("Experience.exit() is required for the Galaxy return gesture.");
    }
    if (!window.Experience.exit() && window.console) {
      window.console.warn("[GalaxyReturnGesture] The Earth return request was rejected.");
    }
  }

  function onTouchStart(event) {
    if (gesture) {
      if (event.touches.length !== 1) cancel();
      return;
    }
    if (event.touches.length !== 1 || !isAvailable() ||
        !event.target || !event.target.closest || !event.target.closest("main") ||
        isInteractiveTarget(event.target) || isScrollableAncestor(event.target)) return;

    var touch = event.touches[0];
    gesture = {
      identifier: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      locked: false,
      armed: false
    };
    gestureAbort = new AbortController();
    document.addEventListener("touchmove", onTouchMove, {
      capture: true,
      passive: false,
      signal: gestureAbort.signal
    });
    document.addEventListener("touchend", onTouchEnd, {
      capture: true,
      passive: true,
      signal: gestureAbort.signal
    });
    document.addEventListener("touchcancel", cancel, {
      capture: true,
      passive: true,
      signal: gestureAbort.signal
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) cancel();
    }, { signal: gestureAbort.signal });
    window.addEventListener("blur", cancel, { signal: gestureAbort.signal });
    window.addEventListener("orientationchange", cancel, { signal: gestureAbort.signal });
    window.addEventListener("pagehide", cancel, { signal: gestureAbort.signal });
  }

  function syncActivation() {
    var shouldBeActive = body.getAttribute("data-page") === "home" &&
      root.getAttribute("data-experience") === "galaxy" &&
      !root.hasAttribute("data-experience-transitioning");
    if (shouldBeActive === active) return;
    active = shouldBeActive;

    if (active) {
      root.setAttribute("data-galaxy-return-enabled", "");
      document.addEventListener("touchstart", onTouchStart, {
        capture: true,
        passive: true,
        signal: moduleAbort.signal
      });
    } else {
      cancel();
      root.removeAttribute("data-galaxy-return-enabled");
      document.removeEventListener("touchstart", onTouchStart, true);
    }
  }

  function init() {
    if (initialized || body.getAttribute("data-page") !== "home") return;
    initialized = true;
    moduleAbort = new AbortController();
    stateObserver = new MutationObserver(syncActivation);
    stateObserver.observe(root, {
      attributes: true,
      attributeFilter: ["data-experience", "data-experience-transitioning"]
    });
    syncActivation();
  }

  function destroy() {
    if (!initialized) return;
    cancel();
    if (moduleAbort) { moduleAbort.abort(); moduleAbort = null; }
    if (stateObserver) { stateObserver.disconnect(); stateObserver = null; }
    root.removeAttribute("data-galaxy-return-enabled");
    active = false;
    initialized = false;
  }

  window.GalaxyReturnGesture = { init: init, destroy: destroy };
})();
