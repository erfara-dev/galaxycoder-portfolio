/* experience.js — owns experience state and guarded transitions. */
(function () {
  "use strict";

  var core = window.ExperienceCore;
  var root = document.documentElement;
  var listeners = [];
  var initialized = false;
  var transitioning = false;
  var activeTransition = null;
  var transitionToken = 0;
  var inertSnapshots = null;
  var themeObserver = null;
  var earthScroll = null;
  var state = { experience: "earth" };

  function emit(previous, reason) {
    var detail = {
      experience: state.experience,
      previous: previous,
      reason: reason
    };
    listeners.slice().forEach(function (listener) {
      try {
        listener(detail);
      } catch (err) {
        if (window.console) window.console.error("[PortfolioExperience] Listener failed:", err);
      }
    });
  }

  function setInert(elements, inert) {
    Array.prototype.forEach.call(elements, function (element) {
      if ("inert" in element) element.inert = inert;
      else element.toggleAttribute("inert", inert);
    });
  }

  function syncInactiveContent() {
    var galaxy = state.experience === "galaxy";
    document.querySelectorAll("[data-experience-action]").forEach(function (button) {
      var action = button.getAttribute("data-experience-action");
      var active = (action === "enter" && !galaxy) || (action === "exit" && galaxy);
      setInert([button], !active);
      button.disabled = transitioning || !active;
    });
    setInert(document.querySelectorAll("[data-celestial-controls], .sky"), galaxy);
  }

  function focusExperienceControl(value) {
    var action = value === "galaxy" ? "exit" : "enter";
    var controls = document.querySelectorAll('[data-experience-action="' + action + '"]');
    for (var i = 0; i < controls.length; i++) {
      if (!controls[i].disabled && controls[i].getClientRects().length) {
        controls[i].focus({ preventScroll: true });
        return;
      }
    }
  }

  function captureEarthScroll() {
    earthScroll = {
      url: window.location.href,
      x: window.scrollX,
      y: window.scrollY
    };
  }

  function restoreEarthScroll() {
    if (!earthScroll) return;
    if (earthScroll.url === window.location.href) {
      var scrollBehavior = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      window.scrollTo(earthScroll.x, earthScroll.y);
      root.style.scrollBehavior = scrollBehavior;
    }
    earthScroll = null;
  }

  function commit(value, reason, persist) {
    if (!core.isValid(value)) {
      if (window.console) window.console.warn("[PortfolioExperience] Ignored invalid experience:", value);
      return false;
    }

    if (value === state.experience) return false;

    var previous = state.experience;
    state.experience = value;
    root.setAttribute("data-experience", value);
    syncInactiveContent();
    if (value === "galaxy") enforceGalaxyTheme();
    else if (previous === "galaxy") restoreEarthTheme();
    if (persist) core.persist(value);
    emit(previous, reason);
    return true;
  }

  function lockInteraction() {
    if (inertSnapshots) return;
    var active = document.activeElement;
    if (active && typeof active.blur === "function") active.blur();
    inertSnapshots = [];
    Array.prototype.forEach.call(document.body.children, function (element) {
      inertSnapshots.push({ element: element, inert: element.hasAttribute("inert") });
      setInert([element], true);
    });
    root.setAttribute("data-experience-transitioning", "");
  }

  function unlockInteraction() {
    if (inertSnapshots) {
      inertSnapshots.forEach(function (snapshot) { setInert([snapshot.element], snapshot.inert); });
      inertSnapshots = null;
    }
    root.removeAttribute("data-experience-transitioning");
  }

  function applyImmediately(value, reason, persist, manageFocus) {
    if (!core.isValid(value)) {
      if (window.console) window.console.warn("[PortfolioExperience] Ignored invalid experience:", value);
      return false;
    }
    if (transitioning || value === state.experience) return false;
    var previous = state.experience;
    if (reason !== "pageshow" && previous === "earth" && value === "galaxy") captureEarthScroll();
    transitioning = true;
    try {
      commit(value, reason, persist);
    } finally {
      transitioning = false;
      syncInactiveContent();
    }
    if (manageFocus !== false) focusExperienceControl(value);
    if (reason !== "pageshow" && value === "earth" && previous === "galaxy") restoreEarthScroll();
    return true;
  }

  function completeTransition(token, value, reason, manageFocus) {
    if (token !== transitionToken) return;
    transitionToken++;
    activeTransition = null;
    transitioning = false;
    unlockInteraction();
    syncInactiveContent();
    if (manageFocus !== false) focusExperienceControl(value);
    if (value === "earth" && reason !== "pageshow") restoreEarthScroll();
  }

  function setExperience(value, options) {
    options = options || {};
    if (!initialized) {
      if (window.console) window.console.warn("[PortfolioExperience] Initialize the module before changing experience.");
      return false;
    }
    if (!core.isValid(value)) {
      if (window.console) window.console.warn("[PortfolioExperience] Ignored invalid experience:", value);
      return false;
    }
    if (transitioning || value === state.experience) return false;

    var previous = state.experience;
    var reason = "api";
    if (options.instant === true) return applyImmediately(value, reason, true, true);

    if (!window.ExperienceTransition || typeof window.ExperienceTransition.run !== "function") {
      var missingError = new Error("ExperienceTransition must load before PortfolioExperience.");
      if (window.console) window.console.error("[PortfolioExperience]", missingError);
      return false;
    }

    if (previous === "earth" && value === "galaxy") captureEarthScroll();
    transitioning = true;
    var token = ++transitionToken;
    lockInteraction();
    syncInactiveContent();

    function finish() {
      completeTransition(token, value, reason, true);
    }

    try {
      activeTransition = window.ExperienceTransition.run(value === "galaxy" ? "launch" : "return", {
        commit: function () {
          if (token === transitionToken) commit(value, reason, true);
        },
        complete: finish,
        error: function (error) {
          if (window.console) window.console.error("[PortfolioExperience] Transition failed:", error);
          if (token === transitionToken && state.experience !== value) commit(value, reason, true);
          finish();
        },
        cancel: finish
      });
    } catch (error) {
      if (window.console) window.console.error("[PortfolioExperience] Could not start transition:", error);
      if (token === transitionToken && state.experience !== value) commit(value, reason, true);
      finish();
    }
    return true;
  }

  function enforceGalaxyTheme() {
    if (root.getAttribute("data-experience") !== "galaxy" || root.getAttribute("data-theme") === "dark") return;
    root.classList.remove("phase-fade");
    root.setAttribute("data-theme", "dark");
  }

  function restoreEarthTheme() {
    if (!window.Celestial || !window.CelestialPhase) return;
    var phase = window.CelestialPhase.getState().settled;
    if (window.Celestial.PHASES[phase]) window.Celestial.env.apply(phase);
  }

  function restoreFromSession(event) {
    if (!event.persisted) return;
    var saved = core.read();
    if (core.isValid(saved)) {
      if (saved === state.experience) {
        root.setAttribute("data-experience", saved);
        syncInactiveContent();
        enforceGalaxyTheme();
      } else {
        applyImmediately(saved, "pageshow", false, false);
      }
    }
  }

  function init() {
    if (initialized) return;
    if (!core) throw new Error("ExperienceCore must load before PortfolioExperience.");

    var initial = core.read();
    if (!core.isValid(initial)) initial = root.getAttribute("data-experience");
    if (!core.isValid(initial)) initial = "earth";
    state.experience = initial;
    root.setAttribute("data-experience", initial);
    enforceGalaxyTheme();
    syncInactiveContent();

    window.addEventListener("pageshow", restoreFromSession);
    document.addEventListener("click", onExperienceControl);
    themeObserver = new MutationObserver(enforceGalaxyTheme);
    themeObserver.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    initialized = true;
  }

  function onExperienceControl(event) {
    var target = event.target;
    if (!target || typeof target.closest !== "function") return;
    var button = target.closest("[data-experience-action]");
    if (!button || button.disabled || transitioning) return;
    var action = button.getAttribute("data-experience-action");
    if (action === "enter") enter();
    else if (action === "exit") exit();
  }

  function onChange(listener) {
    if (typeof listener !== "function") return function () {};
    listeners.push(listener);
    return function () {
      listeners = listeners.filter(function (registered) { return registered !== listener; });
    };
  }

  function destroy() {
    if (!initialized) return;
    window.removeEventListener("pageshow", restoreFromSession);
    document.removeEventListener("click", onExperienceControl);
    if (themeObserver) { themeObserver.disconnect(); themeObserver = null; }
    transitionToken++;
    if (activeTransition) { activeTransition.cancel(); activeTransition = null; }
    transitioning = false;
    unlockInteraction();
    syncInactiveContent();
    listeners = [];
    initialized = false;
  }

  function enter(options) {
    return setExperience("galaxy", options);
  }

  function exit(options) {
    return setExperience("earth", options);
  }

  window.PortfolioExperience = {
    init: init,
    getState: function () { return state.experience; },
    setExperience: setExperience,
    onChange: onChange,
    destroy: destroy
  };
  window.Experience = { enter: enter, exit: exit };
})();
