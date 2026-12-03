(function () {
  // En environnement local ou dev, ne pas charger le tracker externe pour éviter les erreurs 404/ERR_NAME_NOT_RESOLVED
  if (typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
    return;
  }
  var script = document.createElement("script");
  script.src = "https://tracker.metricool.com/resources/be.js";
  script.async = true;
  script.onerror = function () {
    // Silent fail — tracker.metricool.com inaccessible en local/dev
    console.warn("[Metricool] Tracker non disponible (hors-ligne ou env. local).");
  };
  script.onload = function () {
    if (typeof beTracker !== "undefined" && beTracker.t) {
      beTracker.t({ hash: "2061ac24b46721639658bdb7d9297dd2" });
    }
  };
  document.head.appendChild(script);
})();
