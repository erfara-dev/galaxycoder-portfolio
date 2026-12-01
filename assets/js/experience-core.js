/* experience-core.js — early experience state bootstrap.
   Loaded synchronously in <head> so session state is applied before first paint. */
(function () {
  "use strict";

  var STORAGE_KEY = "1246_experience";
  var VALID = { earth: true, galaxy: true };
  var root = document.documentElement;

  function isValid(value) {
    return typeof value === "string" && VALID[value] === true;
  }

  function read() {
    try {
      return window.sessionStorage.getItem(STORAGE_KEY);
    } catch (err) {
      if (window.console) window.console.error("[ExperienceCore] Could not read session state:", err);
      return null;
    }
  }

  function persist(value) {
    if (!isValid(value)) return false;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, value);
      return true;
    } catch (err) {
      if (window.console) window.console.error("[ExperienceCore] Could not persist session state:", err);
      return false;
    }
  }

  function isFreshOpenedTab() {
    if (!window.opener || !window.history || window.history.length !== 1) return false;
    var performance = window.performance;
    if (performance && typeof performance.getEntriesByType === "function") {
      var entries = performance.getEntriesByType("navigation");
      if (entries.length) return entries[0].type === "navigate";
    }
    return !performance || !performance.navigation || performance.navigation.type === 0;
  }

  var initial = isFreshOpenedTab() ? null : read();
  if (!isValid(initial)) initial = "earth";
  root.setAttribute("data-experience", initial);
  if (initial === "galaxy") root.setAttribute("data-theme", "dark");
  persist(initial);

  window.ExperienceCore = {
    STORAGE_KEY: STORAGE_KEY,
    isValid: isValid,
    read: read,
    persist: persist
  };
})();
