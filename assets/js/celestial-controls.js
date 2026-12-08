/* celestial-controls.js — the Automatic / Manual switch and the four-phase selector
   that sit directly beneath the Dual Celestial Clock.

   Pure view + input: all decisions live in CelestialPhase (celestial-phase.js).
     • Automatic: the phase selector is hidden and phase buttons are disabled.
     • Manual:    the phase selector is shown; the chosen phase stays highlighted.
   State is exposed with aria-pressed, and changes are announced through a polite live region. */
(function () {
  "use strict";

  function init() {
    var box = document.querySelector("[data-celestial-controls]");
    var ctl = window.CelestialPhase, C = window.Celestial;
    if (!box || !ctl || !C || box.getAttribute("data-ready") === "true") return;
    box.setAttribute("data-ready", "true");

    var infoButton = document.querySelector("[data-clock-info-toggle]");
    var infoPanel = document.querySelector("[data-clock-info-panel]");
    var infoClose = document.querySelector("[data-clock-info-close]");
    var infoAbort = null;
    var infoFrame = null;
    var infoTimer = null;
    var infoToken = 0;

    var modeBtns = Array.prototype.slice.call(box.querySelectorAll("[data-mode-btn]"));
    var phaseBtns = Array.prototype.slice.call(box.querySelectorAll("[data-phase-btn]"));
    var group = box.querySelector("[data-phase-group]");
    var phaseWrap = box.querySelector("[data-phase-wrap]");
    var live = box.querySelector("[data-cc-live]");

    function positionInfoPanel() {
      if (!infoButton || !infoPanel || infoPanel.hidden) return;
      var trigger = infoButton.getBoundingClientRect();
      var host = infoPanel.offsetParent;
      var hostRect = host ? host.getBoundingClientRect() : { left: 0, top: 0 };
      var hero = infoPanel.closest(".hero");
      var heroRect = hero ? hero.getBoundingClientRect() : { left: 0, right: window.innerWidth, top: 0, bottom: window.innerHeight };
      var margin = 12;
      var minLeft = Math.max(margin, heroRect.left + margin);
      var maxRight = Math.max(minLeft, Math.min(window.innerWidth - margin, heroRect.right - margin));
      var minTop = Math.max(margin, heroRect.top + margin);
      var maxBottom = Math.min(window.innerHeight - margin, heroRect.bottom - margin);
      var availableHeight = Math.max(120, maxBottom - minTop);
      infoPanel.style.maxHeight = Math.min(availableHeight, window.innerHeight * 0.7, 512) + "px";
      infoPanel.style.maxWidth = Math.max(160, maxRight - minLeft) + "px";
      var panel = infoPanel.getBoundingClientRect();
      var left = trigger.left + trigger.width / 2 - panel.width / 2;
      var top = trigger.bottom + 8;
      var spaceBelow = maxBottom - top;
      var spaceAbove = trigger.top - minTop - 8;

      left = Math.max(minLeft, Math.min(left, maxRight - panel.width));
      if (panel.height > spaceBelow && panel.height > spaceAbove) {
        infoPanel.style.maxHeight = Math.max(120, Math.max(spaceBelow, spaceAbove)) + "px";
        panel = infoPanel.getBoundingClientRect();
      }
      if (panel.height > spaceBelow && spaceAbove > spaceBelow) {
        top = trigger.top - panel.height - 8;
      }
      top = Math.max(minTop, Math.min(top, maxBottom - panel.height));

      infoPanel.style.left = Math.round(left - hostRect.left + (host ? host.scrollLeft : 0)) + "px";
      infoPanel.style.top = Math.round(top - hostRect.top + (host ? host.scrollTop : 0)) + "px";
    }

    function finishInfoClose() {
      if (!infoPanel || infoPanel.classList.contains("is-open")) return;
      window.clearTimeout(infoTimer);
      infoTimer = null;
      infoPanel.hidden = true;
      infoAbort = null;
    }

    function closeInfoPanel(restoreFocus) {
      if (!infoPanel || infoPanel.hidden || infoButton.getAttribute("aria-expanded") !== "true") return;
      infoToken++;
      if (infoFrame !== null) {
        window.cancelAnimationFrame(infoFrame);
        infoFrame = null;
      }
      infoButton.setAttribute("aria-expanded", "false");
      infoPanel.setAttribute("aria-hidden", "true");
      infoPanel.inert = true;
      infoPanel.classList.remove("is-open");
      if (infoAbort) {
        infoAbort.abort();
        infoAbort = null;
      }
      window.clearTimeout(infoTimer);
      infoTimer = window.setTimeout(finishInfoClose, 200);
      if (restoreFocus) infoButton.focus({ preventScroll: true });
    }

    function openInfoPanel() {
      if (!infoButton || !infoPanel || infoButton.getAttribute("aria-expanded") === "true") return;
      var token = ++infoToken;
      window.clearTimeout(infoTimer);
      infoTimer = null;
      infoPanel.hidden = false;
      infoPanel.inert = false;
      infoPanel.setAttribute("aria-hidden", "false");
      positionInfoPanel();
      infoButton.setAttribute("aria-expanded", "true");
      infoAbort = new AbortController();

      document.addEventListener("pointerdown", function (event) {
        if (!infoPanel.contains(event.target) && !infoButton.contains(event.target)) {
          closeInfoPanel(false);
        }
      }, { capture: true, signal: infoAbort.signal });
      document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
          event.preventDefault();
          closeInfoPanel(true);
        }
      }, { signal: infoAbort.signal });
      window.addEventListener("resize", positionInfoPanel, { passive: true, signal: infoAbort.signal });
      window.addEventListener("scroll", positionInfoPanel, { capture: true, passive: true, signal: infoAbort.signal });
      if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", positionInfoPanel, { passive: true, signal: infoAbort.signal });
        window.visualViewport.addEventListener("scroll", positionInfoPanel, { passive: true, signal: infoAbort.signal });
      }
      infoFrame = window.requestAnimationFrame(function () {
        infoFrame = null;
        if (token === infoToken && !infoPanel.hidden) infoPanel.classList.add("is-open");
      });
    }

    if (infoButton && infoPanel && infoClose) {
      infoButton.addEventListener("click", function (event) {
        event.stopPropagation();
        if (infoButton.getAttribute("aria-expanded") !== "true") openInfoPanel();
        else closeInfoPanel(false);
      });
      infoClose.addEventListener("click", function (event) {
        event.stopPropagation();
        closeInfoPanel(true);
      });
      infoPanel.addEventListener("transitionend", finishInfoClose);
    }

    function paint() {
      var st = ctl.getState();
      var manual = st.mode === "manual";
      if (phaseWrap) {
        phaseWrap.setAttribute("aria-hidden", manual ? "false" : "true");
        if (manual) phaseWrap.removeAttribute("inert");
        else phaseWrap.setAttribute("inert", "");
      }
      modeBtns.forEach(function (b) {
        var on = b.getAttribute("data-mode-btn") === st.mode;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
      phaseBtns.forEach(function (b) {
        var on = b.getAttribute("data-phase-btn") === st.phase;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
        b.disabled = !manual;
      });
      if (group) {
        if (manual) group.removeAttribute("title");
        else group.setAttribute("title", "Switch to Manual to choose a phase");
      }
    }

    function say(text) { if (live) live.textContent = text; }

    modeBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        var mode = b.getAttribute("data-mode-btn");
        ctl.setMode(mode);
        say(mode === "auto" ? "Automatic mode. The sky follows your local time." : "Manual mode. Choose a phase.");
      });
    });

    phaseBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        var phase = b.getAttribute("data-phase-btn");
        if (ctl.selectPhase(phase)) say(C.PHASES[phase].label + " selected.");
      });
    });

    ctl.on("target", paint);
    ctl.on("mode", paint);
    ctl.on("settled", paint);
    paint();
  }

  window.CelestialControls = { init: init };
})();
