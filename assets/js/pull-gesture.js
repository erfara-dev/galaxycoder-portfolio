/* pull-gesture.js — Home-only single-touch pull recognition. */
(function () {
  "use strict";

  var root = document.documentElement;
  var body = document.body;
  var listeners = {};
  var initialized = false;
  var moduleAbort = null;
  var gestureAbort = null;
  var experienceObserver = null;
  var gesture = null;
  var lastScrollAt = 0;
  var QUIET_AFTER_SCROLL_MS = 160;
  var LOCK_DISTANCE = 10;
  var DIRECTION_RATIO = 1.5;
  var CHARGE_DISTANCE = 220;
  var DISARM_PROGRESS = 0.92;

  function on(name, listener) {
    if (typeof listener !== "function") return function () {};
    (listeners[name] = listeners[name] || []).push(listener);
    return function () {
      listeners[name] = (listeners[name] || []).filter(function (registered) { return registered !== listener; });
    };
  }

  function emit(name, detail) {
    (listeners[name] || []).slice().forEach(function (listener) {
      try {
        listener(detail || {});
      } catch (error) {
        if (window.console) window.console.error("[PullGesture] " + name + " listener failed:", error);
      }
    });
  }

  function touchById(list, identifier) {
    if (!list) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].identifier === identifier) return list[i];
    }
    return null;
  }

  function menuIsOpen() {
    return !!document.querySelector(".mobile-menu.is-open");
  }

  function isScrollableAncestor(target) {
    for (var element = target; element && element !== body; element = element.parentElement) {
      var style = window.getComputedStyle(element);
      if ((style.overflowY === "auto" || style.overflowY === "scroll") &&
          element.scrollHeight > element.clientHeight + 1) return true;
    }
    return false;
  }

  function isInteractiveTarget(target) {
    if (!target || typeof target.closest !== "function") return true;
    return !!target.closest("a, button, input, select, textarea, form, [contenteditable]:not([contenteditable='false']), [role='button'], [role='link']");
  }

  function isAvailable() {
    return body.getAttribute("data-page") === "home" &&
      root.getAttribute("data-experience") === "earth" &&
      !root.hasAttribute("data-experience-transitioning") &&
      !document.hidden &&
      window.scrollY <= 0 &&
      !menuIsOpen();
  }

  function syncOverscrollBehavior() {
    var earthHome = body.getAttribute("data-page") === "home" &&
      root.getAttribute("data-experience") === "earth" &&
      !root.hasAttribute("data-experience-transitioning");
    root.toggleAttribute("data-pull-charge-enabled", earthHome);
  }

  function onExperienceStateChange() {
    syncOverscrollBehavior();
    if (gesture && !isAvailable()) cancel("experience-changed");
  }

  function clearGesture() {
    if (gestureAbort) {
      gestureAbort.abort();
      gestureAbort = null;
    }
    gesture = null;
  }

  function cancel(reason) {
    if (!gesture) return;
    var detail = { reason: reason, progress: gesture.progress, armed: gesture.armed };
    clearGesture();
    emit("cancel", detail);
  }

  function charge(progress) {
    var wasArmed = gesture.armed;
    gesture.progress = progress;
    if (!gesture.armed && progress >= 1) gesture.armed = true;
    else if (gesture.armed && progress < DISARM_PROGRESS) gesture.armed = false;

    emit("charge", { progress: progress, armed: gesture.armed });
    if (wasArmed !== gesture.armed) emit("armed", { armed: gesture.armed, progress: progress });
  }

  function preventLockedMove(event) {
    if (event.cancelable) event.preventDefault();
  }

  function onTouchMove(event) {
    if (!gesture) return;
    if (!isAvailable()) {
      cancel("context-changed");
      return;
    }
    if (event.touches.length !== 1) {
      cancel("multi-touch");
      return;
    }

    var touch = touchById(event.touches, gesture.identifier);
    if (!touch) {
      cancel("tracking-lost");
      return;
    }

    var dx = touch.clientX - gesture.startX;
    var dy = touch.clientY - gesture.startY;
    var absX = Math.abs(dx);

    if (!gesture.locked) {
      if (dy >= LOCK_DISTANCE && dy >= absX * DIRECTION_RATIO) {
        gesture.locked = true;
      } else if (Math.abs(dy) >= LOCK_DISTANCE || absX >= LOCK_DISTANCE) {
        cancel("ambiguous-intent");
        return;
      } else {
        return;
      }
    } else {
      if (dy < 0) {
        cancel("direction-changed");
        return;
      }
      if (absX >= LOCK_DISTANCE && dy < absX * DIRECTION_RATIO) {
        cancel("horizontal-intent");
        return;
      }
    }

    preventLockedMove(event);
    var distance = Math.max(0, dy - LOCK_DISTANCE);
    charge(Math.min(1, Math.pow(distance / CHARGE_DISTANCE, 1.2)));
  }

  function onTouchEnd(event) {
    if (!gesture) return;
    var endedTouch = touchById(event.changedTouches, gesture.identifier);
    var stillTracked = touchById(event.touches, gesture.identifier);
    if (!endedTouch || stillTracked || event.touches.length !== 0) {
      cancel(stillTracked ? "multi-touch" : "tracking-lost");
      return;
    }
    if (!isAvailable()) {
      cancel("context-changed");
      return;
    }
    if (!gesture.locked || !gesture.armed) {
      cancel("released-unarmed");
      return;
    }

    var detail = { progress: gesture.progress };
    clearGesture();
    emit("release", detail);
  }

  function onTouchStart(event) {
    if (gesture) {
      if (event.touches.length !== 1) cancel("multi-touch");
      return;
    }
    if (event.touches.length !== 1 || !isAvailable() || isInteractiveTarget(event.target) ||
        isScrollableAncestor(event.target)) return;
    if (lastScrollAt && Date.now() - lastScrollAt < QUIET_AFTER_SCROLL_MS) return;

    var touch = event.touches[0];
    gesture = {
      identifier: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      locked: false,
      progress: 0,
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
    document.addEventListener("touchcancel", function () { cancel("touchcancel"); }, {
      capture: true,
      passive: true,
      signal: gestureAbort.signal
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) cancel("document-hidden");
    }, { signal: gestureAbort.signal });
    window.addEventListener("blur", function () { cancel("window-blur"); }, { signal: gestureAbort.signal });
    window.addEventListener("orientationchange", function () { cancel("orientation-change"); }, { signal: gestureAbort.signal });
    window.addEventListener("pagehide", function () { cancel("page-hide"); }, { signal: gestureAbort.signal });

  }

  function init() {
    if (initialized || body.getAttribute("data-page") !== "home") return;
    initialized = true;
    moduleAbort = new AbortController();
    syncOverscrollBehavior();
    experienceObserver = new MutationObserver(onExperienceStateChange);
    experienceObserver.observe(root, {
      attributes: true,
      attributeFilter: ["data-experience", "data-experience-transitioning"]
    });
    document.addEventListener("touchstart", onTouchStart, {
      capture: true,
      passive: true,
      signal: moduleAbort.signal
    });
    window.addEventListener("scroll", function () { lastScrollAt = Date.now(); }, {
      passive: true,
      signal: moduleAbort.signal
    });
  }

  function destroy() {
    if (!initialized) return;
    cancel("destroy");
    if (moduleAbort) { moduleAbort.abort(); moduleAbort = null; }
    if (experienceObserver) { experienceObserver.disconnect(); experienceObserver = null; }
    root.removeAttribute("data-pull-charge-enabled");
    listeners = {};
    initialized = false;
  }

  window.PullGesture = { init: init, on: on, destroy: destroy };
})();
