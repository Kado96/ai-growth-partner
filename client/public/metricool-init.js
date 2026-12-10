(function () {
  // Désactivé par défaut : le site ne doit jamais dépendre d'un tracker externe.
  // Pour l'activer explicitement depuis une intégration maîtrisée : window.__KORA_ENABLE_METRICOOL__ = true
  if (typeof window === "undefined" || window.__KORA_ENABLE_METRICOOL__ !== true) {
    return;
  }
  var script = document.createElement("script");
  script.src = "https://tracker.metricool.com/resources/be.js";
  script.async = true;
  script.onerror = function () {
    // Échec silencieux : Metricool est optionnel.
  };
  script.onload = function () {
    if (typeof beTracker !== "undefined" && beTracker.t) {
      beTracker.t({ hash: "2061ac24b46721639658bdb7d9297dd2" });
    }
  };
  document.head.appendChild(script);
})();
