(function () {
  if (location.hostname !== "radio-mischwerk.web.app") return;
  const destination = new URL(location.href);
  destination.protocol = "https:";
  destination.hostname = "radio-mischwerk.de";
  destination.port = "";
  // Pfad, Suchparameter und Seitenreiter erhalten; Zurück führt nicht zur alten Adresse.
  location.replace(destination.href);
})();
